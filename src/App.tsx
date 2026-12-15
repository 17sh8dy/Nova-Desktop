import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { rank, type App as AppEntry } from "./search";

const inTauri = "__TAURI_INTERNALS__" in window;
const USAGE_KEY = "nova.usage";

function loadUsage(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(USAGE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export default function App() {
  const [apps, setApps] = useState<AppEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [usage, setUsage] = useState(loadUsage);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Subscribe first, then ask for the current list, so a scan that finishes in between is never missed.
  useEffect(() => {
    if (!inTauri) {
      setLoaded(true);
      return;
    }
    let disposed = false;
    const unlisten = listen<AppEntry[]>("apps-updated", (e) => setApps(e.payload));
    invoke<AppEntry[]>("list_apps").then((list) => {
      if (!disposed) {
        setApps(list);
        setLoaded(true);
      }
    });
    // Rescan when the window comes back into focus; the backend throttles repeat requests.
    const onFocus = () => {
      invoke("rescan");
      inputRef.current?.focus();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      disposed = true;
      unlisten.then((off) => off());
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const results = useMemo(() => rank(apps, query, usage), [apps, query, usage]);

  useEffect(() => setSelected(0), [query]);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${selected}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.error ? 4000 : 1600);
    return () => clearTimeout(t);
  }, [notice]);

  async function launch(app: AppEntry | undefined) {
    if (!app) return;
    try {
      await invoke("launch_app", { path: app.path });
      setNotice({ text: `Opening ${app.name}` });
      const next = { ...usage, [app.path]: (usage[app.path] ?? 0) + 1 };
      setUsage(next);
      localStorage.setItem(USAGE_KEY, JSON.stringify(next));
    } catch (err) {
      setNotice({ text: String(err), error: true });
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    const last = results.length - 1;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setSelected((i) => Math.min(i + 1, last));
        break;
      case "ArrowUp":
        e.preventDefault();
        setSelected((i) => Math.max(i - 1, 0));
        break;
      case "PageDown":
        e.preventDefault();
        setSelected((i) => Math.min(i + 8, last));
        break;
      case "PageUp":
        e.preventDefault();
        setSelected((i) => Math.max(i - 8, 0));
        break;
      case "Enter":
        e.preventDefault();
        launch(results[selected]);
        break;
      case "Escape":
        setQuery("");
        break;
    }
  }

  return (
    <div className="shell">
      <header className="brand">NOVA</header>

      <div className="search">
        <input
          ref={inputRef}
          autoFocus
          spellCheck={false}
          placeholder="Search apps"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Search apps"
          aria-controls="app-list"
          aria-activedescendant={results[selected] ? `app-${selected}` : undefined}
        />
      </div>

      <ul className="apps" id="app-list" role="listbox" ref={listRef}>
        {results.map((app, i) => (
          <li
            key={app.path}
            id={`app-${i}`}
            data-index={i}
            role="option"
            aria-selected={i === selected}
            className={i === selected ? "app is-selected" : "app"}
            onMouseMove={() => i !== selected && setSelected(i)}
            onClick={() => launch(app)}
          >
            <span className="mono" aria-hidden="true">
              {app.name.charAt(0).toUpperCase()}
            </span>
            <span className="name">{app.name}</span>
          </li>
        ))}
        {loaded && results.length === 0 && (
          <li className="empty">
            {!inTauri ? "Open in Nova Desktop to see your apps." : query ? "No apps match." : "No apps found."}
          </li>
        )}
      </ul>

      <footer className={notice ? (notice.error ? "notice is-on is-error" : "notice is-on") : "notice"} role="status">
        {notice?.text ?? ""}
      </footer>
    </div>
  );
}
