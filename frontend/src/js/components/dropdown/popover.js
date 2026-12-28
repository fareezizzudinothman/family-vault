import { el } from '../../utils/dom.js';

/**
 * Lets the button `toggle` show and hide `panel` below it. It closes with Escape, and when
 * something else is pressed or focused. Returns { element, open(shown) }.
 */
export function popover(toggle, panel) {
  const element = el('div', { class: 'dropdown' }, toggle, panel);
  panel.hidden = true;
  toggle.setAttribute('aria-expanded', 'false');
  toggle.addEventListener('click', () => open(panel.hidden));

  function open(shown) {
    panel.hidden = !shown;
    toggle.setAttribute('aria-expanded', String(shown));
    // Only while it is open, so closed menus leave nothing behind.
    document[shown ? 'addEventListener' : 'removeEventListener']('pointerdown', closeOutside);
  }
  function closeOutside(event) {
    if (!element.contains(event.target)) open(false);
  }
  element.addEventListener('focusout', (event) => {
    if (event.relatedTarget && !element.contains(event.relatedTarget)) open(false);
  });
  element.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || panel.hidden) return;
    open(false);
    toggle.focus();
  });
  return { element, open };
}
