import { card, stats } from '../js/components/cards/cards.js';
import { dateChip } from '../js/components/due-list/due-list.js';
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
import { MAINTENANCE, VALUATIONS } from '../js/components/owned-item/value-records.js';
import { pageHeader } from '../js/components/page-header/page-header.js';
import { cover } from '../js/components/property-card/property-card.js';
import { tabs } from '../js/components/tabs/tabs.js';
import { settings } from '../js/core/settings.js';
import { listDocuments } from '../js/services/documents.service.js';
import { listMembers } from '../js/services/members.service.js';
import { assets, properties } from '../js/services/property.service.js';
import { el } from '../js/utils/dom.js';
import { formatDate, formatMoney, inDays, today } from '../js/utils/format.js';

const CATEGORIES = [
  ['jewellery', 'Jewellery'],
  ['electronics', 'Electronics'],
  ['appliance', 'Appliance'],
  ['furniture', 'Furniture'],
  ['collectible', 'Art or collectible'],
  ['equipment', 'Tools and equipment'],
  ['other', 'Other'],
];
const CONDITIONS = [
  ['', 'Not given'],
  ['new', 'New'],
  ['good', 'Good'],
  ['worn', 'Worn'],
  ['broken', 'Broken'],
];

const nameOf = (options, value) => options.find(([key]) => key === value)?.[1];
const can = (user, permission) => user.permissions.includes(permission);
const join = (...parts) => parts.filter(Boolean).join(' · ');
const wholeMoney = (value) => formatMoney(value, 0);
const covered = ({ warrantyUntil }) => warrantyUntil !== null && warrantyUntil >= today();
const conditionChip = ({ condition }) =>
  el(
    'span',
    { class: condition === 'broken' ? 'chip soon' : 'chip' },
    nameOf(CONDITIONS, condition),
  );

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
              cover(asset.coverId, 'inventory'),
              el(
                'div',
                {},
                link(`#/inventory/${asset.id}`, asset.name),
                ...(asset.condition === 'broken' ? [' ', conditionChip(asset)] : []),
              ),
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

const head = (user) =>
  pageHeader({
    title: 'Inventory',
    lead: 'What is in the home, what it cost and how long its warranty lasts.',
    actions: can(user, 'property.manage') ? [buttonLink('#/inventory/new', 'Add thing')] : [],
  });
const views = (warranties) =>
  tabs('View', [
    { href: '#/inventory', label: 'Everything', current: !warranties },
    { href: '#/inventory/warranties', label: 'Warranties', current: warranties },
  ]);

export async function renderInventoryPage(container, { user }) {
  const all = await assets.list();
  const things = all.filter(({ archived }) => !archived);
  const select = (id, label, options) => {
    const input = el(
      'select',
      { id, onchange: () => show() },
      ...options.map(([value, text]) => el('option', { value }, text)),
    );
    return { input, field: el('div', { class: 'field' }, el('label', { for: id }, label), input) };
  };
  /** Only what is used, so no choice leads to an empty list. */
  const used = (read) =>
    [...new Map(things.map(read).filter(Boolean))].sort(([, a], [, b]) => a.localeCompare(b));
  const search = el('input', { type: 'search', id: 'thing-search', oninput: () => show() });
  const kind = select('thing-kind', 'Kind', [
    ['', 'All kinds'],
    ...used(({ category }) => [category, nameOf(CATEGORIES, category)]),
  ]);
  const place = select('thing-place', 'Where', [
    ['', 'Everywhere'],
    ...used((thing) => {
      const where = join(thing.property?.name, thing.place);
      return where && [where, where];
    }),
  ]);
  const result = el('div');

  function show() {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = things.filter((thing) => {
      const { name, brand, model, serialNumber, owner, property, seller, notes, category } = thing;
      const where = join(property?.name, thing.place);
      const text = [name, brand, model, serialNumber, owner?.name, where, seller, notes]
        .join(' ')
        .toLowerCase();
      return (
        words.every((word) => text.includes(word)) &&
        (!kind.input.value || kind.input.value === category) &&
        (!place.input.value || place.input.value === where)
      );
    });
    result.replaceChildren(
      shown.length
        ? card(null, assetTable(shown))
        : el('p', { class: 'muted' }, 'Nothing matches.'),
    );
  }
  show();

  const broken = things.filter(({ condition }) => condition === 'broken').length;
  container.replaceChildren(
    head(user),
    ...(things.length
      ? [
          views(false),
          stats([
            { label: 'Things', value: things.length },
            {
              label: 'Value',
              value: things.reduce((sum, { value }) => sum + (value ?? 0), 0),
              show: wholeMoney,
              detail: 'newest value or price paid',
            },
            { label: 'Under warranty', value: things.filter(covered).length },
            { label: 'Broken', value: broken, detail: broken ? 'to repair or replace' : null },
          ]),
          el(
            'div',
            { class: 'filters' },
            el(
              'div',
              { class: 'field' },
              el('label', { for: 'thing-search' }, 'Search the inventory'),
              search,
            ),
            kind.field,
            place.field,
          ),
          result,
        ]
      : [
          emptyState({
            icon: 'inventory',
            title: 'Nothing here yet',
            text: 'Add appliances, electronics, furniture and valuables with their receipt and warranty. It helps with repairs, and with the insurance after a loss.',
          }),
        ]),
    ...(all.length > things.length
      ? [el('p', { class: 'links' }, link('#/inventory/former', 'Former things'))]
      : []),
  );
}

export async function renderWarrantiesPage(container, { user }) {
  const things = (await assets.list())
    .filter(({ archived, warrantyUntil }) => !archived && warrantyUntil)
    .sort((a, b) => a.warrantyUntil.localeCompare(b.warrantyUntil));
  const rows = (items) =>
    el(
      'ul',
      { class: 'due-list' },
      ...items.map((thing) =>
        el(
          'li',
          { class: 'due' },
          cover(thing.coverId, 'inventory'),
          el(
            'div',
            { class: 'due-text' },
            link(`#/inventory/${thing.id}`, thing.name),
            el(
              'div',
              { class: 'muted' },
              join(`until ${formatDate(thing.warrantyUntil)}`, thing.brand, thing.seller),
            ),
            ...(thing.warrantyContact
              ? [el('div', { class: 'muted' }, thing.warrantyContact)]
              : []),
          ),
          warrantyChip(thing),
        ),
      ),
    );
  const [active, ended] = [things.filter(covered), things.filter((thing) => !covered(thing))];
  container.replaceChildren(
    head(user),
    views(true),
    active.length
      ? card('Still under warranty', rows(active))
      : emptyState({
          icon: 'inventory',
          title: 'Nothing is under warranty',
          text: 'Enter "Warranty until" with a thing and it appears here.',
        }),
    ...(ended.length ? [card('Ended', rows(ended.reverse()))] : []),
  );
}

export async function renderFormerThingsPage(container) {
  const former = (await assets.list()).filter(({ archived }) => archived);
  container.replaceChildren(
    pageHeader({ back: ['#/inventory', 'Inventory'], title: 'Former things' }),
    former.length
      ? card(null, assetTable(former))
      : emptyState({ icon: 'inventory', title: 'Nothing here' }),
  );
}

export async function renderAssetPage(container, { user, id }) {
  const asset = await assets.get(id);
  const reload = () => renderAssetPage(container, { user, id });
  const part = itemParts(assets, asset, {
    user,
    permission: 'property.manage',
    address: '#/inventory',
    reload,
  });
  const { warrantyUntil } = asset;
  const ended = warrantyUntil && warrantyUntil < today();

  container.replaceChildren(
    pageHeader({
      back: ['#/inventory', 'Inventory'],
      title: asset.name,
      lead: join(asset.brand, asset.model),
      chips: el(
        'p',
        { class: 'chips' },
        el('span', { class: 'chip' }, nameOf(CATEGORIES, asset.category)),
        ...(asset.condition ? [conditionChip(asset)] : []),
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
      el(
        'div',
        {},
        ...part.photos,
        part.records('maintenance', MAINTENANCE),
        part.records('valuations', VALUATIONS),
      ),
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
              asset.property &&
                (settings.modules.property
                  ? link(`#/property/${asset.property.id}`, asset.property.name)
                  : asset.property.name),
            ],
            ['Notes', asset.notes],
          ]),
        ),
        ...part.documents,
      ),
    ),
  );
}

export async function renderAssetEditPage(container, { user, id }) {
  const [asset, members, homes, documents] = await Promise.all([
    id ? assets.get(id) : { documents: [] },
    can(user, 'members.view') ? listMembers() : [],
    settings.modules.property ? properties.list() : [],
    seesDocuments(user) ? listDocuments({}).then((page) => page.documents) : [],
  ]);
  // What is chosen now stays selectable, even if the lists no longer offer it.
  const choice = (current, others) => [
    ['', 'Not given'],
    ...new Map([...(current ? [[current.id, current.name]] : []), ...others]),
  ];
  const steps = [
    {
      title: 'What it is',
      fields: [
        { name: 'name', label: 'Name', maxlength: '100', hint: 'For example "Washing machine".' },
        { name: 'category', label: 'Kind', options: CATEGORIES },
        optionalField('brand', 'Brand', { maxlength: '60' }),
        optionalField('model', 'Model', { maxlength: '80' }),
        optionalField('serialNumber', 'Serial number', { maxlength: '80' }),
        optionalField('condition', 'Condition', { options: CONDITIONS }),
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
        day('warrantyUntil', 'Warranty until', { hint: 'You are reminded before it ends.' }),
        optionalField('warrantyContact', 'Warranty contact', { maxlength: '200' }),
        optionalField('notes', 'Notes', { rows: '3', maxlength: '2000' }),
      ],
      choices: ['Documents'],
    },
  ];
  editPage(container, {
    item: asset,
    steps,
    title: id ? 'Edit thing' : 'Add thing',
    back: id ? `#/inventory/${id}` : '#/inventory',
    addTo: (editor) => {
      const papers = addDocumentChoice(editor, documents, asset.documents);
      return () => ({ documentIds: papers() });
    },
    onSubmit: async (input) => {
      if (id) await assets.update(id, { ...input, version: asset.version });
      location.hash = `#/inventory/${id ?? (await assets.create(input))}`;
    },
  });
}
