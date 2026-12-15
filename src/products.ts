import atlas from "./brand/atlas.svg";
import vexa from "./brand/vexa.svg";
import novacut from "./brand/novacut.svg";
import replay from "./brand/replay-gg.svg";

export type Status = "detected" | "not_detected" | "unavailable";
export type Source = "manifest" | "registry" | "folder" | "manual";

/** A product as the Rust side reports it (see `ProductView` in src-tauri/src/lib.rs). */
export type Product = {
  id: string;
  name: string;
  category: string;
  description: string;
  website: string | null;
  hasApp: boolean;
  status: Status | null;
  path: string | null;
  source: Source | null;
  version: string | null;
};

export const ICONS: Record<string, { src?: string; glyph?: string }> = {
  "nova.atlas": { src: atlas },
  "nova.vexa": { src: vexa },
  "nova.cut": { src: novacut },
  "nova.replay": { src: replay },
  "nova.review": { glyph: "★" },
  "nova.help": { glyph: "?" },
  "nova.legal": { glyph: "§" },
  "nova.home": { glyph: "✦" },
};

export const STATUS_TEXT: Record<Status, { label: string; detail: string }> = {
  detected: { label: "Detected", detail: "Application location confirmed." },
  not_detected: {
    label: "Not detected",
    detail: "Nova couldn't locate the application. It might still be installed.",
  },
  unavailable: {
    label: "Unavailable",
    detail: "Previously registered application is no longer accessible.",
  },
};

export const SOURCE_TEXT: Record<Source, string> = {
  manifest: "Found through its Nova install manifest",
  registry: "Found in Windows' installed apps",
  folder: "Found in its install folder",
  manual: "Location chosen by you",
};

export const FEEDBACK_URL = "https://nova-review.shadylabs.workers.dev/";
export const ACCOUNT_URL = "https://nova-780.pages.dev/account";

export function filterProducts(products: Product[], query: string): Product[] {
  const q = query.trim().toLowerCase();
  if (!q) return products;
  const scored = products
    .map((p) => {
      const name = p.name.toLowerCase();
      const s = name.startsWith(q)
        ? 0
        : name.includes(q)
          ? 1
          : p.category.toLowerCase().includes(q)
            ? 2
            : q.length >= 3 && p.description.toLowerCase().includes(q)
              ? 3
              : -1;
      return { p, s };
    })
    .filter((x) => x.s >= 0);
  scored.sort((a, b) => a.s - b.s);
  return scored.map((x) => x.p);
}

/** Only for previewing the window in a plain browser, where the Rust side isn't there. */
export const PREVIEW_PRODUCTS: Product[] = [
  ["nova.atlas", "Atlas", "AI & Computing", "Your AI assistant, built to help you get things done.", true, "detected"],
  ["nova.vexa", "Vexa", "AI & Computing", "A fast, private web browser. Your browsing stays on your device.", true, "not_detected"],
  ["nova.cut", "NovaCut", "Creative Tools", "Your vision, your timeline. Create and edit without the clutter.", true, "unavailable"],
  ["nova.replay", "Replay.GG", "Creative Tools", "Every great moment deserves a replay. Capture your best plays.", true, "detected"],
  ["nova.review", "Nova.Review", "Community", "Your voice matters. Share ideas, leave reviews, and help Nova grow.", false, null],
  ["nova.help", "Nova.Help", "Help & Support", "Guides, answers, and support for Nova products.", false, null],
  ["nova.legal", "NovaLegal", "Help & Support", "Terms, privacy and policies for every Nova product, in one place.", false, null],
  ["nova.home", "Nova", "Nova", "Thoughtful software for creating, playing, and building.", false, null],
].map(([id, name, category, description, hasApp, status]) => ({
  id: id as string,
  name: name as string,
  category: category as string,
  description: description as string,
  website: "https://example.invalid/",
  hasApp: hasApp as boolean,
  status: status as Status | null,
  path: status === "detected" || status === "unavailable" ? `C:\\Program Files\\${name}\\${name}.exe` : null,
  source: status === "detected" ? "registry" : status === "unavailable" ? "manual" : null,
  version: status === "detected" ? "1.0.0" : null,
}));
