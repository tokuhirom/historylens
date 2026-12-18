import { isExcludedUrl, loadExcludedSites } from './config/excluded-sites';
import { loadDomainConfig } from './config/storage';
import type { ActivityEntry, LogActivityMessage, LogActivityResponse } from './types';
import { categorizePage, shouldStoreBodyText } from './utils/categorization';
import { isSameSiteUrl } from './utils/origin';
import { isSameDocument, resolvePageUrl } from './utils/page-url';

// How often to check for client-side (SPA) navigation
const URL_CHECK_INTERVAL_MS = 1000;
// Delay after a SPA navigation so the new title and content can render
const SPA_SETTLE_DELAY_MS = 1500;

let lastLocationHref = location.href;
let lastCanonicalHref: string | undefined;
let lastRecordedUrl: string | undefined;
let pendingRecordTimer: ReturnType<typeof setTimeout> | undefined;

function getCanonicalHref(): string | undefined {
  const canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  const href = canonicalLink?.href;
  // Ignore canonical links that point to another site or a non-web scheme;
  // the background script would reject such an entry anyway
  return href && isSameSiteUrl(href, location.href) ? href : undefined;
}

function isTwitterHost(url: string): boolean {
  const hostname = new URL(url).hostname;
  return ['x.com', 'twitter.com'].some(
    (host) => hostname === host || hostname.endsWith(`.${host}`)
  );
}

async function resolveTitle(url: string): Promise<string> {
  let title = document.title;
  if (!isTwitterHost(url)) return title;

  // Try to get title from og:title meta tag first
  const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute('content');
  if (ogTitle) return ogTitle;

  if (!title || title === 'X' || title === 'Twitter') {
    // Wait a bit for title to update
    await new Promise((resolve) => setTimeout(resolve, 1000));
    title = document.title;

    // If still no good title, try to extract from tweet text
    if (!title || title === 'X' || title === 'Twitter') {
      const tweetText = document.querySelector('[data-testid="tweetText"]')?.textContent;
      if (tweetText) {
        title = `${tweetText.slice(0, 100)}...`;
      }
    }
  }
  return title;
}

// innerText is intentional: it returns only the rendered (visible) text.
function getVisibleBodyText(): string {
  // biome-ignore lint/performance/useDomNodeTextContent: visible text is what we want to index
  return document.body?.innerText?.slice(0, 100000) || '';
}

// Record the current page activity
async function recordPageActivity(isInitialLoad: boolean) {
  // Excluded sites (mail, banks, ...) are never read or recorded
  const excludedSites = await loadExcludedSites();
  if (isExcludedUrl(location.href, excludedSites)) return;

  const canonicalHref = getCanonicalHref();
  const currentUrl = resolvePageUrl(location.href, canonicalHref, lastCanonicalHref, isInitialLoad);
  lastCanonicalHref = canonicalHref;
  if (isExcludedUrl(currentUrl, excludedSites)) return;

  const config = await loadDomainConfig([]);
  const { category, normalizedUrl } = categorizePage(currentUrl, config);

  // Avoid recording the same document twice in a row (e.g. hash-only changes)
  if (lastRecordedUrl && isSameDocument(lastRecordedUrl, normalizedUrl)) return;
  lastRecordedUrl = normalizedUrl;

  const title = await resolveTitle(currentUrl);

  // Only matched (non-ignored) pages keep their body text; unknown and ignored
  // pages are stored with basic info only to save space and protect privacy
  const bodyText = shouldStoreBodyText(category) ? getVisibleBodyText() : '';

  const entry: ActivityEntry = {
    title,
    url: normalizedUrl,
    category,
    bodyText
  };

  chrome.runtime.sendMessage<LogActivityMessage, LogActivityResponse>(
    { type: 'log-activity', entry },
    (res) => {
      // Content scripts log into every page's console, so only report failures
      if (res?.status !== 'ok' && res?.status !== 'skipped') {
        console.error('[HistoryLens] Failed to save activity', res);
      }
    }
  );
}

// Detect client-side navigation. Content scripts run in an isolated world and
// cannot hook the page's history.pushState, so the URL is polled instead.
function checkForNavigation() {
  if (location.href === lastLocationHref) return;
  const previousHref = lastLocationHref;
  lastLocationHref = location.href;
  if (isSameDocument(previousHref, location.href)) return;

  clearTimeout(pendingRecordTimer);
  pendingRecordTimer = setTimeout(() => {
    recordPageActivity(false);
  }, SPA_SETTLE_DELAY_MS);
}

recordPageActivity(true);
setInterval(checkForNavigation, URL_CHECK_INTERVAL_MS);
window.addEventListener('popstate', checkForNavigation);
