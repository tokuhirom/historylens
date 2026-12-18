import { type FunctionalComponent, render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { RawLogs } from './components/RawLogs';
import { SearchResults } from './components/SearchResults';
import { WeeklyReport } from './components/WeeklyReport';
import { openDatabase } from './db';
import type { Entry } from './types/dashboard-types';
import {
  createSearchIndex,
  type SearchIndex,
  type SearchResult,
  searchEntries
} from './utils/search';

// Wait for the user to stop typing before searching
const SEARCH_DEBOUNCE_MS = 200;

async function loadAllEntries(): Promise<Entry[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const req = db.transaction('activity', 'readonly').objectStore('activity').getAll();
    req.onsuccess = () => resolve(req.result as Entry[]);
    req.onerror = () => reject(req.error);
  });
}

const Dashboard: FunctionalComponent = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [activeTab, setActiveTab] = useState<'weekly' | 'raw'>('weekly');
  const [isRecategorizing, setIsRecategorizing] = useState(false);
  // The index is built lazily on the first search and reused afterwards
  const searchIndexRef = useRef<Promise<SearchIndex> | null>(null);

  useEffect(() => {
    if (searchQuery.trim() === '') {
      setSearchResults([]);
      // Drop the cached index so the next search picks up newly recorded pages
      searchIndexRef.current = null;
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!searchIndexRef.current) {
        searchIndexRef.current = loadAllEntries().then(createSearchIndex);
      }
      try {
        const index = await searchIndexRef.current;
        if (!cancelled) setSearchResults(searchEntries(index, searchQuery));
      } catch (error) {
        searchIndexRef.current = null;
        console.error('Search failed:', error);
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const handleRecategorize = async () => {
    if (isRecategorizing) return;

    setIsRecategorizing(true);
    try {
      // The background responds once recategorization has finished
      await chrome.runtime.sendMessage({ type: 'recategorize-all' });

      // Reload the page to show updated data
      window.location.reload();
    } catch (error) {
      console.error('Recategorization error:', error);
      setIsRecategorizing(false);
    }
  };

  return (
    <div id="dashboard">
      <div class="header">
        <h1>HistoryLens</h1>
        <div class="search-row">
          <input
            type="search"
            placeholder="Search keywords..."
            value={searchQuery}
            onInput={(e) => setSearchQuery((e.currentTarget as HTMLInputElement).value)}
          />
          <button
            type="button"
            onClick={handleRecategorize}
            disabled={isRecategorizing}
            class="recategorize-button"
          >
            {isRecategorizing ? '🔄 Recategorizing...' : '🔄 Recategorize All'}
          </button>
        </div>
      </div>

      {searchQuery.trim() ? (
        <SearchResults results={searchResults} />
      ) : (
        <>
          <div class="tabs">
            <button
              type="button"
              class={`tab ${activeTab === 'weekly' ? 'active' : ''}`}
              onClick={() => setActiveTab('weekly')}
            >
              📅 Weekly View
            </button>
            <button
              type="button"
              class={`tab ${activeTab === 'raw' ? 'active' : ''}`}
              onClick={() => setActiveTab('raw')}
            >
              📜 All History
            </button>
          </div>

          {activeTab === 'weekly' ? <WeeklyReport /> : <RawLogs />}
        </>
      )}
    </div>
  );
};

render(<Dashboard />, document.body);
