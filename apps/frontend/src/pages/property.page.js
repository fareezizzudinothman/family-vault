import { card, stats } from '../js/components/cards/cards.js';
import { emptyState } from '../js/components/empty-state/empty-state.js';
import { factList, loanCard, loanPerMonth } from '../js/components/loan-card/loan-card.js';
import {
  addDocumentChoice,
  amount,
  buttonLink,
  day,
  editPage,
  itemParts,
  link,
  note,
  optionalField,
  seesDocuments,
} from '../js/components/owned-item/owned-item.js';
import { MAINTENANCE, phoneLink, VALUATIONS } from '../js/components/owned-item/value-records.js';
import { pageHeader } from '../js/components/page-header/page-header.js';
import { propertyCard } from '../js/components/property-card/property-card.js';
import { settings } from '../js/core/settings.js';
import { listDocuments } from '../js/services/documents.service.js';
import { getOverview } from '../js/services/insurance.service.js';
import { listMembers } from '../js/services/members.service.js';
import { assets, properties } from '../js/services/property.service.js';
import { el } from '../js/utils/dom.js';
import { BILLS, formatDate, formatMoney, inDays, today } from '../js/utils/format.js';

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
const FREQUENCIES = [
  ['monthly', 'Every month', 1],
  ['quarterly', 'Every 3 months', 3],
  ['half_yearly', 'Every 6 months', 6],
  ['yearly', 'Every year', 12],
];
const find = (options, value) => options.find(([key]) => key === value);
const nameOf = (options, value) => find(options, value)?.[1];
const can = (user, permission) => user.permissions.includes(permission);
const seesInsurance = (user) => can(user, 'insurance.view') && settings.modules.insurance;
const join = (...parts) => parts.filter(Boolean).join(' · ');
const wholeMoney = (value) => formatMoney(value, 0);
const sum = (list, value) => list.reduce((total, item) => total + Number(value(item) ?? 0), 0);
const isRent = ({ usage }) => ['rented_out', 'rented'].includes(usage);

const PROPERTY_RECORDS = {
  maintenance: MAINTENANCE,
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

export async function renderPropertyPage(container, { user, former = false }) {
  const shown = (await properties.list()).filter(({ archived }) => archived === former);
  const own = shown.filter(({ usage }) => usage !== 'rented');
  const rent = (usage) =>
    sum(
      shown.filter((property) => property.usage === usage),
      ({ rentMonthly }) => rentMonthly,
    );
  const mayAdd = can(user, 'property.manage') && !former;
  const nothing = !shown.length;

  container.replaceChildren(
    pageHeader({
      back: former ? ['#/property', 'Property'] : null,
      title: former ? 'Former property' : 'Property',
      lead: former ? null : 'Homes and land of the family.',
      actions: mayAdd ? [buttonLink('#/property/new', 'Add property')] : [],
    }),
    ...(nothing
      ? [
          emptyState({
            icon: 'property',
            title: former ? 'Nothing here' : 'No property yet',
            text: former
              ? null
              : 'Add a home or land to keep its papers, bills and value together.',
          }),
        ]
      : []),
    ...(nothing || former
      ? []
      : [
          stats([
            { label: 'Property value', value: sum(own, ({ value }) => value), show: wholeMoney },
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
    ...(former ? [] : [el('p', { class: 'links' }, link('#/property/former', 'Former property'))]),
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
  const [property, allAssets] = await Promise.all([
    properties.get(id),
    settings.modules.inventory ? assets.list() : [],
  ]);
  const reload = () => renderPropertyDetailPage(container, { user, id });
  const part = itemParts(properties, property, {
    user,
    permission: 'property.manage',
    address: '#/property',
    reload,
  });
  const inside = allAssets.filter((asset) => !asset.archived && asset.property?.id === id);

  container.replaceChildren(
    pageHeader({
      back: ['#/property', 'Property'],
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
                'Things here',
                el(
                  'ul',
                  { class: 'list' },
                  ...inside.map((asset) =>
                    el(
                      'li',
                      { class: 'row' },
                      link(`#/inventory/${asset.id}`, asset.name),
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
      const papers = addDocumentChoice(editor, documents, property.documents);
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
