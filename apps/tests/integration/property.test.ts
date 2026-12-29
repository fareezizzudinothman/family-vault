import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { todayIn } from '../../backend/src/modules/settings/settings.service.js';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
const PROPERTIES = '/api/properties';
const ASSETS = '/api/assets';
const HOME = { name: 'Home', type: 'house', usage: 'home' };
const WATCH = { name: 'Watch', category: 'jewellery' };
const day = (offset: number) => todayIn('Asia/Kuala_Lumpur', offset);

async function create(person: Person, address: string, body: object): Promise<string> {
  const response = await person.as.post(address).send(body);
  expect([address, response.status]).toEqual([address, 201]);
  return (response.body as { data: { id: string } }).data.id;
}
interface Item {
  id: string;
  version: number;
  records: Record<string, { id: string }[]>;
  documents: { id: string }[];
  photos: string[];
  [field: string]: unknown;
}
async function get(person: Person, address: string): Promise<Item> {
  const response = await person.as.get(address);
  expect(response.status).toBe(200);
  return (response.body as { data: { item: Item } }).data.item;
}
const list = async (person: Person, address: string) =>
  ((await person.as.get(address)).body as { data: { items: Item[] } }).data.items;
const fields = (response: { body: unknown }) =>
  Object.keys((response.body as { error: { fields?: object } }).error.fields ?? {});
const member = (person: Person, fullName: string) => create(person, '/api/members', { fullName });
async function photo(person: Person, color: string, visibility = 'family'): Promise<string> {
  const data = await sharp({ create: { width: 40, height: 30, channels: 3, background: color } })
    .jpeg()
    .toBuffer();
  const response = await person.as
    .post(`/api/gallery?visibility=${visibility}`)
    .set('Content-Type', 'application/octet-stream')
    .set('X-File-Name', 'a.jpg')
    .send(data);
  expect(response.status).toBe(201);
  return (response.body as { data: { id: string } }).data.id;
}

it('saves, changes, archives and restores a property', async () => {
  const adult = await f.person('adult');
  const [ali, siti] = [await member(adult, 'Ali'), await member(adult, 'Siti')];
  const policy = await create(adult, '/api/insurance', {
    category: 'home',
    provider: 'Contoh',
    frequency: 'yearly',
    expiresOn: day(50),
  });
  const input = {
    ...HOME,
    address: 'Jalan Contoh 1',
    tenure: 'leasehold',
    leaseEndsOn: '2090-01-01',
    purchasePrice: '400000.50',
    policyId: policy,
    loanMonthly: 1800,
    owners: [
      { memberId: siti, share: '40' },
      { memberId: ali, share: 60 },
    ],
  };
  const id = await create(adult, PROPERTIES, input);
  const url = `${PROPERTIES}/${id}`;
  expect(await get(adult, url)).toMatchObject({
    name: 'Home',
    tenure: 'leasehold',
    value: 400000.5,
    valuedOn: null,
    loanMonthly: 1800,
    policy: { id: policy, title: 'Contoh', dueOn: day(50) },
    owners: [
      { id: ali, name: 'Ali', share: 60 },
      { id: siti, name: 'Siti', share: 40 },
    ],
  });
  const change = { ...input, name: 'House', owners: [{ memberId: ali, share: '' }], version: 1 };
  expect((await adult.as.put(url).send(change)).status).toBe(204);
  expect((await adult.as.put(url).send(change)).status).toBe(409);
  expect(await get(adult, url)).toMatchObject({
    name: 'House',
    owners: [{ id: ali, share: null }],
    version: 2,
  });
  for (const step of ['archive', 'archive']) await adult.as.post(`${url}/${step}`);
  expect((await get(adult, url)).archived).toBe(true);
  await adult.as.post(`${url}/restore`);
  expect((await get(adult, url)).archived).toBe(false);
  const actions = (await f.auditActions()).filter((action) => action.startsWith('properties.'));
  expect(actions).toEqual([
    'properties.created',
    'properties.updated',
    'properties.archived',
    'properties.restored',
  ]);
});

it('saves, changes and archives an asset', async () => {
  const adult = await f.person('adult');
  const ali = await member(adult, 'Ali');
  const home = await create(adult, PROPERTIES, HOME);
  const input = {
    ...WATCH,
    ownerId: ali,
    propertyId: home,
    place: 'Safe',
    condition: 'good',
    purchasePrice: 900,
    warrantyUntil: day(10),
  };
  const id = await create(adult, ASSETS, input);
  const url = `${ASSETS}/${id}`;
  expect(await get(adult, url)).toMatchObject({
    owner: { id: ali, name: 'Ali' },
    property: { id: home, name: 'Home' },
    value: 900,
    condition: 'good',
  });
  const change = { ...input, propertyId: '', version: 1 };
  expect((await adult.as.put(url).send(change)).status).toBe(204);
  expect(await get(adult, url)).toMatchObject({ property: null, version: 2 });
  await adult.as.post(`${url}/archive`);
  expect(await list(adult, ASSETS)).toMatchObject([{ id, archived: true }]);
});

it.each([
  ['properties', 'valuations', { valuedOn: '2024-01-01', amount: 5 }, { amount: 5 }, 'valuedOn'],
  [
    'properties',
    'maintenance',
    { title: 'Roof', doneOn: '2024-01-01', cost: '80.5', phone: '03-1234' },
    { title: '', doneOn: '2024-01-01' },
    'title',
  ],
  [
    'properties',
    'utilities',
    { kind: 'water', frequency: 'monthly', amount: 30 },
    { kind: 'water', frequency: 'daily' },
    'frequency',
  ],
  [
    'assets',
    'maintenance',
    { title: 'New battery', doneOn: '2024-01-01', cost: '35' },
    { title: 'New battery', doneOn: '' },
    'doneOn',
  ],
  [
    'assets',
    'valuations',
    { valuedOn: '2024-01-01', amount: 5 },
    { valuedOn: '2024-01-01', amount: '' },
    'amount',
  ],
] as const)('keeps records of %s: %s', async (module, kind, record, wrong, field) => {
  const adult = await f.person('adult');
  const base = `/api/${module}`;
  const url = `${base}/${await create(adult, base, module === 'assets' ? WATCH : HOME)}`;
  const id = await create(adult, `${url}/${kind}`, record);
  expect(fields(await adult.as.post(`${url}/${kind}`).send(wrong))).toEqual([field]);
  const next = { ...record, note: 'x', version: 1 };
  expect((await adult.as.put(`${url}/${kind}/${id}`).send(next)).status).toBe(204);
  expect((await adult.as.put(`${url}/${kind}/${id}`).send(next)).status).toBe(409);
  expect((await get(adult, url)).records[kind]).toMatchObject([{ note: 'x', version: 2 }]);
  expect((await adult.as.delete(`${url}/${kind}/${id}`)).status).toBe(204);
  expect((await adult.as.delete(`${url}/${kind}/${id}`)).status).toBe(404);
  expect((await f.auditActions()).slice(-1)).toEqual([`${module}.${kind}_deleted`]);
});

it('takes the value from the newest valuation', async () => {
  const adult = await f.person('adult');
  const id = await create(adult, PROPERTIES, { ...HOME, purchasePrice: 100 });
  const add = (valuedOn: string, amount: number) =>
    create(adult, `${PROPERTIES}/${id}/valuations`, { valuedOn, amount });
  await add('2024-01-01', 300);
  await add('2020-01-01', 200);
  expect(await list(adult, PROPERTIES)).toMatchObject([{ value: 300, valuedOn: '2024-01-01' }]);
});

it('lists what has a date soon on the start page', async () => {
  const adult = await f.person('adult');
  const rented = { usage: 'rented_out', rentEndsOn: day(20) };
  const flat = await create(adult, PROPERTIES, { ...HOME, name: 'Flat', ...rented });
  // Rent dates of a home that is no longer let do not matter.
  const home = await create(adult, PROPERTIES, { ...HOME, rentEndsOn: day(3) });
  const gone = await create(adult, PROPERTIES, { ...HOME, name: 'Gone', leaseEndsOn: day(5) });
  await adult.as.post(`${PROPERTIES}/${gone}/archive`);
  const bill = { kind: 'assessment', frequency: 'half_yearly' };
  await create(adult, `${PROPERTIES}/${home}/utilities`, { ...bill, dueOn: day(-2) });
  await create(adult, `${PROPERTIES}/${home}/utilities`, { ...bill, dueOn: day(200) });
  const watch = await create(adult, ASSETS, { ...WATCH, warrantyUntil: day(30) });
  await create(adult, ASSETS, { ...WATCH, name: 'Old', warrantyUntil: day(-1) });
  const response = await adult.as.get('/api/dashboard');
  expect(response.body).toMatchObject({
    data: {
      property: {
        count: 2,
        due: [
          { kind: 'bill', id: home, title: 'Home', detail: 'assessment', dueOn: day(-2) },
          { kind: 'rent', id: flat, title: 'Flat', detail: null, dueOn: day(20) },
        ],
      },
      inventory: { count: 2, due: [{ id: watch, title: 'Watch', dueOn: day(30) }] },
    },
  });
});

describe('refuses', () => {
  const person = '11111111-1111-4111-8111-111111111111';
  const other = '22222222-2222-4222-8222-222222222222';
  it.each([
    [PROPERTIES, { name: '' }, 'name'],
    [PROPERTIES, { usage: 'castle' }, 'usage'],
    [PROPERTIES, { rentStartsOn: '2024-02-01', rentEndsOn: '2024-01-01' }, 'rentEndsOn'],
    [PROPERTIES, { loanStartsOn: '2024-02-01', loanEndsOn: '2024-01-01' }, 'loanEndsOn'],
    [PROPERTIES, { owners: [{ memberId: person }, { memberId: person }] }, 'owners'],
    [
      PROPERTIES,
      {
        owners: [
          { memberId: person, share: 60 },
          { memberId: other, share: 41 },
        ],
      },
      'owners',
    ],
    [ASSETS, { category: 'pet' }, 'category'],
    [ASSETS, { condition: 'lost' }, 'condition'],
    [ASSETS, { purchasePrice: -1 }, 'purchasePrice'],
  ])('%s %j', async (url, wrong, field) => {
    const adult = await f.person('adult');
    const valid = url === ASSETS ? WATCH : HOME;
    const response = await adult.as.post(url).send({ ...valid, ...wrong });
    expect([response.status, fields(response)]).toEqual([400, [field]]);
  });
});

it('keeps families apart', async () => {
  const adult = await f.person('adult');
  const viewer = await f.person('viewer');
  const stranger = await f.person('super_admin', { familyId: await f.createFamily() });
  const theirPerson = await member(stranger, 'Other');
  const theirHome = await create(stranger, PROPERTIES, HOME);
  const theirPolicy = await create(stranger, '/api/insurance', {
    category: 'home',
    provider: 'X',
    frequency: 'yearly',
  });
  const theirPhoto = await photo(stranger, '#123');
  const value = { valuedOn: '2024-01-01', amount: 1 };
  for (const [url, valid] of [
    [PROPERTIES, HOME],
    [ASSETS, WATCH],
  ] as const) {
    const id = await create(adult, url, valid);
    const record = await create(adult, `${url}/${id}/valuations`, value);
    expect((await viewer.as.get(url)).status).toBe(403);
    for (const request of [
      stranger.as.get(`${url}/${id}`),
      stranger.as.put(`${url}/${id}`).send({ ...valid, version: 1 }),
      stranger.as.put(`${url}/${id}/photos`).send({ mediaIds: [] }),
      stranger.as.post(`${url}/${id}/archive`),
      stranger.as.post(`${url}/${id}/valuations`).send(value),
      stranger.as.put(`${url}/${id}/valuations/${record}`).send({ ...value, version: 1 }),
      stranger.as.delete(`${url}/${id}/valuations/${record}`),
    ]) {
      expect((await request).status).toBe(404);
    }
    const foreign = await adult.as.put(`${url}/${id}/photos`).send({ mediaIds: [theirPhoto] });
    expect([foreign.status, fields(foreign)]).toEqual([409, ['mediaIds']]);
    expect((await list(stranger, url)).map((item) => item.id)).not.toContain(id);
  }
  for (const [url, wrong, field] of [
    [PROPERTIES, { ...HOME, owners: [{ memberId: theirPerson }] }, 'owners'],
    [PROPERTIES, { ...HOME, policyId: theirPolicy }, 'policyId'],
    [ASSETS, { ...WATCH, ownerId: theirPerson }, 'ownerId'],
    [ASSETS, { ...WATCH, propertyId: theirHome }, 'propertyId'],
  ] as const) {
    const response = await adult.as.post(url).send(wrong);
    expect([response.status, fields(response)]).toEqual([409, [field]]);
  }
  // Nothing is left of the refused property.
  expect(await list(adult, PROPERTIES)).toHaveLength(1);
});

it('neither reveals nor removes what someone may not see', async () => {
  const owner = await f.person('adult');
  const other = await f.person('adult', { deny: ['insurance.view'] });
  const secret = await photo(owner, '#a11', 'private');
  const shared = await photo(owner, '#1a1');
  const policyId = await create(owner, '/api/insurance', {
    category: 'home',
    provider: 'X',
    frequency: 'yearly',
  });
  const id = await create(owner, PROPERTIES, { ...HOME, policyId });
  const url = `${PROPERTIES}/${id}`;
  const put = await owner.as.put(`${url}/photos`).send({ mediaIds: [secret, shared] });
  expect(put.status).toBe(204);
  expect((await get(owner, url)).photos.sort()).toEqual([secret, shared].sort());
  expect(await get(other, url)).toMatchObject({ photos: [shared], policy: null });
  expect(await list(other, PROPERTIES)).toMatchObject([{ coverId: shared, policy: null }]);

  expect((await other.as.post(PROPERTIES).send({ ...HOME, policyId })).status).toBe(409);
  expect((await other.as.put(url).send({ ...HOME, name: 'New', version: 1 })).status).toBe(204);
  expect((await other.as.put(`${url}/photos`).send({ mediaIds: [] })).status).toBe(204);
  expect(await get(owner, url)).toMatchObject({
    name: 'New',
    policy: { id: policyId },
    photos: [secret],
  });
  // A photo in the trash is not shown.
  await owner.as.post(`/api/gallery/${secret}/trash`);
  expect(await list(owner, PROPERTIES)).toMatchObject([{ coverId: null }]);
});
