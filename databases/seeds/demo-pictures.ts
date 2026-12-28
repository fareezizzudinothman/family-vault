import sharp from 'sharp';

/**
 * Pictures for the demo family, drawn with light, haze and grain so they look calm next to
 * real photos. The portraits are outlines against the light, so nobody real is shown.
 */

const W = 1600;
const H = 1200;

/** The same picture every time, so the demo can be compared before and after a change. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

async function develop(width: number, height: number, content: string): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${content}</svg>`;
  const grain = await sharp({
    create: {
      width,
      height,
      channels: 3,
      background: '#808080',
      noise: { type: 'gaussian', mean: 128, sigma: 9 },
    },
  })
    .png()
    .toBuffer();
  return sharp(Buffer.from(svg))
    .flatten({ background: '#000000' })
    .composite([{ input: grain, blend: 'soft-light' }])
    .jpeg({ quality: 88 })
    .toBuffer();
}

const gradient = (id: string, stops: string[], direction = 'x2="0" y2="1"') =>
  `<linearGradient id="${id}" ${direction}>${stops
    .map((color, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${color}"/>`)
    .join('')}</linearGradient>`;
const glow = (id: string, color: string, strength: number) =>
  `<radialGradient id="${id}"><stop stop-color="${color}" stop-opacity="${strength}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
const blur = (id: string, amount: number) =>
  `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${amount}"/></filter>`;
const sky = (stops: string[], more = '') =>
  `<defs>${gradient('sky', stops)}${blur('soft', 3)}${blur('far', 30)}${more}</defs><rect width="${W}" height="${H}" fill="url(#sky)"/>`;

/** A line of hills from left to right: waves of several sizes on top of each other. */
function ridge(seed: number, y: number, height: number, color: string, rough = 1) {
  const random = randomFrom(seed);
  const waves = [1, 2.3, 4.7, 9.1, 19, 37].map((frequency, i) => ({
    frequency,
    size: (height / 1.9 ** i) * (i > 2 ? rough : 1),
    phase: random() * 7,
  }));
  const points = Array.from({ length: 161 }, (_, i) => {
    const x = i / 160;
    const wave = waves.reduce(
      (sum, { frequency, size, phase }) => sum + Math.sin(x * frequency * 3.6 + phase) * size,
      0,
    );
    return `${(x * W).toFixed(0)} ${(y - wave).toFixed(1)}`;
  });
  return `<path d="M0 ${H}L${points.join('L')}L${W} ${H}z" fill="${color}"/>`;
}

/** Lights that are out of focus. */
function lights(seed: number, amount: number, colors: string[], top: number, bottom: number) {
  const random = randomFrom(seed);
  return Array.from({ length: amount }, () => {
    const radius = 14 + random() * 62;
    const [x, y] = [random() * W, top + random() * (bottom - top)];
    const color = colors[Math.floor(random() * colors.length)];
    const strength = (0.12 + random() * 0.4).toFixed(2);
    return `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${radius.toFixed(0)}" fill="${color}" opacity="${strength}" filter="url(#soft)"/>`;
  }).join('');
}

/** Light on water: many short lines, longer and further apart towards the front. */
function water(seed: number, top: number, bottom: number, color: string, center?: number) {
  const random = randomFrom(seed);
  return Array.from({ length: 260 }, () => {
    const depth = random() ** 1.6;
    const y = top + depth * (bottom - top);
    const spread = center === undefined ? W : 90 + depth * 420;
    const x = (center ?? W / 2) + (random() - 0.5) * spread;
    const length = 14 + depth * 130 * random();
    return `<path d="M${(x - length / 2).toFixed(0)} ${y.toFixed(0)}h${length.toFixed(0)}" stroke="${color}" stroke-width="${(1 + depth * 4).toFixed(1)}" stroke-linecap="round" opacity="${(0.15 + random() * 0.45).toFixed(2)}"/>`;
  }).join('');
}

function skyline(seed: number, base: number, tallest: number, color: string, windows: string) {
  const random = randomFrom(seed);
  let content = '';
  for (let x = -20; x < W;) {
    const width = 60 + random() * 110;
    const height = tallest * (0.35 + random() * 0.65);
    content += `<rect x="${x.toFixed(0)}" y="${(base - height).toFixed(0)}" width="${(width + 2).toFixed(0)}" height="${(H - base + height).toFixed(0)}" fill="${color}"/>`;
    for (let row = base - height + 22; row < base; row += 24) {
      for (let column = x + 12; column < x + width - 14; column += 20) {
        if (random() < 0.34) {
          content += `<rect x="${column.toFixed(0)}" y="${row.toFixed(0)}" width="8" height="12" fill="${windows}" opacity="${(0.3 + random() * 0.6).toFixed(2)}"/>`;
        }
      }
    }
    x += width;
  }
  return content;
}

function leaves(seed: number, amount: number, colors: string[], size: number, extra = '') {
  const random = randomFrom(seed);
  return Array.from({ length: amount }, () => {
    const [x, y] = [random() * W, random() * H];
    const turn = random() * 360;
    const length = size * (0.6 + random() * 0.8);
    const color = colors[Math.floor(random() * colors.length)];
    return `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${turn.toFixed(0)})" ${extra}><path d="M0 0Q${length / 2} ${-length / 3.4} ${length} 0Q${length / 2} ${length / 3.4} 0 0z" fill="${color}"/><path d="M0 0H${length * 0.92}" stroke="#ffffff" stroke-width="1.5" opacity=".14"/></g>`;
  }).join('');
}

const candle = (x: number, y: number) =>
  `<rect x="${x - 7}" y="${y}" width="14" height="150" rx="4" fill="#e9ddc9"/><circle cx="${x}" cy="${y - 34}" r="150" fill="url(#flame)"/><path d="M${x} ${y - 74}q26 40 0 66q-26-26 0-66z" fill="#ffe9b8" filter="url(#soft)"/>`;

const SCENES: Record<string, () => string> = {
  beach: () =>
    `${sky(['#9fb9c9', '#cfdcdf', '#efe9dd', '#efe9dd'])}
     ${ridge(11, 560, 34, '#8ea6ae', 0.6)}
     <defs>${gradient('sea', ['#7fa3ab', '#5d8d97', '#a9c2bd'])}${gradient('sand', ['#d9c8ac', '#c7b08d'])}</defs>
     <rect y="590" width="${W}" height="330" fill="url(#sea)"/>
     ${water(5, 600, 860, '#e6efec')}
     <path d="M0 880Q420 800 820 872T1600 822V1200H0z" fill="#eef1ec" filter="url(#soft)" opacity=".9"/>
     <path d="M0 905Q420 828 820 898T1600 850V1200H0z" fill="url(#sand)"/>`,
  sunset: () =>
    `${sky(['#41506b', '#9b7f86', '#e0a37d', '#f3cf9f', '#f3cf9f'], glow('sun', '#fff0cf', 0.95))}
     <circle cx="930" cy="690" r="420" fill="url(#sun)"/><circle cx="930" cy="690" r="52" fill="#fff6e2" filter="url(#soft)"/>
     ${ridge(23, 735, 46, '#7a6470', 0.8)}
     <defs>${gradient('sea', ['#b98a78', '#5b566b', '#2c3345'])}</defs>
     <rect y="780" width="${W}" height="420" fill="url(#sea)"/>${water(9, 790, 1190, '#ffe2b4', 930)}
     ${ridge(31, 1190, 40, '#1d2230')}`,
  hills: () =>
    `${sky(['#a9bfcc', '#dbe4e4', '#f0ece0'], glow('sun', '#fffaf0', 0.8))}
     <circle cx="380" cy="380" r="520" fill="url(#sun)"/>
     ${ridge(41, 560, 90, '#a9bcc2')}${ridge(17, 680, 100, '#83a0a0')}${ridge(29, 810, 110, '#5f8279')}
     ${ridge(37, 960, 100, '#3f6456', 1.4)}${ridge(53, 1130, 70, '#27463b', 2)}`,
  lanterns: () =>
    `${sky(['#131a27', '#26324a', '#3b3f55'], glow('warm', '#f1b56b', 0.5))}
     <ellipse cx="800" cy="820" rx="1000" ry="420" fill="url(#warm)"/>
     ${lights(7, 90, ['#f0b469', '#e98f55', '#f6d79e', '#d9705a'], 160, 1120)}
     ${ridge(61, 1160, 26, '#0d121c', 2)}`,
  cake: () =>
    `${sky(['#2c2421', '#54413a', '#7b5a49'], glow('flame', '#ffcf87', 0.55))}
     ${lights(13, 34, ['#f3c78d', '#d99569', '#fbe6c2'], 60, 620)}
     <defs>${gradient('cream', ['#fbf3e6', '#d9c3aa'], 'x2="1" y2=".4"')}${gradient('table', ['#4b372f', '#2a1f1b'])}</defs>
     <rect y="980" width="${W}" height="220" fill="url(#table)"/>
     <ellipse cx="800" cy="1000" rx="560" ry="60" fill="#efe6da"/>
     <path d="M380 720v250q420 90 840 0V720z" fill="url(#cream)"/><ellipse cx="800" cy="720" rx="420" ry="80" fill="#fdf8ef"/>
     ${[560, 680, 800, 920, 1040].map((x, i) => candle(x, 560 + Math.abs(i - 2) * -6)).join('')}`,
  kite: () =>
    `${sky(['#86a9c4', '#bdd0da', '#e8ebe4'], glow('sun', '#ffffff', 0.55))}
     <g filter="url(#far)" fill="#ffffff" opacity=".6"><ellipse cx="420" cy="330" rx="330" ry="56"/><ellipse cx="1240" cy="560" rx="380" ry="50"/><ellipse cx="620" cy="700" rx="420" ry="44"/></g>
     <path d="M1010 330q-160 340-520 660" stroke="#55646c" stroke-width="2.5" fill="none" opacity=".7"/>
     <g transform="translate(1010 330) rotate(24)"><path d="M0-120 74 0 0 150-74 0z" fill="#b2493c"/><path d="M0-120 74 0 0 150z" fill="#8f382e"/><path d="M0-120V150M-74 0H74" stroke="#f2e6d8" stroke-width="3"/><path d="M0 150q40 60-8 120t14 120" stroke="#b2493c" stroke-width="5" fill="none"/></g>
     ${ridge(19, 1000, 40, '#8ba58c')}${ridge(43, 1090, 40, '#5b7d62', 2)}`,
  city: () =>
    `${sky(['#1d2840', '#48506f', '#a97f7d', '#d9a783', '#d9a783'])}
     <g filter="url(#soft)">${skyline(5, 1000, 420, '#4c4d66', '#f3cf9a')}</g>
     ${skyline(21, 1130, 560, '#1c2337', '#ffd99b')}
     <path d="M760 1200V330l24-190 24 190v870z" fill="#161c2d"/>`,
  garden: () =>
    `${sky(['#5e7d5f', '#38563f'], glow('sun', '#f4f3c9', 0.6))}
     <g filter="url(#far)">${leaves(3, 60, ['#86a56f', '#4e7350', '#a8bd82'], 320)}</g>
     <circle cx="1180" cy="200" r="620" fill="url(#sun)"/>
     ${leaves(17, 70, ['#5d8757', '#3f6a47', '#7ba064', '#2f5639'], 210, 'filter="url(#soft)"')}
     ${leaves(29, 34, ['#6f9a60', '#4a7a4d', '#8fb274'], 250)}`,
};
export const drawScene = (name: string) => develop(W, H, SCENES[name]!());

export interface Face {
  /** The light behind the person. */
  light: string;
  hair: 'short' | 'scarf' | 'long';
}

/** Someone in front of a bright window: only the outline is visible. */
export function drawFace({ light, hair }: Face): Promise<Buffer> {
  const shoulders =
    '<path d="M22 420q4-104 98-130 38-10 44-46l72 0q6 36 44 46 94 26 98 130z"/><ellipse cx="200" cy="172" rx="62" ry="78"/>';
  const head = {
    short: '<path d="M136 178c-14-76 20-108 66-108 48 0 76 34 62 108z"/>',
    long: '<path d="M200 66c-58 0-84 42-82 100 2 60-8 96-26 130 40 20 176 20 216 0-18-34-24-70-24-130 0-58-26-100-84-100z"/>',
    scarf:
      '<path d="M200 62c-64 0-92 48-90 110 2 58 0 92-34 136 56 30 192 30 248 0-34-44-32-78-34-136 2-62-26-110-90-110z"/>',
  }[hair];
  return develop(
    400,
    400,
    `<defs>${gradient('wall', [light, light, '#2b323c'], 'x2=".7" y2="1"')}${glow('window', '#ffffff', 0.75)}${blur('edge', 1.1)}${blur('halo', 14)}</defs>
     <rect width="400" height="400" fill="url(#wall)"/><circle cx="130" cy="110" r="270" fill="url(#window)"/>
     <g fill="#ffffff" opacity=".35" filter="url(#halo)">${shoulders}${head}</g>
     <g fill="#29303a" filter="url(#edge)">${shoulders}${head}</g>`,
  );
}

/** A one-page PDF with plain text. */
export function drawPdf(title: string, lines: string[]): Buffer {
  const safe = (text: string) => text.replace(/[\\()]/g, '\\$&');
  const content = `BT /F1 24 Tf 60 770 Td (${safe(title)}) Tj /F1 12 Tf 0 -16 Td ${['', ...lines]
    .map((line) => `0 -22 Td (${safe(line)}) Tj`)
    .join(' ')} ET`;
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
    `<</Length ${content.length}>>stream\n${content}\nendstream`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
  ];
  let file = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = file.length;
    file += `${index + 1} 0 obj${object}endobj\n`;
    return offset;
  });
  const start = file.length;
  file += `xref\n0 6\n0000000000 65535 f \n${offsets.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(file, 'latin1');
}
