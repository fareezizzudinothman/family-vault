import { expect, test } from '@playwright/test';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { openPage } from './navigation.js';

test('prepare emergency information, and find it when it matters', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  const name = `Emergency <i>${info.project.name}</i>`;
  const stat = (label: string) => page.locator('.stat', { hasText: label });
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('emergency', info.project.name));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();

  await openPage(page, 'Family');
  await page.getByRole('link', { name: 'Add a person' }).click();
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Blood group').selectOption('O-');
  await page.getByRole('button', { name: /^(Save|Add person|Add a person)/ }).click();

  await openPage(page, 'Emergency');
  const person = page.locator('.person', { hasText: name });
  await expect(person).toContainText('Not set up yet');
  await person.getByRole('link', { name: 'Set up' }).click();
  await expect(page.getByText(`For ${name}`)).toBeVisible();
  await page.getByLabel('Preferred hospital').fill('Hospital Contoh');
  await page.getByLabel('Phone of the hospital').fill('03-1111 2222');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Instructions').fill('First line\nSecond line');
  await page.getByLabel('Checked on').fill('2020-01-01');
  await page.getByRole('button', { name: 'Add emergency information' }).click();

  await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(stat('Blood group')).toContainText('O-');
  await expect(stat('Checked')).toContainText('More than a year ago');
  await expect(page.getByRole('link', { name: 'Call Hospital Contoh' })).toHaveAttribute(
    'href',
    'tel:0311112222',
  );
  await page.getByRole('button', { name: 'Add allergy' }).click();
  await page.getByLabel('Allergic to').fill('Penicillin');
  await page.getByLabel('How serious').selectOption('severe');
  await page.getByRole('button', { name: 'Save allergy' }).click();
  const allergies = page.locator('.card', { hasText: 'Allergies' });
  await expect(allergies.locator('.chip.urgent')).toHaveText('severe');

  await openPage(page, 'Home');
  await page.getByRole('link', { name: `Emergency information: ${name}` }).click();
  await page.getByRole('button', { name: 'Still correct' }).click();
  await expect(stat('Checked')).toContainText('today');
  await expect(page.getByRole('button', { name: 'Still correct' })).toHaveCount(0);

  // On paper there is the information, but no menu and no buttons.
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByText('Penicillin')).toBeVisible();
  await expect(page.locator('#nav')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Print' })).toBeHidden();
  await page.emulateMedia({ media: 'screen' });

  await openPage(page, 'Emergency');
  await expect(person).toContainText('Checked today');
  await openPage(page, 'Activity');
  await expect(page.getByText(`Opened emergency information (${name})`).first()).toBeVisible();
  expect(problems).toEqual([]);
});
