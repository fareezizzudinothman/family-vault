import { el } from '../../utils/dom.js';
import { icon } from '../icons.js';

const IN_BAR = 4;

/**
 * The main menu: a column on wide screens. On phones the first pages are in a bar at the
 * bottom and the Menu button opens the rest. `links`: [{ path, label, icon, tone, current }].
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
    icon('menu'),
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
      icon(link.icon),
      el('span', {}, link.label),
    ),
  );
  close();
  nav.replaceChildren(el('div', { id: 'nav-links', class: 'nav-links' }, ...items), toggle);
  nav.onkeydown = (event) => {
    if (event.key !== 'Escape' || !('open' in nav.dataset)) return;
    close();
    toggle.focus();
  };
  // The area around the opened menu.
  nav.onclick = (event) => {
    if (event.target === nav) close();
  };
}
