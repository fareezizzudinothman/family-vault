import sharp from 'sharp';

/** Simple drawings for the demo family, so no photo of a real person is needed. */

const W = 1600;
const H = 1200;
const draw = (width: number, height: number, content: string) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${content}</svg>`,
    ),
  )
    .jpeg({ quality: 88 })
    .toBuffer();
const sky = (top: string, bottom: string) =>
  `<defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#s)"/>`;
const palm = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})"><path d="M0 0q-20-190 30-380" stroke="#7a5233" stroke-width="26" fill="none"/>${[
    -160, -125, -80, -35, 5,
  ]
    .map(
      (turn) =>
        `<path d="M30-380q90-60 200 20q-110-20-200-20z" fill="#2f7d4f" transform="rotate(${turn} 30 -380)"/>`,
    )
    .join('')}</g>`;
const lamp = (x: number, y: number, color: string) =>
  `<g transform="translate(${x} ${y})"><path d="M0-160V0" stroke="#e8d9a8" stroke-width="5"/><path d="M-46 0h92l22 80-68 90-68-90z" fill="${color}"/><path d="M-20 40h40v50h-40z" fill="#fff3c4"/></g>`;

const SCENES: Record<string, string> = {
  beach: `${sky('#7fd0ee', '#e9f8f4')}<circle cx="1260" cy="240" r="110" fill="#ffd860"/><rect y="640" width="${W}" height="250" fill="#2a9db5"/><path d="M0 700q200-40 400 0t400 0 400 0 400 0" stroke="#fff" stroke-width="10" fill="none" opacity=".6"/><path d="M0 860q500-90 1600 10v330H0z" fill="#f4dba4"/>${palm(320, 960)}<path d="M980 1010l150-190 150 190z" fill="#e4573d"/><path d="M1130 820v260" stroke="#fff" stroke-width="12"/>`,
  sunset: `${sky('#5b3f86', '#ff9a62')}<circle cx="820" cy="690" r="170" fill="#ffe08a"/><path d="M0 760q300-160 620-40t980-60v540H0z" fill="#3b2f55"/><path d="M0 930q500-120 900 0t700-40v310H0z" fill="#241d38"/>`,
  hills: `${sky('#a5dcf2', '#eef8ea')}<circle cx="300" cy="230" r="90" fill="#ffd45c"/><path d="M0 720q400-300 800-60t800-80v620H0z" fill="#9ccf86"/><path d="M0 900q500-220 1000-20t600-40v360H0z" fill="#5fa460"/><path d="M700 1200q60-240 260-330" stroke="#efe0b8" stroke-width="46" fill="none"/>`,
  lanterns: `${sky('#0f1f3f', '#33527c')}<circle cx="1280" cy="230" r="90" fill="#f6efd2"/><circle cx="1320" cy="205" r="82" fill="#172a4e"/>${lamp(330, 330, '#d9503f')}${lamp(680, 420, '#e6a42f')}${lamp(1010, 340, '#3f9a78')}${lamp(1330, 520, '#8a5fc0')}<path d="M0 1010h1600v190H0z" fill="#0b162c"/>`,
  cake: `<rect width="${W}" height="${H}" fill="#fbe3d2"/><rect y="860" width="${W}" height="340" fill="#d98f6a"/><ellipse cx="800" cy="900" rx="520" ry="60" fill="#fff"/><rect x="420" y="600" width="760" height="290" rx="36" fill="#b5538a"/><path d="M420 660q95 90 190 0t190 0 190 0 190 0v-24a36 36 0 0 0-36-36H456a36 36 0 0 0-36 36z" fill="#fff4f8"/>${[560, 680, 800, 920, 1040].map((x) => `<rect x="${x - 9}" y="470" width="18" height="130" fill="#4aa3c7"/><path d="M${x} 400q34 40 0 66q-34-26 0-66z" fill="#ffb52e"/>`).join('')}`,
  kite: `${sky('#6cbfe8', '#d9f0f2')}<path d="M0 940q600-150 1600 0v260H0z" fill="#79b765"/><path d="M1060 200l170 190-150 210-130-220z" fill="#e4573d"/><path d="M1060 200l20 400M950 380l280 10" stroke="#fff" stroke-width="8"/><path d="M1080 600q-260 160-560 420" stroke="#33474f" stroke-width="5" fill="none"/><circle cx="500" cy="930" r="34" fill="#7a4a2e"/><path d="M466 970h68l14 130h-96z" fill="#f2b632"/>`,
  city: `${sky('#1b2a52', '#d06b7c')}${[
    [80, 420],
    [300, 620],
    [470, 330],
    [900, 520],
    [1110, 380],
    [1340, 600],
  ]
    .map(
      ([x, y]) =>
        `<rect x="${x}" y="${y}" width="170" height="800" fill="#141d38"/>${[0, 1, 2, 3, 4].map((row) => `<path d="M${x! + 30} ${y! + 50 + row * 90}h34v40h-34zM${x! + 100} ${y! + 50 + row * 90}h34v40h-34z" fill="${(row + x!) % 3 ? '#ffd987' : '#3a4569'}"/>`).join('')}`,
    )
    .join(
      '',
    )}<path d="M700 1200V380l40-190 40 190v820z" fill="#22305a"/><path d="M700 640h80v26h-80z" fill="#ffd987"/>`,
  garden: `<rect width="${W}" height="${H}" fill="#cfe8c4"/>${Array.from({ length: 26 }, (_, i) => {
    const row = Math.floor(i / 6);
    const x = 130 + (i % 6) * 250 + (row % 2) * 110 + ((i * 37) % 50);
    const y = 110 + row * 230 + ((i * 53) % 70);
    const color = ['#e2607f', '#f2b632', '#ffffff', '#8d6bd0'][i % 4];
    return `<g transform="translate(${x} ${y})"><path d="M0 0v110" stroke="#3f8a4c" stroke-width="10"/>${[0, 72, 144, 216, 288].map((turn) => `<ellipse cy="-34" rx="22" ry="34" fill="${color}" transform="rotate(${turn})"/>`).join('')}<circle r="18" fill="#7a4a1e"/></g>`;
  }).join('')}`,
};
export const drawScene = (name: string) => draw(W, H, SCENES[name]!);

export interface Face {
  skin: string;
  cloth: string;
  background: string;
  hair: 'short' | 'scarf' | 'curly' | 'none';
  glasses?: boolean;
  grey?: boolean;
}
export function drawFace({ skin, cloth, background, hair, glasses, grey }: Face): Promise<Buffer> {
  const hairColor = grey ? '#c9c9c4' : '#2b211d';
  const head = '<ellipse cx="200" cy="185" rx="78" ry="92"';
  return draw(
    400,
    400,
    `<rect width="400" height="400" fill="${background}"/>
     <path d="M50 400q10-120 150-120t150 120z" fill="${cloth}"/>
     ${hair === 'scarf' ? `<path d="M200 62c-90 0-118 74-112 150 6 80 40 120 112 120s106-40 112-120c6-76-22-150-112-150z" fill="${cloth}"/>` : ''}
     ${hair === 'curly' ? [130, 165, 200, 235, 270].map((x, i) => `<circle cx="${x}" cy="${[135, 100, 88, 100, 135][i]}" r="42" fill="${hairColor}"/>`).join('') : ''}
     ${head} fill="${skin}"/>
     ${hair === 'short' ? `<path d="M118 180c-8-80 36-112 82-112s90 32 82 112c-14-40-40-56-82-56s-68 16-82 56z" fill="${hairColor}"/>` : ''}
     ${hair === 'scarf' ? `<path d="M126 160c4-52 34-80 74-80s70 28 74 80c-30-32-118-32-148 0z" fill="${cloth}"/>` : ''}
     <circle cx="170" cy="190" r="8" fill="#2b211d"/><circle cx="230" cy="190" r="8" fill="#2b211d"/>
     ${glasses ? '<g fill="none" stroke="#3a3a3a" stroke-width="6"><circle cx="170" cy="190" r="26"/><circle cx="230" cy="190" r="26"/><path d="M196 188h8"/></g>' : ''}
     <path d="M168 232q32 30 64 0" stroke="#8a3b2e" stroke-width="7" fill="none" stroke-linecap="round"/>`,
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
