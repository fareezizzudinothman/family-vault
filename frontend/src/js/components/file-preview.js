import { el } from '../utils/dom.js';

const IMAGES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_TEXT = 200_000;
const PDFJS = '/vendor/pdfjs';

/** Shows a stored file inside the page. Types without a preview get a short message. */
export function filePreview({ url, mimeType, name }) {
  const box = el('div', { class: 'preview' });
  const fail = () => {
    box.replaceChildren(
      el('p', { class: 'muted', role: 'alert' }, 'The preview failed. Download the file instead.'),
    );
  };
  if (IMAGES.includes(mimeType)) {
    box.append(el('img', { src: url, alt: `Preview of ${name}`, onerror: fail }));
  } else if (mimeType === 'application/pdf') {
    box.append(el('p', { class: 'muted' }, 'Loading preview…'));
    showPdf(box, url, name).catch(fail);
  } else if (mimeType === 'text/plain') {
    showText(box, url).catch(fail);
  } else {
    box.append(el('p', { class: 'muted' }, 'This type has no preview. Download it to open it.'));
  }
  return box;
}

async function load(url) {
  const response = await fetch(url, { credentials: 'same-origin' });
  if (!response.ok) throw new Error('Not available');
  return response;
}

async function showText(box, url) {
  const text = await (await load(url)).text();
  box.replaceChildren(el('pre', { tabindex: '0' }, text.slice(0, MAX_TEXT)));
}

/** One page at a time, so a long document does not fill the memory of a phone. */
async function showPdf(box, url, name) {
  const [pdfjs, data] = await Promise.all([
    import(`${PDFJS}/build/pdf.min.mjs`),
    load(url).then((response) => response.arrayBuffer()),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}/build/pdf.worker.min.mjs`;
  const loading = pdfjs.getDocument({
    data,
    cMapUrl: `${PDFJS}/cmaps/`,
    standardFontDataUrl: `${PDFJS}/standard_fonts/`,
    wasmUrl: `${PDFJS}/wasm/`,
  });
  const pdf = await loading.promise;
  // The worker keeps the whole file in memory until it is told to stop.
  window.addEventListener('hashchange', () => loading.destroy(), { once: true });

  const canvas = el('canvas', { role: 'img' });
  const position = el('span', { role: 'status' });
  const previous = el('button', { type: 'button', class: 'secondary' }, 'Previous');
  const next = el('button', { type: 'button', class: 'secondary' }, 'Next');
  previous.hidden = next.hidden = pdf.numPages === 1;
  let current = 1;

  async function show(number) {
    previous.disabled = next.disabled = true;
    const page = await pdf.getPage(number);
    const natural = page.getViewport({ scale: 1 });
    const width = Math.min(box.clientWidth || natural.width, 1000);
    const pixels = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = page.getViewport({ scale: (width / natural.width) * pixels });
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.style.width = `${Math.floor(viewport.width / pixels)}px`;
    await page.render({ canvas, viewport }).promise;
    page.cleanup();
    current = number;
    canvas.setAttribute('aria-label', `Preview of ${name}, page ${number}`);
    position.textContent = `Page ${number} of ${pdf.numPages}`;
    previous.disabled = number === 1;
    next.disabled = number === pdf.numPages;
  }
  const failed = () => {
    position.textContent = 'This page cannot be shown.';
    previous.disabled = next.disabled = false;
  };
  previous.addEventListener('click', () => show(Math.max(1, current - 1)).catch(failed));
  next.addEventListener('click', () => show(Math.min(pdf.numPages, current + 1)).catch(failed));

  await show(1);
  box.replaceChildren(canvas, el('div', { class: 'row pages' }, previous, position, next));
}
