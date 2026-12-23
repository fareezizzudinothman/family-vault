import { settings } from '../js/core/settings.js';
import { getDashboard } from '../js/services/settings.service.js';
import { el } from '../js/utils/dom.js';
import { formatDate, formatDateTime, ID_TYPES, today } from '../js/utils/format.js';
import { thumbnail } from './gallery.page.js';
import { describeAction } from './activity.page.js';

const card = (title, rows, empty, link) =>
  el(
    'section',
    { class: 'card' },
    el('h2', {}, title),
    rows.length ? el('ul', { class: 'list' }, ...rows) : el('p', { class: 'muted' }, empty),
    ...(link ? [el('p', { class: 'links' }, el('a', { href: link[0] }, link[1]))] : []),
  );
const row = (href, title, detail, warn = false) =>
  el(
    'li',
    { class: 'row' },
    href ? el('a', { href }, title) : el('span', {}, title),
    el('span', { class: warn ? 'warn' : 'muted' }, detail),
  );
const tile = (href, number, label) =>
  el('a', { class: 'tile', href }, el('strong', {}, String(number)), label);
const expiry = (date) => `${date < today() ? 'Expired' : 'Expires'} ${formatDate(date)}`;

export async function renderDashboardPage(container, { user }) {
  const { members, identifications, documents, gallery, children, activity } = await getDashboard();
  const can = (permission) => user.permissions.includes(permission);

  const tiles = [
    ...(members ? [tile('#/members', members.count, 'Family members')] : []),
    ...(documents ? [tile('#/documents', documents.count, 'Documents')] : []),
    ...(gallery
      ? [tile('#/gallery', gallery.photos, 'Photos'), tile('#/gallery', gallery.videos, 'Videos')]
      : []),
  ];
  const actions = [
    [can('documents.manage') && documents, '#/documents/new', 'Add documents'],
    [can('gallery.manage') && gallery, '#/gallery/new', 'Add photos'],
    [can('members.manage'), '#/members/new', 'Add a person'],
    [can('users.manage'), '#/people', 'Invite someone'],
  ].filter(([allowed]) => allowed);
  const expiring = [
    ...(documents?.expiring ?? []).map(({ id, title, expiresOn }) => ({
      href: `#/documents/${id}`,
      title,
      expiresOn,
    })),
    ...(identifications ?? []).map(({ memberId, fullName, type, expiresOn }) => ({
      href: `#/members/${memberId}`,
      title: `${ID_TYPES.find(([key]) => key === type)?.[1] ?? type}: ${fullName}`,
      expiresOn,
    })),
  ].sort((a, b) => a.expiresOn.localeCompare(b.expiresOn));

  const due = [
    ...(children?.vaccinations ?? []).map((item) => ({ ...item, tab: 'health' })),
    ...(children?.fees ?? []).map((item) => ({ ...item, tab: 'school' })),
  ].sort((a, b) => a.dueOn.localeCompare(b.dueOn));

  container.replaceChildren(
    el('h1', {}, `Hello, ${user.displayName}`),
    el('p', { class: 'lead' }, user.familyName),
    el('div', { class: 'tiles' }, ...tiles),
    ...(actions.length
      ? [
          el(
            'p',
            { class: 'actions quick' },
            ...actions.map(([, href, label]) => el('a', { class: 'button-link', href }, label)),
          ),
        ]
      : []),
    ...(gallery?.newest.length
      ? [
          el(
            'section',
            { class: 'card' },
            el('h2', {}, 'Newest photos and videos'),
            el(
              'div',
              { class: 'photos' },
              ...gallery.newest.map((item) =>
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
    ...(documents || identifications
      ? [
          card(
            'Expired or expiring soon',
            expiring.map((item) => row(item.href, item.title, expiry(item.expiresOn), true)),
            'Nothing expires in the next 90 days.',
          ),
        ]
      : []),
    ...(due.length
      ? [
          card(
            "Children's vaccinations and school fees",
            due.map(({ childId, childName, title, dueOn, tab }) =>
              row(
                `#/children/${childId}/${tab}`,
                `${childName}: ${title}`,
                `${dueOn < today() ? 'Overdue since' : 'Due'} ${formatDate(dueOn)}`,
                dueOn < today(),
              ),
            ),
          ),
        ]
      : []),
    ...(members
      ? [
          card(
            'Upcoming birthdays',
            members.birthdays.map(({ id, fullName, date, turns }) =>
              row(
                `#/members/${id}`,
                fullName,
                `${date === today() ? 'Today' : formatDate(date)} · turns ${turns}`,
              ),
            ),
            'No birthdays in the next 60 days.',
            settings.modules.familyTree ? ['#/tree', 'Family tree'] : null,
          ),
        ]
      : []),
    ...(documents
      ? [
          card(
            'Newest documents',
            documents.recent.map(({ id, title, createdAt }) =>
              row(`#/documents/${id}`, title, formatDateTime(createdAt)),
            ),
            'No documents yet.',
          ),
        ]
      : []),
    ...(activity
      ? [
          card(
            'Recent activity',
            activity.map((entry) =>
              row(null, describeAction(entry), formatDateTime(entry.createdAt)),
            ),
            'Nothing yet.',
            ['#/activity', 'All activity'],
          ),
        ]
      : []),
  );
}
