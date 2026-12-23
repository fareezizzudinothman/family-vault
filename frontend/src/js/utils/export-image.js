const MAX_PIXELS = 8000;

/** Draws an SVG element on a white canvas, as sharp as the size allows. */
async function toCanvas(element) {
  const width = Number(element.getAttribute('data-width'));
  const height = Number(element.getAttribute('data-height'));
  const scale = Math.min(2, MAX_PIXELS / width, MAX_PIXELS / height);

  const copy = element.cloneNode(true);
  copy.setAttribute('width', width);
  copy.setAttribute('height', height);
  // Collapse buttons make no sense in a picture.
  copy.querySelectorAll('.tree-toggle').forEach((toggle) => toggle.remove());
  const source = new XMLSerializer().serializeToString(copy);
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }));
  try {
    const image = new Image(width, height);
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const toBlob = (canvas, type, quality) =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be created.'))),
      type,
      quality,
    );
  });

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function downloadPng(element, name) {
  download(await toBlob(await toCanvas(element), 'image/png'), `${name}.png`);
}

export async function downloadPdf(element, name) {
  const canvas = await toCanvas(element);
  const jpeg = new Uint8Array(await (await toBlob(canvas, 'image/jpeg', 0.92)).arrayBuffer());
  const pdf = createPdf(jpeg, canvas.width, canvas.height);
  download(new Blob([pdf], { type: 'application/pdf' }), `${name}.pdf`);
}

/**
 * A PDF with one A4 landscape page that shows one JPEG as large as fits.
 * @param {Uint8Array} jpeg
 * @param {number} width
 * @param {number} height
 * @returns {Uint8Array<ArrayBuffer>}
 */
export function createPdf(jpeg, width, height) {
  const page = { width: 842, height: 595, margin: 28 };
  const scale = Math.min(
    (page.width - 2 * page.margin) / width,
    (page.height - 2 * page.margin) / height,
  );
  const [w, h] = [width * scale, height * scale];
  const [x, y] = [(page.width - w) / 2, (page.height - h) / 2];
  const drawing = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im Do Q`;

  const encoder = new TextEncoder();
  const parts = [];
  const offsets = [];
  let length = 0;
  const write = (data) => {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (...content) => {
    offsets.push(length);
    write(`${offsets.length} 0 obj\n`);
    content.forEach(write);
    write('\nendobj\n');
  };

  write('%PDF-1.4\n');
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] ` +
      '/Resources << /XObject << /Im 4 0 R >> >> /Contents 5 0 R >>',
  );
  object(
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB ` +
      `/BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    jpeg,
    '\nendstream',
  );
  object(`<< /Length ${drawing.length} >>\nstream\n${drawing}\nendstream`);
  const table = length;
  const entries = offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`);
  write(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${entries.join('')}`);
  write(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);

  const result = new Uint8Array(length);
  let position = 0;
  for (const part of parts) {
    result.set(part, position);
    position += part.length;
  }
  return result;
}
