import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
import { version } from "../package.json";
import { ACCOUNT_URL, FEEDBACK_URL, PREVIEW_PRODUCTS, filterProducts, type Product } from "./products";
import { AccountIcon, ArrowUpRight, ChevronIcon, FeedbackIcon, SearchIcon, SettingsIcon } from "./icons";
import { ProductCard } from "./ProductCard";
import { AppDialog } from "./AppDialog";
import { SettingsView } from "./SettingsView";
import { Marquee } from "./Marquee";
import { readWallpaper, useSettings } from "./settings";

const inTauri = "__TAURI_INTERNALS__" in window;
/** "menu", "account", or "card:<product id>" for a card's ⋯ menu. */
type Popover = string | null;
type View = "home" | "settings";

export default function App() {
  const [products, setProducts] = useState<Product[]>(inTauri ? [] : PREVIEW_PRODUCTS);
  const [view, setView] = useState<View>("home");
  const [popover, setPopover] = useState<Popover>(null);
  const [details, setDetails] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  const [settings, updateSettings] = useSettings();
  const [wallpaper, setWallpaper] = useState<Blob | null>(null);
  const [wallpaperUrl, setWallpaperUrl] = useState<string | null>(null);

  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    readWallpaper().then((b) => b && setWallpaper(b)).catch(() => {});
  }, []);

  // One object URL per image, released as soon as the image is replaced or removed.
  useEffect(() => {
    if (!wallpaper) return setWallpaperUrl(null);
    const url = URL.createObjectURL(wallpaper);
    setWallpaperUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [wallpaper]);

  const results = useMemo(() => filterProducts(products, query), [products, query]);
  const detailsProduct = products.find((p) => p.id === details) ?? null;

  // Subscribe first, then ask, so an update that lands in between is never missed.
  useEffect(() => {
    if (!inTauri) return;
    let disposed = false;
    const unlisten = listen<Product[]>("products-updated", (e) => {
      setProducts(e.payload);
      setLooking(false);
    });
    invoke<Product[]>("get_products").then((list) => !disposed && setProducts(list));
    // Coming back to the window is when an app may have been installed; the check is throttled
    // and only scans if Windows' installed-apps list actually changed.
    const onFocus = () => invoke("refresh", { force: false });
    window.addEventListener("focus", onFocus);
    return () => {
      disposed = true;
      unlisten.then((off) => off());
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  // A press outside any open popover closes it.
  useEffect(() => {
    if (!popover) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest("[data-pop-root]")) setPopover(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [popover]);

  useEffect(() => {
    if (!searchOpen || query !== "") return;
    const onDown = (e: PointerEvent) => {
      if (!searchRef.current?.contains(e.target as Node)) setSearchOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [searchOpen, query]);

  useEffect(() => {
    if (searchOpen) inputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.error ? 4500 : 1600);
    return () => clearTimeout(t);
  }, [notice]);

  // F11 switches full screen on and off.
  useEffect(() => {
    if (!inTauri) return;
    const onKey = async (e: globalThis.KeyboardEvent) => {
      if (e.key !== "F11") return;
      e.preventDefault();
      if (e.repeat) return;
      try {
        const win = getCurrentWindow();
        await win.setFullscreen(!(await win.isFullscreen()));
      } catch (err) {
        setNotice({ text: String(err), error: true });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Start typing anywhere to search; Escape steps back one layer at a time.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        if (details) setDetails(null);
        else if (popover) setPopover(null);
        else if (searchOpen) closeSearch();
        else if (view !== "home") setView("home");
        return;
      }
      const typing = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== " ";
      if (typing && !details && !searchOpen && document.activeElement?.tagName !== "INPUT") {
        // The input isn't focused yet, so carry this first keystroke into it ourselves.
        e.preventDefault();
        setView("home");
        setPopover(null);
        setQuery(e.key);
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function closeSearch() {
    setQuery("");
    setSearchOpen(false);
  }

  async function visit(url: string, label: string) {
    setPopover(null);
    if (!inTauri) {
      window.open(url, "_blank", "noopener");
      return;
    }
    try {
      await invoke("open_link", { url });
      setNotice({ text: `Opening ${label}` });
    } catch (err) {
      setNotice({ text: String(err), error: true });
    }
  }

  async function openApp(p: Product) {
    setPopover(null);
    if (!inTauri) return setNotice({ text: `Opening ${p.name}` });
    try {
      await invoke("launch_app", { id: p.id });
      setNotice({ text: `Opening ${p.name}` });
      setDetails(null);
    } catch (err) {
      setNotice({ text: String(err), error: true });
      setDetails(p.id);
    }
  }

  function showDetails(p: Product) {
    setPopover(null);
    setDetails(p.id);
  }

  async function chooseExe(p: Product) {
    if (!inTauri) return;
    const picked = await openFileDialog({
      title: `Where is ${p.name}?`,
      multiple: false,
      directory: false,
      filters: [{ name: "Applications", extensions: ["exe"] }],
    });
    if (typeof picked !== "string") return;
    try {
      setProducts(await invoke<Product[]>("set_app_path", { id: p.id, path: picked }));
      setNotice({ text: `Nova will open ${p.name} from there` });
    } catch (err) {
      setNotice({ text: String(err), error: true });
    }
  }

  function lookAgain() {
    if (!inTauri) return;
    setLooking(true);
    invoke("refresh", { force: true });
  }

  async function forget(p: Product) {
    if (!inTauri) return;
    setLooking(true);
    setProducts(await invoke<Product[]>("forget_app", { id: p.id }));
  }

  function onSearchKey(e: KeyboardEvent<HTMLInputElement>) {
    const first = results[0];
    if (e.key !== "Enter" || !first) return;
    if (first.hasApp && first.status === "detected") openApp(first);
    else if (first.website) visit(first.website, first.name);
    else showDetails(first);
  }

  return (
    <div className="shell" data-blur={settings.blur ? "on" : "off"}>
      {settings.background === "custom" && wallpaperUrl ? (
        <div
          className="backdrop backdrop--image"
          aria-hidden="true"
          style={{ backgroundImage: `url(${wallpaperUrl})`, ["--dim" as string]: settings.dim }}
        />
      ) : (
        <div className="backdrop" aria-hidden="true" />
      )}
      {settings.selectionBox && <Marquee />}

      <header className="topbar">
        <div className="pop-anchor" data-pop-root>
          <button
            className={popover === "menu" ? "brand is-open" : "brand"}
            aria-haspopup="menu"
            aria-expanded={popover === "menu"}
            onClick={() => setPopover(popover === "menu" ? null : "menu")}
          >
            <span className="wordmark">NOVA</span>
            <span className="chevron"><ChevronIcon /></span>
          </button>
          <div className={popover === "menu" ? "popover menu nav-menu is-open" : "popover menu nav-menu"} role="menu" inert={popover !== "menu"}>
            <button role="menuitem" onClick={() => { setView("settings"); setPopover(null); closeSearch(); }}>
              <SettingsIcon /> Settings
            </button>
            <button role="menuitem" onClick={() => visit(FEEDBACK_URL, "Nova.Review")}>
              <FeedbackIcon /> Give Feedback
            </button>
          </div>
        </div>

        <div className="topbar-actions">
          <div className={searchOpen ? "search is-open" : "search"} ref={searchRef}>
            <input
              ref={inputRef}
              spellCheck={false}
              placeholder="Search Nova"
              aria-label="Search Nova products"
              value={query}
              tabIndex={searchOpen ? 0 : -1}
              onChange={(e) => { setQuery(e.target.value); setView("home"); }}
              onKeyDown={onSearchKey}
            />
            <button
              className="icon-btn"
              aria-label={searchOpen ? "Close search" : "Search"}
              onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
            >
              <SearchIcon />
            </button>
          </div>

          <div className="pop-anchor" data-pop-root>
            <button
              className={popover === "account" ? "avatar is-open" : "avatar"}
              aria-label="Nova Account"
              aria-haspopup="dialog"
              aria-expanded={popover === "account"}
              onClick={() => setPopover(popover === "account" ? null : "account")}
            >
              <AccountIcon />
            </button>
            <div className={popover === "account" ? "popover account is-open" : "popover account"} role="dialog" aria-label="Nova Account" inert={popover !== "account"}>
              <div className="account-head">
                <span className="avatar avatar--lg" aria-hidden="true"><AccountIcon /></span>
                <div>
                  <strong>Nova Account</strong>
                  <span>Not signed in</span>
                </div>
              </div>
              <button className="account-open" onClick={() => visit(ACCOUNT_URL, "Nova Account")}>
                Open Nova Account <ArrowUpRight />
              </button>
              <p className="account-note">
                <strong>Nova Accounts — Limited Reliability</strong>
                Nova Accounts are currently in development and may experience sign-in issues. Please do not rely on them for important access at this time.
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="content">
        {view === "settings" ? (
          <SettingsView
            settings={settings}
            update={updateSettings}
            wallpaperUrl={wallpaperUrl}
            onWallpaper={setWallpaper}
            onBack={() => setView("home")}
            notify={(text, error) => setNotice({ text, error })}
          />
        ) : (
          <>
            <div className="cards">
              {results.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  menuOpen={popover === `card:${p.id}`}
                  onToggleMenu={() => setPopover(popover === `card:${p.id}` ? null : `card:${p.id}`)}
                  onOpenApp={() => openApp(p)}
                  onVisit={() => p.website && visit(p.website, p.name)}
                  onDetails={() => showDetails(p)}
                />
              ))}
            </div>
            {results.length === 0 && products.length > 0 && (
              <p className="empty">No Nova products match “{query.trim()}”.</p>
            )}
          </>
        )}
      </main>

      <footer className={notice ? (notice.error ? "notice is-on is-error" : "notice is-on") : "notice"} role="status">
        {notice?.text ?? ""}
      </footer>
      <span className="version">v{version}</span>

      {detailsProduct && (
        <AppDialog
          product={detailsProduct}
          busy={looking}
          onClose={() => setDetails(null)}
          onOpenApp={() => openApp(detailsProduct)}
          onChoose={() => chooseExe(detailsProduct)}
          onLookAgain={lookAgain}
          onForget={() => forget(detailsProduct)}
        />
      )}
    </div>
  );
}
