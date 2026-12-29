import { createServer, request as forward } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { accountFor, E2E_PASSWORD } from './accounts.js';
import { openPage } from './navigation.js';

test.use({ serviceWorkers: 'allow' });

async function logIn(page: Page, project: string) {
  await page.goto('/');
  await page.getByLabel('Email').fill(accountFor('app', project));
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible();
}
const ready = (page: Page) => page.evaluate('navigator.serviceWorker.ready.then(() => undefined)');

test('opens without a connection, shows nothing private and continues', async ({
  page,
  context,
}, info) => {
  await logIn(page, info.project.name);
  await ready(page);
  // Pages with private information, so there is something that could have been kept.
  await openPage(page, 'Family');
  await openPage(page, 'My account');
  await expect(page.getByText(/^Version \d+\.\d+\.\d+ \([\da-f]{12}\)$/)).toBeVisible();
  const kept = await page.evaluate<string[]>(`(async () => {
    const all = [];
    for (const name of await caches.keys())
      for (const { url } of await (await caches.open(name)).keys()) all.push(new URL(url).pathname);
    return all;
  })()`);
  expect(kept.length).toBeGreaterThan(100);
  expect(kept.filter((path) => path.startsWith('/api'))).toEqual([]);

  // What is being typed survives an interruption.
  await openPage(page, 'Notes');
  await page.getByRole('link', { name: 'Add note' }).click();
  await page.getByRole('textbox', { name: 'Title' }).fill('Half a thought');
  await context.setOffline(true);
  await expect(page.getByText('No connection.')).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText('No connection.')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Half a thought');

  await context.setOffline(true);
  await page.goto('/#/members');
  await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
  await expect(page.locator('#nav')).toBeHidden();
  await expect(page.locator('body')).not.toContainText('Aminah');
  await page.waitForTimeout(900);
  await page.screenshot({ path: info.outputPath('offline.png') });
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByRole('heading', { name: 'Family members' })).toBeVisible();
  await expect(page.locator('#nav')).toBeVisible();
});

test('can be installed', async ({ page, context }, info) => {
  await logIn(page, info.project.name);
  await ready(page);
  const browser = await context.newCDPSession(page);
  const { installabilityErrors } = await browser.send('Page.getInstallabilityErrors');
  // Tests run in a private window, where nothing can be installed. That is the only objection.
  expect(
    installabilityErrors.map(({ errorId }) => errorId).filter((id) => id !== 'in-incognito'),
  ).toEqual([]);
  const { errors } = await browser.send('Page.getAppManifest');
  expect(errors).toEqual([]);

  await openPage(page, 'My account');
  const button = page.getByRole('button', { name: 'Install' });
  await expect(button).toBeHidden();
  // The browser only offers it to people, so the offer is imitated.
  await page.evaluate(`{
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = async () => { window.prompted = true; };
    event.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(event);
  }`);
  await button.click();
  await expect(button).toBeHidden();
  expect(await page.evaluate('window.prompted')).toBe(true);
});

test('tells about a new version and changes to it when asked', async ({ page, baseURL }) => {
  // Between browser and server, to pretend that the server was updated.
  let release = '';
  const between = createServer((req, res) => {
    const { hostname, port } = new URL(baseURL!);
    // Always the whole answer, never "not changed".
    delete req.headers['if-none-match'];
    delete req.headers['if-modified-since'];
    req.pipe(
      forward(
        { hostname, port, path: req.url, method: req.method, headers: req.headers },
        (answer) => {
          const changed = req.url === '/sw.js' && release;
          const headers = { ...answer.headers };
          if (changed) delete headers['content-length'];
          if (changed) delete headers.etag;
          res.writeHead(answer.statusCode!, headers);
          if (!changed) return void answer.pipe(res);
          let text = '';
          answer.on('data', (part: Buffer) => (text += part.toString()));
          answer.on('end', () => res.end(text.replace(/"build":"\w+"/, `"build":"${release}"`)));
        },
      ),
    );
  });
  await new Promise<void>((resolve) => between.listen(0, '127.0.0.1', resolve));
  const address = `http://127.0.0.1:${(between.address() as AddressInfo).port}`;
  const versions = () => page.evaluate<string[]>('caches.keys()').catch(() => []); // Empty while it loads again.
  const check = () =>
    page.evaluate('navigator.serviceWorker.ready.then((r) => r.update()).then(() => undefined)');
  const message = page.getByText('A new version is ready.');

  await page.goto(address);
  await ready(page);
  await expect.poll(() => page.evaluate('Boolean(navigator.serviceWorker.controller)')).toBe(true);
  // The first version is no news.
  await expect(message).toHaveCount(0);

  release = 'second';
  await check();
  await expect(message).toBeVisible();
  await page.getByLabel('Email').fill('typed@example.com');
  await page.getByRole('button', { name: 'Later' }).click();
  await expect(message).toHaveCount(0);
  await expect(page.getByLabel('Email')).toHaveValue('typed@example.com');

  // Used by itself when the app is opened again.
  await page.reload();
  await expect.poll(versions).toEqual(['app-second']);
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(message).toHaveCount(0);

  release = 'third';
  await check();
  await page.getByRole('button', { name: 'Update now' }).click();
  await expect.poll(versions).toEqual(['app-third']);
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(message).toHaveCount(0);
  between.closeAllConnections();
  between.close();
});

test('takes photos of several pages with the camera', async ({ page }, info) => {
  await logIn(page, info.project.name);
  await openPage(page, 'Documents');
  await page.getByRole('link', { name: 'Add documents' }).first().click();
  const button = page.getByRole('button', { name: 'Take a photo' });
  if (info.project.name === 'desktop') return expect(button).toBeHidden();

  for (const r of [20, 200]) {
    const picture = await sharp({
      create: { width: 60, height: 40, channels: 3, background: { r, g: 7, b: 7 } },
    })
      .jpeg()
      .toBuffer();
    const chooser = page.waitForEvent('filechooser');
    await button.click();
    await (await chooser).setFiles({ name: 'image.jpg', mimeType: 'image/jpeg', buffer: picture });
    // Names are by the second.
    await page.waitForTimeout(1100);
  }
  const names = page.locator('.drop-files li span:first-child');
  await expect(names).toHaveCount(2);
  await expect(names.first()).toHaveText(/^Photo \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d\.jpg$/);
  await page.screenshot({ path: info.outputPath('camera.png'), fullPage: true });
  expect(new Set(await names.allTextContents()).size).toBe(2);
});
