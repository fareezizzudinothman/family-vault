import { barList } from '../js/components/bar-list.js';
import { houseScene, timeOfDay } from '../js/components/house-scene.js';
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
import { countUp } from '../js/utils/motion.js';
import { describeAction } from './activity.page.js';
import { thumbnail } from './gallery.page.js';
import { avatar } from './members.page.js';

const card = (className, title, content, link) =>
  el(
    'section',
    { class: `card ${className}` },
    el('h2', {}, title),
    content,
    ...(link ? [el('p', { class: 'links' }, el('a', { href: link[0] }, link[1]))] : []),
  );
const list = (rows, empty) =>
  rows.length ? el('ul', { class: 'list' }, ...rows) : el('p', { class: 'muted' }, empty);
const tile = (tone, iconName, href, number, label) =>
  el(
    'a',
    { class: `tile tone-${tone}`, href },
    el('span', { class: 'badge' }, icon(iconName)),
    countUp(el('strong', {}), number),
    label,
  );

function hero(user, actions) {
  return el(
    'section',
    { class: `hero sky-${timeOfDay()}` },
    houseScene(),
    el(
      'div',
      { class: 'hero-text' },
      el('p', { class: 'hero-date' }, formatLongDate(today())),
      el('h1', {}, `Hello, ${user.displayName}`),
      el('p', { class: 'hero-family' }, user.familyName),
      ...(actions.length
        ? [
            el(
              'p',
              { class: 'actions' },
              ...actions.map(([, href, label]) => el('a', { class: 'button-link', href }, label)),
            ),
          ]
        : []),
    ),
  );
}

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

  const tiles = [
    ...(members ? [tile('family', 'family', '#/members', members.count, 'Family members')] : []),
    ...(documents
      ? [tile('documents', 'documents', '#/documents', documents.count, 'Documents')]
      : []),
    ...(gallery ? [tile('photos', 'photos', '#/gallery', gallery.photos, 'Photos')] : []),
    ...(gallery?.videos ? [tile('photos', 'photos', '#/gallery', gallery.videos, 'Videos')] : []),
    ...(insurance
      ? [tile('insurance', 'insurance', '#/insurance', insurance.active, 'Active policies')]
      : []),
  ];
  const actions = [
    [can('gallery.manage') && gallery, '#/gallery/new', 'Add photos'],
    [can('documents.manage') && documents, '#/documents/new', 'Add documents'],
    [can('members.manage'), '#/members/new', 'Add a person'],
    [can('users.manage'), '#/people', 'Invite someone'],
  ].filter(([allowed]) => allowed);
  const due = collectDue(data);
  const seesDates = documents || identifications || children || insurance;

  container.replaceChildren(
    el(
      'div',
      { class: 'bento' },
      hero(user, actions),
      ...(tiles.length ? [el('div', { class: 'tiles' }, ...tiles)] : []),
      ...(seesDates
        ? [
            card(
              'wide',
              'Needs attention',
              due.length
                ? el('ul', { class: 'list' }, ...due.map(dueRow))
                : el(
                    'p',
                    { class: 'all-done tone-tree' },
                    el('span', { class: 'badge' }, icon('done')),
                    'Nothing is due in the next 90 days.',
                  ),
            ),
          ]
        : []),
      ...(members
        ? [
            card(
              'narrow',
              'Upcoming birthdays',
              list(
                members.birthdays.map((person) =>
                  el(
                    'li',
                    { class: 'due' },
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
      ...(gallery?.newest.length
        ? [
            card(
              'wide',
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
      ...(insurance?.active
        ? [
            card(
              'narrow',
              'Insurance cover',
              el(
                'div',
                { class: 'tone-insurance' },
                barList(
                  insurance.categories.slice(0, 5).map(({ category, coverage }) => ({
                    label: category.replace('_', ' '),
                    value: coverage,
                    text: coverage ? formatMoney(coverage, 0) : 'No amount',
                  })),
                ),
              ),
              ['#/insurance', 'All insurance'],
            ),
          ]
        : []),
      ...(documents
        ? [
            card(
              'half',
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
      ...(activity
        ? [
            card(
              'half',
              'Recent activity',
              el(
                'ol',
                { class: 'trail' },
                ...activity.map((entry) =>
                  el(
                    'li',
                    {},
                    describeAction(entry),
                    el('div', { class: 'muted' }, formatDateTime(entry.createdAt)),
                  ),
                ),
              ),
              ['#/activity', 'All activity'],
            ),
          ]
        : []),
    ),
  );
}
