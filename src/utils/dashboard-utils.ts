import { format } from 'date-fns';
import { enUS } from 'date-fns/locale';

export const formatDateTime = (dateStr: string) => {
  const date = new Date(dateStr);
  return format(date, 'yyyy-MM-dd(EEE) HH:mm', { locale: enUS });
};

export const getDomain = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
};

export const getCategoryIcon = (category: string) => {
  // Extract emoji from category if it starts with one
  const emojiMatch = category.match(
    /^([\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}])/u
  );
  if (emojiMatch) {
    return emojiMatch[1];
  }
  return '📄';
};

// Use Chrome's built-in favicon cache (requires the "favicon" permission) so that
// visited domains are never sent to a third-party favicon service.
export const getFaviconUrl = (url: string, size = 32) => {
  try {
    new URL(url);
  } catch {
    return null;
  }
  const faviconUrl = new URL(chrome.runtime.getURL('/_favicon/'));
  faviconUrl.searchParams.set('pageUrl', url);
  faviconUrl.searchParams.set('size', String(size));
  return faviconUrl.toString();
};
