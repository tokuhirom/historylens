import { beforeEach, describe, expect, test } from 'vitest';
import type { DomainConfig } from '../types';
import { loadStoredDomainConfig, saveDomainConfig, splitIntoChunks } from './storage';

// In-memory replacement for chrome.storage.sync
let store: Record<string, unknown>;

beforeEach(() => {
  store = {};
  const pick = (keys: string | string[]) =>
    Object.fromEntries(
      (Array.isArray(keys) ? keys : [keys]).filter((k) => k in store).map((k) => [k, store[k]])
    );
  globalThis.chrome = {
    storage: {
      sync: {
        get: async (keys: string | string[]) => pick(keys),
        set: async (items: Record<string, unknown>) => {
          Object.assign(store, items);
        },
        remove: async (keys: string | string[]) => {
          for (const k of Array.isArray(keys) ? keys : [keys]) delete store[k];
        }
      }
    }
  } as unknown as typeof chrome;
});

function makeConfig(count: number): DomainConfig {
  return Array.from({ length: count }, (_, i) => ({
    pattern: `https://example-${i}.com/some/long/path/*`,
    category: '📝 Read Article'
  }));
}

describe('splitIntoChunks', () => {
  test('keeps every chunk under the size limit and preserves order', () => {
    const config = makeConfig(500);
    const chunks = splitIntoChunks(config, 1000);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(new TextEncoder().encode(JSON.stringify(chunk)).length).toBeLessThan(1000);
    }
    expect(chunks.flat()).toEqual(config);
  });

  test('returns no chunks for an empty config', () => {
    expect(splitIntoChunks([])).toEqual([]);
  });
});

describe('domain config storage', () => {
  test('returns undefined when nothing is stored', async () => {
    expect(await loadStoredDomainConfig()).toBeUndefined();
  });

  test('reads the legacy single-key config', async () => {
    const config = makeConfig(3);
    store.domainConfig = config;
    expect(await loadStoredDomainConfig()).toEqual(config);
  });

  test('round-trips a large config and migrates away from the legacy key', async () => {
    store.domainConfig = makeConfig(3);
    const config = makeConfig(500);
    await saveDomainConfig(config);

    expect(store.domainConfig).toBeUndefined();
    for (const [key, value] of Object.entries(store)) {
      const size = new TextEncoder().encode(key + JSON.stringify(value)).length;
      expect(size).toBeLessThan(8192);
    }
    expect(await loadStoredDomainConfig()).toEqual(config);
  });

  test('removes stale chunks when the config shrinks', async () => {
    await saveDomainConfig(makeConfig(500));
    await saveDomainConfig(makeConfig(2));
    expect(Object.keys(store).sort()).toEqual(['domainConfigChunk.0', 'domainConfigChunkCount']);
    expect(await loadStoredDomainConfig()).toEqual(makeConfig(2));
  });

  test('stores an empty config as zero chunks', async () => {
    await saveDomainConfig([]);
    expect(await loadStoredDomainConfig()).toEqual([]);
  });
});
