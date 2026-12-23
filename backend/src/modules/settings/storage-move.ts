import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { readdir, realpath, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type pg from 'pg';
import type { Logger } from 'pino';
import { PROJECT_ROOT } from '../../config/paths.js';
import {
  LocalStorageService,
  STORAGE_DIRECTORIES,
} from '../../services/storage/local-storage.service.js';
import { AppError } from '../../utils/app-error.js';
import { isInside } from '../../utils/path.js';
import type { AuthContext } from '../auth/auth.types.js';
import type { SettingsService } from './settings.service.js';

export interface MoveState {
  status: 'idle' | 'copying' | 'done' | 'failed';
  copied: number;
  total: number;
  message: string;
}
export interface DestinationCheck {
  path: string;
  files: number;
  bytes: number;
  freeBytes: number;
}

const RESERVED_BYTES = 500 * 1024 * 1024;
const LOCK_TIMEOUT_MS = 30_000;
/** Present on a freshly formatted disk. */
const IGNORED = new Set(['lost+found']);

/** Every place in the database that refers to a stored file. New modules add theirs. */
const STORED_KEYS = `
  SELECT storage_key AS key FROM document_versions
  UNION ALL SELECT storage_key FROM uploads
  UNION ALL SELECT unnest(ARRAY[storage_key, preview_key, thumbnail_key]) FROM media
  UNION ALL SELECT photo_key FROM family_members WHERE photo_key IS NOT NULL
  UNION ALL SELECT logo_key FROM system_settings WHERE logo_key IS NOT NULL`;

const refuse = (message: string) => new AppError(400, 'INVALID_PATH', message, { path: message });

/**
 * Moves the storage folder: copy everything, compare every copy, check that every file in
 * the database is there, and only then switch. The original files are never touched.
 */
export class StorageMover {
  state: MoveState = { status: 'idle', copied: 0, total: 0, message: '' };

  constructor(
    private readonly pool: pg.Pool,
    private readonly storage: LocalStorageService,
    private readonly settings: SettingsService,
    private readonly logger: Logger,
  ) {}

  async check(input: string): Promise<DestinationCheck> {
    if (!path.isAbsolute(input)) throw refuse('Enter the full path, starting with "/".');
    // Follows links, so a link cannot hide where the files really go.
    const target = await realpath(input).catch(() => {
      throw refuse('This folder does not exist on the server. Create it first.');
    });
    if (!(await stat(target)).isDirectory()) throw refuse('This is not a folder.');
    const current = await realpath(this.storage.root);
    const overlaps = (other: string) => isInside(other, target) || isInside(target, other);
    if (overlaps(current)) throw refuse('Choose a folder outside the current one.');
    if (overlaps(PROJECT_ROOT)) {
      throw refuse('This folder belongs to the application.');
    }
    const entries = await readdir(target).catch(() => {
      throw refuse('The app may not read this folder.');
    });
    if (entries.some((name) => !IGNORED.has(name))) throw refuse('This folder is not empty.');

    const probe = await new LocalStorageService(target).verifyStoragePath();
    if (!probe.ok) throw refuse('The app cannot write to this folder.');
    const files = await this.storage.listFiles();
    const bytes = files.reduce((sum, file) => sum + file.size, 0);
    if (probe.freeBytes < bytes + RESERVED_BYTES) throw refuse('There is not enough free space.');
    return { path: target, files: files.length, bytes, freeBytes: probe.freeBytes };
  }

  /** Checks again and then works in the background. `state` shows the progress. */
  async start(auth: AuthContext, input: string, ip: string): Promise<void> {
    if (this.state.status === 'copying') {
      throw new AppError(409, 'MOVE_RUNNING', 'The files are already being copied.');
    }
    this.state = { status: 'copying', copied: 0, total: 0, message: '' };
    let target: string;
    try {
      target = (await this.check(input)).path;
    } catch (error) {
      this.state = { status: 'idle', copied: 0, total: 0, message: '' };
      throw error;
    }
    void this.run(auth, target, ip);
  }

  private async run(auth: AuthContext, target: string, ip: string): Promise<void> {
    let unlock: (() => void) | undefined;
    try {
      // Reading still works. Saving waits, so no file can be missed.
      unlock = await this.storage.lockWrites(LOCK_TIMEOUT_MS);
      const destination = new LocalStorageService(target);
      await destination.ensureStructure();
      const files = await this.storage.listFiles();
      this.state.total = files.length;
      for (const { key } of files) {
        await copyVerified(this.storage.resolve(key), destination.resolve(key));
        this.state.copied++;
      }
      const { rows } = await this.pool.query<{ key: string | null }>(STORED_KEYS);
      const copied = new Set(files.map(({ key }) => key));
      const missing = rows.filter(({ key }) => key && !copied.has(key)).length;
      if (missing > 0) {
        throw new AppError(
          409,
          'FILES_MISSING',
          `Files that belong to records are missing on the disk (${missing}). Restore them first.`,
        );
      }
      await this.settings.setStorageRoot(auth, target, ip);
      this.state.message = 'All files were copied and checked. The old folder was not changed.';
      this.state.status = 'done';
    } catch (error) {
      this.logger.error({ reason: (error as Error).message }, 'Moving the storage folder failed');
      const reason = error instanceof AppError ? error.message : 'Copying failed.';
      await this.removeCopies(target);
      this.state.message = `${reason} The app still uses the old folder.`;
      this.state.status = 'failed';
    } finally {
      unlock?.();
    }
  }

  /** The folder was empty before, so everything in our subfolders came from this copy. */
  private async removeCopies(target: string): Promise<void> {
    if (this.storage.root === target) return;
    const folders = new Set(STORAGE_DIRECTORIES.map((directory) => directory.split('/')[0]!));
    for (const folder of folders) {
      await rm(path.join(target, folder), { recursive: true, force: true }).catch(
        (error: Error) => {
          this.logger.error({ reason: error.message }, 'Unfinished copies were not removed');
        },
      );
    }
  }
}

async function copyVerified(from: string, to: string): Promise<void> {
  const original = createHash('sha256');
  const meter = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      original.update(chunk);
      done(null, chunk);
    },
  });
  const target = createWriteStream(to, { flags: 'wx', mode: 0o640, flush: true });
  await pipeline(createReadStream(from), meter, target);
  const copy = createHash('sha256');
  for await (const chunk of createReadStream(to)) copy.update(chunk as Buffer);
  if (!copy.digest().equals(original.digest())) throw new Error('A copy differs from its original');
}
