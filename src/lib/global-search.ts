/**
 * Matching and ranking for GET /api/search (kept out of the route file, which
 * may only export HTTP handlers).
 */

const MAX_TERMS = 6;

/**
 * Splits a query into words and turns each into an `ilike` pattern, so word
 * order, repeated spaces and punctuation like "10,000" don't matter. Quotes
 * become a one-character wildcard so a typed ' also finds a curly ’.
 */
export function buildSearchPatterns(query: string): string[] {
  return query
    .split(/\s+/)
    .map((term) => term.replace(/[%_\\]/g, "").replace(/['’‘`]/g, "_"))
    .filter((term) => term.replace(/_/g, "").length > 0)
    .slice(0, MAX_TERMS)
    .map((term) => `%${term}%`);
}

function normalise(text: string): string {
  return text.toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, " ").trim();
}

/** Higher is a better match: exact > starts with > a word starts with > anywhere. */
export function scoreTitle(title: string, query: string): number {
  const text = normalise(title);
  const q = normalise(query);
  if (!q) return 0;
  if (text === q) return 100;
  if (text.startsWith(q)) return 80;
  if (text.includes(` ${q}`)) return 60;
  const terms = q.split(" ");
  const words = text.split(/[^a-z0-9']+/);
  if (terms.every((term) => words.some((word) => word.startsWith(term)))) return 40;
  return 20;
}

export interface SearchCandidate<T> {
  kind: string;
  score: number;
  /** Sort time (updated_at or created_at), epoch ms. */
  ts: number;
  value: T;
}

/**
 * Best matches first, but every kind (blog / post / idea) keeps a few slots,
 * so a long run of blog hits can't hide the matching social posts and ideas.
 */
export function pickResults<T>(
  candidates: Array<SearchCandidate<T>>,
  { total = 15, perKind = 4 }: { total?: number; perKind?: number } = {}
): T[] {
  const byRank = [...candidates].sort((a, b) => b.score - a.score || b.ts - a.ts);
  const picked = new Set<SearchCandidate<T>>();
  const counts = new Map<string, number>();
  for (const candidate of byRank) {
    const n = counts.get(candidate.kind) ?? 0;
    if (n < perKind && picked.size < total) {
      picked.add(candidate);
      counts.set(candidate.kind, n + 1);
    }
  }
  for (const candidate of byRank) {
    if (picked.size >= total) break;
    picked.add(candidate);
  }
  return byRank.filter((candidate) => picked.has(candidate)).map((candidate) => candidate.value);
}
