import { expect, it } from 'vitest';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
const CONTACTS = '/api/contacts';
const DOCTOR = {
  name: 'Dr Lim',
  kind: 'doctor',
  organisation: 'Klinik',
  phone: '03-1234 567',
  otherPhone: '999',
  whatsapp: '+60 12-345 678',
  email: 'lim@example.com',
  address: '1 Jalan',
  notes: 'Closed on Monday',
};

async function create(person: Person, address: string, body: object): Promise<string> {
  const response = await person.as.post(address).send(body);
  expect([address, response.status]).toEqual([address, 201]);
  return (response.body as { data: { id: string } }).data.id;
}
async function list(person: Person) {
  const response = await person.as.get(CONTACTS);
  expect(response.status).toBe(200);
  return (response.body as { data: { items: Record<string, unknown>[] } }).data.items;
}
async function elsewhere(person: Person) {
  const response = await person.as.get(`${CONTACTS}/elsewhere`);
  expect(response.status).toBe(200);
  return (response.body as { data: { contacts: Record<string, unknown>[] } }).data.contacts;
}

it('saves, changes, favours, archives and restores a contact', async () => {
  const adult = await f.person('adult');
  const id = await create(adult, CONTACTS, DOCTOR);
  const url = `${CONTACTS}/${id}`;
  expect(await list(adult)).toMatchObject([{ ...DOCTOR, id, favourite: false, archived: false }]);

  expect((await adult.as.put(`${url}/favourite`).send({ favourite: true })).status).toBe(204);
  expect((await adult.as.put(`${url}/favourite`).send({ favourite: 'yes' })).status).toBe(400);
  // Marking a favourite does not get in the way of someone who is changing the contact.
  const change = { ...DOCTOR, name: 'Dr Tan', otherPhone: '', version: 1 };
  expect((await adult.as.put(url).send(change)).status).toBe(204);
  expect((await adult.as.put(url).send(change)).status).toBe(409);
  expect(await list(adult)).toMatchObject([{ name: 'Dr Tan', otherPhone: null, favourite: true }]);

  await adult.as.post(`${url}/archive`);
  expect(await list(adult)).toMatchObject([{ archived: true }]);
  await adult.as.post(`${url}/restore`);
  expect(await list(adult)).toMatchObject([{ archived: false }]);
  expect(await f.auditActions()).toEqual(
    ['created', 'updated', 'updated', 'archived', 'restored'].map((event) => `contacts.${event}`),
  );
});

it.each([
  ['name', ' '],
  ['kind', 'stranger'],
  ['phone', 'call me'],
  ['phone', 'javascript:alert(1)'],
  // Without its country code WhatsApp would open someone else.
  ['whatsapp', '012-345 678'],
  ['email', 'nobody'],
])('refuses a wrong %s: %s', async (field, value) => {
  const adult = await f.person('adult');
  const response = await adult.as.post(CONTACTS).send({ ...DOCTOR, [field]: value });
  expect(response.status).toBe(400);
  const { fields } = (response.body as { error: { fields: object } }).error;
  expect(Object.keys(fields)).toEqual([field]);
});

it('keeps contacts inside the family', async () => {
  const adult = await f.person('adult');
  const id = await create(adult, CONTACTS, DOCTOR);
  const stranger = await f.person('super_admin', { familyId: await f.createFamily('Other') });
  expect(await list(stranger)).toEqual([]);
  expect(await elsewhere(stranger)).toEqual([]);
  const url = `${CONTACTS}/${id}`;
  expect((await stranger.as.get(url)).status).toBe(404);
  expect((await stranger.as.put(`${url}/favourite`).send({ favourite: true })).status).toBe(404);
  expect((await stranger.as.put(url).send({ ...DOCTOR, version: 1 })).status).toBe(404);
  expect((await stranger.as.post(`${url}/archive`)).status).toBe(404);
  // Someone who may only look cannot change anything.
  const viewer = await f.person('viewer');
  expect(await list(viewer)).toHaveLength(1);
  expect((await viewer.as.post(CONTACTS).send(DOCTOR)).status).toBe(403);
  expect((await viewer.as.put(`${url}/favourite`).send({ favourite: true })).status).toBe(403);
});

it('shows contacts entered on other pages once, and only to people who see those', async () => {
  const admin = await f.person('family_admin');
  const child = await create(admin, '/api/members', { fullName: 'Adam' });
  const agent = { agentName: 'Agent A', agentPhone: '012-000', agentEmail: 'a@example.com' };
  const policy = { category: 'life', provider: 'Contoh', frequency: 'yearly', ...agent };
  const first = await create(admin, '/api/insurance', policy);
  await create(admin, '/api/insurance', { ...policy, agentName: 'agent a' });
  await create(admin, '/api/insurance', { ...policy, agentName: 'Old', expiresOn: '2020-01-01' });
  const vehicle = { registrationNumber: 'T 1', type: 'car', brand: 'Perodua', model: 'Alza' };
  const car = await create(admin, '/api/vehicles', vehicle);
  await create(admin, `/api/vehicles/${car}/workshops`, { name: 'Bengkel', phone: '03-1111' });
  await create(admin, '/api/children', { memberId: child });
  const url = `/api/children/${child}`;
  await create(admin, `${url}/doctors`, { name: 'Dr Demo', clinic: 'Klinik', phone: '03-2222' });
  await create(admin, `${url}/schools`, { school: 'SK', teacher: 'Cikgu' });
  await create(admin, `${url}/schools`, {
    school: 'Tadika',
    teacher: 'Old',
    endedOn: '2020-01-01',
  });
  await create(admin, `${url}/schools`, { school: 'Without a teacher' });

  const [byAgent, byCar, byDoctor, byTeacher] = [
    {
      source: 'policy',
      sourceId: first,
      kind: 'insurance_agent',
      name: 'Agent A',
      organisation: 'Contoh',
      phone: '012-000',
      email: 'a@example.com',
    },
    { source: 'vehicle', sourceId: car, kind: 'workshop', name: 'Bengkel', phone: '03-1111' },
    { source: 'health', sourceId: child, kind: 'doctor', name: 'Dr Demo', organisation: 'Klinik' },
    { source: 'school', sourceId: child, kind: 'teacher', name: 'Cikgu', organisation: 'SK' },
  ];
  const found = await elsewhere(admin);
  expect(found).toHaveLength(4);
  expect(found).toMatchObject([byAgent, byCar, byDoctor, byTeacher]);

  const sources = async (deny: Parameters<typeof f.person>[1]) =>
    (await elsewhere(await f.person('adult', deny))).map(({ source }) => source);
  expect(await sources({ deny: ['children.medical'] })).toEqual(['policy', 'vehicle', 'school']);
  expect(await sources({ deny: ['insurance.view', 'children.view'] })).toEqual(['vehicle']);
  expect(await sources({ deny: ['vehicles.view'] })).toEqual(['policy', 'health', 'school']);
});
