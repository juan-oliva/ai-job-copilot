import { expect, test } from '@playwright/test';

test.skip(!!process.env.BASE_URL, 'needs the invented offers of the local database');

const SOURCE = 'https://himalayas.app/companies/example/jobs/0';
const APPLY = `${SOURCE}?from=api&ref=a%20b`;

test('every offer links to Himalayas and to its unchanged apply link', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Browse offers' }).click();
  await expect(page.getByRole('status').getByText('1 offer, newest first')).toBeVisible();
  const card = page.getByRole('listitem').filter({ hasText: 'TypeScript Developer' });
  await expect(card).toContainText('Northwind · Portugal, Spain · €40,000–€50,000 a year');
  await expect(card.getByRole('link', { name: 'Apply' })).toHaveAttribute('href', APPLY);
  await expect(card.getByRole('link', { name: 'Himalayas' })).toHaveAttribute('href', SOURCE);

  await card.getByRole('link', { name: 'TypeScript Developer' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TypeScript Developer');
  await expect(page.getByText('<b>Not bold</b>')).toBeVisible();
  for (const link of await page.getByRole('link', { name: 'Apply' }).all()) {
    await expect(link).toHaveAttribute('href', APPLY);
  }
  for (const link of await page.getByRole('link', { name: 'Himalayas' }).all()) {
    await expect(link).toHaveAttribute('href', SOURCE);
  }
});

test('keeps the filters in the address, through the back button and a reload', async ({ page }) => {
  await page.goto('/offers');
  await page.getByText('Where you can work: Spain').click();
  await page.getByRole('checkbox', { name: 'Germany' }).check();
  await page.getByRole('checkbox', { name: 'Spain' }).uncheck();
  await page.getByLabel('Title, company or skill').fill('platform');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL('/offers?q=platform&country=DE');

  await page.getByRole('link', { name: 'Berlin Platform Engineer' }).click();
  await page.getByRole('link', { name: 'All offers' }).click();
  await expect(page).toHaveURL('/offers?q=platform&country=DE');

  await page.reload();
  await expect(page.getByText('1 offer, newest first')).toBeVisible();
  await expect(page.getByLabel('Title, company or skill')).toHaveValue('platform');
  // Past the offer and the search, to the list before it.
  for (let step = 0; step < 3; step++) await page.goBack();
  await expect(page).toHaveURL('/offers?country=DE');
  await expect(page.getByLabel('Title, company or skill')).toHaveValue('');
});

test('moves between pages', async ({ page }) => {
  await page.goto('/offers?country=US');
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
  await page.getByRole('link', { name: 'Next' }).click();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Apply' })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Next' })).toBeHidden();
});

test('explains when an offer is closed or missing', async ({ page }) => {
  const statuses: number[] = [];
  page.on('response', (response) => {
    if (response.url().includes('/api/offers/')) statuses.push(response.status());
  });
  await page.goto('/offers/3');
  await expect(page.getByRole('heading', { name: 'no longer open' })).toBeVisible();
  await page.goto('/offers/999999');
  await expect(page.getByRole('heading', { name: 'Offer not found' })).toBeVisible();
  expect(statuses).toEqual([410, 404]);
});

test('waits for a sleeping server before loading offers', async ({ page }) => {
  await page.clock.install();
  let awake = false;
  await page.route('**/api/health', (route) =>
    awake ? route.continue() : route.fulfill({ contentType: 'text/html', body: '<h1>Waking</h1>' }),
  );
  await page.goto('/offers');
  await page.clock.runFor(1000);
  await expect(page.getByText('Waking up the server')).toBeVisible();
  awake = true;
  await page.clock.runFor(3000);
  await expect(page.getByRole('link', { name: 'TypeScript Developer' })).toBeVisible();
});

test('recovers when loading fails', async ({ page }) => {
  await page.clock.install();
  let attempts = 0;
  await page.route('**/api/offers?*', (route) => {
    attempts += 1;
    return route.abort();
  });
  await page.goto('/offers');
  for (const attempt of [1, 2, 3]) {
    await expect.poll(() => attempts).toBe(attempt);
    await page.clock.runFor(5000);
  }
  await expect(page.getByRole('alert')).toContainText('couldn’t be loaded');

  await page.unroute('**/api/offers?*');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('link', { name: 'TypeScript Developer' })).toBeVisible();
  await expect(page.getByRole('alert')).toBeHidden();
});
