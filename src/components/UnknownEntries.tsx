import type { FunctionalComponent } from 'preact';
import { useState } from 'preact/hooks';
import type { Entry } from '../types/dashboard-types';
import { getDomain } from '../utils/dashboard-utils';
import { CategorizeModal } from './CategorizeModal';

interface UnknownEntriesProps {
  entries: Entry[];
  onCategorized: () => void;
}

export const UnknownEntries: FunctionalComponent<UnknownEntriesProps> = ({
  entries,
  onCategorized
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [categorizeUrl, setCategorizeUrl] = useState<string | null>(null);

  if (entries.length === 0) {
    return null;
  }

  const handleSaved = () => {
    setCategorizeUrl(null);
    onCategorized();
  };

  // Group unknown entries by domain for better organization
  const entriesByDomain = entries.reduce(
    (acc, entry) => {
      const domain = getDomain(entry.url);
      if (!acc[domain]) {
        acc[domain] = [];
      }
      acc[domain].push(entry);
      return acc;
    },
    {} as Record<string, Entry[]>
  );

  return (
    <div class="unknown-entries-section">
      <button
        type="button"
        class="unknown-toggle"
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
      >
        <span class="toggle-icon">{isExpanded ? '▼' : '▶'}</span>
        <span>Uncategorized ({entries.length})</span>
      </button>

      {isExpanded && (
        <div class="unknown-entries-content">
          <p class="unknown-hint">
            These pages don't match any patterns. Click "Categorize" to add a pattern.
          </p>

          <div class="unknown-entries-list">
            {Object.entries(entriesByDomain).map(([domain, domainEntries]) => (
              <div key={domain} class="domain-group">
                <h4>
                  {domain} ({domainEntries.length})
                </h4>
                {domainEntries.slice(0, 3).map((entry) => (
                  <div key={entry.url} class="unknown-entry">
                    <div class="entry-info">
                      <a
                        href={entry.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="entry-title"
                      >
                        {entry.title}
                      </a>
                      <div class="entry-url">{entry.url}</div>
                    </div>
                    <button
                      type="button"
                      class="categorize-button"
                      onClick={() => setCategorizeUrl(entry.url)}
                    >
                      Categorize
                    </button>
                  </div>
                ))}
                {domainEntries.length > 3 && (
                  <div class="more-entries">
                    ...and {domainEntries.length - 3} more from {domain}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {categorizeUrl && (
        <CategorizeModal
          url={categorizeUrl}
          onClose={() => setCategorizeUrl(null)}
          onSave={handleSaved}
        />
      )}
    </div>
  );
};
