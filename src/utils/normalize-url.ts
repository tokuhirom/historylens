// Query parameters that only track where a visit came from
const TRACKING_PARAM_PATTERNS = [/^utm_/, /^fbclid$/, /^gclid$/, /^mc_eid$/, /^igshid$/];

function isTrackingParam(name: string): boolean {
  return TRACKING_PARAM_PATTERNS.some((pattern) => pattern.test(name));
}

// Normalize a URL so that visits to the same document share one entry.
// Rules are based on the URL itself, not on the user-editable category label.
export function normalizeUrl(url: string): string {
  let urlObj: URL;
  try {
    urlObj = new URL(url);
  } catch {
    return url;
  }

  // Confluence: keep only pageId on viewpage.action URLs
  if (urlObj.pathname.endsWith('/pages/viewpage.action')) {
    const pageId = urlObj.searchParams.get('pageId');
    if (pageId) {
      urlObj.search = '';
      urlObj.searchParams.set('pageId', pageId);
    }
  }

  // GitHub (and GitHub Enterprise) pull requests: drop the comment anchor
  if (/\/pull\/\d+/.test(urlObj.pathname)) {
    urlObj.hash = '';
  }

  // Remove tracking parameters
  for (const name of [...urlObj.searchParams.keys()]) {
    if (isTrackingParam(name)) urlObj.searchParams.delete(name);
  }

  return urlObj.toString();
}
