import { expect, test } from '@playwright/test';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { answer, openPage } from './navigation.js';

test('add a vehicle, its road tax and a service, and sell it', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('vehicles', info.project.name));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await openPage(page, 'Vehicles');
  await page.getByRole('link', { name: 'Add vehicle' }).click();

  const number = `E2E ${info.project.name}`.toUpperCase();
  const brand = `Brand <b>${info.project.name}</b>`;
  await page.getByLabel('Registration number').fill(number.toLowerCase());
  await page.getByLabel('Brand').fill(brand);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByLabel('Insurance policy')).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Mileage, in km').fill('9000');
  await page.getByLabel('Next service at, in km').fill('9000');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Payment every month').fill('500');
  await page.getByLabel('Loan ends on').fill(day(400));
  await page.getByRole('button', { name: 'Add vehicle' }).click();

  await expect(page.getByRole('heading', { name: brand })).toBeVisible();
  await expect(page.locator('.plate')).toHaveText(number);
  await expect(page.getByText(/About .* payments/)).toBeVisible();
  await expect(page.getByText('distance reached')).toBeVisible();

  await page.getByRole('button', { name: 'Add road tax' }).click();
  await page.getByLabel('Valid until').fill(day(12));
  await page.getByLabel('Amount').fill('90');
  await page.getByRole('button', { name: 'Save road tax' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.stat', { hasText: 'Road tax until' })).toContainText('in 1');

  // A next date belongs to a service, so it is refused for a repair.
  await page.getByRole('button', { name: 'Add service or repair' }).click();
  await page.getByLabel('Kind').selectOption('repair');
  await page.getByLabel('What was done').fill('Oil change');
  await page.getByLabel('Done on').fill(day(-1));
  await page.getByLabel('Mileage, in km').fill('9100');
  await page.getByLabel('Next service on').fill(day(180));
  await page.getByRole('button', { name: 'Save service or repair' }).click();
  await expect(page.getByText('Only a service has a next service.')).toBeVisible();
  await page.getByLabel('Kind').selectOption('service');
  await page.getByRole('button', { name: 'Save service or repair' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.stat', { hasText: 'Mileage' })).toContainText('9,100 km');
  await expect(page.getByText('distance reached')).toHaveCount(0);

  await openPage(page, 'Home');
  await page.getByRole('link', { name: `${number}: road tax` }).click();
  await page.getByRole('button', { name: 'Mark as sold' }).click();
  await answer(page, 'Mark as sold');
  await expect(page.getByRole('button', { name: 'Not sold after all' })).toBeVisible();
  await openPage(page, 'Vehicles');
  await expect(page.getByRole('link', { name: brand })).toHaveCount(0);
  await page.getByRole('link', { name: 'Sold vehicles' }).click();
  await expect(page.getByRole('link', { name: brand })).toBeVisible();
  // The refused date is the only expected error.
  expect(problems.filter((text) => !/status of 400/.test(text))).toEqual([]);
});
