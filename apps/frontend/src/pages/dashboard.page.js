import { linkedCard, stats } from '../js/components/cards/cards.js';
import { barList } from '../js/components/charts/bar-list.js';
import { dueGroups } from '../js/components/due-list/due-list.js';
import { icon } from '../js/components/icons.js';
import { pageHeader } from '../js/components/page-header/page-header.js';
import { timeline } from '../js/components/timeline/timeline.js';
import { settings } from '../js/core/settings.js';
import { listMembers } from '../js/services/members.service.js';
import { getDashboard } from '../js/services/settings.service.js';
import { el } from '../js/utils/dom.js';
import {
  ageAt,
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
import { BILLS } from './property.page.js';

const FACES = 12;
const PROPERTY_DATES = {
  bill: ['Payment due', 'Payment overdue'],
  rent: ['Rental contract ends', 'Rental contract ended'],
  lease: ['Lease ends', 'Lease ended'],
  warranty: ['Warranty ends', 'Warranty ended'],
};
const billName = (kind) => BILLS.find(([key]) => key === kind)?.[1] ?? kind;
const muted = (text) => el('p', { class: 'muted' }, text);
const shortName = ({ nickname, fullName }) => nickname ?? fullName;

/** Everything with a date to act on, from all sections, soonest first. */
function collectDue({
  documents,
  identifications,
  children,
  insurance,
  vehicles,
  property,
  finances,
  emergency,
}) {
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
    ...(vehicles?.due ?? []).map(({ id, title, kind, dueOn }) => ({
      tone: 'vehicles',
      icon: 'vehicle',
      href: `#/vehicles/${id}`,
      title: `${title}: ${kind === 'service' ? 'service' : 'road tax'}`,
      what: kind === 'service' ? ['Service due', 'Service overdue'] : ['Expires', 'Expired'],
      date: dueOn,
    })),
    ...(property?.due ?? []).map(({ kind, id, title, detail, dueOn }) => ({
      tone: 'property',
      icon: kind === 'bill' ? 'money' : kind === 'warranty' ? 'asset' : 'property',
      href: kind === 'warranty' ? `#/property/assets/${id}` : `#/property/${id}`,
      title: detail ? `${title}: ${billName(detail).toLowerCase()}` : title,
      what: PROPERTY_DATES[kind],
      date: dueOn,
    })),
    ...(emergency?.due ?? []).map(({ id, title, dueOn }) => ({
      tone: 'emergency',
      icon: 'emergency',
      href: `#/emergency/${id}`,
      title: `Emergency information: ${title}`,
      what: ['Check it again', 'Not checked for a year'],
      date: dueOn,
    })),
    ...(finances?.due ?? []).map(({ kind, id, title, dueOn }) => ({
      tone: 'finances',
      icon: kind === 'maturity' ? 'wallet' : 'money',
      href: `#/finances/${kind === 'maturity' ? 'savings' : 'commitments'}/${id}`,
      title,
      what: kind === 'maturity' ? ['Matures', 'Matured'] : ['Payment due', 'Payment overdue'],
      date: dueOn,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

/** The figures at the top. Each one leads to its section. */
function keyFigures({ members, documents, gallery, insurance, vehicles, property, finances }, due) {
  const late = due.filter(({ date }) => date < today()).length;
  const videos = gallery?.videos;
  return [
    (documents || insurance || vehicles || property || finances) && {
      label: 'Needs attention',
      value: due.length,
      detail: late ? `${late} overdue` : 'Nothing overdue',
      urgent: late > 0,
    },
    members && {
      label: 'Family members',
      value: members.count,
      detail: members.birthdays.length
        ? `Next birthday ${inDays(members.birthdays[0].date)}`
        : 'No birthday soon',
      href: '#/members',
    },
    documents && {
      label: 'Documents',
      value: documents.count,
      detail: documents.expiring.length
        ? `${documents.expiring.length} with a date coming up`
        : 'None expiring',
      href: '#/documents',
    },
    gallery && {
      label: 'Photos',
      value: gallery.photos,
      detail: videos ? `and ${videos} ${videos === 1 ? 'video' : 'videos'}` : 'No videos yet',
      href: '#/gallery',
    },
    insurance && {
      label: 'Insurance cover',
      value: insurance.coverage,
      show: (value) => formatMoney(value, 0),
      detail: `${insurance.active} active ${insurance.active === 1 ? 'policy' : 'policies'}`,
      href: '#/insurance',
    },
    vehicles?.active && {
      label: 'Vehicles',
      value: vehicles.active,
      detail: vehicles.due.length
        ? `${vehicles.due.length} to renew or service`
        : 'Nothing to renew',
      href: '#/vehicles',
    },
  ].filter(Boolean);
}

/** Everyone's face, and the youngest and eldest. */
function familyCard(people) {
  const living = people
    .filter(({ dateOfBirth, dateOfDeath }) => dateOfBirth && !dateOfDeath)
    .sort((a, b) => b.dateOfBirth.localeCompare(a.dateOfBirth));
  const [youngest, eldest] = [living[0], living.at(-1)];
  const withAge = (person) => `${shortName(person)}, ${ageAt(person.dateOfBirth)}`;
  return linkedCard(
    'Your family',
    settings.modules.familyTree ? ['#/tree', 'Family tree'] : ['#/members', 'Everyone'],
    el(
      'ul',
      { class: 'faces' },
      ...people
        .slice(0, FACES)
        .map((person) =>
          el(
            'li',
            {},
            el('a', { href: `#/members/${person.id}` }, avatar(person), shortName(person)),
          ),
        ),
    ),
    ...(living.length > 1
      ? [
          el(
            'p',
            { class: 'muted highlights' },
            `Youngest: ${withAge(youngest)} · Eldest: ${withAge(eldest)}`,
          ),
        ]
      : []),
  );
}

const photosCard = (newest) =>
  linkedCard(
    'Recent photos',
    ['#/gallery', 'All photos'],
    el(
      'div',
      { class: 'photos newest' },
      ...newest.slice(0, 5).map((item) =>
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
  );

const documentsCard = (recent) =>
  linkedCard(
    'Recent documents',
    ['#/documents', 'All documents'],
    recent.length
      ? el(
          'ul',
          { class: 'list recent' },
          ...recent.map((item) =>
            el(
              'li',
              { class: 'row' },
              el('a', { href: `#/documents/${item.id}` }, item.title),
              el('span', { class: 'muted' }, formatDateTime(item.createdAt)),
            ),
          ),
        )
      : muted('No documents yet.'),
  );

const birthdaysCard = (birthdays) =>
  linkedCard(
    'Upcoming birthdays',
    null,
    birthdays.length
      ? el(
          'ul',
          { class: 'due-list' },
          ...birthdays.map((person) =>
            el(
              'li',
              { class: 'due birthday' },
              avatar(person),
              el(
                'div',
                { class: 'due-text' },
                el('a', { href: `#/members/${person.id}` }, person.fullName),
                el('div', { class: 'muted' }, `Turns ${person.turns} · ${formatDate(person.date)}`),
              ),
              el(
                'span',
                { class: person.date === today() ? 'chip ok' : 'chip' },
                inDays(person.date),
              ),
            ),
          ),
        )
      : muted('No birthdays in the next 60 days.'),
  );

const coverCard = (categories) =>
  linkedCard(
    'Cover by kind',
    ['#/insurance', 'All insurance'],
    el(
      'div',
      { class: 'tone-insurance' },
      barList(
        categories.slice(0, 5).map(({ category, coverage }) => ({
          label: category.replace('_', ' '),
          value: coverage,
          text: coverage ? formatMoney(coverage, 0) : 'No amount',
        })),
      ),
    ),
  );

const activityCard = (activity) =>
  linkedCard(
    'Recent activity',
    ['#/activity', 'All activity'],
    timeline(
      activity.map((entry) => ({
        title: describeAction(entry),
        when: formatDateTime(entry.createdAt),
      })),
    ),
  );

export async function renderDashboardPage(container, { user }) {
  const can = (permission) => user.permissions.includes(permission);
  const [data, people] = await Promise.all([
    getDashboard(),
    can('members.view') ? listMembers() : [],
  ]);
  const {
    members,
    identifications,
    documents,
    gallery,
    children,
    insurance,
    vehicles,
    property,
    finances,
    emergency,
    activity,
  } = data;
  const actions = [
    [can('documents.manage') && documents, '#/documents/new', 'Add documents'],
    [can('gallery.manage') && gallery, '#/gallery/new', 'Add photos'],
    [can('members.manage'), '#/members/new', 'Add a person'],
  ]
    .filter(([allowed]) => allowed)
    .map(([, href, label]) => el('a', { class: 'button-link', href }, label));
  const seesDates =
    documents ||
    identifications ||
    children ||
    insurance ||
    vehicles ||
    property ||
    finances ||
    emergency;
  const due = seesDates ? collectDue(data) : [];
  const figures = keyFigures(data, due);

  const attention = linkedCard(
    'Needs attention',
    null,
    ...(due.length
      ? dueGroups(due)
      : [
          el(
            'p',
            { class: 'all-done tone-tree' },
            el('span', { class: 'badge' }, icon('done')),
            'Nothing is due in the next 90 days.',
          ),
        ]),
  );
  container.replaceChildren(
    pageHeader({
      title: `Hello, ${user.displayName}`,
      lead: `${user.familyName} · ${formatLongDate(today())}`,
      actions,
    }),
    stats(figures),
    el(
      'div',
      { class: 'split' },
      el(
        'div',
        {},
        ...(seesDates ? [attention] : []),
        ...(gallery?.newest.length ? [photosCard(gallery.newest)] : []),
        ...(documents ? [documentsCard(documents.recent)] : []),
      ),
      el(
        'div',
        {},
        ...(people.length ? [familyCard(people)] : []),
        ...(members ? [birthdaysCard(members.birthdays)] : []),
        ...(insurance?.active ? [coverCard(insurance.categories)] : []),
        ...(activity ? [activityCard(activity)] : []),
      ),
    ),
  );
}
