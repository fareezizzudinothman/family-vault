import { el } from '../../utils/dom.js';
import { formatDate, inDays, today } from '../../utils/format.js';
import { icon } from '../icons.js';

const SOON_DAYS = 30;

/** Green is in order, amber within 30 days, red late. Grey means that no date is known. */
export function dateChip(date) {
  if (!date) return el('span', { class: 'chip' }, 'Not recorded');
  const state = date < today() ? 'urgent' : date <= today(SOON_DAYS) ? 'soon' : 'ok';
  return el('span', { class: `chip ${state}` }, inDays(date));
}

/**
 * Something with a date. `what` says what happens then and, once the date has passed, what
 * was missed: ['Expires', 'Expired']. `tone` is the section it belongs to, `happy` is for
 * birthdays and events, which are never late, and `action` is a button at the end.
 */
export function dueRow({ tone, icon: iconName, href, title, what, date, happy, action }) {
  const late = date < today();
  const state = happy ? 'ok' : late ? 'urgent' : date <= today(SOON_DAYS) ? 'soon' : '';
  return el(
    'li',
    { class: `due tone-${tone}` },
    el('span', { class: 'badge' }, icon(iconName)),
    el(
      'div',
      { class: 'due-text' },
      href ? el('a', { href }, title) : el('strong', {}, title),
      el('div', { class: 'muted' }, `${what[late ? 1 : 0]} · ${formatDate(date)}`),
    ),
    el('span', { class: `chip ${state}` }, inDays(date)),
    ...(action ? [action] : []),
  );
}

export const dueList = (items) => el('ul', { class: 'due-list' }, ...items.map(dueRow));

/** The same, divided into what is late, what is soon and the rest. */
export const dueGroups = (items) =>
  [
    ['Overdue', items.filter(({ date, happy }) => date < today() && !happy)],
    ['Now', items.filter(({ date, happy }) => date < today() && happy)],
    ['Next 30 days', items.filter(({ date }) => date >= today() && date <= today(SOON_DAYS))],
    ['Later', items.filter(({ date }) => date > today(SOON_DAYS))],
  ]
    .filter(([, found]) => found.length)
    .map(([name, found]) => el('div', { class: 'due-group' }, el('h3', {}, name), dueList(found)));
