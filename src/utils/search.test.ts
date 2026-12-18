import { describe, expect, test } from 'vitest';
import type { Entry } from '../types/dashboard-types';
import { createSearchIndex, searchEntries } from './search';

const longPrefix = 'lorem ipsum '.repeat(1000);

const entries: Entry[] = [
  {
    url: 'https://example.com/react-hooks',
    title: 'Understanding React Hooks',
    category: '📝 Read Article',
    updatedAt: '2026-12-01T00:00:00.000Z',
    bodyText: 'A guide to hooks'
  },
  {
    url: 'https://example.com/deep',
    title: 'Some unrelated title',
    category: '📝 Read Article',
    updatedAt: '2026-12-02T00:00:00.000Z',
    bodyText: `${longPrefix} IndexedDB transactions explained`
  }
];

describe('searchEntries', () => {
  const index = createSearchIndex(entries);

  test('returns nothing for an empty query', () => {
    expect(searchEntries(index, '   ')).toEqual([]);
  });

  test('fuzzy matches titles', () => {
    const results = searchEntries(index, 'react hoks');
    expect(results[0].item.url).toBe('https://example.com/react-hooks');
  });

  test('finds terms deep inside long body text', () => {
    const results = searchEntries(index, 'indexeddb transactions');
    expect(results.map((r) => r.item.url)).toEqual(['https://example.com/deep']);
  });

  test('requires every term to appear in the body', () => {
    expect(searchEntries(index, 'indexeddb nonexistentword')).toEqual([]);
  });
});
