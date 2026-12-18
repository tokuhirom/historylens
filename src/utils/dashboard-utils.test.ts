import { beforeEach, describe, expect, test } from 'vitest';
import { getFaviconUrl } from './dashboard-utils';

beforeEach(() => {
  globalThis.chrome = {
    runtime: {
      getURL: (path: string) => `chrome-extension://test-id${path}`
    }
  } as unknown as typeof chrome;
});

describe('getFaviconUrl', () => {
  test('uses the local _favicon endpoint instead of an external service', () => {
    const url = getFaviconUrl('https://example.com/page?a=1&b=2');
    expect(url).toBe(
      'chrome-extension://test-id/_favicon/?pageUrl=https%3A%2F%2Fexample.com%2Fpage%3Fa%3D1%26b%3D2&size=32'
    );
  });

  test('returns null for invalid URLs', () => {
    expect(getFaviconUrl('not a url')).toBeNull();
  });
});
