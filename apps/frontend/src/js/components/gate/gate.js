import { el } from '../../utils/dom.js';

/** The page before logging in: what this is, and `content` beside it. */
export const gate = (...content) =>
  el(
    'div',
    { class: 'gate' },
    el(
      'div',
      { class: 'gate-side' },
      el('p', {}, 'The people, papers and photographs of your family, kept in one place.'),
      el('small', {}, 'Stored on your own server. Only invited people can log in.'),
    ),
    el('div', { class: 'gate-form' }, ...content),
  );
