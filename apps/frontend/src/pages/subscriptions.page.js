import { card, stats } from '../js/components/cards/cards.js';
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
  optionalField,
  seesDocuments,
} from '../js/components/owned-item/owned-item.js';
import { pageHeader } from '../js/components/page-header/page-header.js';
import { listDocuments } from '../js/services/documents.service.js';
import { listMembers } from '../js/services/members.service.js';
import { subscriptions } from '../js/services/subscriptions.service.js';
import { el } from '../js/utils/dom.js';
import { formatDate, formatMoney, inDays, today } from '../js/utils/format.js';

const KINDS = [
  ['streaming', 'Films and series'],
  ['music', 'Music'],
  ['software', 'Software'],
  ['storage', 'Online storage'],
  ['news', 'News and magazines'],
  ['games', 'Games'],
  ['membership', 'Membership'],
  ['other', 'Other'],
];
const CYCLES = [
  ['monthly', 'Every month'],
  ['quarterly', 'Every 3 months'],
  ['half_yearly', 'Every 6 months'],
  ['yearly', 'Every year'],
];
const nameOf = (options, value) => options.find(([key]) => key === value)?.[1];
const can = (user, permission) => user.permissions.includes(permission);
const join = (...parts) => parts.filter(Boolean).join(' · ');
const chip = (text) => el('span', { class: 'chip' }, text);
const price = ({ amount: value, frequency }) =>
  `${formatMoney(value)} ${nameOf(CYCLES, frequency).toLowerCase()}`;
const total = (list) => list.reduce((sum, { monthlyNow }) => sum + monthlyNow, 0);

/** What happens next: it renews, or it ends because it was cancelled. */
function nextText({ nextOn, endsOn, ended }) {
  if (ended) return `Ended ${formatDate(endsOn)}`;
  if (nextOn) return `${formatDate(nextOn)}, ${inDays(nextOn)}`;
  return endsOn ? `Ends ${formatDate(endsOn)}` : null;
}

function subscriptionTable(items) {
  const cell = (label, content, className) =>
    el('td', { 'data-label': label, class: className }, ...(content ? [content] : []));
  return el(
    'table',
    { class: 'table subscriptions' },
    el(
      'thead',
      {},
      el(
        'tr',
        {},
        ...['Name', 'Kind', 'Paid by', 'Renews', 'Price', 'Per month'].map((name) =>
          el('th', { scope: 'col', class: name === 'Per month' ? 'number' : null }, name),
        ),
      ),
    ),
    el(
      'tbody',
      {},
      ...items.map((item) =>
        el(
          'tr',
          {},
          el('td', {}, link(`#/subscriptions/${item.id}`, item.name)),
          cell('Kind', nameOf(KINDS, item.kind)),
          cell('Paid by', item.payer?.name),
          cell('Renews', nextText(item)),
          cell('Price', price(item)),
          cell('Per month', item.ended ? null : formatMoney(item.monthlyNow), 'number'),
        ),
      ),
    ),
  );
}

export async function renderSubscriptionsPage(container, { user }) {
  const all = await subscriptions.list();
  const shown = all.filter(({ archived }) => !archived);
  // The most expensive first: that is where cancelling helps.
  const active = shown
    .filter(({ ended }) => !ended)
    .sort((a, b) => b.monthlyNow - a.monthlyNow || a.name.localeCompare(b.name));
  const ended = shown.filter((item) => item.ended);
  const [next] = active
    .filter(({ nextOn }) => nextOn)
    .sort((a, b) => a.nextOn.localeCompare(b.nextOn));
  container.replaceChildren(
    pageHeader({
      title: 'Subscriptions',
      lead: 'What the family pays for again and again, and when it renews.',
      actions: can(user, 'subscriptions.manage')
        ? [buttonLink('#/subscriptions/new', 'Add subscription')]
        : [],
    }),
    ...(shown.length
      ? [
          stats([
            { label: 'Every month', value: total(active), show: (value) => formatMoney(value) },
            {
              label: 'Every year',
              value: total(active) * 12,
              show: (value) => formatMoney(value, 0),
            },
            { label: 'Running now', value: active.length },
            {
              label: 'Next renewal',
              value: next ? formatDate(next.nextOn) : '–',
              detail: next?.name,
            },
          ]),
          ...(active.length ? [card('Running now', subscriptionTable(active))] : []),
          ...(ended.length ? [card('Ended', subscriptionTable(ended))] : []),
        ]
      : [
          emptyState({
            icon: 'renew',
            title: 'No subscriptions yet',
            text: 'Add streaming, software, memberships and the like to see what they cost in a year.',
          }),
        ]),
    ...(all.length > shown.length
      ? [el('p', { class: 'links' }, link('#/subscriptions/former', 'Former subscriptions'))]
      : []),
  );
}

export async function renderFormerSubscriptionsPage(container) {
  const former = (await subscriptions.list()).filter(({ archived }) => archived);
  container.replaceChildren(
    pageHeader({ back: ['#/subscriptions', 'Subscriptions'], title: 'Former subscriptions' }),
    former.length
      ? card(null, subscriptionTable(former))
      : emptyState({ icon: 'renew', title: 'Nothing here' }),
  );
}

export async function renderSubscriptionPage(container, { user, id }) {
  const item = await subscriptions.get(id);
  const { monthlyNow, endsOn, ended, nextOn, frequency } = item;
  const part = itemParts(subscriptions, item, {
    user,
    permission: 'subscriptions.manage',
    address: '#/subscriptions',
    reload: () => renderSubscriptionPage(container, { user, id }),
    labels: ['No longer used', 'Used again'],
  });
  container.replaceChildren(
    pageHeader({
      back: ['#/subscriptions', 'Subscriptions'],
      title: item.name,
      lead: item.provider,
      chips: el(
        'p',
        { class: 'chips' },
        chip(nameOf(KINDS, item.kind)),
        ...(item.archived ? [chip('Former')] : []),
        ...(endsOn ? [chip(ended ? 'Ended' : 'Cancelled')] : []),
      ),
      actions: part.actions,
    }),
    stats([
      { label: 'Price', value: formatMoney(item.amount), detail: nameOf(CYCLES, frequency) },
      { label: 'In a year', value: formatMoney(monthlyNow * 12) },
      nextOn || !endsOn
        ? {
            label: 'Renews',
            value: nextOn ? formatDate(nextOn) : '–',
            detail: nextOn ? inDays(nextOn) : 'Not recorded',
          }
        : {
            label: ended ? 'Ended' : 'Ends',
            value: formatDate(endsOn),
            detail: inDays(endsOn),
          },
    ]),
    card(
      'Details',
      factList([
        ['Paid by', item.payer?.name],
        ['Since', item.startedOn && formatDate(item.startedOn)],
        [
          'Reminder',
          frequency === 'monthly'
            ? 'None, because it renews every month'
            : nextOn && 'Before it renews',
        ],
        ['Notes', item.notes && el('span', { class: 'instructions' }, item.notes)],
      ]),
    ),
    ...part.documents,
  );
}

export async function renderSubscriptionEditPage(container, { user, id }) {
  const [item, members, documents] = await Promise.all([
    id ? subscriptions.get(id) : { kind: 'streaming', frequency: 'monthly', documents: [] },
    can(user, 'members.view') ? listMembers() : [],
    seesDocuments(user) ? listDocuments({}).then((found) => found.documents) : [],
  ]);
  const payers = new Map([
    ...(item.payer ? [[item.payer.id, item.payer.name]] : []),
    ...members.map((member) => [member.id, member.fullName]),
  ]);
  const steps = [
    {
      title: 'Service and price',
      fields: [
        { name: 'name', label: 'Service', maxlength: '100', autocomplete: 'off' },
        optionalField('provider', 'Company', { maxlength: '150' }),
        { name: 'kind', label: 'Kind', options: KINDS },
        optionalField('payerId', 'Paid by', {
          value: item.payer?.id,
          options: [['', 'Not given'], ...payers],
        }),
        amount('amount', 'Price', { required: '' }),
        { name: 'frequency', label: 'Paid', options: CYCLES },
      ],
    },
    {
      title: 'Dates and notes',
      fields: [
        day('startedOn', 'Since', { max: today() }),
        day('renewsOn', 'Renews on', { hint: 'Later dates are worked out from this one.' }),
        day('endsOn', 'Cancelled, ends on', { hint: 'Only after you cancelled it.' }),
        optionalField('notes', 'Notes', {
          rows: '3',
          maxlength: '2000',
          hint: 'For example how to cancel. Never a password or a card number.',
        }),
      ],
      choices: ['Documents'],
    },
  ];
  editPage(container, {
    item,
    steps,
    title: id ? 'Edit subscription' : 'Add subscription',
    lead: id ? join(item.name, item.provider) : undefined,
    back: id ? `#/subscriptions/${id}` : '#/subscriptions',
    addTo: (editor) => {
      const papers = addDocumentChoice(editor, documents, item.documents);
      return () => ({ documentIds: papers() });
    },
    onSubmit: async (input) => {
      if (id) await subscriptions.update(id, { ...input, version: item.version });
      location.hash = `#/subscriptions/${id ?? (await subscriptions.create(input))}`;
    },
  });
}
