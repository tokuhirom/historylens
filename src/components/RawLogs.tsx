import type { FunctionalComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { openDatabase } from '../db';
import type { Entry } from '../types/dashboard-types';
import { isIgnoredCategory, isUnknownCategory } from '../utils/categorization';
import {
  formatDateTime,
  getCategoryIcon,
  getDomain,
  getFaviconUrl
} from '../utils/dashboard-utils';
import { CategorizeModal } from './CategorizeModal';

export const RawLogs: FunctionalComponent = () => {
  const [logs, setLogs] = useState<Entry[]>([]);
  const [page, setPage] = useState(0);
  const [categorizeUrl, setCategorizeUrl] = useState<string | null>(null);
  const ITEMS_PER_PAGE = 50;

  // Incremented to force a reload of the current page
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function fetchRawLogs() {
      try {
        const db = await openDatabase();
        const index = db
          .transaction('activity', 'readonly')
          .objectStore('activity')
          .index('updatedAt');

        // Walk the entries in reverse chronological order, skipping earlier pages
        const entries = await new Promise<Entry[]>((resolve, reject) => {
          const result: Entry[] = [];
          let skipped = page === 0;
          const req = index.openCursor(null, 'prev');
          req.onsuccess = () => {
            const cursor = req.result;
            if (!cursor) {
              resolve(result);
              return;
            }
            if (!skipped) {
              skipped = true;
              cursor.advance(page * ITEMS_PER_PAGE);
              return;
            }
            result.push(cursor.value);
            if (result.length >= ITEMS_PER_PAGE) {
              resolve(result);
              return;
            }
            cursor.continue();
          };
          req.onerror = () => reject(req.error);
        });

        if (!cancelled) setLogs(entries);
      } catch (error) {
        console.error('Error fetching logs:', error);
      }
    }

    fetchRawLogs();
    return () => {
      cancelled = true;
    };
  }, [page, reloadKey]);

  const handleCategorized = () => {
    setCategorizeUrl(null);
    // Reload the current page to show updated categories
    setReloadKey((key) => key + 1);
  };

  return (
    <div class="raw-logs">
      <h2>All Browsing History</h2>
      <div class="log-list">
        {logs.map((entry) => {
          const isUnknown = isUnknownCategory(entry.category);
          const isIgnored = isIgnoredCategory(entry.category);

          if (isUnknown) {
            return (
              <div key={entry.url} class="raw-log-entry unknown-log-entry">
                <img
                  src={getFaviconUrl(entry.url) || ''}
                  class="favicon"
                  alt=""
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                  }}
                />
                <span class="log-icon">{getCategoryIcon(entry.category)}</span>
                <span class="log-datetime">{formatDateTime(entry.updatedAt)}</span>
                <a
                  href={entry.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="log-title"
                  onClick={() =>
                    chrome.runtime.sendMessage({ type: 'suppress-recording', url: entry.url })
                  }
                >
                  {entry.title || 'No Title'}
                </a>
                <span class="log-domain">({getDomain(entry.url)})</span>
                <button
                  type="button"
                  class="categorize-button"
                  onClick={() => setCategorizeUrl(entry.url)}
                >
                  Categorize
                </button>
              </div>
            );
          }

          return (
            <a
              key={entry.url}
              href={entry.url}
              target="_blank"
              rel="noopener noreferrer"
              class={`raw-log-entry ${isIgnored ? 'ignored-entry' : ''}`}
              onClick={() =>
                chrome.runtime.sendMessage({ type: 'suppress-recording', url: entry.url })
              }
            >
              <img
                src={getFaviconUrl(entry.url) || ''}
                class="favicon"
                alt=""
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
              <span class="log-icon">{getCategoryIcon(entry.category)}</span>
              <span class="log-datetime">{formatDateTime(entry.updatedAt)}</span>
              <span class="log-title">{entry.title || 'No Title'}</span>
              <span class="log-domain">({getDomain(entry.url)})</span>
            </a>
          );
        })}
      </div>
      <div class="pagination">
        <button
          type="button"
          onClick={() => setPage((p) => Math.max(0, p - 1))}
          disabled={page === 0}
        >
          ← Previous
        </button>
        <span>Page {page + 1}</span>
        <button
          type="button"
          onClick={() => setPage((p) => p + 1)}
          disabled={logs.length < ITEMS_PER_PAGE}
        >
          Next →
        </button>
      </div>

      {categorizeUrl && (
        <CategorizeModal
          url={categorizeUrl}
          onClose={() => setCategorizeUrl(null)}
          onSave={handleCategorized}
        />
      )}
    </div>
  );
};
