import { el } from '../../utils/dom.js';

/**
 * A person as a portrait with their name. `picture` is an `avatar()`, `lines` are shown below
 * the name, and `action` is a button beside them.
 */
export const personCard = ({ href, name, picture, lines = [], action }) =>
  el(
    'li',
    { class: 'person' },
    picture,
    el(
      'div',
      { class: 'person-text' },
      // The link covers the whole card, except the action.
      el('a', { class: 'person-link', href }, name),
      ...lines.filter(Boolean).map((line) => el('div', { class: 'person-line' }, line)),
      ...(action ? [action] : []),
    ),
  );

export const people = (cards, className = '') =>
  el('ul', { class: `people ${className}` }, ...cards);
