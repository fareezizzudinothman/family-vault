import { el } from '../../utils/dom.js';
import { icon } from '../icons.js';

/**
 * The top of a page. `back` is the page before: [address, label]. `media` is a picture next to
 * the title. `actions` are links and buttons; the first one is the main one if it is a
 * link, unless `primary` is false.
 */
export function pageHeader({ back, title, lead, media, chips, actions = [], primary = true }) {
  if (primary && actions[0]?.matches('.button-link')) actions[0].classList.add('primary');
  return el(
    'header',
    { class: 'page-head' },
    ...(back ? [el('a', { class: 'page-back', href: back[0] }, icon('back'), back[1])] : []),
    el(
      'div',
      { class: 'page-head-body' },
      ...(media ? [media] : []),
      el(
        'div',
        { class: 'page-title' },
        el('h1', {}, title),
        ...(lead ? [el('p', {}, lead)] : []),
        ...(chips ? [chips] : []),
      ),
      ...(actions.length ? [el('div', { class: 'actions' }, ...actions)] : []),
    ),
  );
}

/**
 * A page with many cards, and beside them a list that leads to each. Buttons and not links,
 * because the address already says which page this is.
 */
export function withSections(cards, className = '') {
  const sections = cards.map((card) =>
    el(
      'button',
      {
        type: 'button',
        class: 'plain',
        onclick: () => {
          card.scrollIntoView({ block: 'start' });
          card.querySelector('input, select, textarea')?.focus({ preventScroll: true });
        },
      },
      card.querySelector('h2').textContent,
    ),
  );
  return el(
    'div',
    { class: `with-sections ${className}` },
    el('nav', { class: 'sections', 'aria-label': 'On this page' }, ...sections),
    el('div', {}, ...cards),
  );
}
