import { expect, test, type Page } from '@playwright/test';

test.skip(!!process.env.BASE_URL, 'needs the invented offers of the local database');

const FIXTURES = new URL('../apps/api/test/fixtures/', import.meta.url).pathname;

async function uploadCv(page: Page) {
  await page.goto('/cv');
  await page.getByLabel(/PDF or DOCX/).setInputFiles(`${FIXTURES}cv.pdf`);
  await page.getByRole('button', { name: 'Upload CV' }).click();
}

test('uploading a CV shows the best offers for the chosen countries', async ({ page }) => {
  await uploadCv(page);
  await expect(page).toHaveURL('/matches');
  await expect(page.getByText('1 offer, best match first')).toBeVisible();

  await page.getByText('Where you can work: Spain').click();
  await page.getByRole('checkbox', { name: 'Spain' }).uncheck();
  await expect(page).toHaveURL('/matches?country=all');
  await expect(page.getByText('10 offers, best match first')).toBeVisible();
  const first = page.getByRole('main').getByRole('listitem').first();
  await expect(first.getByRole('heading')).toHaveText('1. TypeScript Developer');
  await expect(first).toContainText('Matching skills: TypeScript');

  await first.getByRole('link', { name: 'TypeScript Developer' }).click();
  await page.getByRole('link', { name: '← Your matches' }).click();
  await expect(page).toHaveURL('/matches?country=all');
});

test('asks for a CV first', async ({ page }) => {
  await page.goto('/matches');
  await page.getByRole('main').getByRole('link', { name: 'Upload your CV' }).click();
  await expect(page).toHaveURL('/cv');
});

test('can try again when Voyage fails, without a new upload', async ({ page }) => {
  await page.route('**/api/matches?*', (route) =>
    route.fulfill({
      status: 502,
      json: {
        code: 'EMBEDDINGS_FAILED',
        message: 'Couldn’t be matched right now.',
        requestId: '1',
      },
    }),
  );
  await uploadCv(page);
  await expect(page.getByRole('alert')).toContainText('Couldn’t be matched right now.');

  await page.unroute('**/api/matches?*');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('link', { name: 'TypeScript Developer' })).toBeVisible();
  await expect(page.getByRole('alert')).toBeHidden();
});
