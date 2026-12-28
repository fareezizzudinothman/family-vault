import { el } from '../../utils/dom.js';
import { icon } from '../icons.js';

const IN_BAR = 4;
/** Where the train stood last, because the menu is drawn again for every page. */
let last = null;
let observer;

/**
 * The main menu, drawn as a route with a stop for each page. A train travels to the page that
 * was opened. On phones the first stops are in a bar at the bottom and the Menu button shows
 * the whole route. `links`: [{ path, label, icon, tone, current }].
 */
export function drawNavigation(nav, links) {
  const close = () => {
    delete nav.dataset.open;
    toggle.setAttribute('aria-expanded', 'false');
  };
  const toggle = el(
    'button',
    {
      type: 'button',
      class: links.slice(IN_BAR).some(({ current }) => current) ? 'nav-more current' : 'nav-more',
      'aria-expanded': 'false',
      'aria-controls': 'nav-links',
      onclick: () => {
        if ('open' in nav.dataset) return close();
        nav.dataset.open = '';
        toggle.setAttribute('aria-expanded', 'true');
      },
    },
    el('span', { class: 'stop' }, icon('menu')),
    'Menu',
  );
  const items = links.map((link, index) =>
    el(
      'a',
      {
        href: `#${link.path}`,
        class: `tone-${link.tone}${index < IN_BAR ? ' in-bar' : ''}`,
        // Also when the page stays the same.
        onclick: close,
        ...(link.current && { 'aria-current': 'page' }),
      },
      el('span', { class: 'stop' }, icon(link.icon)),
      el('span', {}, link.label),
    ),
  );
  close();
  const train = el('span', { class: 'train', 'aria-hidden': 'true' });
  const route = el('div', { id: 'nav-links', class: 'nav-links' }, train, ...items);
  nav.replaceChildren(route, toggle);
  nav.onkeydown = (event) => {
    if (event.key !== 'Escape' || !('open' in nav.dataset)) return;
    close();
    toggle.focus();
  };
  // The area around the opened menu.
  nav.onclick = (event) => {
    if (event.target === nav) close();
  };

  const current = links.find((link) => link.current);
  train.classList.add(`tone-${current?.tone ?? 'home'}`);
  const place = () => {
    const stop = route.querySelector('[aria-current] .stop');
    const to = stop?.getBoundingClientRect();
    // On phones the current page may be behind the Menu button.
    train.hidden = !to?.width;
    if (train.hidden) return;
    const from = route.getBoundingClientRect();
    moveTo({ x: to.left - from.left, y: to.top - from.top + route.scrollTop });
  };
  const moveTo = (position) => {
    last = position;
    train.style.translate = `${position.x}px ${position.y}px`;
  };
  if (last) moveTo(last);
  // Reading the size makes the browser accept the old place first, so the train then travels.
  train.getBoundingClientRect();
  train.classList.add('moving');
  place();
  // A new size or an opened menu moves the stops, and then the train just stands there.
  let first = true;
  observer?.disconnect();
  observer = new ResizeObserver(() => {
    if (first) return (first = false);
    train.classList.remove('moving');
    place();
  });
  observer.observe(route);
}
