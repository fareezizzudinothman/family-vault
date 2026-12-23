import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadAppConfig } from '../../backend/src/config/app.config.js';
import { PROJECT_ROOT } from '../../backend/src/config/paths.js';

const valid = { DB_HOST: 'localhost', DB_NAME: 'vault', DB_USER: 'app', DB_PASSWORD: 'hunter2' };

describe('loadAppConfig', () => {
  it('applies defaults and converts numbers', () => {
    const config = loadAppConfig({ ...valid, PORT: '4100', DB_PORT: '6000' });
    expect(config).toMatchObject({
      env: 'development',
      host: '127.0.0.1',
      port: 4100,
      database: { port: 6000, ssl: false, poolMax: 10 },
      storage: { root: path.join(PROJECT_ROOT, 'storage'), maxFileSize: 52_428_800 },
    });
  });

  it('keeps an absolute storage root', () => {
    const config = loadAppConfig({ ...valid, STORAGE_ROOT: '/opt/family-vault/storage' });
    expect(config.storage.root).toBe('/opt/family-vault/storage');
  });

  it.each([
    ['PORT', { PORT: 'abc' }],
    ['NODE_ENV', { NODE_ENV: 'staging' }],
    ['STORAGE_DRIVER', { STORAGE_DRIVER: 's3' }],
    ['MAX_FILE_SIZE', { MAX_FILE_SIZE: '0' }],
    ['DB_PASSWORD', { DB_PASSWORD: '' }],
    ['DB_HOST', { DB_HOST: undefined }],
    ['DB_SSL', { DB_SSL: 'yes' }],
  ])('rejects an invalid %s by name', (name, change) => {
    expect(() => loadAppConfig({ ...valid, ...change })).toThrow(name);
  });

  it('never puts values in error messages', () => {
    const load = () => loadAppConfig({ ...valid, DB_PORT: 'secret-value' });
    expect(load).toThrow('DB_PORT');
    expect(load).not.toThrow(/secret-value|hunter2/);
  });

  it.each(['frontend/public/files', 'frontend', '.'])(
    'rejects storage root %s, which overlaps public files',
    (root) => {
      expect(() => loadAppConfig({ ...valid, STORAGE_ROOT: root })).toThrow('STORAGE_ROOT');
    },
  );
});
