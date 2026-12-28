import { el } from '../../utils/dom.js';
import { icon } from '../icons.js';

const DURATION = 5000;
const MAX = 3;

// Always present: screen readers only announce changes to an area they already know.
const area = el('div', { class: 'toasts', popover: 'manual', 'aria-live': 'polite' });
document.body.append(area);

/**
 * A short message that does not interrupt. It disappears by itself; a problem stays until
 * it is closed. Use it for the result of an action, not for errors in a form.
 */
export function toast(message, { problem = false } = {}) {
  const close = () => {
    item.remove();
    if (!area.hasChildNodes()) area.hidePopover();
  };
  const item = el(
    'div',
    { class: problem ? 'toast problem' : 'toast' },
    icon(problem ? 'close' : 'done'),
    el('span', {}, message),
    el(
      'button',
      { type: 'button', class: 'secondary', 'aria-label': 'Close message', onclick: close },
      '×',
    ),
  );
  // Shown again each time, to be in front of a drawer that was opened later.
  if (area.matches(':popover-open')) area.hidePopover();
  area.showPopover();
  while (area.childElementCount >= MAX) area.firstChild.remove();
  area.append(item);
  if (!problem) setTimeout(close, DURATION);
}

export const toastProblem = (error) => toast(error.message, { problem: true });
