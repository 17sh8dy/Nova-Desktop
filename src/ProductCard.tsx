import { ICONS, STATUS_TEXT, type Product } from "./products";
import { AppIcon, ArrowUpRight, DotsIcon, FolderIcon, GlobeIcon } from "./icons";

type Props = {
  product: Product;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onOpenApp: () => void;
  onVisit: () => void;
  onDetails: () => void;
};

export function ProductCard({ product: p, menuOpen, onToggleMenu, onOpenApp, onVisit, onDetails }: Props) {
  const icon = ICONS[p.id] ?? { glyph: "✦" };
  const detected = p.status === "detected";
  const both = p.hasApp && !!p.website;

  // The card's main action: the app when Nova can open it, otherwise the website, otherwise the
  // app's details so the person can point Nova at it.
  const primary = p.hasApp && detected ? onOpenApp : p.website ? onVisit : onDetails;
  const primaryLabel =
    p.hasApp && detected ? `Open ${p.name}` : p.website ? `Visit the ${p.name} website` : `Find the ${p.name} app`;

  return (
    <article className={menuOpen ? "card is-raised" : "card"} data-pop-root={menuOpen ? "" : undefined}>
      <button className="card-hit" aria-label={primaryLabel} onClick={primary} />

      <div className="card-top">
        {icon.src ? (
          <img className="card-icon" src={icon.src} alt="" width={48} height={48} />
        ) : (
          <span className="card-icon card-glyph" aria-hidden="true">{icon.glyph}</span>
        )}
        {both ? (
          <div className="card-more" data-pop-root>
            <button
              className={menuOpen ? "dots is-open" : "dots"}
              aria-label={`More options for ${p.name}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={onToggleMenu}
            >
              <DotsIcon />
            </button>
            <div className={menuOpen ? "popover menu card-menu is-open" : "popover menu card-menu"} role="menu" inert={!menuOpen}>
              {detected ? (
                <button role="menuitem" onClick={onOpenApp}><AppIcon /> Open App</button>
              ) : (
                <button role="menuitem" onClick={onDetails}><AppIcon /> Find App…</button>
              )}
              <button role="menuitem" onClick={onVisit}><GlobeIcon /> Visit Website</button>
              <div className="menu-sep" role="separator" />
              <button role="menuitem" onClick={onDetails}><FolderIcon /> App Location…</button>
            </div>
          </div>
        ) : (
          <span className="card-go" aria-hidden="true"><ArrowUpRight /></span>
        )}
      </div>

      <div className="card-body">
        <span className="card-name">{p.name}</span>
        <span className="card-desc">{p.description}</span>
      </div>

      <div className="card-foot">
        <span className="card-tag">{p.category}</span>
        {p.status && (
          <button
            className={`status status--${p.status}`}
            title={STATUS_TEXT[p.status].detail}
            aria-label={`${STATUS_TEXT[p.status].label}. ${STATUS_TEXT[p.status].detail} Show app location.`}
            onClick={onDetails}
          >
            <span className="status-dot" aria-hidden="true" />
            {STATUS_TEXT[p.status].label}
          </button>
        )}
      </div>
    </article>
  );
}
