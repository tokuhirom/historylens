import type { DomainConfig, UrlPattern } from '../types';
import { DEFAULT_CONFIG } from './default';

// Legacy layout: the whole config in a single key. chrome.storage.sync limits
// each item to 8KB (QUOTA_BYTES_PER_ITEM), so a growing config would fail to save.
const LEGACY_CONFIG_KEY = 'domainConfig';
// Current layout: the config is split into chunks stored under separate keys.
const CHUNK_COUNT_KEY = 'domainConfigChunkCount';
const CHUNK_KEY_PREFIX = 'domainConfigChunk.';
// Stay well below the 8192-byte per-item quota (key length + JSON value)
const MAX_CHUNK_BYTES = 7000;

const encoder = new TextEncoder();

function chunkKey(index: number): string {
  return `${CHUNK_KEY_PREFIX}${index}`;
}

function byteSize(key: string, value: unknown): number {
  return encoder.encode(key).length + encoder.encode(JSON.stringify(value)).length;
}

// Split the config into chunks that each fit within the per-item quota.
export function splitIntoChunks(
  config: DomainConfig,
  maxChunkBytes = MAX_CHUNK_BYTES
): DomainConfig[] {
  const chunks: DomainConfig[] = [];
  let current: UrlPattern[] = [];

  for (const pattern of config) {
    const candidate = [...current, pattern];
    if (current.length > 0 && byteSize(chunkKey(chunks.length), candidate) > maxChunkBytes) {
      chunks.push(current);
      current = [pattern];
    } else {
      current = candidate;
    }
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

// Load the URL pattern configuration. Returns `undefined` when nothing has been saved yet.
export async function loadStoredDomainConfig(): Promise<DomainConfig | undefined> {
  const countResult = await chrome.storage.sync.get([CHUNK_COUNT_KEY, LEGACY_CONFIG_KEY]);
  const chunkCount = countResult[CHUNK_COUNT_KEY];

  if (typeof chunkCount === 'number') {
    const keys = Array.from({ length: chunkCount }, (_, i) => chunkKey(i));
    const chunkResult = keys.length > 0 ? await chrome.storage.sync.get(keys) : {};
    return keys.flatMap((key) => {
      const chunk = chunkResult[key];
      return Array.isArray(chunk) ? (chunk as DomainConfig) : [];
    });
  }

  const legacy = countResult[LEGACY_CONFIG_KEY];
  return Array.isArray(legacy) ? (legacy as DomainConfig) : undefined;
}

// Load the URL pattern configuration, falling back to the given default.
export async function loadDomainConfig(
  fallback: DomainConfig = DEFAULT_CONFIG
): Promise<DomainConfig> {
  return (await loadStoredDomainConfig()) ?? fallback;
}

// Persist the URL pattern configuration as quota-safe chunks.
export async function saveDomainConfig(config: DomainConfig): Promise<void> {
  const previous = await chrome.storage.sync.get(CHUNK_COUNT_KEY);
  const previousCount =
    typeof previous[CHUNK_COUNT_KEY] === 'number' ? previous[CHUNK_COUNT_KEY] : 0;

  const chunks = splitIntoChunks(config);
  const items: Record<string, unknown> = { [CHUNK_COUNT_KEY]: chunks.length };
  chunks.forEach((chunk, i) => {
    items[chunkKey(i)] = chunk;
  });
  await chrome.storage.sync.set(items);

  // Remove the legacy single-key config and chunks that are no longer used
  const staleKeys = [LEGACY_CONFIG_KEY];
  for (let i = chunks.length; i < previousCount; i++) {
    staleKeys.push(chunkKey(i));
  }
  await chrome.storage.sync.remove(staleKeys);
}
