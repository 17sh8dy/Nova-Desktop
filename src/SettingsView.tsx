import { useRef, useState } from "react";
import { BackIcon } from "./icons";
import { ACCEPT, clearWallpaper, importWallpaper, saveWallpaper, type Settings } from "./settings";

interface Props {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  wallpaperUrl: string | null;
  onWallpaper: (blob: Blob | null) => void;
  onBack: () => void;
  notify: (text: string, error?: boolean) => void;
}

export function SettingsView({ settings, update, wallpaperUrl, onWallpaper, onBack, notify }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setProblem(null);
    try {
      const { blob, notes } = await importWallpaper(file);
      await saveWallpaper(blob);
      onWallpaper(blob);
      update({ background: "custom" });
      setNotes(notes);
      notify("Wallpaper updated");
    } catch (err) {
      setProblem(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = ""; // lets the same file be picked again
    }
  }

  async function remove() {
    await clearWallpaper();
    onWallpaper(null);
    update({ background: "nova" });
    setNotes([]);
    setProblem(null);
  }

  const custom = settings.background === "custom" && wallpaperUrl;

  return (
    <section className="settings" aria-labelledby="settings-title">
      <button className="back" onClick={onBack}><BackIcon /> Back</button>
      <h1 id="settings-title">Settings</h1>

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          <button className="is-current" aria-current="page">Appearance</button>
        </nav>

        <div className="settings-body">
          <h2>Appearance <span>/ Customize</span></h2>

          <section className="group" aria-labelledby="bg-title">
            <h3 id="bg-title">Wallpaper</h3>
            <p className="group-note">Pick the backdrop behind Nova.</p>

            <div className="tiles" role="radiogroup" aria-label="Wallpaper">
              <button
                className={settings.background === "nova" ? "tile is-on" : "tile"}
                role="radio"
                aria-checked={settings.background === "nova"}
                onClick={() => update({ background: "nova" })}
              >
                <span className="tile-art tile-art--nova" />
                <span className="tile-name">Nova</span>
                <span className="tile-sub">Default</span>
              </button>

              <button
                className={custom ? "tile is-on" : "tile"}
                role="radio"
                aria-checked={!!custom}
                disabled={!wallpaperUrl}
                onClick={() => update({ background: "custom" })}
              >
                <span className="tile-art" style={wallpaperUrl ? { backgroundImage: `url(${wallpaperUrl})` } : undefined}>
                  {!wallpaperUrl && <span className="tile-empty">No image</span>}
                </span>
                <span className="tile-name">Your image</span>
                <span className="tile-sub">{wallpaperUrl ? "Imported" : "Import below"}</span>
              </button>

              <div className="tile is-soon" aria-disabled="true">
                <span className="tile-art tile-art--dusk" />
                <span className="tile-name">Nova Dusk</span>
                <span className="tile-sub">Coming soon</span>
              </div>

              <div className="tile is-soon" aria-disabled="true">
                <span className="tile-art tile-art--ember" />
                <span className="tile-name">Nova Ember</span>
                <span className="tile-sub">Coming soon</span>
              </div>
            </div>

            <div className="row-actions">
              <button className="btn" disabled={busy} onClick={() => fileRef.current?.click()}>
                {busy ? "Optimising…" : wallpaperUrl ? "Replace image…" : "Import image…"}
              </button>
              {wallpaperUrl && <button className="btn btn--quiet" onClick={remove}>Remove</button>}
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPT}
                hidden
                onChange={(e) => pick(e.target.files?.[0])}
              />
            </div>

            <p className="hint">PNG, JPG or WebP. Still images only — Nova keeps animation and heavy effects out to stay fast.</p>
            {problem && <p className="msg msg--error" role="alert">{problem}</p>}
            {notes.map((n) => <p key={n} className="msg">{n}</p>)}

            {custom && (
              <label className="slider">
                <span>Dim image <output>{Math.round(settings.dim * 100)}%</output></span>
                <input
                  type="range"
                  min={0}
                  max={70}
                  step={5}
                  value={Math.round(settings.dim * 100)}
                  onChange={(e) => update({ dim: Number(e.target.value) / 100 })}
                />
              </label>
            )}
          </section>

          <section className="group" aria-labelledby="fx-title">
            <h3 id="fx-title">Effects</h3>

            <Switch
              label="Glass blur"
              detail={
                settings.background === "custom" && settings.blur
                  ? "Blurring over a photo is the most expensive effect Nova uses. Turn it off if anything feels slow."
                  : "Frosted glass on cards and menus. Turn off for the lightest rendering."
              }
              warn={settings.background === "custom" && settings.blur}
              on={settings.blur}
              onChange={(blur) => update({ blur })}
            />

            <Switch
              label="Desktop selection box"
              detail="Drag on empty space to draw a selection box and pick cards, like on the desktop."
              on={settings.selectionBox}
              onChange={(selectionBox) => update({ selectionBox })}
            />
          </section>
        </div>
      </div>
    </section>
  );
}

function Switch(props: { label: string; detail: string; on: boolean; warn?: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="switch-row">
      <div>
        <strong>{props.label}</strong>
        <p className={props.warn ? "warn" : undefined}>{props.detail}</p>
      </div>
      <button
        className={props.on ? "switch is-on" : "switch"}
        role="switch"
        aria-checked={props.on}
        aria-label={props.label}
        onClick={() => props.onChange(!props.on)}
      >
        <span />
      </button>
    </div>
  );
}
