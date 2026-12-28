import { el } from '../../utils/dom.js';

/** Events in order. `items`: [{ title, when, text, action }]; `action` is an element. */
export const timeline = (items) =>
  el(
    'ol',
    { class: 'timeline' },
    ...items.map(({ title, when, text, action }) =>
      el(
        'li',
        {},
        el(
          'div',
          {},
          el('div', {}, title),
          el('div', { class: 'muted' }, when),
          ...(text ? [el('div', {}, text)] : []),
        ),
        ...(action ? [action] : []),
      ),
    ),
  );
