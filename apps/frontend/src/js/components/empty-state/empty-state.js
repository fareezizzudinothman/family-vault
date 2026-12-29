import { el } from '../../utils/dom.js';
import { icon } from '../icons.js';

/** Shown where a list is empty. `text` and `action` ([address, label]) may be left out. */
export const emptyState = ({ icon: name, title, text, action }) =>
  el(
    'div',
    { class: 'empty' },
    icon(name),
    el('strong', {}, title),
    ...(text ? [el('p', {}, text)] : []),
    ...(action ? [el('a', { class: 'button-link primary', href: action[0] }, action[1])] : []),
  );
