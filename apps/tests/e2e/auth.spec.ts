import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { codeFromKey } from '../helpers/totp.js';
import { accountFor, E2E_PASSWORD, OUTBOX } from './accounts.js';
import { openPage } from './navigation.js';

async function logIn(page: Page, email: string, password = E2E_PASSWORD) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}
const greeting = (page: Page) => page.getByRole('heading', { name: 'Hello, Aminah' });
const openAccount = (page: Page) => openPage(page, 'My account');
const noSidewaysScroll = async (page: Page) =>
  expect(
    await page.evaluate<boolean>('document.documentElement.scrollWidth <= window.innerWidth'),
  ).toBe(true);

test('log in, reload, change password and log out', async ({ page }, info) => {
  const email = accountFor('login', info.project.name);
  await page.goto('/');
  await logIn(page, email, 'wrong password');
  await expect(page.getByRole('alert')).toHaveText('The email or password is not correct.');
  await logIn(page, email);
  await expect(greeting(page)).toBeVisible();
  await page.reload();
  await expect(greeting(page)).toBeVisible();
  await noSidewaysScroll(page);

  await openAccount(page);
  await page.getByLabel('Current password').fill('wrong password');
  await page.getByLabel('New password').fill('window cactus train 9');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('The password is not correct.')).toBeVisible();
  await page.getByLabel('Current password').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed.')).toBeVisible();

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await page.goBack();
  await expect(greeting(page)).toBeHidden();
});

test('reset a forgotten password from the email link', async ({ page }, info) => {
  const email = accountFor('reset', info.project.name);
  await page.goto('/');
  await page.getByRole('link', { name: 'Forgot your password?' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

  let link: string | undefined;
  await expect
    .poll(async () => {
      const files = await readdir(OUTBOX).catch(() => []);
      const mails = await Promise.all(files.map((f) => readFile(path.join(OUTBOX, f), 'utf8')));
      const mail = mails.find((text) => text.includes(`To: ${email}`));
      link = mail && /#\/reset\?token=\S+/.exec(mail)?.[0];
      return link;
    })
    .toBeTruthy();

  await page.goto(`/${link}`);
  await page.getByLabel('New password').fill('window cactus train 9');
  expect(page.url()).not.toContain('token');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('status')).toContainText('Log in with your new password');
  await logIn(page, email, 'window cactus train 9');
  await expect(greeting(page)).toBeVisible();
});

test('turn on two-step login and use it', async ({ page }, info) => {
  const email = accountFor('mfa', info.project.name);
  await page.goto('/');
  await logIn(page, email);
  await openAccount(page);
  await page.getByLabel('Your password').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Turn on' }).click();
  const key = await page.locator('.code-block').innerText();
  await page.getByLabel('Code').fill(codeFromKey(key));
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.locator('.code-block li')).toHaveCount(10);
  await noSidewaysScroll(page);
  await page.getByRole('button', { name: 'I saved them' }).click();
  await expect(page.getByRole('button', { name: 'Turn off' })).toBeVisible();

  await page.getByRole('button', { name: 'Log out' }).click();
  await logIn(page, email);
  await page.getByLabel('Code').fill('000000');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert')).toHaveText('That code is not correct.');
  await page.getByLabel('Code').fill(codeFromKey(key, 1));
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(greeting(page)).toBeVisible();
});

test('return to the login page when the session has ended', async ({ page, context }, info) => {
  await page.goto('/');
  await logIn(page, accountFor('expired', info.project.name));
  await expect(greeting(page)).toBeVisible();
  await openAccount(page);
  await expect(page.getByLabel('Your password')).toBeVisible();
  await context.clearCookies();
  await page.getByLabel('Your password').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Turn on' }).click();
  await expect(page.getByRole('status')).toContainText('You were logged out');
});
