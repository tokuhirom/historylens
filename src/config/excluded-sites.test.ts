import { describe, expect, test } from 'vitest';
import { DEFAULT_EXCLUDED_SITES, isExcludedUrl, parseExcludedSites } from './excluded-sites';

describe('isExcludedUrl', () => {
  const sites = ['mail.google.com', 'smbc.co.jp'];

  test('matches the site and its subdomains', () => {
    expect(isExcludedUrl('https://mail.google.com/mail/u/0/', sites)).toBe(true);
    expect(isExcludedUrl('https://direct.smbc.co.jp/aib/', sites)).toBe(true);
  });

  test('does not match other hosts that only share a suffix', () => {
    expect(isExcludedUrl('https://notsmbc.co.jp/', sites)).toBe(false);
    expect(isExcludedUrl('https://docs.google.com/', sites)).toBe(false);
  });

  test('returns false for invalid URLs', () => {
    expect(isExcludedUrl('not a url', sites)).toBe(false);
  });

  test('excludes mail by default', () => {
    expect(isExcludedUrl('https://mail.google.com/', DEFAULT_EXCLUDED_SITES)).toBe(true);
  });
});

describe('parseExcludedSites', () => {
  test('accepts hosts, URLs and wildcard prefixes', () => {
    const text = [
      'Example.com',
      'https://bank.example.jp/login?x=1',
      '*.corp.example',
      '',
      '# comment',
      'example.com'
    ].join('\n');
    expect(parseExcludedSites(text)).toEqual(['example.com', 'bank.example.jp', 'corp.example']);
  });
});
