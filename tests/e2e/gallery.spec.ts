import path from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { openPage } from './navigation.js';

test('add photos and a video, sort them into albums and watch them', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  // Both projects share one family, so their pictures must differ.
  const tint = info.project.name === 'mobile' ? 90 : 10;
  const picture = (r: number) =>
    sharp({ create: { width: 600, height: 400, channels: 3, background: { r, g: 120, b: tint } } })
      .jpeg()
      .toBuffer();
  const file = async (name: string, r: number) => ({
    name,
    mimeType: 'image/jpeg',
    buffer: await picture(r),
  });
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('gallery', info.project.name));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await openPage(page, 'Photos');

  const title = `Holiday ${info.project.name}`;
  await page.getByRole('link', { name: 'Albums' }).click();
  await page.getByRole('link', { name: 'New album' }).click();
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Who can see this album').selectOption('private');
  await page.getByRole('button', { name: 'Create album' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();

  await page.getByRole('link', { name: 'Add photos' }).click();
  // A private album suggests private photos.
  await expect(page.getByLabel('Who can see them')).toHaveValue('private');
  // Dropped, as from a folder on the desktop.
  const files = [await file('one.jpg', 200), await file('two.jpg', 40)];
  const dataTransfer = await page.evaluateHandle(
    (items) => {
      const transfer = new DataTransfer();
      for (const { name, bytes } of items) {
        transfer.items.add(new File([new Uint8Array(bytes)], name, { type: 'image/jpeg' }));
      }
      return transfer;
    },
    files.map(({ name, buffer }) => ({ name, bytes: [...buffer] })),
  );
  await page.locator('.drop-zone').dispatchEvent('drop', { dataTransfer });
  await expect(page.locator('.drop-files li')).toHaveCount(2);
  await page.screenshot({ path: info.outputPath('upload.png') });
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('2 items')).toBeVisible();
  // Few photos are shown large, so not with the small square picture.
  await expect
    .poll(() => page.evaluate<number>("document.querySelector('.photo img').naturalWidth"))
    .toBe(600);

  await page.getByRole('link', { name: 'Add photos' }).click();
  await page
    .getByLabel('Photos and videos')
    .setInputFiles(path.join(import.meta.dirname, '../fixtures/clip.webm'));
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('3 items')).toBeVisible();
  // The browser made a picture of the video.
  await expect(page.locator('.photo img')).toHaveCount(3);
  await expect(page.locator('.select-bar')).toBeHidden();
  await page.screenshot({ path: info.outputPath('album.png'), fullPage: true });

  await page.getByRole('button', { name: 'Slideshow' }).click();
  await expect(page.getByText('1 of 2')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('2 of 2')).toBeVisible();
  await page.screenshot({ path: info.outputPath('slideshow.png') });
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0);

  // From one photo to the next, and back to the album.
  await page.locator('.photo').first().click();
  await page.waitForTimeout(500);
  await expect(page.locator('.film a')).toHaveCount(3);
  await expect(page.locator('.film a[aria-current]')).toHaveCount(1);
  const address = page.url();
  await page.keyboard.press('ArrowRight');
  await expect(page).not.toHaveURL(address);
  await page.getByRole('link', { name: 'Previous' }).click();
  await expect(page).toHaveURL(address);
  await page.getByRole('link', { name: title }).click();

  await page.getByLabel('Show', { exact: true }).selectOption('video');
  await expect(page.getByText('1 item', { exact: true })).toBeVisible();
  await page.locator('.photo').click();
  await expect(page.locator('video')).toBeVisible();
  await expect
    .poll(() => page.evaluate<number>("document.querySelector('video').videoWidth"))
    .toBe(160);
  await page.evaluate("document.querySelector('video').play()");
  await expect
    .poll(() => page.evaluate<number>("document.querySelector('video').currentTime"))
    .toBeGreaterThan(0.2);

  await page.getByRole('button', { name: 'Favourite' }).click();
  await expect(page.getByRole('button', { name: 'Favourite' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByRole('textbox', { name: 'Caption' }).fill('Waves <b>');
  await page.getByLabel('Tags').fill('sea');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Waves <b>' })).toBeVisible();

  // The caption can also be changed where it stands. The tags stay.
  await page.getByRole('button', { name: 'Change Caption' }).click();
  const caption = page.getByRole('textbox', { name: 'Caption' });
  await expect(caption).toBeFocused();
  await caption.fill('Not this');
  await page.keyboard.press('Escape');
  await expect(caption).toHaveCount(0);
  await page.getByRole('button', { name: 'Change Caption' }).click();
  await caption.fill('Calm sea <b>');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Calm sea <b>' })).toBeVisible();
  await expect(page.locator('.facts').getByText('sea', { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('video.png'), fullPage: true });

  // Select two and take them out of the album.
  await page.getByRole('link', { name: title }).click();
  await page.getByRole('button', { name: 'Select' }).click();
  await page.locator('.photo').nth(0).click();
  await page.locator('.photo').nth(1).click();
  await expect(page.getByText('2 selected')).toBeVisible();
  await page.getByRole('button', { name: 'Take out of this album' }).click();
  await expect(page.getByText('1 item', { exact: true })).toBeVisible();
  const fits = await page.evaluate<boolean>(
    'document.documentElement.scrollWidth <= window.innerWidth',
  );
  expect(fits).toBe(true);
  expect(problems).toEqual([]);
});
