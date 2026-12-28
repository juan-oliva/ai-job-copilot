import { expect, test } from '@playwright/test';

test.skip(!!process.env.BASE_URL, 'needs the invented offers of the local database');

test('a search without results can be cleared', async ({ page }) => {
  await page.goto('/offers?q=cobol');
  await expect(page.getByText('No offers match')).toBeVisible();

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).toHaveURL('/offers?country=all');
  await expect(page.getByText('23 offers, newest first')).toBeVisible();
  await expect(page.getByText('Where you can work: all countries')).toBeVisible();
  await expect(page.getByLabel('Title, company or skill')).toHaveValue('');
});
