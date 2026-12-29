import { el } from '../../utils/dom.js';
import { formatMoney } from '../../utils/format.js';

/** Adds up lines, of which some have no known amount. */
export const sumOf = (lines) => lines.reduce((total, { amount }) => total + (amount ?? 0), 0);

/**
 * One side of a balance sheet: groups with their total and share of the whole, and the lines
 * in each. `groups`: [{ title, lines: [{ href, name, note, amount }] }]. Empty groups are left
 * out and the largest comes first. An amount of null is shown as not known.
 */
export function balanceSheet({ title, total, groups, empty, wide = false }) {
  const shown = groups
    .filter(({ lines }) => lines.length)
    .map((group) => ({ ...group, sum: sumOf(group.lines) }))
    .sort((a, b) => b.sum - a.sum);
  return el(
    'section',
    { class: wide ? 'card balance balance-wide' : 'card balance' },
    el('div', { class: 'card-head' }, el('h2', {}, title), el('strong', {}, formatMoney(total, 0))),
    ...(shown.length
      ? [el('div', { class: 'balance-groups' }, ...shown.map((group) => sheetGroup(group, total)))]
      : [el('p', { class: 'muted' }, empty)]),
  );
}

function sheetGroup({ title, lines, sum }, total) {
  const bar = el('span', { class: 'bar' });
  // Set as a property: the security policy forbids style attributes.
  bar.style.width = `${total ? (sum / total) * 100 : 0}%`;
  return el(
    'div',
    { class: 'balance-group' },
    el('h3', {}, title, el('span', {}, formatMoney(sum, 0))),
    el('span', { class: 'bar-track', 'aria-hidden': 'true' }, bar),
    el(
      'ul',
      {},
      ...lines.map(({ href, name, note, amount }) =>
        el(
          'li',
          {},
          el(
            'span',
            {},
            href ? el('a', { href }, name) : name,
            ...(note ? [' ', el('span', { class: 'muted' }, note)] : []),
          ),
          el(
            'span',
            { class: amount === null ? 'muted' : null },
            amount === null ? 'Not known' : formatMoney(amount, 0),
          ),
        ),
      ),
    ),
  );
}
