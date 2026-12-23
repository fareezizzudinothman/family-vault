import { form } from '../js/components/form.js';
import { lineChart } from '../js/components/line-chart.js';
import { settings } from '../js/core/settings.js';
import * as api from '../js/services/children.service.js';
import { listMedia, mediaUrl } from '../js/services/gallery.service.js';
import { listMembers } from '../js/services/members.service.js';
import { describeAge, monthsBetween, yearsBetween } from '../js/utils/age.js';
import { el } from '../js/utils/dom.js';
import { formatDate, formatMoney, today } from '../js/utils/format.js';
import { avatar } from './members.page.js';

const MEDICAL_KINDS = [
  ['checkup', 'Check-up'],
  ['illness', 'Illness'],
  ['hospital', 'Hospital stay'],
  ['test', 'Test result'],
  ['dental', 'Dental'],
  ['other', 'Other'],
];
const MILESTONE_KINDS = [
  ['first_words', 'First words'],
  ['first_steps', 'First steps'],
  ['first_tooth', 'First tooth'],
  ['learning', 'Learning'],
  ['social', 'Friends and family'],
  ['health', 'Body and health'],
  ['other', 'Other'],
];
const SEVERITIES = [
  ['', 'Not known'],
  ['mild', 'Mild'],
  ['moderate', 'Moderate'],
  ['severe', 'Severe'],
];

const nameOf = (options, value) => options.find(([key]) => key === value)?.[1];
const can = (user, permission) => user.permissions.includes(permission);
const join = (...parts) => parts.filter(Boolean).join(' · ');
const section = (title, ...content) =>
  el('section', { class: 'card' }, el('h2', {}, title), ...content);
const secondary = (label, onclick, description) =>
  el('button', { type: 'button', class: 'secondary', onclick, 'aria-label': description }, label);
const period = (from, to) =>
  join(from && `from ${formatDate(from)}`, to && `until ${formatDate(to)}`);
const contact = (scheme, value) =>
  el('a', { href: `${scheme}:${scheme === 'tel' ? value.replace(/[^\d+]/g, '') : value}` }, value);

const need = (name, label, more = {}) => ({ name, label, autocomplete: 'off', ...more });
const may = (name, label, more = {}) => need(name, label, { required: null, ...more });
const day = (name, label, more = {}) => may(name, label, { type: 'date', ...more });
const amount = (name, label, step) =>
  may(name, label, { type: 'number', step, min: '0', inputmode: 'decimal' });
const note = may('note', 'Notes', { rows: '2', maxlength: '2000' });

/**
 * How each kind of record is shown and edited. `lines(record, child)` gives the title and
 * the details below it; `warn(record)` a short warning. The kinds match the server's list.
 */
const KINDS = {
  growth: {
    title: 'Measurements',
    item: 'measurement',
    fields: [
      need('measuredOn', 'Date', { type: 'date' }),
      amount('heightCm', 'Height, in cm', '0.1'),
      amount('weightKg', 'Weight, in kg', '0.001'),
      amount('headCm', 'Around the head, in cm', '0.1'),
      note,
    ],
    lines: ({ measuredOn, heightCm, weightKg, headCm }, child) => [
      join(
        heightCm !== null && `${heightCm} cm`,
        weightKg !== null && `${weightKg} kg`,
        headCm !== null && `head ${headCm} cm`,
      ),
      dateAndAge(measuredOn, child),
    ],
  },
  vaccinations: {
    title: 'Vaccinations',
    item: 'vaccination',
    fields: [
      need('vaccine', 'Vaccine', { maxlength: '150' }),
      may('dose', 'Dose', { hint: 'For example "2nd dose".', maxlength: '60' }),
      day('dueOn', 'Due on'),
      day('givenOn', 'Given on', { hint: 'Leave empty until it has been given.' }),
      may('clinic', 'Clinic', { maxlength: '150' }),
      may('batch', 'Batch number', { maxlength: '60' }),
      note,
    ],
    lines: ({ vaccine, dose, dueOn, givenOn, clinic, batch }, child) => [
      join(vaccine, dose),
      join(
        givenOn ? `Given ${dateAndAge(givenOn, child)}` : `Due ${formatDate(dueOn)}`,
        clinic,
        batch && `batch ${batch}`,
      ),
    ],
    warn: ({ dueOn, givenOn }) => !givenOn && dueOn < today() && 'Overdue',
  },
  allergies: {
    title: 'Allergies',
    item: 'allergy',
    fields: [
      need('allergen', 'Allergic to', { maxlength: '150' }),
      may('severity', 'How severe', { options: SEVERITIES }),
      may('reaction', 'What happens', { maxlength: '500' }),
      day('noticedOn', 'First noticed'),
      note,
    ],
    lines: ({ allergen, severity, reaction, noticedOn }) => [
      allergen,
      join(
        severity && nameOf(SEVERITIES, severity),
        reaction,
        noticedOn && `since ${formatDate(noticedOn)}`,
      ),
    ],
    warn: ({ severity }) => severity === 'severe' && 'Severe',
  },
  medications: {
    title: 'Medicines',
    item: 'medicine',
    fields: [
      need('name', 'Medicine', { maxlength: '150' }),
      may('dosage', 'How much and how often', { maxlength: '200' }),
      may('prescribedBy', 'Prescribed by', { maxlength: '150' }),
      day('startedOn', 'Started on'),
      day('endedOn', 'Stopped on'),
      note,
    ],
    lines: ({ name, dosage, prescribedBy, startedOn, endedOn }) => [
      name,
      join(dosage, prescribedBy && `by ${prescribedBy}`, period(startedOn, endedOn)),
    ],
  },
  medicalRecords: {
    title: 'Medical records',
    item: 'medical record',
    fields: [
      need('kind', 'Kind', { options: MEDICAL_KINDS }),
      need('title', 'Title', { maxlength: '150' }),
      need('happenedOn', 'Date', { type: 'date' }),
      may('place', 'Clinic or hospital', { maxlength: '150' }),
      may('doctor', 'Doctor', { maxlength: '150' }),
      note,
    ],
    lines: ({ kind, title, happenedOn, place, doctor }, child) => [
      title,
      join(nameOf(MEDICAL_KINDS, kind), dateAndAge(happenedOn, child), place, doctor),
    ],
  },
  doctors: {
    title: 'Doctors',
    item: 'doctor',
    fields: [
      need('name', 'Name', { maxlength: '150' }),
      may('specialty', 'Specialty', { maxlength: '100' }),
      may('clinic', 'Clinic or hospital', { maxlength: '150' }),
      may('phone', 'Phone', { type: 'tel' }),
      note,
    ],
    lines: ({ name, specialty, clinic, phone }) => [
      name,
      join(specialty, clinic),
      ...(phone ? [contact('tel', phone)] : []),
    ],
  },
  schools: {
    title: 'Schools',
    item: 'school',
    fields: [
      need('school', 'School', { maxlength: '150' }),
      may('level', 'Year or class', { maxlength: '100' }),
      may('teacher', 'Teacher', { maxlength: '150' }),
      may('teacherPhone', "Teacher's phone", { type: 'tel' }),
      may('teacherEmail', "Teacher's email", { type: 'email' }),
      day('startedOn', 'Started on'),
      day('endedOn', 'Ended on'),
      note,
    ],
    lines: ({ school, level, teacher, teacherPhone, teacherEmail, startedOn, endedOn }) => [
      join(school, level),
      join(teacher, period(startedOn, endedOn)),
      ...(teacherPhone ? [contact('tel', teacherPhone)] : []),
      ...(teacherEmail ? [contact('mailto', teacherEmail)] : []),
    ],
  },
  fees: {
    title: 'School fees',
    item: 'fee',
    fields: [
      need('description', 'What for', { maxlength: '150' }),
      need('amount', 'Amount', { type: 'number', step: '0.01', min: '0', inputmode: 'decimal' }),
      day('dueOn', 'Due on'),
      day('paidOn', 'Paid on', { hint: 'Leave empty until it has been paid.' }),
      note,
    ],
    lines: ({ description, amount, dueOn, paidOn }) => [
      `${description}: ${formatMoney(amount)}`,
      paidOn ? `Paid ${formatDate(paidOn)}` : dueOn ? `Due ${formatDate(dueOn)}` : 'Not paid yet',
    ],
    warn: ({ dueOn, paidOn }) => !paidOn && dueOn && dueOn < today() && 'Overdue',
  },
  milestones: {
    title: 'Milestones',
    item: 'milestone',
    fields: [
      need('kind', 'Kind', { options: MILESTONE_KINDS }),
      need('title', 'What happened', { maxlength: '150' }),
      need('happenedOn', 'Date', { type: 'date' }),
      note,
    ],
    lines: ({ kind, title, happenedOn }, child) => [
      title,
      join(nameOf(MILESTONE_KINDS, kind), dateAndAge(happenedOn, child)),
    ],
    photo: true,
  },
};

const TABS = [
  ['', 'Overview', ['milestones']],
  ['growth', 'Growth', ['growth']],
  ['health', 'Health', ['allergies', 'vaccinations', 'medications', 'medicalRecords', 'doctors']],
  ['school', 'School', ['schools', 'fees']],
];

function dateAndAge(date, { dateOfBirth }) {
  return dateOfBirth ? `${formatDate(date)} (${describeAge(dateOfBirth, date)})` : formatDate(date);
}
const ageLine = ({ dateOfBirth }) =>
  dateOfBirth
    ? `Born ${formatDate(dateOfBirth)} · ${describeAge(dateOfBirth, today())} old`
    : 'Date of birth not given';

export async function renderChildrenPage(container, { user, archived = false }) {
  const children = await api.listChildren(archived);
  const mayAdd = can(user, 'children.manage') && can(user, 'members.view') && !archived;
  const known = new Set(children.map(({ id }) => id));
  const others = mayAdd ? (await listMembers()).filter(({ id }) => !known.has(id)) : [];
  // Youngest first, because a new child is what people usually add.
  others.sort((a, b) => (b.dateOfBirth ?? '').localeCompare(a.dateOfBirth ?? ''));

  const adding = others.length
    ? form({
        submitLabel: 'Add child',
        fields: [
          {
            name: 'memberId',
            label: 'Family member',
            options: others.map(({ id, fullName }) => [id, fullName]),
          },
        ],
        onSubmit: async ({ memberId }) => {
          await api.addChild(memberId);
          location.hash = `#/children/${memberId}`;
        },
      })
    : el('p', { class: 'muted' }, 'Everyone in the family list is already here.');

  container.replaceChildren(
    el('h1', {}, archived ? 'Archived children' : 'Children'),
    el('p', { class: 'lead' }, user.familyName),
    el(
      'section',
      { class: 'card' },
      children.length
        ? el(
            'ul',
            { class: 'list' },
            ...children.map((child) =>
              el(
                'li',
                { class: 'member' },
                avatar(child),
                el(
                  'div',
                  {},
                  el('a', { href: `#/children/${child.id}` }, child.fullName),
                  el('div', { class: 'muted' }, ageLine(child)),
                ),
              ),
            ),
          )
        : el('p', { class: 'muted' }, 'No children here.'),
    ),
    ...(mayAdd
      ? [
          section(
            'Add a child',
            adding,
            el(
              'p',
              { class: 'links' },
              ...(can(user, 'members.manage')
                ? [el('a', { href: '#/members/new' }, 'Someone not in the family list yet')]
                : []),
            ),
          ),
        ]
      : []),
    el(
      'p',
      { class: 'links' },
      archived
        ? el('a', { href: '#/children' }, 'Back to children')
        : el('a', { href: '#/children/archived' }, 'Archived'),
    ),
  );
}

export async function renderChildPage(container, { user, id, tab = '' }) {
  const child = await api.getChild(id);
  const manage = can(user, 'children.manage');
  const reload = () => renderChildPage(container, { user, id, tab });
  const tabs = TABS.filter(([, , kinds]) => kinds.some((kind) => child.records[kind]));
  const [, , kinds] = tabs.find(([key]) => key === tab) ?? TABS[0];

  const archive = async () => {
    const question = `Archive the records of ${child.fullName}? Nothing is deleted.`;
    if (!child.archived && !window.confirm(question)) return;
    try {
      await api.setChildArchived(id, !child.archived);
      await reload();
    } catch (error) {
      window.alert(error.message);
    }
  };

  container.replaceChildren(
    el('p', {}, el('a', { href: '#/children' }, 'All children')),
    el(
      'div',
      { class: 'member' },
      avatar(child, true),
      el('div', {}, el('h1', {}, child.fullName), el('div', { class: 'muted' }, ageLine(child))),
    ),
    ...(child.archived ? [el('p', { class: 'lead' }, 'These records are archived.')] : []),
    el(
      'nav',
      { class: 'tabs', 'aria-label': 'Records' },
      ...tabs.map(([key, label]) =>
        el(
          'a',
          {
            href: `#/children/${id}${key && `/${key}`}`,
            'aria-current': key === tab ? 'page' : null,
          },
          label,
        ),
      ),
    ),
    ...(tab === '' ? [birthSection(child, manage)] : []),
    ...(tab === 'growth' ? [growthCharts(child)] : []),
    ...(tab === 'health'
      ? [
          el(
            'p',
            { class: 'muted' },
            'For keeping records only. Ask a doctor about anything that worries you.',
          ),
        ]
      : []),
    ...kinds
      .filter((kind) => child.records[kind])
      .map((kind) => recordSection(kind, child, { user, manage, reload })),
    ...(tab === ''
      ? [
          el(
            'p',
            { class: 'actions' },
            ...(can(user, 'members.view')
              ? [el('a', { class: 'button-link', href: `#/members/${id}` }, 'Family profile')]
              : []),
            ...(manage ? [secondary(child.archived ? 'Restore' : 'Archive', archive)] : []),
          ),
        ]
      : []),
  );
}

function birthSection(child, manage) {
  const facts = [
    ['Date', child.dateOfBirth && join(formatDate(child.dateOfBirth), child.birthTime)],
    ['Place', child.birthPlace],
    ['Weight', child.birthWeightKg && `${child.birthWeightKg} kg`],
    ['Length', child.birthLengthCm && `${child.birthLengthCm} cm`],
    ['Around the head', child.birthHeadCm && `${child.birthHeadCm} cm`],
    ['Pregnancy', child.birthWeeks && `${child.birthWeeks} weeks`],
    ['Notes', child.notes],
  ].filter(([, value]) => value);
  return section(
    'Birth',
    facts.length
      ? el(
          'dl',
          { class: 'facts' },
          ...facts.flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, value)]),
        )
      : el('p', { class: 'muted' }, 'Nothing added yet.'),
    ...(manage
      ? [
          el(
            'p',
            {},
            el('a', { class: 'button-link', href: `#/children/${child.id}/edit` }, 'Edit birth'),
          ),
        ]
      : []),
  );
}

/** One chart per measurement, because they have different units. */
function growthCharts(child) {
  const { dateOfBirth } = child;
  if (!dateOfBirth) {
    return section(
      'Charts',
      el('p', { class: 'muted' }, 'Add the date of birth to the family profile to see charts.'),
    );
  }
  const measured = [
    {
      measuredOn: dateOfBirth,
      heightCm: child.birthLengthCm,
      weightKg: child.birthWeightKg,
      headCm: child.birthHeadCm,
    },
    ...child.records.growth.toReversed(),
  ];
  // Months are easier to read for the first two years.
  const inMonths = monthsBetween(dateOfBirth, measured.at(-1).measuredOn) < 24;
  const charts = [
    ['heightCm', 'Height, in cm', 'cm'],
    ['weightKg', 'Weight, in kg', 'kg'],
    ['headCm', 'Around the head, in cm', 'cm'],
  ].flatMap(([field, title, unit]) => {
    const points = measured
      .filter((entry) => entry[field] !== null)
      .map((entry) => ({
        x: yearsBetween(dateOfBirth, entry.measuredOn) * (inMonths ? 12 : 1),
        y: entry[field],
        label: `${entry[field]} ${unit} · ${dateAndAge(entry.measuredOn, child)}`,
      }));
    // A single dot shows no growth.
    return points.length < 2
      ? []
      : [
          lineChart({
            title,
            points,
            inMonths,
            xTitle: inMonths ? 'age in months' : 'age in years',
          }),
        ];
  });
  return section(
    'Charts',
    ...(charts.length
      ? charts
      : [el('p', { class: 'muted' }, 'Charts appear after two measurements.')]),
  );
}

function recordSection(kind, child, { user, manage, reload }) {
  const { title, item, lines, warn } = KINDS[kind];
  const records = child.records[kind];
  const adding = el('div');
  const add = secondary(`Add ${item}`, async () => {
    add.hidden = true;
    const close = () => {
      adding.replaceChildren();
      add.hidden = false;
    };
    adding.replaceChildren(await recordForm(kind, child, null, { user, reload, close }));
    adding.querySelector('input, select').focus();
  });

  const row = (record) => {
    const [heading, ...details] = lines(record, child);
    const warning = warn?.(record);
    const view = el('li', { class: 'row' });
    const edit = async () => {
      const close = () => view.replaceChildren(...content);
      view.replaceChildren(await recordForm(kind, child, record, { user, reload, close }));
    };
    const remove = async () => {
      if (!window.confirm(`Delete "${heading}"? This cannot be undone.`)) return;
      try {
        await api.deleteRecord(child.id, kind, record.id);
      } catch (error) {
        window.alert(error.message);
      }
      await reload();
    };
    const content = [
      el(
        'div',
        { class: 'record' },
        ...(record.mediaId
          ? [
              el(
                'a',
                { href: `#/gallery/${record.mediaId}`, 'aria-label': `Photo: ${heading}` },
                el('img', {
                  class: 'record-photo',
                  src: mediaUrl(record.mediaId, 'thumbnail'),
                  alt: '',
                  loading: 'lazy',
                }),
              ),
            ]
          : []),
        el(
          'div',
          {},
          el('strong', {}, heading),
          ...(warning ? [' ', el('span', { class: 'warn' }, warning)] : []),
          ...details.filter(Boolean).map((detail) => el('div', { class: 'muted' }, detail)),
          ...(record.note ? [el('div', { class: 'record-note' }, record.note)] : []),
        ),
      ),
      ...(manage
        ? [
            el(
              'div',
              { class: 'actions' },
              secondary('Edit', edit, `Edit ${heading}`),
              secondary('Delete', remove, `Delete ${heading}`),
            ),
          ]
        : []),
    ];
    view.append(...content);
    return view;
  };

  return section(
    title,
    records.length
      ? el('ul', { class: 'list' }, ...records.map(row))
      : el('p', { class: 'muted' }, 'Nothing added yet.'),
    ...(manage ? [adding, add] : []),
  );
}

async function recordForm(kind, child, record, { user, reload, close }) {
  const { fields, item, photo } = KINDS[kind];
  const choosePhoto =
    photo && settings.modules.gallery && can(user, 'gallery.view')
      ? await photoChoice(child, record?.mediaId)
      : null;
  const editor = form({
    submitLabel: record ? 'Save' : `Save ${item}`,
    fields: fields.map((field) => ({ ...field, value: record?.[field.name] })),
    onSubmit: async (values) => {
      const input = choosePhoto ? { ...values, mediaId: choosePhoto.read() } : values;
      if (record) {
        await api.updateRecord(child.id, kind, record.id, { ...input, version: record.version });
      } else {
        await api.addRecord(child.id, kind, input);
      }
      await reload();
    },
  });
  if (choosePhoto) editor.querySelector('.form-error').before(choosePhoto.element);
  return el('div', { class: 'record-form' }, editor, secondary('Cancel', close));
}

/** Offers photos in which this child is marked. */
async function photoChoice(child, current) {
  const { media } = await listMedia({ member: child.id, kind: 'photo' });
  // The current photo stays selectable even if the child is not marked in it.
  const ids = [...new Set([...(current ? [current] : []), ...media.map(({ id }) => id)])];
  const option = (value, content) => {
    const input = el('input', { type: 'radio', name: 'photo-choice', value });
    input.checked = value === (current ?? '');
    return el('label', { class: 'photo-option' }, input, content);
  };
  const element = el(
    'fieldset',
    { class: 'choices' },
    el('legend', {}, 'Photo'),
    ...(ids.length
      ? [
          option('', 'None'),
          ...ids.map((id, index) =>
            option(
              id,
              el('img', {
                src: mediaUrl(id, 'thumbnail'),
                alt: `Photo ${index + 1}`,
                loading: 'lazy',
              }),
            ),
          ),
        ]
      : [
          el(
            'p',
            { class: 'muted' },
            `To choose one, first mark ${child.fullName} in a photo under Photos.`,
          ),
        ]),
  );
  return { element, read: () => element.querySelector('input:checked')?.value ?? '' };
}

export async function renderChildEditPage(container, { id }) {
  const child = await api.getChild(id);
  const editor = form({
    submitLabel: 'Save',
    fields: [
      may('birthTime', 'Time of birth', { type: 'time' }),
      may('birthPlace', 'Hospital or place', { maxlength: '150' }),
      amount('birthWeightKg', 'Weight, in kg', '0.001'),
      amount('birthLengthCm', 'Length, in cm', '0.1'),
      amount('birthHeadCm', 'Around the head, in cm', '0.1'),
      amount('birthWeeks', 'Weeks of pregnancy', '1'),
      may('notes', 'Notes', { rows: '3', maxlength: '2000' }),
    ].map((field) => ({ ...field, value: child[field.name] })),
    onSubmit: async (values) => {
      await api.updateChild(id, { ...values, version: child.version });
      location.hash = `#/children/${id}`;
    },
  });
  container.replaceChildren(
    el('p', {}, el('a', { href: `#/children/${id}` }, 'Cancel')),
    el('h1', {}, `Birth of ${child.fullName}`),
    el('p', { class: 'muted' }, 'Name and date of birth are changed in the family profile.'),
    el('section', { class: 'card' }, editor),
  );
}
