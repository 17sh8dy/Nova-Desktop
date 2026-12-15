export type App = { name: string; path: string };

/** Lower is better; null means "not a match". */
function score(name: string, q: string): number | null {
  if (name === q) return 0;
  if (name.startsWith(q)) return 1;
  const words = name.split(/[\s\-_.()]+/).filter(Boolean);
  if (words.some((w) => w.startsWith(q))) return 2;
  // Initials: "vsc" finds "Visual Studio Code".
  if (q.length > 1 && words.map((w) => w[0]).join("").startsWith(q)) return 3;
  if (name.includes(q)) return 4;
  return null;
}

/** Filters and orders apps for a query. Usage counts break ties so favourites float up. */
export function rank(apps: App[], query: string, usage: Record<string, number>): App[] {
  const q = query.trim().toLowerCase();
  if (!q) return apps;
  const hits: { app: App; s: number; u: number }[] = [];
  for (const app of apps) {
    const s = score(app.name.toLowerCase(), q);
    if (s !== null) hits.push({ app, s, u: usage[app.path] ?? 0 });
  }
  hits.sort((a, b) => a.s - b.s || b.u - a.u || a.app.name.localeCompare(b.app.name));
  return hits.map((h) => h.app);
}
