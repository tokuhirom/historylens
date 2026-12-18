// Return true for http(s) URLs. Other schemes (javascript:, data:, file:, ...)
// must never be stored, because stored URLs are rendered as links.
export function isWebUrl(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

function stripWww(hostname: string): string {
  return hostname.startsWith('www.') ? hostname.slice(4) : hostname;
}

// Return true when a page at `pageUrl` may claim `claimedUrl` as its own URL
// (e.g. via <link rel="canonical">). The hosts must be the same, ignoring a
// leading "www.", or one must be a subdomain of the other. This stops a page
// from writing entries for an unrelated site, while still allowing common
// canonical setups such as example.com -> www.example.com.
export function isSameSiteUrl(claimedUrl: string, pageUrl: string): boolean {
  if (!isWebUrl(claimedUrl) || !isWebUrl(pageUrl)) return false;
  const claimedHost = stripWww(new URL(claimedUrl).hostname);
  const pageHost = stripWww(new URL(pageUrl).hostname);
  return (
    claimedHost === pageHost ||
    claimedHost.endsWith(`.${pageHost}`) ||
    pageHost.endsWith(`.${claimedHost}`)
  );
}
