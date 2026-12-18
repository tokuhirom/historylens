import type { ActivityEntry } from '../types';
import { isSameSiteUrl } from './origin';

// Upper bounds for fields sent by content scripts
export const MAX_URL_LENGTH = 4096;
export const MAX_TITLE_LENGTH = 1000;
export const MAX_BODY_TEXT_LENGTH = 100000;

// Subset of chrome.runtime.MessageSender used for validation
export type SenderInfo = {
  id?: string;
  url?: string;
  frameId?: number;
  tab?: { url?: string };
};

// Return true when the message comes from one of this extension's own pages
// (dashboard, options), not from a content script running inside a web page.
export function isFromExtensionPage(
  sender: SenderInfo,
  extensionId: string,
  extensionBaseUrl: string
): boolean {
  return sender.id === extensionId && !!sender.url && sender.url.startsWith(extensionBaseUrl);
}

// Validate a log-activity entry sent by a content script. Returns a sanitized
// copy, or undefined when the entry must be rejected.
export function sanitizeLogActivityEntry(
  entry: unknown,
  sender: SenderInfo,
  extensionId: string
): Pick<ActivityEntry, 'url' | 'title' | 'bodyText'> | undefined {
  // Only accept messages from this extension's content script in a top-level frame
  if (sender.id !== extensionId || !sender.tab || sender.frameId !== 0) return undefined;
  const pageUrl = sender.url ?? sender.tab.url;
  if (!pageUrl) return undefined;

  if (typeof entry !== 'object' || entry === null) return undefined;
  const { url, title, bodyText } = entry as Record<string, unknown>;
  if (typeof url !== 'string' || url.length > MAX_URL_LENGTH) return undefined;
  if (typeof title !== 'string') return undefined;
  if (bodyText !== undefined && typeof bodyText !== 'string') return undefined;

  // The recorded URL must belong to the page that sent it
  if (!isSameSiteUrl(url, pageUrl)) return undefined;

  return {
    url,
    title: title.slice(0, MAX_TITLE_LENGTH),
    bodyText: (bodyText ?? '').slice(0, MAX_BODY_TEXT_LENGTH)
  };
}
