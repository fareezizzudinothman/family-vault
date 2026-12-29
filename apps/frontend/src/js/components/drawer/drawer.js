import { el } from '../../utils/dom.js';
import { icon } from '../icons.js';

let nextId = 0;

/**
 * A panel for a short form or a preview (`wide`): at the side on wide screens, at the bottom on phones. The page
 * stays visible behind it. Pressing outside does nothing, so typed text is not lost.
 * @returns {() => void} closes the drawer
 */
export function openDrawer({ title, content, wide = false }) {
  const id = `drawer-${++nextId}`;
  const close = () => drawer.close();
  const drawer = el(
    'dialog',
    { class: wide ? 'drawer wide' : 'drawer', 'aria-labelledby': id },
    el(
      'div',
      { class: 'drawer-head' },
      el('h2', { id }, title),
      el(
        'button',
        { type: 'button', class: 'plain', 'aria-label': 'Close', onclick: close },
        icon('close'),
      ),
    ),
    content,
  );
  drawer.addEventListener('close', () => drawer.remove());
  // Inside the page content, so opening another page also removes it.
  document.getElementById('main').append(drawer);
  drawer.showModal();
  content.querySelector('input, select, textarea')?.focus();
  return close;
}
