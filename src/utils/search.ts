import Fuse from 'fuse.js';
import type { Entry } from '../types/dashboard-types';

export type SearchResult = {
  item: Entry;
  // 0 is a perfect match, 1 is no match (same convention as Fuse.js)
  score: number;
};

// Score given to entries that only match in their body text
const BODY_MATCH_SCORE = 0.5;

export type SearchIndex = {
  fuse: Fuse<Entry>;
  entries: Entry[];
  lowerBodies: string[];
};

// Build the search index once; rebuilding it on every keystroke is expensive.
export function createSearchIndex(entries: Entry[]): SearchIndex {
  return {
    // Fuzzy matching only on short fields. Bitap fuzzy search does not work well
    // on long body text (patterns are limited to 32 chars and matches far from
    // the start of the text are penalized), so the body uses a substring match.
    fuse: new Fuse(entries, {
      keys: ['title', 'url'],
      threshold: 0.4,
      ignoreLocation: true,
      includeScore: true
    }),
    entries,
    lowerBodies: entries.map((entry) => (entry.bodyText ?? '').toLowerCase())
  };
}

export function searchEntries(index: SearchIndex, query: string): SearchResult[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const results = new Map<string, SearchResult>();
  for (const res of index.fuse.search(trimmed)) {
    results.set(res.item.url, { item: res.item, score: res.score ?? 0 });
  }

  // Every whitespace-separated term must appear in the body text
  const terms = trimmed.toLowerCase().split(/\s+/);
  index.entries.forEach((entry, i) => {
    if (results.has(entry.url)) return;
    const body = index.lowerBodies[i];
    if (body && terms.every((term) => body.includes(term))) {
      results.set(entry.url, { item: entry, score: BODY_MATCH_SCORE });
    }
  });

  return [...results.values()].sort(
    (a, b) => a.score - b.score || b.item.updatedAt.localeCompare(a.item.updatedAt)
  );
}
