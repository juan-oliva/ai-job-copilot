import { expect, test } from '@playwright/test';

const FIXTURES = new URL('../apps/api/test/fixtures/', import.meta.url).pathname;

test.beforeEach(({ page }) => page.goto('/cv'));

test('explains what to do with a scanned CV, and a good one then works', async ({ page }) => {
  const file = page.getByLabel(/PDF or DOCX/);
  const upload = page.getByRole('button', { name: 'Upload CV' });
  await file.setInputFiles(`${FIXTURES}scanned.pdf`);
  await upload.click();
  await expect(page.getByRole('alert')).toContainText('Upload a version exported from your editor');

  await file.setInputFiles(`${FIXTURES}cv.docx`);
  await upload.click();
  await expect(page.getByRole('heading', { name: 'Your best matches' })).toBeVisible();
  await expect(page.getByRole('alert')).toBeHidden();
});

test('does not send a file that is too large', async ({ page }) => {
  let uploads = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST') uploads += 1;
  });
  const file = page.getByLabel(/PDF or DOCX/);
  await file.setInputFiles({
    name: 'large.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.alloc(6 * 1024 * 1024),
  });
  await page.getByRole('button', { name: 'Upload CV' }).click();
  await expect(file).toHaveJSProperty('validationMessage', 'Choose a file of up to 5 MB.');
  expect(uploads).toBe(0);
});

test('says so when the connection fails', async ({ page }) => {
  await page.route('**/api/cvs', (route) => route.abort());
  await page.getByLabel(/PDF or DOCX/).setInputFiles(`${FIXTURES}cv.pdf`);
  await page.getByRole('button', { name: 'Upload CV' }).click();
  await expect(page.getByRole('alert')).toContainText('The server couldn’t be reached');
});
