import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { RECORD_TYPE_NAMES } from '../../backend/src/modules/children/children.schemas.js';
import { todayIn } from '../../backend/src/modules/settings/settings.service.js';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
/** One valid record of each kind. */
const SAMPLES: Record<(typeof RECORD_TYPE_NAMES)[number], Record<string, unknown>> = {
  growth: { measuredOn: '2021-01-01', heightCm: '75.5', weightKg: '9.25', headCm: '' },
  vaccinations: { vaccine: 'MMR', dose: '1st', givenOn: '2021-02-01', dueOn: '' },
  allergies: { allergen: 'Peanuts', severity: 'severe', reaction: 'Rash' },
  medications: { name: 'Syrup', startedOn: '2021-01-01', endedOn: '2021-01-05' },
  medicalRecords: { kind: 'checkup', title: 'Check at one year', happenedOn: '2021-01-02' },
  doctors: { name: 'Dr Lim', phone: '+60 3-1234 5678' },
  schools: { school: 'Tadika', teacher: 'Cikgu Ana', teacherEmail: 'ana@example.com' },
  fees: { description: 'Term 1', amount: '350.50', dueOn: '2024-01-10' },
  milestones: { kind: 'first_steps', title: 'Walked', happenedOn: '2021-01-03' },
};
type Records = Record<string, { id: string; version: number; [field: string]: unknown }[]>;
interface Child {
  version: number;
  records: Records;
  [field: string]: unknown;
}

async function addMember(person: Person, more: object = {}): Promise<string> {
  const response = await person.as
    .post('/api/members')
    .send({ fullName: 'Adik', dateOfBirth: '2020-01-01', ...more });
  expect(response.status).toBe(201);
  return (response.body as { data: { id: string } }).data.id;
}
async function addChild(person: Person, more: object = {}): Promise<string> {
  const memberId = await addMember(person, more);
  expect((await person.as.post('/api/children').send({ memberId })).status).toBe(201);
  return memberId;
}
async function get(person: Person, id: string): Promise<Child> {
  const response = await person.as.get(`/api/children/${id}`);
  expect(response.status).toBe(200);
  return (response.body as { data: { child: Child } }).data.child;
}
async function addRecord(person: Person, id: string, kind: string, body: object) {
  const response = await person.as.post(`/api/children/${id}/${kind}`).send(body);
  expect(response.status).toBe(201);
  return (response.body as { data: { id: string } }).data.id;
}
const listed = async (person: Person, query = '') =>
  (
    (await person.as.get(`/api/children${query}`)).body as { data: { children: { id: string }[] } }
  ).data.children.map(({ id }) => id);
const fields = (response: { body: unknown }) =>
  Object.keys((response.body as { error: { fields: object } }).error.fields);

describe('children', () => {
  it('adds a family member, saves birth details, archives and restores', async () => {
    const adult = await f.person('adult');
    const id = await addChild(adult);
    const birth = {
      birthTime: '07:45',
      birthWeightKg: '3.215',
      birthLengthCm: '50.5',
      birthWeeks: 39,
    };
    const url = `/api/children/${id}`;
    expect((await adult.as.put(url).send({ version: 1, ...birth })).status).toBe(204);
    expect(await get(adult, id)).toMatchObject({
      fullName: 'Adik',
      dateOfBirth: '2020-01-01',
      birthTime: '07:45',
      birthWeightKg: 3.215,
      birthLengthCm: 50.5,
      birthHeadCm: null,
      birthWeeks: 39,
    });
    expect((await adult.as.put(url).send({ version: 1, ...birth })).status).toBe(409);
    const wrong = { version: 2, birthTime: '25:00', birthWeightKg: '3215' };
    expect(fields(await adult.as.put(url).send(wrong))).toEqual(['birthTime', 'birthWeightKg']);

    await adult.as.post(`${url}/archive`);
    expect(await listed(adult)).toEqual([]);
    expect(await listed(adult, '?archived=true')).toEqual([id]);
    await adult.as.post(`${url}/restore`);
    expect(await listed(adult)).toEqual([id]);
    await adult.as.post(`${url}/archive`);
    // Adding the person again brings everything back.
    expect((await adult.as.post('/api/children').send({ memberId: id })).status).toBe(201);
    expect(await get(adult, id)).toMatchObject({ archived: false, birthWeeks: 39 });
    expect(await f.auditActions()).toEqual([
      'members.created',
      'children.added',
      'children.updated',
      'children.archived',
      'children.restored',
      'children.archived',
      'children.added',
    ]);
  });

  it.each(RECORD_TYPE_NAMES)('adds, changes and deletes %s', async (kind) => {
    const adult = await f.person('adult');
    const id = await addChild(adult);
    const recordId = await addRecord(adult, id, kind, SAMPLES[kind]);
    const saved = async () => (await get(adult, id)).records[kind]!;
    const [first] = await saved();
    for (const [field, value] of Object.entries(SAMPLES[kind])) {
      const number = typeof first![field] === 'number';
      expect(first![field]).toBe(value === '' ? null : number ? Number(value) : value);
    }
    const url = `/api/children/${id}/${kind}/${recordId}`;
    const change = { ...SAMPLES[kind], note: 'Changed', version: 1 };
    expect((await adult.as.put(url).send(change)).status).toBe(204);
    expect(await saved()).toMatchObject([{ note: 'Changed', version: 2 }]);
    expect((await adult.as.put(url).send(change)).status).toBe(409);
    expect((await adult.as.put(url).send({ version: 2 })).status).toBe(400);
    expect((await adult.as.delete(url)).status).toBe(204);
    expect((await adult.as.delete(url)).status).toBe(404);
    expect(await saved()).toEqual([]);
  });

  it.each([
    ['growth', { measuredOn: '2021-01-01' }, 'heightCm'],
    ['growth', { measuredOn: '2019-12-31', heightCm: 50 }, 'measuredOn'],
    ['growth', { measuredOn: '2021-01-01', heightCm: 'tall' }, 'heightCm'],
    ['growth', { measuredOn: '2999-01-01', heightCm: 50 }, 'measuredOn'],
    ['vaccinations', { vaccine: 'MMR' }, 'givenOn'],
    ['medications', { name: 'A', startedOn: '2021-02-01', endedOn: '2021-01-01' }, 'endedOn'],
    ['fees', { description: 'A', amount: '' }, 'amount'],
    ['fees', { description: 'A', amount: '-1' }, 'amount'],
    ['doctors', { name: 'A', phone: 'call me' }, 'phone'],
  ])('refuses wrong %s: %j', async (kind, body, field) => {
    const adult = await f.person('adult');
    const id = await addChild(adult);
    const response = await adult.as.post(`/api/children/${id}/${kind}`).send(body);
    expect(response.status).toBe(400);
    expect(fields(response)).toEqual([field]);
  });
});

describe('who sees what', () => {
  it('hides health records and fees from people without that permission', async () => {
    const admin = await f.person('family_admin');
    const viewer = await f.person('viewer');
    const helper = await f.person('adult', { deny: ['children.medical'] });
    const id = await addChild(admin);
    for (const kind of RECORD_TYPE_NAMES) await addRecord(admin, id, kind, SAMPLES[kind]);

    expect(Object.keys((await get(admin, id)).records)).toEqual(RECORD_TYPE_NAMES);
    const seen = await viewer.as.get(`/api/children/${id}`);
    const { records } = (seen.body as { data: { child: Child } }).data.child;
    expect(Object.keys(records)).toEqual(['growth', 'schools', 'milestones']);
    // Not the amount itself, because random ids can contain the same digits.
    expect(seen.text).not.toMatch(/Peanuts|MMR|Dr Lim|"amount"/);
    const url = `/api/children/${id}`;
    expect((await viewer.as.post(`${url}/growth`).send(SAMPLES.growth)).status).toBe(403);
    expect((await helper.as.post(`${url}/allergies`).send(SAMPLES.allergies)).status).toBe(403);
    expect(Object.keys((await get(helper, id)).records)).toEqual([
      'growth',
      'schools',
      'fees',
      'milestones',
    ]);
    // The activity log does not tell what kind of record it was.
    expect((await admin.as.get('/api/audit')).text).not.toMatch(/Peanuts|allerg|vaccin/i);

    const due = async (person: Person) =>
      ((await person.as.get('/api/dashboard')).body as { data: { children: object } }).data
        .children;
    const coming = todayIn('UTC', 30);
    await addRecord(admin, id, 'vaccinations', { vaccine: 'Polio', dueOn: coming });
    await addRecord(admin, id, 'vaccinations', { vaccine: 'Later', dueOn: todayIn('UTC', 200) });
    const fee = { childId: id, childName: 'Adik', title: 'Term 1', dueOn: '2024-01-10' };
    expect(await due(admin)).toEqual({
      vaccinations: [{ childId: id, childName: 'Adik', title: 'Polio', dueOn: coming }],
      fees: [fee],
    });
    expect(await due(helper)).toEqual({ fees: [fee] });
    expect(await due(viewer)).toEqual({});
  });

  it('keeps families apart', async () => {
    const admin = await f.person('super_admin');
    const stranger = await f.person('super_admin', { familyId: await f.createFamily() });
    const id = await addChild(admin);
    const other = await addChild(admin, { fullName: 'Kakak' });
    const recordId = await addRecord(admin, id, 'growth', SAMPLES.growth);
    const url = `/api/children/${id}`;
    const change = { ...SAMPLES.growth, version: 1 };
    expect(await listed(stranger)).toEqual([]);
    for (const request of [
      stranger.as.get(url),
      stranger.as.put(url).send({ version: 1 }),
      stranger.as.post(`${url}/archive`),
      stranger.as.post(`${url}/growth`).send(SAMPLES.growth),
      stranger.as.put(`${url}/growth/${recordId}`).send(change),
      stranger.as.delete(`${url}/growth/${recordId}`),
      // A record of another child of the same family.
      admin.as.delete(`/api/children/${other}/growth/${recordId}`),
    ]) {
      expect((await request).status).toBe(404);
    }
    expect((await stranger.as.post('/api/children').send({ memberId: id })).status).toBe(400);
    expect((await get(admin, id)).records.growth).toHaveLength(1);
  });

  it("does not reveal or remove another person's private photo on a milestone", async () => {
    const owner = await f.person('adult');
    const other = await f.person('adult');
    const id = await addChild(owner);
    const image = sharp({ create: { width: 9, height: 9, channels: 3, background: '#123456' } });
    const upload = await owner.as
      .post('/api/gallery?visibility=private')
      .set('Content-Type', 'application/octet-stream')
      .set('X-File-Name', 'a.png')
      .send(await image.png().toBuffer());
    const mediaId = (upload.body as { data: { id: string } }).data.id;
    const milestone = { ...SAMPLES.milestones, mediaId };
    const refused = await other.as.post(`/api/children/${id}/milestones`).send(milestone);
    expect(fields(refused)).toEqual(['mediaId']);

    const recordId = await addRecord(owner, id, 'milestones', milestone);
    const photoFor = async (person: Person) =>
      (await get(person, id)).records.milestones![0]!.mediaId;
    expect(await photoFor(owner)).toBe(mediaId);
    expect(await photoFor(other)).toBeNull();
    const url = `/api/children/${id}/milestones/${recordId}`;
    const without = { ...SAMPLES.milestones, mediaId: '' };
    expect((await other.as.put(url).send({ ...without, version: 1 })).status).toBe(204);
    expect(await photoFor(owner)).toBe(mediaId);
    expect((await owner.as.put(url).send({ ...without, version: 2 })).status).toBe(204);
    expect(await photoFor(owner)).toBeNull();

    // Deleting the photo keeps the milestone.
    await owner.as.put(url).send({ ...milestone, version: 3 });
    await owner.as.post(`/api/gallery/${mediaId}/trash`);
    expect(await photoFor(owner)).toBeNull();
    expect((await owner.as.delete(`/api/gallery/${mediaId}`)).status).toBe(204);
    expect((await get(owner, id)).records.milestones).toHaveLength(1);
  });
});
