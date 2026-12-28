import { card, stats } from '../js/components/cards/cards.js';
import { barList } from '../js/components/charts/bar-list.js';
import { emptyState } from '../js/components/empty-state/empty-state.js';
import { form } from '../js/components/form.js';
import { confirmAction } from '../js/components/modal/modal.js';
import { pageHeader } from '../js/components/page-header/page-header.js';
import { addPeopleChoice } from '../js/components/people-choice.js';
import { recordSection } from '../js/components/record-list.js';
import { toastProblem } from '../js/components/toast/toast.js';
import {
  formatDistance,
  nameOfVehicle,
  plate,
  vehicleCard,
} from '../js/components/vehicle-card/vehicle-card.js';
import { wizard } from '../js/components/wizard/wizard.js';
import { settings } from '../js/core/settings.js';
import { listDocuments } from '../js/services/documents.service.js';
import { getOverview } from '../js/services/insurance.service.js';
import { listMembers } from '../js/services/members.service.js';
import * as api from '../js/services/vehicles.service.js';
import { el } from '../js/utils/dom.js';
import { formatDate, formatMoney, inDays, today } from '../js/utils/format.js';

const TYPES = [
  ['car', 'Car'],
  ['motorcycle', 'Motorcycle'],
  ['van', 'Van'],
  ['truck', 'Pickup or truck'],
  ['bicycle', 'Bicycle'],
  ['other', 'Other'],
];
const WORK = [
  ['service', 'Service'],
  ['repair', 'Repair'],
  ['tyres', 'Tyres'],
  ['inspection', 'Inspection'],
  ['other', 'Other'],
];
const SOON_DAYS = 30;

const nameOf = (options, value) => options.find(([key]) => key === value)?.[1];
const can = (user, permission) => user.permissions.includes(permission);
const seesInsurance = (user) => can(user, 'insurance.view') && settings.modules.insurance;
const seesDocuments = (user) => can(user, 'documents.view') && settings.modules.documents;
const join = (...parts) => parts.filter(Boolean).join(' · ');
const wholeMoney = (value) => formatMoney(value, 0);
const link = (href, text) => el('a', { href }, text);
const phoneLink = (number) => link(`tel:${number.replace(/[^\d+]/g, '')}`, number);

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
const distance = (name, label, more = {}) =>
  optionalField(name, label, { type: 'number', min: '0', inputmode: 'numeric', ...more });
const note = optionalField('note', 'Notes', { rows: '2', maxlength: '2000' });

const RECORDS = {
  maintenance: {
    title: 'Service and repairs',
    item: 'service or repair',
    fields: [
      { name: 'kind', label: 'Kind', options: WORK },
      { name: 'title', label: 'What was done', maxlength: '150' },
      { name: 'doneOn', label: 'Done on', type: 'date' },
      distance('mileage', 'Mileage, in km'),
      amount('cost', 'Cost'),
      optionalField('workshop', 'Workshop', { maxlength: '150' }),
      optionalField('nextOn', 'Next service on', { type: 'date', hint: 'Only for a service.' }),
      distance('nextMileage', 'Next service at, in km', { hint: 'Only for a service.' }),
      note,
    ],
    lines: ({ kind, title, doneOn, mileage, cost, workshop }) => [
      title,
      join(nameOf(WORK, kind), formatDate(doneOn), mileage !== null && formatDistance(mileage)),
      join(cost !== null && formatMoney(cost), workshop),
    ],
  },
  tax: {
    title: 'Road tax',
    item: 'road tax',
    fields: [
      { name: 'expiresOn', label: 'Valid until', type: 'date' },
      optionalField('paidOn', 'Paid on', { type: 'date' }),
      amount('amount', 'Amount'),
      optionalField('reference', 'Reference', { maxlength: '60' }),
      note,
    ],
    lines: ({ expiresOn, paidOn, amount: paid, reference }) => [
      `Until ${formatDate(expiresOn)}`,
      join(
        paid !== null && formatMoney(paid),
        paidOn && `paid on ${formatDate(paidOn)}`,
        reference,
      ),
    ],
  },
  workshops: {
    title: 'Workshops',
    item: 'workshop',
    fields: [
      { name: 'name', label: 'Name', maxlength: '150' },
      optionalField('phone', 'Phone', { type: 'tel' }),
      optionalField('address', 'Address', { rows: '2', maxlength: '300' }),
      note,
    ],
    lines: ({ name, phone, address }) => [name, phone && phoneLink(phone), address],
  },
};

export async function renderVehiclesPage(container, { user, sold = false }) {
  const vehicles = await api.listVehicles();
  const shown = vehicles.filter(({ archived }) => archived === sold);
  const showInsurance = seesInsurance(user);
  const limit = today(SOON_DAYS);
  const due = shown.reduce((count, vehicle) => {
    const { roadTaxExpiresOn, serviceDueOn, policy, mileageReached } = vehicle;
    const dates = [roadTaxExpiresOn, policy?.dueOn].filter((date) => date && date <= limit);
    const service = mileageReached || (serviceDueOn && serviceDueOn <= limit);
    return count + dates.length + (service ? 1 : 0);
  }, 0);
  const total = (value) => shown.reduce((sum, vehicle) => sum + (value(vehicle) ?? 0), 0);
  const mayAdd = can(user, 'vehicles.manage') && !sold;

  container.replaceChildren(
    pageHeader({
      back: sold ? ['#/vehicles', 'Vehicles'] : null,
      title: sold ? 'Sold vehicles' : 'Vehicles',
      lead: sold ? null : 'Road tax, insurance, service and costs.',
      actions: mayAdd
        ? [el('a', { class: 'button-link', href: '#/vehicles/new' }, 'Add vehicle')]
        : [],
    }),
    ...(shown.length && !sold
      ? [
          stats([
            { label: 'Vehicles', value: shown.length },
            { label: 'To renew or check', value: due, detail: 'late or within 30 days' },
            {
              label: 'Spent in 12 months',
              value: total(({ yearCost }) => yearCost),
              show: wholeMoney,
              detail: 'maintenance and road tax',
            },
            {
              label: 'Loans per month',
              value: total((vehicle) => (paymentsLeft(vehicle) === 0 ? 0 : vehicle.loanMonthly)),
              show: wholeMoney,
            },
          ]),
        ]
      : []),
    shown.length
      ? el(
          'ul',
          { class: 'vehicles' },
          ...shown.map((vehicle) => vehicleCard(vehicle, { showInsurance })),
        )
      : emptyState({
          icon: 'vehicle',
          title: sold ? 'No sold vehicles' : 'No vehicles yet',
          text: sold ? null : 'Add one to keep its road tax, services and costs here.',
        }),
    ...(sold ? [] : [el('p', { class: 'links' }, link('#/vehicles/sold', 'Sold vehicles'))]),
  );
}

/** Monthly payments from today until the end of the loan, or null when the end is unknown. */
function paymentsLeft({ loanEndsOn }) {
  if (!loanEndsOn) return null;
  const now = today();
  if (loanEndsOn < now) return 0;
  const [endYear, endMonth, endDay] = loanEndsOn.split('-').map(Number);
  const [year, month, day] = now.split('-').map(Number);
  return (endYear - year) * 12 + endMonth - month + (endDay >= day ? 1 : 0);
}

const factList = (facts) =>
  el(
    'dl',
    { class: 'facts' },
    ...facts
      .filter(([, value]) => value)
      .flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, value)]),
  );

function vehicleFigures(vehicle, showInsurance) {
  const { currentMileage, roadTaxExpiresOn, policy, serviceDueOn, serviceDueMileage } = vehicle;
  const late = (date) => Boolean(date) && date < today();
  const serviceDetail = join(
    serviceDueOn && inDays(serviceDueOn),
    vehicle.mileageReached
      ? 'distance reached'
      : serviceDueOn && serviceDueMileage && `or at ${formatDistance(serviceDueMileage)}`,
  );
  return stats([
    { label: 'Mileage', value: currentMileage === null ? '–' : formatDistance(currentMileage) },
    {
      label: 'Road tax until',
      value: roadTaxExpiresOn ? formatDate(roadTaxExpiresOn) : '–',
      detail: roadTaxExpiresOn ? inDays(roadTaxExpiresOn) : 'Not recorded',
      urgent: late(roadTaxExpiresOn),
    },
    ...(showInsurance
      ? [
          {
            label: 'Insurance until',
            value: policy?.dueOn ? formatDate(policy.dueOn) : '–',
            detail: policy ? policy.dueOn && inDays(policy.dueOn) : 'No policy chosen',
            urgent: late(policy?.dueOn),
          },
        ]
      : []),
    {
      label: 'Next service',
      value: serviceDueOn
        ? formatDate(serviceDueOn)
        : serviceDueMileage
          ? formatDistance(serviceDueMileage)
          : '–',
      detail: serviceDetail || (serviceDueMileage ? 'by distance' : 'Not planned'),
      urgent: late(serviceDueOn) || vehicle.mileageReached,
    },
    { label: 'Spent in 12 months', value: vehicle.yearCost, show: wholeMoney },
  ]);
}

function loanCard(vehicle) {
  const { loanLender, loanReference, loanAmount, loanMonthly, loanStartsOn, loanEndsOn } = vehicle;
  if (!loanLender && loanAmount === null && loanMonthly === null && !loanEndsOn) return [];
  const left = paymentsLeft(vehicle);
  return [
    card(
      'Loan',
      factList([
        ['Bank', loanLender],
        ['Reference', loanReference],
        ['Amount', loanAmount !== null && formatMoney(loanAmount)],
        ['Every month', loanMonthly !== null && formatMoney(loanMonthly)],
        ['Started', loanStartsOn && formatDate(loanStartsOn)],
        ['Ends', loanEndsOn && formatDate(loanEndsOn)],
        [
          'Still to pay',
          left === 0
            ? 'Nothing, the loan has ended'
            : left &&
              loanMonthly !== null &&
              `About ${wholeMoney(left * loanMonthly)}, in ${left} ${left === 1 ? 'payment' : 'payments'}`,
        ],
      ]),
    ),
  ];
}

/** Everything ever paid for it, by kind. */
function costCard({ maintenance, tax }) {
  const sum = (records, field) => records.reduce((total, record) => total + record[field], 0);
  const costs = [
    ...WORK.map(([kind, label]) => ({
      label,
      value: sum(
        maintenance.filter((work) => work.kind === kind),
        'cost',
      ),
    })),
    { label: 'Road tax', value: sum(tax, 'amount') },
  ]
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.value - a.value);
  if (!costs.length) return [];
  return [
    card('Costs so far', barList(costs.map((cost) => ({ ...cost, text: wholeMoney(cost.value) })))),
  ];
}

export async function renderVehiclePage(container, { user, id }) {
  const vehicle = await api.getVehicle(id);
  const manage = can(user, 'vehicles.manage');
  const showInsurance = seesInsurance(user);
  const reload = () => renderVehiclePage(container, { user, id });
  const sell = async () => {
    const question = 'Mark this vehicle as sold? Its history stays, and reminders stop.';
    if (!vehicle.archived && !(await confirmAction(question, 'Mark as sold'))) return;
    try {
      await api.setVehicleSold(id, !vehicle.archived);
      await reload();
    } catch (error) {
      toastProblem(error);
    }
  };
  const records = (name) =>
    recordSection({
      kind: RECORDS[name],
      records: vehicle.records[name],
      manage,
      reload,
      onAdd: (values) => api.addRecord(id, name, values),
      onSave: (record, values) => api.updateRecord(id, name, record.id, values),
      onDelete: (record) => api.deleteRecord(id, name, record.id),
    });

  container.replaceChildren(
    pageHeader({
      back: ['#/vehicles', 'All vehicles'],
      title: nameOfVehicle(vehicle),
      chips: el(
        'p',
        { class: 'chips' },
        plate(vehicle.registrationNumber),
        ...(vehicle.archived ? [el('span', { class: 'chip' }, 'Sold')] : []),
      ),
      actions: manage
        ? [
            el('a', { class: 'button-link', href: `#/vehicles/${id}/edit` }, 'Edit'),
            el(
              'button',
              { type: 'button', class: 'secondary', onclick: sell },
              vehicle.archived ? 'Not sold after all' : 'Mark as sold',
            ),
          ]
        : [],
    }),
    vehicleFigures(vehicle, showInsurance),
    el(
      'div',
      { class: 'split' },
      el('div', {}, records('maintenance'), records('tax')),
      el(
        'div',
        {},
        card(
          'Vehicle',
          factList([
            ['Type', nameOf(TYPES, vehicle.type)],
            ['Year', vehicle.year && String(vehicle.year)],
            ['Colour', vehicle.colour],
            ['Owner', vehicle.owner?.name],
            ['Chassis number', vehicle.chassisNumber],
            ['Engine number', vehicle.engineNumber],
            ['Bought', vehicle.purchasedOn && formatDate(vehicle.purchasedOn)],
            ['Price', vehicle.purchasePrice !== null && formatMoney(vehicle.purchasePrice)],
            [
              'Insurance',
              vehicle.policy && link(`#/insurance/${vehicle.policy.id}`, vehicle.policy.title),
            ],
            ['Notes', vehicle.notes],
          ]),
        ),
        ...loanCard(vehicle),
        ...costCard(vehicle.records),
        records('workshops'),
        ...(seesDocuments(user)
          ? [
              card(
                'Documents',
                vehicle.documents.length
                  ? el(
                      'ul',
                      { class: 'list' },
                      ...vehicle.documents.map((document) =>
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

export async function renderVehicleEditPage(container, { user, id }) {
  const showInsurance = seesInsurance(user);
  const [vehicle, members, policies, documents] = await Promise.all([
    id ? api.getVehicle(id) : { documents: [] },
    can(user, 'members.view') ? listMembers() : [],
    showInsurance ? getOverview().then((overview) => overview.policies) : [],
    seesDocuments(user)
      ? listDocuments({ category: 'vehicle' }).then((page) => page.documents)
      : [],
  ]);
  // What is chosen now stays selectable, even if the lists no longer offer it.
  const owners = new Map([
    ...(vehicle.owner ? [[vehicle.owner.id, vehicle.owner.name]] : []),
    ...members.map((member) => [member.id, member.fullName]),
  ]);
  const covers = new Map([
    ...(vehicle.policy ? [[vehicle.policy.id, vehicle.policy.title]] : []),
    ...policies
      .filter(({ category, archived }) => category === 'vehicle' && !archived)
      .map((policy) => [policy.id, join(policy.plan ?? policy.provider, policy.policyNumber)]),
  ]);
  const steps = [
    {
      title: 'Vehicle',
      fields: [
        { name: 'registrationNumber', label: 'Registration number', maxlength: '20' },
        { name: 'type', label: 'Type', options: TYPES },
        { name: 'brand', label: 'Brand', maxlength: '60' },
        optionalField('model', 'Model', { maxlength: '80' }),
        optionalField('year', 'Year', { type: 'number', min: '1900', max: '2100' }),
        optionalField('colour', 'Colour', { maxlength: '40' }),
        optionalField('chassisNumber', 'Chassis number', { maxlength: '40' }),
        optionalField('engineNumber', 'Engine number', { maxlength: '40' }),
      ],
    },
    {
      title: 'Owner and insurance',
      fields: [
        optionalField('ownerId', 'Owner', {
          value: vehicle.owner?.id,
          options: [['', 'Not given'], ...owners],
        }),
        ...(showInsurance
          ? [
              optionalField('policyId', 'Insurance policy', {
                value: vehicle.policy?.id,
                options: [['', 'None'], ...covers],
                hint: 'Vehicle policies from the Insurance page.',
              }),
            ]
          : []),
        optionalField('purchasedOn', 'Bought on', { type: 'date' }),
        amount('purchasePrice', 'Price'),
      ],
    },
    {
      title: 'Service',
      fields: [
        distance('mileage', 'Mileage, in km', {
          hint: 'Higher readings from services are used automatically.',
        }),
        optionalField('nextServiceOn', 'Next service on', {
          type: 'date',
          hint: 'Until the first service is recorded.',
        }),
        distance('nextServiceMileage', 'Next service at, in km', {
          hint: 'Until the first service is recorded.',
        }),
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
        optionalField('loanStartsOn', 'Loan started on', { type: 'date' }),
        optionalField('loanEndsOn', 'Loan ends on', { type: 'date' }),
        optionalField('notes', 'Notes', { rows: '3', maxlength: '2000' }),
      ],
      choices: ['Documents'],
    },
  ];
  const editor = form({
    submitLabel: id ? 'Save' : 'Add vehicle',
    fields: steps
      .flatMap(({ fields }) => fields)
      .map((field) => ({ value: vehicle[field.name], ...field })),
    onSubmit: async (values) => {
      const input = { ...values, documentIds: readDocuments() };
      if (id) await api.updateVehicle(id, { ...input, version: vehicle.version });
      location.hash = `#/vehicles/${id ?? (await api.createVehicle(input))}`;
    },
  });
  const named = ({ id: documentId, title }) => ({ id: documentId, fullName: title, name: title });
  const readDocuments = addPeopleChoice(
    editor,
    documents.map(named),
    vehicle.documents.map(named),
    'Documents',
  );
  if (!id) {
    wizard(
      editor,
      steps.map((step) => ({ ...step, fields: step.fields.map(({ name }) => name) })),
    );
  }
  container.replaceChildren(
    pageHeader({
      back: [`#/vehicles${id ? `/${id}` : ''}`, 'Cancel'],
      title: id ? 'Edit vehicle' : 'Add vehicle',
    }),
    card(null, editor),
  );
}
