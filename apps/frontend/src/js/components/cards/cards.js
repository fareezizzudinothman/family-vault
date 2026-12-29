import { el } from '../../utils/dom.js';
import { countUp } from '../animations/motion.js';

/** A part of a page in a box. Without a title when that is null. */
export const card = (title, ...content) =>
  el('section', { class: 'card' }, ...(title ? [el('h2', {}, title)] : []), ...content);

/** The same with a link at the right of its title: [address, label]. */
export const linkedCard = (title, link, ...content) =>
  el(
    'section',
    { class: 'card' },
    el(
      'div',
      { class: 'card-head' },
      el('h2', {}, title),
      ...(link ? [el('a', { href: link[0] }, link[1])] : []),
    ),
    ...content,
  );

/**
 * Key figures in one strip. `items`: [{ label, value, show, detail, href, urgent }]. A number
 * is counted up, and `show` turns it into text.
 */
export const stats = (items) =>
  el(
    'div',
    { class: 'stats' },
    ...items.map(({ label, value, show, detail, href, urgent }) => {
      const number = el('strong', {}, String(value));
      return el(
        href ? 'a' : 'div',
        { class: urgent ? 'stat urgent' : 'stat', href },
        el('span', { class: 'muted' }, label),
        typeof value === 'number' ? countUp(number, value, show) : number,
        ...(detail ? [el('span', { class: 'muted stat-detail' }, detail)] : []),
      );
    }),
  );
