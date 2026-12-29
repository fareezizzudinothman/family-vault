import { el } from '../../utils/dom.js';
import { formatSize } from '../../utils/format.js';
import { icon } from '../icons.js';

/** Names such as "image.jpg" are the same for every picture of a phone camera. */
const cameraName = (time) =>
  `Photo ${new Date(time).toLocaleString('sv').replaceAll(':', '.')}.jpg`;

/** Puts files into a field, as if they had been chosen there. */
function setFiles(input, files) {
  const transfer = new DataTransfer();
  for (const file of input.multiple ? files : files.slice(-1)) transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

/**
 * A button that opens the camera, only on devices with a touch screen. With a field for
 * several files each picture is added, so a letter can have many pages.
 */
export function cameraButton(input, facing = 'environment') {
  // JPEG, so an iPhone does not send its own format, which few programs can read.
  const camera = el('input', { type: 'file', accept: 'image/jpeg', capture: facing, hidden: '' });
  camera.addEventListener('change', () => {
    const [photo] = camera.files;
    if (!photo) return;
    const { type, lastModified } = photo;
    const named = new File([photo], cameraName(lastModified), { type, lastModified });
    camera.value = '';
    setFiles(input, [...input.files, named]);
  });
  const button = el(
    'button',
    { type: 'button', class: 'secondary', onclick: () => camera.click() },
    icon('camera'),
    'Take a photo',
  );
  return el('div', { class: 'camera' }, button, camera);
}

/**
 * Makes a file field also accept dropped files, and lists what was chosen. The field keeps
 * working as before, with a keyboard and in forms.
 */
export function dropZone(input) {
  const chosen = el('ul', { class: 'drop-files', 'aria-live': 'polite' });
  const zone = el(
    'div',
    { class: 'drop-zone' },
    icon('upload'),
    el(
      'p',
      { class: 'drop-hint' },
      input.multiple ? 'Drop files here, or' : 'Drop a file here, or',
    ),
  );
  input.before(zone);
  zone.append(
    input,
    ...(!input.accept || /jpe?g/.test(input.accept) ? [cameraButton(input)] : []),
    chosen,
  );

  const show = () =>
    chosen.replaceChildren(
      ...[...input.files].map(({ name, size }) =>
        el('li', {}, el('span', {}, name), el('span', { class: 'muted' }, formatSize(size))),
      ),
    );
  input.addEventListener('change', show);

  zone.addEventListener('dragover', (event) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    zone.classList.add('over');
  });
  zone.addEventListener('dragleave', (event) => {
    if (!zone.contains(event.relatedTarget)) zone.classList.remove('over');
  });
  zone.addEventListener('drop', (event) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    zone.classList.remove('over');
    setFiles(input, [...event.dataTransfer.files]);
  });

  return {
    /** Empties the field. Setting `value` alone would leave the old names in the list. */
    clear() {
      input.value = '';
      show();
    },
  };
}

/** A bar with a text, for work on several files. */
export function uploadProgress() {
  const bar = el('progress', { max: 1, value: 0, 'aria-label': 'Upload progress' });
  const text = el('p', { role: 'status' });
  bar.hidden = true;
  return {
    element: el('div', { class: 'upload-progress' }, bar, text),
    step(index, total, message) {
      bar.hidden = false;
      bar.max = total;
      bar.value = index;
      text.textContent = message;
    },
    end(message = '') {
      bar.hidden = true;
      text.textContent = message;
    },
  };
}
