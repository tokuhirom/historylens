// Decide which URL represents the current page.
//
// The canonical link is preferred on a full page load. SPAs often leave the
// canonical link of the first page in the DOM after client-side navigation, so
// after such a navigation the canonical link is only trusted when it changed.
export function resolvePageUrl(
  locationHref: string,
  canonicalHref: string | undefined,
  previousCanonicalHref: string | undefined,
  isInitialLoad: boolean
): string {
  if (!canonicalHref) return locationHref;
  if (isInitialLoad) return canonicalHref;
  return canonicalHref !== previousCanonicalHref ? canonicalHref : locationHref;
}

// Return true when two URLs point to the same document (hash changes are ignored).
export function isSameDocument(a: string, b: string): boolean {
  try {
    const urlA = new URL(a);
    const urlB = new URL(b);
    urlA.hash = '';
    urlB.hash = '';
    return urlA.href === urlB.href;
  } catch {
    return a === b;
  }
}
