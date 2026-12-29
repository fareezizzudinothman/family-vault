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
  const older = area.querySelectorAll('.toast:not(.notice)');
  if (older.length >= MAX) older[0].remove();
  area.append(item);
  bringToFront();
  if (!problem) setTimeout(close, DURATION);
}

/** Shown again each time, to be in front of a drawer that was opened later. */
function bringToFront() {
  if (area.matches(':popover-open')) area.hidePopover();
  area.showPopover();
}

const notices = new Map();

/**
 * Something about the app itself that stays until it is over, such as a lost connection.
 * There is one for each `key`. `actions` are pairs of a label and a function.
 */
export function notice(key, message, actions) {
  notices.get(key)?.remove();
  const item = el(
    'div',
    { class: 'toast notice' },
    el('span', {}, message),
    el(
      'div',
      { class: 'actions' },
      ...actions.map(([label, onclick], index) =>
        el('button', { type: 'button', class: index ? 'plain' : 'secondary', onclick }, label),
      ),
    ),
  );
  notices.set(key, item);
  // Above the short messages, which come and go.
  area.prepend(item);
  bringToFront();
}

export function closeNotice(key) {
  notices.get(key)?.remove();
  notices.delete(key);
  if (!area.hasChildNodes() && area.matches(':popover-open')) area.hidePopover();
}

export const toastProblem = (error) => toast(error.message, { problem: true });
