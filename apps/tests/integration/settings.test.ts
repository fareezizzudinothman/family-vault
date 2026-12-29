import { readdir } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Settings } from '../../backend/src/modules/settings/settings.schemas.js';
import {
  defaultSettings,
  SettingsService,
} from '../../backend/src/modules/settings/settings.service.js';
import { LocalStorageService } from '../../backend/src/services/storage/local-storage.service.js';
import { createLogger } from '../../backend/src/utils/logger.js';
import sharp from 'sharp';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
let admin: Person;
let original: Settings;
beforeEach(async () => {
  admin = await f.person('super_admin');
  original = (await load()).settings;
});
afterEach(async () => {
  expect((await change(() => original)).status).toBe(204);
});

async function load(): Promise<{ settings: Settings; version: number }> {
  const response = await admin.as.get('/api/settings');
  expect(response.status).toBe(200);
  return (response.body as { data: { settings: Settings; version: number } }).data;
}
async function change(edit: (settings: Settings) => unknown) {
  const { settings, version } = await load();
  return admin.as.put('/api/settings').send({ version, settings: edit(settings) });
}
const upload = (person: Person, name = 'a.txt', text = `text ${Math.random()}`) =>
  person.as
    .post('/api/documents/uploads')
    .set('Content-Type', 'application/octet-stream')
    .set('X-File-Name', name)
    .send(Buffer.from(text));
async function addDocument(person: Person, text: string): Promise<string> {
  const uploaded = await upload(person, 'a.txt', text);
  const uploadId = (uploaded.body as { data: { upload: { id: string } } }).data.upload.id;
  const response = await person.as
    .post('/api/documents')
    .send({ title: text, category: 'family', uploadId });
  return (response.body as { data: { id: string } }).data.id;
}

describe('changing settings', () => {
  it('is for a Super Admin, unless given to someone else', async () => {
    const other = await f.person('family_admin');
    expect((await other.as.get('/api/settings')).status).toBe(403);
    const allowed = await f.person('adult', { allow: ['settings.manage'] });
    expect((await allowed.as.get('/api/settings')).status).toBe(200);
  });

  it('saves, applies at once, survives a restart and is logged', async () => {
    const response = await change((s) => ({ ...s, general: { ...s.general, appName: 'Rumah' } }));
    expect(response.status).toBe(204);
    const open = await request(f.test.app).get('/api/settings/public');
    expect(open.body).toMatchObject({ data: { appName: 'Rumah', logo: null, passwordMin: 12 } });
    expect(JSON.stringify(open.body)).not.toMatch(/storage|session|extensions/i);

    const restarted = new SettingsService(
      f.test.pool,
      new LocalStorageService('/nowhere'),
      { ...original, general: { ...original.general, appName: 'Default' } },
      createLogger('silent'),
    );
    await restarted.ensureLoaded();
    expect(restarted.current.general.appName).toBe('Rumah');
    const { text } = await admin.as.get('/api/audit');
    expect(text).toContain('"appName":{"to":"Rumah","from":"Family Vault"}');
  });

  it('refuses invalid values and changes made meanwhile', async () => {
    const bad = await change((s) => ({
      ...s,
      general: { ...s.general, timezone: 'Mars/Base', currency: 'rm' },
      uploads: { ...s.uploads, extensions: ['pdf', 'html'] },
      security: { sessionIdleMinutes: 600, sessionMaxHours: 1, passwordMin: 4 },
    }));
    expect(bad.status).toBe(400);
    expect(Object.keys((bad.body as { error: { fields: object } }).error.fields).sort()).toEqual([
      'settings.general.currency',
      'settings.general.timezone',
      'settings.security.passwordMin',
      'settings.security.sessionIdleMinutes',
      'settings.uploads.extensions.1',
    ]);
    const { settings } = await load();
    expect((await admin.as.put('/api/settings').send({ version: 0, settings })).status).toBe(400);
    const { version } = await load();
    const both = await Promise.all(
      [1, 2].map(() => admin.as.put('/api/settings').send({ version, settings })),
    );
    expect(both.map((response) => response.status).sort()).toEqual([204, 409]);
  });

  it('uses defaults for settings that a saved row does not have yet', async () => {
    const service = new SettingsService(
      f.test.pool,
      f.test.storage,
      original,
      createLogger('silent'),
    );
    await f.db.owner.query(`UPDATE system_settings SET settings = '{"general":{"theme":"dark"}}'`);
    await service.ensureLoaded();
    expect(service.current).toEqual({
      ...original,
      general: { ...original.general, theme: 'dark' },
    });
    await f.db.owner.query(`UPDATE system_settings SET settings = '{"general":{"theme":5}}'`);
    const broken = new SettingsService(
      f.test.pool,
      f.test.storage,
      original,
      createLogger('silent'),
    );
    await broken.ensureLoaded();
    expect(broken.current).toEqual(original);
  });

  it('takes its defaults from the environment settings', () => {
    const auth = { sessionIdleMs: 60_000, sessionMaxMs: 7_200_000 } as Parameters<
      typeof defaultSettings
    >[0]['auth'];
    const settings = defaultSettings({ auth, storage: { root: '/x', maxFileSize: 52_428_800 } });
    expect(settings.uploads.maxFileSizeMb).toBe(50);
    expect(settings.security).toMatchObject({ sessionIdleMinutes: 5, sessionMaxHours: 2 });
  });
});

describe('effects', () => {
  it('turns modules off for everyone, keeps their data, and back on', async () => {
    const id = await addDocument(admin, 'kept');
    await change((s) => ({
      ...s,
      modules: {
        familyTree: false,
        documents: false,
        gallery: false,
        children: false,
        insurance: false,
        vehicles: false,
        property: false,
        inventory: false,
        finances: false,
        contacts: false,
        emergency: false,
        calendar: false,
        reminders: false,
        notes: false,
        subscriptions: false,
      },
    }));
    for (const url of [
      '/api/documents',
      `/api/documents/${id}/content`,
      '/api/members/tree',
      '/api/gallery',
      '/api/children',
      '/api/insurance',
      '/api/vehicles',
      '/api/properties',
      '/api/assets',
      '/api/notes',
      '/api/subscriptions',
      '/api/finances',
      '/api/contacts',
      '/api/emergency',
      '/api/calendar',
      '/api/reminders',
      '/api/finances/savings',
    ]) {
      const response = await admin.as.get(url);
      expect(response.body).toMatchObject({ error: { code: 'MODULE_OFF' } });
    }
    expect((await admin.as.get('/api/members')).status).toBe(200);
    expect((await admin.as.get('/api/dashboard')).body).not.toHaveProperty('data.documents');
    await change(() => original);
    expect((await admin.as.get(`/api/documents/${id}`)).status).toBe(200);
  });

  it('limits uploads by type and size', async () => {
    await change((s) => ({
      ...s,
      uploads: { ...s.uploads, maxFileSizeMb: 1, extensions: ['pdf'] },
    }));
    expect((await upload(admin)).status).toBe(415);
    await change((s) => ({
      ...s,
      uploads: { ...s.uploads, maxFileSizeMb: 2, extensions: ['txt'] },
    }));
    expect((await upload(admin, 'a.txt', 'a'.repeat(1.5 * 1024 * 1024))).status).toBe(201);
  });

  it('ends idle sessions and requires longer passwords', async () => {
    await change((s) => ({
      ...s,
      security: { sessionIdleMinutes: 5, sessionMaxHours: 1, passwordMin: 30 },
    }));
    const guest = await f.person('viewer');
    await f.db.owner.query(
      "UPDATE sessions SET last_seen_at = now() - interval '6 minutes' WHERE user_id = $1",
      [guest.id],
    );
    expect((await guest.as.get('/api/members')).status).toBe(401);

    const invited = await admin.as
      .post('/api/invitations')
      .send({ email: `long-${Date.now()}@example.com`, role: 'viewer' });
    const { link } = (invited.body as { data: { link: string } }).data;
    const accepted = await request(f.test.app)
      .post('/api/invitations/accept')
      .send({
        token: link.split('token=')[1],
        displayName: 'Long',
        password: 'window cactus train 9',
      });
    expect(accepted.body).toMatchObject({
      error: { fields: { password: 'Use at least 30 characters.' } },
    });
  });

  it('stores, shows, replaces and removes a logo', async () => {
    const picture = await sharp({
      create: { width: 300, height: 100, channels: 3, background: '#285' },
    })
      .png()
      .toBuffer();
    const put = () => admin.as.put('/api/settings/logo').set('Content-Type', 'image/png');
    const folder = path.join(f.test.storageRoot, 'attachments');
    const logo = () => request(f.test.app).get('/api/settings/logo');
    expect((await logo()).status).toBe(404);
    expect((await put().send(picture)).status).toBe(204);
    expect((await put().send(picture)).status).toBe(204);
    expect(await readdir(folder)).toHaveLength(1);
    const image = await logo().buffer(true);
    expect(await sharp(image.body as Buffer).metadata()).toMatchObject({
      format: 'webp',
      width: 192,
    });
    expect((await put().send(Buffer.from('no'))).status).toBe(400);
    expect((await admin.as.delete('/api/settings/logo')).status).toBe(204);
    expect(await readdir(folder)).toHaveLength(0);
  });

  it('shows the system state without secrets', async () => {
    const response = await admin.as.get('/api/settings/system');
    expect(response.body).toMatchObject({
      data: {
        database: { status: 'up', name: f.db.config.database, user: f.db.config.user },
        storage: { ok: true, root: f.test.storageRoot },
      },
    });
    expect(response.text).not.toContain(f.db.config.password);
  });
});

it('keeps the storage folder of the server', async () => {
  // Left over from an earlier version, which could move the files.
  await f.db.owner.query("UPDATE system_settings SET storage_root = '/somewhere/else'");
  const storage = new LocalStorageService(f.test.storageRoot);
  await new SettingsService(f.test.pool, storage, original, createLogger('silent')).ensureLoaded();
  expect(storage.root).toBe(f.test.storageRoot);
  await f.db.owner.query('UPDATE system_settings SET storage_root = NULL');
  const response = await admin.as.post('/api/settings/storage/move').send({ path: '/tmp' });
  expect(response.status).toBe(404);
});
