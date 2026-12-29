import { el } from '../../utils/dom.js';
import { popover } from './popover.js';

/** A button that shows more actions below it. `items`: [{ label, onSelect }]. */
export function dropdown(label, items) {
  const toggle = el('button', { type: 'button', class: 'secondary dropdown-toggle' }, label);
  const choose = (onSelect) => () => {
    open(false);
    toggle.focus();
    onSelect();
  };
  const { element, open } = popover(
    toggle,
    el(
      'div',
      { class: 'dropdown-list' },
      ...items.map(({ label: text, onSelect }) =>
        el('button', { type: 'button', onclick: choose(onSelect) }, text),
      ),
    ),
  );
  return element;
}
