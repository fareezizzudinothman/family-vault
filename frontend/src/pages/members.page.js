import { form, listEditor } from '../js/components/form.js';
import * as api from '../js/services/members.service.js';
import { listChildren } from '../js/services/children.service.js';
import { getOverview } from '../js/services/insurance.service.js';
import { listPeople } from '../js/services/people.service.js';
import { el } from '../js/utils/dom.js';
import { settings } from '../js/core/settings.js';
import { ageAt, formatDate, formatMoney, ID_TYPES } from '../js/utils/format.js';

const GENDERS = [
  ['', 'Not given'],
  ['female', 'Female'],
  ['male', 'Male'],
];
const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((group) => [
  group,
  group || 'Not known',
]);
const RELATIONS = { parent: 'Parent', child: 'Child', spouse: 'Spouse', sibling: 'Sibling' };

const nameOf = (options, value) => options.find(([key]) => key === value)?.[1];
const can = (user, permission) => user.permissions.includes(permission);
const section = (title, ...content) =>
  el('section', { class: 'card' }, el('h2', {}, title), ...content);

export function avatar(member, large = false) {
  const className = large ? 'avatar large' : 'avatar';
  if (member.hasPhoto) {
    // The version makes the browser fetch a new photo after it was replaced.
    const src = `${api.photoUrl(member.id)}?v=${Date.now()}`;
    return el('img', { class: className, src, alt: '', loading: 'lazy' });
  }
  const initials = member.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0])
    .join('');
  // The same person always has the same colour.
  const tint = parseInt(member.id.slice(0, 4), 16) % 6;
  const props = { class: `${className} tint-${tint}`, 'aria-hidden': 'true' };
  return el('span', props, initials.toUpperCase());
}

function lifeSummary({ dateOfBirth, dateOfDeath }) {
  if (dateOfDeath) {
    return `${dateOfBirth ? formatDate(dateOfBirth) : 'Unknown'} – ${formatDate(dateOfDeath)}`;
  }
  return dateOfBirth
    ? `${formatDate(dateOfBirth)} · ${ageAt(dateOfBirth)} years old`
    : 'Date of birth not given';
}

function memberRow(member, extra) {
  return el(
    'li',
    { class: 'row' },
    el(
      'div',
      { class: 'member' },
      avatar(member),
      el(
        'div',
        {},
        el('a', { href: `#/members/${member.id}` }, member.fullName),
        member.nickname ? ` (${member.nickname})` : '',
        el('div', { class: 'muted' }, lifeSummary(member)),
      ),
    ),
    ...(extra ? [extra] : []),
  );
}

export async function renderMembersPage(container, { user, archived = false }) {
  const members = await api.listMembers(archived);
  const list = el('ul', { class: 'list' });
  const search = el('input', { type: 'search', id: 'member-search' });

  function show() {
    const wanted = search.value.trim().toLowerCase();
    const found = members.filter(({ fullName, nickname }) =>
      `${fullName} ${nickname ?? ''}`.toLowerCase().includes(wanted),
    );
    list.replaceChildren(...found.map((member) => memberRow(member)));
    if (found.length === 0) {
      list.append(el('li', { class: 'muted' }, wanted ? 'Nobody matches.' : 'Nobody here yet.'));
    }
  }
  search.addEventListener('input', show);
  show();

  container.replaceChildren(
    el('h1', {}, archived ? 'Archived family members' : 'Family members'),
    el('p', { class: 'lead' }, user.familyName),
    ...(can(user, 'members.manage') && !archived
      ? [el('p', {}, el('a', { class: 'button-link', href: '#/members/new' }, 'Add a person'))]
      : []),
    el('div', { class: 'field' }, el('label', { for: 'member-search' }, 'Search by name'), search),
    el('section', { class: 'card' }, list),
    el(
      'p',
      { class: 'links' },
      archived
        ? el('a', { href: '#/members' }, 'Back to family members')
        : el('a', { href: '#/members/archived' }, 'Archived'),
    ),
  );
}

export async function renderMemberPage(container, { user, id }) {
  const member = await api.getMember(id);
  const manage = can(user, 'members.manage');
  const isChild =
    can(user, 'children.view') &&
    settings.modules.children &&
    (await listChildren()).some((child) => child.id === id);
  const editable = manage || can(user, 'members.identity');
  const reload = () => renderMemberPage(container, { user, id });

  const facts = [
    ['Nickname', member.nickname],
    ['Gender', member.gender && nameOf(GENDERS, member.gender)],
    ['Born in', member.birthplace],
    ['Nationality', member.nationality],
    ['Occupation', member.occupation],
    ['Blood group', member.bloodGroup],
    ['Email', member.email && el('a', { href: `mailto:${member.email}` }, member.email)],
    ...member.phones.map(({ label, number }) => [label, phoneLink(number)]),
    ...member.addresses.map((address) => [
      address.label,
      [address.street, address.postcode, address.city, address.state, address.country]
        .filter(Boolean)
        .join(', '),
    ]),
    ['Notes', member.notes],
  ];

  container.replaceChildren(
    el('p', {}, el('a', { href: '#/members' }, 'All family members')),
    el(
      'div',
      { class: 'member' },
      avatar(member, true),
      el(
        'div',
        {},
        el('h1', {}, member.fullName),
        el('div', { class: 'muted' }, lifeSummary(member)),
      ),
    ),
    ...(member.archived ? [el('p', { class: 'lead' }, 'This person is archived.')] : []),
    el(
      'p',
      { class: 'actions' },
      ...(editable
        ? [el('a', { class: 'button-link', href: `#/members/${id}/edit` }, 'Edit')]
        : []),
      ...(can(user, 'documents.view') && settings.modules.documents
        ? [el('a', { class: 'button-link', href: `#/documents/member/${id}` }, 'Documents')]
        : []),
      ...(can(user, 'gallery.view') && settings.modules.gallery
        ? [el('a', { class: 'button-link', href: `#/gallery/member/${id}` }, 'Photos')]
        : []),
      ...(isChild
        ? [el('a', { class: 'button-link', href: `#/children/${id}` }, 'Growing up')]
        : []),
      ...(manage ? [archiveButton(member, reload)] : []),
    ),
    section('About', factList(facts)),
    section(
      'Emergency contacts',
      factList(
        member.emergencyContacts.map(({ name, relationship, phone }) => [
          relationship ? `${name} (${relationship})` : name,
          phoneLink(phone),
        ]),
      ),
    ),
    ...(member.identifications
      ? [
          section(
            'Identification',
            factList(
              member.identifications.map(({ type, number, country, expiresOn }) => [
                nameOf(ID_TYPES, type),
                [number, country, expiresOn && `expires ${formatDate(expiresOn)}`]
                  .filter(Boolean)
                  .join(' · '),
              ]),
            ),
          ),
        ]
      : []),
    ...(await insuranceSection(member, user)),
    await relativesSection(member, manage, reload),
    timelineSection(member, manage, reload),
  );
}

const phoneLink = (number) => el('a', { href: `tel:${number.replace(/[^\d+]/g, '')}` }, number);

function factList(facts) {
  const known = facts.filter(([, value]) => value);
  if (known.length === 0) return el('p', { class: 'muted' }, 'Nothing added yet.');
  return el(
    'dl',
    { class: 'facts' },
    ...known.flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, value)]),
  );
}

function archiveButton(member, reload) {
  const label = member.archived ? 'Restore' : 'Archive';
  const button = el('button', { type: 'button', class: 'secondary' }, label);
  button.addEventListener('click', async () => {
    const question = `Archive ${member.fullName}? Nothing is deleted and you can restore it later.`;
    if (!member.archived && !window.confirm(question)) return;
    try {
      await (member.archived ? api.restoreMember(member.id) : api.archiveMember(member.id));
      await reload();
    } catch (error) {
      window.alert(error.message);
    }
  });
  return button;
}

function removeButton(description, work, reload) {
  const remove = async () => {
    if (!window.confirm(`Remove ${description}?`)) return;
    // If it was already removed, reloading shows that.
    await work().catch(() => {});
    await reload();
  };
  const props = { type: 'button', class: 'secondary', 'aria-label': `Remove ${description}` };
  return el('button', { ...props, onclick: remove }, 'Remove');
}

async function insuranceSection(member, user) {
  if (!can(user, 'insurance.view') || !settings.modules.insurance) return [];
  const { policies } = await getOverview();
  const own = policies.filter(
    ({ active, insured }) => active && insured.some(({ id }) => id === member.id),
  );
  if (own.length === 0) return [];
  return [
    section(
      'Insurance',
      el(
        'ul',
        { class: 'list' },
        ...own.map(({ id, plan, provider, coverageAmount }) =>
          el(
            'li',
            { class: 'row' },
            el('a', { href: `#/insurance/${id}` }, plan ?? provider),
            el('span', { class: 'muted' }, coverageAmount ? formatMoney(coverageAmount, 0) : ''),
          ),
        ),
      ),
    ),
  ];
}

async function relativesSection(member, manage, reload) {
  const rows = member.relatives.map((relative) =>
    memberRow(
      relative,
      el(
        'div',
        { class: 'actions' },
        RELATIONS[relative.relation],
        ...(manage && relative.relationshipId
          ? [
              removeButton(
                `the link to ${relative.fullName}`,
                () => api.removeRelationship(member.id, relative.relationshipId),
                reload,
              ),
            ]
          : []),
      ),
    ),
  );
  const content = [
    rows.length
      ? el('ul', { class: 'list' }, ...rows)
      : el('p', { class: 'muted' }, 'Nobody linked yet.'),
  ];
  if (manage) {
    const others = (await api.listMembers()).filter(({ id }) => id !== member.id);
    if (others.length) {
      content.push(
        form({
          submitLabel: 'Add relative',
          fields: [
            {
              name: 'type',
              label: 'Relationship',
              options: ['parent', 'child', 'spouse'].map((type) => [type, RELATIONS[type]]),
            },
            {
              name: 'relatedId',
              label: 'Person',
              options: others.map(({ id, fullName }) => [id, fullName]),
            },
          ],
          onSubmit: async ({ type, relatedId }) => {
            await api.addRelationship(member.id, type, relatedId);
            await reload();
          },
        }),
      );
    }
  }
  return section('Family', ...content);
}

function timelineSection(member, manage, reload) {
  const rows = member.timeline.map((event) =>
    el(
      'li',
      { class: 'row' },
      el(
        'div',
        {},
        el('strong', {}, event.title),
        el('div', { class: 'muted' }, formatDate(event.happenedOn)),
        event.description ?? '',
      ),
      ...(manage && event.id
        ? [removeButton(event.title, () => api.removeEvent(member.id, event.id), reload)]
        : []),
    ),
  );
  const content = [
    rows.length
      ? el('ul', { class: 'list' }, ...rows)
      : el('p', { class: 'muted' }, 'Nothing added yet.'),
  ];
  if (manage) {
    content.push(
      form({
        submitLabel: 'Add event',
        fields: [
          { name: 'title', label: 'What happened', maxlength: '150' },
          { name: 'happenedOn', label: 'Date', type: 'date' },
          { name: 'description', label: 'Description', rows: '2', required: null },
        ],
        onSubmit: async (event) => {
          await api.addEvent(member.id, event);
          await reload();
        },
      }),
    );
  }
  return section('Timeline', ...content);
}

export async function renderMemberEditPage(container, { user, id }) {
  const manage = can(user, 'members.manage');
  const [member, accounts] = await Promise.all([
    id ? api.getMember(id) : {},
    manage && can(user, 'users.view') ? listPeople().then(({ users }) => users) : [],
  ]);
  const notice = el('p', { class: 'success', role: 'status' });

  /** After each save the profile has a new version, which the next save must send. */
  const save = async (work) => {
    notice.textContent = 'Saving…';
    try {
      await work();
      member.version = (await api.getMember(id)).version;
    } catch (error) {
      notice.textContent = '';
      throw error;
    }
    notice.textContent = 'Saved.';
    notice.scrollIntoView({ block: 'center' });
  };

  const details = () =>
    form({
      submitLabel: id ? 'Save details' : 'Add person',
      fields: detailFields(member, accounts),
      onSubmit: async (values) => {
        if (id) {
          const input = { userId: member.userId, ...values };
          await save(() => api.updateMember(id, member.version, input));
        } else {
          location.hash = `#/members/${await api.createMember(values)}/edit`;
        }
      },
    });
  const list = (title, name, itemName, fields) =>
    section(
      title,
      listEditor({
        fields,
        itemName,
        items: member[name],
        onSave: (items) => save(() => api.updateList(id, name, member.version, items)),
      }),
    );
  const label = (value) => ({ name: 'label', label: 'Label', value, maxlength: '40' });
  const optional = (name, text) => ({ name, label: text, required: null });

  container.replaceChildren(
    el('p', {}, el('a', { href: id ? `#/members/${id}` : '#/members' }, id ? 'Done' : 'Cancel')),
    el('h1', {}, id ? `Edit ${member.fullName}` : 'Add a person'),
    notice,
    ...(manage && id ? [photoSection(member, save)] : []),
    ...(manage ? [section('Details', details())] : []),
    ...(manage && id
      ? [
          list('Phone numbers', 'phones', 'phone', [
            label('Mobile'),
            { name: 'number', label: 'Number', type: 'tel' },
          ]),
          list('Addresses', 'addresses', 'address', [
            label('Home'),
            { name: 'street', label: 'Street address' },
            optional('postcode', 'Postcode'),
            optional('city', 'City'),
            optional('state', 'State'),
            optional('country', 'Country'),
          ]),
          list('Emergency contacts', 'emergencyContacts', 'contact', [
            { name: 'name', label: 'Name' },
            optional('relationship', 'Relationship'),
            { name: 'phone', label: 'Phone', type: 'tel' },
          ]),
        ]
      : []),
    ...(id && member.identifications
      ? [
          list('Identification', 'identifications', 'ID', [
            { name: 'type', label: 'Type', options: ID_TYPES, value: 'national_id' },
            { name: 'number', label: 'Number', autocomplete: 'off' },
            optional('country', 'Issuing country'),
            { ...optional('expiresOn', 'Expiry date'), type: 'date' },
          ]),
        ]
      : []),
  );
}

function detailFields(member, accounts) {
  const field = (name, label, attributes = {}) => ({
    name,
    label,
    value: member[name],
    required: null,
    autocomplete: 'off',
    ...attributes,
  });
  return [
    field('fullName', 'Full name', { required: '', maxlength: '150' }),
    field('nickname', 'Nickname', { maxlength: '60' }),
    field('dateOfBirth', 'Date of birth', { type: 'date' }),
    field('gender', 'Gender', { options: GENDERS }),
    field('birthplace', 'Place of birth', { maxlength: '120' }),
    field('nationality', 'Nationality', { maxlength: '60' }),
    field('occupation', 'Occupation', { maxlength: '120' }),
    field('email', 'Email', { type: 'email' }),
    field('bloodGroup', 'Blood group', { options: BLOOD_GROUPS }),
    field('dateOfDeath', 'Date of death', { type: 'date' }),
    field('notes', 'Notes', { rows: '3', maxlength: '2000' }),
    ...(accounts.length
      ? [
          field('userId', 'Login account', {
            options: [
              ['', 'None'],
              ...accounts.map(({ id, displayName, email }) => [id, `${displayName} (${email})`]),
            ],
          }),
        ]
      : []),
  ];
}

function photoSection(member, save) {
  const error = el('p', { class: 'field-error', role: 'alert' });
  const preview = el('div', {}, avatar(member, true));
  const input = el('input', {
    type: 'file',
    id: 'photo',
    accept: 'image/jpeg,image/png,image/webp',
  });
  const remove = el('button', { type: 'button', class: 'secondary' }, 'Remove photo');

  async function change(work, hasPhoto) {
    error.textContent = '';
    input.disabled = true;
    try {
      await save(work);
      member.hasPhoto = hasPhoto;
      remove.hidden = !hasPhoto;
      preview.replaceChildren(avatar(member, true));
    } catch (problem) {
      error.textContent = problem.message;
    }
    input.disabled = false;
    input.value = '';
  }

  remove.hidden = !member.hasPhoto;
  input.addEventListener('change', () => {
    const [file] = input.files;
    if (file) change(() => api.setPhoto(member.id, file), true);
  });
  remove.addEventListener('click', () => {
    if (window.confirm('Remove this photo?')) change(() => api.removePhoto(member.id), false);
  });
  return section(
    'Photo',
    preview,
    el('div', { class: 'field' }, el('label', { for: 'photo' }, 'Choose a photo'), input, error),
    remove,
  );
}
