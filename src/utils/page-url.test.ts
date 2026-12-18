import { describe, expect, test } from 'vitest';
import { isSameDocument, resolvePageUrl } from './page-url';

describe('resolvePageUrl', () => {
  const location = 'https://example.com/b';
  const canonical = 'https://example.com/a';

  test('uses location when there is no canonical link', () => {
    expect(resolvePageUrl(location, undefined, undefined, true)).toBe(location);
  });

  test('uses canonical link on the initial load', () => {
    expect(resolvePageUrl(location, canonical, undefined, true)).toBe(canonical);
  });

  test('ignores a stale canonical link after SPA navigation', () => {
    expect(resolvePageUrl(location, canonical, canonical, false)).toBe(location);
  });

  test('uses an updated canonical link after SPA navigation', () => {
    const updated = 'https://example.com/c';
    expect(resolvePageUrl(location, updated, canonical, false)).toBe(updated);
  });
});

describe('isSameDocument', () => {
  test('ignores hash changes', () => {
    expect(isSameDocument('https://example.com/a#x', 'https://example.com/a#y')).toBe(true);
  });

  test('detects path changes', () => {
    expect(isSameDocument('https://example.com/a', 'https://example.com/b')).toBe(false);
  });

  test('detects query changes', () => {
    expect(isSameDocument('https://example.com/watch?v=1', 'https://example.com/watch?v=2')).toBe(
      false
    );
  });
});
