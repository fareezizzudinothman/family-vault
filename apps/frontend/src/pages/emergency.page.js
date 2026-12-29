import { card, stats } from '../js/components/cards/cards.js';
import { contactList } from '../js/components/contact-list/contact-list.js';
import { emptyState } from '../js/components/empty-state/empty-state.js';
import { factList } from '../js/components/loan-card/loan-card.js';
import {
  addDocumentChoice,
  day,
  editPage,
  itemParts,
  link,
  note,
  optionalField,
  seesDocuments,
} from '../js/components/owned-item/owned-item.js';
import { pageHeader } from '../js/components/page-header/page-header.js';
import { people, personCard } from '../js/components/person-card/person-card.js';
import { toast, toastProblem } from '../js/components/toast/toast.js';
import { settings } from '../js/core/settings.js';
import { contacts } from '../js/services/contacts.service.js';
import { listDocuments } from '../js/services/documents.service.js';
import { emergency, listEmergencyPeople } from '../js/services/emergency.service.js';
import { el } from '../js/utils/dom.js';
import { addMonths, ageAt, formatDate, inDays, today } from '../js/utils/format.js';
import { avatar } from './members.page.js';

const SEVERITIES = [
  ['', 'Not known'],
  ['mild', 'Mild'],
  ['moderate', 'Moderate'],
  ['severe', 'Severe'],
];
const can = (user, permission) => user.permissions.includes(permission);
const join = (...parts) => parts.filter(Boolean).join(' · ');
const isOld = (checkedOn) => addMonths(checkedOn, 12) <= today();
const picture = (user, { memberId, name, hasPhoto }, large) =>
  avatar({ id: memberId, fullName: name, hasPhoto: hasPhoto && can(user, 'members.view') }, large);

export async function renderEmergencyPage(container, { user }) {
  const seesContacts = settings.modules.contacts && can(user, 'contacts.view');
  const [everyone, directory] = await Promise.all([
    listEmergencyPeople(),
    seesContacts ? contacts.list() : [],
  ]);
  const manage = can(user, 'emergency.manage');
  const services = directory.filter(({ kind, archived }) => kind === 'emergency' && !archived);
  const current = everyone.filter(({ archived }) => !archived);
  const former = everyone.filter(({ archived }) => archived);

  const personOf = (person) => {
    const { id, memberId, name, dateOfBirth, checkedOn } = person;
    const status = id
      ? el(
          'span',
          { class: isOld(checkedOn) ? 'chip soon' : 'chip ok' },
          isOld(checkedOn) ? 'Check again' : `Checked ${inDays(checkedOn)}`,
        )
      : 'Not set up yet';
    const lines = [dateOfBirth && `${ageAt(dateOfBirth)} years old`, status];
    const href = id ? `#/emergency/${id}` : manage && `#/emergency/new/${memberId}`;
    return personCard({
      href: href || null,
      name,
      picture: picture(user, person),
      lines,
      actions: !id && manage ? [link(href, 'Set up')] : [],
    });
  };

  container.replaceChildren(
    pageHeader({
      title: 'Emergency',
      lead: 'Choose a person to see what matters in an emergency. Every visit is written in the activity log.',
    }),
    ...(services.length
      ? [
          card(
            'Emergency services',
            contactList(services.map((c) => ({ ...c, detail: c.organisation }))),
          ),
        ]
      : []),
    current.length
      ? people(current.map(personOf))
      : emptyState({
          icon: 'emergency',
          title: 'Nobody here yet',
          text: 'Add the people of your family first, on the page Family.',
        }),
    ...(former.length
      ? [
          card(
            'No longer needed',
            el(
              'ul',
              { class: 'list' },
              ...former.map(({ id, name }) => el('li', {}, link(`#/emergency/${id}`, name))),
            ),
          ),
        ]
      : []),
  );
}

/* One person */

const RECORDS = {
  allergies: {
    title: 'Allergies',
    item: 'allergy',
    fields: [
      { name: 'allergen', label: 'Allergic to', maxlength: '150' },
      { name: 'severity', label: 'How serious', options: SEVERITIES, required: null },
      optionalField('reaction', 'What happens', { maxlength: '500' }),
      note,
    ],
    lines: ({ allergen, reaction }) => [allergen, reaction],
    warn: ({ severity }) => (severity === 'severe' ? 'severe' : null),
  },
  conditions: {
    title: 'Medical conditions',
    item: 'condition',
    fields: [{ name: 'name', label: 'Condition', maxlength: '150' }, day('since', 'Since'), note],
    lines: ({ name, since }) => [name, since && `since ${formatDate(since)}`],
  },
  medications: {
    title: 'Medicines taken now',
    item: 'medicine',
    fields: [
      { name: 'name', label: 'Medicine', maxlength: '150' },
      optionalField('dosage', 'How much and when', { maxlength: '200' }),
      note,
    ],
    lines: ({ name, dosage }) => [name, dosage],
  },
};

/** Allergies and medicines from the Children page. They are changed there. */
function childCard({ memberId, child }) {
  if (!child?.allergies.length && !child?.medications.length) return [];
  const row = (name, detail, severe) =>
    el(
      'li',
      {},
      el('strong', {}, name),
      ...(severe ? [' ', el('span', { class: 'chip urgent' }, 'severe')] : []),
      ...(detail ? [el('div', { class: 'muted' }, detail)] : []),
    );
  return [
    card(
      'Allergies and medicines of the child',
      el(
        'ul',
        { class: 'list' },
        ...child.allergies.map(({ allergen, severity, reaction, note: more }) =>
          row(allergen, join('Allergy', reaction, more), severity === 'severe'),
        ),
        ...child.medications.map(({ name, dosage, note: more }) =>
          row(name, join('Medicine', dosage, more)),
        ),
      ),
      el(
        'p',
        { class: 'muted' },
        link(`#/children/${memberId}/health`, 'Change on the Children page'),
      ),
    ),
  ];
}

function callCard({ contacts: relatives, hospital, hospitalPhone, doctor, doctorPhone, child }) {
  const list = [
    ...relatives.map(({ name, relationship, phone }) => ({ name, phone, detail: relationship })),
    ...(hospital || hospitalPhone
      ? [{ name: hospital ?? 'Hospital', phone: hospitalPhone, detail: 'Preferred hospital' }]
      : []),
    ...(doctor || doctorPhone
      ? [{ name: doctor ?? 'Doctor', phone: doctorPhone, detail: 'Doctor' }]
      : []),
    ...(child?.doctors ?? []).map(({ name, phone, specialty, clinic }) => ({
      name,
      phone,
      detail: join(specialty ?? 'Doctor', clinic),
    })),
  ];
  return card(
    'Who to call',
    list.length
      ? contactList(list)
      : el(
          'p',
          { class: 'muted' },
          'Nobody yet. Add emergency contacts on the page of the person.',
        ),
  );
}

const MISSING = { children: "the child's health records", insurance: 'insurance' };

export async function renderEmergencyProfilePage(container, { user, id }) {
  const item = await emergency.get(id);
  const reload = () => renderEmergencyProfilePage(container, { user, id });
  const part = itemParts(emergency, item, {
    user,
    permission: 'emergency.manage',
    address: '#/emergency',
    reload,
    labels: ['No longer needed', 'Needed again'],
  });
  const { memberId, name, dateOfBirth, bloodGroup, checkedOn, cardProvider, cardNumber } = item;
  const manage = part.actions.length > 0;
  const confirmCurrent = async () => {
    try {
      const documentIds = item.documents.map((document) => document.id);
      await emergency.update(id, { ...item, documentIds, checkedOn: today() });
      toast('Saved.');
      await reload();
    } catch (error) {
      toastProblem(error);
    }
  };
  const button = (label, onclick) =>
    el('button', { type: 'button', class: 'secondary', onclick }, label);

  container.replaceChildren(
    pageHeader({
      back: ['#/emergency', 'Emergency'],
      title: name,
      lead: join(item.archived && 'No longer needed', 'Emergency information'),
      media: picture(user, item, true),
      actions: [
        ...part.actions.slice(0, 1),
        button('Print', () => window.print()),
        ...(manage && !item.archived && checkedOn < today()
          ? [button('Still correct', confirmCurrent)]
          : []),
        ...part.actions.slice(1),
      ],
    }),
    stats([
      {
        label: 'Blood group',
        value: bloodGroup ?? '–',
        detail: bloodGroup ? null : 'Not known',
      },
      {
        label: 'Age',
        value: dateOfBirth ? String(ageAt(dateOfBirth)) : '–',
        detail: dateOfBirth ? `born ${formatDate(dateOfBirth)}` : 'Not known',
      },
      {
        label: 'Checked',
        value: formatDate(checkedOn),
        detail: isOld(checkedOn) ? 'More than a year ago' : inDays(checkedOn),
        urgent: isOld(checkedOn),
      },
    ]),
    ...(item.missing.length
      ? [
          card(
            null,
            el(
              'p',
              { role: 'note' },
              el('span', { class: 'chip soon' }, 'Not complete'),
              ` You may not see ${item.missing.map((key) => MISSING[key]).join(' and ')}, so something may be left out here.`,
            ),
          ),
        ]
      : []),
    ...(item.instructions
      ? [card('What to do', el('p', { class: 'instructions' }, item.instructions))]
      : []),
    el(
      'div',
      { class: 'split' },
      el(
        'div',
        {},
        ...childCard(item),
        ...Object.entries(RECORDS).map(([key, kind]) => part.records(key, kind)),
      ),
      el(
        'div',
        {},
        callCard(item),
        ...(cardProvider || cardNumber || item.insurance.length
          ? [
              card(
                'Medical card and insurance',
                factList([
                  ['Medical card', cardProvider],
                  ['Card number', cardNumber],
                  ...item.insurance.map(
                    ({ id: policyId, plan, provider, policyNumber, agentPhone }) => [
                      join(provider, plan),
                      el(
                        'span',
                        {},
                        link(`#/insurance/${policyId}`, policyNumber ?? 'Policy'),
                        agentPhone ? `, agent ${agentPhone}` : '',
                      ),
                    ],
                  ),
                ]),
              ),
            ]
          : []),
        ...part.documents,
        ...(can(user, 'members.view')
          ? [
              el(
                'p',
                { class: 'links' },
                link(`#/members/${memberId}`, 'Blood group and emergency contacts'),
              ),
            ]
          : []),
      ),
    ),
  );
}

/* Form */

const text = (name, label, maxlength, more) => optionalField(name, label, { maxlength, ...more });
const phone = (name, label) => text(name, label, '30', { type: 'tel', inputmode: 'tel' });
const STEPS = [
  {
    title: 'Who helps',
    fields: [
      text('hospital', 'Preferred hospital', '150'),
      phone('hospitalPhone', 'Phone of the hospital'),
      text('doctor', 'Doctor', '150'),
      phone('doctorPhone', 'Phone of the doctor'),
      text('cardProvider', 'Medical card from', '150'),
      text('cardNumber', 'Number on the medical card', '60', { hint: 'Never a PIN.' }),
    ],
  },
  {
    title: 'What to do',
    fields: [
      optionalField('instructions', 'Instructions', {
        rows: '4',
        maxlength: '4000',
        hint: 'What someone else should know or do first.',
      }),
      {
        name: 'checkedOn',
        label: 'Checked on',
        type: 'date',
        hint: 'After a year the start page asks to check it again.',
      },
    ],
    choices: ['Documents'],
  },
];

export async function renderEmergencyEditPage(container, { user, id, memberId }) {
  const [item, everyone, documents] = await Promise.all([
    id ? emergency.get(id) : { documents: [], checkedOn: today() },
    id ? [] : listEmergencyPeople(),
    seesDocuments(user) ? listDocuments({ category: 'medical' }).then((d) => d.documents) : [],
  ]);
  const name = item.name ?? everyone.find((person) => person.memberId === memberId)?.name;
  editPage(container, {
    item,
    steps: STEPS,
    title: id ? 'Edit emergency information' : 'Add emergency information',
    lead: name && `For ${name}`,
    back: id ? `#/emergency/${id}` : '#/emergency',
    addTo: (editor) => {
      const papers = addDocumentChoice(editor, documents, item.documents);
      return () => ({ documentIds: papers() });
    },
    onSubmit: async (input) => {
      const values = { ...input, memberId: item.memberId ?? memberId };
      if (id) await emergency.update(id, { ...values, version: item.version });
      location.hash = `#/emergency/${id ?? (await emergency.create(values))}`;
    },
  });
}
