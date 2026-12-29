import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { createPdf } from '../../frontend/src/js/utils/export-image.js';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { answer, openPage } from './navigation.js';

/** A red picture of 64 × 48 pixels. */
const JPEG_2000 = Buffer.from(
  'AAAADGpQICANCocKAAAAFGZ0eXBqcDIgAAAAAGpwMiAAAAAtanAyaAAAABZpaGRyAAAAMAAAAEAAAwcHAAAAAAAPY29scgEAAAAAABAAAAC7anAyY/9P/1EALwAAAAAAQAAAADAAAAAAAAAAAAAAAEAAAAAwAAAAAAAAAAAAAwcBAQcBAQcBAf9SAAwAAAABAAUEBAAB/1wAE0BASEhQSEhQSEhQSEhQSEhQ/2QAJQABQ3JlYXRlZCBieSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAAANAAB/5PH1AgB1Dkfz7QUCI+enb/PtBQIj56dv4CAgICAgICAgICAgICAgP/Z',
  'base64',
);

test('add, preview, find, change and delete documents', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('documents', info.project.name));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await openPage(page, 'Documents');
  await expect(page.getByText('No documents found')).toBeVisible();

  const jpeg = await sharp({ create: { width: 400, height: 280, channels: 3, background: '#a33' } })
    .jpeg()
    .toBuffer();
  const pdf = Buffer.from(createPdf(new Uint8Array(jpeg), 400, 280));
  const file = (name: string, buffer: Buffer) => ({
    name,
    mimeType: 'application/octet-stream',
    buffer,
  });

  // One PDF with details.
  await page.getByRole('link', { name: 'Add documents' }).click();
  await page.getByLabel('Files').setInputFiles(file('scan.pdf', pdf));
  await page.getByLabel('Title').fill('Passport <b>Ali</b>');
  await page.getByLabel('Category').selectOption('identity');
  await page.getByLabel('Expiry date').fill('2020-01-31');
  await page.getByLabel('Tags').fill('travel, Important');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Passport <b>Ali</b>' })).toBeVisible();
  await expect(page.getByText('Page 1 of 1')).toBeVisible();
  /** The page is really drawn: the red picture is in the middle. */
  const expectRedPage = async () => {
    const middle = await page.evaluate<number[]>(`(() => {
      const canvas = document.querySelector('.preview canvas');
      const context = canvas.getContext('2d');
      return [...context.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data];
    })()`);
    expect(middle[0]).toBeGreaterThan(140);
    expect(middle[1]).toBeLessThan(80);
  };
  await expectRedPage();
  await expect(page.getByText('Expired')).toBeVisible();
  await page.screenshot({ path: info.outputPath('document.png'), fullPage: true });

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Download', exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('scan.pdf');
  expect((await readFile(await download.path())).equals(pdf)).toBe(true);

  // Scanners often use JPEG 2000, which PDF.js must decode without WebAssembly here.
  const scan = Buffer.from(createPdf(new Uint8Array(JPEG_2000), 64, 48));
  scan.write('/JPXDecode', scan.indexOf('/DCTDecode'));
  await page.getByLabel('Newer file').setInputFiles(file('scan2.pdf', scan));
  await page.getByRole('button', { name: 'Add version' }).click();
  await expect(page.getByText('Version 2: scan2.pdf')).toBeVisible();
  await expect(page.getByText('Page 1 of 1')).toBeVisible();
  await expectRedPage();

  // A newer version with a picture.
  await page.getByLabel('Newer file').setInputFiles(file('new.jpg', jpeg));
  await page.getByRole('button', { name: 'Add version' }).click();
  await expect(page.getByText('Version 3: new.jpg')).toBeVisible();
  await expect
    .poll(() => page.evaluate<number>("document.querySelector('.preview img').naturalWidth"))
    .toBe(400);

  // Several at once: one is refused, the other is kept, and the reason is shown.
  await page.goto('/#/documents/new');
  await page
    .getByLabel('Files')
    .setInputFiles([
      file('notes.txt', Buffer.from('Hello family')),
      file('bad.pdf', Buffer.from('no')),
    ]);
  await page.getByLabel('Category').selectOption('family');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'bad.pdf' })).toBeVisible();
  // A duplicate asks first.
  await page.getByLabel('Files').setInputFiles(file('copy.txt', Buffer.from('Hello family')));
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('dialog')).toContainText('already stored as "notes"');
  await answer(page, 'Cancel');
  await expect(page.getByText('2 documents')).toBeVisible();

  const kinds = page.getByRole('group', { name: 'Categories' });
  await kinds.getByRole('button', { name: 'Identity' }).click();
  await expect(page.getByText('1 document', { exact: true })).toBeVisible();
  await expect(kinds.getByRole('button', { name: 'Identity' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await kinds.getByRole('button', { name: 'Everything' }).click();
  await expect(page.getByText('2 documents')).toBeVisible();

  await page.getByLabel('Search').fill('important');
  await expect(page.getByText('1 document', { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('documents.png'), fullPage: true });
  await page.getByLabel('Search').fill('');

  // A look at it without leaving the list.
  await page.getByRole('button', { name: 'Preview notes' }).click();
  const preview = page.getByRole('dialog', { name: 'notes' });
  await expect(preview.locator('.preview pre')).toHaveText('Hello family');
  await expect(preview.getByRole('link', { name: 'Open document' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);

  await page.locator('#main').getByRole('link', { name: 'notes' }).click();
  await expect(page.locator('.preview pre')).toHaveText('Hello family');

  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Title').fill('Family notes');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Family notes', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Move to trash' }).click();
  await page.getByRole('link', { name: 'Trash' }).click();
  await page.getByRole('link', { name: 'Family notes' }).click();
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await answer(page, 'Delete');
  await expect(page.getByText('1 document', { exact: true })).toBeVisible();

  const fits = await page.evaluate<boolean>(
    'document.documentElement.scrollWidth <= window.innerWidth',
  );
  expect(fits).toBe(true);
  // The refused file is the only expected error (HTTP 415), plus the duplicate (409).
  expect(problems.filter((text) => !/status of (415|409)/.test(text))).toEqual([]);
});
