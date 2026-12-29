import { expect, test } from '@playwright/test';
import { accountFor, E2E_PASSWORD } from './accounts.js';

const background = 'getComputedStyle(document.body).backgroundColor';

test('choose colours in the top right corner and keep them', async ({ page }, info) => {
  await page.goto('/');
  // Also before logging in.
  const button = page.getByRole('button', { name: 'Theme' });
  await expect(button).toBeVisible();
  const box = (await button.boundingBox())!;
  expect(box.y).toBeLessThan(30);
  expect(box.x + box.width).toBeGreaterThan(page.viewportSize()!.width - 60);

  await page.getByLabel('Email').fill(accountFor('theme', info.project.name));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible();

  const normal = await page.evaluate<string>(background);
  const seen = new Set([normal]);
  await button.click();
  for (const name of ['Forest', 'Ocean', 'Plum', 'Clay', 'Graphite']) {
    await page.getByRole('radio', { name }).check();
    seen.add(await page.evaluate<string>(background));
  }
  expect(seen.size).toBe(6);
  await page.getByRole('radio', { name: 'Plum' }).check();
  await page.getByRole('radio', { name: 'Dark' }).check();
  const chosen = await page.evaluate<string>(background);
  expect(seen).not.toContain(chosen);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('radio', { name: 'Plum' })).toBeHidden();
  await expect(button).toBeFocused();

  await page.reload();
  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible();
  expect(await page.evaluate<string>(background)).toBe(chosen);

  // Something damaged in the browser's storage does no harm.
  await page.evaluate("localStorage.setItem('theme', '{broken')");
  await page.reload();
  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible();
  expect(await page.evaluate<string>(background)).toBe(normal);
});
