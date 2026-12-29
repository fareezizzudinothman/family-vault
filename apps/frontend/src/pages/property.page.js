import { card, stats } from '../js/components/cards/cards.js';
import { dateChip } from '../js/components/due-list/due-list.js';
import { emptyState } from '../js/components/empty-state/empty-state.js';
import { form } from '../js/components/form.js';
import { factList, loanCard, loanPerMonth } from '../js/components/loan-card/loan-card.js';
import { confirmAction } from '../js/components/modal/modal.js';
import { pageHeader } from '../js/components/page-header/page-header.js';
import { addPeopleChoice } from '../js/components/people-choice.js';
import { photoLinks } from '../js/components/photo-links/photo-links.js';
import { cover, propertyCard } from '../js/components/property-card/property-card.js';
import { recordSection } from '../js/components/record-list.js';
import { toastProblem } from '../js/components/toast/toast.js';
import { wizard } from '../js/components/wizard/wizard.js';
import { settings } from '../js/core/settings.js';
import { listDocuments } from '../js/services/documents.service.js';
import { getOverview } from '../js/services/insurance.service.js';
import { listMembers } from '../js/services/members.service.js';
import { assets, properties } from '../js/services/property.service.js';
import { el } from '../js/utils/dom.js';
import { formatDate, formatMoney, inDays, today } from '../js/utils/format.js';

const TYPES = [
  ['house', 'House'],
  ['apartment', 'Apartment'],
  ['land', 'Land'],
  ['commercial', 'Shop or office'],
  ['other', 'Other'],
];
const USAGES = [
  ['home', 'We live here'],
  ['rented_out', 'Rented out'],
  ['rented', 'We rent it'],
  ['empty', 'Empty'],
  ['other', 'Other'],
];
const TENURES = [
  ['', 'Not given'],
  ['freehold', 'Freehold'],
  ['leasehold', 'Leasehold'],
];
export const BILLS = [
  ['electricity', 'Electricity'],
  ['water', 'Water'],
  ['gas', 'Gas'],
  ['internet', 'Internet and phone'],
  ['sewerage', 'Sewerage'],
  ['management', 'Management fee'],
  ['assessment', 'Assessment tax'],
  ['quit_rent', 'Quit rent'],
  ['other', 'Other'],
];
const FREQUENCIES = [
  ['monthly', 'Every month', 1],
  ['quarterly', 'Every 3 months', 3],
  ['half_yearly', 'Every 6 months', 6],
  ['yearly', 'Every year', 12],
];
const CATEGORIES = [
  ['jewellery', 'Jewellery'],
  ['electronics', 'Electronics'],
  ['appliance', 'Appliance'],
  ['furniture', 'Furniture'],
  ['collectible', 'Art or collectible'],
  ['equipment', 'Tools and equipment'],
  ['other', 'Other'],
];

const find = (options, value) => options.find(([key]) => key === value);
const nameOf = (options, value) => find(options, value)?.[1];
const can = (user, permission) => user.permissions.includes(permission);
const seesInsurance = (user) => can(user, 'insurance.view') && settings.modules.insurance;
const seesDocuments = (user) => can(user, 'documents.view') && settings.modules.documents;
const join = (...parts) => parts.filter(Boolean).join(' · ');
const wholeMoney = (value) => formatMoney(value, 0);
const sum = (list, value) => list.reduce((total, item) => total + Number(value(item) ?? 0), 0);
const link = (href, text) => el('a', { href }, text);
const buttonLink = (href, text) => el('a', { class: 'button-link', href }, text);
const phoneLink = (number) => link(`tel:${number.replace(/[^\d+]/g, '')}`, number);
const isRent = ({ usage }) => ['rented_out', 'rented'].includes(usage);

const optionalField = (name, label, more = {}) => ({
  name,
  label,
  required: null,
  autocomplete: 'off',
  ...more,
});
const amount = (name, label, more = {}) =>
  optionalField(name, label, {
    type: 'number',
    step: '0.01',
    min: '0',
    inputmode: 'decimal',
    ...more,
  });
const day = (name, label, more = {}) => optionalField(name, label, { type: 'date', ...more });
const note = optionalField('note', 'Notes', { rows: '2', maxlength: '2000' });
const VALUATIONS = {
  title: 'Valuations',
  item: 'valuation',
  fields: [
    { name: 'valuedOn', label: 'Date', type: 'date' },
    amount('amount', 'Value', { required: '' }),
    optionalField('source', 'By whom, or how', { maxlength: '150' }),
    note,
  ],
  lines: ({ valuedOn, amount: value, source }) => [
    formatMoney(value),
    join(formatDate(valuedOn), source),
  ],
};
const PROPERTY_RECORDS = {
  maintenance: {
    title: 'Maintenance',
    item: 'work',
    fields: [
      { name: 'title', label: 'What was done', maxlength: '150' },
      { name: 'doneOn', label: 'Done on', type: 'date' },
      amount('cost', 'Cost'),
      optionalField('contractor', 'By whom', { maxlength: '150' }),
      optionalField('phone', 'Their phone', { type: 'tel' }),
      note,
    ],
    lines: ({ title, doneOn, cost, contractor, phone }) => [
      title,
      join(formatDate(doneOn), cost !== null && formatMoney(cost), contractor),
      phone && phoneLink(phone),
    ],
  },
  utilities: {
    title: 'Bills and utilities',
    item: 'bill',
    fields: [
      { name: 'kind', label: 'Kind', options: BILLS },
      optionalField('provider', 'Company', { maxlength: '150' }),
      optionalField('accountNumber', 'Account number', { maxlength: '60' }),
      amount('amount', 'Usual amount'),
      { name: 'frequency', label: 'Paid', options: FREQUENCIES },
      day('dueOn', 'Next payment on', {
        hint: 'Shown on the start page. Change it after paying.',
      }),
      note,
    ],
    lines: ({ kind, provider, accountNumber, amount: usual, frequency, dueOn }) => [
      nameOf(BILLS, kind),
      join(provider, accountNumber),
      join(
        usual !== null && formatMoney(usual),
        nameOf(FREQUENCIES, frequency).toLowerCase(),
        dueOn && `next on ${formatDate(dueOn)}`,
      ),
    ],
    warn: ({ dueOn }) => dueOn && dueOn < today() && 'Overdue',
  },
  valuations: VALUATIONS,
};

const usageChip = ({ usage, archived }) =>
  el('span', { class: 'chip' }, archived ? 'Former' : nameOf(USAGES, usage));

/** Both kinds of things use the same buttons, records and photos. */
function parts(service, item, { user, address, reload }) {
  const manage = can(user, 'property.manage');
  const archive = async () => {
    const question = `Move "${item.name}" to the former ones? Nothing is deleted.`;
    if (!item.archived && !(await confirmAction(question, 'Move'))) return;
    try {
      await service.setArchived(item.id, !item.archived);
      await reload();
    } catch (error) {
      toastProblem(error);
    }
  };
  return {
    actions: manage
      ? [
          buttonLink(`${address}/${item.id}/edit`, 'Edit'),
          el(
            'button',
            { type: 'button', class: 'secondary', onclick: archive },
            item.archived ? 'We have it again' : 'No longer ours',
          ),
        ]
      : [],
    records: (name, kind) =>
      recordSection({
        kind,
        records: item.records[name],
        manage,
        reload,
        onAdd: (values) => service.addRecord(item.id, name, values),
        onSave: (record, values) => service.updateRecord(item.id, name, record.id, values),
        onDelete: (record) => service.deleteRecord(item.id, name, record.id),
      }),
    photos: photoLinks({
      user,
      photos: item.photos,
      manage,
      onSave: async (ids) => {
        await service.setPhotos(item.id, ids);
        await reload();
      },
    }),
    documents: seesDocuments(user)
      ? [
          card(
            'Documents',
            item.documents.length
              ? el(
                  'ul',
                  { class: 'list' },
                  ...item.documents.map(({ id, title }) =>
                    el('li', {}, link(`#/documents/${id}`, title)),
                  ),
                )
              : el('p', { class: 'muted' }, 'None linked yet. Choose them under Edit.'),
          ),
        ]
      : [],
  };
}

function assetTable(items) {
  const cell = (label, content, className) =>
    el('td', { 'data-label': label, class: className }, ...(content ? [content] : []));
  const heads = ['Name', 'Kind', 'Owner', 'Where', 'Value', 'Warranty'];
  return el(
    'table',
    { class: 'table assets' },
    el(
      'thead',
      {},
      el(
        'tr',
        {},
        ...heads.map((name) =>
          el('th', { scope: 'col', class: name === 'Value' ? 'number' : null }, name),
        ),
      ),
    ),
    el(
      'tbody',
      {},
      ...items.map((asset) =>
        el(
          'tr',
          {},
          el(
            'td',
            {},
            el(
              'div',
              { class: 'asset-name' },
              cover(asset.coverId, 'asset'),
              link(`#/property/assets/${asset.id}`, asset.name),
            ),
          ),
          cell('Kind', nameOf(CATEGORIES, asset.category)),
          cell('Owner', asset.owner?.name),
          cell('Where', join(asset.property?.name, asset.place)),
          cell('Value', asset.value === null ? null : wholeMoney(asset.value), 'number'),
          cell('Warranty', warrantyChip(asset)),
        ),
      ),
    ),
  );
}

/** An ended warranty needs no action, so it is grey and not red. */
function warrantyChip({ warrantyUntil }) {
  if (!warrantyUntil) return null;
  return warrantyUntil < today() ? el('span', { class: 'chip' }, 'Ended') : dateChip(warrantyUntil);
}

export async function renderPropertyPage(container, { user, former = false }) {
  const [allProperties, allAssets] = await Promise.all([properties.list(), assets.list()]);
  const shown = allProperties.filter(({ archived }) => archived === former);
  const things = allAssets.filter(({ archived }) => archived === former);
  const own = shown.filter(({ usage }) => usage !== 'rented');
  const rent = (usage) =>
    sum(
      shown.filter((property) => property.usage === usage),
      ({ rentMonthly }) => rentMonthly,
    );
  const mayAdd = can(user, 'property.manage') && !former;
  const nothing = !shown.length && !things.length;

  container.replaceChildren(
    pageHeader({
      back: former ? ['#/property', 'Property and assets'] : null,
      title: former ? 'Former property and assets' : 'Property and assets',
      lead: former ? null : 'Homes, land and valuable things of the family.',
      actions: mayAdd
        ? [
            buttonLink('#/property/new', 'Add property'),
            buttonLink('#/property/assets/new', 'Add asset'),
          ]
        : [],
    }),
    ...(nothing
      ? [
          emptyState({
            icon: 'property',
            title: former ? 'Nothing here' : 'No property or assets yet',
            text: former ? null : 'Add a home or something valuable to keep its papers and value.',
          }),
        ]
      : []),
    ...(nothing || former
      ? []
      : [
          stats([
            { label: 'Property value', value: sum(own, ({ value }) => value), show: wholeMoney },
            { label: 'Asset value', value: sum(things, ({ value }) => value), show: wholeMoney },
            { label: 'Loans per month', value: sum(own, loanPerMonth), show: wholeMoney },
            { label: 'Rent received', value: rent('rented_out'), show: wholeMoney },
            ...(rent('rented')
              ? [{ label: 'Rent paid', value: rent('rented'), show: wholeMoney }]
              : []),
          ]),
        ]),
    ...(shown.length
      ? [
          el(
            'ul',
            { class: 'properties' },
            ...shown.map((property) =>
              propertyCard({
                href: `#/property/${property.id}`,
                coverId: property.coverId,
                title: property.name,
                details: property.address,
                figure:
                  property.usage === 'rented' || property.value === null
                    ? null
                    : wholeMoney(property.value),
                chips: [
                  el('span', { class: 'chip' }, nameOf(TYPES, property.type)),
                  usageChip(property),
                ],
              }),
            ),
          ),
        ]
      : []),
    ...(things.length ? [card('Assets', assetTable(things))] : []),
    ...(former
      ? []
      : [el('p', { class: 'links' }, link('#/property/former', 'Former property and assets'))]),
  );
}

function propertyFigures(property) {
  const { value, valuedOn, purchasePrice, records } = property;
  const gain = value !== null && purchasePrice !== null && value - purchasePrice;
  const perMonth = sum(
    records.utilities,
    (bill) => bill.amount / find(FREQUENCIES, bill.frequency)[2],
  );
  const since = today(-365);
  const recent = records.maintenance.filter(({ doneOn }) => doneOn > since);
  return stats([
    ...(property.usage === 'rented'
      ? []
      : [
          {
            label: 'Value',
            value: value === null ? '–' : wholeMoney(value),
            detail: valuedOn
              ? join(
                  formatDate(valuedOn),
                  gain && `${wholeMoney(Math.abs(gain))} ${gain > 0 ? 'more' : 'less'} than paid`,
                )
              : value === null
                ? 'Add a valuation'
                : 'price paid',
          },
          { label: 'Loan per month', value: loanPerMonth(property), show: wholeMoney },
        ]),
    ...(isRent(property)
      ? [
          {
            label: property.usage === 'rented' ? 'Rent paid' : 'Rent received',
            value: Number(property.rentMonthly ?? 0),
            show: wholeMoney,
            detail: 'every month',
          },
        ]
      : []),
    { label: 'Bills per month', value: perMonth, show: wholeMoney, detail: 'on average' },
    {
      label: 'Maintenance',
      value: sum(recent, ({ cost }) => cost),
      show: wholeMoney,
      detail: 'in 12 months',
    },
  ]);
}

function rentCard(property) {
  if (!isRent(property)) return [];
  const { rentMonthly, rentContact, rentPhone, rentStartsOn, rentEndsOn, usage } = property;
  return [
    card(
      'Rent',
      factList([
        [usage === 'rented' ? 'Landlord' : 'Tenant', rentContact],
        ['Phone', rentPhone && phoneLink(rentPhone)],
        ['Every month', rentMonthly !== null && formatMoney(rentMonthly)],
        ['Since', rentStartsOn && formatDate(rentStartsOn)],
        ['Contract until', rentEndsOn && `${formatDate(rentEndsOn)}, ${inDays(rentEndsOn)}`],
      ]),
    ),
  ];
}

export async function renderPropertyDetailPage(container, { user, id }) {
  const [property, allAssets] = await Promise.all([properties.get(id), assets.list()]);
  const reload = () => renderPropertyDetailPage(container, { user, id });
  const part = parts(properties, property, { user, address: '#/property', reload });
  const inside = allAssets.filter((asset) => !asset.archived && asset.property?.id === id);

  container.replaceChildren(
    pageHeader({
      back: ['#/property', 'Property and assets'],
      title: property.name,
      lead: property.address,
      chips: el(
        'p',
        { class: 'chips' },
        el('span', { class: 'chip' }, nameOf(TYPES, property.type)),
        usageChip(property),
      ),
      actions: part.actions,
    }),
    propertyFigures(property),
    el(
      'div',
      { class: 'split' },
      el(
        'div',
        {},
        ...part.photos,
        ...Object.entries(PROPERTY_RECORDS).map(([name, kind]) => part.records(name, kind)),
      ),
      el(
        'div',
        {},
        card(
          'Property',
          factList([
            ['Size', property.size],
            [
              'Owners',
              property.owners
                .map(({ name, share }) => (share === null ? name : `${name} (${share}%)`))
                .join(', '),
            ],
            ['Tenure', property.tenure && nameOf(TENURES, property.tenure)],
            ['Lease until', property.leaseEndsOn && formatDate(property.leaseEndsOn)],
            ['Title number', property.titleNumber],
            ['Bought', property.purchasedOn && formatDate(property.purchasedOn)],
            ['Price', property.purchasePrice !== null && formatMoney(property.purchasePrice)],
            [
              'Insurance',
              property.policy && link(`#/insurance/${property.policy.id}`, property.policy.title),
            ],
            ['Notes', property.notes],
          ]),
        ),
        ...rentCard(property),
        ...loanCard(property),
        ...(inside.length
          ? [
              card(
                'Assets here',
                el(
                  'ul',
                  { class: 'list' },
                  ...inside.map((asset) =>
                    el(
                      'li',
                      { class: 'row' },
                      link(`#/property/assets/${asset.id}`, asset.name),
                      el('span', { class: 'muted' }, asset.place ?? ''),
                    ),
                  ),
                ),
              ),
            ]
          : []),
        ...part.documents,
      ),
    ),
  );
}

export async function renderAssetPage(container, { user, id }) {
  const asset = await assets.get(id);
  const reload = () => renderAssetPage(container, { user, id });
  const part = parts(assets, asset, { user, address: '#/property/assets', reload });
  const { warrantyUntil } = asset;
  const ended = warrantyUntil && warrantyUntil < today();

  container.replaceChildren(
    pageHeader({
      back: ['#/property', 'Property and assets'],
      title: asset.name,
      lead: join(asset.brand, asset.model),
      chips: el(
        'p',
        { class: 'chips' },
        el('span', { class: 'chip' }, nameOf(CATEGORIES, asset.category)),
        ...(asset.archived ? [el('span', { class: 'chip' }, 'Former')] : []),
      ),
      actions: part.actions,
    }),
    stats([
      {
        label: 'Value',
        value: asset.value === null ? '–' : wholeMoney(asset.value),
        detail: asset.valuedOn ? formatDate(asset.valuedOn) : asset.value !== null && 'price paid',
      },
      {
        label: 'Warranty until',
        value: warrantyUntil ? formatDate(warrantyUntil) : '–',
        detail: warrantyUntil ? (ended ? 'Ended' : inDays(warrantyUntil)) : 'Not recorded',
      },
      { label: 'Owner', value: asset.owner?.name ?? '–' },
      { label: 'Where', value: join(asset.property?.name, asset.place) || '–' },
    ]),
    el(
      'div',
      { class: 'split' },
      el('div', {}, ...part.photos, part.records('valuations', VALUATIONS)),
      el(
        'div',
        {},
        card(
          'Details',
          factList([
            ['Serial number', asset.serialNumber],
            ['Bought', asset.purchasedOn && formatDate(asset.purchasedOn)],
            ['Price', asset.purchasePrice !== null && formatMoney(asset.purchasePrice)],
            ['Seller', asset.seller],
            ['Warranty contact', asset.warrantyContact],
            [
              'Property',
              asset.property && link(`#/property/${asset.property.id}`, asset.property.name),
            ],
            ['Notes', asset.notes],
          ]),
        ),
        ...part.documents,
      ),
    ),
  );
}

/** Check boxes for the owners, each with a share. Returns a function that reads them. */
function addOwnerChoice(editor, members, chosen) {
  const listed = new Set(members.map(({ id }) => id));
  const people = [
    ...members.map(({ id, fullName }) => ({ id, name: fullName })),
    ...chosen.filter(({ id }) => !listed.has(id)),
  ];
  if (!people.length) return () => [];
  const rows = people.map(({ id, name }) => {
    const current = chosen.find((owner) => owner.id === id);
    const box = el('input', { type: 'checkbox', value: id });
    const share = el('input', {
      type: 'number',
      min: '0.01',
      max: '100',
      step: '0.01',
      placeholder: '%',
      'aria-label': `Share of ${name}, in percent`,
    });
    box.checked = Boolean(current);
    share.value = current?.share ?? '';
    share.disabled = !box.checked;
    box.addEventListener('change', () => (share.disabled = !box.checked));
    return {
      id,
      box,
      share,
      row: el('div', { class: 'owner-row' }, el('label', {}, box, name), share),
    };
  });
  editor
    .querySelector('.form-error')
    .before(
      el(
        'fieldset',
        { class: 'choices' },
        el('legend', {}, 'Owners'),
        ...rows.map(({ row }) => row),
      ),
    );
  return () =>
    rows
      .filter(({ box }) => box.checked)
      .map(({ id, share }) => ({ memberId: id, share: share.value }));
}

const named = ({ id, title }) => ({ id, fullName: title, name: title });

/** Draws the form, in steps when something new is added. */
function editPage(container, { item, steps, title, back, addTo, onSubmit }) {
  const editor = form({
    submitLabel: item.id ? 'Save' : title,
    fields: steps
      .flatMap(({ fields }) => fields)
      .map((field) => ({ value: item[field.name], ...field })),
    onSubmit: (values) => onSubmit({ ...values, ...read() }),
  });
  const read = addTo(editor);
  if (!item.id) {
    wizard(
      editor,
      steps.map((step) => ({ ...step, fields: step.fields.map(({ name }) => name) })),
    );
  }
  container.replaceChildren(pageHeader({ back: [back, 'Cancel'], title }), card(null, editor));
}

export async function renderPropertyEditPage(container, { user, id }) {
  const [property, members, policies, documents] = await Promise.all([
    id ? properties.get(id) : { owners: [], documents: [] },
    can(user, 'members.view') ? listMembers() : [],
    seesInsurance(user) ? getOverview().then((overview) => overview.policies) : [],
    seesDocuments(user) ? listDocuments({ category: 'property' }).then((d) => d.documents) : [],
  ]);
  const covers = new Map([
    ...(property.policy ? [[property.policy.id, property.policy.title]] : []),
    ...policies
      .filter(({ category, archived }) => category === 'home' && !archived)
      .map((policy) => [policy.id, join(policy.plan ?? policy.provider, policy.policyNumber)]),
  ]);
  const steps = [
    {
      title: 'Property',
      fields: [
        { name: 'name', label: 'Name', maxlength: '100', hint: 'For example "Shah Alam house".' },
        { name: 'type', label: 'Type', options: TYPES },
        { name: 'usage', label: 'Used for', options: USAGES },
        optionalField('size', 'Size', { maxlength: '60', hint: 'For example 1,400 sq ft.' }),
        optionalField('address', 'Address', { rows: '2', maxlength: '500' }),
      ],
    },
    {
      title: 'Ownership',
      fields: [
        optionalField('tenure', 'Tenure', { options: TENURES }),
        day('leaseEndsOn', 'Lease ends on', { hint: 'For leasehold.' }),
        optionalField('titleNumber', 'Title number', { maxlength: '60' }),
        ...(seesInsurance(user)
          ? [
              optionalField('policyId', 'Insurance policy', {
                value: property.policy?.id,
                options: [['', 'None'], ...covers],
                hint: 'Home policies from the Insurance page.',
              }),
            ]
          : []),
        day('purchasedOn', 'Bought on'),
        amount('purchasePrice', 'Price'),
      ],
      choices: ['Owners'],
    },
    {
      title: 'Rent',
      fields: [
        amount('rentMonthly', 'Rent every month', { hint: 'Only if it is rented.' }),
        optionalField('rentContact', 'Tenant or landlord', { maxlength: '150' }),
        optionalField('rentPhone', 'Their phone', { type: 'tel' }),
        day('rentStartsOn', 'Rented since'),
        day('rentEndsOn', 'Contract until'),
      ],
    },
    {
      title: 'Loan and papers',
      fields: [
        optionalField('loanLender', 'Bank', { maxlength: '150' }),
        optionalField('loanReference', 'Loan reference', {
          maxlength: '60',
          hint: 'Never a PIN or a password.',
        }),
        amount('loanAmount', 'Loan amount'),
        amount('loanMonthly', 'Payment every month'),
        day('loanStartsOn', 'Loan started on'),
        day('loanEndsOn', 'Loan ends on'),
        optionalField('notes', 'Notes', { rows: '3', maxlength: '2000' }),
      ],
      choices: ['Documents'],
    },
  ];
  editPage(container, {
    item: property,
    steps,
    title: id ? 'Edit property' : 'Add property',
    back: `#/property${id ? `/${id}` : ''}`,
    addTo: (editor) => {
      const owners = addOwnerChoice(editor, members, property.owners);
      const papers = addPeopleChoice(
        editor,
        documents.map(named),
        property.documents.map(named),
        'Documents',
      );
      return () => ({ owners: owners(), documentIds: papers() });
    },
    onSubmit: async (input) => {
      if (sum(input.owners, ({ share }) => share) > 100.001) {
        throw new Error('The shares of the owners add up to more than 100%.');
      }
      if (id) await properties.update(id, { ...input, version: property.version });
      location.hash = `#/property/${id ?? (await properties.create(input))}`;
    },
  });
}

export async function renderAssetEditPage(container, { user, id }) {
  const [asset, members, homes, documents] = await Promise.all([
    id ? assets.get(id) : { documents: [] },
    can(user, 'members.view') ? listMembers() : [],
    properties.list(),
    seesDocuments(user) ? listDocuments({}).then((page) => page.documents) : [],
  ]);
  // What is chosen now stays selectable, even if the lists no longer offer it.
  const choice = (current, others) => [
    ['', 'Not given'],
    ...new Map([...(current ? [[current.id, current.name]] : []), ...others]),
  ];
  const steps = [
    {
      title: 'Asset',
      fields: [
        { name: 'name', label: 'Name', maxlength: '100', hint: 'For example "Wedding ring".' },
        { name: 'category', label: 'Kind', options: CATEGORIES },
        optionalField('brand', 'Brand', { maxlength: '60' }),
        optionalField('model', 'Model', { maxlength: '80' }),
        optionalField('serialNumber', 'Serial number', { maxlength: '80' }),
        optionalField('ownerId', 'Owner', {
          value: asset.owner?.id,
          options: choice(
            asset.owner,
            members.map((member) => [member.id, member.fullName]),
          ),
        }),
        optionalField('propertyId', 'Property', {
          value: asset.property?.id,
          options: choice(
            asset.property,
            homes.filter(({ archived }) => !archived).map((home) => [home.id, home.name]),
          ),
        }),
        optionalField('place', 'Place', { maxlength: '150', hint: 'For example "Living room".' }),
      ],
    },
    {
      title: 'Purchase and warranty',
      fields: [
        day('purchasedOn', 'Bought on'),
        amount('purchasePrice', 'Price'),
        optionalField('seller', 'Seller', { maxlength: '150' }),
        day('warrantyUntil', 'Warranty until'),
        optionalField('warrantyContact', 'Warranty contact', { maxlength: '200' }),
        optionalField('notes', 'Notes', { rows: '3', maxlength: '2000' }),
      ],
      choices: ['Documents'],
    },
  ];
  editPage(container, {
    item: asset,
    steps,
    title: id ? 'Edit asset' : 'Add asset',
    back: id ? `#/property/assets/${id}` : '#/property',
    addTo: (editor) => {
      const papers = addPeopleChoice(
        editor,
        documents.map(named),
        asset.documents.map(named),
        'Documents',
      );
      return () => ({ documentIds: papers() });
    },
    onSubmit: async (input) => {
      if (id) await assets.update(id, { ...input, version: asset.version });
      location.hash = `#/property/assets/${id ?? (await assets.create(input))}`;
    },
  });
}
