import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { answer, openPage } from './navigation.js';

test('add a property with a photo and a bill, and a thing in the inventory', async ({
  page,
}, info) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const project = info.project.name;
  const owner = `Owner ${project}`;
  const home = `Home <b>${project}</b>`;
  const ring = `Ring ${project}`;
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('property', project));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await openPage(page, 'Property');
  const added = await page.evaluate(async (fullName) => {
    const response = await fetch('/api/members', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName }),
    });
    return response.status;
  }, owner);
  expect(added).toBe(201);

  await page.getByRole('link', { name: 'Add property' }).click();
  await page.getByLabel('Name', { exact: true }).fill(home);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Price').fill('400000');
  await page.getByLabel(owner, { exact: true }).check();
  await page.getByLabel(`Share of ${owner}`).fill('60');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Payment every month').fill('1500');
  await page.getByRole('button', { name: 'Add property' }).click();
  await expect(page.getByRole('heading', { name: home })).toBeVisible();
  await expect(page.getByText(`${owner} (60%)`)).toBeVisible();

  // The changed share is saved, and nothing else is lost.
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel(`Share of ${owner}`).fill('50');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(`${owner} (50%)`)).toBeVisible();

  await page.getByRole('button', { name: 'Add photos' }).click();
  const picture = await sharp({
    create: {
      width: 60,
      height: 40,
      channels: 3,
      background: project === 'mobile' ? '#264' : '#462',
    },
  })
    .png()
    .toBuffer();
  await page
    .getByLabel('Add new photos')
    .setInputFiles({ name: 'home.png', mimeType: 'image/png', buffer: picture });
  await page.getByRole('button', { name: 'Save photos' }).click();
  await expect(page.getByRole('link', { name: 'Photo 1' })).toBeVisible();

  await page.getByRole('button', { name: 'Add bill' }).click();
  await page.getByLabel('Kind').selectOption('assessment');
  await page.getByLabel('Usual amount').fill('600');
  await page.getByLabel('Paid').selectOption('half_yearly');
  await page.getByLabel('Next payment on').fill(day(20));
  await page.getByRole('button', { name: 'Save bill' }).click();
  await expect(page.locator('.stat', { hasText: 'Bills per month' })).toContainText('100');

  await page.getByRole('button', { name: 'Add valuation' }).click();
  await page.getByLabel('Date').fill(day(-1));
  await page.getByLabel('Value').fill('450000');
  await page.getByRole('button', { name: 'Save valuation' }).click();
  await expect(page.getByText('50,000 more than paid')).toBeVisible();

  await openPage(page, 'Inventory');
  await page.getByRole('link', { name: 'Add thing' }).click();
  await page.getByLabel('Name', { exact: true }).fill(ring);
  await page.getByLabel('Condition').selectOption('Broken');
  await page.getByLabel('Property', { exact: true }).selectOption({ label: home });
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Warranty until').fill(day(25));
  await page.getByRole('button', { name: 'Add thing' }).click();
  await expect(page.getByRole('heading', { name: ring })).toBeVisible();
  await page.getByRole('button', { name: 'Add work' }).click();
  await page.getByLabel('What was done').fill('Polished');
  await page.getByLabel('Done on').fill(day(-2));
  await page.getByRole('button', { name: 'Save work' }).click();
  await expect(page.getByText('Polished')).toBeVisible();

  await openPage(page, 'Inventory');
  await page.getByLabel('Search the inventory').fill('nothing like this');
  await expect(page.getByText('Nothing matches.')).toBeVisible();
  await page.getByLabel('Search the inventory').fill(ring);
  await expect(page.getByRole('row', { name: ring })).toContainText('Broken');
  await page.getByRole('link', { name: 'Warranties' }).click();
  await expect(page.getByRole('link', { name: ring })).toBeVisible();

  await openPage(page, 'Home');
  await expect(page.getByRole('link', { name: `${home}: assessment tax` })).toBeVisible();
  await page.getByRole('link', { name: ring }).click();
  await page.getByRole('button', { name: 'No longer ours' }).click();
  await answer(page, 'Move');
  await expect(page.getByRole('button', { name: 'We have it again' })).toBeVisible();
  await openPage(page, 'Property');
  await expect(page.getByRole('link', { name: home })).toBeVisible();
  await openPage(page, 'Inventory');
  await expect(page.getByText('Nothing here yet')).toBeVisible();
  await page.getByRole('link', { name: 'Former things' }).click();
  await expect(page.getByRole('link', { name: ring })).toBeVisible();
  expect(problems).toEqual([]);
});
