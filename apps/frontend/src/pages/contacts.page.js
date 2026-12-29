import { card } from '../js/components/cards/cards.js';
import {
  callAddress,
  chatAddress,
  contactList,
  OUTSIDE,
} from '../js/components/contact-list/contact-list.js';
import { emptyState } from '../js/components/empty-state/empty-state.js';
import { factList } from '../js/components/loan-card/loan-card.js';
import {
  addDocumentChoice,
  buttonLink,
  editPage,
  itemParts,
  link,
  optionalField,
  seesDocuments,
} from '../js/components/owned-item/owned-item.js';
import { pageHeader } from '../js/components/page-header/page-header.js';
import { toastProblem } from '../js/components/toast/toast.js';
import { contacts, listElsewhere, setFavourite } from '../js/services/contacts.service.js';
import { listDocuments } from '../js/services/documents.service.js';
import { el } from '../js/utils/dom.js';

export const CONTACT_KINDS = [
  ['relative', 'Relative'],
  ['friend', 'Friend'],
  ['emergency', 'Emergency service'],
  ['doctor', 'Doctor'],
  ['hospital', 'Hospital or clinic'],
  ['school', 'School'],
  ['teacher', 'Teacher'],
  ['insurance_agent', 'Insurance agent'],
  ['bank', 'Bank'],
  ['lawyer', 'Lawyer'],
  ['property_agent', 'Property agent'],
  ['workshop', 'Workshop'],
  ['service', 'Repairs and services'],
  ['other', 'Other'],
];
const GROUPS = [
  ['Emergency services', 'emergency'],
  ['Family and friends', 'relative', 'friend'],
  ['Health', 'doctor', 'hospital'],
  ['School', 'school', 'teacher'],
  ['Money and legal', 'bank', 'insurance_agent', 'lawyer', 'property_agent'],
  ['Home and car', 'workshop', 'service'],
  ['Other', 'other'],
];
const SOURCES = {
  policy: (id) => `#/insurance/${id}`,
  vehicle: (id) => `#/vehicles/${id}`,
  health: (id) => `#/children/${id}/health`,
  school: (id) => `#/children/${id}/school`,
};

const kindName = (kind) => CONTACT_KINDS.find(([key]) => key === kind)[1];
const join = (...parts) => parts.filter(Boolean).join(' · ');
const chip = (text) => el('span', { class: 'chip' }, text);

/** What `contactList` shows of a contact, from here or from another page. */
const entry = (contact) => ({
  ...contact,
  href: contact.source ? SOURCES[contact.source](contact.sourceId) : `#/contacts/${contact.id}`,
  detail: join(kindName(contact.kind), contact.organisation),
});

export async function renderContactsPage(container, { user }) {
  const [own, found] = await Promise.all([contacts.list(), listElsewhere()]);
  const former = own.filter(({ archived }) => archived).length;
  const all = [...own.filter(({ archived }) => !archived), ...found]
    .map(entry)
    .sort((a, b) => a.name.localeCompare(b.name));
  const mayAdd = user.permissions.includes('contacts.manage');

  const search = el('input', { type: 'search', id: 'contact-search' });
  const group = el(
    'select',
    { id: 'contact-group' },
    el('option', { value: '' }, 'Everyone'),
    ...GROUPS.map(([title]) => el('option', {}, title)),
  );
  const result = el('div', { class: 'directory' });

  function show() {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = all.filter((contact) => {
      const text = [contact.name, contact.detail, contact.phone, contact.otherPhone, contact.notes]
        .join(' ')
        .toLowerCase();
      return words.every((word) => text.includes(word));
    });
    const parts = GROUPS.filter(([title]) => !group.value || title === group.value);
    const kinds = parts.flatMap(([, ...list]) => list);
    const cards = [
      ['Favourites', shown.filter((c) => c.favourite && kinds.includes(c.kind))],
      ...parts.map(([title, ...list]) => [
        title,
        shown.filter((c) => !c.favourite && list.includes(c.kind)),
      ]),
    ].filter(([, list]) => list.length);
    result.replaceChildren(
      ...(cards.length
        ? cards.map(([title, list]) => card(title, contactList(list)))
        : [el('p', { class: 'muted' }, 'Nobody matches.')]),
    );
  }
  search.addEventListener('input', show);
  group.addEventListener('change', show);
  show();

  container.replaceChildren(
    pageHeader({
      title: 'Contacts',
      lead: 'People and places the family may need to reach.',
      actions: mayAdd ? [buttonLink('#/contacts/new', 'Add contact')] : [],
    }),
    ...(all.length
      ? [
          el(
            'div',
            { class: 'filters' },
            el(
              'div',
              { class: 'field' },
              el('label', { for: 'contact-search' }, 'Search contacts'),
              search,
            ),
            el('div', { class: 'field' }, el('label', { for: 'contact-group' }, 'Show'), group),
          ),
          result,
        ]
      : [
          emptyState({
            icon: 'contacts',
            title: 'No contacts yet',
            text: 'Add doctors, schools, banks and others. Insurance agents, workshops and teachers from other pages appear by themselves.',
          }),
        ]),
    ...(former ? [el('p', { class: 'links' }, link('#/contacts/former', 'Former contacts'))] : []),
  );
}

export async function renderFormerContactsPage(container) {
  const former = (await contacts.list()).filter(({ archived }) => archived);
  container.replaceChildren(
    pageHeader({ back: ['#/contacts', 'Contacts'], title: 'Former contacts' }),
    former.length
      ? card(null, contactList(former.map(entry)))
      : emptyState({ icon: 'contacts', title: 'Nobody here' }),
  );
}

export async function renderContactPage(container, { user, id }) {
  const contact = await contacts.get(id);
  const reload = () => renderContactPage(container, { user, id });
  const part = itemParts(contacts, contact, {
    user,
    permission: 'contacts.manage',
    address: '#/contacts',
    reload,
    labels: ['No longer needed', 'Needed again'],
  });
  const { name, favourite, phone, otherPhone, whatsapp, email } = contact;
  const toggle = async () => {
    try {
      await setFavourite(id, !favourite);
      await reload();
    } catch (error) {
      toastProblem(error);
    }
  };
  const callLink = (number) => number && link(callAddress(number), number);
  const chat = (text, more) => el('a', { href: chatAddress(whatsapp), ...OUTSIDE, ...more }, text);

  container.replaceChildren(
    pageHeader({
      back: ['#/contacts', 'Contacts'],
      title: name,
      lead: contact.organisation,
      chips: el(
        'p',
        { class: 'chips' },
        chip(kindName(contact.kind)),
        ...(favourite ? [chip('Favourite')] : []),
        ...(contact.archived ? [chip('Former')] : []),
      ),
      actions: [
        ...(phone ? [buttonLink(callAddress(phone), 'Call')] : []),
        ...(whatsapp ? [chat('WhatsApp', { class: 'button-link' })] : []),
        ...(email ? [buttonLink(`mailto:${email}`, 'Write an email')] : []),
        ...part.actions,
        ...(part.actions.length
          ? [
              el(
                'button',
                { type: 'button', class: 'secondary', onclick: toggle },
                favourite ? 'Remove from favourites' : 'Add to favourites',
              ),
            ]
          : []),
      ],
    }),
    card(
      'Details',
      factList([
        ['Phone', callLink(phone)],
        ['Other phone', callLink(otherPhone)],
        ['WhatsApp', whatsapp && chat(whatsapp)],
        ['Email', email && link(`mailto:${email}`, email)],
        ['Address', contact.address],
        ['Notes', contact.notes],
      ]),
    ),
    ...part.documents,
  );
}

const text = (name, label, maxlength, more) => optionalField(name, label, { maxlength, ...more });
const phone = (name, label, more) =>
  text(name, label, '30', { type: 'tel', inputmode: 'tel', ...more });
const STEPS = [
  {
    title: 'Who',
    fields: [
      { name: 'name', label: 'Name', maxlength: '150' },
      { name: 'kind', label: 'Kind', options: CONTACT_KINDS },
      text('organisation', 'Company or clinic', '150'),
      phone('phone', 'Phone'),
      phone('otherPhone', 'Other phone'),
      phone('whatsapp', 'WhatsApp', {
        hint: 'With the country code, such as +60 12-345 6789.',
      }),
    ],
  },
  {
    title: 'More',
    fields: [
      text('email', 'Email', '254', { type: 'email' }),
      text('address', 'Address', '300'),
      optionalField('notes', 'Notes', {
        rows: '3',
        maxlength: '2000',
        hint: 'For example opening hours. Never a password.',
      }),
    ],
    choices: ['Documents'],
  },
];

export async function renderContactEditPage(container, { user, id }) {
  const [item, documents] = await Promise.all([
    id ? contacts.get(id) : { documents: [] },
    seesDocuments(user) ? listDocuments({}).then((found) => found.documents) : [],
  ]);
  editPage(container, {
    item,
    steps: STEPS,
    title: id ? 'Edit contact' : 'Add contact',
    back: id ? `#/contacts/${id}` : '#/contacts',
    addTo: (editor) => {
      const papers = addDocumentChoice(editor, documents, item.documents);
      return () => ({ documentIds: papers() });
    },
    onSubmit: async (input) => {
      if (id) await contacts.update(id, { ...input, version: item.version });
      location.hash = `#/contacts/${id ?? (await contacts.create(input))}`;
    },
  });
}
