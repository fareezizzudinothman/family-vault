import { createHash, randomUUID } from 'node:crypto';
import { constants, createReadStream, createWriteStream, type ReadStream } from 'node:fs';
import {
  access,
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  statfs,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout } from 'node:timers/promises';
import { AppError } from '../../utils/app-error.js';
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

export interface ReceivedFile {
  key: string;
  size: number;
  sha256: Buffer;
}

/** The stream was longer than allowed. */
export class FileTooLargeError extends Error {}

export type StorageDirectory = (typeof STORAGE_DIRECTORIES)[number];

const busy = () =>
  new AppError(503, 'STORAGE_BUSY', 'The files are being moved. Please try again later.');

export interface StoredFile {
  key: string;
  size: number;
}

/** Access to private files on the local disk. The database stores keys, never real paths. */
export class LocalStorageService {
  private writers = 0;
  private locked = false;

  constructor(private currentRoot: string) {}

  /** For administrators only. */
  get root(): string {
    return this.currentRoot;
  }

  /** Switches to another folder that already holds the same files. */
  useRoot(root: string): void {
    this.currentRoot = root;
  }

  /**
   * Stops new changes and waits for running ones. Reading still works. Returns the function
   * that ends the lock.
   */
  async lockWrites(timeoutMs: number): Promise<() => void> {
    if (this.locked) throw busy();
    this.locked = true;
    const deadline = Date.now() + timeoutMs;
    while (this.writers > 0) {
      if (Date.now() > deadline) {
        this.locked = false;
        throw new AppError(503, 'STORAGE_BUSY', 'Files are still being uploaded. Try again later.');
      }
      await setTimeout(50);
    }
    return () => {
      this.locked = false;
    };
  }

  private async write<T>(work: () => Promise<T>): Promise<T> {
    if (this.locked) throw busy();
    this.writers++;
    try {
      return await work();
    } finally {
      this.writers--;
    }
  }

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
  saveFile(directory: StorageDirectory, extension: string, data: Buffer): Promise<string> {
    return this.write(() => this.save(directory, extension, data));
  }

  private async save(
    directory: StorageDirectory,
    extension: string,
    data: Buffer,
  ): Promise<string> {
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

  /**
   * Writes a stream of any length to `temp` without holding it in memory, and calculates
   * its checksum on the way. Nothing is left behind when it fails.
   */
  receiveFile(source: Readable, maxBytes: number): Promise<ReceivedFile> {
    return this.write(() => this.receive(source, maxBytes));
  }

  private async receive(source: Readable, maxBytes: number): Promise<ReceivedFile> {
    const key = `temp/${randomUUID()}`;
    const target = this.resolve(key);
    const hash = createHash('sha256');
    let size = 0;
    const meter = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        size += chunk.length;
        if (size > maxBytes) {
          done(new FileTooLargeError('File too large'));
          return;
        }
        hash.update(chunk);
        done(null, chunk);
      },
    });
    try {
      await pipeline(source, meter, createWriteStream(target, { flags: 'wx', mode: 0o640, flush: true }));
    } catch (error) {
      await rm(target, { force: true });
      throw error;
    }
    return { key, size, sha256: hash.digest() };
  }

  /** The first and last bytes of a file, to check what it really is. */
  async readEnds(key: string, bytes: number): Promise<{ head: Buffer; tail: Buffer }> {
    const file = await open(this.resolve(key), 'r');
    try {
      const { size } = await file.stat();
      const length = Math.min(bytes, size);
      const head = Buffer.alloc(length);
      const tail = Buffer.alloc(length);
      await file.read(head, 0, length, 0);
      await file.read(tail, 0, length, size - length);
      return { head, tail };
    } finally {
      await file.close();
    }
  }

  /** Moves a file under a new random name in another folder and returns the new key. */
  async moveFile(key: string, directory: StorageDirectory, extension: string): Promise<string> {
    if (!/^[a-z0-9]{1,8}$/.test(extension)) throw new Error('Invalid file extension');
    const moved = `${directory}/${randomUUID()}.${extension}`;
    await this.write(() => rename(this.resolve(key), this.resolve(moved)));
    return moved;
  }

  /** Moves a file back to where it was after a later step failed. */
  async undoMove(movedKey: string, originalKey: string): Promise<void> {
    await rename(this.resolve(movedKey), this.resolve(originalKey));
  }

  async sizeOf(key: string): Promise<number> {
    return (await stat(this.resolve(key))).size;
  }

  /** Opens a stored file, or a part of it. Rejects with ENOENT when it does not exist. */
  async getFile(
    key: string,
    range?: { start: number; end: number },
  ): Promise<{ stream: ReadStream; size: number }> {
    const target = this.resolve(key);
    const { size } = await stat(target);
    return { stream: createReadStream(target, range), size };
  }

  async deleteFile(key: string): Promise<void> {
    await this.write(() => rm(this.resolve(key), { force: true }));
  }

  /** All stored files, including unfinished uploads. */
  async listFiles(): Promise<StoredFile[]> {
    const files: StoredFile[] = [];
    for (const directory of STORAGE_DIRECTORIES) {
      const entries = await readdir(path.join(this.root, directory), { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || entry.name.startsWith('.')) continue;
        const key = `${directory}/${entry.name}`;
        files.push({ key, size: (await stat(this.resolve(key))).size });
      }
    }
    return files;
  }

  /** Bytes and number of files in each main folder. */
  async calculateStorageUsage(): Promise<{ folder: string; files: number; bytes: number }[]> {
    const folders = new Map<string, { files: number; bytes: number }>();
    for (const { key, size } of await this.listFiles()) {
      const folder = key.split('/')[0]!;
      const total = folders.get(folder) ?? { files: 0, bytes: 0 };
      folders.set(folder, { files: total.files + 1, bytes: total.bytes + size });
    }
    return [...folders].map(([folder, total]) => ({ folder, ...total }));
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
