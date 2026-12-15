import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ACCOUNT_URL, FEEDBACK_URL, filterProducts, type Product } from "./products";
import {
  AccountIcon,
  ArrowUpRight,
  BackIcon,
  ChevronIcon,
  FeedbackIcon,
  SearchIcon,
  SettingsIcon,
} from "./icons";

const inTauri = "__TAURI_INTERNALS__" in window;
type Popover = "menu" | "account" | null;
type View = "home" | "settings";

/** Closes a popover when a press lands outside every element in `refs`. */
function useOutsidePress(active: boolean, refs: RefObject<HTMLElement | null>[], onOutside: () => void) {
  useEffect(() => {
    if (!active) return;
    const onDown = (e: PointerEvent) => {
      if (!refs.some((r) => r.current?.contains(e.target as Node))) onOutside();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [active, refs, onOutside]);
}

export default function App() {
  const [view, setView] = useState<View>("home");
  const [popover, setPopover] = useState<Popover>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => filterProducts(query), [query]);
  const popoverRefs = useMemo(() => [menuRef, accountRef], []);
  const searchRefs = useMemo(() => [searchRef], []);

  useOutsidePress(popover !== null, popoverRefs, () => setPopover(null));
  useOutsidePress(searchOpen && query === "", searchRefs, () => setSearchOpen(false));

  useEffect(() => {
    if (searchOpen) inputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.error ? 4000 : 1600);
    return () => clearTimeout(t);
  }, [notice]);

  // Start typing anywhere to search; Escape steps back one layer at a time.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        if (popover) setPopover(null);
        else if (searchOpen) closeSearch();
        else if (view !== "home") setView("home");
        return;
      }
      const typing = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== " ";
      if (typing && !searchOpen && document.activeElement?.tagName !== "INPUT") {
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

  async function open(url: string, label: string) {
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

  function onSearchKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && results[0]) open(results[0].url, results[0].name);
  }

  return (
    <div className="shell">
      <div className="backdrop" aria-hidden="true" />

      <header className="topbar">
        <div className="pop-anchor" ref={menuRef}>
          <button
            className={popover === "menu" ? "brand is-open" : "brand"}
            aria-haspopup="menu"
            aria-expanded={popover === "menu"}
            onClick={() => setPopover(popover === "menu" ? null : "menu")}
          >
            <span className="wordmark">NOVA</span>
            <span className="chevron"><ChevronIcon /></span>
          </button>
          <div className={popover === "menu" ? "popover menu is-open" : "popover menu"} role="menu" inert={popover !== "menu"}>
            <button role="menuitem" onClick={() => { setView("settings"); setPopover(null); closeSearch(); }}>
              <SettingsIcon /> Settings
            </button>
            <button role="menuitem" onClick={() => open(FEEDBACK_URL, "Nova.Review")}>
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

          <div className="pop-anchor" ref={accountRef}>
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
              <button className="account-open" onClick={() => open(ACCOUNT_URL, "Nova Account")}>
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
          <section className="settings" aria-labelledby="settings-title">
            <button className="back" onClick={() => setView("home")}><BackIcon /> Back</button>
            <h1 id="settings-title">Settings</h1>
          </section>
        ) : (
          <>
            <div className="cards">
              {results.map((p) => (
                <ProductCard key={p.name} product={p} onOpen={() => open(p.url, p.name)} />
              ))}
            </div>
            {results.length === 0 && <p className="empty">No Nova products match “{query.trim()}”.</p>}
          </>
        )}
      </main>

      <footer className={notice ? (notice.error ? "notice is-on is-error" : "notice is-on") : "notice"} role="status">
        {notice?.text ?? ""}
      </footer>
    </div>
  );
}

function ProductCard({ product, onOpen }: { product: Product; onOpen: () => void }) {
  return (
    <button className="card" onClick={onOpen}>
      <span className="card-top">
        {product.icon ? (
          <img className="card-icon" src={product.icon} alt="" width={48} height={48} />
        ) : (
          <span className="card-icon card-glyph" aria-hidden="true">{product.glyph}</span>
        )}
        <span className="card-go" aria-hidden="true"><ArrowUpRight /></span>
      </span>
      <span className="card-body">
        <span className="card-name">{product.name}</span>
        <span className="card-desc">{product.description}</span>
      </span>
      <span className="card-tag">{product.category}</span>
    </button>
  );
}
