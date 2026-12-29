/**
 * Takes a picture of every page with made-up people, to compare designs.
 *
 *   npm run test:db
 *   npm run screenshots -- <folder> [names, such as calendar,reminders]
 *
 * It uses a temporary database and folder, so no real family data can end up in a picture.
 * It also fails when a page reports an error or is wider than the screen.
 */
import { execFile, spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';
import { chromium, type Browser, type Page } from '@playwright/test';
import { createPatchedDatabase } from '../tests/helpers/database.js';

const PORT = 3198;
const APP = `http://127.0.0.1:${PORT}`;
const target = path.resolve(process.argv[2] ?? 'test-results/screenshots');
/** Only these pages and no panels. A page opened from another one needs that one, too. */
const only = process.argv[3]?.split(',');

const VIEWS = {
  desktop: { viewport: { width: 1360, height: 850 } },
  tablet: { viewport: { width: 834, height: 1112 } },
  mobile: {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  dark: { viewport: { width: 1360, height: 850 }, colorScheme: 'dark' },
} as const;

/** Name and address. `{x}` is the first link of that kind on the page before it. */
const PAGES: [name: string, address: string, find?: RegExp][] = [
  ['dashboard', '/'],
  ['calendar', '/calendar', /^#\/calendar\/events\/[\da-f-]{36}$/],
  ['event', '{found}', /^#\/calendar\/events\/[\da-f-]{36}\/edit$/],
  ['event-edit', '{found}'],
  ['event-new', '/calendar/events/new'],
  ['calendar-again', '/calendar', /^#\/calendar\/year\/\d{4}$/],
  ['calendar-year', '{found}'],
  ['reminders', '/reminders'],
  ['family', '/members', /^#\/members\/[\da-f-]{36}$/],
  ['profile', '{found}', /^#\/members\/[\da-f-]{36}\/edit$/],
  ['profile-edit', '{found}'],
  ['person-new', '/members/new'],
  ['tree', '/tree'],
  ['documents', '/documents', /^#\/documents\/[\da-f-]{36}$/],
  ['document', '{found}', /^#\/documents\/[\da-f-]{36}\/edit$/],
  ['document-edit', '{found}'],
  ['document-new', '/documents/new'],
  ['photos', '/gallery', /^#\/gallery\/[\da-f-]{36}$/],
  ['photo', '{found}', /^#\/gallery\/[\da-f-]{36}\/edit$/],
  ['photo-edit', '{found}'],
  ['photo-new', '/gallery/new'],
  ['albums', '/gallery/albums', /^#\/gallery\/albums\/[\da-f-]{36}$/],
  ['album', '{found}'],
  ['children', '/children', /^#\/children\/[\da-f-]{36}$/],
  ['child', '{found}', /^#\/children\/[\da-f-]{36}\/growth$/],
  ['child-growth', '{found}', /^#\/children\/[\da-f-]{36}\/health$/],
  ['child-health', '{found}', /^#\/children\/[\da-f-]{36}\/school$/],
  ['child-school', '{found}'],
  ['insurance', '/insurance', /^#\/insurance\/[\da-f-]{36}$/],
  ['policy', '{found}'],
  ['policy-new', '/insurance/new'],
  ['vehicles', '/vehicles', /^#\/vehicles\/[\da-f-]{36}$/],
  ['vehicle', '{found}'],
  ['vehicle-new', '/vehicles/new'],
  ['property', '/property', /^#\/property\/[\da-f-]{36}$/],
  ['property-one', '{found}'],
  ['property-new', '/property/new'],
  ['inventory', '/inventory', /^#\/inventory\/[\da-f-]{36}$/],
  ['thing', '{found}'],
  ['thing-new', '/inventory/new'],
  ['warranties', '/inventory/warranties'],
  ['subscriptions', '/subscriptions', /^#\/subscriptions\/[\da-f-]{36}$/],
  ['subscription', '{found}'],
  ['subscription-new', '/subscriptions/new'],
  ['notes', '/notes', /^#\/notes\/[\da-f-]{36}$/],
  ['note', '{found}', /^#\/notes\/[\da-f-]{36}\/edit$/],
  ['note-edit', '{found}'],
  ['note-new', '/notes/new'],
  ['finances', '/finances', /^#\/finances\/savings\/[\da-f-]{36}$/],
  ['saving', '{found}'],
  ['finances-again', '/finances', /^#\/finances\/loans\/[\da-f-]{36}$/],
  ['loan', '{found}'],
  ['finances-commitments', '/finances', /^#\/finances\/commitments\/[\da-f-]{36}$/],
  ['commitment', '{found}'],
  ['commitment-new', '/finances/commitments/new'],
  ['contacts', '/contacts', /^#\/contacts\/[\da-f-]{36}$/],
  ['contact', '{found}'],
  ['contact-new', '/contacts/new'],
  ['emergency', '/emergency', /^#\/emergency\/[\da-f-]{36}$/],
  ['emergency-one', '{found}'],
  ['accounts', '/people', /^#\/people\/[\da-f-]{36}$/],
  ['account', '{found}'],
  ['activity', '/activity'],
  ['settings', '/settings'],
  ['my-account', '/account'],
];

/** Windows and panels that open on a page. */
const OVERLAYS: [name: string, address: string, open: (page: Page) => Promise<unknown>][] = [
  [
    'document-preview',
    '/documents',
    (page) =>
      page
        .getByRole('button', { name: /^Preview/ })
        .first()
        .click(),
  ],
  ['drawer', '/children', openForm],
  ['modal', '/children', openQuestion],
  ['slideshow', '/gallery', (page) => page.getByRole('button', { name: 'Slideshow' }).click()],
  ['select', '/settings', (page) => page.getByLabel('Time zone').fill('kuala')],
  ['guide', '/property', (page) => page.getByRole('button', { name: 'Guide' }).click()],
  ['theme', '/', (page) => page.getByRole('button', { name: 'Theme' }).click()],
  ['tree-menu', '/tree', (page) => page.getByRole('button', { name: 'Save', exact: true }).click()],
  ['emergency-print', '/emergency', openPrint],
  // Last, because the choice is kept.
  ['theme-forest', '/vehicles', (page) => chooseColour(page, 'Forest')],
  ['theme-plum', '/', (page) => chooseColour(page, 'Plum')],
];
async function chooseColour(page: Page, name: string) {
  await page.getByRole('button', { name: 'Theme' }).click();
  await page.getByRole('radio', { name }).check();
  await page.keyboard.press('Escape');
}
/** How it looks on paper. */
async function openPrint(page: Page) {
  await page.locator('.person-link').first().click();
  await page.getByRole('button', { name: 'Print' }).waitFor();
  await page.emulateMedia({ media: 'print' });
}
async function openForm(page: Page) {
  await page.locator('.person-link').first().click();
  await page.getByRole('button', { name: 'Add milestone' }).click();
}
async function openQuestion(page: Page) {
  await page.locator('.person-link').first().click();
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
}

const problems: string[] = [];

async function capture(browser: Browser, view: keyof typeof VIEWS, login: [string, string]) {
  const context = await browser.newContext({
    ...VIEWS[view],
    baseURL: APP,
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  const shoot = async (name: string) => {
    await settle(page);
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (wide > 0) problems.push(`${view}/${name}: ${wide}px wider than the screen`);
    // Pictures further down only load when they come into view.
    await page.evaluate(async () => {
      for (const image of document.querySelectorAll('img')) image.loading = 'eager';
      await Promise.allSettled([...document.images].map((image) => image.decode()));
    });
    // A taller window and not `fullPage`, so the menu is as high as the page.
    const { width, height } = VIEWS[view].viewport;
    const tall = await page.evaluate(() => document.documentElement.scrollHeight);
    if (tall > height && !name.startsWith('tree')) {
      await page.setViewportSize({ width, height: tall });
      await wait(150);
    }
    // The pointer is still where the last link was, and would highlight something.
    await page.mouse.move(0, 0);
    await wait(250);
    await page.screenshot({ path: path.join(target, view, `${name}.png`) });
    await page.setViewportSize({ width, height });
  };
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`${view} ${page.url()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`${view} ${page.url()}: ${error.message}`));

  await page.goto('/');
  await page.getByLabel('Email').waitFor();
  await shoot('login');
  await page.getByLabel('Email').fill(login[0]);
  await page.getByLabel('Password', { exact: true }).fill(login[1]);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.locator('#logout').waitFor();

  let found = '';
  for (const [name, address, find] of PAGES) {
    if (only && !only.includes(name)) continue;
    const hash = address === '{found}' ? found : `#${address}`;
    await page.evaluate((to) => (location.hash = to), hash);
    await page.locator('#main h1').first().waitFor();
    await shoot(name);
    if (!find) continue;
    const links = await page
      .locator('#main a')
      .evaluateAll((all) => all.map((link) => link.getAttribute('href') ?? ''));
    found = links.find((link) => find.test(link)) ?? '';
    if (!found) throw new Error(`${view}/${name} has no link like ${find}.`);
  }
  for (const [name, address, open] of view === 'tablet' || only ? [] : OVERLAYS) {
    await page.goto(`/#${address}`);
    await page.reload();
    await open(page);
    await wait(900);
    await page.screenshot({ path: path.join(target, view, `${name}.png`) });
    await page.emulateMedia({ media: null });
  }
  if (view === 'mobile' && !only) {
    await page.goto('/#/');
    await page.reload();
    await page.getByRole('button', { name: 'Menu' }).click();
    await wait(500);
    await page.screenshot({ path: path.join(target, view, 'menu.png') });
  }
  await context.close();
}

/** Waits for requests and entrances, but not for endless movement. */
async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await wait(1000);
}

const folder = await mkdtemp(path.join(tmpdir(), 'family-vault-screens-'));
const db = await createPatchedDatabase();
const env = {
  ...process.env,
  PORT: String(PORT),
  DB_HOST: db.config.host,
  DB_PORT: String(db.config.port),
  DB_NAME: db.config.database,
  STORAGE_ROOT: folder,
  API_RATE_LIMIT: '20000',
  LOG_LEVEL: 'warn',
  APP_URL: APP,
};
const server = spawn(process.execPath, ['--import', 'tsx', 'apps/backend/src/server.ts'], {
  stdio: 'inherit',
  env,
});
try {
  for (let tries = 0; ; tries++) {
    if (
      await fetch(`${APP}/api/health/live`).then(
        ({ ok }) => ok,
        () => false,
      )
    )
      break;
    if (tries > 100) throw new Error('The server did not start.');
    await wait(200);
  }
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ['--import', 'tsx', 'databases/seeds/demo.ts', 'add'],
    { env },
  );
  const login = /(\S+@\S+)[\s\S]*?([a-z]+-[a-z]+-\d+)/.exec(stdout);
  if (!login) throw new Error(`No login in: ${stdout}`);

  const browser = await chromium.launch();
  for (const view of Object.keys(VIEWS)) await mkdir(path.join(target, view), { recursive: true });
  await Promise.all(
    (Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map((view) =>
      capture(browser, view, [login[1]!, login[2]!]),
    ),
  );
  await browser.close();
} finally {
  server.kill('SIGTERM');
  await new Promise((done) => server.once('exit', done));
  await db.drop();
  await rm(folder, { recursive: true, force: true });
}
process.stdout.write(
  `${problems.length ? problems.join('\n') : `Every page is fine. Pictures: ${target}`}\n`,
);
if (problems.length) process.exitCode = 1;
