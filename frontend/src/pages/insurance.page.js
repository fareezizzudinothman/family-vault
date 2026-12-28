import { pageHeader } from '../js/components/page-header/page-header.js';
import { toastProblem } from '../js/components/toast/toast.js';
import { wizard } from '../js/components/wizard/wizard.js';
import { confirmAction } from '../js/components/modal/modal.js';
import { card, stats } from '../js/components/cards/cards.js';
import { barList } from '../js/components/charts/bar-list.js';
import { emptyState } from '../js/components/empty-state/empty-state.js';
import { form } from '../js/components/form.js';
import { addPeopleChoice } from '../js/components/people-choice.js';
import { recordSection } from '../js/components/record-list.js';
import { settings } from '../js/core/settings.js';
import { listDocuments } from '../js/services/documents.service.js';
import * as api from '../js/services/insurance.service.js';
import { listMembers } from '../js/services/members.service.js';
import { el } from '../js/utils/dom.js';
import { formatDate, formatMoney, inDays, today } from '../js/utils/format.js';

const CATEGORIES = [
  ['life', 'Life'],
  ['medical', 'Medical'],
  ['critical_illness', 'Critical illness'],
  ['accident', 'Accident'],
  ['education', 'Education'],
  ['vehicle', 'Vehicle'],
  ['home', 'Home'],
  ['travel', 'Travel'],
  ['other', 'Other'],
];
const FREQUENCIES = [
  ['monthly', 'Every month'],
  ['quarterly', 'Every 3 months'],
  ['half_yearly', 'Every 6 months'],
  ['yearly', 'Every year'],
  ['single', 'Once'],
];
const CLAIM_STATES = [
  ['submitted', 'Submitted'],
  ['approved', 'Approved'],
  ['paid', 'Paid out'],
  ['rejected', 'Rejected'],
];
const SOON_DAYS = 30;

const nameOf = (options, value) => options.find(([key]) => key === value)?.[1];
const can = (user, permission) => user.permissions.includes(permission);
const join = (...parts) => parts.filter(Boolean).join(' · ');
const wholeMoney = (value) => formatMoney(value, 0);
const titleOf = ({ plan, provider }) => plan ?? provider;
/** The date that needs attention first. */
const nextDate = ({ renewsOn, expiresOn }) => [renewsOn, expiresOn].filter(Boolean).sort()[0];

const note = { name: 'note', label: 'Notes', rows: '2', maxlength: '2000', required: null };
const amount = (name, label, more = {}) => ({
  name,
  label,
  type: 'number',
  step: '0.01',
  min: '0',
  inputmode: 'decimal',
  required: null,
  ...more,
});
const reference = { name: 'reference', label: 'Reference', maxlength: '60', required: null };

const RECORDS = {
  payments: {
    title: 'Payments',
    item: 'payment',
    fields: [
      { name: 'paidOn', label: 'Paid on', type: 'date' },
      amount('amount', 'Amount', { required: '' }),
      { ...reference, hint: 'For example a receipt number. Never a card number.' },
      note,
    ],
    lines: ({ paidOn, amount, reference }) => [
      formatMoney(amount),
      join(formatDate(paidOn), reference),
    ],
  },
  claims: {
    title: 'Claims',
    item: 'claim',
    fields: [
      { name: 'title', label: 'What for', maxlength: '150' },
      { name: 'claimedOn', label: 'Claimed on', type: 'date' },
      { name: 'status', label: 'Status', options: CLAIM_STATES },
      amount('amount', 'Amount claimed'),
      amount('paidAmount', 'Amount received'),
      reference,
      note,
    ],
    lines: ({ title, claimedOn, status, amount, paidAmount, reference }) => [
      title,
      join(nameOf(CLAIM_STATES, status), formatDate(claimedOn), reference),
      join(
        amount !== null && `claimed ${formatMoney(amount)}`,
        paidAmount !== null && `received ${formatMoney(paidAmount)}`,
      ),
    ],
  },
};

/** Where a policy stands: green is in order, amber is soon, red is late. */
function dateChip(policy) {
  if (policy.archived) return el('span', { class: 'chip' }, 'Ended');
  const date = nextDate(policy);
  if (!date) return el('span', { class: 'chip ok' }, 'No end date');
  const label = date === policy.renewsOn ? 'Renews' : date < today() ? 'Expired' : 'Expires';
  const state = date < today() ? 'urgent' : date <= today(SOON_DAYS) ? 'soon' : 'ok';
  return el('span', { class: `chip ${state}` }, `${label} ${inDays(date)}`);
}

function policyTable(policies) {
  const cell = (label, content, className) =>
    el('td', { 'data-label': label, class: className }, ...(content ? [content] : []));
  const row = (policy) =>
    el(
      'tr',
      {},
      el(
        'td',
        {},
        el(
          'div',
          {},
          el('a', { href: `#/insurance/${policy.id}` }, titleOf(policy)),
          ...(policy.plan ? [el('div', { class: 'muted' }, policy.provider)] : []),
        ),
      ),
      cell('Kind', nameOf(CATEGORIES, policy.category)),
      cell('Insured', policy.insured.map(({ name }) => name).join(', ')),
      cell(
        'Cover',
        policy.coverageAmount === null ? null : wholeMoney(policy.coverageAmount),
        'number',
      ),
      cell('Status', dateChip(policy)),
    );
  const heads = ['Policy', 'Kind', 'Insured', 'Cover', 'Status'];
  return el(
    'table',
    { class: 'table policies' },
    el(
      'thead',
      {},
      el(
        'tr',
        {},
        ...heads.map((name) =>
          el('th', { scope: 'col', class: name === 'Cover' ? 'number' : null }, name),
        ),
      ),
    ),
    el('tbody', {}, ...policies.map(row)),
  );
}

const coverByKind = (categories) =>
  card(
    'Cover by kind',
    categories.length
      ? barList(
          categories.map(({ category, coverage }) => ({
            label: nameOf(CATEGORIES, category),
            value: coverage,
            text: coverage ? wholeMoney(coverage) : 'No amount',
          })),
        )
      : el('p', { class: 'muted' }, 'Add a policy to see this.'),
  );

const whoIsCovered = (people) =>
  card(
    'Who is covered',
    people.length
      ? el(
          'ul',
          { class: 'list' },
          ...people.map(({ name, coverage, categories }) =>
            el(
              'li',
              { class: 'row' },
              el(
                'div',
                {},
                el('strong', {}, name),
                categories.length
                  ? el(
                      'div',
                      { class: 'muted' },
                      categories.map((category) => nameOf(CATEGORIES, category)).join(', '),
                    )
                  : el('div', { class: 'warn' }, 'No insurance recorded'),
              ),
              el('span', {}, coverage ? wholeMoney(coverage) : ''),
            ),
          ),
        )
      : el('p', { class: 'muted' }, 'Add people to the family list first.'),
  );

export async function renderInsurancePage(container, { user, ended = false }) {
  const { policies, totals } = await api.getOverview();
  const shown = policies.filter(({ archived }) => archived === ended);
  const mayAdd = can(user, 'insurance.manage') && !ended;
  const due = shown.map(nextDate).filter((date) => date && date <= today(SOON_DAYS));

  container.replaceChildren(
    pageHeader({
      back: ended ? ['#/insurance', 'Insurance'] : null,
      title: ended ? 'Ended policies' : 'Insurance',
      lead: ended ? null : 'Policies, cover and renewal dates of the family.',
      actions: mayAdd
        ? [el('a', { class: 'button-link', href: '#/insurance/new' }, 'Add policy')]
        : [],
    }),
    ...(ended
      ? []
      : [
          stats([
            { label: 'Total cover', value: totals.coverage, show: wholeMoney },
            { label: 'Premiums per year', value: totals.yearlyPremium, show: wholeMoney },
            { label: 'Active policies', value: totals.active },
            { label: 'To renew or check', value: due.length, detail: 'late or within 30 days' },
          ]),
        ]),
    shown.length
      ? card('Policies', policyTable(shown))
      : emptyState({
          icon: 'insurance',
          title: ended ? 'No ended policies' : 'No policies yet',
          text: ended ? null : 'Add one to see its cover, payments and renewal date here.',
        }),
    ...(ended
      ? []
      : [
          el(
            'div',
            { class: 'columns' },
            coverByKind(totals.categories),
            whoIsCovered(totals.people),
          ),
          el('p', { class: 'links' }, el('a', { href: '#/insurance/ended' }, 'Ended policies')),
        ]),
  );
}

/** The figures of one policy. */
function policyFigures(policy) {
  const { payments, claims } = policy.records;
  const next = nextDate(policy);
  const paid = payments.reduce((sum, { amount }) => sum + Number(amount), 0);
  const open = claims.filter(({ status }) => ['submitted', 'approved'].includes(status)).length;
  const money = (value) => (value === null ? '–' : wholeMoney(Number(value)));
  return stats([
    { label: 'Cover', value: money(policy.coverageAmount) },
    {
      label: 'Premium',
      value: policy.premiumAmount === null ? '–' : formatMoney(policy.premiumAmount),
      detail: nameOf(FREQUENCIES, policy.frequency),
    },
    {
      label: next === policy.renewsOn ? 'Next renewal' : 'Expiry',
      value: next ? formatDate(next) : '–',
      detail: next && inDays(next),
    },
    { label: 'Paid so far', value: money(paid), detail: `${payments.length} payments` },
    { label: 'Claims', value: claims.length, detail: open ? `${open} open` : 'None open' },
  ]);
}

export async function renderPolicyPage(container, { user, id }) {
  const policy = await api.getPolicy(id);
  const manage = can(user, 'insurance.manage');
  const reload = () => renderPolicyPage(container, { user, id });
  const end = async () => {
    const question = 'Mark this policy as ended? Its claims and payments stay.';
    if (!policy.archived && !(await confirmAction(question, 'Mark as ended'))) return;
    try {
      await api.setPolicyEnded(id, !policy.archived);
      await reload();
    } catch (error) {
      toastProblem(error);
    }
  };
  const link = (href, text) => el('a', { href }, text);
  const facts = [
    ['Company', policy.provider],
    ['Policy number', policy.policyNumber],
    ['Policyholder', policy.holder?.name],
    ['Insured', policy.insured.map(({ name }) => name).join(', ')],
    ['Cover', policy.coverageAmount !== null && formatMoney(policy.coverageAmount)],
    [
      'Premium',
      policy.premiumAmount !== null &&
        join(formatMoney(policy.premiumAmount), nameOf(FREQUENCIES, policy.frequency)),
    ],
    ['Started', policy.startsOn && formatDate(policy.startsOn)],
    ['Renews', policy.renewsOn && formatDate(policy.renewsOn)],
    ['Expires', policy.expiresOn && formatDate(policy.expiresOn)],
    ['Agent', policy.agentName],
    [
      "Agent's phone",
      policy.agentPhone &&
        link(`tel:${policy.agentPhone.replace(/[^\d+]/g, '')}`, policy.agentPhone),
    ],
    ["Agent's email", policy.agentEmail && link(`mailto:${policy.agentEmail}`, policy.agentEmail)],
    ['Notes', policy.notes],
  ].filter(([, value]) => value);

  const records = Object.entries(RECORDS).map(([name, kind]) =>
    recordSection({
      kind,
      records: policy.records[name],
      manage,
      reload,
      onAdd: (values) => api.addRecord(id, name, values),
      onSave: (record, values) => api.updateRecord(id, name, record.id, values),
      onDelete: (record) => api.deleteRecord(id, name, record.id),
    }),
  );

  container.replaceChildren(
    pageHeader({
      back: ['#/insurance', 'All insurance'],
      title: titleOf(policy),
      lead: policy.plan && policy.provider,
      chips: el(
        'p',
        { class: 'chips' },
        el('span', { class: 'chip' }, nameOf(CATEGORIES, policy.category)),
        dateChip(policy),
      ),
      actions: manage
        ? [
            el('a', { class: 'button-link', href: `#/insurance/${id}/edit` }, 'Edit'),
            el(
              'button',
              { type: 'button', class: 'secondary', onclick: end },
              policy.archived ? 'Make active again' : 'Mark as ended',
            ),
          ]
        : [],
    }),
    policyFigures(policy),
    el(
      'div',
      { class: 'split' },
      el('div', {}, ...records),
      el(
        'div',
        {},
        card(
          'Policy',
          el(
            'dl',
            { class: 'facts' },
            ...facts.flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, value)]),
          ),
        ),
        ...(can(user, 'documents.view') && settings.modules.documents
          ? [
              card(
                'Documents',
                policy.documents.length
                  ? el(
                      'ul',
                      { class: 'list' },
                      ...policy.documents.map((document) =>
                        el('li', {}, link(`#/documents/${document.id}`, document.title)),
                      ),
                    )
                  : el('p', { class: 'muted' }, 'None linked yet. Choose them under Edit.'),
              ),
            ]
          : []),
      ),
    ),
  );
}

export async function renderPolicyEditPage(container, { user, id }) {
  const seesDocuments = can(user, 'documents.view') && settings.modules.documents;
  const [policy, members, documents] = await Promise.all([
    id ? api.getPolicy(id) : { insured: [], documents: [], frequency: 'monthly' },
    can(user, 'members.view') ? listMembers() : [],
    seesDocuments ? listDocuments({ category: 'insurance' }).then((page) => page.documents) : [],
  ]);
  // The current holder stays selectable after being archived.
  const holders = new Map([
    ...(policy.holder ? [[policy.holder.id, policy.holder.name]] : []),
    ...members.map((member) => [member.id, member.fullName]),
  ]);
  const field = (name, label, more = {}) => ({
    name,
    label,
    value: policy[name],
    required: null,
    autocomplete: 'off',
    ...more,
  });
  const editor = form({
    submitLabel: id ? 'Save' : 'Add policy',
    fields: [
      field('category', 'Kind', { options: CATEGORIES, required: '' }),
      field('provider', 'Insurance company', { required: '', maxlength: '150' }),
      field('plan', 'Name of the plan', { maxlength: '150' }),
      field('policyNumber', 'Policy number', { maxlength: '60' }),
      field('holderId', 'Policyholder', {
        value: policy.holder?.id,
        options: [['', 'Not given'], ...holders],
      }),
      { ...amount('coverageAmount', 'Cover'), value: policy.coverageAmount },
      { ...amount('premiumAmount', 'Premium'), value: policy.premiumAmount },
      field('frequency', 'Paid', { options: FREQUENCIES, required: '' }),
      field('startsOn', 'Started on', { type: 'date' }),
      field('renewsOn', 'Next renewal', { type: 'date' }),
      field('expiresOn', 'Expires on', { type: 'date' }),
      field('agentName', 'Agent', { maxlength: '150' }),
      field('agentPhone', "Agent's phone", { type: 'tel' }),
      field('agentEmail', "Agent's email", { type: 'email' }),
      field('notes', 'Notes', { rows: '3', maxlength: '2000' }),
    ],
    onSubmit: async (values) => {
      const input = { ...values, insuredIds: readPeople(), documentIds: readDocuments() };
      if (id) await api.updatePolicy(id, { ...input, version: policy.version });
      location.hash = `#/insurance/${id ?? (await api.createPolicy(input))}`;
    },
  });
  const readPeople = addPeopleChoice(editor, members, policy.insured, 'Who is insured');
  const named = ({ id, title }) => ({ id, fullName: title, name: title });
  const readDocuments = addPeopleChoice(
    editor,
    documents.map(named),
    policy.documents.map(named),
    'Documents',
  );
  if (!id) {
    wizard(editor, [
      { title: 'Policy', fields: ['category', 'provider', 'plan', 'policyNumber'] },
      { title: 'People', fields: ['holderId'], choices: ['Who is insured'] },
      {
        title: 'Cover and dates',
        fields: [
          'coverageAmount',
          'premiumAmount',
          'frequency',
          'startsOn',
          'renewsOn',
          'expiresOn',
        ],
      },
      {
        title: 'Agent and papers',
        fields: ['agentName', 'agentPhone', 'agentEmail', 'notes'],
        choices: ['Documents'],
      },
    ]);
  }
  container.replaceChildren(
    pageHeader({
      back: [`#/insurance${id ? `/${id}` : ''}`, 'Cancel'],
      title: id ? 'Edit policy' : 'Add policy',
    }),
    card(null, editor),
  );
}
