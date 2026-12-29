import { pageHeader, withSections } from '../js/components/page-header/page-header.js';
import { emptyState } from '../js/components/empty-state/empty-state.js';
import { icon } from '../js/components/icons.js';
import { people, personCard } from '../js/components/person-card/person-card.js';
import { openDrawer } from '../js/components/drawer/drawer.js';
import { timeline } from '../js/components/timeline/timeline.js';
import { toast, toastProblem } from '../js/components/toast/toast.js';
import { cameraButton } from '../js/components/upload/upload.js';
import { confirmAction } from '../js/components/modal/modal.js';
import { card } from '../js/components/cards/cards.js';
import { form, listEditor } from '../js/components/form.js';
import * as api from '../js/services/members.service.js';
import { listChildren } from '../js/services/children.service.js';
import { getOverview } from '../js/services/insurance.service.js';
import { listPeople } from '../js/services/people.service.js';
import { el } from '../js/utils/dom.js';
import { settings } from '../js/core/settings.js';
import { buildGraph } from '../js/utils/tree-graph.js';
import { ageAt, formatDate, formatMoney, ID_TYPES } from '../js/utils/format.js';
import { initials, tintOf } from '../js/utils/person.js';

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

export function avatar(member, large = false) {
  const className = large ? 'avatar large' : 'avatar';
  if (member.hasPhoto) {
    // The version makes the browser fetch a new photo after it was replaced.
    const src = `${api.photoUrl(member.id)}?v=${Date.now()}`;
    return el('img', { class: className, src, alt: '', loading: 'lazy' });
  }
  const props = { class: `${className} tint-${tintOf(member.id)}`, 'aria-hidden': 'true' };
  return el('span', props, initials(member.fullName));
}

function lifeSummary({ dateOfBirth, dateOfDeath }) {
  if (dateOfDeath) {
    return `${dateOfBirth ? formatDate(dateOfBirth) : 'Unknown'} – ${formatDate(dateOfDeath)}`;
  }
  return dateOfBirth
    ? `${formatDate(dateOfBirth)} · ${ageAt(dateOfBirth)} years old`
    : 'Date of birth not given';
}

const memberCard = (member, lines, actions) =>
  personCard({
    href: `#/members/${member.id}`,
    name: member.fullName,
    picture: avatar(member),
    lines,
    actions,
  });

const shortLife = ({ dateOfBirth, dateOfDeath }) =>
  dateOfDeath
    ? [dateOfBirth, dateOfDeath].map((date) => date?.slice(0, 4) ?? '?').join(' – ')
    : dateOfBirth && `${ageAt(dateOfBirth)} years old`;

/**
 * The closest relatives of each person in a few words, from the family tree. Empty when the
 * tree cannot be read.
 */
async function describeRelatives() {
  const { members, links } = await api.getTree().catch(() => ({ members: [], links: [] }));
  const { people, parents, children, spouses } = buildGraph(members, links);
  const names = (ids) =>
    ids.map((id) => people.get(id).nickname ?? people.get(id).fullName).join(' and ');
  return new Map(
    members.map(({ id }) => {
      const [own, partners] = [children.get(id).length, spouses.get(id)];
      const text = join(
        partners.length > 0 && `Married to ${names(partners)}`,
        own > 0 && `${own} ${own === 1 ? 'child' : 'children'}`,
      );
      return [id, text || (parents.get(id).length ? `Child of ${names(parents.get(id))}` : '')];
    }),
  );
}

export async function renderMembersPage(container, { user, archived = false }) {
  const [members, relatives] = await Promise.all([
    api.listMembers(archived),
    settings.modules.familyTree && !archived ? describeRelatives() : new Map(),
  ]);
  const quick = (name, label, href, person) =>
    el('a', { href, 'aria-label': `${label} for ${person}` }, icon(name), label);
  const quickLinks = ({ id, fullName }) => [
    ...(can(user, 'documents.view') && settings.modules.documents
      ? [quick('documents', 'Documents', `#/documents/member/${id}`, fullName)]
      : []),
    ...(can(user, 'gallery.view') && settings.modules.gallery
      ? [quick('photos', 'Photos', `#/gallery/member/${id}`, fullName)]
      : []),
    ...(can(user, 'members.manage')
      ? [quick('edit', 'Edit', `#/members/${id}/edit`, fullName)]
      : []),
  ];
  const list = people([]);
  const search = el('input', { type: 'search', id: 'member-search' });

  function show() {
    const wanted = search.value.trim().toLowerCase();
    const found = members.filter(({ fullName, nickname }) =>
      `${fullName} ${nickname ?? ''}`.toLowerCase().includes(wanted),
    );
    list.replaceChildren(
      ...found.map((member) =>
        memberCard(
          member,
          [join(member.nickname, shortLife(member)), relatives.get(member.id)],
          quickLinks(member),
        ),
      ),
    );
    if (found.length === 0) {
      list.append(el('li', { class: 'muted' }, 'Nobody matches.'));
    }
  }
  search.addEventListener('input', show);
  show();

  container.replaceChildren(
    pageHeader({
      title: archived ? 'Archived family members' : 'Family members',
      lead: `${user.familyName} · ${members.length} ${members.length === 1 ? 'person' : 'people'}`,
      actions:
        can(user, 'members.manage') && !archived
          ? [el('a', { class: 'button-link', href: '#/members/new' }, 'Add a person')]
          : [],
    }),
    el(
      'div',
      { class: 'filters' },
      el(
        'div',
        { class: 'field' },
        el('label', { for: 'member-search' }, 'Search by name'),
        search,
      ),
    ),
    members.length
      ? list
      : emptyState({
          icon: 'family',
          title: archived ? 'Nobody is archived' : 'Nobody here yet',
          text: archived ? null : 'Add the people of your family to link records to them.',
        }),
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
    pageHeader({
      back: ['#/members', 'All family members'],
      title: member.fullName,
      lead: join(member.archived && 'Archived', lifeSummary(member)),
      media: avatar(member, true),
      actions: [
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
      ],
    }),
    el(
      'div',
      { class: 'split' },
      el(
        'div',
        {},
        timelineSection(member, manage, reload),
        await relativesSection(member, manage, reload),
      ),
      el(
        'div',
        {},
        card('About', factList(facts)),
        card(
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
              card(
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
      ),
    ),
  );
}

const join = (...parts) => parts.filter(Boolean).join(' · ');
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
    if (!member.archived && !(await confirmAction(question, 'Archive'))) return;
    try {
      await (member.archived ? api.restoreMember(member.id) : api.archiveMember(member.id));
      await reload();
    } catch (error) {
      toastProblem(error);
    }
  });
  return button;
}

function removeButton(description, work, reload) {
  const remove = async () => {
    if (!(await confirmAction(`Remove ${description}?`, 'Remove'))) return;
    // If it was already removed, reloading shows that.
    await work().catch(() => {});
    await reload();
  };
  const props = { type: 'button', class: 'plain', 'aria-label': `Remove ${description}` };
  return el('button', { ...props, onclick: remove }, icon('trash'));
}

async function insuranceSection(member, user) {
  if (!can(user, 'insurance.view') || !settings.modules.insurance) return [];
  const { policies } = await getOverview();
  const own = policies.filter(
    ({ active, insured }) => active && insured.some(({ id }) => id === member.id),
  );
  if (own.length === 0) return [];
  return [
    card(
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
  const cards = member.relatives.map((relative) =>
    memberCard(
      relative,
      [RELATIONS[relative.relation]],
      manage && relative.relationshipId
        ? [
            removeButton(
              `the link to ${relative.fullName}`,
              () => api.removeRelationship(member.id, relative.relationshipId),
              reload,
            ),
          ]
        : [],
    ),
  );
  const content = [
    cards.length ? people(cards, 'small') : el('p', { class: 'muted' }, 'Nobody linked yet.'),
  ];
  if (manage) {
    const others = (await api.listMembers()).filter(({ id }) => id !== member.id);
    if (others.length) {
      content.push(
        drawerButton('Add relative', {
          submitLabel: 'Save relative',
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
          onSubmit: async ({ type, relatedId }, close) => {
            await api.addRelationship(member.id, type, relatedId);
            close();
            await reload();
          },
        }),
      );
    }
  }
  return card('Family', ...content);
}

/** A button that opens a form beside the page. */
const drawerButton = (title, { onSubmit, ...options }) =>
  el(
    'button',
    {
      type: 'button',
      class: 'secondary',
      onclick: () => {
        const close = openDrawer({
          title,
          content: form({
            ...options,
            onSubmit: async (values) => {
              await onSubmit(values, () => close());
              toast('Saved.');
            },
          }),
        });
      },
    },
    title,
  );

function timelineSection(member, manage, reload) {
  const items = member.timeline.map((event) => ({
    title: el('strong', {}, event.title),
    mark: event.happenedOn.slice(0, 4),
    when: formatDate(event.happenedOn),
    text: event.description,
    action:
      manage && event.id
        ? removeButton(event.title, () => api.removeEvent(member.id, event.id), reload)
        : null,
  }));
  const content = [
    items.length ? timeline(items) : el('p', { class: 'muted' }, 'Nothing added yet.'),
  ];
  if (manage) {
    content.push(
      drawerButton('Add event', {
        submitLabel: 'Save event',
        fields: [
          { name: 'title', label: 'What happened', maxlength: '150' },
          { name: 'happenedOn', label: 'Date', type: 'date' },
          { name: 'description', label: 'Description', rows: '2', required: null },
        ],
        onSubmit: async (event, close) => {
          await api.addEvent(member.id, event);
          close();
          await reload();
        },
      }),
    );
  }
  return card('Timeline', ...content);
}

export async function renderMemberEditPage(container, { user, id }) {
  const manage = can(user, 'members.manage');
  const [member, accounts] = await Promise.all([
    id ? api.getMember(id) : {},
    manage && can(user, 'users.view') ? listPeople().then(({ users }) => users) : [],
  ]);

  /** After each save the profile has a new version, which the next save must send. */
  const save = async (work) => {
    await work();
    member.version = (await api.getMember(id)).version;
    toast('Saved.');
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
    card(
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

  const cards = [
    ...(manage && id ? [photoSection(member, save)] : []),
    ...(manage ? [card('Details', details())] : []),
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
  ];
  container.replaceChildren(
    pageHeader({
      back: id ? [`#/members/${id}`, 'Done'] : ['#/members', 'Cancel'],
      title: id ? `Edit ${member.fullName}` : 'Add a person',
      media: id && avatar(member, true),
    }),
    id ? withSections(cards) : cards[0],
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
  remove.addEventListener('click', async () => {
    if (await confirmAction('Remove this photo?', 'Remove'))
      change(() => api.removePhoto(member.id), false);
  });
  return card(
    'Photo',
    preview,
    el(
      'div',
      { class: 'field' },
      el('label', { for: 'photo' }, 'Choose a photo'),
      input,
      cameraButton(input, 'user'),
      error,
    ),
    remove,
  );
}
