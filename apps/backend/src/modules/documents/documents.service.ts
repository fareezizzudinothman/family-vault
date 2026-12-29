import type { ReadStream } from 'node:fs';
import type { Readable } from 'node:stream';
import type pg from 'pg';
import type { Logger } from 'pino';
import { withTransaction } from '../../../../../databases/connection/database.pool.js';
import { detectFileType, SAMPLE_BYTES } from '../../services/storage/file-type.js';
import {
  FileTooLargeError,
  type LocalStorageService,
} from '../../services/storage/local-storage.service.js';
import { AppError } from '../../utils/app-error.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { AuthContext } from '../auth/auth.types.js';
import { todayIn, type SettingsService } from '../settings/settings.service.js';
import * as repository from './documents.repository.js';
import type { DocumentRow, Upload, VersionRow, Viewer } from './documents.repository.js';
import {
  CATEGORIES,
  SENSITIVE_CATEGORIES,
  type CategoryName,
  type DocumentDetails,
  type ListFilter,
} from './documents.schemas.js';

const PAGE_SIZE = 30;
const MAX_WAITING_UPLOADS = 100;
/** Uploads stop before the disk is completely full, which would also stop the database. */
const RESERVED_BYTES = 500 * 1024 * 1024;

export interface DocumentFile {
  stream: ReadStream;
  size: number;
  originalName: string;
  mimeType: string;
}

const notFound = () => new AppError(404, 'NOT_FOUND', 'This document was not found.');

export class DocumentsService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly storage: LocalStorageService,
    private readonly settings: Pick<SettingsService, 'current'>,
    private readonly logger: Logger,
  ) {}

  async list(auth: AuthContext, filter: ListFilter) {
    const viewer = viewerOf(auth);
    const { uploads, general } = this.settings.current;
    const until = filter.expiring === undefined ? null : todayIn(general.timezone, filter.expiring);
    const [result, tags, usedBytes] = await Promise.all([
      repository.listDocuments(this.pool, viewer, { ...filter, until }, PAGE_SIZE),
      repository.listTags(this.pool, viewer),
      repository.sumStorage(this.pool, viewer.familyId),
    ]);
    return {
      ...result,
      pages: Math.max(1, Math.ceil(result.total / PAGE_SIZE)),
      tags,
      usedBytes,
      limits: { maxFileSize: this.maxFileSize, extensions: uploads.extensions },
    };
  }

  private get maxFileSize(): number {
    return this.settings.current.uploads.maxFileSizeMb * 1024 * 1024;
  }

  /** For the start page: how many, which expire until a date, and the newest. */
  async summary(auth: AuthContext, until: string, limit: number) {
    const viewer = viewerOf(auth);
    const find = (until: string | null, sort: 'newest' | 'expiry') =>
      repository.listDocuments(
        this.pool,
        viewer,
        { search: '', trashed: false, sort, page: 1, until },
        limit,
      );
    const [recent, expiring] = await Promise.all([find(null, 'newest'), find(until, 'expiry')]);
    const brief = ({ id, title, expiresOn, createdAt }: DocumentRow) => ({
      id,
      title,
      expiresOn,
      createdAt,
    });
    return {
      count: recent.total,
      recent: recent.documents.map(brief),
      expiring: expiring.documents.map(brief),
    };
  }

  async get(auth: AuthContext, id: string): Promise<DocumentRow & { versions: VersionRow[] }> {
    const document = await this.find(this.pool, auth, id);
    return { ...document, versions: await repository.listVersions(this.pool, id) };
  }

  /** Step one of adding a file: receive it, check it, and keep it aside for a day. */
  async receive(
    auth: AuthContext,
    source: Readable,
    name: string,
    announcedSize: number,
  ): Promise<{ id: string; originalName: string; size: number }> {
    const tooLarge = new AppError(
      413,
      'FILE_TOO_LARGE',
      `This file is too large. The limit is ${Math.floor(this.maxFileSize / 1024 / 1024)} MB.`,
    );
    if (announcedSize > this.maxFileSize) throw tooLarge;
    const viewer = viewerOf(auth);
    if ((await repository.countUploads(this.pool, viewer.userId)) >= MAX_WAITING_UPLOADS) {
      throw new AppError(
        429,
        'TOO_MANY_UPLOADS',
        'Too many unfinished uploads. Try again tomorrow.',
      );
    }
    const disk = await this.storage.checkHealth();
    if (!disk.ok || disk.freeBytes < RESERVED_BYTES + this.maxFileSize) {
      this.logger.error({ disk }, 'Upload refused: storage is unavailable or almost full');
      throw new AppError(507, 'STORAGE_FULL', 'There is not enough storage space on the server.');
    }

    const file = await this.storage
      .receiveFile(source, this.maxFileSize)
      .catch((error: unknown) => {
        throw error instanceof FileTooLargeError ? tooLarge : error;
      });
    try {
      const { head, tail } = await this.storage.readEnds(file.key, SAMPLE_BYTES);
      const type = file.size > 0 ? detectFileType(name, head, tail) : undefined;
      if (!type || !this.settings.current.uploads.extensions.includes(type.extension)) {
        throw new AppError(
          415,
          'UNSUPPORTED_FILE',
          'This file type is not accepted, or the contents do not match the file name.',
        );
      }
      const id = await repository.insertUpload(this.pool, viewer, {
        storageKey: file.key,
        originalName: name,
        mimeType: type.mime,
        extension: type.extension,
        size: file.size,
        sha256: file.sha256,
      });
      return { id, originalName: name, size: file.size };
    } catch (error) {
      await this.storage.deleteFile(file.key);
      throw error;
    }
  }

  /** Step two: save a received file as a new document. */
  async create(
    auth: AuthContext,
    input: DocumentDetails & { uploadId: string; allowDuplicate: boolean },
    ip: string,
  ): Promise<string> {
    const viewer = viewerOf(auth);
    const upload = await this.checkUpload(viewer, input.uploadId, input.allowDuplicate);
    return this.keepUpload(upload, input.category, async (db, key) => {
      const id = await explainConflicts(() => repository.insertDocument(db, viewer, input));
      await repository.insertVersion(db, viewer, id, 1, key, upload);
      await this.audit(db, auth, 'documents.created', id, ip);
      return id;
    });
  }

  async addVersion(
    auth: AuthContext,
    id: string,
    input: { uploadId: string; allowDuplicate: boolean },
    ip: string,
  ): Promise<void> {
    const viewer = viewerOf(auth);
    const { category } = await this.find(this.pool, auth, id);
    const upload = await this.checkUpload(viewer, input.uploadId, input.allowDuplicate);
    await this.keepUpload(upload, category as CategoryName, async (db, key) => {
      const { currentVersion } = await this.findForChange(db, auth, id);
      await repository.insertVersion(db, viewer, id, currentVersion + 1, key, upload);
      await this.audit(db, auth, 'documents.version_added', id, ip, { number: currentVersion + 1 });
    });
  }

  async update(
    auth: AuthContext,
    id: string,
    version: number,
    details: DocumentDetails,
    ip: string,
  ): Promise<void> {
    await withTransaction(this.pool, async (db) => {
      const document = await this.findForChange(db, auth, id);
      // Otherwise making someone else's document private would hide it from the person changing it.
      if (details.visibility !== document.visibility && !document.own) {
        const message = 'Only the person who added it can change who sees it.';
        throw new AppError(403, 'NOT_YOURS', message, { visibility: message });
      }
      const { familyId } = auth.user;
      const saved = await explainConflicts(() =>
        repository.updateDocument(db, familyId, id, version, details),
      );
      if (!saved) {
        throw new AppError(
          409,
          'CHANGED_MEANWHILE',
          'Someone else changed this document. Reload the page and try again.',
        );
      }
      await this.audit(db, auth, 'documents.updated', id, ip);
    });
  }

  async setTrashed(auth: AuthContext, id: string, trashed: boolean, ip: string): Promise<void> {
    await withTransaction(this.pool, async (db) => {
      await repository.lockDocument(db, id);
      const document = await this.find(db, auth, id);
      if (document.trashed === trashed) return;
      await repository.setTrashed(db, id, trashed);
      await this.audit(db, auth, trashed ? 'documents.trashed' : 'documents.restored', id, ip);
    });
  }

  /** Only from the trash, so deleting for good always takes two deliberate steps. */
  async deleteForever(auth: AuthContext, id: string, ip: string): Promise<void> {
    const keys = await withTransaction(this.pool, async (db) => {
      await repository.lockDocument(db, id);
      const document = await this.find(db, auth, id);
      // Nobody else can see a private document, so its owner must be able to delete it.
      const ownPrivate = document.own && document.visibility === 'private';
      if (!ownPrivate && !auth.user.permissions.includes('documents.delete')) {
        throw new AppError(403, 'NOT_ALLOWED', 'You do not have permission to do this.');
      }
      if (!document.trashed) {
        throw new AppError(409, 'NOT_IN_TRASH', 'Move the document to the trash first.');
      }
      await this.audit(db, auth, 'documents.deleted', id, ip);
      return repository.deleteDocument(db, id);
    });
    await this.removeFiles(keys);
  }

  async open(
    auth: AuthContext,
    id: string,
    number: number | undefined,
    download: boolean,
    ip: string,
  ): Promise<DocumentFile> {
    const document = await this.find(this.pool, auth, id);
    const version = number ?? document.currentVersion;
    const file = await repository.findVersionFile(this.pool, id, version);
    if (!file) throw notFound();
    const { stream, size } = await this.storage.getFile(file.storageKey);
    try {
      const details = { number: version };
      const action = download ? 'documents.downloaded' : 'documents.viewed';
      await this.audit(this.pool, auth, action, id, ip, details);
    } catch (error) {
      stream.destroy();
      throw error;
    }
    return { stream, size, originalName: file.originalName, mimeType: file.mimeType };
  }

  async removeStaleUploads(): Promise<void> {
    await this.removeFiles(await repository.deleteStaleUploads(this.pool));
  }

  private async checkUpload(viewer: Viewer, id: string, allowDuplicate: boolean): Promise<Upload> {
    const upload = await repository.findUpload(this.pool, viewer, id);
    if (!upload) {
      throw new AppError(
        409,
        'UPLOAD_GONE',
        'This upload is no longer available. Upload the file again.',
      );
    }
    const duplicate = allowDuplicate
      ? undefined
      : await repository.findDuplicate(this.pool, viewer, upload.sha256);
    if (duplicate) {
      const place = duplicate.trashed ? ' in the trash' : '';
      throw new AppError(
        409,
        'DUPLICATE_FILE',
        `The same file is already stored${place} as "${duplicate.title}".`,
      );
    }
    return upload;
  }

  /**
   * Moves an upload to its final folder and saves its records together. If saving fails,
   * the file goes back, so the same upload can be tried again.
   */
  private async keepUpload<T>(
    upload: Upload,
    category: CategoryName,
    save: (db: pg.PoolClient, key: string) => Promise<T>,
  ): Promise<T> {
    let key: string | undefined;
    try {
      return await withTransaction(this.pool, async (db) => {
        // Taking the upload first makes a second, simultaneous attempt wait and then fail.
        if (!(await repository.takeUpload(db, upload.id))) {
          throw new AppError(409, 'UPLOAD_GONE', 'This file was already saved.');
        }
        const { directory } = CATEGORIES[category];
        key = await this.storage.moveFile(upload.storageKey, directory, upload.extension);
        return save(db, key);
      });
    } catch (error) {
      if (key) await this.storage.undoMove(key, upload.storageKey);
      throw error;
    }
  }

  private async find(
    db: pg.Pool | pg.PoolClient,
    auth: AuthContext,
    id: string,
  ): Promise<DocumentRow> {
    const document = await repository.findDocument(db, viewerOf(auth), id);
    if (!document) throw notFound();
    return document;
  }

  private async findForChange(
    db: pg.PoolClient,
    auth: AuthContext,
    id: string,
  ): Promise<DocumentRow> {
    await repository.lockDocument(db, id);
    const document = await this.find(db, auth, id);
    if (document.trashed) {
      throw new AppError(409, 'IN_TRASH', 'Restore the document from the trash first.');
    }
    return document;
  }

  /** The records are already gone, so a file that stays behind is only logged. */
  private async removeFiles(keys: string[]): Promise<void> {
    for (const key of keys) {
      await this.storage.deleteFile(key).catch((error: Error) => {
        this.logger.error({ key, reason: error.message }, 'A deleted file was not removed');
      });
    }
  }

  /** The log never contains titles: people who read it may not be allowed to see the document. */
  private audit(
    db: pg.Pool | pg.PoolClient,
    auth: AuthContext,
    action: string,
    id: string,
    ip: string,
    details: Record<string, unknown> = {},
  ): Promise<void> {
    return recordAudit(db, {
      familyId: auth.user.familyId,
      actorId: auth.user.id,
      action,
      target: { type: 'document', id },
      details,
      ip,
    });
  }
}

export function viewerOf({ user }: AuthContext): Viewer {
  return {
    familyId: user.familyId,
    userId: user.id,
    hiddenCategories: user.permissions.includes('documents.sensitive') ? [] : SENSITIVE_CATEGORIES,
  };
}

async function explainConflicts<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    // Foreign key violation: the only links chosen by the user are family members.
    if ((error as { code?: string; table?: string }).table !== 'document_members') throw error;
    const message = 'A chosen family member was not found.';
    throw new AppError(409, 'CONFLICT', message, { memberIds: message });
  }
}
