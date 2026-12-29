import { describe, expect, it } from 'vitest';
import { todayIn } from '../../backend/src/modules/settings/settings.service.js';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
const SAVINGS = '/api/finances/savings';
const LOANS = '/api/finances/loans';
const COMMITMENTS = '/api/finances/commitments';
const SAVING = { name: 'Savings', kind: 'savings' };
const LOAN = { name: 'Study loan', kind: 'education' };
const COMMITMENT = { name: 'Lessons', kind: 'school', amount: 100, frequency: 'monthly' };
const VALID: Record<string, object> = {
  [SAVINGS]: SAVING,
  [LOANS]: LOAN,
  [COMMITMENTS]: COMMITMENT,
};
const day = (offset: number) => todayIn('Asia/Kuala_Lumpur', offset);

async function create(person: Person, address: string, body: object): Promise<string> {
  const response = await person.as.post(address).send(body);
  expect([address, response.status]).toEqual([address, 201]);
  return (response.body as { data: { id: string } }).data.id;
}
interface Item {
  id: string;
  records: Record<string, object[]>;
  [field: string]: unknown;
}
async function get(person: Person, address: string): Promise<Item> {
  const response = await person.as.get(address);
  expect(response.status).toBe(200);
  return (response.body as { data: { item: Item } }).data.item;
}
interface Line {
  source: string;
  name: string;
  kind: string;
  amount: number | null;
  estimated: boolean;
}
interface Overview {
  assets: Line[];
  liabilities: Line[];
  monthly: Line[];
  totals: Record<string, number>;
  missing: string[];
  former: number;
}
async function overview(person: Person): Promise<Overview> {
  const response = await person.as.get('/api/finances');
  expect(response.status).toBe(200);
  return (response.body as { data: Overview }).data;
}
const brief = (lines: Line[]) => lines.map(({ source, kind, amount }) => [source, kind, amount]);
const fields = (response: { body: unknown }) =>
  Object.keys((response.body as { error: { fields?: object } }).error.fields ?? {});

it.each([
  [
    SAVINGS,
    { kind: 'gold', lastDigits: '1234', grams: '12.5', paidIn: 90, maturesOn: '2030-01-01' },
    'ownerId',
    'owner',
  ],
  [
    LOANS,
    { lender: 'Bank', amount: 900, monthly: '30.5', interestRate: 3.25 },
    'borrowerId',
    'borrower',
  ],
  [COMMITMENTS, { payee: 'School', nextOn: day(5), endsOn: '2090-01-01' }, 'payerId', 'payer'],
] as const)('saves, changes, archives and restores: %s', async (address, more, field, person) => {
  const admin = await f.person('family_admin');
  const ali = await create(admin, '/api/members', { fullName: 'Ali' });
  const input = { ...VALID[address], ...more, [field]: ali };
  const id = await create(admin, address, input);
  const url = `${address}/${id}`;
  const saved = await get(admin, url);
  expect(saved).toMatchObject({
    ...Object.fromEntries(
      Object.entries({ ...VALID[address], ...more }).map(([key, value]) => [
        key,
        ['grams', 'monthly'].includes(key) ? Number(value) : value,
      ]),
    ),
    [person]: { id: ali, name: 'Ali' },
    documents: [],
    version: 1,
  });
  expect(saved).not.toHaveProperty('photos');
  const change = { ...input, name: 'New', [field]: '', version: 1 };
  expect((await admin.as.put(url).send(change)).status).toBe(204);
  expect((await admin.as.put(url).send(change)).status).toBe(409);
  expect(await get(admin, url)).toMatchObject({ name: 'New', [person]: null, version: 2 });
  // These have no photos.
  expect((await admin.as.put(`${url}/photos`).send({ mediaIds: [] })).status).toBe(404);
  await admin.as.post(`${url}/archive`);
  expect(await overview(admin)).toMatchObject({
    assets: [],
    liabilities: [],
    monthly: [],
    former: 1,
  });
  await admin.as.post(`${url}/restore`);
  expect((await overview(admin)).former).toBe(0);
  const table = address.split('/').at(-1);
  expect((await f.auditActions()).slice(1)).toEqual(
    ['created', 'updated', 'archived', 'restored'].map((event) => `${table}.${event}`),
  );
});

it.each([
  [SAVINGS, 'balances', { notedOn: '2024-01-01', amount: 5 }, 'notedOn'],
  [LOANS, 'payments', { paidOn: '2024-01-01', amount: 5, balanceAfter: 7 }, 'paidOn'],
  [COMMITMENTS, 'payments', { paidOn: '2024-01-01', amount: 5, nextOn: '2024-02-01' }, 'paidOn'],
])('keeps records of %s', async (address, kind, record, dateField) => {
  const admin = await f.person('family_admin');
  const url = `${address}/${await create(admin, address, VALID[address]!)}`;
  const id = await create(admin, `${url}/${kind}`, record);
  for (const wrong of [{ amount: '' }, { [dateField]: day(5) }]) {
    const response = await admin.as.post(`${url}/${kind}`).send({ ...record, ...wrong });
    expect([response.status, fields(response)]).toEqual([400, Object.keys(wrong)]);
  }
  const next = { ...record, note: 'x', version: 1 };
  expect((await admin.as.put(`${url}/${kind}/${id}`).send(next)).status).toBe(204);
  expect((await admin.as.put(`${url}/${kind}/${id}`).send(next)).status).toBe(409);
  expect((await get(admin, url)).records[kind]).toMatchObject([{ ...record, note: 'x' }]);
  expect((await admin.as.delete(`${url}/${kind}/${id}`)).status).toBe(204);
  expect((await admin.as.delete(`${url}/${kind}/${id}`)).status).toBe(404);
});

it('takes balances and dates from the newest record', async () => {
  const admin = await f.person('family_admin');
  const saving = `${SAVINGS}/${await create(admin, SAVINGS, { ...SAVING, paidIn: 100 })}`;
  expect(await get(admin, saving)).toMatchObject({ value: 100, valuedOn: null });
  await create(admin, `${saving}/balances`, { notedOn: '2024-05-01', amount: 300 });
  await create(admin, `${saving}/balances`, { notedOn: '2020-01-01', amount: 200 });
  expect(await get(admin, saving)).toMatchObject({ value: 300, valuedOn: '2024-05-01' });

  const loan = `${LOANS}/${await create(admin, LOANS, { ...LOAN, amount: 1000, monthly: 50 })}`;
  const pay = (paidOn: string, more: object) =>
    create(admin, `${loan}/payments`, { paidOn, amount: 50, ...more });
  await pay('2024-01-01', {});
  expect(await get(admin, loan)).toMatchObject({ outstanding: 950, estimated: true, paid: 50 });
  await pay('2024-02-01', { balanceAfter: 912.5 });
  await pay('2024-03-01', {});
  expect(await get(admin, loan)).toMatchObject({
    outstanding: 912.5,
    estimated: false,
    balanceOn: '2024-02-01',
    paid: 150,
    monthlyNow: 50,
  });

  const input = { ...COMMITMENT, frequency: 'quarterly', nextOn: day(3), endsOn: day(60) };
  const commitment = `${COMMITMENTS}/${await create(admin, COMMITMENTS, input)}`;
  expect(await get(admin, commitment)).toMatchObject({ dueOn: day(3), ended: false });
  expect((await get(admin, commitment)).monthlyNow).toBeCloseTo(33.33, 2);
  // The date after the last payment is not due any more.
  await create(admin, `${commitment}/payments`, { paidOn: day(0), amount: 1, nextOn: day(93) });
  expect(await get(admin, commitment)).toMatchObject({ dueOn: null });
});

it('adds up what the family owns, owes and pays, from all modules', async () => {
  const admin = await f.person('family_admin');
  await create(admin, SAVINGS, { ...SAVING, paidIn: 1000 });
  await create(admin, LOANS, { ...LOAN, amount: 500, monthly: 25 });
  await create(admin, LOANS, { ...LOAN, name: 'Unknown', kind: 'personal' });
  await create(admin, LOANS, { ...LOAN, amount: 9, monthly: 9, endsOn: '2020-01-01' });
  await create(admin, COMMITMENTS, { ...COMMITMENT, amount: 1200, frequency: 'yearly' });
  await create(admin, COMMITMENTS, { ...COMMITMENT, endsOn: '2020-01-01' });
  const home = { name: 'Home', type: 'house', usage: 'home', purchasePrice: 300_000 };
  const bank = { loanLender: 'Bank', loanAmount: 200_000, loanMonthly: 1500 };
  const house = await create(admin, '/api/properties', { ...home, ...bank });
  // A rented home is neither owned nor owed, but its rent is paid.
  await create(admin, '/api/properties', { ...home, ...bank, usage: 'rented', rentMonthly: 700 });
  const sold = await create(admin, '/api/properties', { ...home, ...bank });
  for (const id of [house, sold]) {
    const bill = { kind: 'assessment', frequency: 'half_yearly', amount: 600 };
    await create(admin, `/api/properties/${id}/utilities`, bill);
  }
  await admin.as.post(`/api/properties/${sold}/archive`);
  await create(admin, '/api/assets', { name: 'Ring', category: 'jewellery', purchasePrice: 400 });
  const car = { type: 'car', brand: 'Contoh', purchasePrice: 90_000 };
  await create(admin, '/api/vehicles', {
    ...car,
    registrationNumber: 'A 1',
    model: 'One',
    currentValue: 50_000,
    loanMonthly: 800,
    loanEndsOn: day(3),
  });
  await create(admin, '/api/vehicles', { ...car, registrationNumber: 'A 2' });
  const policy = { category: 'life', provider: 'X', premiumAmount: 300 };
  await create(admin, '/api/insurance', { ...policy, frequency: 'quarterly' });
  await create(admin, '/api/insurance', { ...policy, frequency: 'single' });
  await create(admin, '/api/insurance', {
    ...policy,
    frequency: 'monthly',
    expiresOn: '2020-01-01',
  });

  const all = await overview(admin);
  expect(brief(all.assets)).toEqual([
    ['property', 'property', 300_000],
    ['vehicle', 'vehicle', 90_000],
    ['vehicle', 'vehicle', 50_000],
    ['saving', 'savings', 1000],
    ['asset', 'asset', 400],
  ]);
  expect(all.assets.map(({ estimated }) => estimated)).toEqual([true, true, false, true, true]);
  expect(brief(all.liabilities)).toEqual([
    ['property', 'housing', 200_000],
    ['vehicle', 'vehicle', 800],
    ['loan', 'education', 500],
    ['loan', 'personal', null],
  ]);
  expect(brief(all.monthly)).toEqual([
    ['property', 'loan', 1500],
    ['vehicle', 'loan', 800],
    ['property', 'rent', 700],
    ['property', 'bills', 100],
    ['commitment', 'school', 100],
    ['policy', 'insurance', 100],
    ['loan', 'loan', 25],
  ]);
  expect(all.totals).toEqual({
    assets: 441_400,
    liabilities: 201_300,
    netWorth: 240_100,
    monthly: 3325,
  });
  expect(all.missing).toEqual([]);

  // Someone who may not see the other modules learns nothing from them.
  const limited = await f.person('viewer', { allow: ['finances.view'] });
  const theirs = await overview(limited);
  expect(theirs.missing).toEqual([
    'property',
    'inventory',
    'vehicles',
    'insurance',
    'subscriptions',
  ]);
  expect(theirs.totals).toEqual({ assets: 1000, liabilities: 500, netWorth: 500, monthly: 125 });
  expect(JSON.stringify(theirs)).not.toMatch(/Home|Contoh|Ring/);
});

it('shows payments and savings that mature on the start page', async () => {
  const admin = await f.person('family_admin');
  const commitment = await create(admin, COMMITMENTS, { ...COMMITMENT, nextOn: day(-2) });
  await create(admin, COMMITMENTS, { ...COMMITMENT, nextOn: day(200) });
  await create(admin, COMMITMENTS, COMMITMENT);
  const saving = await create(admin, SAVINGS, { ...SAVING, maturesOn: day(20) });
  const matured = await create(admin, SAVINGS, { ...SAVING, maturesOn: day(-9) });
  const due = async (person: Person) =>
    ((await person.as.get('/api/dashboard')).body as { data: { finances?: { due: object[] } } })
      .data.finances?.due;
  const entry = (kind: string, id: string, title: string, offset: number) => ({
    kind,
    id,
    title,
    dueOn: day(offset),
  });
  const later = [
    entry('commitment', commitment, 'Lessons', -2),
    entry('maturity', saving, 'Savings', 20),
  ];
  expect(await due(admin)).toEqual([entry('maturity', matured, 'Savings', -9), ...later]);
  // A balance since then shows that it was dealt with.
  await create(admin, `${SAVINGS}/${matured}/balances`, { notedOn: day(-1), amount: 1 });
  expect(await due(admin)).toEqual(later);
  expect(await due(await f.person('adult'))).toBeUndefined();
});

describe('refuses', () => {
  it.each([
    [SAVINGS, { name: '' }, 'name'],
    [SAVINGS, { lastDigits: '1234567890' }, 'lastDigits'],
    [SAVINGS, { paidIn: -1 }, 'paidIn'],
    [LOANS, { startsOn: '2024-02-01', endsOn: '2024-01-01' }, 'endsOn'],
    [LOANS, { interestRate: 101 }, 'interestRate'],
    [COMMITMENTS, { amount: '' }, 'amount'],
    [COMMITMENTS, { frequency: 'daily' }, 'frequency'],
  ])('%s %j', async (address, wrong, field) => {
    const admin = await f.person('family_admin');
    const response = await admin.as.post(address).send({ ...VALID[address], ...wrong });
    expect([response.status, fields(response)]).toEqual([400, [field]]);
  });
});

it('is closed to adults until an administrator allows it', async () => {
  const adult = await f.person('adult');
  const reader = await f.person('adult', { allow: ['finances.view'] });
  const admin = await f.person('family_admin');
  expect((await adult.as.get('/api/finances')).status).toBe(403);
  expect((await reader.as.get('/api/finances')).status).toBe(200);
  for (const [address, valid] of Object.entries(VALID)) {
    const id = await create(admin, address, valid);
    expect((await adult.as.get(address)).status).toBe(403);
    expect((await adult.as.get(`${address}/${id}`)).status).toBe(403);
    expect((await reader.as.get(`${address}/${id}`)).status).toBe(200);
    expect((await reader.as.post(address).send(valid)).status).toBe(403);
    expect((await reader.as.post(`${address}/${id}/archive`)).status).toBe(403);
  }
});

it('keeps families apart', async () => {
  const admin = await f.person('family_admin');
  const stranger = await f.person('super_admin', { familyId: await f.createFamily() });
  const theirPerson = await create(stranger, '/api/members', { fullName: 'Other' });
  for (const [address, kind, person, record] of [
    [SAVINGS, 'balances', 'ownerId', { notedOn: '2024-01-01', amount: 1 }],
    [LOANS, 'payments', 'borrowerId', { paidOn: '2024-01-01', amount: 1 }],
    [COMMITMENTS, 'payments', 'payerId', { paidOn: '2024-01-01', amount: 1 }],
  ] as const) {
    const valid = VALID[address]!;
    const url = `${address}/${await create(admin, address, valid)}`;
    const recordId = await create(admin, `${url}/${kind}`, record);
    for (const request of [
      stranger.as.get(url),
      stranger.as.put(url).send({ ...valid, version: 1 }),
      stranger.as.post(`${url}/archive`),
      stranger.as.post(`${url}/${kind}`).send(record),
      stranger.as.put(`${url}/${kind}/${recordId}`).send({ ...record, version: 1 }),
      stranger.as.delete(`${url}/${kind}/${recordId}`),
    ]) {
      expect((await request).status).toBe(404);
    }
    const foreign = await admin.as.post(address).send({ ...valid, [person]: theirPerson });
    expect([foreign.status, fields(foreign)]).toEqual([409, [person]]);
  }
  expect(await overview(stranger)).toMatchObject({ assets: [], liabilities: [], monthly: [] });
});
