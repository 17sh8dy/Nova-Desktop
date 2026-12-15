import { SOURCE_TEXT, STATUS_TEXT, type Product } from "./products";
import { AppIcon, CloseIcon } from "./icons";

type Props = {
  product: Product;
  busy: boolean;
  onClose: () => void;
  onOpenApp: () => void;
  onChoose: () => void;
  onLookAgain: () => void;
  onForget: () => void;
};

/** Where a product's app is, how Nova knows, and how to point Nova at it. */
export function AppDialog({ product: p, busy, onClose, onOpenApp, onChoose, onLookAgain, onForget }: Props) {
  const status = p.status ?? "not_detected";
  const text = STATUS_TEXT[status];
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <header className="dialog-head">
          <h2 id="dialog-title">{p.name} app</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}><CloseIcon /></button>
        </header>

        <div className={`dialog-status status--${status}`}>
          <span className="status-dot" aria-hidden="true" />
          <div>
            <strong>{text.label}</strong>
            <p>{text.detail}</p>
          </div>
        </div>

        {p.path && (
          <dl className="dialog-facts">
            <div>
              <dt>Location</dt>
              <dd className="path">{p.path}</dd>
            </div>
            {p.source && (
              <div>
                <dt>How Nova knows</dt>
                <dd>{SOURCE_TEXT[p.source]}</dd>
              </div>
            )}
            {p.version && (
              <div>
                <dt>Version</dt>
                <dd>{p.version}</dd>
              </div>
            )}
          </dl>
        )}

        {status !== "detected" && (
          <p className="dialog-hint">
            If {p.name} is installed somewhere Nova didn't look, choose its <code>.exe</code> and Nova will remember it.
          </p>
        )}

        <footer className="dialog-actions">
          {p.path && (
            <button className="btn btn--quiet" onClick={onForget} disabled={busy}>Remove saved location</button>
          )}
          <span className="spacer" />
          <button className="btn" onClick={onLookAgain} disabled={busy}>{busy ? "Looking…" : "Look again"}</button>
          <button className="btn" onClick={onChoose}>Choose .exe…</button>
          {status === "detected" && (
            <button className="btn btn--primary" onClick={onOpenApp}><AppIcon /> Open App</button>
          )}
        </footer>
      </section>
    </div>
  );
}
