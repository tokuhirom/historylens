import type { DomainConfig } from '../types';
import { normalizeUrl } from './normalize-url';

export const UNKNOWN_CATEGORY = 'unknown';

// Categories whose label contains "ignored" (e.g. "🚫 Ignored") mark pages the user does not care about
export function isIgnoredCategory(category: string): boolean {
  return category.toLowerCase().includes('ignored');
}

export function isUnknownCategory(category: string): boolean {
  return category === UNKNOWN_CATEGORY;
}

// Body text is only kept for pages that matched a real (non-ignored) category
export function shouldStoreBodyText(category: string): boolean {
  return !isUnknownCategory(category) && !isIgnoredCategory(category);
}

// Unknown and ignored entries are only kept for a short period
export function isShortLivedCategory(category: string): boolean {
  return isUnknownCategory(category) || isIgnoredCategory(category);
}

interface CategorizedPage {
  category: string;
  normalizedUrl: string;
}

// URL pattern matching function
function matchesPattern(url: string, pattern: string): boolean {
  // Convert wildcards to RegExp
  const regexPattern = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&') // Escape special characters except *
    .replace(/\*/g, '.*'); // Convert * to .*

  const regex = new RegExp(`^${regexPattern}$`);
  return regex.test(url);
}

// Categorize the current page based on URL patterns and domain configuration
export function categorizePage(url: string, config: DomainConfig): CategorizedPage {
  const normalizedUrl = normalizeUrl(url);

  for (const pattern of config) {
    if (matchesPattern(url, pattern.pattern)) {
      return { category: pattern.category, normalizedUrl };
    }
  }

  return { category: UNKNOWN_CATEGORY, normalizedUrl };
}
