import { pageHeader } from '../js/components/page-header/page-header.js';
import { toastProblem } from '../js/components/toast/toast.js';
import { wizard } from '../js/components/wizard/wizard.js';
import { confirmAction } from '../js/components/modal/modal.js';
import { card, figure } from '../js/components/cards/cards.js';
import { barList } from '../js/components/charts/bar-list.js';
import { form } from '../js/components/form.js';
import { icon } from '../js/components/icons.js';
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
const URGENT_DAYS = 30;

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

function dateChip(policy) {
  if (policy.archived) return el('span', { class: 'chip' }, 'Ended');
  const date = nextDate(policy);
  if (!date) return el('span', { class: 'chip' }, 'No end date');
  const label = date === policy.renewsOn ? 'Renews' : date < today() ? 'Expired' : 'Expires';
  const urgent = date <= today(URGENT_DAYS);
  return el('span', { class: urgent ? 'chip urgent' : 'chip' }, `${label} ${inDays(date)}`);
}

function policyCard(policy) {
  return el(
    'a',
    { class: 'policy', href: `#/insurance/${policy.id}` },
    el(
      'span',
      { class: 'policy-head' },
      el('span', { class: 'policy-kind' }, icon('insurance'), nameOf(CATEGORIES, policy.category)),
      el('strong', {}, titleOf(policy)),
      el('span', {}, policy.plan ? policy.provider : ''),
    ),
    el(
      'span',
      { class: 'policy-rest' },
      el('span', {}, policy.insured.map(({ name }) => name).join(', ') || 'Nobody chosen yet'),
      el(
        'span',
        { class: 'policy-end' },
        el('b', {}, policy.coverageAmount === null ? '' : wholeMoney(policy.coverageAmount)),
        dateChip(policy),
      ),
    ),
  );
}

export async function renderInsurancePage(container, { user, ended = false }) {
  const { policies, totals } = await api.getOverview();
  const shown = policies.filter(({ archived }) => archived === ended);

  const overview = [
    el(
      'div',
      { class: 'figures' },
      figure(totals.coverage, 'Total cover', wholeMoney),
      figure(totals.yearlyPremium, 'Premiums per year', wholeMoney),
      figure(totals.active, 'Active policies'),
    ),
    el(
      'div',
      { class: 'columns' },
      card(
        'Cover by kind',
        totals.categories.length
          ? barList(
              totals.categories.map(({ category, coverage }) => ({
                label: nameOf(CATEGORIES, category),
                value: coverage,
                text: coverage ? wholeMoney(coverage) : 'No amount',
              })),
            )
          : el('p', { class: 'muted' }, 'Add a policy to see this.'),
      ),
      card(
        'Who is covered',
        totals.people.length
          ? el(
              'ul',
              { class: 'list' },
              ...totals.people.map(({ name, coverage, categories }) =>
                el(
                  'li',
                  { class: 'row' },
                  el(
                    'div',
                    {},
                    el('strong', {}, name),
                    el(
                      'div',
                      { class: 'chips' },
                      ...(categories.length
                        ? categories.map((category) =>
                            el('span', { class: 'chip' }, nameOf(CATEGORIES, category)),
                          )
                        : [el('span', { class: 'chip hollow' }, 'No insurance recorded')]),
                    ),
                  ),
                  el('span', {}, coverage ? wholeMoney(coverage) : ''),
                ),
              ),
            )
          : el('p', { class: 'muted' }, 'Add people to the family list first.'),
      ),
    ),
  ];

  container.replaceChildren(
    pageHeader({
      title: ended ? 'Ended policies' : 'Insurance',
      lead: user.familyName,
      actions:
        can(user, 'insurance.manage') && !ended
          ? [el('a', { class: 'button-link', href: '#/insurance/new' }, 'Add policy')]
          : [],
    }),
    ...(ended ? [] : overview),
    ...(ended ? [] : [el('h2', { class: 'month' }, 'Policies')]),
    shown.length
      ? el('div', { class: 'policies' }, ...shown.map(policyCard))
      : el('p', { class: 'muted' }, ended ? 'No ended policies.' : 'No policies yet.'),
    el(
      'p',
      { class: 'links' },
      ended
        ? el('a', { href: '#/insurance' }, 'Back to insurance')
        : el('a', { href: '#/insurance/ended' }, 'Ended policies'),
    ),
  );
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
