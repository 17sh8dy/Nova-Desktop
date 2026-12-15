import atlas from "./brand/atlas.svg";
import vexa from "./brand/vexa.svg";
import novacut from "./brand/novacut.svg";
import replay from "./brand/replay-gg.svg";

export type Product = {
  name: string;
  category: string;
  description: string;
  url: string;
  /** A brand image, or a glyph when the product has no mark yet. */
  icon?: string;
  glyph?: string;
};

/** Nova's publicly available products, matching the directory on the Nova site. */
export const PRODUCTS: Product[] = [
  {
    name: "Atlas",
    category: "AI & Computing",
    description: "Your AI assistant, built to help you get things done.",
    url: "https://atlas-website.shadylabs.workers.dev/",
    icon: atlas,
  },
  {
    name: "Vexa",
    category: "AI & Computing",
    description: "A fast, private web browser. Your browsing stays on your device.",
    url: "https://vexa.shadylabs.workers.dev/",
    icon: vexa,
  },
  {
    name: "NovaCut",
    category: "Creative Tools",
    description: "Your vision, your timeline. Create and edit without the clutter.",
    url: "https://nova-cut-site.shadylabs.workers.dev/",
    icon: novacut,
  },
  {
    name: "Replay.GG",
    category: "Creative Tools",
    description: "Every great moment deserves a replay. Capture your best plays.",
    url: "https://replay-gg-site.shadylabs.workers.dev/",
    icon: replay,
  },
  {
    name: "Nova.Review",
    category: "Community",
    description: "Your voice matters. Share ideas, leave reviews, and help Nova grow.",
    url: "https://nova-review.shadylabs.workers.dev/",
    glyph: "★",
  },
  {
    name: "Nova.Help",
    category: "Help & Support",
    description: "Guides, answers, and support for Nova products.",
    url: "https://nova-help.shadylabs.workers.dev/",
    glyph: "?",
  },
];

export const FEEDBACK_URL = "https://nova-review.shadylabs.workers.dev/";
export const ACCOUNT_URL = "https://nova-780.pages.dev/account";

export function filterProducts(query: string): Product[] {
  const q = query.trim().toLowerCase();
  if (!q) return PRODUCTS;
  const scored = PRODUCTS.map((p) => {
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
  }).filter((x) => x.s >= 0);
  scored.sort((a, b) => a.s - b.s);
  return scored.map((x) => x.p);
}
