import { expect, findEntry, htmlPage, test } from './fixtures';

test('shows recorded pages on the dashboard and finds them by search', async ({
  context,
  serviceWorker,
  extensionId,
  sites
}) => {
  const url = 'https://zenn.dev/alice/articles/dashboard-article';
  sites.serve(
    url,
    htmlPage({ title: 'Dashboard article', body: '<p>A unique phrase: marmalade sunrise</p>' })
  );
  const page = await context.newPage();
  await page.goto(url);
  await expect.poll(() => findEntry(serviceWorker, url), { timeout: 10000 }).toBeDefined();

  const dashboard = await context.newPage();
  await dashboard.goto(`chrome-extension://${extensionId}/dashboard.html`);
  await expect(dashboard.getByText('Dashboard article').first()).toBeVisible();

  await dashboard.getByPlaceholder('Search keywords...').fill('marmalade');
  await expect(dashboard.getByText('Dashboard article').first()).toBeVisible();
});

test('options page loads the default URL patterns', async ({ context, extensionId }) => {
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  const patternInputs = options.getByPlaceholder('URL pattern (e.g., https://example.com/*)');
  await expect(patternInputs.first()).toBeVisible();
  const patterns = await patternInputs.evaluateAll((inputs) =>
    inputs.map((input) => (input as HTMLInputElement).value)
  );
  expect(patterns).toContain('https://zenn.dev/*/articles/*');
});

test('does not re-record a page opened from the dashboard', async ({
  context,
  serviceWorker,
  extensionId,
  sites
}) => {
  const url = 'https://zenn.dev/alice/articles/reopened';
  sites.serve(url, htmlPage({ title: 'Reopened article', body: '<p>Body</p>' }));
  const page = await context.newPage();
  await page.goto(url);
  await expect.poll(() => findEntry(serviceWorker, url), { timeout: 10000 }).toBeDefined();
  const before = await findEntry(serviceWorker, url);

  const dashboard = await context.newPage();
  await dashboard.goto(`chrome-extension://${extensionId}/dashboard.html`);
  const popupPromise = context.waitForEvent('page');
  await dashboard.getByRole('link', { name: 'Reopened article' }).first().click();
  const popup = await popupPromise;
  await popup.waitForLoadState();
  // Give the content script time to report the visit
  await popup.waitForTimeout(2000);

  expect((await findEntry(serviceWorker, url))?.updatedAt).toBe(before?.updatedAt);
});

test('adding an excluded site deletes what was recorded there', async ({
  context,
  serviceWorker,
  extensionId,
  sites
}) => {
  const url = 'https://zenn.dev/alice/articles/to-be-excluded';
  sites.serve(url, htmlPage({ title: 'To be excluded', body: '<p>Body</p>' }));
  const page = await context.newPage();
  await page.goto(url);
  await expect.poll(() => findEntry(serviceWorker, url), { timeout: 10000 }).toBeDefined();

  const optionsPage = await context.newPage();
  await optionsPage.goto(`chrome-extension://${extensionId}/options.html`);
  const excludedSites = optionsPage.locator('textarea').first();
  await expect(excludedSites).toBeVisible();
  await excludedSites.fill(`${await excludedSites.inputValue()}\nzenn.dev`);
  await optionsPage.getByRole('button', { name: 'Save', exact: true }).click();

  await expect.poll(() => findEntry(serviceWorker, url), { timeout: 10000 }).toBeUndefined();
});
