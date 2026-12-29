import { expect, test } from '@playwright/test';

test('shows that every part is working', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));

  await page.goto('/#/status');
  await expect(page.getByRole('heading', { name: 'System status' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Everything is working.');
  await expect(page.getByText('Working', { exact: true })).toHaveCount(3);

  const overflow = await page.evaluate<boolean>(
    'document.documentElement.scrollWidth > window.innerWidth',
  );
  expect(overflow).toBe(false);
  expect(problems).toEqual([]);
});

test('shows a database failure and recovers on "Check again"', async ({ page }) => {
  await page.route('**/api/health/ready', (route) =>
    route.fulfill({
      status: 503,
      json: { data: { status: 'down', checks: { database: 'down', storage: 'up' } } },
    }),
  );
  await page.goto('/#/status');
  await expect(page.getByRole('status')).toHaveText('Something needs attention.');
  await expect(page.getByText('Not available')).toHaveCount(1);

  await page.unroute('**/api/health/ready');
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(page.getByRole('status')).toHaveText('Everything is working.');
});

test('shows when the server cannot be reached', async ({ page }) => {
  await page.route('**/api/health/ready', (route) => route.abort());
  await page.goto('/#/status');
  await expect(page.getByText('Not available')).toHaveCount(1);
  await expect(page.getByText('Unknown')).toHaveCount(2);
});
