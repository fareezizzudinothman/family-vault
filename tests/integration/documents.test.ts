import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DocumentsService } from '../../backend/src/modules/documents/documents.service.js';
import { LocalStorageService } from '../../backend/src/services/storage/local-storage.service.js';
import { createLogger } from '../../backend/src/utils/logger.js';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
let counter = 0;
/** A small file that differs every time. */
const pdf = (text = String(++counter)) => Buffer.from(`%PDF-1.4\n${text}\n%%EOF`);

const upload = (person: Person, name: string, data: Buffer) =>
  person.as
    .post('/api/documents/uploads')
    .set('Content-Type', 'application/octet-stream')
    .set('X-File-Name', encodeURIComponent(name))
    .send(data);
async function uploaded(person: Person, data = pdf(), name = 'file.pdf'): Promise<string> {
  const response = await upload(person, name, data);
  expect(response.status).toBe(201);
  return (response.body as { data: { upload: { id: string } } }).data.upload.id;
}
async function add(person: Person, more: object = {}, data = pdf(), name = 'file.pdf') {
  const uploadId = await uploaded(person, data, name);
  const response = await person.as
    .post('/api/documents')
    .send({ title: 'Document', category: 'family', uploadId, ...more });
  expect(response.status).toBe(201);
  return (response.body as { data: { id: string } }).data.id;
}
interface View {
  version: number;
  currentVersion: number;
  versions: { number: number }[];
  [field: string]: unknown;
}
async function get(person: Person, id: string): Promise<View> {
  const response = await person.as.get(`/api/documents/${id}`);
  expect(response.status).toBe(200);
  return (response.body as { data: { document: View } }).data.document;
}
async function titles(person: Person, query = ''): Promise<string[]> {
  const response = await person.as.get(`/api/documents${query}`);
  expect(response.status).toBe(200);
  return (response.body as { data: { documents: { title: string }[] } }).data.documents.map(
    (item) => item.title,
  );
}
const stored = async (folder: string) =>
  (await readdir(path.join(f.test.storageRoot, folder))).length;
const code = (response: { body: unknown }) =>
  (response.body as { error: { code: string } }).error.code;

describe('adding documents', () => {
  it('stores the file under a random name and returns it unchanged', async () => {
    const adult = await f.person('adult');
    const data = pdf();
    const name = 'Sijil "Nikah" – 婚.pdf';
    const id = await add(
      adult,
      { title: ' Marriage ', tags: ['Penting', 'penting ', 'a'], issuedOn: '2015-01-02' },
      data,
      name,
    );
    const document = await get(adult, id);
    expect(document).toMatchObject({
      title: 'Marriage',
      tags: ['a', 'penting'],
      issuedOn: '2015-01-02',
      expiresOn: null,
      originalName: name,
      mimeType: 'application/pdf',
      size: data.length,
      own: true,
      versions: [{ number: 1 }],
    });
    expect(JSON.stringify(document)).not.toMatch(/documents\/|storage/i);

    const view = await adult.as.get(`/api/documents/${id}/content`).buffer(true);
    expect(view.headers).toMatchObject({
      'content-type': 'application/pdf',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    expect(view.headers['content-disposition']).toMatch(/^inline/);
    expect(view.headers['content-security-policy']).toContain('sandbox');
    expect(Buffer.from(view.body as Buffer).equals(data)).toBe(true);
    const download = await adult.as.get(`/api/documents/${id}/content?download=true`);
    expect(download.headers['content-disposition']).toMatch(/^attachment.*filename\*=UTF-8''/);

    const files = await readdir(path.join(f.test.storageRoot, 'documents/family'));
    expect(files.every((file) => /^[\da-f-]{36}\.pdf$/.test(file))).toBe(true);
    expect(await f.auditActions()).toEqual([
      'documents.created',
      'documents.viewed',
      'documents.downloaded',
    ]);
  });

  it('keeps only the last part of a file name', async () => {
    const adult = await f.person('adult');
    const id = await add(adult, {}, pdf(), '..\\..\\etc/../evil\n.pdf');
    expect((await get(adult, id)).originalName).toBe('evil.pdf');
  });

  it.each([
    ['a wrong extension', 'page.html', Buffer.from('<script>1</script>'), 415],
    ['contents that do not match', 'photo.pdf', Buffer.from('MZ not a pdf'), 415],
    ['an empty file', 'empty.pdf', Buffer.alloc(0), 415],
    ['a file that is too large', 'big.pdf', Buffer.alloc(1024 * 1024 + 1, 'a'), 413],
    ['a missing name', '', pdf(), 400],
  ])('refuses %s and leaves nothing behind', async (_name, name, data, status) => {
    const adult = await f.person('adult');
    const before = await stored('temp');
    expect((await upload(adult, name, data)).status).toBe(status);
    expect(await stored('temp')).toBe(before);
  });

  it('refuses other content types and broken names', async () => {
    const adult = await f.person('adult');
    const post = () => adult.as.post('/api/documents/uploads');
    expect((await post().set('X-File-Name', 'a.pdf').send({ a: 1 })).status).toBe(415);
    const broken = post().set('Content-Type', 'application/octet-stream').set('X-File-Name', '%E0');
    expect((await broken.send(pdf())).status).toBe(400);
  });

  it('warns about duplicates, but only ones the person may see', async () => {
    const adult = await f.person('adult');
    const other = await f.person('adult');
    const data = pdf();
    const secret = await add(adult, { title: 'Secret', visibility: 'private' }, data);
    // Would reveal that someone has this file.
    await add(other, { title: 'Mine' }, data);

    const uploadId = await uploaded(adult, data);
    const body = { title: 'Again', category: 'family', uploadId };
    const refused = await adult.as.post('/api/documents').send(body);
    expect(refused.status).toBe(409);
    expect(code(refused)).toBe('DUPLICATE_FILE');
    const allowed = await adult.as.post('/api/documents').send({ ...body, allowDuplicate: true });
    expect(allowed.status).toBe(201);
    expect((await get(adult, secret)).title).toBe('Secret');
  });

  it('uses an upload once, only for its owner, and keeps it when saving fails', async () => {
    const adult = await f.person('adult');
    const other = await f.person('adult');
    const uploadId = await uploaded(adult);
    const body = { title: 'One', category: 'family', uploadId };
    expect(code(await other.as.post('/api/documents').send(body))).toBe('UPLOAD_GONE');

    const nobody = '00000000-0000-4000-8000-000000000000';
    const failed = await adult.as.post('/api/documents').send({ ...body, memberIds: [nobody] });
    expect(failed.status).toBe(409);
    const both = await Promise.all([
      adult.as.post('/api/documents').send(body),
      adult.as.post('/api/documents').send(body),
    ]);
    expect(both.map((response) => response.status).sort()).toEqual([201, 409]);
  });

  it('checks the details', async () => {
    const adult = await f.person('adult');
    const response = await adult.as.post('/api/documents').send({
      title: ' ',
      category: 'secret',
      uploadId: 'x',
      issuedOn: '2020-02-30',
    });
    expect(response.status).toBe(400);
    expect(
      Object.keys((response.body as { error: { fields: object } }).error.fields).sort(),
    ).toEqual(['category', 'issuedOn', 'title', 'uploadId']);
    const uploadId = await uploaded(adult);
    const wrongOrder = await adult.as.post('/api/documents').send({
      title: 'A',
      category: 'family',
      uploadId,
      issuedOn: '2020-02-02',
      expiresOn: '2020-02-01',
    });
    expect(wrongOrder.body).toMatchObject({
      error: { fields: { expiresOn: 'This is before the issue date.' } },
    });
  });
});

describe('who sees what', () => {
  it('hides other families, private and sensitive documents on every route', async () => {
    const owner = await f.person('adult');
    const admin = await f.person('super_admin');
    const viewer = await f.person('viewer');
    const stranger = await f.person('super_admin', { familyId: await f.createFamily() });
    const shared = await add(owner, { title: 'Shared', tags: ['open'] });
    const medical = await add(owner, { title: 'Medical', category: 'medical', tags: ['blood'] });
    const secret = await add(owner, {
      title: 'Secret',
      visibility: 'private',
      category: 'legal',
      tags: ['hush'],
    });

    expect((await titles(owner)).sort()).toEqual(['Medical', 'Secret', 'Shared']);
    expect((await titles(admin)).sort()).toEqual(['Medical', 'Shared']);
    expect(await titles(viewer)).toEqual(['Shared']);
    expect(await titles(stranger)).toEqual([]);
    expect(await titles(viewer, '?search=medical')).toEqual([]);
    const { text } = await viewer.as.get('/api/documents');
    expect(text).not.toMatch(/blood|hush/);

    const uploadId = await uploaded(admin);
    const details = { title: 'X', category: 'family', version: 1 };
    const attempts = async (person: Person, id: string) => {
      const url = `/api/documents/${id}`;
      const responses = [
        await person.as.get(url),
        await person.as.get(`${url}/content`),
        await person.as.put(url).send(details),
        await person.as.post(`${url}/versions`).send({ uploadId }),
        await person.as.post(`${url}/trash`),
        await person.as.post(`${url}/restore`),
        await person.as.delete(url),
      ];
      return new Set(responses.map((response) => response.status));
    };
    expect(await attempts(admin, secret)).toEqual(new Set([404]));
    expect(await attempts(stranger, shared)).toEqual(new Set([404]));
    expect((await viewer.as.get(`/api/documents/${medical}/content`)).status).toBe(404);
    expect((await viewer.as.get(`/api/documents/${shared}/content`)).status).toBe(200);
    expect((await viewer.as.post(`/api/documents/${shared}/trash`)).status).toBe(403);
  });

  it('lets only the person who added a document change who sees it', async () => {
    const owner = await f.person('adult');
    const other = await f.person('adult');
    const id = await add(owner);
    const body = { title: 'New', category: 'family', version: 1, visibility: 'private' };
    expect((await other.as.put(`/api/documents/${id}`).send(body)).status).toBe(403);
    expect((await owner.as.put(`/api/documents/${id}`).send(body)).status).toBe(204);
    expect((await other.as.get(`/api/documents/${id}`)).status).toBe(404);
  });

  it('never puts titles or file names in the activity log or server log', async () => {
    const owner = await f.person('adult');
    const admin = await f.person('super_admin');
    await add(owner, { title: 'Hidden Title', visibility: 'private' }, pdf(), 'hidden-name.pdf');
    const { text } = await admin.as.get('/api/audit');
    expect(text).toContain('documents.created');
    expect(text + f.test.logs.join('')).not.toMatch(/hidden.(title|name)/i);
  });
});

describe('finding documents', () => {
  it('searches, filters, sorts and counts', async () => {
    const adult = await f.person('adult');
    const member = (
      (await adult.as.post('/api/members').send({ fullName: 'Aminah' })).body as {
        data: { id: string };
      }
    ).data.id;
    const day = (offset: number) =>
      new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    await add(adult, {
      title: 'Passport',
      category: 'identity',
      memberIds: [member],
      expiresOn: day(20),
    });
    await add(
      adult,
      { title: 'Old card', tags: ['bank'], expiresOn: day(-20) },
      pdf(),
      'scan_1.pdf',
    );
    await add(adult, { title: '100% cotton', description: 'Receipt', expiresOn: day(200) });

    expect(await titles(adult, '?search=aminah')).toEqual(['Passport']);
    expect(await titles(adult, '?search=BANK')).toEqual(['Old card']);
    expect(await titles(adult, '?search=receipt')).toEqual(['100% cotton']);
    expect(await titles(adult, '?search=%25')).toEqual(['100% cotton']);
    expect(await titles(adult, '?search=scan_1')).toEqual(['Old card']);
    expect(await titles(adult, '?search=_')).toEqual(['Old card']);
    expect(await titles(adult, '?category=identity')).toEqual(['Passport']);
    expect(await titles(adult, '?tag=bank')).toEqual(['Old card']);
    expect(await titles(adult, `?member=${member}`)).toEqual(['Passport']);
    expect(await titles(adult, '?expiring=0')).toEqual(['Old card']);
    expect(await titles(adult, '?expiring=30&sort=expiry')).toEqual(['Old card', 'Passport']);
    expect(await titles(adult, '?sort=title')).toEqual(['100% cotton', 'Old card', 'Passport']);
    expect(await titles(adult, '?page=2')).toEqual([]);
    expect((await adult.as.get('/api/documents?page=2')).body).toMatchObject({
      data: { total: 3, pages: 1, tags: ['bank'] },
    });
    expect((await adult.as.get('/api/documents?sort=drop')).status).toBe(400);
  });
});

describe('changing documents', () => {
  it('refuses to overwrite a change made meanwhile', async () => {
    const adult = await f.person('adult');
    const id = await add(adult, { tags: ['old'] });
    const save = (title: string) =>
      adult.as
        .put(`/api/documents/${id}`)
        .send({ title, category: 'legal', version: 1, tags: ['new'] });
    expect((await save('First')).status).toBe(204);
    expect(code(await save('Second'))).toBe('CHANGED_MEANWHILE');
    expect(await get(adult, id)).toMatchObject({ title: 'First', tags: ['new'], version: 2 });
  });

  it('keeps every version, also when two are added at once', async () => {
    const adult = await f.person('adult');
    const first = pdf();
    const id = await add(adult, {}, first);
    const uploads = [await uploaded(adult), await uploaded(adult, Buffer.from('text'), 'n.txt')];
    const responses = await Promise.all(
      uploads.map((uploadId) => adult.as.post(`/api/documents/${id}/versions`).send({ uploadId })),
    );
    expect(responses.map((response) => response.status)).toEqual([201, 201]);
    const document = await get(adult, id);
    expect(document.currentVersion).toBe(3);
    expect(document.versions.map(({ number }) => number)).toEqual([3, 2, 1]);
    const old = await adult.as.get(`/api/documents/${id}/content?number=1`).buffer(true);
    expect(Buffer.from(old.body as Buffer).equals(first)).toBe(true);
    expect((await adult.as.get(`/api/documents/${id}/content?number=4`)).status).toBe(404);
  });
});

describe('trash', () => {
  it('hides, restores, and deletes for good only from the trash', async () => {
    const adult = await f.person('adult');
    const admin = await f.person('family_admin');
    const before = await stored('documents/family');
    const id = await add(adult, { title: 'Bin' });
    const url = `/api/documents/${id}`;

    expect(code(await admin.as.delete(url))).toBe('NOT_IN_TRASH');
    expect((await adult.as.post(`${url}/trash`)).status).toBe(204);
    expect(await titles(adult)).toEqual([]);
    expect(await titles(adult, '?trashed=true')).toEqual(['Bin']);
    const edit = { title: 'X', category: 'family', version: 2 };
    expect(code(await adult.as.put(url).send(edit))).toBe('IN_TRASH');
    expect((await adult.as.post(`${url}/restore`)).status).toBe(204);
    expect(await titles(adult)).toEqual(['Bin']);

    await adult.as.post(`${url}/trash`);
    expect((await adult.as.delete(url)).status).toBe(403);
    expect(await stored('documents/family')).toBe(before + 1);
    expect((await admin.as.delete(url)).status).toBe(204);
    expect((await admin.as.get(url)).status).toBe(404);
    expect(await stored('documents/family')).toBe(before);
    expect(await f.auditActions()).toContain('documents.deleted');
  });

  it('lets people delete their own private documents, which nobody else can see', async () => {
    const adult = await f.person('adult');
    const id = await add(adult, { visibility: 'private' });
    await adult.as.post(`/api/documents/${id}/trash`);
    expect((await adult.as.delete(`/api/documents/${id}`)).status).toBe(204);
  });
});

describe('unfinished uploads', () => {
  it('are removed after a day, and only then', async () => {
    const adult = await f.person('adult');
    const old = await uploaded(adult);
    const recent = await uploaded(adult);
    await f.db.owner.query(
      "UPDATE uploads SET created_at = now() - interval '25 hours' WHERE id = $1",
      [old],
    );
    const before = await stored('temp');
    const storage = new LocalStorageService(f.test.storageRoot);
    const logger = createLogger('silent');
    await new DocumentsService(f.test.pool, storage, 1024, logger).removeStaleUploads();
    expect(await stored('temp')).toBe(before - 1);
    const save = (uploadId: string) =>
      adult.as.post('/api/documents').send({ title: 'A', category: 'family', uploadId });
    expect(code(await save(old))).toBe('UPLOAD_GONE');
    expect((await save(recent)).status).toBe(201);
  });
});

it('does not delete a stored file when its record is still there', async () => {
  const adult = await f.person('adult');
  const data = pdf();
  await add(adult, { category: 'vehicle' }, data);
  const folder = path.join(f.test.storageRoot, 'documents/vehicles');
  const [file] = await readdir(folder);
  expect((await readFile(path.join(folder, file!))).equals(data)).toBe(true);
});
