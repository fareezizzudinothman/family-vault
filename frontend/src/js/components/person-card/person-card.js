import { el } from '../../utils/dom.js';

/**
 * A person with their picture and name. `picture` is an `avatar()`, `lines` are shown below
 * the name, and `actions` are links and buttons for this person.
 */
export const personCard = ({ href, name, picture, lines = [], actions = [] }) =>
  el(
    'li',
    { class: 'person' },
    picture,
    el(
      'div',
      { class: 'person-text' },
      el('a', { class: 'person-link', href }, name),
      ...lines.filter(Boolean).map((line) => el('div', { class: 'person-line' }, line)),
    ),
    ...(actions.length ? [el('div', { class: 'person-actions' }, ...actions)] : []),
  );

export const people = (cards, className = '') =>
  el('ul', { class: `people ${className}` }, ...cards);
