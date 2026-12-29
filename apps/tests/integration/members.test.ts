import { readdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type request from 'supertest';
import { describe, expect, it } from 'vitest';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();

interface View {
  version: number;
  relatives: { id: string; relation: string; relationshipId: string | null }[];
  timeline: { id: string | null; title: string; happenedOn: string }[];
  [field: string]: unknown;
}
async function add(person: Person, fullName: string, more: object = {}): Promise<string> {
  const response = await person.as.post('/api/members').send({ fullName, ...more });
  expect(response.status).toBe(201);
  return (response.body as { data: { id: string } }).data.id;
}
async function get(person: Person, id: string): Promise<View> {
  const response = await person.as.get(`/api/members/${id}`);
  expect(response.status).toBe(200);
  return (response.body as { data: { member: View } }).data.member;
}
const names = async (person: Person, query = '') =>
  (
    (await person.as.get(`/api/members${query}`)).body as {
      data: { members: { fullName: string }[] };
    }
  ).data.members.map((member) => member.fullName);

describe('profiles', () => {
  it('creates, reads and updates, keeping dates exactly as entered', async () => {
    const adult = await f.person('adult');
    const id = await add(adult, '  Aminah binti Ali ', { dateOfBirth: '1990-01-01', email: '' });
    const member = await get(adult, id);
    expect(member).toMatchObject({
      fullName: 'Aminah binti Ali',
      dateOfBirth: '1990-01-01',
      email: null,
      version: 1,
      timeline: [{ id: null, title: 'Born', happenedOn: '1990-01-01' }],
    });
    const response = await adult.as
      .put(`/api/members/${id}`)
      .send({ version: 1, fullName: 'Aminah', bloodGroup: 'O+', dateOfBirth: '1990-01-02' });
    expect(response.status).toBe(204);
    expect(await get(adult, id)).toMatchObject({
      fullName: 'Aminah',
      bloodGroup: 'O+',
      version: 2,
    });
  });

  it('logs which fields changed, but not their contents', async () => {
    const adult = await f.person('adult');
    const id = await add(adult, 'Aminah');
    await adult.as.put(`/api/members/${id}`).send({ version: 1, fullName: 'Secret Name' });
    const { rows } = await f.db.owner.query<{ details: object }>(
      "SELECT details FROM audit_log WHERE action = 'members.updated' AND family_id = $1",
      [f.familyId],
    );
    expect(rows).toEqual([{ details: { fields: ['fullName'] } }]);
  });

  it.each([
    [{ fullName: ' ' }, 'fullName'],
    [{ fullName: 'A', dateOfBirth: '2999-01-01' }, 'dateOfBirth'],
    [{ fullName: 'A', dateOfBirth: '1990-02-30' }, 'dateOfBirth'],
    [{ fullName: 'A', dateOfBirth: '1990-01-02', dateOfDeath: '1990-01-01' }, 'dateOfDeath'],
    [{ fullName: 'A', email: 'nope' }, 'email'],
    [{ fullName: 'A', bloodGroup: 'C+' }, 'bloodGroup'],
  ])('rejects %j', async (body, field) => {
    const adult = await f.person('adult');
    const response = await adult.as.post('/api/members').send(body);
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: { fields: { [field]: expect.any(String) as string } },
    });
  });

  it('refuses the same person twice', async () => {
    const adult = await f.person('adult');
    await add(adult, 'Aminah', { dateOfBirth: '1990-01-01' });
    const again = await adult.as
      .post('/api/members')
      .send({ fullName: 'AMINAH', dateOfBirth: '1990-01-01' });
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({
      error: { fields: { fullName: expect.any(String) as string } },
    });
    await add(adult, 'Aminah', { dateOfBirth: '2010-01-01' });
  });

  it('does not let two people overwrite each other', async () => {
    const [first, second] = [await f.person('adult'), await f.person('adult')];
    const id = await add(first, 'Aminah');
    const save = (person: Person, nickname: string) =>
      person.as.put(`/api/members/${id}`).send({ version: 1, fullName: 'Aminah', nickname });
    const statuses = await Promise.all([save(first, 'A'), save(second, 'B')]);
    expect(statuses.map((response) => response.status).sort()).toEqual([204, 409]);
  });

  it('archives and restores without losing anything', async () => {
    const adult = await f.person('adult');
    const id = await add(adult, 'Aminah', { nickname: 'Mina' });
    await adult.as.post(`/api/members/${id}/archive`);
    expect(await names(adult)).toEqual([]);
    expect(await names(adult, '?archived=true')).toEqual(['Aminah']);
    await adult.as.post(`/api/members/${id}/restore`);
    expect(await names(adult)).toEqual(['Aminah']);
    expect(await get(adult, id)).toMatchObject({ nickname: 'Mina', archived: false });
  });

  it('links one login account, only from the same family', async () => {
    const adult = await f.person('adult');
    await add(adult, 'Aminah', { userId: adult.id });
    const send = (userId: string) => adult.as.post('/api/members').send({ fullName: 'B', userId });
    expect((await send(adult.id)).status).toBe(409);
    const stranger = await f.person('adult', { familyId: await f.createFamily() });
    expect((await send(stranger.id)).status).toBe(409);
  });
});

describe('lists', () => {
  const save = (person: Person, id: string, name: string, version: number, items: object[]) =>
    person.as.put(`/api/members/${id}/${name}`).send({ version, items });

  it('saves several entries in order and replaces them', async () => {
    const adult = await f.person('adult');
    const id = await add(adult, 'Aminah');
    const phones = [
      { label: 'Mobile', number: '+60 12-345 6789' },
      { label: 'Work', number: '03-1234567' },
    ];
    expect((await save(adult, id, 'phones', 1, phones)).status).toBe(204);
    expect((await get(adult, id)).phones).toEqual(phones);
    expect((await save(adult, id, 'phones', 2, phones.slice(1))).status).toBe(204);
    expect((await get(adult, id)).phones).toEqual(phones.slice(1));

    const address = { label: 'Home', street: '1 Jalan Satu', city: 'Shah Alam' };
    await save(adult, id, 'addresses', 3, [address]);
    await save(adult, id, 'emergencyContacts', 4, [{ name: 'Siti', phone: '0123456789' }]);
    expect(await get(adult, id)).toMatchObject({
      addresses: [{ ...address, postcode: null }],
      emergencyContacts: [{ name: 'Siti', relationship: null }],
    });
  });

  it('changes nothing when one entry is invalid or the version is old', async () => {
    const adult = await f.person('adult');
    const id = await add(adult, 'Aminah');
    await save(adult, id, 'phones', 1, [{ label: 'Mobile', number: '0123456789' }]);
    const invalid = [
      { label: 'Mobile', number: '0199999999' },
      { label: 'Work', number: 'call me' },
    ];
    const response = await save(adult, id, 'phones', 2, invalid);
    expect(response.body).toMatchObject({
      error: { fields: { 'items.1.number': 'Enter a valid phone number.' } },
    });
    expect((await save(adult, id, 'phones', 1, [])).status).toBe(409);
    expect((await get(adult, id)).phones).toHaveLength(1);
  });

  it('shows ID numbers only with the separate permission', async () => {
    const admin = await f.person('family_admin');
    const adult = await f.person('adult');
    const id = await add(admin, 'Aminah');
    const items = [{ type: 'passport', number: 'A12345678', expiresOn: '2030-05-31' }];
    expect((await save(adult, id, 'identifications', 1, items)).status).toBe(403);
    expect((await save(admin, id, 'identifications', 1, items)).status).toBe(204);
    expect((await get(admin, id)).identifications).toMatchObject(items);
    expect((await adult.as.get(`/api/members/${id}`)).text).not.toContain('A12345678');
    expect(await get(adult, id)).not.toHaveProperty('identifications');
  });
});

describe('relationships', () => {
  const link = (person: Person, id: string, type: string, relatedId: string) =>
    person.as.post(`/api/members/${id}/relationships`).send({ type, relatedId });

  it('shows each relationship from both sides and derives siblings', async () => {
    const adult = await f.person('adult');
    const father = await add(adult, 'Father', { dateOfBirth: '1960-01-01' });
    const mother = await add(adult, 'Mother');
    const ali = await add(adult, 'Ali', { dateOfBirth: '1990-01-01' });
    const abu = await add(adult, 'Abu', { dateOfBirth: '1992-01-01' });
    for (const [id, type, other] of [
      [father, 'spouse', mother],
      [ali, 'parent', father],
      [father, 'child', abu],
      [mother, 'child', ali],
      [mother, 'child', abu],
    ] as const) {
      expect((await link(adult, id, type, other)).status).toBe(201);
    }
    const relations = async (id: string) =>
      Object.fromEntries((await get(adult, id)).relatives.map((r) => [r.id, r.relation]));
    expect(await relations(ali)).toEqual({
      [father]: 'parent',
      [mother]: 'parent',
      [abu]: 'sibling',
    });
    expect(await relations(mother)).toEqual({ [father]: 'spouse', [ali]: 'child', [abu]: 'child' });
    expect((await get(adult, father)).timeline.map((entry) => entry.title)).toEqual([
      'Born',
      'Ali was born',
      'Abu was born',
    ]);

    const { relatives } = await get(adult, ali);
    const { relationshipId } = relatives.find((relative) => relative.id === father)!;
    const url = `/api/members/${ali}/relationships/${relationshipId}`;
    expect((await adult.as.delete(url)).status).toBe(204);
    expect((await adult.as.delete(url)).status).toBe(404);
    expect(await relations(ali)).toEqual({ [mother]: 'parent', [abu]: 'sibling' });
  });

  it('refuses impossible relationships', async () => {
    const adult = await f.person('adult');
    const old = await add(adult, 'Old', { dateOfBirth: '1930-01-01' });
    const middle = await add(adult, 'Middle', { dateOfBirth: '1960-01-01' });
    const young = await add(adult, 'Young');
    await link(adult, old, 'child', middle);
    await link(adult, middle, 'child', young);
    const status = async (id: string, type: string, other: string) =>
      (await link(adult, id, type, other)).status;
    expect(await status(old, 'spouse', old)).toBe(409);
    expect(await status(old, 'parent', young)).toBe(409);
    expect(await status(old, 'spouse', young)).toBe(409);
    expect(await status(middle, 'parent', old)).toBe(409);
    const child = await add(adult, 'Child', { dateOfBirth: '1950-01-01' });
    expect(await status(child, 'parent', middle)).toBe(409);
  });

  it('does not allow a loop through two changes at the same moment', async () => {
    const adult = await f.person('adult');
    const [a, b] = [await add(adult, 'A'), await add(adult, 'B')];
    const responses = await Promise.all([link(adult, a, 'child', b), link(adult, b, 'child', a)]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
  });
});

describe('timeline', () => {
  it('sorts saved and derived events, and removes only saved ones', async () => {
    const adult = await f.person('adult');
    const id = await add(adult, 'Ali', { dateOfBirth: '1990-05-05' });
    const send = (title: string, happenedOn: string) =>
      adult.as.post(`/api/members/${id}/events`).send({ title, happenedOn });
    await send('Graduated', '2012-07-01');
    await send('First day at school', '1997-01-02');
    expect((await send('Moon trip', '2999-01-01')).status).toBe(400);
    const { timeline } = await get(adult, id);
    expect(timeline.map((entry) => entry.title)).toEqual([
      'Born',
      'First day at school',
      'Graduated',
    ]);
    const url = `/api/members/${id}/events/${timeline[1]!.id}`;
    expect((await adult.as.delete(url)).status).toBe(204);
    expect((await get(adult, id)).timeline).toHaveLength(2);
  });
});

describe('photos', () => {
  const image = () =>
    sharp({ create: { width: 900, height: 600, channels: 3, background: '#2a7' } });
  const upload = (person: Person, id: string, data: Buffer, type = 'image/jpeg') =>
    person.as.put(`/api/members/${id}/photo`).set('Content-Type', type).send(data);
  const files = () => readdir(path.join(f.test.storageRoot, 'profiles'));

  it('stores a small copy without hidden data, replaces and removes it', async () => {
    const adult = await f.person('adult');
    const id = await add(adult, 'Aminah');
    const original = await image()
      .withExif({ IFD0: { Copyright: 'hidden-location' } })
      .jpeg()
      .toBuffer();
    expect(original.includes('hidden-location')).toBe(true);
    expect((await upload(adult, id, original)).status).toBe(204);

    const response = await adult.as.get(`/api/members/${id}/photo`).buffer(true).parse(binary);
    const photo = response.body as Buffer;
    expect(response.headers['content-type']).toBe('image/webp');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(await sharp(photo).metadata()).toMatchObject({
      width: 512,
      height: 512,
      format: 'webp',
    });
    expect(photo.includes('hidden-location')).toBe(false);

    const [before] = await files();
    await upload(adult, id, await image().png().toBuffer(), 'image/png');
    const after = await files();
    expect(after).toHaveLength(1);
    expect(after[0]).not.toBe(before);
    expect((await adult.as.delete(`/api/members/${id}/photo`)).status).toBe(204);
    expect(await files()).toEqual([]);
    expect((await adult.as.get(`/api/members/${id}/photo`)).status).toBe(404);
  });

  it('refuses files that are not photos, whatever they claim to be', async () => {
    const adult = await f.person('adult');
    const id = await add(adult, 'Aminah');
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>');
    expect((await upload(adult, id, Buffer.from('<script>alert(1)</script>'))).status).toBe(400);
    expect((await upload(adult, id, svg)).status).toBe(400);
    expect((await upload(adult, id, svg, 'image/svg+xml')).status).toBe(415);
    expect((await upload(adult, id, Buffer.alloc(16 * 1024 * 1024))).status).toBe(413);
    expect(await files()).toEqual([]);
    expect(await readdir(path.join(f.test.storageRoot, 'temp'))).toEqual([]);
  });
});

it('returns the tree of one family, keeping archived people who connect others', async () => {
  const adult = await f.person('adult');
  const stranger = await f.person('adult', { familyId: await f.createFamily() });
  await add(stranger, 'Stranger');
  const grandpa = await add(adult, 'Grandpa', { dateOfBirth: '1930-01-01' });
  const father = await add(adult, 'Father', { dateOfBirth: '1960-01-01' });
  const alone = await add(adult, 'Alone');
  await adult.as
    .post(`/api/members/${grandpa}/relationships`)
    .send({ type: 'child', relatedId: father });
  for (const id of [grandpa, alone]) await adult.as.post(`/api/members/${id}/archive`);

  const response = await adult.as.get('/api/members/tree');
  expect(response.body).toMatchObject({
    data: {
      members: [
        { id: grandpa, archived: true, hasPhoto: false },
        { id: father, archived: false },
      ],
      links: [{ type: 'parent', from: grandpa, to: father }],
      problems: [],
    },
  });
});

it('hides members of other families everywhere', async () => {
  const admin = await f.person('super_admin');
  const stranger = await f.person('super_admin', { familyId: await f.createFamily('Other') });
  const own = await add(admin, 'Own');
  const id = await add(stranger, 'Hidden Person');
  const url = `/api/members/${id}`;
  const link = { type: 'parent', relatedId: id };
  const responses = await Promise.all([
    admin.as.get(url),
    admin.as.put(url).send({ version: 1, fullName: 'X' }),
    admin.as.put(`${url}/phones`).send({ version: 1, items: [] }),
    admin.as.post(`${url}/archive`),
    admin.as.get(`${url}/photo`),
    admin.as.delete(`${url}/photo`),
    admin.as.post(`${url}/events`).send({ title: 'X', happenedOn: '2020-01-01' }),
    admin.as.post(`${url}/relationships`).send({ type: 'child', relatedId: own }),
    admin.as.post(`/api/members/${own}/relationships`).send(link),
  ]);
  expect(responses.map((response) => response.status)).toEqual(Array(9).fill(404));
  expect(await names(admin)).toEqual(['Own']);
});

function binary(
  response: request.Response,
  done: (error: Error | null, data: Buffer) => void,
): void {
  const stream = response as unknown as NodeJS.ReadableStream;
  const chunks: Buffer[] = [];
  stream.on('data', (chunk: Buffer) => chunks.push(chunk));
  stream.on('end', () => done(null, Buffer.concat(chunks)));
}
