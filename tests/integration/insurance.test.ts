import { expect, it } from 'vitest';
import { todayIn } from '../../backend/src/modules/settings/settings.service.js';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
const URL = '/api/insurance';
const POLICY = { category: 'medical', provider: 'Contoh', frequency: 'monthly' };
const day = (offset: number) => todayIn('Asia/Kuala_Lumpur', offset);

async function create(person: Person, address: string, body: object): Promise<string> {
  const response = await person.as.post(address).send(body);
  expect(response.status).toBe(201);
  return (response.body as { data: { id: string } }).data.id;
}
const member = (person: Person, fullName: string, more: object = {}) =>
  create(person, '/api/members', { fullName, ...more });
interface Policy {
  version: number;
  records: Record<string, { id: string }[]>;
  documents: { id: string; title: string }[];
  [field: string]: unknown;
}
async function get(person: Person, id: string): Promise<Policy> {
  const response = await person.as.get(`${URL}/${id}`);
  expect(response.status).toBe(200);
  return (response.body as { data: { policy: Policy } }).data.policy;
}
const fields = (response: { body: unknown }) =>
  Object.keys((response.body as { error: { fields?: object } }).error.fields ?? {});
async function document(person: Person, title: string, more: object = {}): Promise<string> {
  const upload = await person.as
    .post('/api/documents/uploads')
    .set('Content-Type', 'application/octet-stream')
    .set('X-File-Name', 'a.txt')
    .send(Buffer.from(title));
  const uploadId = (upload.body as { data: { upload: { id: string } } }).data.upload.id;
  return create(person, '/api/documents', { title, uploadId, category: 'insurance', ...more });
}

it('adds up the active policies, per kind and per person', async () => {
  const adult = await f.person('adult');
  const ali = await member(adult, 'Ali', { dateOfBirth: '1980-01-01' });
  const siti = await member(adult, 'Siti', { dateOfBirth: '1985-01-01' });
  await member(adult, 'Late', { dateOfDeath: '2020-01-01' });
  const add = (more: object) => create(adult, URL, { ...POLICY, ...more });
  await add({ coverageAmount: '100000', premiumAmount: '99.99', insuredIds: [ali, siti] });
  await add({
    category: 'life',
    coverageAmount: 50000,
    premiumAmount: 300,
    frequency: 'quarterly',
    insuredIds: [ali],
    renewsOn: day(10),
  });
  await add({
    category: 'travel',
    coverageAmount: 7,
    premiumAmount: 80,
    frequency: 'single',
    expiresOn: day(0),
  });
  await add({
    category: 'home',
    coverageAmount: 9,
    premiumAmount: 9,
    expiresOn: day(-1),
    insuredIds: [siti],
  });
  const ended = await add({
    category: 'home',
    coverageAmount: 9,
    premiumAmount: 9,
    renewsOn: day(1),
  });
  await adult.as.post(`${URL}/${ended}/end`);

  const { totals, policies } = (
    (await adult.as.get(URL)).body as { data: { totals: object; policies: object[] } }
  ).data;
  expect(policies).toHaveLength(5);
  expect(totals).toEqual({
    active: 3,
    coverage: 150007,
    yearlyPremium: 2399.88,
    categories: [
      { category: 'medical', count: 1, coverage: 100000 },
      { category: 'life', count: 1, coverage: 50000 },
      { category: 'travel', count: 1, coverage: 7 },
    ],
    people: [
      {
        id: ali,
        name: 'Ali',
        coverage: 150000,
        categories: expect.arrayContaining(['medical', 'life']) as string[],
      },
      { id: siti, name: 'Siti', coverage: 100000, categories: ['medical'] },
    ],
  });
  const start = await adult.as.get('/api/dashboard');
  const { due } = (start.body as { data: { insurance: { due: { dueOn: string }[] } } }).data
    .insurance;
  // The expired one still needs attention, the ended one does not.
  expect(due.map(({ dueOn }) => dueOn)).toEqual([day(-1), day(0), day(10)]);
});

it('saves, changes, ends and restores a policy with payments and claims', async () => {
  const adult = await f.person('adult');
  const ali = await member(adult, 'Ali');
  const input = {
    ...POLICY,
    plan: 'Card',
    policyNumber: 'P-1',
    holderId: ali,
    insuredIds: [ali],
    coverageAmount: '',
    startsOn: '2020-01-01',
    agentEmail: 'agent@example.com',
  };
  const id = await create(adult, URL, input);
  expect(await get(adult, id)).toMatchObject({
    plan: 'Card',
    coverageAmount: null,
    holder: { id: ali, name: 'Ali' },
    insured: [{ id: ali, name: 'Ali' }],
    active: true,
  });
  const url = `${URL}/${id}`;
  const change = { ...input, plan: 'Card 2', insuredIds: [], version: 1 };
  expect((await adult.as.put(url).send(change)).status).toBe(204);
  expect((await adult.as.put(url).send(change)).status).toBe(409);
  expect(await get(adult, id)).toMatchObject({ plan: 'Card 2', insured: [], version: 2 });

  for (const [kind, record, wrong, field] of [
    [
      'payments',
      { paidOn: '2024-01-01', amount: '10.5' },
      { paidOn: '2024-01-01', amount: '' },
      'amount',
    ],
    [
      'claims',
      { title: 'Visit', status: 'paid', claimedOn: '2024-01-01', amount: 80 },
      { title: 'A', status: 'lost', claimedOn: '2024-01-01' },
      'status',
    ],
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
  await adult.as.post(`${url}/end`);
  await adult.as.post(`${url}/end`);
  expect(await get(adult, id)).toMatchObject({ archived: true, active: false });
  await adult.as.post(`${url}/restore`);
  expect((await get(adult, id)).archived).toBe(false);
  expect((await f.auditActions()).slice(-9)).toEqual([
    'insurance.updated',
    'insurance.payments_added',
    'insurance.payments_updated',
    'insurance.payments_deleted',
    'insurance.claims_added',
    'insurance.claims_updated',
    'insurance.claims_deleted',
    'insurance.ended',
    'insurance.restored',
  ]);
});

it.each([
  [{ provider: '' }, 'provider'],
  [{ category: 'pets' }, 'category'],
  [{ coverageAmount: '-5' }, 'coverageAmount'],
  [{ startsOn: '2024-02-01', expiresOn: '2024-01-01' }, 'expiresOn'],
  [{ agentPhone: 'call' }, 'agentPhone'],
])('refuses %j', async (wrong, field) => {
  const adult = await f.person('adult');
  const response = await adult.as.post(URL).send({ ...POLICY, ...wrong });
  expect(response.status).toBe(400);
  expect(fields(response)).toEqual([field]);
});

it('keeps families apart', async () => {
  const adult = await f.person('adult');
  const viewer = await f.person('viewer');
  const stranger = await f.person('super_admin', { familyId: await f.createFamily() });
  const theirs = await member(stranger, 'Other');
  const id = await create(adult, URL, POLICY);
  const paid = { paidOn: '2024-01-01', amount: 1 };
  const payment = await create(adult, `${URL}/${id}/payments`, paid);
  expect((await viewer.as.get(URL)).status).toBe(403);
  for (const request of [
    stranger.as.get(`${URL}/${id}`),
    stranger.as.put(`${URL}/${id}`).send({ ...POLICY, version: 1 }),
    stranger.as.post(`${URL}/${id}/end`),
    stranger.as.post(`${URL}/${id}/payments`).send(paid),
    stranger.as.put(`${URL}/${id}/payments/${payment}`).send({ ...paid, version: 1 }),
    stranger.as.delete(`${URL}/${id}/payments/${payment}`),
  ]) {
    expect((await request).status).toBe(404);
  }
  expect((await stranger.as.get(URL)).body).toMatchObject({ data: { policies: [] } });
  for (const [wrong, field] of [
    [{ holderId: theirs }, 'holderId'],
    [{ insuredIds: [theirs] }, 'insuredIds'],
  ] as const) {
    const response = await adult.as.post(URL).send({ ...POLICY, ...wrong });
    expect(response.status).toBe(409);
    expect(fields(response)).toEqual([field]);
  }
});

it("neither reveals nor removes someone else's private document", async () => {
  const owner = await f.person('adult');
  const other = await f.person('adult');
  const secret = await document(owner, 'Secret letter', { visibility: 'private' });
  const shared = await document(owner, 'Policy schedule');
  const refused = await other.as.post(URL).send({ ...POLICY, documentIds: [secret] });
  expect(fields(refused)).toEqual(['documentIds']);
  const id = await create(owner, URL, { ...POLICY, documentIds: [secret, shared] });
  const titles = async (person: Person) =>
    (await get(person, id)).documents.map(({ title }) => title);
  expect(await titles(owner)).toEqual(['Policy schedule', 'Secret letter']);
  expect(await titles(other)).toEqual(['Policy schedule']);
  const change = { ...POLICY, documentIds: [], version: 1 };
  expect((await other.as.put(`${URL}/${id}`).send(change)).status).toBe(204);
  expect(await titles(owner)).toEqual(['Secret letter']);
  expect(await titles(other)).toEqual([]);
});
