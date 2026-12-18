import { describe, expect, test } from 'vitest';
import { isSameSiteUrl, isWebUrl } from './origin';

describe('isWebUrl', () => {
  test('accepts http and https', () => {
    expect(isWebUrl('https://example.com/')).toBe(true);
    expect(isWebUrl('http://example.com/')).toBe(true);
  });

  test('rejects other schemes and invalid URLs', () => {
    expect(isWebUrl('javascript:alert(1)')).toBe(false);
    expect(isWebUrl('data:text/html,hi')).toBe(false);
    expect(isWebUrl('not a url')).toBe(false);
  });
});

describe('isSameSiteUrl', () => {
  const page = 'https://example.com/a';

  test('accepts the same host', () => {
    expect(isSameSiteUrl('https://example.com/b', page)).toBe(true);
  });

  test('accepts www and subdomain variants', () => {
    expect(isSameSiteUrl('https://www.example.com/b', page)).toBe(true);
    expect(isSameSiteUrl('https://example.com/b', 'https://blog.example.com/a')).toBe(true);
  });

  test('rejects another site', () => {
    expect(isSameSiteUrl('https://github.com/org/repo', page)).toBe(false);
    expect(isSameSiteUrl('https://notexample.com/', page)).toBe(false);
  });

  test('rejects sibling subdomains', () => {
    expect(isSameSiteUrl('https://wiki.corp.example.com/', 'https://evil.example.com/')).toBe(
      false
    );
  });

  test('rejects non-web schemes', () => {
    expect(isSameSiteUrl('javascript:alert(1)', page)).toBe(false);
  });
});
