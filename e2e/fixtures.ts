import path from 'node:path';
import { type BrowserContext, test as base, chromium, type Worker } from '@playwright/test';

// Stored activity entry, as written by the background script
export interface StoredEntry {
  url: string;
  title: string;
  category: string;
  bodyText: string;
  firstSeenAt: string;
  updatedAt: string;
}

const EXTENSION_PATH = path.resolve(import.meta.dirname, '../dist');

// Pages served for fake HTTPS sites, keyed by URL without the hash.
// Tests register pages with `sites.serve()` before navigating.
export class FakeSites {
  private readonly pages = new Map<string, string>();

  serve(url: string, html: string) {
    const key = new URL(url);
    key.hash = '';
    this.pages.set(key.href, html);
  }

  lookup(url: string): string | undefined {
    const key = new URL(url);
    key.hash = '';
    return this.pages.get(key.href);
  }
}

export function htmlPage(options: { title: string; body: string; head?: string; script?: string }) {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>${options.title}</title>
${options.head ?? ''}
</head>
<body>
${options.body}
${options.script ? `<script>${options.script}</script>` : ''}
</body>
</html>`;
}

type Fixtures = {
  context: BrowserContext;
  serviceWorker: Worker;
  extensionId: string;
  sites: FakeSites;
};

export const test = base.extend<Fixtures>({
  // A fresh browser profile with the built extension loaded for every test
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires an object pattern here
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      // The bundled Chromium (not the headless shell) is required for extensions
      channel: 'chromium',
      executablePath: process.env.HISTORYLENS_E2E_CHROMIUM || undefined,
      args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`]
    });
    await use(context);
    await context.close();
  },

  serviceWorker: async ({ context }, use) => {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker');
    // Wait until onInstalled has written the default configuration
    await expectEventually(async () => {
      const keys = await worker.evaluate(async () => Object.keys(await chrome.storage.sync.get()));
      return keys.length > 0;
    });
    await use(worker);
  },

  extensionId: async ({ serviceWorker }, use) => {
    await use(new URL(serviceWorker.url()).host);
  },

  // Every request goes to fake sites served from memory: tests never touch the network
  sites: async ({ context }, use) => {
    const sites = new FakeSites();
    await context.route(/^https?:\/\//, async (route) => {
      const html = sites.lookup(route.request().url());
      if (html === undefined) {
        await route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    });
    await use(sites);
  }
});

export { expect } from '@playwright/test';

async function expectEventually(check: () => Promise<boolean>, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Condition was not met in time');
}

// Read every stored entry straight from the extension's IndexedDB
export async function readEntries(serviceWorker: Worker): Promise<StoredEntry[]> {
  return serviceWorker.evaluate(
    () =>
      new Promise<StoredEntry[]>((resolve, reject) => {
        const open = indexedDB.open('HistoryLensDB');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('activity')) {
            db.close();
            resolve([]);
            return;
          }
          const req = db.transaction('activity', 'readonly').objectStore('activity').getAll();
          req.onsuccess = () => {
            db.close();
            resolve(req.result);
          };
          req.onerror = () => reject(req.error);
        };
      })
  );
}

export async function findEntry(
  serviceWorker: Worker,
  url: string
): Promise<StoredEntry | undefined> {
  const entries = await readEntries(serviceWorker);
  return entries.find((entry) => entry.url === url);
}
