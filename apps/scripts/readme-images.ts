/**
 * Makes the pictures in README.md from the folder that `npm run screenshots` fills:
 * node --import tsx apps/scripts/readme-images.ts <folder>
 */
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const source = process.argv[2];
if (!source) throw new Error('Name the folder with the screenshots.');
const target = path.resolve('docs/images');

type Shot = { view: string; page: string; phone?: boolean; css: string };
type Scene = { name: string; color: string; height: number; title?: string; shots: Shot[] };

/** A wide window with a phone in front of it. */
const pair = (page: string, phone = page, view = 'desktop', height = 700): Shot[] => [
  { view, page, css: `left:70px;top:70px;width:1060px;height:${height}px` },
  {
    view: 'mobile',
    page: phone,
    phone: true,
    css: 'right:70px;top:150px;width:290px;height:610px',
  },
];

const SCENES: Scene[] = [
  {
    name: 'hero',
    color: '#14263c',
    height: 1010,
    title: 'Family Vault',
    shots: [
      { view: 'desktop', page: 'dashboard', css: 'left:70px;top:300px;width:1060px;height:760px' },
      {
        view: 'mobile',
        page: 'dashboard',
        phone: true,
        css: 'right:70px;top:350px;width:300px;height:640px',
      },
    ],
  },
  { name: 'family', color: '#e6ebf1', height: 770, shots: pair('profile', 'family') },
  { name: 'tree', color: '#e0eae5', height: 770, shots: pair('tree', 'tree', 'desktop', 662) },
  { name: 'documents', color: '#e2e9f1', height: 770, shots: pair('documents') },
  { name: 'photos', color: '#e9e6ed', height: 770, shots: pair('photos', 'photo') },
  { name: 'children', color: '#dfeaea', height: 770, shots: pair('child-growth', 'child') },
  { name: 'insurance', color: '#e5e7f0', height: 770, shots: pair('insurance', 'policy') },
  { name: 'vehicles', color: '#ebe6de', height: 770, shots: pair('vehicle', 'vehicles') },
  { name: 'property', color: '#e4e8dd', height: 770, shots: pair('property-one', 'property') },
  { name: 'inventory', color: '#e9e5dd', height: 770, shots: pair('inventory', 'subscriptions') },
  { name: 'finances', color: '#dde8e3', height: 770, shots: pair('finances', 'saving') },
  { name: 'emergency', color: '#eee3df', height: 770, shots: pair('emergency-one', 'contacts') },
  { name: 'notes', color: '#ece8da', height: 770, shots: pair('notes', 'note') },
  { name: 'calendar', color: '#e3e4ee', height: 770, shots: pair('calendar', 'reminders') },
  {
    name: 'themes',
    color: '#e6e4e8',
    height: 770,
    shots: [
      {
        view: 'desktop',
        page: 'theme-forest',
        css: 'left:70px;top:70px;width:900px;height:563px;border-radius:14px',
      },
      {
        view: 'desktop',
        page: 'theme-plum',
        css: 'right:70px;top:210px;width:900px;height:570px',
      },
    ],
  },
  { name: 'dark', color: '#1b2028', height: 770, shots: pair('dashboard', 'dashboard', 'dark') },
];

const dataUrl = async (file: string, type: string) =>
  `data:${type};base64,${(await readFile(file)).toString('base64')}`;

async function html(scene: Scene): Promise<string> {
  const font = await dataUrl('apps/frontend/public/fonts/geist.woff2', 'font/woff2');
  const shots = await Promise.all(
    scene.shots.map(async ({ view, page, phone, css }) => {
      const image = await dataUrl(path.join(source!, view, `${page}.png`), 'image/png');
      return `<div class="${phone ? 'phone' : 'window'}" style="${css}"><img src="${image}"></div>`;
    }),
  );
  const title = scene.title
    ? `<h1>${scene.title}</h1><p>The people, papers and photographs of your family, kept in one place.</p>`
    : '';
  return `<style>
    @font-face { font-family: Geist; font-weight: 100 900; src: url(${font}); }
    * { box-sizing: border-box; margin: 0; }
    body { background: transparent; font-family: Geist; color: #fff; }
    main { position: relative; width: 1500px; height: ${scene.height}px; overflow: hidden;
      border-radius: 24px; background: ${scene.color}; }
    h1 { position: absolute; left: 70px; top: 78px; font-size: 76px; font-weight: 600; letter-spacing: -0.03em; line-height: 1; }
    p { position: absolute; left: 74px; top: 178px; font-size: 32px; color: #b4c1d1; }
    .window, .phone { position: absolute; overflow: hidden; box-shadow: 0 24px 60px -12px #0f1a2866; }
    .window { border-radius: 14px 14px 0 0; }
    .phone { border: 10px solid #14181d; border-radius: 44px; background: #14181d; }
    .phone img { border-radius: 34px; }
    img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top; }
  </style><main>${title}${shots.join('')}</main>`;
}

await mkdir(target, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 1010 } });
  for (const scene of SCENES) {
    await page.setContent(await html(scene));
    await page.evaluate('document.fonts.ready');
    const png = await page.locator('main').screenshot({ omitBackground: true });
    await sharp(png)
      .webp({ quality: 84 })
      .toFile(path.join(target, `${scene.name}.webp`));
  }
} finally {
  await browser.close();
}
