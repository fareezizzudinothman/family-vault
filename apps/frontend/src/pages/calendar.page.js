import {
  agenda,
  gridRange,
  monthGrid,
  smallMonth,
  takesPlaceOn,
} from '../js/components/calendar/calendar.js';
import { card } from '../js/components/cards/cards.js';
import { dueItem, EVENT_KINDS, eventIcon, eventKind } from '../js/components/due-list/due-items.js';
import { emptyState } from '../js/components/empty-state/empty-state.js';
import { icon } from '../js/components/icons.js';
import { factList } from '../js/components/loan-card/loan-card.js';
import {
  addDocumentChoice,
  buttonLink,
  day,
  editPage,
  itemParts,
  link,
  optionalField,
  seesDocuments,
} from '../js/components/owned-item/owned-item.js';
import { pageHeader } from '../js/components/page-header/page-header.js';
import { addPeopleChoice } from '../js/components/people-choice.js';
import { tabs } from '../js/components/tabs/tabs.js';
import { events, getCalendar } from '../js/services/calendar.service.js';
import { listDocuments } from '../js/services/documents.service.js';
import { listMembers } from '../js/services/members.service.js';
import { el } from '../js/utils/dom.js';
import {
  addMonths,
  formatDate,
  formatHour,
  formatLongDate,
  formatMonth,
  today,
} from '../js/utils/format.js';

const REPEATS = [
  ['none', 'Does not repeat'],
  ['daily', 'Every day'],
  ['weekly', 'Every week'],
  ['fortnightly', 'Every two weeks'],
  ['monthly', 'Every month'],
  ['yearly', 'Every year'],
];
const REMINDERS = [
  ['', 'No reminder'],
  ['0', 'On the day'],
  ['1', '1 day before'],
  ['2', '2 days before'],
  ['3', '3 days before'],
  ['7', '1 week before'],
  ['14', '2 weeks before'],
  ['30', '30 days before'],
  ['60', '60 days before'],
];
const FILTERS = [
  ['all', 'Everything'],
  ['event', 'Events'],
  ['birthday', 'Birthdays'],
  ['due', 'Renewals and payments'],
];
const nameOf = (list, key) => list.find(([value]) => value === key)?.[1];
const join = (...parts) => parts.filter(Boolean).join(' · ');
const can = (user, permission) => user.permissions.includes(permission);

/** "8:30 AM to 12:00 PM" on one day, or both days with their times. */
function whenText({ startsOn, endsOn, startTime, endTime }) {
  const at = (date, time) => join(formatDate(date), time && formatHour(time));
  if (endsOn && endsOn !== startsOn) {
    return `${at(startsOn, startTime)} to ${at(endsOn, endTime)}`;
  }
  const time = [startTime, endTime].filter(Boolean).map(formatHour).join(' to ');
  return join(formatDate(startsOn), time);
}

/** Everything in one shape, for the grid and the list. */
function readEntries({ events: found, dates }) {
  return [
    ...found.map((event) => {
      const { id, name, kind, startsOn, endsOn, startTime, endTime, place, years } = event;
      return {
        type: 'event',
        title: name,
        detail: join(
          endsOn === startsOn
            ? [startTime, endTime].filter(Boolean).map(formatHour).join(' to ')
            : whenText(event),
          years > 0 ? `${years} ${years === 1 ? 'year' : 'years'}` : eventKind(kind),
          place,
          event.private && 'Only you see this',
        ),
        href: `#/calendar/events/${id}`,
        tone: 'calendar',
        icon: eventIcon(kind),
        startsOn,
        endsOn,
        time: startTime,
      };
    }),
    ...dates.map((date) => {
      const { what, date: startsOn, ...rest } = dueItem(date);
      return {
        ...rest,
        type: date.source === 'birthday' ? 'birthday' : 'due',
        detail: what[startsOn < today() ? 1 : 0],
        startsOn,
        endsOn: startsOn,
      };
    }),
  ];
}

const head = (user, actions = []) =>
  pageHeader({
    title: 'Calendar',
    lead: 'Events, birthdays, and what has to be renewed or paid.',
    actions: can(user, 'calendar.manage')
      ? [buttonLink('#/calendar/events/new', 'Add event'), ...actions]
      : actions,
  });
const views = (month, year) =>
  tabs('View', [
    { href: `#/calendar/${month}`, label: 'Month', current: !year },
    { href: `#/calendar/year/${month.slice(0, 4)}`, label: 'Year', current: year },
  ]);
const turn = (href, label, next) =>
  el(
    'a',
    { class: next ? 'button-link turn next' : 'button-link turn', href, 'aria-label': label },
    icon('back'),
  );
const cancelledLink = () =>
  el('p', { class: 'links' }, link('#/calendar/cancelled', 'Cancelled events'));

export async function renderCalendarPage(container, { user, month = today().slice(0, 7) }) {
  const [from, to] = gridRange(month);
  const all = readEntries(await getCalendar(from, to));
  const [first, last] = [`${month}-01`, `${month}-31`];
  let selected = null;

  const filter = el(
    'select',
    { 'aria-label': 'Show', onchange: () => draw() },
    ...FILTERS.map(([value, label]) => el('option', { value }, label)),
  );
  const grid = el('section', { class: 'card' });
  const list = el('div');

  function draw() {
    const entries = all.filter(({ type }) => filter.value === 'all' || type === filter.value);
    grid.replaceChildren(monthGrid({ month, entries, selected, onSelect: select }));
    list.replaceChildren(selected ? dayCard(entries) : monthCard(entries));
  }
  function select(date) {
    selected = selected === date ? null : date;
    draw();
    grid.querySelector(`[data-date="${date}"]`).focus();
  }
  const dayCard = (entries) => {
    const found = takesPlaceOn(entries, selected);
    return card(
      null,
      found.length
        ? agenda([[selected, found]])
        : el(
            'div',
            {},
            el('h3', {}, formatLongDate(selected)),
            el('p', { class: 'muted' }, 'Nothing on this day.'),
          ),
      el(
        'div',
        { class: 'actions agenda-actions' },
        ...(can(user, 'calendar.manage')
          ? [buttonLink(`#/calendar/events/new/${selected}`, 'Add event on this day')]
          : []),
        el(
          'button',
          { type: 'button', class: 'secondary', onclick: () => select(selected) },
          'Whole month',
        ),
      ),
    );
  };
  const monthCard = (entries) => {
    // Something that began in the month before is listed on the first day.
    const days = Map.groupBy(
      entries.filter(({ startsOn, endsOn }) => startsOn <= last && endsOn >= first),
      ({ startsOn }) => (startsOn < first ? first : startsOn),
    );
    return card(
      'This month',
      days.size
        ? agenda([...days].sort(([a], [b]) => a.localeCompare(b)))
        : el('p', { class: 'muted' }, 'Nothing in this month.'),
    );
  };
  draw();

  const step = (months) => `#/calendar/${addMonths(first, months).slice(0, 7)}`;
  container.replaceChildren(
    head(user),
    views(month, false),
    el(
      'div',
      { class: 'calendar-bar' },
      el('h2', {}, formatMonth(month)),
      turn(step(-1), 'Previous month'),
      buttonLink(`#/calendar/${today().slice(0, 7)}`, 'Today'),
      turn(step(1), 'Next month', true),
      el('div', { class: 'field' }, filter),
    ),
    el('div', { class: 'split' }, grid, list),
    cancelledLink(),
  );
}

export async function renderYearPage(container, { user, year }) {
  const entries = readEntries(await getCalendar(`${year}-01-01`, `${year}-12-31`));
  const months = Array.from(
    { length: 12 },
    (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`,
  );
  // Back in the month view this is the month someone is in now, if it is in this year.
  const now = today().slice(0, 7);
  const step = (years) => `#/calendar/year/${String(Number(year) + years)}`;
  container.replaceChildren(
    head(user),
    views(now.startsWith(year) ? now : months[0], true),
    el(
      'div',
      { class: 'calendar-bar' },
      el('h2', {}, year),
      turn(step(-1), 'Previous year'),
      buttonLink(`#/calendar/year/${now.slice(0, 4)}`, 'This year'),
      turn(step(1), 'Next year', true),
    ),
    el(
      'div',
      { class: 'year' },
      ...months.map((month) => smallMonth({ month, entries, href: `#/calendar/${month}` })),
    ),
    cancelledLink(),
  );
}

export async function renderCancelledPage(container) {
  const cancelled = (await events.list()).filter(({ archived }) => archived);
  container.replaceChildren(
    pageHeader({ back: ['#/calendar', 'Calendar'], title: 'Cancelled events' }),
    cancelled.length
      ? card(
          null,
          el(
            'ul',
            { class: 'list' },
            ...cancelled.map((event) =>
              el(
                'li',
                { class: 'row' },
                link(`#/calendar/events/${event.id}`, event.name),
                el('span', { class: 'muted' }, formatDate(event.startsOn)),
              ),
            ),
          ),
        )
      : emptyState({ icon: 'calendar', title: 'Nothing was cancelled' }),
  );
}

export async function renderEventPage(container, { user, id }) {
  const event = await events.get(id);
  const { name, kind, startsOn, repeat, repeatUntil, remindDays, visibility, people } = event;
  const repeats = repeat !== 'none';
  const part = itemParts(events, event, {
    user,
    permission: 'calendar.manage',
    address: '#/calendar/events',
    reload: () => renderEventPage(container, { user, id }),
    labels: ['Cancel event', 'Takes place after all'],
    confirm: [
      `Cancel "${name}"${repeats ? ' on all days' : ''}? It leaves the calendar, but you can take this back.`,
      'Cancel event',
    ],
  });
  const chip = (text) => el('span', { class: 'chip' }, text);
  container.replaceChildren(
    pageHeader({
      back: [`#/calendar/${startsOn.slice(0, 7)}`, 'Calendar'],
      title: name,
      lead: repeats
        ? join(nameOf(REPEATS, repeat), event.startTime && formatHour(event.startTime))
        : whenText(event),
      chips: el(
        'p',
        { class: 'chips' },
        chip(eventKind(kind)),
        ...(visibility === 'private' ? [chip('Only you see this')] : []),
        ...(event.archived ? [chip('Cancelled')] : []),
      ),
      actions: part.actions,
      primary: false,
    }),
    card(
      'Details',
      factList([
        [repeats ? 'First time' : 'When', whenText(event)],
        [
          'Repeats',
          repeats &&
            join(nameOf(REPEATS, repeat), repeatUntil && `until ${formatDate(repeatUntil)}`),
        ],
        [
          'Reminder',
          remindDays === null
            ? 'No reminder'
            : (nameOf(REMINDERS, String(remindDays)) ?? `${remindDays} days before`),
        ],
        ['Where', event.place],
        [
          'Who',
          people.length > 0 &&
            el(
              'span',
              {},
              ...people.flatMap((person, index) => [
                ...(index ? [', '] : []),
                link(`#/members/${person.id}`, person.name),
              ]),
            ),
        ],
        ['Notes', event.notes && el('span', { class: 'instructions' }, event.notes)],
      ]),
    ),
    ...part.documents,
  );
}

const PEOPLE = 'Who it is about';
const time = (name, label) => optionalField(name, label, { type: 'time' });
/** Only whoever added an event can make it private. */
const stepsFor = (mine) => [
  {
    title: 'What and when',
    fields: [
      { name: 'name', label: 'What', maxlength: '150', autocomplete: 'off' },
      {
        name: 'kind',
        label: 'Kind',
        options: EVENT_KINDS,
        hint: 'Medical appointments are hidden from viewers and children.',
      },
      { name: 'startsOn', label: 'Date', type: 'date' },
      time('startTime', 'Time'),
      day('endsOn', 'Last day', { hint: 'Only if it takes more than one day.' }),
      time('endTime', 'Until'),
    ],
  },
  {
    title: 'More',
    fields: [
      { name: 'repeat', label: 'Repeats', options: REPEATS },
      day('repeatUntil', 'Repeats until', { hint: 'Empty: without an end.' }),
      optionalField('remindDays', 'Reminder', { options: REMINDERS }),
      {
        name: 'visibility',
        label: 'Who sees it',
        options: [['family', 'The family'], ...(mine ? [['private', 'Only me']] : [])],
      },
      optionalField('place', 'Where', { maxlength: '300' }),
      optionalField('notes', 'Notes', { rows: '3', maxlength: '2000' }),
    ],
    choices: [PEOPLE, 'Documents'],
  },
];

export async function renderEventEditPage(container, { user, id, date }) {
  const [item, members, documents] = await Promise.all([
    id
      ? events.get(id)
      : {
          kind: 'family',
          visibility: 'family',
          repeat: 'none',
          remindDays: '1',
          startsOn: date ?? today(),
          people: [],
          documents: [],
        },
    can(user, 'members.view') ? listMembers() : [],
    seesDocuments(user) ? listDocuments({}).then((found) => found.documents) : [],
  ]);
  editPage(container, {
    item,
    steps: stepsFor(!id || item.createdBy === user.id),
    title: id ? 'Edit event' : 'Add event',
    lead: id && item.repeat !== 'none' ? 'Changes apply to all days, also past ones.' : undefined,
    back: id ? `#/calendar/events/${id}` : '#/calendar',
    addTo: (editor) => {
      const about = addPeopleChoice(editor, members, item.people, PEOPLE);
      const papers = addDocumentChoice(editor, documents, item.documents);
      return () => ({ memberIds: about(), documentIds: papers() });
    },
    onSubmit: async (input) => {
      if (id) await events.update(id, { ...input, version: item.version });
      location.hash = `#/calendar/events/${id ?? (await events.create(input))}`;
    },
  });
}
