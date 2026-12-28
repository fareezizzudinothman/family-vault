import { expect, test } from '@playwright/test';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { answer, openPage } from './navigation.js';

test('add a policy, a payment and a claim, and end it', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('insurance', info.project.name));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible();

  const name = `Insured ${info.project.name}`;
  await page.goto('/#/members/new');
  await page.getByLabel('Full name').fill(name);
  await page.getByRole('button', { name: 'Add person' }).click();
  await expect(page.getByRole('heading', { name: `Edit ${name}` })).toBeVisible();

  await openPage(page, 'Insurance');
  await page.getByRole('link', { name: 'Add policy' }).click();
  const plan = `Plan <b>${info.project.name}</b>`;
  const soon = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
  // A step with an empty required field cannot be left.
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Step 1 of 4: Policy')).toBeVisible();
  await page.getByLabel('Kind').selectOption('medical');
  await page.getByLabel('Insurance company').fill('Contoh');
  await page.getByLabel('Name of the plan').fill(plan);
  await page.screenshot({ path: info.outputPath('wizard.png') });
  // Enter goes to the next step, it does not save.
  await page.getByLabel('Policy number').press('Enter');
  await expect(page.getByText('Step 2 of 4: People')).toBeVisible();
  await page.getByRole('checkbox', { name }).check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('spinbutton', { name: 'Cover' }).fill('100000');
  await page.getByRole('spinbutton', { name: 'Premium' }).fill('120.50');
  await page.getByLabel('Next renewal').fill(soon);
  // Problems found by the server lead back to the step with the field.
  await page.getByLabel('Started on').fill('2030-01-01');
  await page.getByLabel('Expires on').fill('2029-01-01');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Add policy' }).click();
  await expect(page.getByText('Step 3 of 4: Cover and dates')).toBeVisible();
  await expect(page.getByLabel('Expires on')).toBeFocused();
  await page.getByLabel('Started on').fill('');
  await page.getByLabel('Expires on').fill('');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Add policy' }).click();
  await expect(page.getByRole('heading', { name: plan })).toBeVisible();
  await expect(page.getByText(/120\.50 · Every month/)).toBeVisible();

  // Escape closes the drawer without saving.
  await page.getByRole('button', { name: 'Add payment' }).click();
  await expect(page.getByRole('dialog', { name: 'Add payment' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add payment' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath('drawer.png') });
  await page.getByLabel('Paid on').fill('2025-01-31');
  await page.getByLabel('Amount').fill('120.5');
  await page.getByRole('button', { name: 'Save payment' }).click();
  await page.getByRole('button', { name: 'Add claim' }).click();
  await page.getByLabel('What for').fill('Clinic visit');
  await page.getByLabel('Claimed on').fill('2025-02-01');
  await page.getByLabel('Amount claimed').fill('80');
  await page.getByRole('button', { name: 'Save claim' }).click();
  await expect(page.getByText(/claimed .*80\.00/)).toBeVisible();

  await openPage(page, 'Insurance');
  const row = page.locator('li', { hasText: name });
  await expect(row).toContainText('Medical');
  await expect(row).toContainText('100,000');
  await page.waitForTimeout(1100);
  await page.screenshot({ path: info.outputPath('insurance.png'), fullPage: true });
  await openPage(page, 'Home');
  await expect(page.locator('.due', { hasText: plan })).toContainText(/in (19|20|21) days/);

  await page.getByRole('link', { name: plan }).click();
  await page.getByRole('button', { name: 'Mark as ended' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath('modal.png') });
  await answer(page, 'Cancel');
  await expect(page.getByRole('button', { name: 'Make active again' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Mark as ended' }).click();
  await answer(page, 'Mark as ended');
  await expect(page.getByRole('button', { name: 'Make active again' })).toBeVisible();
  await openPage(page, 'Insurance');
  await expect(row).toContainText('No insurance recorded');
  await page.getByRole('link', { name: 'Ended policies' }).click();
  await expect(page.getByRole('link', { name: plan })).toBeVisible();
  // The refused date is the only expected error.
  expect(problems.filter((text) => !/status of 400/.test(text))).toEqual([]);
});

test('the menu works with the keyboard, and nothing moves on request', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('motion', info.project.name));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible();
  await expect(page.locator('.map-stop').first()).toBeVisible();
  expect(await page.evaluate<number>('document.getAnimations().length')).toBe(0);

  // The map leads to every section.
  const map = page.getByRole('navigation', { name: 'Route map' });
  await expect(map.getByRole('link')).toHaveCount(6);
  // The middle of the whole link is on its line, where other lines pass.
  await map.getByRole('link', { name: 'Insurance' }).locator('.map-area').click();
  await expect(page.getByRole('heading', { name: 'Insurance', exact: true })).toBeVisible();

  if (info.project.name === 'mobile') {
    const menu = page.getByRole('button', { name: 'Menu' });
    const settings = page.locator('#nav').getByRole('link', { name: 'Settings' });
    await expect(settings).toBeHidden();
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(settings).toBeVisible();
    await page.screenshot({ path: info.outputPath('menu.png') });
    await page.keyboard.press('Escape');
    await expect(settings).toBeHidden();
    await expect(menu).toBeFocused();
  }
});
