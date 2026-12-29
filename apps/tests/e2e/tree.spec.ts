import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { accountFor, E2E_PASSWORD } from './accounts.js';

test('explore the family tree and save it', async ({ page }, info) => {
  const headers = { Origin: info.project.use.baseURL! };
  const api = page.request;
  const post = async (path: string, data: object) => {
    const response = await api.post(`/api${path}`, { data, headers });
    expect(response.ok()).toBe(true);
    return (await response.json()) as { data: { id: string } };
  };
  await post('/auth/login', {
    email: accountFor('tree', info.project.name),
    password: E2E_PASSWORD,
  });
  const add = async (fullName: string, gender: string, dateOfBirth: string) =>
    (await post('/members', { fullName, gender, dateOfBirth })).data.id;
  const ids = {
    grandpa: await add('Ali', 'male', '1935-01-01'),
    grandma: await add('Fatimah', 'female', '1938-01-01'),
    father: await add('Ahmad', 'male', '1960-01-01'),
    mother: await add('Zainab', 'female', '1962-01-01'),
    aunt: await add('Salmah', 'female', '1964-01-01'),
    me: await add('Aminah', 'female', '1990-01-01'),
    brother: await add('Hakim', 'male', '1993-01-01'),
    cousin: await add('Farid', 'male', '1991-01-01'),
  };
  const link = (id: string, type: string, relatedId: string) =>
    post(`/members/${id}/relationships`, { type, relatedId });
  await link(ids.grandpa, 'spouse', ids.grandma);
  await link(ids.father, 'spouse', ids.mother);
  for (const child of [ids.father, ids.aunt]) {
    await link(ids.grandpa, 'child', child);
    await link(ids.grandma, 'child', child);
  }
  for (const child of [ids.me, ids.brother]) {
    await link(ids.father, 'child', child);
    await link(ids.mother, 'child', child);
  }
  await link(ids.aunt, 'child', ids.cousin);
  const red = { r: 230, g: 10, b: 20 };
  const photo = await sharp({ create: { width: 90, height: 90, channels: 3, background: red } })
    .jpeg()
    .toBuffer();
  const uploaded = await api.put(`/api/members/${ids.me}/photo`, {
    data: photo,
    headers: { ...headers, 'Content-Type': 'image/jpeg' },
  });
  expect(uploaded.ok()).toBe(true);

  await page.goto('/#/tree');
  const tree = page.getByLabel('Tree view');
  await expect(tree.getByRole('link')).toHaveCount(8);
  await page.getByLabel('Show how people are related to').selectOption({ label: 'Aminah' });
  await expect(tree.getByText('Grandmother')).toBeVisible();
  await expect(tree.getByText('First cousin')).toBeVisible();
  await expect(tree.locator('image')).toHaveCount(1);
  await expect(tree.getByText('F', { exact: true })).toHaveCount(2); // Fatimah and Farid
  await page.screenshot({ path: info.outputPath('tree.png') });

  // Someone's own line stays bright: Salmah is not an ancestor or descendant of Aminah.
  await tree.getByRole('link', { name: 'Aminah' }).focus();
  await expect(tree.locator('a.related')).toHaveCount(5);
  await expect(tree.getByRole('link', { name: 'Salmah' })).not.toHaveClass(/related/);

  await page.getByRole('button', { name: 'Hide descendants of Ahmad' }).press('Enter');
  await expect(tree.getByRole('link')).toHaveCount(6);
  await expect(page.getByRole('button', { name: 'Show descendants of Ahmad' })).toBeFocused();
  await page.getByRole('button', { name: 'Show descendants of Ahmad' }).click();

  const width = () =>
    tree.locator('svg').evaluate((element) => element.getBoundingClientRect().width);
  const before = await width();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  expect(await width()).toBeCloseTo(before * 1.25, 0);

  // The menu closes with Escape and gives the focus back.
  const menu = page.getByRole('button', { name: 'Save', exact: true });
  await menu.click();
  await expect(page.getByRole('button', { name: 'As a PDF' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'As a PDF' })).toBeHidden();
  await expect(menu).toBeFocused();

  const save = async (button: string) => {
    await menu.click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: button }).click(),
    ]);
    return { name: download.suggestedFilename(), data: await readFile(await download.path()) };
  };
  const image = await save('As an image');
  expect(image.name).toBe('family-tree.png');
  // Really drawn: not one flat colour.
  expect((await sharp(image.data).stats()).entropy).toBeGreaterThan(0.1);
  // The photo is in the saved picture too.
  const pixels = await sharp(image.data).removeAlpha().raw().toBuffer();
  let reds = 0;
  for (let i = 0; i < pixels.length; i += 3) {
    if (pixels[i]! > 200 && pixels[i + 1]! < 50 && pixels[i + 2]! < 60) reds++;
  }
  expect(reds).toBeGreaterThan(5000);
  const pdf = await save('As a PDF');
  expect(pdf.name).toBe('family-tree.pdf');
  expect(pdf.data.subarray(0, 5).toString()).toBe('%PDF-');
  await sharp(image.data).toFile(info.outputPath('export.png'));

  await tree.getByRole('link', { name: 'Fatimah' }).click();
  await expect(page.getByRole('heading', { name: 'Fatimah' })).toBeVisible();
});
