import { expect, it } from 'vitest';
import { addDays } from '../../backend/src/modules/calendar/recurrence.js';
import { todayIn } from '../../backend/src/modules/settings/settings.service.js';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
const EVENTS = '/api/calendar/events';
const EVENT = {
  name: 'Sports day',
  kind: 'school',
  visibility: 'family',
  startsOn: '2027-03-10',
  startTime: '08:30',
  endsOn: '',
  endTime: '12:00',
  repeat: 'none',
  repeatUntil: '',
  remindDays: '3',
  place: 'SK Contoh',
  notes: 'Bring water',
};
type Item = Record<string, unknown>;

async function create(person: Person, address: string, body: object): Promise<string> {
  const response = await person.as.post(address).send(body);
  expect([address, response.status, response.text]).toEqual([address, 201, response.text]);
  return (response.body as { data: { id: string } }).data.id;
}
async function month(person: Person, from = '2027-03-01', to = '2027-03-31') {
  const response = await person.as.get(`/api/calendar?from=${from}&to=${to}`);
  expect(response.status).toBe(200);
  return (response.body as { data: { events: Item[]; dates: Item[] } }).data;
}
const names = async (person: Person) => (await month(person)).events.map(({ name }) => name);

it('saves, changes, cancels and restores an event', async () => {
  const adult = await f.person('adult');
  const adam = await create(adult, '/api/members', { fullName: 'Adam' });
  const id = await create(adult, EVENTS, { ...EVENT, memberIds: [adam] });
  const url = `${EVENTS}/${id}`;
  expect((await adult.as.get(url)).body).toMatchObject({
    data: {
      item: {
        ...EVENT,
        endsOn: null,
        repeatUntil: null,
        remindDays: 3,
        people: [{ id: adam, name: 'Adam' }],
        createdBy: adult.id,
        documents: [],
      },
    },
  });
  expect(await month(adult)).toMatchObject({
    events: [
      {
        id,
        name: 'Sports day',
        startsOn: '2027-03-10',
        endsOn: '2027-03-10',
        startTime: '08:30',
        endTime: '12:00',
        repeats: false,
        private: false,
      },
    ],
    dates: [],
  });

  const change = { ...EVENT, name: 'Swimming', repeat: 'weekly', version: 1 };
  expect((await adult.as.put(url).send(change)).status).toBe(204);
  expect((await adult.as.put(url).send(change)).status).toBe(409);
  expect((await month(adult)).events.map(({ startsOn }) => startsOn)).toEqual([
    '2027-03-10',
    '2027-03-17',
    '2027-03-24',
    '2027-03-31',
  ]);
  expect((await adult.as.get(url)).body).toMatchObject({ data: { item: { people: [] } } });

  await adult.as.post(`${url}/archive`);
  expect(await names(adult)).toEqual([]);
  expect((await adult.as.get(EVENTS)).body).toMatchObject({
    data: { items: [{ archived: true }] },
  });
  await adult.as.post(`${url}/restore`);
  expect(await names(adult)).toHaveLength(4);
  expect((await f.auditActions()).slice(1)).toEqual(
    ['created', 'updated', 'archived', 'restored'].map((event) => `calendar_events.${event}`),
  );
});

it.each([
  ['name', { name: ' ' }],
  ['kind', { kind: 'party' }],
  ['startsOn', { startsOn: '2027-02-30' }],
  ['startTime', { startTime: '25:00' }],
  ['startTime', { startTime: '' }],
  ['endTime', { endTime: '08:30' }],
  ['endsOn', { endsOn: '2027-03-09' }],
  ['endsOn', { endsOn: '2029-03-09' }],
  ['repeat', { endsOn: '2027-03-17', repeat: 'weekly' }],
  ['repeatUntil', { repeat: 'weekly', repeatUntil: '2027-03-01' }],
  ['remindDays', { remindDays: 61 }],
])('refuses a wrong %s: %o', async (field, wrong) => {
  const adult = await f.person('adult');
  const response = await adult.as.post(EVENTS).send({ ...EVENT, ...wrong });
  expect(response.status).toBe(400);
  const { fields } = (response.body as { error: { fields: object } }).error;
  expect(Object.keys(fields)).toEqual([field]);
});

it('accepts a journey over midnight, and only a limited range', async () => {
  const adult = await f.person('adult');
  const flight = { ...EVENT, startTime: '23:00', endsOn: '2027-03-11', endTime: '06:00' };
  await create(adult, EVENTS, flight);
  expect(await names(adult)).toHaveLength(1);
  for (const query of ['', '?from=2027-01-01', '?from=2027-02-01&to=2027-01-01']) {
    expect((await adult.as.get(`/api/calendar${query}`)).status).toBe(400);
  }
  expect((await adult.as.get('/api/calendar?from=2027-01-01&to=2029-01-01')).status).toBe(400);
});

it('hides private and medical events, and keeps them from being lost', async () => {
  const [mother, father] = [await f.person('adult'), await f.person('family_admin')];
  const [viewer, child] = [await f.person('viewer'), await f.person('child')];
  const stranger = await f.person('super_admin', { familyId: await f.createFamily('Other') });
  const shared = await create(mother, EVENTS, { ...EVENT, name: 'Shared' });
  const secret = await create(mother, EVENTS, { ...EVENT, name: 'Gift', visibility: 'private' });
  const clinic = await create(mother, EVENTS, { ...EVENT, name: 'Clinic', kind: 'medical' });

  expect(await names(mother)).toEqual(['Clinic', 'Gift', 'Shared']);
  expect(await names(father)).toEqual(['Clinic', 'Shared']);
  expect(await names(viewer)).toEqual(['Shared']);
  expect(await names(child)).toEqual(['Shared']);
  expect(await names(stranger)).toEqual([]);

  // Not even an administrator, in no way.
  const url = `${EVENTS}/${secret}`;
  expect((await father.as.get(url)).status).toBe(404);
  expect((await father.as.put(url).send({ ...EVENT, version: 1 })).status).toBe(404);
  expect((await father.as.post(`${url}/archive`)).status).toBe(404);
  expect((await father.as.get(EVENTS)).text).not.toContain('Gift');
  expect((await viewer.as.get(`${EVENTS}/${clinic}`)).status).toBe(404);
  expect((await viewer.as.get('/api/dashboard')).text).not.toContain('Clinic');
  expect((await stranger.as.get(`${EVENTS}/${shared}`)).status).toBe(404);
  expect((await child.as.post(EVENTS).send(EVENT)).status).toBe(403);

  // Otherwise the event would disappear for whoever changes it.
  const hide = { ...EVENT, visibility: 'private', version: 1 };
  expect((await father.as.put(`${EVENTS}/${shared}`).send(hide)).body).toMatchObject({
    error: { code: 'CONFLICT', fields: { visibility: expect.any(String) as string } },
  });
  const helper = await f.person('adult', { deny: ['calendar.medical'] });
  const medical = { ...EVENT, kind: 'medical', version: 1 };
  expect((await helper.as.put(`${EVENTS}/${shared}`).send(medical)).body).toMatchObject({
    error: { fields: { kind: expect.any(String) as string } },
  });
  expect((await mother.as.put(`${EVENTS}/${shared}`).send(hide)).status).toBe(204);
  expect(await names(father)).toEqual(['Clinic']);
});

it('refuses people of another family, and does not lose people someone cannot see', async () => {
  const adult = await f.person('adult');
  const stranger = await f.person('super_admin', { familyId: await f.createFamily('Other') });
  const other = await create(stranger, '/api/members', { fullName: 'Other' });
  const response = await adult.as.post(EVENTS).send({ ...EVENT, memberIds: [other] });
  expect(response.body).toMatchObject({ error: { code: 'CONFLICT' } });

  const adam = await create(adult, '/api/members', { fullName: 'Adam' });
  const id = await create(adult, EVENTS, { ...EVENT, memberIds: [adam] });
  const blind = await f.person('adult', { deny: ['members.view'] });
  const seen = await blind.as.get(`${EVENTS}/${id}`);
  expect(seen.body).toMatchObject({ data: { item: { people: [] } } });
  await blind.as.put(`${EVENTS}/${id}`).send({ ...EVENT, version: 1 });
  expect((await adult.as.get(`${EVENTS}/${id}`)).body).toMatchObject({
    data: { item: { version: 2, people: [{ id: adam }] } },
  });
});

it('shows birthdays and dates from other pages only to people who see those', async () => {
  const admin = await f.person('family_admin');
  const leap = { fullName: 'Leap', dateOfBirth: '2004-02-29' };
  const member = await create(admin, '/api/members', leap);
  await create(admin, '/api/members', { fullName: 'Unknown' });
  const policy = { category: 'life', provider: 'Contoh', frequency: 'yearly' };
  const policyId = await create(admin, '/api/insurance', { ...policy, expiresOn: '2027-02-10' });
  const vehicle = { registrationNumber: 'T 1', type: 'car', brand: 'Perodua', model: 'Alza' };
  const car = await create(admin, '/api/vehicles', { ...vehicle, nextServiceOn: '2027-02-20' });
  await create(admin, '/api/children', { memberId: member });
  const vaccination = { vaccine: 'MMR', dueOn: '2027-02-05' };
  await create(admin, `/api/children/${member}/vaccinations`, vaccination);
  await create(admin, '/api/finances/commitments', {
    name: 'Phone',
    kind: 'phone',
    amount: 10,
    frequency: 'yearly',
    nextOn: '2027-02-06',
  });
  await create(admin, EVENTS, {
    ...EVENT,
    name: 'Wedding',
    kind: 'anniversary',
    startsOn: '2017-02-14',
    repeat: 'yearly',
  });

  const february = (person: Person) => month(person, '2027-02-01', '2027-02-28');
  const { events, dates } = await february(admin);
  expect(events).toMatchObject([{ name: 'Wedding', startsOn: '2027-02-14', years: 10 }]);
  expect(dates).toEqual([
    { source: 'vaccination', id: member, title: 'Leap: MMR', detail: null, date: '2027-02-05' },
    expect.objectContaining({ source: 'commitment', title: 'Phone', date: '2027-02-06' }),
    { source: 'insurance', id: policyId, title: 'Contoh', detail: null, date: '2027-02-10' },
    { source: 'service', id: car, title: 'T 1', detail: null, date: '2027-02-20' },
    { source: 'birthday', id: member, title: 'Leap', detail: '23', date: '2027-02-28' },
  ]);
  const sources = async (person: Person) =>
    (await february(person)).dates.map(({ source }) => source);
  expect(await sources(await f.person('viewer'))).toEqual(['birthday']);
  expect(await sources(await f.person('adult', { deny: ['children.medical'] }))).toEqual([
    'insurance',
    'service',
    'birthday',
  ]);
  expect(await sources(await f.person('child', { deny: ['members.view'] }))).toEqual([]);
  // Nobody has a birthday on the day they are born.
  expect((await month(admin, '2004-02-01', '2004-03-01')).dates).toEqual([]);
});

it('lists the next events on the start page', async () => {
  const adult = await f.person('adult');
  const today = todayIn('Asia/Kuala_Lumpur');
  const on = (days: number) => ({ ...EVENT, startsOn: addDays(today, days) });
  await create(adult, EVENTS, { ...on(40), name: 'Far away' });
  await create(adult, EVENTS, { ...on(-1), name: 'Over' });
  await create(adult, EVENTS, { ...on(2), name: 'Soon' });
  await create(adult, EVENTS, { ...on(0), name: 'Now' });
  expect((await adult.as.get('/api/dashboard')).body).toMatchObject({
    data: { events: [{ name: 'Now' }, { name: 'Soon' }], due: [] },
  });
});
