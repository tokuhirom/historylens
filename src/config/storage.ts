import type { DomainConfig } from '../types';
import { DEFAULT_CONFIG } from './default';

const DOMAIN_CONFIG_KEY = 'domainConfig';

// Load the URL pattern configuration. Returns `undefined` when nothing has been saved yet.
export async function loadStoredDomainConfig(): Promise<DomainConfig | undefined> {
  const result = await chrome.storage.sync.get(DOMAIN_CONFIG_KEY);
  const value = result[DOMAIN_CONFIG_KEY];
  return Array.isArray(value) ? (value as DomainConfig) : undefined;
}

// Load the URL pattern configuration, falling back to the given default.
export async function loadDomainConfig(
  fallback: DomainConfig = DEFAULT_CONFIG
): Promise<DomainConfig> {
  return (await loadStoredDomainConfig()) ?? fallback;
}

// Persist the URL pattern configuration.
export async function saveDomainConfig(config: DomainConfig): Promise<void> {
  await chrome.storage.sync.set({ [DOMAIN_CONFIG_KEY]: config });
}
