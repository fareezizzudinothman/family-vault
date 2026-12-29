import { el } from '../../utils/dom.js';

/**
 * Events in order, as stops on a line. `items`: [{ mark, title, when, text, action }]. `mark`
 * is a short text before the line, such as a year; `action` is an element.
 */
export const timeline = (items) =>
  el(
    'ol',
    { class: items.some(({ mark }) => mark) ? 'timeline years' : 'timeline' },
    ...items.map(({ mark, title, when, text, action }) =>
      el(
        'li',
        {},
        el(
          'div',
          {},
          // The full date is in `when`.
          ...(mark ? [el('span', { class: 'timeline-mark', 'aria-hidden': 'true' }, mark)] : []),
          el('div', {}, title),
          ...(when ? [el('div', { class: 'muted' }, when)] : []),
          ...(text ? [el('div', {}, text)] : []),
        ),
        ...(action ? [action] : []),
      ),
    ),
  );
