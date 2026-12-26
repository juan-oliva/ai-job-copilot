import { expect, test } from '@playwright/test';

const HEALTH = '**/api/health';

test.beforeEach(({ page }) => page.clock.install());

test('shows an error when the API never answers, and the retry button works', async ({ page }) => {
  await page.route(HEALTH, () => {});
  await page.goto('/');
  await page.clock.runFor(1000);
  await expect(page.getByText('Waking up the server')).toBeVisible();

  await page.clock.runFor(120_000);
  await expect(page.getByRole('alert')).toContainText('The server isn’t responding');
  await expect(page.getByText('Waking up the server')).toBeHidden();
  await expect(page.getByText('API: unreachable')).toBeVisible();

  // Not `unroute`: that would also release the hanging request, and the page would recover alone.
  await page.route(HEALTH, (route) => route.continue());
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('API: ok')).toBeVisible();
  await expect(page.getByRole('alert')).toBeHidden();
});

test('recovers by itself, then stops asking', async ({ page }) => {
  let requests = 0;
  let awake = false;
  await page.route(HEALTH, async (route) => {
    requests += 1;
    if (awake) await route.continue();
    else await route.fulfill({ contentType: 'text/html', body: '<h1>Service waking up</h1>' });
  });
  await page.goto('/');
  await page.clock.runFor(1000);
  await expect(page.getByText('Waking up the server')).toBeVisible();

  awake = true;
  await page.clock.runFor(3000);
  await expect(page.getByText('API: ok')).toBeVisible();
  await expect(page.getByText('Waking up the server')).toBeHidden();

  const requestsWhenReady = requests;
  await page.clock.runFor(60_000);
  expect(requests).toBe(requestsWhenReady);
});
