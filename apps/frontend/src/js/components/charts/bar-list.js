import { el } from '../../utils/dom.js';

/** Compares amounts as bars. `items`: [{ label, value, text }], largest first. */
export function barList(items) {
  const largest = Math.max(...items.map(({ value }) => value), 1);
  return el(
    'ul',
    { class: 'bars' },
    ...items.map(({ label, value, text }) => {
      const bar = el('span', { class: 'bar' });
      // Set as a property: the security policy forbids style attributes.
      bar.style.width = `${(value / largest) * 100}%`;
      return el(
        'li',
        {},
        el('span', { class: 'bar-label' }, label),
        el('span', { class: 'bar-value' }, text),
        el('span', { class: 'bar-track', 'aria-hidden': 'true' }, bar),
      );
    }),
  );
}
