import { el } from '../../utils/dom.js';
import { icon } from '../icons.js';

/**
 * The categories beside the documents. `items`: [{ value, label, icon }]. Returns the element
 * and an object with the chosen `value`.
 */
export function categoryList(items, onChange) {
  const state = { value: '' };
  const buttons = items.map(({ value, label, icon: name }) =>
    el(
      'button',
      {
        type: 'button',
        class: 'category',
        'aria-pressed': String(value === state.value),
        onclick: () => {
          state.value = value;
          buttons.forEach((button, index) =>
            button.setAttribute('aria-pressed', String(items[index].value === value)),
          );
          onChange();
        },
      },
      icon(name),
      label,
    ),
  );
  const element = el(
    'div',
    { class: 'categories', role: 'group', 'aria-label': 'Categories' },
    ...buttons,
  );
  return { element, state };
}

const KINDS = { 'application/pdf': 'PDF', 'text/plain': 'TXT' };
export const kindOf = ({ mimeType, originalName }) =>
  KINDS[mimeType] ?? (originalName?.split('.').at(-1) ?? 'file').slice(0, 4).toUpperCase();

/** A small sheet of paper with the type of the file. */
export const sheet = (file) =>
  el('span', { class: 'sheet', 'aria-hidden': 'true' }, el('span', {}, kindOf(file)));
