import { balanceSheet } from '../js/components/balance-sheet/balance-sheet.js';
import { card, stats } from '../js/components/cards/cards.js';
import { lineChart } from '../js/components/charts/line-chart.js';
import { emptyState } from '../js/components/empty-state/empty-state.js';
import { factList } from '../js/components/loan-card/loan-card.js';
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
import { pageHeader } from '../js/components/page-header/page-header.js';
import { listDocuments } from '../js/services/documents.service.js';
import { commitments, getFinances, loans, savings } from '../js/services/finances.service.js';
import { listMembers } from '../js/services/members.service.js';
import { el } from '../js/utils/dom.js';
import { addMonths, formatDate, formatMoney, inDays, today } from '../js/utils/format.js';

const SAVING_KINDS = [
  ['savings', 'Savings account'],
  ['fixed_deposit', 'Fixed deposit'],
  ['investment', 'Investment'],
  ['retirement', 'Retirement fund'],
  ['gold', 'Gold'],
  ['cash', 'Cash'],
  ['other', 'Other'],
];
const LOAN_KINDS = [
  ['personal', 'Personal loan'],
  ['education', 'Education loan'],
  ['housing', 'Housing loan'],
  ['vehicle', 'Vehicle loan'],
  ['other', 'Other'],
];
const COMMITMENT_KINDS = [
  ['household', 'Household'],
  ['school', 'School and courses'],
  ['childcare', 'Childcare'],
  ['support', 'Support for family'],
  ['phone', 'Phone and internet'],
  ['transport', 'Transport'],
  ['savings', 'Regular saving'],
  ['donation', 'Donation'],
  ['other', 'Other'],
];
const FREQUENCIES = [
  ['monthly', 'Every month', 1],
  ['quarterly', 'Every 3 months', 3],
  ['half_yearly', 'Every 6 months', 6],
  ['yearly', 'Every year', 12],
];

const find = (options, value) => options.find(([key]) => key === value);
const nameOf = (options, value) => find(options, value)?.[1];
const wholeMoney = (value) => formatMoney(value, 0);
const join = (...parts) => parts.filter(Boolean).join(' · ');
const sum = (list) => list.reduce((total, { amount: value }) => total + value, 0);
const chip = (text) => el('span', { class: 'chip' }, text);

/* Overview */

const ADDRESSES = {
  saving: '#/finances/savings/',
  loan: '#/finances/loans/',
  commitment: '#/finances/commitments/',
  property: '#/property/',
  asset: '#/inventory/',
  subscription: '#/subscriptions/',
  vehicle: '#/vehicles/',
  policy: '#/insurance/',
};
const line = (item, remark) => ({
  href: ADDRESSES[item.source] + item.id,
  name: item.name,
  note: remark,
  amount: item.amount,
});
/** Puts lines into groups by their kind: [title, kinds]. */
const grouped = (items, groups, remark) =>
  groups.map(([title, ...kinds]) => ({
    title,
    lines: items
      .filter(({ kind }) => kinds.includes(kind))
      .map((item) => line(item, remark?.(item))),
  }));

const ASSET_GROUPS = [
  ['Savings and cash', 'savings', 'fixed_deposit', 'cash'],
  ['Investments', 'investment', 'other'],
  ['Retirement funds', 'retirement'],
  ['Gold', 'gold'],
  ['Property', 'property'],
  ['Vehicles', 'vehicle'],
  ['Valuables', 'asset'],
];
const LOAN_GROUPS = [
  ['Housing loans', 'housing'],
  ['Vehicle loans', 'vehicle'],
  ['Personal loans', 'personal'],
  ['Education loans', 'education'],
  ['Other loans', 'other'],
];
const MONTHLY_GROUPS = [
  ['Loans', 'loan'],
  ['Rent and bills of the home', 'rent', 'bills'],
  ['Insurance', 'insurance'],
  ['Subscriptions', 'subscription'],
];
const assetRemark = ({ source, estimated, amount: value }) =>
  estimated && value !== null ? (source === 'saving' ? 'paid in' : 'price paid') : null;

export async function renderFinancesPage(container, { user }) {
  const { assets, liabilities, monthly, totals, missing, former } = await getFinances();
  const mayAdd = user.permissions.includes('finances.manage');
  const nothing = !assets.length && !liabilities.length && !monthly.length;

  container.replaceChildren(
    pageHeader({
      title: 'Finances',
      lead: 'What the family owns, owes and pays every month.',
      actions: mayAdd
        ? [
            buttonLink('#/finances/savings/new', 'Add savings'),
            buttonLink('#/finances/loans/new', 'Add loan'),
            buttonLink('#/finances/commitments/new', 'Add commitment'),
          ]
        : [],
    }),
    ...(nothing
      ? [
          emptyState({
            icon: 'wallet',
            title: 'Nothing here yet',
            text: 'Add savings, a loan or something you pay regularly. Property, vehicles and insurance are counted by themselves.',
          }),
        ]
      : [
          stats([
            { label: 'Net worth', value: totals.netWorth, show: wholeMoney },
            { label: 'We own', value: totals.assets, show: wholeMoney },
            { label: 'We owe', value: totals.liabilities, show: wholeMoney },
            { label: 'Every month', value: totals.monthly, show: wholeMoney },
          ]),
          el(
            'div',
            { class: 'balances' },
            balanceSheet({
              title: 'What we own',
              total: totals.assets,
              groups: grouped(assets, ASSET_GROUPS, assetRemark),
              empty: 'Nothing added yet.',
            }),
            balanceSheet({
              title: 'What we owe',
              total: totals.liabilities,
              groups: grouped(liabilities, LOAN_GROUPS, ({ estimated, amount: value }) =>
                estimated && value !== null ? 'estimate' : null,
              ),
              empty: 'No loans. Everything belongs to the family.',
            }),
          ),
          balanceSheet({
            title: 'Every month',
            total: totals.monthly,
            groups: [
              ...grouped(
                monthly.filter(({ source }) => source !== 'commitment'),
                MONTHLY_GROUPS,
                ({ kind }) => (kind === 'rent' ? 'rent' : kind === 'bills' ? 'bills' : null),
              ),
              {
                title: 'Other commitments',
                lines: monthly
                  .filter(({ source }) => source === 'commitment')
                  .map((item) => line(item, nameOf(COMMITMENT_KINDS, item.kind).toLowerCase())),
              },
            ],
            empty: 'No regular payments added yet.',
            wide: true,
          }),
        ]),
    ...(missing.length
      ? [
          el(
            'p',
            { class: 'muted' },
            `Not counted, because you may not see it: ${missing.join(', ')}.`,
          ),
        ]
      : []),
    ...(former
      ? [
          el(
            'p',
            { class: 'links' },
            link('#/finances/former', 'Former savings, loans and commitments'),
          ),
        ]
      : []),
  );
}

export async function renderFormerFinancesPage(container) {
  const lists = await Promise.all([savings.list(), loans.list(), commitments.list()]);
  const parts = [
    ['Savings and investments', 'savings', SAVING_KINDS],
    ['Loans', 'loans', LOAN_KINDS],
    ['Commitments', 'commitments', COMMITMENT_KINDS],
  ]
    .map((part, index) => [...part, lists[index].filter(({ archived }) => archived)])
    .filter(([, , , items]) => items.length);
  container.replaceChildren(
    pageHeader({
      back: ['#/finances', 'Finances'],
      title: 'Former savings, loans and commitments',
    }),
    ...(parts.length
      ? parts.map(([title, kind, names, items]) =>
          card(
            title,
            el(
              'ul',
              { class: 'list' },
              ...items.map((item) =>
                el(
                  'li',
                  { class: 'row' },
                  link(`#/finances/${kind}/${item.id}`, item.name),
                  el('span', { class: 'muted' }, nameOf(names, item.kind)),
                ),
              ),
            ),
          ),
        )
      : [emptyState({ icon: 'wallet', title: 'Nothing here' })]),
  );
}

/* One of them */

const compactMoney = new Intl.NumberFormat(undefined, {
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** The balance over time, once there are two different days. */
function balanceChart(balances) {
  const oldestFirst = balances.toReversed();
  const [first, last] = [oldestFirst[0]?.notedOn, oldestFirst.at(-1)?.notedOn];
  if (!first || first === last) return [];
  return [
    card(
      null,
      lineChart({
        title: 'Balance',
        xTitle: `months since ${formatDate(first)}`,
        inMonths: true,
        formatY: (value) => compactMoney.format(value),
        points: oldestFirst.map(({ notedOn, amount: value }) => ({
          x: (Date.parse(notedOn) - Date.parse(first)) / 86_400_000 / 30.44,
          y: value,
          label: `${formatDate(notedOn)}: ${formatMoney(value)}`,
        })),
      }),
    ),
  ];
}

const paidRecently = (payments) => {
  const since = today(-365);
  return sum(payments.filter(({ paidOn }) => paidOn > since));
};

/** What differs between savings, loans and commitments: their figures, records and facts. */
const KINDS = {
  savings: {
    service: savings,
    names: SAVING_KINDS,
    one: 'savings',
    labels: ['Closed or sold', 'We have it again'],
    record: () => ({
      title: 'Balances',
      item: 'balance',
      fields: [
        { name: 'notedOn', label: 'Date', type: 'date', value: today() },
        amount('amount', 'Balance or value', { required: '' }),
        note,
      ],
      lines: ({ notedOn, amount: value }) => [formatMoney(value), formatDate(notedOn)],
    }),
    figures: ({ value, valuedOn, paidIn, grams, maturesOn }) => {
      const gain = valuedOn && paidIn !== null ? value - paidIn : null;
      return [
        {
          label: 'Balance',
          value: value === null ? '–' : wholeMoney(value),
          detail: valuedOn ? formatDate(valuedOn) : value === null ? 'Add a balance' : 'paid in',
        },
        ...(gain === null
          ? []
          : [
              {
                label: gain < 0 ? 'Loss' : 'Gain',
                value: Math.abs(gain),
                show: wholeMoney,
                detail: `${wholeMoney(paidIn)} paid in`,
              },
            ]),
        ...(grams
          ? [
              {
                label: 'Weight',
                value: `${grams.toLocaleString()} g`,
                detail: value !== null && `${formatMoney(value / grams)} per gram`,
              },
            ]
          : []),
        ...(maturesOn
          ? [{ label: 'Matures', value: formatDate(maturesOn), detail: inDays(maturesOn) }]
          : []),
      ];
    },
    chart: ({ records }) => balanceChart(records.balances),
    facts: ({ institution, lastDigits, owner, paidIn, notes }) => [
      ['Where', institution],
      ['Account', lastDigits && `ends with ${lastDigits}`],
      ['Owner', owner?.name],
      ['Paid in', paidIn !== null && formatMoney(paidIn)],
      ['Notes', notes],
    ],
  },
  loans: {
    service: loans,
    names: LOAN_KINDS,
    one: 'loan',
    labels: ['Paid off', 'Still open'],
    record: ({ monthly }) => ({
      title: 'Payments',
      item: 'payment',
      fields: [
        { name: 'paidOn', label: 'Paid on', type: 'date', value: today() },
        amount('amount', 'Amount', { required: '', value: monthly }),
        amount('balanceAfter', 'Still to pay after this', {
          hint: 'From the statement of the bank. Makes the totals exact.',
        }),
        note,
      ],
      lines: ({ paidOn, amount: value, balanceAfter }) => [
        formatMoney(value),
        join(
          formatDate(paidOn),
          balanceAfter !== null && `${formatMoney(balanceAfter)} still to pay`,
        ),
      ],
    }),
    figures: ({
      outstanding,
      estimated,
      balanceOn,
      amount: borrowed,
      monthlyNow,
      paid,
      endsOn,
    }) => [
      {
        label: 'Still to pay',
        value: outstanding === null ? '–' : wholeMoney(outstanding),
        detail:
          outstanding === null
            ? 'Add the amount or a payment'
            : estimated
              ? 'estimate'
              : join(
                  formatDate(balanceOn),
                  borrowed > outstanding &&
                    `${Math.floor((1 - outstanding / borrowed) * 100)}% paid back`,
                ),
      },
      { label: 'Every month', value: monthlyNow, show: wholeMoney },
      { label: 'Paid', value: paid, show: wholeMoney, detail: 'recorded here' },
      ...(endsOn ? [{ label: 'Ends', value: formatDate(endsOn), detail: inDays(endsOn) }] : []),
    ],
    facts: (loan) => [
      ['Lender', loan.lender],
      ['Reference', loan.reference],
      ['Borrower', loan.borrower?.name],
      ['Amount', loan.amount !== null && formatMoney(loan.amount)],
      ['Every month', loan.monthly !== null && formatMoney(loan.monthly)],
      ['Interest', loan.interestRate !== null && `${loan.interestRate}% a year`],
      ['Started', loan.startsOn && formatDate(loan.startsOn)],
      ['Ends', loan.endsOn && formatDate(loan.endsOn)],
      ['Notes', loan.notes],
    ],
  },
  commitments: {
    service: commitments,
    names: COMMITMENT_KINDS,
    one: 'commitment',
    labels: ['No longer paid', 'Paid again'],
    record: ({ amount: usual, frequency, dueOn }) => ({
      title: 'Payments',
      item: 'payment',
      fields: [
        { name: 'paidOn', label: 'Paid on', type: 'date', value: today() },
        amount('amount', 'Amount', { required: '', value: usual }),
        day('nextOn', 'Next payment on', {
          value: dueOn && addMonths(dueOn, find(FREQUENCIES, frequency)[2]),
          hint: 'Shown on the start page. Leave it empty for no reminder.',
        }),
        note,
      ],
      lines: ({ paidOn, amount: value }) => [formatMoney(value), formatDate(paidOn)],
    }),
    figures: ({ amount: usual, frequency, monthlyNow, dueOn, ended, records }) => [
      { label: nameOf(FREQUENCIES, frequency), value: formatMoney(usual) },
      ...(frequency === 'monthly'
        ? []
        : [{ label: 'Per month', value: monthlyNow, show: wholeMoney, detail: 'on average' }]),
      {
        label: 'Next payment',
        value: dueOn && !ended ? formatDate(dueOn) : '–',
        detail: ended ? 'Ended' : dueOn ? inDays(dueOn) : 'No reminder',
        urgent: Boolean(dueOn && !ended && dueOn < today()),
      },
      {
        label: 'Paid',
        value: paidRecently(records.payments),
        show: wholeMoney,
        detail: 'in 12 months',
      },
    ],
    facts: ({ payee, payer, endsOn, notes }) => [
      ['Paid to', payee],
      ['Paid by', payer?.name],
      ['Until', endsOn && formatDate(endsOn)],
      ['Notes', notes],
    ],
  },
};

export async function renderFinanceItemPage(container, { user, kind, id }) {
  const about = KINDS[kind];
  const item = await about.service.get(id);
  const reload = () => renderFinanceItemPage(container, { user, kind, id });
  const part = itemParts(about.service, item, {
    user,
    permission: 'finances.manage',
    address: `#/finances/${kind}`,
    reload,
    labels: about.labels,
  });
  const facts = about.facts(item);
  container.replaceChildren(
    pageHeader({
      back: ['#/finances', 'Finances'],
      title: item.name,
      chips: el(
        'p',
        { class: 'chips' },
        chip(nameOf(about.names, item.kind)),
        ...(item.archived ? [chip('Former')] : []),
      ),
      actions: part.actions,
    }),
    stats(about.figures(item)),
    el(
      'div',
      { class: 'split' },
      el(
        'div',
        {},
        ...(about.chart?.(item) ?? []),
        ...Object.keys(item.records).map((name) => part.records(name, about.record(item))),
      ),
      el(
        'div',
        {},
        ...(facts.some(([, value]) => value) ? [card('Details', factList(facts))] : []),
        ...part.documents,
      ),
    ),
  );
}

/* Forms */

const text = (name, label, maxlength, more) => optionalField(name, label, { maxlength, ...more });
const title = (example) => ({
  name: 'name',
  label: 'Name',
  maxlength: '100',
  hint: `For example "${example}".`,
});
const notes = optionalField('notes', 'Notes', { rows: '3', maxlength: '2000' });
const DOCUMENTS = ['Documents'];

/** The steps of each form. `person(field, label)` chooses a family member. */
const FORMS = {
  savings: (person) => [
    {
      title: 'Savings',
      fields: [
        title('Emergency savings'),
        { name: 'kind', label: 'Kind', options: SAVING_KINDS },
        text('institution', 'Bank or company', '150'),
        text('lastDigits', 'Last 4 digits', '4', {
          inputmode: 'numeric',
          hint: 'Only the end of the account number. Never a PIN or a password.',
        }),
        person('ownerId', 'Owner'),
      ],
    },
    {
      title: 'Amounts and papers',
      fields: [
        amount('paidIn', 'Paid in', {
          hint: 'What was put in or paid for it. Add balances later.',
        }),
        optionalField('grams', 'Weight in grams', {
          type: 'number',
          step: '0.001',
          min: '0',
          inputmode: 'decimal',
          hint: 'For gold.',
        }),
        day('maturesOn', 'Matures on', { hint: 'For a fixed deposit. Shown on the start page.' }),
        notes,
      ],
      choices: DOCUMENTS,
    },
  ],
  loans: (person) => [
    {
      title: 'Loan',
      fields: [
        title('Study loan'),
        { name: 'kind', label: 'Kind', options: LOAN_KINDS },
        text('lender', 'Lender', '150'),
        text('reference', 'Loan reference', '60', { hint: 'Never a PIN or a password.' }),
        person('borrowerId', 'Borrower'),
      ],
    },
    {
      title: 'Payments and papers',
      fields: [
        amount('amount', 'Loan amount'),
        amount('monthly', 'Payment every month'),
        optionalField('interestRate', 'Interest, in percent a year', {
          type: 'number',
          step: '0.001',
          min: '0',
          max: '100',
          inputmode: 'decimal',
        }),
        day('startsOn', 'Started on'),
        day('endsOn', 'Ends on'),
        notes,
      ],
      choices: DOCUMENTS,
    },
  ],
  commitments: (person) => [
    {
      title: 'Commitment',
      fields: [
        title('Piano lessons'),
        { name: 'kind', label: 'Kind', options: COMMITMENT_KINDS },
        amount('amount', 'Amount', { required: '' }),
        { name: 'frequency', label: 'Paid', options: FREQUENCIES },
      ],
    },
    {
      title: 'Dates and papers',
      fields: [
        text('payee', 'Paid to', '150'),
        person('payerId', 'Paid by'),
        day('nextOn', 'Next payment on', {
          hint: 'Shown on the start page. Leave it empty if it is paid automatically.',
        }),
        day('endsOn', 'Until', { hint: 'Leave it empty if it goes on.' }),
        notes,
      ],
      choices: DOCUMENTS,
    },
  ],
};
/** Under which name the chosen person comes back from the server. */
const PEOPLE = { ownerId: 'owner', borrowerId: 'borrower', payerId: 'payer' };

export async function renderFinanceEditPage(container, { user, kind, id }) {
  const { service, one } = KINDS[kind];
  const [item, members, documents] = await Promise.all([
    id ? service.get(id) : { documents: [] },
    user.permissions.includes('members.view') ? listMembers() : [],
    seesDocuments(user) ? listDocuments({ category: 'financial' }).then((d) => d.documents) : [],
  ]);
  const person = (field, label) => {
    const chosen = item[PEOPLE[field]];
    return optionalField(field, label, {
      value: chosen?.id,
      // Someone archived since then stays selectable.
      options: [
        ['', 'Not given'],
        ...new Map([
          ...(chosen ? [[chosen.id, chosen.name]] : []),
          ...members.map((member) => [member.id, member.fullName]),
        ]),
      ],
    });
  };
  editPage(container, {
    item,
    steps: FORMS[kind](person),
    title: `${id ? 'Edit' : 'Add'} ${one}`,
    back: id ? `#/finances/${kind}/${id}` : '#/finances',
    addTo: (editor) => {
      const papers = addDocumentChoice(editor, documents, item.documents);
      return () => ({ documentIds: papers() });
    },
    onSubmit: async (input) => {
      if (id) await service.update(id, { ...input, version: item.version });
      location.hash = `#/finances/${kind}/${id ?? (await service.create(input))}`;
    },
  });
}
