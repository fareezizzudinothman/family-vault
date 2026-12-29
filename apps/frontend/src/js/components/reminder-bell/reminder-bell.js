import { settings } from '../../core/settings.js';
import { getReminders } from '../../services/reminders.service.js';
import { el } from '../../utils/dom.js';
import { icon } from '../icons.js';

/** While someone goes from page to page, the number is asked for at most this often. */
const FRESH_MS = 60_000;

/** The bell at the top right, with the number of reminders. Call `update` on every page. */
export function reminderBell() {
  const count = el('strong', { class: 'tool-count' });
  const element = el(
    'a',
    { class: 'button-link tool', href: '#/reminders' },
    icon('bell'),
    el('span', {}, 'Reminders'),
    count,
  );
  let asked = 0;

  function show(number) {
    count.hidden = !number;
    count.textContent = number > 99 ? '99+' : String(number);
    element.setAttribute('aria-label', number ? `Reminders: ${number}` : 'Reminders');
  }
  async function load() {
    asked = Date.now();
    try {
      show((await getReminders()).reminders.length);
    } catch {
      // The page itself says when something is wrong.
      show(0);
    }
  }
  function update(user) {
    element.hidden = !user || !settings.modules.reminders;
    if (element.hidden) {
      // The next person must not see the number of this one.
      asked = 0;
      show(0);
    } else if (Date.now() - asked > FRESH_MS) {
      load();
    }
  }
  window.addEventListener('reminders-changed', load);
  update(null);
  return { element, update };
}
