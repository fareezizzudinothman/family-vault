import { expect, test } from '@playwright/test';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { answer, openPage } from './navigation.js';

test('add a contact, find it, reach it and make it a favourite', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    // One mistake below is refused on purpose.
    if (message.type() === 'error' && !message.text().includes('400')) {
      problems.push(message.text());
    }
  });
  const project = info.project.name;
  const [clinic, plumber] = [`Clinic <b>${project}</b>`, `Plumber ${project}`];
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('contacts', project));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();

  const add = async (name: string, kind: string, whatsapp: string) => {
    await openPage(page, 'Contacts');
    await page.getByRole('link', { name: 'Add contact' }).click();
    await page.getByLabel('Name', { exact: true }).fill(name);
    const kinds = page.getByRole('combobox', { name: 'Kind' });
    await kinds.fill(kind);
    await page.getByRole('option', { name: kind }).click();
    await page.getByLabel('Phone', { exact: true }).fill('+60 3-1111 2222');
    await page.getByLabel('WhatsApp').fill(whatsapp);
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByLabel('Email').fill('office@example.com');
    await page.getByRole('button', { name: 'Add contact' }).click();
  };
  await add(plumber, 'Repairs and services', '012-345');
  await expect(page.getByText('Start with + and the country code.')).toBeVisible();
  await page.getByLabel('WhatsApp').fill('+60 12-345 6789');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Add contact' }).click();
  await expect(page.getByRole('heading', { name: plumber })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Call', exact: true })).toHaveAttribute(
    'href',
    'tel:+60311112222',
  );
  await add(clinic, 'Hospital or clinic', '');
  await expect(page.getByRole('heading', { name: clinic })).toBeVisible();
  await page.getByRole('button', { name: 'Add to favourites' }).click();
  await expect(page.getByRole('button', { name: 'Remove from favourites' })).toBeVisible();

  await openPage(page, 'Contacts');
  const group = (title: string) =>
    page.locator('.card', { has: page.getByRole('heading', { name: title, exact: true }) });
  await expect(group('Favourites').getByRole('link', { name: clinic, exact: true })).toBeVisible();
  const chat = group('Home and car').getByRole('link', { name: `WhatsApp ${plumber}` });
  await expect(chat).toHaveAttribute('href', 'https://wa.me/60123456789');
  await expect(chat).toHaveAttribute('rel', 'noopener noreferrer');

  await page.getByLabel('Search contacts').fill(`plumber services`);
  await expect(page.getByRole('link', { name: plumber, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: clinic, exact: true })).toHaveCount(0);
  await page.getByLabel('Show').selectOption('Health');
  await expect(page.getByText('Nobody matches.')).toBeVisible();
  await page.getByLabel('Search contacts').fill('');
  await page.getByRole('link', { name: clinic, exact: true }).click();
  await page.getByRole('button', { name: 'No longer needed' }).click();
  await answer(page, 'Move');
  await expect(page.getByRole('button', { name: 'Needed again' })).toBeVisible();
  await openPage(page, 'Contacts');
  await page.getByRole('link', { name: 'Former contacts' }).click();
  await expect(page.getByRole('link', { name: clinic, exact: true })).toBeVisible();
  expect(problems).toEqual([]);
});
