import { timeline } from '../js/components/timeline/timeline.js';
import { barList } from '../js/components/charts/bar-list.js';
import { routeMap } from '../js/components/route-map/route-map.js';
import { icon } from '../js/components/icons.js';
import { settings } from '../js/core/settings.js';
import { getDashboard } from '../js/services/settings.service.js';
import { el } from '../js/utils/dom.js';
import {
  formatDate,
  formatDateTime,
  formatLongDate,
  formatMoney,
  ID_TYPES,
  inDays,
  today,
} from '../js/utils/format.js';
import { describeAction } from './activity.page.js';
import { thumbnail } from './gallery.page.js';
import { avatar } from './members.page.js';

const area = (className, title, content, link) =>
  el(
    'section',
    { class: `card ${className}` },
    el('h2', {}, title),
    content,
    ...(link ? [el('p', { class: 'links' }, el('a', { href: link[0] }, link[1]))] : []),
  );
const list = (rows, empty) =>
  rows.length ? el('ul', { class: 'list' }, ...rows) : el('p', { class: 'muted' }, empty);

const plain = (rows, empty) =>
  rows.length ? el('ul', { class: 'birthdays' }, ...rows) : el('p', { class: 'muted' }, empty);

function concourse(user, actions, stops) {
  return el(
    'section',
    { class: 'concourse' },
    el(
      'div',
      { class: 'concourse-top' },
      el(
        'div',
        {},
        el('p', {}, `${user.familyName} · ${formatLongDate(today())}`),
        el('h1', {}, `Hello, ${user.displayName}`),
      ),
      ...(actions.length
        ? [
            el(
              'div',
              { class: 'actions' },
              ...actions.map(([, href, label]) => el('a', { class: 'button-link', href }, label)),
            ),
          ]
        : []),
    ),
    ...(stops.length ? [routeMap(stops)] : []),
  );
}

const count = (number, one, many) => `${number} ${number === 1 ? one : many}`;

/** Everything with a date to act on, from all sections, soonest first. */
function collectDue({ documents, identifications, children, insurance }) {
  const idName = (type) => ID_TYPES.find(([key]) => key === type)?.[1] ?? type;
  return [
    ...(documents?.expiring ?? []).map(({ id, title, expiresOn }) => ({
      tone: 'documents',
      icon: 'documents',
      href: `#/documents/${id}`,
      title,
      what: ['Expires', 'Expired'],
      date: expiresOn,
    })),
    ...(identifications ?? []).map(({ memberId, fullName, type, expiresOn }) => ({
      tone: 'family',
      icon: 'identity',
      href: `#/members/${memberId}`,
      title: `${idName(type)}: ${fullName}`,
      what: ['Expires', 'Expired'],
      date: expiresOn,
    })),
    ...(children?.vaccinations ?? []).map(({ childId, childName, title, dueOn }) => ({
      tone: 'children',
      icon: 'vaccination',
      href: `#/children/${childId}/health`,
      title: `${childName}: ${title}`,
      what: ['Vaccination due', 'Vaccination overdue'],
      date: dueOn,
    })),
    ...(children?.fees ?? []).map(({ childId, childName, title, dueOn }) => ({
      tone: 'children',
      icon: 'money',
      href: `#/children/${childId}/school`,
      title: `${childName}: ${title}`,
      what: ['Fee due', 'Fee overdue'],
      date: dueOn,
    })),
    ...(insurance?.due ?? []).map(({ id, title, dueOn }) => ({
      tone: 'insurance',
      icon: 'insurance',
      href: `#/insurance/${id}`,
      title,
      what: ['Renew or check', 'Renewal date passed'],
      date: dueOn,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

function dueRow({ tone, icon: iconName, href, title, what, date }) {
  const late = date < today();
  return el(
    'li',
    { class: `due tone-${tone}` },
    el('span', { class: 'badge' }, icon(iconName)),
    el(
      'div',
      { class: 'due-text' },
      el('a', { href }, title),
      el('div', { class: 'muted' }, `${what[late ? 1 : 0]} · ${formatDate(date)}`),
    ),
    el('span', { class: late ? 'chip urgent' : 'chip' }, inDays(date)),
  );
}

export async function renderDashboardPage(container, { user }) {
  const data = await getDashboard();
  const { members, identifications, documents, gallery, children, insurance, activity } = data;
  const can = (permission) => user.permissions.includes(permission);

  const photos =
    gallery &&
    [
      count(gallery.photos, 'photo', 'photos'),
      gallery.videos && count(gallery.videos, 'video', 'videos'),
    ]
      .filter(Boolean)
      .join(', ');
  const stops = [
    members && ['family', '#/members', 'Family', count(members.count, 'person', 'people')],
    gallery && ['photos', '#/gallery', 'Photos', photos],
    documents && [
      'documents',
      '#/documents',
      'Documents',
      count(documents.count, 'document', 'documents'),
    ],
    members && settings.modules.familyTree && ['tree', '#/tree', 'Family tree', 'Who is who'],
    children && ['children', '#/children', 'Children', 'Growing up'],
    insurance && [
      'insurance',
      '#/insurance',
      'Insurance',
      count(insurance.active, 'policy', 'policies'),
    ],
  ]
    .filter(Boolean)
    .map(([tone, href, label, detail]) => ({ tone, icon: tone, href, label, detail }));
  const actions = [
    [can('gallery.manage') && gallery, '#/gallery/new', 'Add photos'],
    [can('documents.manage') && documents, '#/documents/new', 'Add documents'],
    [can('members.manage'), '#/members/new', 'Add a person'],
    [can('users.manage'), '#/people', 'Invite someone'],
  ].filter(([allowed]) => allowed);
  const due = collectDue(data);
  const seesDates = documents || identifications || children || insurance;

  container.replaceChildren(
    concourse(user, actions, stops),
    el(
      'div',
      { class: 'split' },
      el(
        'div',
        {},
        ...(seesDates
          ? [
              area(
                'board-area',
                'Needs attention',
                due.length
                  ? el('ul', { class: 'board' }, ...due.map(dueRow))
                  : el(
                      'p',
                      { class: 'all-done tone-tree' },
                      el('span', { class: 'badge' }, icon('done')),
                      'Nothing is due in the next 90 days.',
                    ),
              ),
            ]
          : []),
        ...(gallery?.newest.length
          ? [
              area(
                'tone-photos',
                'Newest photos and videos',
                el(
                  'div',
                  { class: 'photos mosaic' },
                  ...gallery.newest.slice(0, 5).map((item) =>
                    el(
                      'a',
                      {
                        class: 'photo',
                        href: `#/gallery/${item.id}`,
                        'aria-label': item.caption ?? 'Without a caption',
                      },
                      thumbnail(item),
                    ),
                  ),
                ),
              ),
            ]
          : []),
        ...(documents
          ? [
              area(
                'tone-documents',
                'Newest documents',
                list(
                  documents.recent.map(({ id, title, createdAt }) =>
                    el(
                      'li',
                      { class: 'row' },
                      el('a', { href: `#/documents/${id}` }, title),
                      el('span', { class: 'muted' }, formatDateTime(createdAt)),
                    ),
                  ),
                  'No documents yet.',
                ),
              ),
            ]
          : []),
      ),
      el(
        'div',
        {},
        ...(members
          ? [
              area(
                'tone-family',
                'Upcoming birthdays',
                plain(
                  members.birthdays.map((person) =>
                    el(
                      'li',
                      { class: 'due birthday' },
                      avatar(person),
                      el(
                        'div',
                        { class: 'due-text' },
                        el('a', { href: `#/members/${person.id}` }, person.fullName),
                        el(
                          'div',
                          { class: 'muted' },
                          `Turns ${person.turns} · ${formatDate(person.date)}`,
                        ),
                      ),
                      el(
                        'span',
                        { class: person.date === today() ? 'chip festive' : 'chip' },
                        inDays(person.date),
                      ),
                    ),
                  ),
                  'No birthdays in the next 60 days.',
                ),
                settings.modules.familyTree ? ['#/tree', 'Family tree'] : null,
              ),
            ]
          : []),
        ...(insurance?.active
          ? [
              area(
                'tone-insurance',
                'Insurance cover',
                barList(
                  insurance.categories.slice(0, 5).map(({ category, coverage }) => ({
                    label: category.replace('_', ' '),
                    value: coverage,
                    text: coverage ? formatMoney(coverage, 0) : 'No amount',
                  })),
                ),
                ['#/insurance', 'All insurance'],
              ),
            ]
          : []),
        ...(activity
          ? [
              area(
                'tone-home',
                'Recent activity',
                timeline(
                  activity.map((entry) => ({
                    title: describeAction(entry),
                    when: formatDateTime(entry.createdAt),
                  })),
                ),
                ['#/activity', 'All activity'],
              ),
            ]
          : []),
      ),
    ),
  );
}
