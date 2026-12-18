import { describe, expect, test } from 'vitest';
import {
  isFromExtensionPage,
  MAX_TITLE_LENGTH,
  type SenderInfo,
  sanitizeLogActivityEntry
} from './message-validation';

const EXTENSION_ID = 'abcdefghijklmnop';
const EXTENSION_BASE = `chrome-extension://${EXTENSION_ID}/`;

const contentSender: SenderInfo = {
  id: EXTENSION_ID,
  url: 'https://example.com/page',
  frameId: 0,
  tab: { url: 'https://example.com/page' }
};

describe('isFromExtensionPage', () => {
  test('accepts the dashboard', () => {
    const sender = { id: EXTENSION_ID, url: `${EXTENSION_BASE}dashboard.html`, tab: {} };
    expect(isFromExtensionPage(sender, EXTENSION_ID, EXTENSION_BASE)).toBe(true);
  });

  test('rejects content scripts', () => {
    expect(isFromExtensionPage(contentSender, EXTENSION_ID, EXTENSION_BASE)).toBe(false);
  });

  test('rejects other extensions', () => {
    const sender = { id: 'other', url: 'chrome-extension://other/page.html' };
    expect(isFromExtensionPage(sender, EXTENSION_ID, EXTENSION_BASE)).toBe(false);
  });
});

describe('sanitizeLogActivityEntry', () => {
  const entry = { url: 'https://example.com/page', title: 'Title', bodyText: 'body' };

  test('accepts an entry for the sending page', () => {
    expect(sanitizeLogActivityEntry(entry, contentSender, EXTENSION_ID)).toEqual(entry);
  });

  test('rejects an entry for another site', () => {
    const forged = { ...entry, url: 'https://github.com/org/repo/pull/1' };
    expect(sanitizeLogActivityEntry(forged, contentSender, EXTENSION_ID)).toBeUndefined();
  });

  test('rejects javascript: URLs', () => {
    const forged = { ...entry, url: 'javascript:alert(1)' };
    expect(sanitizeLogActivityEntry(forged, contentSender, EXTENSION_ID)).toBeUndefined();
  });

  test('rejects messages from sub frames and non-tab senders', () => {
    expect(
      sanitizeLogActivityEntry(entry, { ...contentSender, frameId: 1 }, EXTENSION_ID)
    ).toBeUndefined();
    expect(
      sanitizeLogActivityEntry(entry, { ...contentSender, tab: undefined }, EXTENSION_ID)
    ).toBeUndefined();
  });

  test('rejects malformed entries', () => {
    expect(sanitizeLogActivityEntry(null, contentSender, EXTENSION_ID)).toBeUndefined();
    expect(
      sanitizeLogActivityEntry({ ...entry, title: 1 }, contentSender, EXTENSION_ID)
    ).toBeUndefined();
  });

  test('truncates long titles', () => {
    const long = { ...entry, title: 'a'.repeat(MAX_TITLE_LENGTH + 10) };
    expect(sanitizeLogActivityEntry(long, contentSender, EXTENSION_ID)?.title).toHaveLength(
      MAX_TITLE_LENGTH
    );
  });
});
