/**
 * Makes the pictures in README.md from the folder that `npm run screenshots` fills:
 * node --import tsx scripts/readme-images.ts <folder>
 */
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const source = process.argv[2];
if (!source) throw new Error('Name the folder with the screenshots.');
const target = path.resolve('docs/images');

const LINES = ['#ff8a4c', '#ff6fae', '#5aa5ff', '#8bd450', '#ffc83d', '#a78bfa'];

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
    color: '#101b41',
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
  { name: 'family', color: '#c2410c', height: 770, shots: pair('profile', 'family') },
  { name: 'tree', color: '#3b7a1a', height: 770, shots: pair('tree', 'tree', 'desktop', 662) },
  { name: 'documents', color: '#1d5fd1', height: 770, shots: pair('documents') },
  { name: 'photos', color: '#c21d66', height: 770, shots: pair('photos', 'photo') },
  { name: 'children', color: '#ffc83d', height: 770, shots: pair('child-growth', 'child') },
  { name: 'insurance', color: '#6b40c4', height: 770, shots: pair('insurance', 'policy') },
  { name: 'dark', color: '#070d26', height: 770, shots: pair('dashboard', 'dashboard', 'dark') },
];

const dataUrl = async (file: string, type: string) =>
  `data:${type};base64,${(await readFile(file)).toString('base64')}`;

async function html(scene: Scene): Promise<string> {
  const font = await dataUrl('frontend/public/fonts/barlow-700.woff2', 'font/woff2');
  const shots = await Promise.all(
    scene.shots.map(async ({ view, page, phone, css }) => {
      const image = await dataUrl(path.join(source!, view, `${page}.png`), 'image/png');
      return `<div class="${phone ? 'phone' : 'window'}" style="${css}"><img src="${image}"></div>`;
    }),
  );
  const title = scene.title
    ? `<h1>${scene.title}</h1><p>Everything about your family, on one map.</p>
      <svg viewBox="0 0 1500 300">${LINES.map(
        (color, i) =>
          `<path d="M860 ${255 - i * 13} H${980 + i * 22} L${1100 + i * 22} ${135 - i * 13} H1500"
            stroke="${color}" stroke-width="8" fill="none"/>`,
      ).join('')}</svg>`
    : '';
  return `<style>
    @font-face { font-family: Barlow; src: url(${font}); }
    * { box-sizing: border-box; margin: 0; }
    body { background: transparent; font-family: Barlow; color: #fff; }
    main { position: relative; width: 1500px; height: ${scene.height}px; overflow: hidden;
      border-radius: 40px; background: ${scene.color}; }
    h1 { position: absolute; left: 70px; top: 62px; font-size: 104px; line-height: 1; }
    p { position: absolute; left: 74px; top: 184px; font-size: 38px; color: #c5d0ee; }
    svg { position: absolute; inset: 0 0 auto; }
    .window, .phone { position: absolute; overflow: hidden; box-shadow: 0 24px 60px #0007; }
    .window { border-radius: 22px 22px 0 0; }
    .phone { border: 10px solid #050a1c; border-radius: 44px; background: #050a1c; }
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
