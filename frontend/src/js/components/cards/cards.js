import { el } from '../../utils/dom.js';
import { countUp } from '../animations/motion.js';

/** A part of a page in a box. Without a title when that is null. */
export const card = (title, ...content) =>
  el('section', { class: 'card' }, ...(title ? [el('h2', {}, title)] : []), ...content);

/** A large number. `show` turns the number into text. */
export const figure = (value, label, show) =>
  el(
    'div',
    { class: 'figure' },
    countUp(el('strong', {}), value, show),
    el('span', { class: 'muted' }, label),
  );
