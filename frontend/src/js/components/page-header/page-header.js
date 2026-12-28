import { el } from '../../utils/dom.js';
import { icon } from '../icons.js';

/**
 * The sign at the top of a page, in the colour of its section. The line behind it leads from
 * the page before (`back`: [address, label]) to the stop where the reader is now.
 * `media` is a picture next to the title, `actions` are links and buttons, `aside` decoration.
 */
export function pageHeader({ back, title, lead, media, chips, actions = [], aside }) {
  // Set together with the colour when the page is opened.
  const section = document.getElementById('main').dataset.icon ?? 'home';
  return el(
    'header',
    { class: 'sign' },
    ...(aside ? [aside] : []),
    el(
      'div',
      { class: 'sign-track' },
      ...(back ? [el('a', { class: 'sign-back', href: back[0] }, back[1])] : []),
      el('span', { class: 'sign-stop', 'aria-hidden': 'true' }, icon(section)),
    ),
    el(
      'div',
      { class: 'sign-body' },
      ...(media ? [media] : []),
      el(
        'div',
        { class: 'sign-text' },
        el('h1', {}, title),
        ...(lead ? [el('p', { class: 'sign-lead' }, lead)] : []),
        ...(chips ? [chips] : []),
      ),
      ...(actions.length ? [el('div', { class: 'sign-actions' }, ...actions)] : []),
    ),
  );
}

/**
 * A page with many cards: a route beside them with one stop per card. Buttons and not links,
 * because the address already says which page this is.
 */
export function withStops(cards) {
  const stops = cards.map((card) =>
    el(
      'button',
      {
        type: 'button',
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
    { class: 'with-stops' },
    el('nav', { class: 'stops', 'aria-label': 'On this page' }, ...stops),
    el('div', {}, ...cards),
  );
}
