import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { newestToast, openPage } from './navigation.js';

test('add people, details, a photo and a relationship', async ({ page }, info) => {
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('members', info.project.name));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await openPage(page, 'Family');

  for (const [name, born] of [
    ['Ahmad bin Ali', '1960-03-04'],
    ['Nur <b>Aminah</b>', '1990-05-06'],
  ] as const) {
    await page.getByRole('link', { name: 'Add a person' }).click();
    await page.getByLabel('Full name').fill(name);
    await page.getByLabel('Date of birth').fill(born);
    await page.getByRole('button', { name: 'Add person' }).click();
    await expect(page.getByRole('heading', { name: `Edit ${name}` })).toBeVisible();
    if (name.startsWith('Ahmad')) await page.goto('/#/members');
  }

  const photo = await sharp({ create: { width: 80, height: 80, channels: 3, background: '#284' } })
    .jpeg()
    .toBuffer();
  await page
    .getByLabel('Choose a photo')
    .setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: photo });
  await expect(page.getByRole('button', { name: 'Remove photo' })).toBeVisible();

  await page.getByRole('button', { name: 'Add phone' }).click();
  await page.getByLabel('Number', { exact: true }).fill('not a number');
  const phones = page.locator('section', { hasText: 'Phone numbers' });
  await phones.getByRole('button', { name: 'Save' }).click();
  await expect(phones.getByText('Enter a valid phone number.')).toBeVisible();
  await phones.getByLabel('Number', { exact: true }).fill('+60 12-345 6789');
  await phones.getByRole('button', { name: 'Save' }).click();
  await expect(newestToast(page)).toContainText('Saved.');
  await page.getByRole('button', { name: 'Close message' }).last().click();
  // A second save on the same page must know the new version.
  await page.getByLabel('Nickname').fill('Mina');
  await page.getByRole('button', { name: 'Save details' }).click();
  await expect(newestToast(page)).toContainText('Saved.');
  await page.getByRole('link', { name: 'Done' }).click();

  // Names are shown as text, never as HTML.
  await expect(page.getByRole('heading', { name: 'Nur <b>Aminah</b>' })).toBeVisible();
  await expect(page.getByText('Mina', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '+60 12-345 6789' })).toBeVisible();
  await expect
    .poll(() => page.evaluate<number>("document.querySelector('img.avatar').naturalWidth"))
    .toBe(512);

  await page.getByRole('button', { name: 'Add relative' }).click();
  await page.getByLabel('Relationship').selectOption('parent');
  await page.getByLabel('Person').selectOption({ label: 'Ahmad bin Ali' });
  await page.getByRole('button', { name: 'Save relative' }).click();
  await page.getByRole('link', { name: 'Ahmad bin Ali' }).click();
  await expect(page.getByText('Mina was born')).toBeVisible();
  const fits = await page.evaluate<boolean>(
    'document.documentElement.scrollWidth <= window.innerWidth',
  );
  expect(fits).toBe(true);
  await page.screenshot({ path: info.outputPath('member.png'), fullPage: true });
});
