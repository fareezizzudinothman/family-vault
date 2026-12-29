import { expect, it } from 'vitest';
import { addMonths } from '../../backend/src/modules/calendar/recurrence.js';
import { todayIn } from '../../backend/src/modules/settings/settings.service.js';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
const URL = '/api/subscriptions';
const FILMS = { name: 'Films', kind: 'streaming', amount: '45.90', frequency: 'monthly' };
const day = (offset: number) => todayIn('Asia/Kuala_Lumpur', offset);
type Item = Record<string, unknown> & { id: string };

async function create(person: Person, address: string, body: object): Promise<string> {
  const response = await person.as.post(address).send(body);
  expect([address, response.status, response.text]).toEqual([address, 201, response.text]);
  return (response.body as { data: { id: string } }).data.id;
}
const list = async (person: Person) =>
  ((await person.as.get(URL)).body as { data: { items: Item[] } }).data.items;
const due = async (person: Person) =>
  ((await person.as.get('/api/dashboard')).body as { data: { subscriptions?: { due: Item[] } } })
    .data.subscriptions?.due;

it('saves, changes and archives a subscription', async () => {
  const adult = await f.person('adult');
  const ali = await create(adult, '/api/members', { fullName: 'Ali' });
  const input = { ...FILMS, provider: 'Contoh', payerId: ali, startedOn: '2024-01-31' };
  const id = await create(adult, URL, input);
  expect((await adult.as.get(`${URL}/${id}`)).body).toMatchObject({
    data: {
      item: {
        name: 'Films',
        amount: 45.9,
        payer: { id: ali, name: 'Ali' },
        nextOn: null,
        ended: false,
        monthlyNow: 45.9,
        documents: [],
      },
    },
  });
  const change = { ...FILMS, frequency: 'yearly', amount: 120, version: 1 };
  expect((await adult.as.put(`${URL}/${id}`).send(change)).status).toBe(204);
  expect((await adult.as.put(`${URL}/${id}`).send(change)).status).toBe(409);
  await adult.as.post(`${URL}/${id}/archive`);
  expect(await list(adult)).toMatchObject([{ id, archived: true, payer: null, monthlyNow: 10 }]);
  expect((await f.auditActions()).slice(1)).toEqual(
    ['created', 'updated', 'archived'].map((event) => `subscriptions.${event}`),
  );
});

it('moves the renewal on by itself and reminds of those that are not monthly', async () => {
  const adult = await f.person('adult');
  const past = day(-3);
  const add = (name: string, more: object) => create(adult, URL, { ...FILMS, name, ...more });
  await add('Monthly', { renewsOn: past });
  const yearly = await add('Yearly', {
    frequency: 'yearly',
    renewsOn: addMonths(day(20), -24),
  });
  await add('Cancelled', { frequency: 'yearly', renewsOn: day(10), endsOn: day(10) });
  await add('Ended', { frequency: 'yearly', renewsOn: day(10), endsOn: day(-1) });
  const gone = await add('Gone', { frequency: 'yearly', renewsOn: day(10) });
  await adult.as.post(`${URL}/${gone}/archive`);
  await add('Far', { frequency: 'yearly', renewsOn: day(200) });
  const items = new Map((await list(adult)).map((item) => [item.name, item]));
  expect(items.get('Monthly')).toMatchObject({ renewsOn: past, nextOn: addMonths(past, 1) });
  expect(items.get('Cancelled')).toMatchObject({ nextOn: null, ended: false });
  expect(items.get('Ended')).toMatchObject({ ended: true, monthlyNow: 0 });
  const dueOn = items.get('Yearly')!.nextOn;
  expect(dueOn).toBe(addMonths(addMonths(day(20), -24), 24));
  expect(await due(adult)).toEqual([{ id: yearly, title: 'Yearly', dueOn }]);
  expect((await adult.as.get('/api/reminders')).body).toMatchObject({
    data: { reminders: [{ source: 'subscription', section: 'subscriptions', title: 'Yearly' }] },
  });
});

it('counts in the finances only for people who may see both', async () => {
  const admin = await f.person('super_admin');
  const other = await f.person('adult', {
    allow: ['finances.view'],
    deny: ['subscriptions.view'],
  });
  await create(admin, URL, { ...FILMS, amount: 120, frequency: 'yearly' });
  expect((await admin.as.get('/api/finances')).body).toMatchObject({
    data: {
      monthly: [{ source: 'subscription', name: 'Films', amount: 10 }],
      totals: { monthly: 10 },
      missing: [],
    },
  });
  expect((await other.as.get('/api/finances')).body).toMatchObject({
    data: { monthly: [], missing: ['subscriptions'] },
  });
  expect(await due(other)).toBeUndefined();
});

it('keeps families and roles apart', async () => {
  const adult = await f.person('adult');
  const stranger = await f.person('super_admin', { familyId: await f.createFamily() });
  const theirs = await create(stranger, '/api/members', { fullName: 'Other' });
  const id = await create(adult, URL, FILMS);
  expect(await list(stranger)).toEqual([]);
  for (const request of [
    stranger.as.get(`${URL}/${id}`),
    stranger.as.put(`${URL}/${id}`).send({ ...FILMS, version: 1 }),
    stranger.as.post(`${URL}/${id}/archive`),
    adult.as.put(`${URL}/${id}/photos`).send({ mediaIds: [] }),
  ]) {
    expect((await request).status).toBe(404);
  }
  expect((await adult.as.post(URL).send({ ...FILMS, payerId: theirs })).status).toBe(409);
  for (const role of ['viewer', 'child'] as const) {
    expect((await (await f.person(role)).as.get(URL)).status).toBe(403);
  }
});

it.each([
  [{ name: '' }, 'name'],
  [{ amount: '' }, 'amount'],
  [{ frequency: 'daily' }, 'frequency'],
  [{ startedOn: '2024-02-01', endsOn: '2024-01-01' }, 'endsOn'],
])('refuses %j', async (wrong, field) => {
  const adult = await f.person('adult');
  const response = await adult.as.post(URL).send({ ...FILMS, ...wrong });
  const { error } = response.body as { error: { fields: object } };
  expect([response.status, Object.keys(error.fields)]).toEqual([400, [field]]);
});
