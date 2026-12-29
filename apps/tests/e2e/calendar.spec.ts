import { expect, test } from '@playwright/test';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { answer, openPage } from './navigation.js';

test('add events, find them in the month and year, get reminders and hide them', async ({
  page,
}, info) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    // One mistake below is refused on purpose.
    if (message.type() === 'error' && !message.text().includes('400')) {
      problems.push(message.text());
    }
  });
  const project = info.project.name;
  const [party, course] = [`Party <b>${project}</b>`, `Course ${project}`];
  const bell = page.locator('#tools').getByRole('link', { name: /^Reminders/ });
  await page.goto('/');
  await expect(bell).toBeHidden();
  await page.getByLabel('Email').fill(accountFor('calendar', project));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(bell).toHaveAccessibleName('Reminders');

  // A private event today, from the day in the calendar.
  await openPage(page, 'Calendar');
  await page.locator('.day.today button').click();
  await expect(page.getByText('Nothing on this day.')).toBeVisible();
  await page.getByRole('link', { name: 'Add event on this day' }).click();
  await page.getByLabel('What', { exact: true }).fill(party);
  await page.getByLabel('Time', { exact: true }).fill('18:30');
  await page.getByLabel('Until', { exact: true }).fill('18:00');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Who sees it').selectOption('Only me');
  await page.getByRole('button', { name: 'Add event' }).click();
  await expect(page.getByText('This is not after the start.')).toBeVisible();
  await page.getByLabel('Until', { exact: true }).fill('21:00');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Add event' }).click();
  await expect(page.getByRole('heading', { name: party })).toBeVisible();
  await expect(page.getByText('Only you see this')).toBeVisible();

  // A course every week in a month of its own.
  await page.goto('/#/calendar/events/new/2031-01-31');
  await page.getByLabel('What', { exact: true }).fill(course);
  await page.getByLabel('Kind').selectOption('School');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Repeats', { exact: true }).selectOption('Every week');
  await page.getByLabel('Repeats until').fill('2031-02-14');
  await page.getByRole('button', { name: 'Add event' }).click();
  await expect(page.getByText(/^Every week · until/)).toBeVisible();
  await page.getByRole('link', { name: 'Calendar' }).first().click();
  await page.goto('/#/calendar/2031-01');
  const list = page.locator('.agenda');
  await expect(list.getByRole('link', { name: course })).toHaveCount(1);
  await page.getByRole('link', { name: 'Next month' }).click();
  await expect(page.getByRole('heading', { name: 'February 2031' })).toBeVisible();
  await expect(list.getByRole('link', { name: course })).toHaveCount(2);
  await page.locator('[data-date="2031-02-08"]').click();
  await expect(page.getByText('Nothing on this day.')).toBeVisible();
  await page.getByRole('button', { name: 'Whole month' }).click();
  await page.getByLabel('Show').selectOption('Birthdays');
  await expect(page.getByText('Nothing in this month.')).toBeVisible();
  await page.goto('/#/calendar/year/2031');
  await expect(page.getByRole('link', { name: /February.*2 entries/ })).toBeVisible();
  await page.getByRole('link', { name: /January.*1 entry/ }).click();
  await list.getByRole('link', { name: course }).click();
  await page.getByRole('button', { name: 'Cancel event' }).click();
  await answer(page, 'Cancel event');
  await expect(page.getByRole('button', { name: 'Takes place after all' })).toBeVisible();
  await page.goto('/#/calendar/cancelled');
  await expect(page.getByRole('link', { name: course })).toBeVisible();

  // The party is on the start page and among the reminders, until it is hidden.
  await openPage(page, 'Home');
  await expect(page.getByRole('link', { name: party })).toBeVisible();
  await page.reload();
  await expect(bell).toHaveAccessibleName(/^Reminders: \d+$/);
  await bell.click();
  await expect(page.getByRole('link', { name: party })).toBeVisible();
  await page.getByRole('button', { name: `Hide ${party}`, exact: true }).click();
  await expect(page.getByRole('link', { name: party })).toHaveCount(0);
  await expect(page.getByText('1 hidden')).toBeVisible();
  await page.getByRole('button', { name: 'Show hidden ones' }).click();
  await expect(page.getByRole('link', { name: party })).toBeVisible();

  await page.getByLabel('Emails').selectOption('Every Monday');
  await page.getByRole('checkbox', { name: 'Vehicles' }).uncheck();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Emails')).toHaveValue('weekly');
  await expect(page.getByRole('checkbox', { name: 'Vehicles' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Insurance' })).toBeChecked();
  expect(problems).toEqual([]);
});
