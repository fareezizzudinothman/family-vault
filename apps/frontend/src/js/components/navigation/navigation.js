import { el } from '../../utils/dom.js';
import { icon } from '../icons.js';

const IN_BAR = 4;

/**
 * The main menu in groups. On phones the most used pages are in a bar at the bottom, and the
 * Menu button shows all of them. `links`: [{ path, label, icon, group, bar, current }].
 */
export function drawNavigation(nav, links) {
  const close = () => {
    delete nav.dataset.open;
    toggle.setAttribute('aria-expanded', 'false');
  };
  // Pages this person may not see leave room for the next ones.
  const inBar = new Set(
    [...links.filter(({ bar }) => bar), ...links.filter(({ bar }) => !bar)].slice(0, IN_BAR),
  );
  const behindMenu = links.some((link) => link.current && !inBar.has(link));
  const toggle = el(
    'button',
    {
      type: 'button',
      class: behindMenu ? 'nav-more current' : 'nav-more',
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
  const item = (link) =>
    el(
      'a',
      {
        href: `#${link.path}`,
        class: inBar.has(link) ? 'in-bar' : null,
        // Also when the page stays the same.
        onclick: close,
        ...(link.current && { 'aria-current': 'page' }),
      },
      icon(link.icon),
      el('span', {}, link.label),
    );
  close();
  nav.replaceChildren(
    el(
      'div',
      { id: 'nav-links', class: 'nav-links' },
      ...[...Map.groupBy(links, ({ group }) => group)].map(([group, members]) =>
        el(
          'div',
          { class: 'nav-group' },
          ...(group ? [el('h3', {}, group)] : []),
          ...members.map(item),
        ),
      ),
    ),
    toggle,
  );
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
