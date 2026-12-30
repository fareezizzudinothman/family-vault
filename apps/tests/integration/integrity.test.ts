import { rm, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  checkIntegrity,
  isHealthy,
} from '../../backend/src/modules/integrity/integrity.service.js';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
const check = () => checkIntegrity(f.test.pool, f.test.storage);

let admin: Person;
let photo: { original: string; thumbnail: string };
beforeEach(async () => {
  await f.db.owner.query('DELETE FROM media');
  for (const { key } of await f.test.storage.listFiles()) await f.test.storage.deleteFile(key);
  admin = await f.person('super_admin');
  const picture = await sharp({
    create: { width: 40, height: 30, channels: 3, background: '#246' },
  })
    .jpeg()
    .toBuffer();
  const response = await admin.as
    .post('/api/gallery')
    .set('Content-Type', 'application/octet-stream')
    .set('X-File-Name', 'beach.jpg')
    .send(picture);
  expect(response.status).toBe(201);
  const { rows } = await f.db.owner.query<typeof photo>(
    'SELECT storage_key AS original, thumbnail_key AS thumbnail FROM media',
  );
  photo = rows[0]!;
});

describe('comparing files and records', () => {
  it('is content when everything matches', async () => {
    const report = await check();
    expect(report).toMatchObject({ missing: [], damaged: [], unused: [], mixedFamilies: [] });
    expect(report.files).toBeGreaterThanOrEqual(2);
    expect(isHealthy(report)).toBe(true);
  });

  it('finds missing files, also small copies', async () => {
    await rm(f.test.storage.resolve(photo.thumbnail));
    const report = await check();
    expect(report.missing).toEqual([photo.thumbnail]);
    expect(isHealthy(report)).toBe(false);
  });

  it('finds a changed file even when its size is the same', async () => {
    const size = await f.test.storage.sizeOf(photo.original);
    await writeFile(f.test.storage.resolve(photo.original), Buffer.alloc(size, 1));
    const report = await check();
    expect(report.damaged).toEqual([photo.original]);
    expect(isHealthy(report)).toBe(false);
  });

  it('mentions files without a record, but does not call them a problem or delete them', async () => {
    const key = await f.test.storage.saveFile('profiles', 'webp', Buffer.from('left over'));
    await f.test.storage.saveFile('temp', 'part', Buffer.from('half an upload'));
    const report = await check();
    expect(report.unused).toEqual([key]);
    expect(report.unfinishedUploads).toBe(1);
    expect(isHealthy(report)).toBe(true);
    expect(await f.test.storage.sizeOf(key)).toBe(9);
  });

  it('does not miss an upload that was never saved', async () => {
    const upload = await admin.as
      .post('/api/documents/uploads')
      .set('Content-Type', 'application/octet-stream')
      .set('X-File-Name', 'list.txt')
      .send(Buffer.from('eggs and milk'));
    expect(upload.status).toBe(201);
    const { rows } = await f.db.owner.query<{ key: string }>(
      'SELECT storage_key AS key FROM uploads',
    );
    await f.test.storage.deleteFile(rows[0]!.key);
    const report = await check();
    expect(report.missing).toEqual([]);
    expect(isHealthy(report)).toBe(true);
  });

  it('finds records that point to another family', async () => {
    const stranger = await f.person('adult', { familyId: await f.createFamily('Other') });
    const note = { name: 'Mixed', category: 'general', visibility: 'family' };
    const created = await admin.as.post('/api/notes').send({ ...note, body: 'Text' });
    const { id } = (created.body as { data: { id: string } }).data;
    await f.db.owner.query('UPDATE notes SET created_by = $2 WHERE id = $1', [id, stranger.id]);
    const report = await check();
    expect(report.mixedFamilies).toEqual([{ link: 'notes.created_by', rows: 1 }]);
    expect(isHealthy(report)).toBe(false);
  });

  it('stops at missing patches, because the tables may not exist', async () => {
    await f.db.owner.query("DELETE FROM schema_patches WHERE patch_name = '0015_notes_household'");
    const report = await check();
    expect(report.missingPatches).toEqual(['0015_notes_household']);
    expect(isHealthy(report)).toBe(false);
    await f.db.owner.query("INSERT INTO schema_patches VALUES ('0015_notes_household', 'again')");
  });

  it('knows every column that names a file', async () => {
    // A new one must be added to the check, and to this list.
    const { rows } = await f.db.owner.query<{ name: string }>(
      `SELECT table_name || '.' || column_name AS name FROM information_schema.columns
        WHERE table_schema = current_schema() AND column_name LIKE '%\\_key' ORDER BY 1`,
    );
    expect(rows.map((row) => row.name)).toEqual([
      'document_versions.storage_key',
      'family_members.photo_key',
      'media.preview_key',
      'media.storage_key',
      'media.thumbnail_key',
      'system_settings.logo_key',
      // Left out of the check on purpose: files that were never saved.
      'uploads.storage_key',
    ]);
  });
});
