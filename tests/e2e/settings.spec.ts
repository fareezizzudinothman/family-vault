import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { openPage } from './navigation.js';

// Settings apply to the whole server, so this test must leave shared ones as they were.
test('see the start page and change settings', async ({ page }, info) => {
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('settings', info.project.name));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Aminah' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Upcoming birthdays' })).toBeVisible();
  await expect(page.getByText('Logged in').first()).toBeVisible();
  await page.screenshot({ path: info.outputPath('dashboard.png'), fullPage: true });

  await openPage(page, 'Settings');
  const general = page.locator('section', { has: page.getByRole('heading', { name: 'General' }) });
  await general.getByLabel('Name of the app').fill('Rumah Kita');
  await general.getByRole('button').click();
  // Desktop and mobile run together, so the other one may have saved in between.
  await expect(async () => {
    if (await general.getByRole('alert').getByText('Someone else').isVisible()) {
      await page.reload();
      await general.getByLabel('Name of the app').fill('Rumah Kita');
      await general.getByRole('button').click();
    }
    await expect(general.getByRole('status')).toHaveText('Saved.', { timeout: 1000 });
  }).toPass();
  await expect(page.locator('.app-name')).toHaveText('Rumah Kita');

  const modules = page.locator('section', { has: page.getByRole('heading', { name: 'Modules' }) });
  await modules.getByLabel('Documents').selectOption('off');
  page.once('dialog', (dialog) => void dialog.dismiss());
  await modules.getByRole('button').click();
  await expect(modules.getByText('Nothing was changed.')).toBeVisible();

  await page.getByRole('button', { name: 'Test connection' }).click();
  await expect(page.getByText(/^Working\. Answered in/)).toBeVisible();
  await page.getByLabel('Move files to another folder').fill('/does/not/exist');
  await page.getByRole('button', { name: 'Check folder' }).click();
  await expect(page.getByText('This folder does not exist on the server.')).toBeVisible();
  const folder = await mkdtemp(path.join(tmpdir(), 'family-vault-e2e-move-'));
  await mkdir(path.join(folder, 'empty'));
  await page.getByLabel('Move files to another folder').fill(path.join(folder, 'empty'));
  await page.getByRole('button', { name: 'Check folder' }).click();
  await expect(page.getByRole('button', { name: 'Copy and switch' })).toBeVisible();
  await rm(folder, { recursive: true });

  const fits = await page.evaluate<boolean>(
    'document.documentElement.scrollWidth <= window.innerWidth',
  );
  expect(fits).toBe(true);
  await page.screenshot({ path: info.outputPath('settings.png'), fullPage: true });
});
