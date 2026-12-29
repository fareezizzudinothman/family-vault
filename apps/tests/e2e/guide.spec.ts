import { expect, test } from '@playwright/test';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { openPage } from './navigation.js';

test('every page explains itself', async ({ page }, info) => {
  await page.goto('/');
  const button = page.getByRole('button', { name: 'Guide' });
  const panel = page.locator('dialog.drawer');
  await button.click();
  await expect(panel.getByRole('heading', { name: 'Guide: Log in' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(button).toBeFocused();

  await page.getByLabel('Email').fill(accountFor('guide', info.project.name));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await openPage(page, 'Property');
  await button.click();
  await expect(panel.getByRole('heading', { name: 'Guide: Property' })).toBeVisible();
  await expect(panel.locator('li').first()).toHaveText('Press Add property.');
  // The panel is not wider than the screen.
  const wide = await panel.evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  await panel.getByRole('button', { name: 'Close' }).click();

  // The guide follows the page, also behind a form.
  await openPage(page, 'Inventory');
  await page.getByRole('link', { name: 'Add thing' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Kept');
  await button.click();
  await expect(panel.getByRole('heading', { name: 'Guide: Add or change a thing' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Kept');
});
