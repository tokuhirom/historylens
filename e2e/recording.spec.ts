import { expect, findEntry, htmlPage, readEntries, test } from './fixtures';

// The content script waits 1.5s after a client-side navigation before recording
const RECORD_TIMEOUT_MS = 10000;

test('records a page that matches a URL pattern, with its body text', async ({
  context,
  serviceWorker,
  sites
}) => {
  const url = 'https://zenn.dev/alice/articles/e2e-article';
  sites.serve(
    url,
    htmlPage({ title: 'An article about E2E', body: '<p>Playwright loads the extension.</p>' })
  );

  const page = await context.newPage();
  await page.goto(url);

  await expect
    .poll(() => findEntry(serviceWorker, url), { timeout: RECORD_TIMEOUT_MS })
    .toMatchObject({
      title: 'An article about E2E',
      category: '📝 Read Article',
      bodyText: expect.stringContaining('Playwright loads the extension.')
    });
});

test('records an unmatched page as unknown without body text', async ({
  context,
  serviceWorker,
  sites
}) => {
  const url = 'https://unknown.example/some/page';
  sites.serve(url, htmlPage({ title: 'Unknown page', body: '<p>Private notes</p>' }));

  const page = await context.newPage();
  await page.goto(url);

  await expect
    .poll(() => findEntry(serviceWorker, url), { timeout: RECORD_TIMEOUT_MS })
    .toMatchObject({ title: 'Unknown page', category: 'unknown', bodyText: '' });
});

test('records client-side (SPA) navigation', async ({ context, serviceWorker, sites }) => {
  const firstUrl = 'https://zenn.dev/alice/articles/spa-first';
  const secondUrl = 'https://zenn.dev/alice/articles/spa-second';
  sites.serve(
    firstUrl,
    htmlPage({
      title: 'First article',
      body: '<main id="content"><p>First body</p></main>',
      script: `
        window.goToSecond = () => {
          history.pushState({}, '', '/alice/articles/spa-second');
          document.title = 'Second article';
          document.getElementById('content').innerHTML = '<p>Second body</p>';
        };
      `
    })
  );

  const page = await context.newPage();
  await page.goto(firstUrl);
  await expect
    .poll(() => findEntry(serviceWorker, firstUrl), { timeout: RECORD_TIMEOUT_MS })
    .toMatchObject({ title: 'First article' });

  await page.evaluate(() => (window as unknown as { goToSecond: () => void }).goToSecond());

  await expect
    .poll(() => findEntry(serviceWorker, secondUrl), { timeout: RECORD_TIMEOUT_MS })
    .toMatchObject({
      title: 'Second article',
      category: '📝 Read Article',
      bodyText: expect.stringContaining('Second body')
    });
});

test('ignores hash-only changes', async ({ context, serviceWorker, sites }) => {
  const url = 'https://zenn.dev/alice/articles/hash-page';
  sites.serve(url, htmlPage({ title: 'Hash page', body: '<h2 id="section">Section</h2>' }));

  const page = await context.newPage();
  await page.goto(url);
  await expect
    .poll(() => findEntry(serviceWorker, url), { timeout: RECORD_TIMEOUT_MS })
    .toBeDefined();

  await page.evaluate(() => {
    location.hash = 'section';
  });
  // Longer than the URL polling interval plus the SPA settle delay
  await page.waitForTimeout(3500);

  const urls = (await readEntries(serviceWorker)).map((entry) => entry.url);
  expect(urls).toEqual([url]);
});

test('prefers a same-site canonical link on page load', async ({
  context,
  serviceWorker,
  sites
}) => {
  const url = 'https://zenn.dev/alice/articles/canonical?ref=feed';
  const canonical = 'https://zenn.dev/alice/articles/canonical';
  sites.serve(
    url,
    htmlPage({
      title: 'Canonical page',
      head: `<link rel="canonical" href="${canonical}">`,
      body: '<p>Body</p>'
    })
  );

  const page = await context.newPage();
  await page.goto(url);

  await expect
    .poll(() => findEntry(serviceWorker, canonical), { timeout: RECORD_TIMEOUT_MS })
    .toMatchObject({ title: 'Canonical page' });
});

test('ignores a canonical link that points to another site', async ({
  context,
  serviceWorker,
  sites
}) => {
  const url = 'https://evil.example/fake-article';
  sites.serve(
    url,
    htmlPage({
      title: 'Spoofed canonical',
      head: '<link rel="canonical" href="https://zenn.dev/alice/articles/spoofed">',
      body: '<p>Body</p>'
    })
  );

  const page = await context.newPage();
  await page.goto(url);

  await expect
    .poll(() => findEntry(serviceWorker, url), { timeout: RECORD_TIMEOUT_MS })
    .toMatchObject({ title: 'Spoofed canonical', category: 'unknown' });
  const urls = (await readEntries(serviceWorker)).map((entry) => entry.url);
  expect(urls).not.toContain('https://zenn.dev/alice/articles/spoofed');
});

test('strips secrets and tracking parameters from recorded URLs', async ({
  context,
  serviceWorker,
  sites
}) => {
  const url = 'https://zenn.dev/alice/articles/secret?id=42&access_token=abc&code=xyz&utm_source=x';
  sites.serve(url, htmlPage({ title: 'Secret URL', body: '<p>Body</p>' }));

  const page = await context.newPage();
  await page.goto(url);

  await expect
    .poll(() => findEntry(serviceWorker, 'https://zenn.dev/alice/articles/secret?id=42'), {
      timeout: RECORD_TIMEOUT_MS
    })
    .toMatchObject({ title: 'Secret URL' });
  const urls = (await readEntries(serviceWorker)).map((entry) => entry.url);
  expect(urls.join('\n')).not.toMatch(/abc|xyz|utm_source/);
});

test('never records excluded sites', async ({ context, serviceWorker, sites }) => {
  const excludedUrl = 'https://mail.google.com/mail/u/0/#inbox';
  const controlUrl = 'https://zenn.dev/alice/articles/after-mail';
  sites.serve(excludedUrl, htmlPage({ title: 'Inbox', body: '<p>Secret mail</p>' }));
  sites.serve(controlUrl, htmlPage({ title: 'After mail', body: '<p>Body</p>' }));

  const page = await context.newPage();
  await page.goto(excludedUrl);
  // Record a normal page afterwards, so we know the content script had time to run
  const controlPage = await context.newPage();
  await controlPage.goto(controlUrl);
  await expect
    .poll(() => findEntry(serviceWorker, controlUrl), { timeout: RECORD_TIMEOUT_MS })
    .toBeDefined();
  await page.waitForTimeout(1000);

  const urls = (await readEntries(serviceWorker)).map((entry) => entry.url);
  expect(urls.some((entryUrl) => entryUrl.includes('mail.google.com'))).toBe(false);
});

test('rejects entries that a page reports for another site', async ({
  context,
  serviceWorker,
  extensionId,
  sites
}) => {
  // Not externally_connectable: a web page cannot message the extension at all
  const url = 'https://evil.example/try-message';
  sites.serve(url, htmlPage({ title: 'Try message', body: '<p>Body</p>' }));
  const page = await context.newPage();
  await page.goto(url);

  const canMessage = await page.evaluate((id) => {
    const runtime = (globalThis as { chrome?: { runtime?: { sendMessage?: unknown } } }).chrome
      ?.runtime;
    if (typeof runtime?.sendMessage !== 'function') return false;
    try {
      (runtime.sendMessage as (id: string, message: unknown) => unknown)(id, {
        type: 'log-activity',
        entry: { url: 'https://zenn.dev/alice/articles/forged', title: 'Forged', bodyText: '' }
      });
      return true;
    } catch {
      return false;
    }
  }, extensionId);
  expect(canMessage).toBe(false);

  await expect
    .poll(() => findEntry(serviceWorker, url), { timeout: RECORD_TIMEOUT_MS })
    .toBeDefined();
  const urls = (await readEntries(serviceWorker)).map((entry) => entry.url);
  expect(urls).not.toContain('https://zenn.dev/alice/articles/forged');
});
