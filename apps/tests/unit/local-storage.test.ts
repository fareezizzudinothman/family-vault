import { chmod, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  LocalStorageService,
  STORAGE_DIRECTORIES,
} from '../../backend/src/services/storage/local-storage.service.js';

let root: string;
let storage: LocalStorageService;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'family-vault-storage-'));
  storage = new LocalStorageService(root);
});
afterEach(async () => {
  await chmod(root, 0o700);
  await rm(root, { recursive: true, force: true });
});

describe('resolve', () => {
  it('maps a key to a path inside the root', () => {
    expect(storage.resolve('documents/legal/a.pdf')).toBe(path.join(root, 'documents/legal/a.pdf'));
  });

  it.each(['', '.', '..', '../secret', 'documents/../../secret', '/etc/passwd', 'a\0.pdf'])(
    'rejects %j',
    (key) => {
      expect(() => storage.resolve(key)).toThrow('Invalid storage key');
    },
  );

  it('rejects a sibling folder that shares the root as a name prefix', () => {
    expect(() => storage.resolve(`../${path.basename(root)}-other/file`)).toThrow();
  });
});

describe('ensureStructure', () => {
  it('creates every folder and keeps existing files when run again', async () => {
    await storage.ensureStructure();
    await writeFile(storage.resolve('profiles/keep.txt'), 'x');
    await storage.ensureStructure();
    for (const directory of STORAGE_DIRECTORIES) {
      expect((await stat(path.join(root, directory))).isDirectory()).toBe(true);
    }
    expect(await readdir(path.join(root, 'profiles'))).toEqual(['keep.txt']);
  });

  it('does not create a missing root', async () => {
    const missing = path.join(root, 'not-mounted');
    await expect(new LocalStorageService(missing).ensureStructure()).rejects.toThrow('ENOENT');
    await expect(stat(missing)).rejects.toThrow('ENOENT');
  });

  it('refuses a root that is a file', async () => {
    const file = path.join(root, 'file');
    await writeFile(file, '');
    await expect(new LocalStorageService(file).ensureStructure()).rejects.toThrow(
      'not a directory',
    );
    expect(await new LocalStorageService(file).checkHealth()).toEqual({
      ok: false,
      reason: 'not a directory',
    });
  });
});

describe('verifyStoragePath', () => {
  it('reports free space and leaves no test file behind', async () => {
    const result = await storage.verifyStoragePath();
    expect(result.ok && result.freeBytes).toBeGreaterThan(0);
    expect(await readdir(root)).toEqual([]);
  });

  it('reports a missing folder', async () => {
    const missing = new LocalStorageService(path.join(root, 'missing'));
    expect(await missing.verifyStoragePath()).toEqual({ ok: false, reason: 'ENOENT' });
  });

  it.skipIf(process.getuid?.() === 0)('reports a folder that is not writable', async () => {
    await chmod(root, 0o500);
    expect(await storage.verifyStoragePath()).toEqual({ ok: false, reason: 'EACCES' });
  });
});
