import { expect, test, type Page } from '@playwright/test';
import { accountFor, E2E_PASSWORD } from './accounts.js';

async function logIn(page: Page, email: string) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: /^Hello/ })).toBeVisible();
}

test('invite someone, give them access, then deactivate them', async ({ page, browser }, info) => {
  const guestEmail = `guest.${info.project.name}@example.com`;
  await logIn(page, accountFor('people', info.project.name));
  await page.getByRole('link', { name: 'Accounts' }).click();
  await page.getByLabel('Email').fill(guestEmail);
  await expect(page.getByLabel('Role')).toHaveValue('viewer');
  await page.getByRole('button', { name: 'Invite' }).click();
  const link = await page.locator('.code-block').innerText();

  const guestContext = await browser.newContext({ baseURL: info.project.use.baseURL! });
  const guest = await guestContext.newPage();
  await guest.goto(`/${link.slice(link.indexOf('#'))}`);
  await expect(guest.getByText(guestEmail)).toBeVisible();
  expect(guest.url()).not.toContain('token');
  await guest.getByLabel('Your name').fill('Siti');
  await guest.getByLabel('Password').fill(E2E_PASSWORD);
  await guest.getByRole('button', { name: 'Create account' }).click();
  await expect(guest.getByRole('status')).toHaveText('Account created. You can log in now.');
  await logIn(guest, guestEmail);
  await expect(guest.getByRole('link', { name: 'Accounts' })).toBeHidden();

  await page.reload();
  await page.getByRole('link', { name: 'Siti' }).click();
  await page.getByLabel('See who has an account').selectOption('yes');
  await expect(page.getByRole('status')).toHaveText('Saved.');
  await guest.reload();
  await guest.getByRole('link', { name: 'Accounts' }).click();
  await expect(guest.getByRole('heading', { name: 'Who can log in' })).toBeVisible();
  await expect(guest.getByRole('heading', { name: 'Invite someone' })).toBeHidden();

  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Deactivate account' }).click();
  await expect(page.getByRole('status')).toHaveText('Account deactivated.');
  // The next thing the guest does ends their visit.
  await guest.getByRole('link', { name: 'My account' }).click();
  await expect(guest.getByRole('status')).toContainText('You were logged out');

  await page.getByRole('link', { name: 'Activity' }).click();
  await expect(page.getByText('Changed permissions').first()).toBeVisible();
  const fits = await page.evaluate<boolean>(
    'document.documentElement.scrollWidth <= window.innerWidth',
  );
  expect(fits).toBe(true);
  await guestContext.close();
});
