import { expect, test } from '@playwright/test';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { answer, openPage } from './navigation.js';

test('add subscriptions, see what they cost, be reminded and cancel one', async ({
  page,
}, info) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const films = `Films <b>${info.project.name}</b>`;
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('subscriptions', info.project.name));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await openPage(page, 'Subscriptions');
  await page.getByRole('link', { name: 'Add subscription' }).click();
  await page.getByRole('textbox', { name: 'Service' }).fill(films);
  await page.getByRole('spinbutton', { name: 'Price' }).fill('120');
  await page.getByLabel('Paid', { exact: true }).selectOption('Every year');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Renews on').fill(day(12));
  await page.getByRole('button', { name: 'Add subscription' }).click();
  await expect(page.getByRole('heading', { name: films })).toBeVisible();

  await openPage(page, 'Subscriptions');
  await expect(page.locator('.stat', { hasText: 'Every month' })).toContainText('10.00');
  await expect(page.locator('.stat', { hasText: 'Every year' })).toContainText('120');
  await page.goto('/#/reminders');
  await expect(page.locator('.due', { hasText: films })).toContainText('Renews');
  await page.getByRole('link', { name: films }).click();

  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Cancelled, ends on').fill(day(12));
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.chip', { hasText: 'Cancelled' })).toBeVisible();
  await page.goto('/#/reminders');
  await expect(page.getByRole('heading', { name: 'Reminders', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: films })).toHaveCount(0);

  await openPage(page, 'Subscriptions');
  await page.getByRole('link', { name: films }).click();
  await page.getByRole('button', { name: 'No longer used' }).click();
  await answer(page, 'Move');
  await openPage(page, 'Subscriptions');
  await page.getByRole('link', { name: 'Former subscriptions' }).click();
  await expect(page.getByRole('link', { name: films })).toBeVisible();
  expect(problems).toEqual([]);
});
