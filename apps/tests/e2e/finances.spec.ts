import { expect, test } from '@playwright/test';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { answer, openPage } from './navigation.js';

test('add savings, a loan and a commitment, and see them added up', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    // One mistake below is refused on purpose.
    if (message.type() === 'error' && !message.text().includes('400')) {
      problems.push(message.text());
    }
  });
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const project = info.project.name;
  const [fund, loan, lessons] = [`Fund <b>${project}</b>`, `Loan ${project}`, `Lessons ${project}`];
  const stat = (label: string) => page.locator('.stat', { hasText: label });
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('finances', project));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();

  await openPage(page, 'Finances');
  await page.getByRole('link', { name: 'Add savings' }).click();
  await page.getByLabel('Name', { exact: true }).fill(fund);
  await page.getByLabel('Kind').selectOption('investment');
  await page.getByLabel('Last 4 digits').fill('12a4');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Paid in').fill('105000');
  await page.getByRole('button', { name: 'Add savings' }).click();
  // A mistake in an earlier step is shown there.
  await expect(page.getByText('Enter only the last 4 digits.')).toBeVisible();
  await page.getByLabel('Last 4 digits').fill('1234');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Add savings' }).click();
  await expect(page.getByRole('heading', { name: fund })).toBeVisible();
  for (const [offset, value] of [
    [-90, '105200'],
    [-1, '106000'],
  ] as const) {
    await page.getByRole('button', { name: 'Add balance' }).click();
    await page.getByLabel('Date').fill(day(offset));
    await page.getByLabel('Balance or value').fill(value);
    await page.getByRole('button', { name: 'Save balance' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await expect(stat('Gain')).toContainText('1,000');
  const chart = page.getByRole('img', { name: /Balance\. 2 values/ });
  await expect(chart).toBeVisible();
  // The scale must not be cut off, which would show wrong amounts.
  const cutOff = await chart.evaluate(
    (svg) =>
      [...svg.querySelectorAll('text')].filter(
        (label) => label.getBoundingClientRect().left < svg.getBoundingClientRect().left,
      ).length,
  );
  expect(cutOff).toBe(0);

  await openPage(page, 'Finances');
  await page.getByRole('link', { name: 'Add loan' }).click();
  await page.getByLabel('Name', { exact: true }).fill(loan);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Loan amount').fill('2000');
  await page.getByLabel('Payment every month').fill('100');
  await page.getByRole('button', { name: 'Add loan' }).click();
  await expect(stat('Still to pay')).toContainText('estimate');
  await page.getByRole('button', { name: 'Add payment' }).click();
  await expect(page.getByLabel('Amount')).toHaveValue('100');
  await page.getByLabel('Still to pay after this').fill('1500');
  await page.getByRole('button', { name: 'Save payment' }).click();
  await expect(stat('Still to pay')).toContainText('25% paid back');

  await openPage(page, 'Finances');
  await page.getByRole('link', { name: 'Add commitment' }).click();
  await page.getByLabel('Name', { exact: true }).fill(lessons);
  await page.getByLabel('Amount').fill('300');
  await page.getByLabel('Paid', { exact: true }).selectOption('quarterly');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Next payment on').fill(day(4));
  await page.getByRole('button', { name: 'Add commitment' }).click();
  await expect(stat('Per month')).toContainText('100');

  await openPage(page, 'Home');
  await page.getByRole('link', { name: lessons }).click();
  await page.getByRole('button', { name: 'Add payment' }).click();
  // The following date is filled in, so a reminder comes again.
  await expect(page.getByLabel('Next payment on')).not.toHaveValue('');
  await page.getByRole('button', { name: 'Save payment' }).click();
  await expect(stat('Next payment')).toContainText('in 3 months');

  await openPage(page, 'Finances');
  const owned = page.locator('.balance', { hasText: 'What we own' });
  await expect(owned.getByRole('link', { name: fund })).toBeVisible();
  await expect(
    page.locator('.balance', { hasText: 'What we owe' }).getByRole('link', { name: loan }),
  ).toBeVisible();
  await owned.getByRole('link', { name: fund }).click();
  await page.getByRole('button', { name: 'Closed or sold' }).click();
  await answer(page, 'Move');
  await expect(page.getByRole('button', { name: 'We have it again' })).toBeVisible();
  await openPage(page, 'Finances');
  await expect(page.getByRole('link', { name: loan })).not.toHaveCount(0);
  await expect(page.getByRole('link', { name: fund })).toHaveCount(0);
  await page.getByRole('link', { name: 'Former savings, loans and commitments' }).click();
  await expect(page.getByRole('link', { name: fund })).toBeVisible();
  expect(problems).toEqual([]);
});
