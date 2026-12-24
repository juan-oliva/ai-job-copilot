import { expect, test } from '@playwright/test';

test('the page shows that the API, database and Redis are up', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'AI Job Copilot' })).toBeVisible();
  await expect(page.getByText('API: ok')).toBeVisible();
  await expect(page.getByText('Database: up')).toBeVisible();
  await expect(page.getByText('Redis: up')).toBeVisible();
});
