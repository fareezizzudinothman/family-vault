import { expect, test } from '@playwright/test';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { answer, openPage } from './navigation.js';

test('write a private checklist, tick it, pin it, find it and delete it', async ({
  page,
}, info) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  const title = `List <b>${info.project.name}</b>`;
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('notes', info.project.name));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await openPage(page, 'Notes');
  await page.getByRole('link', { name: 'Add note' }).click();

  await page.getByLabel('Title').fill(title);
  const area = page.getByRole('textbox', { name: 'Text', exact: true });
  await area.click();
  await page.getByRole('button', { name: 'Checklist' }).click();
  // Enter begins the next task, and in an empty one ends the list.
  await page.keyboard.type('Rice');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Milk');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('<img src=x onerror=alert(1)> [bad](javascript:alert(1))');
  await expect(area).toHaveValue(/^- \[ \] Rice\n- \[ \] Milk\n<img/);
  await expect(page.locator('.rich-preview .tasks li')).toHaveCount(2);
  await area.evaluate((node: HTMLTextAreaElement) => node.setSelectionRange(6, 10));
  await page.getByRole('button', { name: 'Bold' }).click();
  await expect(page.locator('.rich-preview strong')).toHaveText('Rice');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('.rich-preview')).toBeHidden();
  await page.getByLabel('Kind').selectOption('Shopping');
  await page.getByLabel('Who sees it').selectOption('Only me');
  await page.getByLabel('Tags').fill('Weekly, food');
  await page.getByRole('button', { name: 'Add note' }).click();

  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByText('Only you see this')).toBeVisible();
  // Text stays text.
  await expect(page.locator('.rich-text img, .rich-text a')).toHaveCount(0);
  await expect(page.locator('.rich-text')).toContainText('<img src=x');

  // Both at once: the second waits for the first.
  await page.getByLabel('Rice').check();
  await page.getByLabel('Milk').check();
  await expect
    .poll(async () => {
      await page.reload();
      await page.getByLabel('Milk').waitFor();
      return page.locator('.tasks input:checked').count();
    })
    .toBe(2);
  await page.getByRole('button', { name: 'Pin', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Unpin' })).toBeVisible();
  await page.getByRole('button', { name: 'Add to favourites' }).click();
  await expect(page.getByRole('button', { name: 'Remove from favourites' })).toBeVisible();

  await openPage(page, 'Home');
  await expect(page.getByRole('link', { name: title })).toBeVisible();
  await openPage(page, 'Notes');
  await page.getByLabel('Search notes').fill('no such words');
  await expect(page.getByText('No note matches.')).toBeVisible();
  await page.getByLabel('Search notes').fill('milk');
  await page.getByLabel('Show').selectOption('My favourites');
  await page.getByLabel('Tag').selectOption('weekly');
  await expect(page.getByText('2 of 2 done')).toBeVisible();

  await page.getByRole('link', { name: title }).click();
  await page.getByRole('button', { name: 'Move to trash' }).click();
  await answer(page, 'Move to trash');
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await answer(page, 'Delete for good');
  await expect(page.getByText('The trash is empty')).toBeVisible();
  expect(problems).toEqual([]);
});
