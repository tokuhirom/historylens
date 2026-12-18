// Query parameters that only track where a visit came from
const TRACKING_PARAM_PATTERNS = [/^utm_/, /^fbclid$/, /^gclid$/, /^mc_eid$/, /^igshid$/];

function isTrackingParam(name: string): boolean {
  return TRACKING_PARAM_PATTERNS.some((pattern) => pattern.test(name));
}

// Query parameters that can carry credentials or one-time secrets
// (OAuth callbacks, password reset links, pre-signed URLs, magic links).
// They must not be stored in the history or show up in exports.
const SENSITIVE_PARAM_PATTERNS = [
  /token/i, // token, access_token, id_token, refresh_token, reset_token, ...
  /secret/i, // secret, client_secret
  /passw(or)?d/i,
  /^pwd$/i,
  /^code$/i, // OAuth authorization code
  /^state$/i, // OAuth state
  /^nonce$/i,
  /^otp$/i,
  /^api_?key$/i,
  /^session(_?id)?$/i,
  /^auth$/i,
  /^ticket$/i,
  /^sig(nature)?$/i,
  /^x-amz-(credential|signature|security-token)$/i,
  /^x-goog-(credential|signature)$/i
];

export function isSensitiveParam(name: string): boolean {
  return SENSITIVE_PARAM_PATTERNS.some((pattern) => pattern.test(name));
}

// Implicit OAuth flows return tokens in the fragment (#access_token=...)
function hashContainsSensitiveParam(hash: string): boolean {
  if (!hash.includes('=')) return false;
  const params = new URLSearchParams(hash.slice(1));
  return [...params.keys()].some(isSensitiveParam);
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

  // Remove tracking and sensitive parameters
  for (const name of [...urlObj.searchParams.keys()]) {
    if (isTrackingParam(name) || isSensitiveParam(name)) urlObj.searchParams.delete(name);
  }
  if (hashContainsSensitiveParam(urlObj.hash)) {
    urlObj.hash = '';
  }

  return urlObj.toString();
}
