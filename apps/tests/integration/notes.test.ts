import sharp from 'sharp';
import { expect, it } from 'vitest';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
const NOTES = '/api/notes';
const NOTE = {
  name: 'Shopping',
  body: '- [ ] Rice\n- [x] Milk',
  category: 'shopping',
  visibility: 'family',
  tags: ['Weekly', 'food', 'weekly'],
};
type Item = Record<string, unknown> & { id: string; name: string };

async function create(person: Person, address: string, body: object): Promise<string> {
  const response = await person.as.post(address).send(body);
  expect([address, response.status, response.text]).toEqual([address, 201, response.text]);
  return (response.body as { data: { id: string } }).data.id;
}
const list = async (person: Person) =>
  ((await person.as.get(NOTES)).body as { data: { items: Item[] } }).data.items;
async function get(person: Person, id: string): Promise<Item> {
  const response = await person.as.get(`${NOTES}/${id}`);
  expect(response.status).toBe(200);
  return (response.body as { data: { item: Item } }).data.item;
}
const pinned = async (person: Person) =>
  ((await person.as.get('/api/dashboard')).body as { data: { notes?: Item[] } }).data.notes?.map(
    ({ name }) => name,
  );

it('saves, changes, pins and deletes a note', async () => {
  const adult = await f.person('adult');
  const adam = await create(adult, '/api/members', { fullName: 'Adam' });
  const id = await create(adult, NOTES, { ...NOTE, memberIds: [adam] });
  const url = `${NOTES}/${id}`;
  expect(await get(adult, id)).toMatchObject({
    ...NOTE,
    tags: ['food', 'weekly'],
    pinned: false,
    favourite: false,
    createdBy: adult.id,
    people: [{ id: adam, name: 'Adam' }],
    documents: [],
    photos: [],
  });
  const change = { ...NOTE, body: '<b>x</b>', memberIds: [], version: 1 };
  expect((await adult.as.put(url).send(change)).status).toBe(204);
  expect((await adult.as.put(url).send(change)).status).toBe(409);
  // Kept as it is: the page shows it as text and never as HTML.
  expect(await get(adult, id)).toMatchObject({ body: '<b>x</b>', people: [], version: 2 });

  for (const value of [true, true]) {
    expect((await adult.as.put(`${url}/pinned`).send({ pinned: value })).status).toBe(204);
  }
  expect(await pinned(adult)).toEqual(['Shopping']);

  // Only from the trash.
  expect((await adult.as.delete(url)).status).toBe(409);
  await adult.as.post(`${url}/archive`);
  expect(await pinned(adult)).toEqual([]);
  expect(await list(adult)).toMatchObject([{ id, archived: true, pinned: true }]);
  expect((await adult.as.delete(url)).status).toBe(204);
  expect((await adult.as.get(url)).status).toBe(404);
  expect((await adult.as.delete(url)).status).toBe(404);
  expect((await f.auditActions()).slice(1)).toEqual([
    'notes.created',
    'notes.updated',
    'notes.pinned',
    'notes.archived',
    'notes.deleted',
  ]);
});

it('keeps a private note from everyone else, also administrators', async () => {
  const [owner, admin] = [await f.person('adult'), await f.person('super_admin')];
  const id = await create(owner, NOTES, { ...NOTE, name: 'Gift ideas', visibility: 'private' });
  const url = `${NOTES}/${id}`;
  await owner.as.put(`${url}/pinned`).send({ pinned: true });
  expect(await list(owner)).toHaveLength(1);
  expect(await pinned(owner)).toEqual(['Gift ideas']);
  expect(await list(admin)).toEqual([]);
  expect(await pinned(admin)).toEqual([]);
  for (const request of [
    admin.as.get(url),
    admin.as.put(url).send({ ...NOTE, version: 1 }),
    admin.as.put(`${url}/photos`).send({ mediaIds: [] }),
    admin.as.put(`${url}/pinned`).send({ pinned: false }),
    admin.as.put(`${url}/favourite`).send({ favourite: true }),
    admin.as.post(`${url}/archive`),
    admin.as.delete(url),
  ]) {
    expect((await request).status).toBe(404);
  }
  // Nobody can take over a shared note by making it private.
  const shared = await create(owner, NOTES, NOTE);
  const refused = await admin.as
    .put(`${NOTES}/${shared}`)
    .send({ ...NOTE, visibility: 'private', version: 1 });
  expect(refused.status).toBe(409);
  const { error } = refused.body as { error: { fields: object } };
  expect(Object.keys(error.fields)).toEqual(['visibility']);
  expect(await list(owner)).toHaveLength(2);
});

it('lets viewers and children read shared notes and choose their own favourites', async () => {
  const adult = await f.person('adult');
  const id = await create(adult, NOTES, NOTE);
  const url = `${NOTES}/${id}`;
  for (const role of ['viewer', 'child'] as const) {
    const reader = await f.person(role);
    expect((await reader.as.put(`${url}/favourite`).send({ favourite: true })).status).toBe(204);
    expect(await list(reader)).toMatchObject([{ id, favourite: true }]);
    expect(await get(reader, id)).toMatchObject({ favourite: true });
    expect((await reader.as.put(url).send({ ...NOTE, version: 1 })).status).toBe(403);
    expect((await reader.as.put(`${url}/pinned`).send({ pinned: true })).status).toBe(403);
    await reader.as.put(`${url}/favourite`).send({ favourite: false });
    expect(await list(reader)).toMatchObject([{ favourite: false }]);
  }
  expect(await get(adult, id)).toMatchObject({ favourite: false });
});

it('deletes notes of others for good only with the permission', async () => {
  const [writer, other, admin] = [
    await f.person('adult'),
    await f.person('adult'),
    await f.person('family_admin'),
  ];
  const id = await create(writer, NOTES, NOTE);
  await other.as.put(`${NOTES}/${id}/favourite`).send({ favourite: true });
  await other.as.post(`${NOTES}/${id}/archive`);
  expect((await other.as.delete(`${NOTES}/${id}`)).status).toBe(403);
  expect((await admin.as.delete(`${NOTES}/${id}`)).status).toBe(204);
});

it('neither reveals nor removes people, documents and photos someone may not see', async () => {
  const owner = await f.person('adult');
  const other = await f.person('adult', { deny: ['members.view'] });
  const adam = await create(owner, '/api/members', { fullName: 'Adam' });
  const data = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#a11' } })
    .jpeg()
    .toBuffer();
  const upload = await owner.as
    .post('/api/gallery?visibility=private')
    .set('Content-Type', 'application/octet-stream')
    .set('X-File-Name', 'a.jpg')
    .send(data);
  const secret = (upload.body as { data: { id: string } }).data.id;
  const id = await create(owner, NOTES, { ...NOTE, memberIds: [adam] });
  await owner.as.put(`${NOTES}/${id}/photos`).send({ mediaIds: [secret] });

  expect(await get(other, id)).toMatchObject({ people: [], photos: [] });
  expect(await list(other)).toMatchObject([{ people: [], coverId: null }]);
  const change = { ...NOTE, name: 'New', version: 1 };
  expect((await other.as.put(`${NOTES}/${id}`).send(change)).status).toBe(204);
  await other.as.put(`${NOTES}/${id}/photos`).send({ mediaIds: [] });
  expect(await get(owner, id)).toMatchObject({
    name: 'New',
    people: [{ id: adam }],
    photos: [secret],
  });
});

it('keeps families apart', async () => {
  const adult = await f.person('adult');
  const stranger = await f.person('super_admin', { familyId: await f.createFamily() });
  const theirs = await create(stranger, '/api/members', { fullName: 'Other' });
  const id = await create(adult, NOTES, NOTE);
  const url = `${NOTES}/${id}`;
  expect(await list(stranger)).toEqual([]);
  for (const request of [
    stranger.as.get(url),
    stranger.as.put(url).send({ ...NOTE, version: 1 }),
    stranger.as.put(`${url}/favourite`).send({ favourite: true }),
    stranger.as.put(`${url}/pinned`).send({ pinned: true }),
    stranger.as.delete(url),
  ]) {
    expect((await request).status).toBe(404);
  }
  const wrong = await adult.as.post(NOTES).send({ ...NOTE, memberIds: [theirs] });
  expect(wrong.status).toBe(409);
  expect(await list(adult)).toHaveLength(1);
});

it.each([
  [{ name: ' ' }, 'name'],
  [{ category: 'password' }, 'category'],
  [{ visibility: 'public' }, 'visibility'],
  [{ body: 'x'.repeat(20_001) }, 'body'],
  [{ tags: ['x'.repeat(41)] }, 'tags.0'],
])('refuses %j', async (wrong, field) => {
  const adult = await f.person('adult');
  const response = await adult.as.post(NOTES).send({ ...NOTE, ...wrong });
  const { error } = response.body as { error: { fields: object } };
  expect([response.status, Object.keys(error.fields)]).toEqual([400, [field]]);
});
