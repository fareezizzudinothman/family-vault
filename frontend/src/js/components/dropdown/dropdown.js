import { el } from '../../utils/dom.js';

/**
 * A button that shows more actions below it. `items`: [{ label, onSelect }].
 * It closes after a choice, with Escape, and when something else is pressed or focused.
 */
export function dropdown(label, items) {
  const toggle = el(
    'button',
    {
      type: 'button',
      class: 'secondary dropdown-toggle',
      'aria-expanded': 'false',
      onclick: () => open(list.hidden),
    },
    label,
  );
  const list = el(
    'div',
    { class: 'dropdown-list' },
    ...items.map(({ label: text, onSelect }) =>
      el(
        'button',
        {
          type: 'button',
          onclick: () => {
            open(false);
            toggle.focus();
            onSelect();
          },
        },
        text,
      ),
    ),
  );
  const element = el('div', { class: 'dropdown' }, toggle, list);
  list.hidden = true;

  function open(shown) {
    list.hidden = !shown;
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
    if (event.key !== 'Escape' || list.hidden) return;
    open(false);
    toggle.focus();
  });
  return element;
}
