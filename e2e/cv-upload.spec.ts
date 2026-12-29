import { expect, test } from '@playwright/test';

const FIXTURES = new URL('../apps/api/test/fixtures/', import.meta.url).pathname;

test('names who processes the CV, shows its skills, then deletes it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Upload your CV' }).click();
  const privacy = page.getByRole('region', { name: 'Privacy' });
  await expect(privacy).toContainText('Voyage');
  await expect(privacy).toContainText('Anthropic');

  await page.getByLabel(/PDF or DOCX/).setInputFiles(`${FIXTURES}cv.pdf`);
  await page.getByRole('button', { name: 'Upload CV' }).click();
  await expect(page).toHaveURL('/matches');
  await page.getByRole('link', { name: 'Your CV', exact: true }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'TypeScript' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Skills found' })).toBeVisible();

  await page.getByRole('button', { name: 'Delete my CV' }).click();
  await expect(page.getByText('Your CV was deleted.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Skills found' })).toBeHidden();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Upload CV' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Skills found' })).toBeHidden();
  expect((await page.request.get('/api/cvs/current')).status()).toBe(404);
});
