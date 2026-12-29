import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
const clip = await readFile(path.join(import.meta.dirname, '../fixtures/clip.webm'));
let counter = 0;

/** A picture that differs every time. */
function photo(options: { width?: number; height?: number; exif?: object } = {}): Promise<Buffer> {
  counter++;
  const background = { r: counter % 256, g: (counter * 7) % 256, b: Math.floor(counter / 256) };
  const { width = 60, height = 40 } = options;
  const image = sharp({ create: { width, height, channels: 3, background } }).png();
  return options.exif
    ? image
        .jpeg({ quality: 100 })
        .withExif(options.exif)
        .withMetadata({ orientation: 6 }) // Held upright, as phones do.
        .toBuffer()
    : image.withExif({ IFD0: { ImageDescription: `picture ${counter}` } }).toBuffer();
}
const upload = (person: Person, data: Buffer, name = 'a.png', query = '') =>
  person.as
    .post(`/api/gallery${query}`)
    .set('Content-Type', 'application/octet-stream')
    .set('X-File-Name', encodeURIComponent(name))
    .send(data);
async function add(person: Person, data?: Buffer, name = 'a.png', query = ''): Promise<string> {
  const response = await upload(person, data ?? (await photo()), name, query);
  expect(response.status).toBe(201);
  return (response.body as { data: { id: string } }).data.id;
}
interface Media {
  version: number;
  takenAt: string;
  albums: { title: string }[];
  [field: string]: unknown;
}
async function get(person: Person, id: string): Promise<Media> {
  const response = await person.as.get(`/api/gallery/${id}`);
  expect(response.status).toBe(200);
  return (response.body as { data: { media: Media } }).data.media;
}
async function list(person: Person, query = ''): Promise<string[]> {
  const response = await person.as.get(`/api/gallery${query}`);
  expect(response.status).toBe(200);
  return (response.body as { data: { media: { id: string }[] } }).data.media.map(({ id }) => id);
}
async function edit(person: Person, id: string, more: object) {
  const { version, takenAt, visibility } = await get(person, id);
  return person.as.put(`/api/gallery/${id}`).send({ version, takenAt, visibility, ...more });
}
async function album(person: Person, more: object = {}): Promise<string> {
  const response = await person.as.post('/api/gallery/albums').send({ title: 'Album', ...more });
  expect(response.status).toBe(201);
  return (response.body as { data: { id: string } }).data.id;
}
const code = (response: { body: unknown }) =>
  (response.body as { error: { code: string } }).error.code;
const stored = async () => {
  const folders = ['media/photos', 'media/videos', 'media/thumbnails', 'temp'];
  const files = await Promise.all(folders.map((x) => readdir(path.join(f.test.storageRoot, x))));
  return files.map((names) => names.length);
};

describe('adding photos', () => {
  it('keeps the original, and makes copies without hidden data', async () => {
    const adult = await f.person('adult');
    const data = await photo({
      width: 3000,
      height: 1000,
      exif: {
        IFD0: { Make: 'SecretCamera' },
        IFD2: { DateTimeOriginal: '2019:08:31 07:15:30' },
        IFD3: { GPSLatitude: '3/1 8/1 0/1', GPSLatitudeRef: 'N' },
      },
    });
    const id = await add(adult, data, 'Raya 🎉.JPG', '?date=2001-01-01T00:00:00');
    expect(await get(adult, id)).toMatchObject({
      kind: 'photo',
      takenAt: '2019-08-31T07:15:30',
      originalName: 'Raya 🎉.JPG',
      mimeType: 'image/jpeg',
      width: 1000,
      height: 3000,
      own: true,
    });
    const fetch = (kind: string) => adult.as.get(`/api/gallery/${id}/${kind}`).buffer(true);
    const original = await fetch('original?download=true');
    expect((original.body as Buffer).equals(data)).toBe(true);
    expect(original.headers['content-disposition']).toMatch(/^attachment/);
    for (const [kind, width, height] of [
      ['preview', 683, 2048],
      ['thumbnail', 400, 400],
    ] as const) {
      const response = await fetch(kind);
      expect(response.headers).toMatchObject({
        'content-type': 'image/webp',
        'cache-control': 'no-store',
      });
      const meta = await sharp(response.body as Buffer).metadata();
      expect(meta).toMatchObject({ format: 'webp', width, height });
      expect(meta.exif).toBeUndefined();
    }
  });

  it('uses the date of the file, or now, when the photo has none or a wrong one', async () => {
    const adult = await f.person('adult');
    const dated = await add(adult, undefined, 'a.png', '?date=2015-02-03T04:05:06');
    expect((await get(adult, dated)).takenAt).toBe('2015-02-03T04:05:06');
    const unset = await photo({ exif: { IFD2: { DateTimeOriginal: '1980:01:01 00:00:00' } } });
    const id = await add(adult, unset, 'a.jpg');
    const age = Date.now() - Date.parse(`${(await get(adult, id)).takenAt}+08:00`);
    expect(Math.abs(age)).toBeLessThan(60_000);
  });

  it.each([
    ['a wrong type', 'a.gif', Buffer.from('GIF89a'), 415],
    ['a damaged photo', 'a.jpg', Buffer.from('ffd8ffe000104a464946', 'hex'), 415],
    ['a renamed file', 'a.mp4', Buffer.from('%PDF-1.4'), 415],
    ['a HEIC picture named as a video', 'a.mp4', Buffer.from('\0\0\0\x18ftypheic'), 415],
    ['a photo above the limit', 'a.jpg', Buffer.alloc(1024 * 1024 + 1, 0xff), 415],
  ])('refuses %s and leaves nothing behind', async (_name, name, data, status) => {
    const adult = await f.person('adult');
    const before = await stored();
    expect((await upload(adult, data, name)).status).toBe(status);
    expect(await stored()).toEqual(before);
  });

  it('has separate limits for photos and videos', async () => {
    const adult = await f.person('adult');
    const before = await stored();
    const padding = Buffer.alloc(1024 * 1024 + 1);
    const large = Buffer.concat([await photo(), padding]);
    expect((await upload(adult, large)).status).toBe(413);
    expect(await stored()).toEqual(before);
    expect((await upload(adult, Buffer.concat([clip, padding]), 'a.webm')).status).toBe(201);
  });

  it('stores the same file once, but adds it to the album', async () => {
    const adult = await f.person('adult');
    const other = await f.person('adult');
    const data = await photo();
    const id = await add(adult, data, 'a.png', '?visibility=private');
    const before = await stored();
    const target = await album(adult);
    const again = await upload(adult, data, 'b.png', `?album=${target}`);
    expect(again.status).toBe(200);
    expect(again.body).toEqual({ data: { id, duplicate: true } });
    expect(await stored()).toEqual(before);
    expect(await list(adult, `?album=${target}`)).toEqual([id]);
    // Does not reveal that someone else has it.
    expect((await upload(other, data)).status).toBe(201);

    await adult.as.post(`/api/gallery/${id}/trash`);
    expect((await get(adult, id)).trashed).toBe(true);
  });
});

describe('videos', () => {
  it('are sent in parts and get a picture from the browser', async () => {
    const adult = await f.person('adult');
    const id = await add(adult, clip, 'clip.webm', '?date=2020-01-01T10:00:00');
    expect(await get(adult, id)).toMatchObject({ kind: 'video', hasThumbnail: false, width: null });
    const url = `/api/gallery/${id}/original`;
    const part = await adult.as.get(url).set('Range', 'bytes=10-19').buffer(true);
    expect(part.status).toBe(206);
    expect(part.headers).toMatchObject({
      'content-range': `bytes 10-19/${clip.length}`,
      'content-length': '10',
      'content-type': 'video/webm',
    });
    expect((part.body as Buffer).equals(clip.subarray(10, 20))).toBe(true);
    const end = await adult.as.get(url).set('Range', 'bytes=-5').buffer(true);
    expect((end.body as Buffer).equals(clip.subarray(-5))).toBe(true);
    expect((await adult.as.get(url).set('Range', 'bytes=99999999-')).status).toBe(416);
    expect((await adult.as.get(url)).status).toBe(200);

    const poster = (data: Buffer, target = id) =>
      adult.as.put(`/api/gallery/${target}/poster`).set('Content-Type', 'image/png').send(data);
    expect((await adult.as.get(`/api/gallery/${id}/thumbnail`)).status).toBe(404);
    expect((await poster(Buffer.from('no'))).status).toBe(400);
    expect((await poster(await photo())).status).toBe(204);
    const before = await stored();
    expect((await poster(await photo())).status).toBe(204);
    expect(await stored()).toEqual(before);
    expect((await adult.as.get(`/api/gallery/${id}/thumbnail`)).status).toBe(200);
    expect(code(await poster(await photo(), await add(adult)))).toBe('NOT_A_VIDEO');
  });
});

describe('who sees what', () => {
  it('hides private items and other families on every route', async () => {
    const owner = await f.person('adult');
    const admin = await f.person('super_admin');
    const child = await f.person('child');
    const stranger = await f.person('super_admin', { familyId: await f.createFamily() });
    const shared = await add(owner);
    const secret = await add(owner, undefined, 'hidden-name.png', '?visibility=private');
    await edit(owner, secret, { caption: 'Hidden caption', tags: ['hush'] });
    expect((await list(owner)).sort()).toEqual([shared, secret].sort());
    expect(await list(admin)).toEqual([shared]);
    expect(await list(child)).toEqual([shared]);
    expect(await list(stranger)).toEqual([]);
    expect((await admin.as.get('/api/gallery')).text).not.toContain('hush');

    const attempts = async (person: Person, id: string) => {
      const url = `/api/gallery/${id}`;
      const body = { version: 1, takenAt: '2020-01-01T00:00', visibility: 'family' };
      const target = await album(person);
      const responses = [
        await person.as.get(url),
        await person.as.get(`${url}/original`),
        await person.as.get(`${url}/preview`),
        await person.as.get(`${url}/thumbnail`),
        await person.as.put(url).send(body),
        await person.as.put(`${url}/favourite`),
        await person.as.post(`${url}/trash`),
        await person.as.post(`${url}/restore`),
        await person.as.delete(url),
        await person.as.delete(`/api/gallery/albums/${target}/media/${id}`),
      ];
      const added = await person.as
        .post(`/api/gallery/albums/${target}/media`)
        .send({ mediaIds: [id] });
      expect(added.body).toEqual({ data: { added: 0 } });
      return new Set(responses.map((response) => response.status));
    };
    expect(await attempts(admin, secret)).toEqual(new Set([404]));
    expect(await attempts(stranger, shared)).toEqual(new Set([404]));
    expect((await child.as.get(`/api/gallery/${shared}/preview`)).status).toBe(200);
    expect((await child.as.post(`/api/gallery/${shared}/trash`)).status).toBe(403);
    expect((await edit(admin, shared, { visibility: 'private' })).status).toBe(403);
    expect((await admin.as.get('/api/audit')).text + f.test.logs.join('')).not.toMatch(/hidden/i);
  });

  it('shows shared albums without private photos, and hides private albums', async () => {
    const owner = await f.person('adult');
    const other = await f.person('adult');
    const target = await album(owner, { title: 'Trip' });
    const hidden = await album(owner, { title: 'Diary', visibility: 'private' });
    const shared = await add(owner, undefined, 'a.png', `?album=${target}`);
    const secret = await add(owner, undefined, 'a.png', `?album=${target}&visibility=private`);
    await owner.as.post(`/api/gallery/albums/${hidden}/media`).send({ mediaIds: [shared] });

    const albums = async (person: Person) =>
      (
        (await person.as.get('/api/gallery/albums')).body as {
          data: { albums: { title: string; count: number; coverId: string }[] };
        }
      ).data.albums.map(({ title, count }) => `${title} ${count}`);
    expect((await albums(owner)).sort()).toEqual(['Diary 1', 'Trip 2']);
    expect(await albums(other)).toEqual(['Trip 1']);
    expect(await list(other, `?album=${target}`)).toEqual([shared]);
    expect(await list(other, `?album=${hidden}`)).toEqual([]);
    expect((await get(other, shared)).albums.map(({ title }) => title)).toEqual(['Trip']);
    for (const request of [
      other.as.get(`/api/gallery/albums/${hidden}`),
      other.as.put(`/api/gallery/albums/${hidden}`).send({ version: 1, title: 'X' }),
      other.as.delete(`/api/gallery/albums/${hidden}`),
      other.as.post(`/api/gallery/albums/${hidden}/media`).send({ mediaIds: [shared] }),
      upload(other, await photo(), 'a.png', `?album=${hidden}`),
    ]) {
      expect((await request).status).toBe(404);
    }
    const url = `/api/gallery/albums/${target}`;
    const change = { version: 1, title: 'Trip 2', visibility: 'private' };
    expect((await other.as.put(url).send(change)).status).toBe(403);
    expect((await owner.as.put(url).send({ ...change, visibility: 'family' })).status).toBe(204);
    expect(code(await owner.as.put(url).send({ ...change, visibility: 'family' }))).toBe(
      'CHANGED_MEANWHILE',
    );
    // Deleting an album keeps what is in it.
    expect((await owner.as.delete(url)).status).toBe(204);
    expect(await list(owner)).toContain(secret);
  });
});

describe('details and finding', () => {
  it('edits, searches, filters and sorts by date', async () => {
    const adult = await f.person('adult');
    const other = await f.person('viewer');
    const member = (
      (await adult.as.post('/api/members').send({ fullName: 'Aminah' })).body as {
        data: { id: string };
      }
    ).data.id;
    const old = await add(adult, undefined, 'IMG_1.png', '?date=2010-01-01T00:00:00');
    const recent = await add(adult, undefined, 'x.png', '?date=2020-01-01T00:00:00');
    const video = await add(adult, clip, 'v.webm', '?date=2015-01-01T00:00:00');
    expect(await list(adult)).toEqual([recent, video, old]);

    const saved = await edit(adult, old, {
      caption: '100% fun',
      category: 'holiday',
      tags: ['Beach', 'beach'],
      memberIds: [member],
      takenAt: '2021-05-06T07:08',
    });
    expect(saved.status).toBe(204);
    expect(await get(adult, old)).toMatchObject({
      caption: '100% fun',
      tags: ['beach'],
      takenAt: '2021-05-06T07:08:00',
      members: [{ id: member, name: 'Aminah' }],
    });
    expect(await list(adult)).toEqual([old, recent, video]);
    for (const query of [
      'search=aminah',
      'search=%25',
      'search=IMG_',
      'search=BEACH',
      'category=holiday',
      'tag=beach',
      `member=${member}`,
    ]) {
      expect([query, await list(adult, `?${query}`)]).toEqual([query, [old]]);
    }
    expect(await list(adult, '?kind=video')).toEqual([video]);
    expect((await adult.as.put(`/api/gallery/${recent}/favourite`)).status).toBe(204);
    expect((await adult.as.put(`/api/gallery/${recent}/favourite`)).status).toBe(204);
    expect(await list(adult, '?favourite=true')).toEqual([recent]);
    expect(await list(other, '?favourite=true')).toEqual([]);
    await adult.as.delete(`/api/gallery/${recent}/favourite`);
    expect(await list(adult, '?favourite=true')).toEqual([]);

    const stale = { version: 1, takenAt: '2020-01-01T00:00', visibility: 'family' };
    expect(code(await adult.as.put(`/api/gallery/${old}`).send(stale))).toBe('CHANGED_MEANWHILE');
    expect((await edit(adult, old, { takenAt: '2021-13-45T00:00' })).status).toBe(400);
    const nobody = '00000000-0000-4000-8000-000000000000';
    expect((await edit(adult, old, { memberIds: [nobody] })).status).toBe(409);

    const start = await other.as.get('/api/dashboard');
    expect(start.body).toMatchObject({
      data: { gallery: { photos: 2, videos: 1, newest: [{ id: old }, { id: recent }, {}] } },
    });
  });

  it('takes photos out of an album', async () => {
    const adult = await f.person('adult');
    const target = await album(adult);
    const id = await add(adult, undefined, 'a.png', `?album=${target}`);
    const url = `/api/gallery/albums/${target}/media/${id}`;
    expect((await adult.as.delete(url)).status).toBe(204);
    expect(await list(adult, `?album=${target}`)).toEqual([]);
    expect(await list(adult)).toEqual([id]);
  });
});

it('moves to the trash, restores, and deletes all files for good', async () => {
  const adult = await f.person('adult');
  const admin = await f.person('family_admin');
  const before = await stored();
  const data = await photo();
  const id = await add(adult, data);
  const url = `/api/gallery/${id}`;
  expect(code(await admin.as.delete(url))).toBe('NOT_IN_TRASH');
  await adult.as.post(`${url}/trash`);
  expect(await list(adult)).toEqual([]);
  expect(await list(adult, '?trashed=true')).toEqual([id]);
  expect(code(await upload(adult, data))).toBe('IN_TRASH');
  expect(code(await edit(adult, id, {}))).toBe('IN_TRASH');
  await adult.as.post(`${url}/restore`);
  expect(await list(adult)).toEqual([id]);
  await adult.as.post(`${url}/trash`);
  expect((await adult.as.delete(url)).status).toBe(403);
  expect((await admin.as.delete(url)).status).toBe(204);
  expect(await stored()).toEqual(before);

  const own = await add(adult, undefined, 'a.png', '?visibility=private');
  await adult.as.post(`/api/gallery/${own}/trash`);
  expect((await adult.as.delete(`/api/gallery/${own}`)).status).toBe(204);
});
