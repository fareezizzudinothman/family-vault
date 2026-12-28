import { el, svg } from '../../utils/dom.js';
import { icon } from '../icons.js';

/** The round door of the vault, which turns open when the page is opened. Decorative. */
export const vaultDoor = () =>
  svg(
    'svg',
    { class: 'vault-door', viewBox: '-100 -100 200 200', 'aria-hidden': 'true' },
    svg('circle', { class: 'vault-rim', r: 94 }),
    svg('circle', { class: 'vault-plate', r: 76 }),
    ...Array.from({ length: 12 }, (_, index) =>
      svg('circle', { class: 'vault-bolt', cy: -85, r: 4, transform: `rotate(${index * 30})` }),
    ),
    svg(
      'g',
      { class: 'vault-wheel' },
      svg('circle', { class: 'vault-ring', r: 40 }),
      ...[0, 60, 120].map((angle) =>
        svg('path', { class: 'vault-spoke', d: 'M0-58V58', transform: `rotate(${angle})` }),
      ),
      svg('circle', { class: 'vault-hub', r: 15 }),
    ),
  );

/**
 * The boxes of the vault: one per category, and one for everything. `boxes`:
 * [{ value, label, icon }]. Returns the element and an object with the chosen `value`.
 */
export function lockers(boxes, onChange) {
  const state = { value: '' };
  const buttons = boxes.map(({ value, label, icon: name }) =>
    el(
      'button',
      {
        type: 'button',
        class: 'locker',
        'aria-pressed': String(value === state.value),
        onclick: () => {
          state.value = value;
          buttons.forEach((button, index) =>
            button.setAttribute('aria-pressed', String(boxes[index].value === value)),
          );
          onChange();
        },
      },
      icon(name),
      label,
    ),
  );
  const element = el('div', { class: 'lockers', role: 'group', 'aria-label': 'Kinds' }, ...buttons);
  return { element, state };
}

const KINDS = { 'application/pdf': 'PDF', 'text/plain': 'TXT' };
const kindOf = (mimeType, name) =>
  KINDS[mimeType] ?? (name?.split('.').at(-1) ?? 'file').slice(0, 4).toUpperCase();

/** A drawn sheet of paper with the type of the file and the symbol of its category. */
export const sheet = ({ mimeType, originalName, icon: name }) =>
  el(
    'span',
    { class: 'sheet', 'aria-hidden': 'true' },
    icon(name),
    el('span', { class: 'sheet-type' }, kindOf(mimeType, originalName)),
  );
