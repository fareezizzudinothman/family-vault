import { el } from '../../utils/dom.js';
import {
  addDays,
  addMonths,
  formatHour,
  formatLongDate,
  formatMonth,
  today,
} from '../../utils/format.js';
import { icon } from '../icons.js';

/**
 * The parts of the calendar. An entry is { title, detail, href, tone, icon, startsOn, endsOn,
 * time }, with all dates as `YYYY-MM-DD`. Weeks start on Monday.
 */

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const IN_CELL = 3;
const weekday = (date) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

/** The first and last day that `monthGrid` shows of a month, `YYYY-MM`. */
export function gridRange(month) {
  const first = `${month}-01`;
  const last = addDays(addMonths(first, 1), -1);
  return [addDays(first, -weekday(first)), addDays(last, 6 - weekday(last))];
}

export const takesPlaceOn = (entries, date) =>
  entries.filter(({ startsOn, endsOn }) => startsOn <= date && endsOn >= date);

function weeks(month, cell) {
  const [from, to] = gridRange(month);
  const rows = [];
  for (let start = from; start <= to; start = addDays(start, 7)) {
    rows.push(el('tr', {}, ...WEEKDAYS.map((_, index) => cell(addDays(start, index)))));
  }
  return el('tbody', {}, ...rows);
}

const counted = (number) => (number === 1 ? '1 entry' : `${number} entries`);

/**
 * One month. Pressing a day calls `onSelect(date)`. On phones the entries are only marks,
 * so show an `agenda` beside it.
 */
export function monthGrid({ month, entries, selected, onSelect }) {
  const cell = (date) => {
    const found = takesPlaceOn(entries, date);
    const state = [
      'day',
      date.startsWith(month) ? '' : 'outside',
      date === today() ? 'today' : '',
      date === selected ? 'selected' : '',
    ];
    return el(
      'td',
      { class: state.filter(Boolean).join(' ') },
      el(
        'button',
        {
          type: 'button',
          class: 'plain',
          'aria-pressed': String(date === selected),
          'aria-current': date === today() ? 'date' : null,
          'aria-label': `${formatLongDate(date)}, ${found.length ? counted(found.length) : 'nothing'}`,
          'data-date': date,
          onclick: () => onSelect(date),
        },
        String(Number(date.slice(8))),
      ),
      // The agenda has the same links for people who cannot see the grid.
      el(
        'div',
        { class: 'day-entries', 'aria-hidden': 'true' },
        ...found
          .slice(0, found.length > IN_CELL ? IN_CELL - 1 : IN_CELL)
          .map(({ href, title, tone, time }) =>
            el(
              'a',
              {
                class: `day-entry tone-${tone}`,
                href,
                tabindex: '-1',
                // The cell is too narrow for the time.
                title: time ? `${formatHour(time)} ${title}` : title,
              },
              title,
            ),
          ),
        ...(found.length > IN_CELL
          ? [el('span', { class: 'day-more' }, `${found.length - IN_CELL + 1} more`)]
          : []),
      ),
    );
  };
  return el(
    'table',
    { class: 'month-grid', 'aria-label': formatMonth(month) },
    el(
      'thead',
      {},
      el(
        'tr',
        {},
        ...WEEKDAYS.map((name) => el('th', { scope: 'col', abbr: name }, name.slice(0, 3))),
      ),
    ),
    weeks(month, cell),
  );
}

/** A month in small, as a link to it. Days with entries are marked. */
export function smallMonth({ month, entries, href }) {
  const own = entries.filter(
    ({ startsOn, endsOn }) => startsOn <= `${month}-31` && endsOn >= `${month}-01`,
  );
  const cell = (date) => {
    if (!date.startsWith(month)) return el('td', {});
    const marks = [
      takesPlaceOn(own, date).length ? 'marked' : '',
      date === today() ? 'today' : '',
    ].filter(Boolean);
    return el('td', { class: marks.join(' ') }, el('span', {}, String(Number(date.slice(8)))));
  };
  return el(
    'a',
    { class: 'small-month', href },
    el('strong', {}, formatMonth(month).replace(/\s*\d{4}\s*/, '')),
    el('span', { class: 'muted' }, own.length ? counted(own.length) : 'Nothing'),
    el('table', { 'aria-hidden': 'true' }, weeks(month, cell)),
  );
}

/** Entries as a list by day. `days`: [[date, entries]]. */
export const agenda = (days) =>
  el(
    'div',
    { class: 'agenda' },
    ...days.map(([date, entries]) =>
      el(
        'section',
        {},
        el('h3', { class: date === today() ? 'today' : null }, formatLongDate(date)),
        el(
          'ul',
          { class: 'due-list' },
          ...entries.map(({ title, detail, href, tone, icon: name }) =>
            el(
              'li',
              { class: `due tone-${tone}` },
              el('span', { class: 'badge' }, icon(name)),
              el(
                'div',
                { class: 'due-text' },
                el('a', { href }, title),
                el('div', { class: 'muted' }, detail),
              ),
            ),
          ),
        ),
      ),
    ),
  );
