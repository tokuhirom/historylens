import { describe, expect, test } from 'vitest';
import { normalizeUrl } from './normalize-url';

describe('normalizeUrl', () => {
  test('keeps only pageId on Confluence viewpage URLs', () => {
    expect(
      normalizeUrl('https://wiki.example.com/pages/viewpage.action?pageId=123&src=contextnavpage')
    ).toBe('https://wiki.example.com/pages/viewpage.action?pageId=123');
  });

  test('drops the hash on pull request URLs regardless of host', () => {
    expect(normalizeUrl('https://ghe.example.com/org/repo/pull/42#discussion_r1')).toBe(
      'https://ghe.example.com/org/repo/pull/42'
    );
  });

  test('keeps the hash on other URLs', () => {
    expect(normalizeUrl('https://example.com/docs#install')).toBe(
      'https://example.com/docs#install'
    );
  });

  test('removes tracking parameters but keeps others', () => {
    expect(normalizeUrl('https://example.com/a?id=1&utm_source=x&utm_medium=y&fbclid=z')).toBe(
      'https://example.com/a?id=1'
    );
  });

  test('removes the query string entirely when only tracking parameters remain', () => {
    expect(normalizeUrl('https://example.com/a?utm_source=x')).toBe('https://example.com/a');
  });

  test('returns invalid URLs unchanged', () => {
    expect(normalizeUrl('not a url')).toBe('not a url');
  });

  test('removes credentials and one-time secrets from the query', () => {
    expect(
      normalizeUrl('https://app.example.com/callback?code=abc&state=xyz&access_token=t&page=2')
    ).toBe('https://app.example.com/callback?page=2');
    expect(normalizeUrl('https://example.com/reset?reset_token=s3cret')).toBe(
      'https://example.com/reset'
    );
    expect(
      normalizeUrl(
        'https://bucket.s3.amazonaws.com/f.pdf?X-Amz-Credential=c&X-Amz-Signature=s&X-Amz-Date=d'
      )
    ).toBe('https://bucket.s3.amazonaws.com/f.pdf?X-Amz-Date=d');
  });

  test('drops a fragment that carries a token', () => {
    expect(normalizeUrl('https://app.example.com/cb#access_token=t&token_type=bearer')).toBe(
      'https://app.example.com/cb'
    );
  });

  test('keeps ordinary query parameters', () => {
    expect(normalizeUrl('https://example.com/search?q=tokens&page=1')).toBe(
      'https://example.com/search?q=tokens&page=1'
    );
  });
});
