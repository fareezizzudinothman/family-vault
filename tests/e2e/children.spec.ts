import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { openPage } from './navigation.js';

test("record a child's birth, growth, health, school and milestones", async ({ page }, info) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('children', info.project.name));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible();

  const name = `Baby ${info.project.name}`;
  await page.goto('/#/members/new');
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Date of birth').fill('2025-01-15');
  await page.getByRole('button', { name: 'Add person' }).click();
  await expect(page.getByRole('heading', { name: `Edit ${name}` })).toBeVisible();

  await openPage(page, 'Children');
  await page.getByLabel('Family member').selectOption({ label: name });
  await page.getByRole('button', { name: 'Add child' }).click();
  await page.getByRole('link', { name: 'Edit birth' }).click();
  await page.getByLabel('Time of birth').fill('07:45');
  await page.getByRole('spinbutton', { name: 'Weight, in kg' }).fill('3.2');
  await page.getByLabel('Length, in cm').fill('50');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('3.2 kg')).toBeVisible();

  await page.getByRole('button', { name: 'Add milestone' }).click();
  await page.getByLabel('What happened').fill('Said <b>mama</b>');
  await page.getByLabel('Date', { exact: true }).fill('2025-12-15');
  await page.getByRole('button', { name: 'Save milestone' }).click();
  await expect(page.getByText('Said <b>mama</b>')).toBeVisible();
  await expect(page.getByText('(11 months)')).toBeVisible();

  // A photo in which the child is marked can be chosen for the milestone.
  const childId = /children\/([\da-f-]+)/.exec(page.url())![1]!;
  const image = sharp({ create: { width: 90, height: 60, channels: 3, background: '#b06030' } });
  const headers = { Origin: new URL(page.url()).origin };
  const upload = await page.request.post('/api/gallery', {
    headers: { ...headers, 'Content-Type': 'application/octet-stream', 'X-File-Name': 'a.png' },
    data: await image
      .withExif({ IFD0: { ImageDescription: name } })
      .png()
      .toBuffer(),
  });
  const mediaId = ((await upload.json()) as { data: { id: string } }).data.id;
  const marked = await page.request.put(`/api/gallery/${mediaId}`, {
    headers,
    data: { version: 1, takenAt: '2025-12-15T10:00', visibility: 'family', memberIds: [childId] },
  });
  expect(marked.status()).toBe(204);
  await page.getByRole('button', { name: /Edit Said/ }).click();
  await page.getByRole('radio', { name: 'Photo 1' }).check();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect
    .poll(() => page.evaluate("document.querySelector('.record-photo')?.naturalWidth"))
    .toBe(400);

  const records = page.getByRole('navigation', { name: 'Records' });
  await records.getByRole('link', { name: 'Growth' }).click();
  await expect(page.getByText('Charts appear after two measurements.')).toBeVisible();
  for (const [date, height, weight] of [
    ['2025-04-15', '61', '6.1'],
    ['2025-07-15', '67.5', '7.8'],
    ['2026-01-15', '76', '9.6'],
  ] as const) {
    await page.getByRole('button', { name: 'Add measurement' }).click();
    await page.getByLabel('Date', { exact: true }).fill(date);
    await page.getByRole('spinbutton', { name: 'Height, in cm' }).fill(height);
    await page.getByRole('spinbutton', { name: 'Weight, in kg' }).fill(weight);
    await page.getByRole('button', { name: 'Save measurement' }).click();
    await expect(page.getByText(`${height} cm · ${weight} kg`)).toBeVisible();
  }
  const chart = page.getByRole('img', { name: /Height, in cm\. 4 measurements/ });
  await chart.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.chart-readout').first()).toHaveText(/^67\.5 cm · .*\(6 months\)$/);
  await page.screenshot({ path: info.outputPath('growth.png'), fullPage: true });

  await records.getByRole('link', { name: 'Health' }).click();
  await page.getByRole('button', { name: 'Add vaccination' }).click();
  await page.getByLabel('Vaccine').fill('MMR');
  await page.getByLabel('Due on').fill('2025-10-15');
  await page.getByRole('button', { name: 'Save vaccination' }).click();
  await expect(page.getByText('Overdue')).toBeVisible();
  await page.getByRole('button', { name: 'Edit MMR' }).click();
  await page.getByLabel('Given on').fill('2025-10-20');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('(9 months)')).toBeVisible();
  await expect(page.getByText('Overdue')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('health.png'), fullPage: true });

  await records.getByRole('link', { name: 'School' }).click();
  await page.getByRole('button', { name: 'Add fee' }).click();
  await page.getByLabel('What for').fill('Nursery');
  await page.getByLabel('Amount').fill('350.5');
  await page.getByLabel('Due on').fill('2025-12-01');
  await page.getByRole('button', { name: 'Save fee' }).click();
  await expect(page.getByText(/Nursery: .*350\.50/)).toBeVisible();
  await page.goto('/#/');
  await expect(page.getByRole('link', { name: `${name}: Nursery` })).toBeVisible();
  await page.getByRole('link', { name: `${name}: Nursery` }).click();
  await page.getByRole('button', { name: /Delete Nursery/ }).click();
  await expect(page.getByText(/Nursery/)).toHaveCount(0);

  const fits = await page.evaluate<boolean>(
    'document.documentElement.scrollWidth <= window.innerWidth',
  );
  expect(fits).toBe(true);
  expect(problems).toEqual([]);
});
