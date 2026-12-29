import { describe, expect, it } from 'vitest';
import { todayIn } from '../../backend/src/modules/settings/settings.service.js';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
const URL = '/api/vehicles';
const CAR = { registrationNumber: 'WXY 1234', type: 'car', brand: 'Contoh' };
const day = (offset: number) => todayIn('Asia/Kuala_Lumpur', offset);

async function create(person: Person, address: string, body: object): Promise<string> {
  const response = await person.as.post(address).send(body);
  expect(response.status).toBe(201);
  return (response.body as { data: { id: string } }).data.id;
}
interface Vehicle {
  version: number;
  records: Record<string, { id: string }[]>;
  documents: { id: string; title: string }[];
  [field: string]: unknown;
}
async function get(person: Person, id: string): Promise<Vehicle> {
  const response = await person.as.get(`${URL}/${id}`);
  expect(response.status).toBe(200);
  return (response.body as { data: { vehicle: Vehicle } }).data.vehicle;
}
const fields = (response: { body: unknown }) =>
  Object.keys((response.body as { error: { fields?: object } }).error.fields ?? {});
const policyFor = (person: Person, more: object = {}) =>
  create(person, '/api/insurance', {
    category: 'vehicle',
    provider: 'Contoh General',
    frequency: 'yearly',
    ...more,
  });
async function dashboardDue(person: Person) {
  const response = await person.as.get('/api/dashboard');
  return (
    response.body as { data: { vehicles: { active: number; due: Record<string, string>[] } } }
  ).data.vehicles;
}

it('saves, changes, sells and restores a vehicle with its records', async () => {
  const adult = await f.person('adult');
  const owner = await create(adult, '/api/members', { fullName: 'Ali' });
  const policy = await policyFor(adult, { expiresOn: day(40), renewsOn: day(30) });
  const input = {
    ...CAR,
    registrationNumber: ' wxy  1234 ',
    model: 'Satu',
    year: '2020',
    ownerId: owner,
    policyId: policy,
    mileage: '',
    purchasePrice: '50000.555',
    loanLender: 'Bank Contoh',
    loanMonthly: 600,
    loanStartsOn: '2020-01-01',
    loanEndsOn: '2029-01-01',
  };
  const id = await create(adult, URL, input);
  expect(await get(adult, id)).toMatchObject({
    registrationNumber: 'WXY 1234',
    year: 2020,
    mileage: null,
    currentMileage: null,
    purchasePrice: 50000.56,
    owner: { id: owner, name: 'Ali' },
    policy: { id: policy, title: 'Contoh General', dueOn: day(30) },
    loanEndsOn: '2029-01-01',
    archived: false,
    yearCost: 0,
  });
  const url = `${URL}/${id}`;
  const change = { ...input, colour: 'Blue', policyId: '', version: 1 };
  expect((await adult.as.put(url).send(change)).status).toBe(204);
  expect((await adult.as.put(url).send(change)).status).toBe(409);
  expect(await get(adult, id)).toMatchObject({ colour: 'Blue', policy: null, version: 2 });

  for (const [kind, record, wrong, field] of [
    [
      'maintenance',
      { kind: 'repair', title: 'Lamp', doneOn: '2024-01-01', cost: '10.5' },
      { kind: 'repair', title: 'Lamp', doneOn: '2024-01-01', nextOn: '2025-01-01' },
      'nextOn',
    ],
    ['tax', { expiresOn: '2025-01-01', amount: 90 }, { amount: 90 }, 'expiresOn'],
    ['workshops', { name: 'Bengkel', phone: '+60 3-0000' }, { name: 'B', phone: 'no' }, 'phone'],
  ] as const) {
    const recordId = await create(adult, `${url}/${kind}`, record);
    expect(fields(await adult.as.post(`${url}/${kind}`).send(wrong))).toEqual([field]);
    const one = `${url}/${kind}/${recordId}`;
    const next = { ...record, note: 'x', version: 1 };
    expect((await adult.as.put(one).send(next)).status).toBe(204);
    expect((await adult.as.put(one).send(next)).status).toBe(409);
    expect((await get(adult, id)).records[kind]).toMatchObject([{ note: 'x', version: 2 }]);
    expect((await adult.as.delete(one)).status).toBe(204);
    expect((await adult.as.delete(one)).status).toBe(404);
  }
  await adult.as.post(`${url}/sold`);
  await adult.as.post(`${url}/sold`);
  expect((await get(adult, id)).archived).toBe(true);
  await adult.as.post(`${url}/restore`);
  expect((await get(adult, id)).archived).toBe(false);
  const actions = (await f.auditActions()).filter((action) => action.startsWith('vehicles.'));
  expect(actions).toEqual([
    'vehicles.created',
    'vehicles.updated',
    ...['maintenance', 'tax', 'workshops'].flatMap((kind) =>
      ['added', 'updated', 'deleted'].map((what) => `vehicles.${kind}_${what}`),
    ),
    'vehicles.sold',
    'vehicles.restored',
  ]);
});

describe('dates, distance and costs', () => {
  it('takes them from the newest records', async () => {
    const adult = await f.person('adult');
    const id = await create(adult, URL, {
      ...CAR,
      mileage: 1000,
      nextServiceOn: day(5),
      nextServiceMileage: 5000,
    });
    const add = (kind: string, record: object) => create(adult, `${URL}/${id}/${kind}`, record);
    expect(await get(adult, id)).toMatchObject({
      serviceDueOn: day(5),
      serviceDueMileage: 5000,
      mileageReached: false,
      roadTaxExpiresOn: null,
    });
    await add('tax', { expiresOn: day(-300), paidOn: day(-665), amount: 70 });
    await add('tax', { expiresOn: day(65), paidOn: day(-300), amount: 90 });
    const work = { kind: 'service', title: 'Oil' };
    await add('maintenance', { ...work, doneOn: day(-400), mileage: 3000, cost: 500 });
    await add('maintenance', {
      ...work,
      doneOn: day(-20),
      mileage: 5200,
      cost: 200.5,
      nextOn: day(160),
      nextMileage: 10_000,
    });
    // Neither a repair nor an older service changes when the next one is.
    await add('maintenance', { kind: 'repair', title: 'Door', doneOn: day(-1), mileage: 6000 });
    await add('maintenance', { ...work, doneOn: day(-200), nextOn: day(1), nextMileage: 1 });
    expect(await get(adult, id)).toMatchObject({
      mileage: 1000,
      currentMileage: 6000,
      serviceDueOn: day(160),
      serviceDueMileage: 10_000,
      mileageReached: false,
      roadTaxExpiresOn: day(65),
      yearCost: 290.5,
    });
    expect((await dashboardDue(adult)).due).toEqual([
      { id, title: 'WXY 1234', kind: 'road_tax', dueOn: day(65) },
    ]);
  });

  it('asks for a service when the distance is reached, and forgets sold vehicles', async () => {
    const adult = await f.person('adult');
    const id = await create(adult, URL, { ...CAR, mileage: 5000, nextServiceMileage: 5000 });
    await create(adult, URL, { ...CAR, registrationNumber: 'B 2', nextServiceOn: day(-3) });
    expect((await get(adult, id)).mileageReached).toBe(true);
    const { active, due } = await dashboardDue(adult);
    expect(active).toBe(2);
    expect(due.map(({ title, dueOn }) => [title, dueOn])).toEqual([
      ['B 2', day(-3)],
      ['WXY 1234', day(0)],
    ]);
    await adult.as.post(`${URL}/${id}/sold`);
    expect((await dashboardDue(adult)).due).toHaveLength(1);
  });
});

it('knows the same plate in another spelling, except of sold vehicles', async () => {
  const adult = await f.person('adult');
  const id = await create(adult, URL, CAR);
  const same = { ...CAR, registrationNumber: 'wxy1234' };
  const refused = await adult.as.post(URL).send(same);
  expect([refused.status, fields(refused)]).toEqual([409, ['registrationNumber']]);
  await adult.as.post(`${URL}/${id}/sold`);
  await create(adult, URL, same);
  expect((await adult.as.post(`${URL}/${id}/restore`)).status).toBe(409);
});

it.each([
  [{ registrationNumber: ' ' }, 'registrationNumber'],
  [{ type: 'boat' }, 'type'],
  [{ brand: '' }, 'brand'],
  [{ year: 1800 }, 'year'],
  [{ mileage: '1.5' }, 'mileage'],
  [{ purchasePrice: -1 }, 'purchasePrice'],
  [{ loanStartsOn: '2024-02-01', loanEndsOn: '2024-01-01' }, 'loanEndsOn'],
])('refuses %j', async (wrong, field) => {
  const adult = await f.person('adult');
  const response = await adult.as.post(URL).send({ ...CAR, ...wrong });
  expect(response.status).toBe(400);
  expect(fields(response)).toEqual([field]);
});

it('keeps families apart', async () => {
  const adult = await f.person('adult');
  const viewer = await f.person('viewer');
  const stranger = await f.person('super_admin', { familyId: await f.createFamily() });
  const id = await create(adult, URL, CAR);
  const tax = { expiresOn: '2024-01-01' };
  const record = await create(adult, `${URL}/${id}/tax`, tax);
  expect((await viewer.as.get(URL)).status).toBe(403);
  expect((await viewer.as.get('/api/dashboard')).body).not.toHaveProperty('data.vehicles');
  for (const request of [
    stranger.as.get(`${URL}/${id}`),
    stranger.as.put(`${URL}/${id}`).send({ ...CAR, version: 1 }),
    stranger.as.post(`${URL}/${id}/sold`),
    stranger.as.post(`${URL}/${id}/tax`).send(tax),
    stranger.as.put(`${URL}/${id}/tax/${record}`).send({ ...tax, version: 1 }),
    stranger.as.delete(`${URL}/${id}/tax/${record}`),
  ]) {
    expect((await request).status).toBe(404);
  }
  expect((await stranger.as.get(URL)).body).toEqual({ data: { vehicles: [] } });
  // The same plate may exist in another family.
  await create(stranger, URL, CAR);
  const theirPerson = await create(stranger, '/api/members', { fullName: 'Other' });
  const theirPolicy = await policyFor(stranger);
  for (const [wrong, field] of [
    [{ ownerId: theirPerson }, 'ownerId'],
    [{ policyId: theirPolicy }, 'policyId'],
  ] as const) {
    const response = await adult.as
      .post(URL)
      .send({ ...CAR, registrationNumber: 'NEW 1', ...wrong });
    expect([response.status, fields(response)]).toEqual([409, [field]]);
  }
});

it('neither reveals nor removes what someone may not see', async () => {
  const owner = await f.person('adult');
  const other = await f.person('adult', { deny: ['insurance.view'] });
  const upload = await owner.as
    .post('/api/documents/uploads')
    .set('Content-Type', 'application/octet-stream')
    .set('X-File-Name', 'a.txt')
    .send(Buffer.from('grant'));
  const secret = await create(owner, '/api/documents', {
    title: 'Secret grant',
    uploadId: (upload.body as { data: { upload: { id: string } } }).data.upload.id,
    category: 'vehicle',
    visibility: 'private',
  });
  const policyId = await policyFor(owner);
  const id = await create(owner, URL, { ...CAR, policyId, documentIds: [secret] });
  expect(await get(other, id)).toMatchObject({ policy: null, documents: [] });
  const more = { ...CAR, registrationNumber: 'NEW 1' };
  expect(fields(await other.as.post(URL).send({ ...more, policyId }))).toEqual(['policyId']);
  expect(fields(await other.as.post(URL).send({ ...more, documentIds: [secret] }))).toEqual([
    'documentIds',
  ]);
  const change = { ...CAR, brand: 'Changed', version: 1 };
  expect((await other.as.put(`${URL}/${id}`).send(change)).status).toBe(204);
  expect(await get(owner, id)).toMatchObject({
    brand: 'Changed',
    policy: { id: policyId },
    documents: [{ id: secret }],
  });
});
