import { el } from '../../utils/dom.js';
import { formatSize } from '../../utils/format.js';
import { icon } from '../icons.js';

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
  zone.append(input, chosen);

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
    const files = new DataTransfer();
    const dropped = [...event.dataTransfer.files];
    for (const file of input.multiple ? dropped : dropped.slice(0, 1)) files.items.add(file);
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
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
