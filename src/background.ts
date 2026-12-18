import { DEFAULT_CONFIG } from './config/default';
import { isExcludedUrl, loadExcludedSites, onExcludedSitesChanged } from './config/excluded-sites';
import { loadDomainConfig, loadStoredDomainConfig, saveDomainConfig } from './config/storage';
import { openDatabase } from './db';
import type { ActivityEntry, BackgroundMessage, DomainConfig, LogActivityResponse } from './types';
import { categorizePage, isShortLivedCategory, shouldStoreBodyText } from './utils/categorization';
import { isFromExtensionPage, sanitizeLogActivityEntry } from './utils/message-validation';
import { normalizeUrl } from './utils/normalize-url';
import { RecordingSuppressor } from './utils/suppress';

console.log('✅ background.ts loaded');

// Merge new default patterns with existing config
function mergeConfigs(existingConfig: DomainConfig, defaultConfig: DomainConfig): DomainConfig {
  const existingUrls = new Set(existingConfig.map((p) => p.pattern));
  const missingPatterns = defaultConfig.filter((p) => !existingUrls.has(p.pattern));
  return [...existingConfig, ...missingPatterns];
}

// Open dashboard when extension icon is clicked
chrome.action.onClicked.addListener((_tab) => {
  chrome.tabs.create({
    url: chrome.runtime.getURL('dashboard.html')
  });
});

// Initial setup
chrome.runtime.onInstalled.addListener(async (details) => {
  const storedConfig = await loadStoredDomainConfig();

  if (!storedConfig) {
    // First time installation
    await saveDomainConfig(DEFAULT_CONFIG);
  } else if (details.reason === 'update') {
    // Extension updated - merge new defaults with existing config
    const mergedConfig = mergeConfigs(storedConfig, DEFAULT_CONFIG);
    await saveDomainConfig(mergedConfig);
    console.log('✅ Merged new default patterns with existing configuration');
    await renormalizeStoredUrls();
  }

  // Remove entries recorded on sites that are excluded by default
  await purgeExcludedEntries(await loadExcludedSites());
});

// Delete stored entries whose URL belongs to an excluded site
async function purgeExcludedEntries(excludedSites: string[]) {
  if (excludedSites.length === 0) return;
  const db = await openDatabase();
  let deleted = 0;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('activity', 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    const request = tx.objectStore('activity').openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (isExcludedUrl((cursor.value as ActivityEntry).url, excludedSites)) {
        cursor.delete();
        deleted++;
      }
      cursor.continue();
    };
  });
  if (deleted > 0) console.log(`🗑️ Deleted ${deleted} entries on excluded sites`);
}

// When the user adds excluded sites, remove what was already recorded there
onExcludedSitesChanged((sites) => {
  purgeExcludedEntries(sites).catch((error) => {
    console.error('Failed to purge excluded entries:', error);
  });
});

// Re-apply URL normalization to stored entries, so that secrets recorded by
// older versions (tokens, OAuth codes, signatures in the URL) are removed.
async function renormalizeStoredUrls() {
  const db = await openDatabase();
  const allEntries = await new Promise<ActivityEntry[]>((resolve, reject) => {
    const req = db.transaction('activity', 'readonly').objectStore('activity').getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  const changed = allEntries.filter((entry) => normalizeUrl(entry.url) !== entry.url);
  if (changed.length === 0) return;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('activity', 'readwrite');
    const store = tx.objectStore('activity');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);

    for (const entry of changed) {
      store.delete(entry.url);
      // An existing entry under the normalized URL wins, so nothing newer is overwritten
      store.add({ ...entry, url: normalizeUrl(entry.url) }).onerror = (e) => e.preventDefault();
    }
  });
  console.log(`✅ Re-normalized ${changed.length} stored URLs`);
}

// Suppress recording of pages opened from the dashboard
const SUPPRESS_DURATION_MS = 5000;
const suppressor = new RecordingSuppressor(SUPPRESS_DURATION_MS);

// Cleanup old unknown and ignored entries after 7 days
async function cleanupOldEntries() {
  const db = await openDatabase();
  const tx = db.transaction('activity', 'readwrite');
  const store = tx.objectStore('activity');
  const index = store.index('updatedAt');

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const cutoffDate = sevenDaysAgo.toISOString();

  const range = IDBKeyRange.upperBound(cutoffDate);
  const request = index.openCursor(range);

  request.onsuccess = (event) => {
    const cursor = (event.target as IDBRequest).result;
    if (!cursor) return;

    const entry = cursor.value;
    // Delete unknown and ignored entries that are older than 7 days
    if (isShortLivedCategory(entry.category)) {
      cursor.delete();
      console.log(`🗑️ Deleted old ${entry.category} entry: ${entry.url}`);
    }
    cursor.continue();
  };
}

// Recategorize all entries in the activity table
async function recategorizeAllEntries() {
  const db = await openDatabase();
  const config = await loadDomainConfig();

  // Read all entries in one transaction, then close it before awaiting
  const allEntries = await new Promise<ActivityEntry[]>((resolve, reject) => {
    const tx = db.transaction('activity', 'readonly');
    const req = tx.objectStore('activity').getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  console.log(`📊 Recategorizing ${allEntries.length} entries...`);

  const toUpdate = allEntries.filter((entry) => {
    const { category } = categorizePage(entry.url, config);
    return entry.category !== category;
  });

  if (toUpdate.length === 0) {
    console.log('✅ Recategorization complete (no changes needed)');
    return;
  }

  // Write all updates in a single new transaction (no await inside)
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('activity', 'readwrite');
    const store = tx.objectStore('activity');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);

    for (const entry of toUpdate) {
      const { category } = categorizePage(entry.url, config);
      // Drop stored body text when an entry becomes unknown or ignored
      const bodyText = shouldStoreBodyText(category) ? entry.bodyText : '';
      store.put({ ...entry, category, bodyText });
    }
  });

  console.log(`✅ Recategorization complete (${toUpdate.length} entries updated)`);
}

// Run cleanup daily
chrome.alarms.create('daily-maintenance', { periodInMinutes: 24 * 60 });

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'daily-maintenance') {
    cleanupOldEntries();
  }
});

// Cleanup on startup and merge new default patterns
chrome.runtime.onStartup.addListener(async () => {
  // Merge new default patterns if any
  const storedConfig = await loadStoredDomainConfig();
  if (storedConfig) {
    const mergedConfig = mergeConfigs(storedConfig, DEFAULT_CONFIG);
    // Only update if there are new patterns
    if (mergedConfig.length > storedConfig.length) {
      await saveDomainConfig(mergedConfig);
      console.log('✅ Added new default patterns on startup');
    }
  }

  cleanupOldEntries();
});

// Store a page visit reported by the content script
async function logActivity(
  pageEntry: Pick<ActivityEntry, 'url' | 'title' | 'bodyText'>
): Promise<LogActivityResponse> {
  // Categorize here instead of trusting the category sent by the page
  const config = await loadDomainConfig();
  const { category, normalizedUrl } = categorizePage(pageEntry.url, config);
  const db = await openDatabase();

  return new Promise((resolve) => {
    const tx = db.transaction('activity', 'readwrite');
    const store = tx.objectStore('activity');
    const now = new Date().toISOString();

    // Read existing entry first to preserve firstSeenAt on re-visits
    const getReq = store.get(normalizedUrl);
    getReq.onsuccess = () => {
      const existing: ActivityEntry | undefined = getReq.result;
      const entry: ActivityEntry = {
        url: normalizedUrl,
        title: pageEntry.title,
        category,
        bodyText: shouldStoreBodyText(category) ? pageEntry.bodyText || '' : '',
        firstSeenAt: existing?.firstSeenAt ?? now,
        updatedAt: now
      };

      const putReq = store.put(entry);
      putReq.onsuccess = () => resolve({ status: 'ok' });
      putReq.onerror = () => resolve({ status: 'error', error: String(putReq.error) });
    };
    getReq.onerror = () => resolve({ status: 'error', error: String(getReq.error) });
  });
}

// Message listener
chrome.runtime.onMessage.addListener(
  (
    message: BackgroundMessage,
    sender,
    sendResponse: (response: LogActivityResponse) => void
  ): boolean => {
    if (typeof message !== 'object' || message === null) return false;

    // Control messages are only accepted from the extension's own pages
    const fromExtensionPage = isFromExtensionPage(
      sender,
      chrome.runtime.id,
      chrome.runtime.getURL('')
    );

    // ✅ Suppress recording when opened from history
    if (message.type === 'suppress-recording') {
      if (!fromExtensionPage || typeof message.url !== 'string') {
        sendResponse({ status: 'error', error: 'rejected' });
        return false;
      }
      suppressor.suppress(message.url);
      sendResponse({ status: 'ok' });
      return false;
    }

    // Recategorize all entries
    if (message.type === 'recategorize-all') {
      if (!fromExtensionPage) {
        sendResponse({ status: 'error', error: 'rejected' });
        return false;
      }
      console.log('🔄 Recategorizing all entries...');
      recategorizeAllEntries()
        .then(() => {
          sendResponse({ status: 'ok' });
        })
        .catch((error) => {
          console.error('Error recategorizing all:', error);
          sendResponse({ status: 'error', error: String(error) });
        });
      return true;
    }

    if (message.type === 'log-activity') {
      const pageEntry = sanitizeLogActivityEntry(message.entry, sender, chrome.runtime.id);
      if (!pageEntry) {
        console.warn('Rejected log-activity message from', sender.url);
        sendResponse({ status: 'error', error: 'rejected' });
        return false;
      }

      loadExcludedSites()
        .then((excludedSites): LogActivityResponse | Promise<LogActivityResponse> => {
          // Never store anything for excluded sites, even if a page reports it
          if (isExcludedUrl(pageEntry.url, excludedSites)) return { status: 'skipped' };
          if (suppressor.isSuppressed(pageEntry.url)) {
            console.log('🚫 suppressed recording for', pageEntry.url);
            return { status: 'skipped' };
          }
          return logActivity(pageEntry);
        })
        .then(sendResponse)
        .catch((error) => sendResponse({ status: 'error', error: String(error) }));
      return true;
    }

    return false;
  }
);
