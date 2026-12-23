import { randomUUID } from 'node:crypto';
import { constants, createReadStream, type ReadStream } from 'node:fs';
import {
  access,
  mkdir,
  open,
  readFile,
  rename,
  rm,
  stat,
  statfs,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { isInside } from '../../utils/path.js';

export const STORAGE_DIRECTORIES = [
  'documents/personal',
  'documents/family',
  'documents/medical',
  'documents/insurance',
  'documents/financial',
  'documents/vehicles',
  'documents/properties',
  'documents/legal',
  'media/photos',
  'media/videos',
  'media/thumbnails',
  'profiles',
  'attachments',
  'temp',
] as const;

export type StorageCheck = { ok: true; freeBytes: number } | { ok: false; reason: string };

export type StorageDirectory = (typeof STORAGE_DIRECTORIES)[number];

/** Access to private files on the local disk. The database stores keys, never real paths. */
export class LocalStorageService {
  constructor(private readonly root: string) {}

  /** Turns a stored key such as `documents/legal/<uuid>.pdf` into a path inside the root. */
  resolve(key: string): string {
    const target = path.resolve(this.root, key);
    if (!key || key.includes('\0') || target === this.root || !isInside(this.root, target)) {
      throw new Error('Invalid storage key');
    }
    return target;
  }

  /**
   * Saves a file under a new random name and returns its key. The file is completed in
   * `temp` first, so a crash never leaves a half-written file under a real key.
   */
  async saveFile(directory: StorageDirectory, extension: string, data: Buffer): Promise<string> {
    if (!/^[a-z0-9]{1,8}$/.test(extension)) throw new Error('Invalid file extension');
    const name = `${randomUUID()}.${extension}`;
    const key = `${directory}/${name}`;
    const temporary = this.resolve(`temp/${name}`);
    try {
      const file = await open(temporary, 'wx', 0o640);
      try {
        await file.writeFile(data);
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(temporary, this.resolve(key));
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
    return key;
  }

  /** Opens a stored file. Rejects with ENOENT when it does not exist. */
  async getFile(key: string): Promise<{ stream: ReadStream; size: number }> {
    const target = this.resolve(key);
    const { size } = await stat(target);
    return { stream: createReadStream(target), size };
  }

  async deleteFile(key: string): Promise<void> {
    await rm(this.resolve(key), { force: true });
  }

  /**
   * Creates missing subdirectories. The root itself must already exist: if it does not,
   * a disk is probably not mounted, and creating it would hide that.
   */
  async ensureStructure(): Promise<void> {
    if (!(await stat(this.root)).isDirectory()) throw new Error('Storage root is not a directory');
    for (const directory of STORAGE_DIRECTORIES) {
      await mkdir(path.join(this.root, directory), { recursive: true, mode: 0o750 });
    }
  }

  /** Cheap check for health requests: exists, is readable and writable. Never throws. */
  async checkHealth(): Promise<StorageCheck> {
    try {
      if (!(await stat(this.root)).isDirectory()) return { ok: false, reason: 'not a directory' };
      await access(this.root, constants.R_OK | constants.W_OK | constants.X_OK);
      const { bavail, bsize } = await statfs(this.root);
      return { ok: true, freeBytes: bavail * bsize };
    } catch (error) {
      return { ok: false, reason: (error as NodeJS.ErrnoException).code ?? 'unknown error' };
    }
  }

  /** Full check: also writes, reads back and deletes a small test file. Never throws. */
  async verifyStoragePath(): Promise<StorageCheck> {
    const health = await this.checkHealth();
    if (!health.ok) return health;

    const probe = path.join(this.root, `.write-test-${randomUUID()}`);
    try {
      await writeFile(probe, probe, { flag: 'wx', mode: 0o600 });
      if ((await readFile(probe, 'utf8')) !== probe) {
        return { ok: false, reason: 'test file did not read back correctly' };
      }
      return health;
    } catch (error) {
      return { ok: false, reason: (error as NodeJS.ErrnoException).code ?? 'unknown error' };
    } finally {
      await rm(probe, { force: true });
    }
  }
}
