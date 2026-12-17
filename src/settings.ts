import { useCallback, useEffect, useState } from "react";

/** "nova" is the built-in purple / green / black glow backdrop; "custom" is the imported image. */
export type Background = "nova" | "custom";

export interface Settings {
  background: Background;
  /** 0–0.7: how much black is laid over a custom wallpaper so text stays readable. */
  dim: number;
  /** Frosted-glass blur on cards and menus. Costs GPU time, most of all over a photo. */
  blur: boolean;
  /** Drag a selection rectangle on empty space. Off by default. */
  selectionBox: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  background: "nova",
  dim: 0.25,
  blur: true,
  selectionBox: false,
};

const KEY = "nova.settings.v1";

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return {
      background: raw.background === "custom" ? "custom" : "nova",
      dim: typeof raw.dim === "number" ? Math.min(0.7, Math.max(0, raw.dim)) : DEFAULT_SETTINGS.dim,
      blur: typeof raw.blur === "boolean" ? raw.blur : DEFAULT_SETTINGS.blur,
      selectionBox: raw.selectionBox === true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(settings));
  }, [settings]);
  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), []);
  return [settings, update] as const;
}

// ── wallpaper storage ────────────────────────────────────────────────────────
// The optimised image lives in IndexedDB as a Blob, so it never bloats localStorage and
// reads back without a base64 round trip.

const DB = "nova-desktop";
const STORE = "wallpaper";
const SLOT = "current";

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(d.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    d.close();
  }
}

export const saveWallpaper = (blob: Blob) => run("readwrite", (s) => s.put(blob, SLOT));
export const clearWallpaper = () => run("readwrite", (s) => s.delete(SLOT));
export const readWallpaper = () => run<Blob | undefined>("readonly", (s) => s.get(SLOT));

// ── import: accept only what is cheap, optimise what is not ─────────────────

/** Anything bigger than this is refused outright rather than decoded. */
export const MAX_FILE_BYTES = 30 * 1024 * 1024;
/** Above this we still accept the file but tell the user it was shrunk. */
const BIG_FILE_BYTES = 8 * 1024 * 1024;
/** Decoding a bitmap costs width × height × 4 bytes of memory, so cap the source size. */
const MAX_SOURCE_PIXELS = 100_000_000;
/** Longest edge we keep. Covers a 1440p window at 2× with room to spare. */
const MAX_EDGE = 2560;
const QUALITY = 0.88;

export const ACCEPT = ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp";

type Kind = "png" | "jpeg" | "webp";

const ascii = (b: Uint8Array, at: number, len: number) => String.fromCharCode(...b.subarray(at, at + len));

/** Reads the real format from the file's bytes, so a renamed .gif or .svg is not let through. */
function sniff(b: Uint8Array): Kind | null {
  if (b.length > 12 && b[0] === 0x89 && ascii(b, 1, 3) === "PNG") return "png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length > 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "webp";
  return null;
}

/** Animated PNG (acTL before the first IDAT) and animated WebP (VP8X animation flag). */
function isAnimated(b: Uint8Array, kind: Kind): boolean {
  if (kind === "webp") return ascii(b, 12, 4) === "VP8X" && (b[20] & 0x02) !== 0;
  if (kind === "png") {
    const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let at = 8;
    while (at + 8 <= b.length) {
      const type = ascii(b, at + 4, 4);
      if (type === "acTL") return true;
      if (type === "IDAT") return false;
      at += 12 + view.getUint32(at);
    }
  }
  return false;
}

export interface Imported {
  blob: Blob;
  /** Plain-language notes about what we did to keep it fast. */
  notes: string[];
}

export async function importWallpaper(file: File): Promise<Imported> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`That file is ${(file.size / 1048576).toFixed(0)} MB. Pick one under ${MAX_FILE_BYTES / 1048576} MB.`);
  }
  const head = new Uint8Array(await file.slice(0, 64 * 1024).arrayBuffer());
  const kind = sniff(head);
  if (!kind) throw new Error("Only PNG, JPG and WebP images can be used.");
  if (isAnimated(head, kind)) {
    throw new Error("Animated images are not supported — they keep the GPU busy and slow everything down. Use a still image.");
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("That image could not be read. It may be damaged.");
  }
  const { width, height } = bitmap;
  if (width * height > MAX_SOURCE_PIXELS) {
    bitmap.close();
    throw new Error(`That image is ${width}×${height}, which is too large to load safely.`);
  }

  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("This window cannot process images right now.");
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", QUALITY));
  if (!blob) throw new Error("This window cannot process images right now.");

  const notes: string[] = [];
  if (scale < 1) notes.push(`Resized from ${width}×${height} to ${w}×${h} for smooth performance.`);
  else if (file.size > BIG_FILE_BYTES) notes.push("Large file — optimised so it loads quickly.");
  return { blob, notes };
}
