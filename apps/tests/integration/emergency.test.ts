import { expect, it } from 'vitest';
import { todayIn } from '../../backend/src/modules/settings/settings.service.js';
import type { Permission } from '../../backend/src/modules/users/permissions.js';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
const EMERGENCY = '/api/emergency';
const day = (offset: number) => todayIn('Asia/Kuala_Lumpur', offset);
const DETAILS = {
  hospital: 'Hospital Contoh',
  hospitalPhone: '03-1111 222',
  doctor: 'Dr Lim',
  doctorPhone: '03-3333 444',
  cardProvider: 'Contoh Health',
  cardNumber: 'CARD-1',
  instructions: 'Secret wish',
  checkedOn: '2024-05-01',
};

async function create(person: Person, address: string, body: object): Promise<string> {
  const response = await person.as.post(address).send(body);
  expect([address, response.status]).toEqual([address, 201]);
  return (response.body as { data: { id: string } }).data.id;
}
interface Profile {
  [field: string]: unknown;
  records: Record<string, object[]>;
  missing: string[];
}
async function open(person: Person, id: string): Promise<Profile> {
  const response = await person.as.get(`${EMERGENCY}/${id}`);
  expect(response.status).toBe(200);
  return (response.body as { data: { item: Profile } }).data.item;
}
const people = async (person: Person) => {
  const response = await person.as.get(EMERGENCY);
  expect(response.status).toBe(200);
  return response.body as { data: { people: Record<string, unknown>[] } };
};
const fields = (response: { body: unknown }) =>
  Object.keys((response.body as { error: { fields?: object } }).error.fields ?? {});

it('puts together what matters in an emergency', async () => {
  const admin = await f.person('family_admin');
  const ali = await create(admin, '/api/members', {
    fullName: 'Ali',
    dateOfBirth: '1960-02-03',
    bloodGroup: 'O-',
  });
  const contacts = [{ name: 'Siti', relationship: 'Daughter', phone: '012-345' }];
  const list = { version: 1, items: contacts };
  expect((await admin.as.put(`/api/members/${ali}/emergencyContacts`).send(list)).status).toBe(204);
  const policy = { category: 'medical', provider: 'Contoh', frequency: 'yearly' };
  const cover = { ...policy, policyNumber: 'P-1', insuredIds: [ali] };
  const medical = await create(admin, '/api/insurance', cover);
  for (const other of [{ category: 'life' }, { insuredIds: [] }, { expiresOn: '2020-01-01' }]) {
    await create(admin, '/api/insurance', { ...cover, ...other });
  }
  const id = await create(admin, EMERGENCY, { ...DETAILS, memberId: ali });
  const saved = await open(admin, id);
  expect(saved).toMatchObject({
    ...DETAILS,
    memberId: ali,
    name: 'Ali',
    dateOfBirth: '1960-02-03',
    bloodGroup: 'O-',
    contacts,
    child: null,
    documents: [],
    records: { conditions: [], allergies: [], medications: [] },
    missing: [],
  });
  expect(saved.insurance).toMatchObject([{ id: medical, policyNumber: 'P-1' }]);
});

it('keeps conditions, allergies and medicines', async () => {
  const adult = await f.person('adult');
  const ali = await create(adult, '/api/members', { fullName: 'Ali' });
  const id = await create(adult, EMERGENCY, { memberId: ali, checkedOn: day(0) });
  const url = `${EMERGENCY}/${id}`;
  await create(adult, `${url}/conditions`, { name: 'Asthma', since: '2001-01-01' });
  await create(adult, `${url}/medications`, { name: 'Inhaler', dosage: 'When needed' });
  await create(adult, `${url}/allergies`, { allergen: 'Dust' });
  await create(adult, `${url}/allergies`, { allergen: 'Cats', severity: 'mild' });
  const penicillin = { allergen: 'Penicillin', severity: 'severe', reaction: 'Swelling' };
  const worst = await create(adult, `${url}/allergies`, penicillin);
  const { records } = await open(adult, id);
  expect(records).toMatchObject({
    conditions: [{ name: 'Asthma', since: '2001-01-01' }],
    medications: [{ name: 'Inhaler', dosage: 'When needed' }],
    // The most dangerous first.
    allergies: [penicillin, { allergen: 'Cats' }, { allergen: 'Dust', severity: null }],
  });
  for (const [kind, wrong, field] of [
    ['conditions', { name: '' }, 'name'],
    ['conditions', { name: 'x', since: day(5) }, 'since'],
    ['allergies', { allergen: 'x', severity: 'deadly' }, 'severity'],
    ['medications', {}, 'name'],
  ] as const) {
    const response = await adult.as.post(`${url}/${kind}`).send(wrong);
    expect([response.status, fields(response)]).toEqual([400, [field]]);
  }
  const change = { ...penicillin, reaction: 'Rash', version: 1 };
  expect((await adult.as.put(`${url}/allergies/${worst}`).send(change)).status).toBe(204);
  expect((await adult.as.put(`${url}/allergies/${worst}`).send(change)).status).toBe(409);
  expect((await adult.as.delete(`${url}/allergies/${worst}`)).status).toBe(204);
  expect((await open(adult, id)).records.allergies).toHaveLength(2);
});

it('takes the health of children from their page, and says when it is left out', async () => {
  const admin = await f.person('family_admin');
  const adam = await create(admin, '/api/members', { fullName: 'Adam' });
  await create(admin, '/api/children', { memberId: adam });
  const url = `/api/children/${adam}`;
  await create(admin, `${url}/allergies`, { allergen: 'Peanuts', severity: 'severe' });
  await create(admin, `${url}/medications`, { name: 'Vitamin' });
  await create(admin, `${url}/medications`, { name: 'Finished', endedOn: '2020-01-01' });
  await create(admin, `${url}/doctors`, { name: 'Dr Demo', phone: '03-222' });
  const id = await create(admin, EMERGENCY, { memberId: adam, checkedOn: day(0) });
  const child = {
    allergies: [{ allergen: 'Peanuts' }],
    medications: [{ name: 'Vitamin' }],
    doctors: [{ name: 'Dr Demo' }],
  };
  expect(await open(admin, id)).toMatchObject({ child, missing: [] });
  // An allergy does not disappear when the child has grown up.
  await admin.as.post(`${url}/archive`);
  expect(await open(admin, id)).toMatchObject({ child, missing: [] });

  const without = (...deny: Permission[]) => f.person('adult', { deny });
  expect(await open(await without('children.medical'), id)).toMatchObject({
    child: null,
    missing: ['children'],
  });
  expect(await open(await without('children.view', 'insurance.view'), id)).toMatchObject({
    child: null,
    insurance: [],
    missing: ['children', 'insurance'],
  });
});

it('has one profile per person, who cannot be exchanged', async () => {
  const adult = await f.person('adult');
  const ali = await create(adult, '/api/members', { fullName: 'Ali' });
  const siti = await create(adult, '/api/members', { fullName: 'Siti' });
  const input = { ...DETAILS, memberId: ali };
  const id = await create(adult, EMERGENCY, input);
  const url = `${EMERGENCY}/${id}`;
  const again = await adult.as.post(EMERGENCY).send(input);
  expect([again.status, fields(again)]).toEqual([409, ['memberId']]);

  const moved = await adult.as.put(url).send({ ...input, memberId: siti, version: 1 });
  expect([moved.status, fields(moved)]).toEqual([409, ['memberId']]);
  const change = { ...input, hospital: 'Other', version: 1 };
  expect((await adult.as.put(url).send(change)).status).toBe(204);
  expect((await adult.as.put(url).send(change)).status).toBe(409);
  expect(await open(adult, id)).toMatchObject({ hospital: 'Other', memberId: ali, version: 2 });

  const wrong = { memberId: 'x', hospitalPhone: 'none', checkedOn: '' };
  const refused = await adult.as.post(EMERGENCY).send({ ...input, ...wrong });
  expect([refused.status, fields(refused).sort()]).toEqual([400, Object.keys(wrong).sort()]);
});

it('lists people without anything about their health', async () => {
  const adult = await f.person('adult');
  const ali = await create(adult, '/api/members', { fullName: 'Ali', dateOfBirth: '1960-01-01' });
  await create(adult, '/api/members', { fullName: 'Siti' });
  await create(adult, '/api/members', { fullName: 'Late', dateOfDeath: '2001-01-01' });
  const id = await create(adult, EMERGENCY, { ...DETAILS, memberId: ali });
  const response = await people(adult);
  expect(response.data.people).toMatchObject([
    { name: 'Ali', id, archived: false, checkedOn: '2024-05-01', checkAgainOn: '2025-05-01' },
    { name: 'Siti', id: null, checkedOn: null },
  ]);
  const text = JSON.stringify(response);
  for (const secret of [DETAILS.hospital, DETAILS.cardNumber, DETAILS.instructions]) {
    expect(text).not.toContain(secret);
  }
});

it('logs who opened a profile, once per visit', async () => {
  const [adult, other] = [await f.person('adult'), await f.person('adult')];
  const ali = await create(adult, '/api/members', { fullName: 'Ali' });
  const id = await create(adult, EMERGENCY, { ...DETAILS, memberId: ali });
  await open(adult, id);
  await open(adult, id);
  await open(other, id);
  const viewed = (await f.auditActions()).filter((a) => a === 'emergency_profiles.viewed');
  expect(viewed).toHaveLength(2);
  await f.db.owner.query('ALTER TABLE audit_log DISABLE TRIGGER USER');
  await f.db.owner.query("UPDATE audit_log SET created_at = now() - interval '11 minutes'");
  await open(adult, id);

  const admin = await f.person('family_admin');
  const log = (await admin.as.get('/api/audit')).body as {
    data: { entries: { action: string; targetName: string; details: object }[] };
  };
  const entries = log.data.entries.filter(({ action }) => action === 'emergency_profiles.viewed');
  expect(entries).toHaveLength(3);
  expect(entries[0]).toMatchObject({ targetName: 'Ali', details: {} });
  expect(JSON.stringify(log)).not.toContain(DETAILS.instructions);
});

it('stays inside the family and with the people allowed to see it', async () => {
  const adult = await f.person('adult');
  const ali = await create(adult, '/api/members', { fullName: 'Ali' });
  const id = await create(adult, EMERGENCY, { ...DETAILS, memberId: ali });
  const url = `${EMERGENCY}/${id}`;
  for (const role of ['viewer', 'child'] as const) {
    const person = await f.person(role);
    expect((await person.as.get(EMERGENCY)).status).toBe(403);
    expect((await person.as.get(url)).status).toBe(403);
  }
  const reader = await f.person('viewer', { allow: ['emergency.view'] });
  await open(reader, id);
  expect((await reader.as.post(`${url}/conditions`).send({ name: 'x' })).status).toBe(403);

  const stranger = await f.person('super_admin', { familyId: await f.createFamily('Other') });
  expect((await people(stranger)).data.people).toEqual([]);
  expect((await stranger.as.get(url)).status).toBe(404);
  expect((await stranger.as.put(url).send({ ...DETAILS, memberId: ali, version: 1 })).status).toBe(
    404,
  );
  expect((await stranger.as.post(`${url}/conditions`).send({ name: 'x' })).status).toBe(404);
  // Nor can they make one for a person of this family.
  const theirs = await stranger.as.post(EMERGENCY).send({ ...DETAILS, memberId: ali });
  expect([theirs.status, fields(theirs)]).toEqual([409, ['memberId']]);
});

it('reminds after a year, until it is checked or no longer needed', async () => {
  const adult = await f.person('adult');
  const due = async (person = adult) =>
    ((await person.as.get('/api/dashboard')).body as { data: { emergency?: { due: object[] } } })
      .data.emergency?.due;
  const add = async (fullName: string, checkedOn: string) => {
    const memberId = await create(adult, '/api/members', { fullName });
    return create(adult, EMERGENCY, { memberId, checkedOn });
  };
  await add('New', day(-10));
  const old = await add('Old', '2023-03-01');
  expect(await due()).toEqual([{ id: old, title: 'Old', dueOn: '2024-03-01' }]);
  expect(await due(await f.person('viewer'))).toBeUndefined();
  await adult.as.post(`${EMERGENCY}/${old}/archive`);
  expect(await due()).toEqual([]);
});
