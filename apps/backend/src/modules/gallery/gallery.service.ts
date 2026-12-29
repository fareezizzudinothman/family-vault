import type { Readable } from 'node:stream';
import type pg from 'pg';
import type { Logger } from 'pino';
import { withTransaction } from '../../../../../databases/connection/database.pool.js';
import { detectMediaType, SAMPLE_BYTES } from '../../services/storage/file-type.js';
import {
  FileTooLargeError,
  type LocalStorageService,
  type StorageDirectory,
} from '../../services/storage/local-storage.service.js';
import { AppError } from '../../utils/app-error.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { AuthContext } from '../auth/auth.types.js';
import type { SettingsService } from '../settings/settings.service.js';
import * as repository from './gallery.repository.js';
import type { AlbumRow, MediaDetails, Viewer } from './gallery.repository.js';
import type { AlbumInput, MediaFilter, MediaInput, UploadOptions } from './gallery.schemas.js';
import { processPhoto, processPoster } from './image.js';

const PAGE_SIZE = 60;
const MB = 1024 * 1024;
/** Uploads stop before the disk is completely full, which would also stop the database. */
const RESERVED_BYTES = 500 * MB;

export type FileKind = 'original' | 'preview' | 'thumbnail';
export interface MediaFile {
  key: string;
  mimeType: string;
  originalName: string;
}

const notFound = () => new AppError(404, 'NOT_FOUND', 'This photo or video was not found.');
const albumNotFound = () => new AppError(404, 'NOT_FOUND', 'This album was not found.');
const changedMeanwhile = () =>
  new AppError(
    409,
    'CHANGED_MEANWHILE',
    'Someone else changed this. Reload the page and try again.',
  );
const viewerOf = ({ user }: AuthContext): Viewer => ({ familyId: user.familyId, userId: user.id });

export class GalleryService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly storage: LocalStorageService,
    private readonly settings: Pick<SettingsService, 'current'>,
    private readonly logger: Logger,
  ) {}

  async list(auth: AuthContext, filter: MediaFilter) {
    const viewer = viewerOf(auth);
    const [result, tags] = await Promise.all([
      repository.listMedia(this.pool, viewer, filter, PAGE_SIZE),
      repository.listTags(this.pool, viewer),
    ]);
    const { maxFileSizeMb, maxVideoSizeMb } = this.settings.current.uploads;
    return {
      ...result,
      pages: Math.max(1, Math.ceil(result.total / PAGE_SIZE)),
      tags,
      limits: { photo: maxFileSizeMb * MB, video: maxVideoSizeMb * MB },
    };
  }

  /** For the start page. */
  async summary(auth: AuthContext, limit: number) {
    const viewer = viewerOf(auth);
    const filter = { search: '', favourite: false, trashed: false, page: 1 };
    const [counts, { media }] = await Promise.all([
      repository.countKinds(this.pool, viewer),
      repository.listMedia(this.pool, viewer, filter, limit),
    ]);
    return { ...counts, newest: media };
  }

  get(auth: AuthContext, id: string): Promise<MediaDetails> {
    return this.find(this.pool, auth, id);
  }

  /**
   * Receives one photo or video and saves it. A file that is already there is not stored
   * again, but still joins the chosen album.
   */
  async upload(
    auth: AuthContext,
    source: Readable,
    name: string,
    announcedSize: number,
    options: UploadOptions,
    ip: string,
  ): Promise<{ id: string; duplicate: boolean }> {
    const viewer = viewerOf(auth);
    const { maxFileSizeMb, maxVideoSizeMb } = this.settings.current.uploads;
    const largest = Math.max(maxFileSizeMb, maxVideoSizeMb) * MB;
    const tooLarge = (megabytes: number) =>
      new AppError(413, 'FILE_TOO_LARGE', `This is too large. The limit is ${megabytes} MB.`);
    if (announcedSize > largest) throw tooLarge(largest / MB);
    if (options.album) await this.findAlbum(auth, options.album);
    const disk = await this.storage.checkHealth();
    if (!disk.ok || disk.freeBytes < RESERVED_BYTES + announcedSize) {
      this.logger.error({ disk }, 'Upload refused: storage is unavailable or almost full');
      throw new AppError(507, 'STORAGE_FULL', 'There is not enough storage space on the server.');
    }

    const file = await this.storage.receiveFile(source, largest).catch((error: unknown) => {
      throw error instanceof FileTooLargeError ? tooLarge(largest / MB) : error;
    });
    // Everything written so far. Removed again if a later step fails.
    const written = [file.key];
    try {
      const { head } = await this.storage.readEnds(file.key, SAMPLE_BYTES);
      const type = file.size > 0 ? detectMediaType(name, head) : undefined;
      if (!type) {
        throw new AppError(
          415,
          'UNSUPPORTED_FILE',
          'Use a JPEG, PNG or WebP photo, or an MP4, MOV or WebM video.',
        );
      }
      if (type.kind === 'photo' && file.size > maxFileSizeMb * MB) throw tooLarge(maxFileSizeMb);
      if (type.kind === 'video' && file.size > maxVideoSizeMb * MB) throw tooLarge(maxVideoSizeMb);

      const existing = await repository.findDuplicate(this.pool, viewer, file.sha256);
      if (existing) {
        if (existing.trashed) {
          throw new AppError(409, 'IN_TRASH', 'This is already in the trash. Restore it there.');
        }
        if (options.album) {
          await repository.addToAlbum(this.pool, viewer, options.album, [existing.id]);
        }
        await this.removeFiles(written);
        return { id: existing.id, duplicate: true };
      }

      const photo =
        type.kind === 'photo' ? await processPhoto(this.storage.resolve(file.key)) : undefined;
      const store = async (data: Buffer | undefined, directory: StorageDirectory) => {
        if (!data) return null;
        const key = await this.storage.saveFile(directory, 'webp', data);
        written.push(key);
        return key;
      };
      const previewKey = await store(photo?.preview, 'media/photos');
      const thumbnailKey = await store(photo?.thumbnail, 'media/thumbnails');
      const directory = type.kind === 'photo' ? 'media/photos' : 'media/videos';
      const storageKey = await this.storage.moveFile(file.key, directory, type.extension);
      written.push(storageKey);

      const id = await withTransaction(this.pool, async (db) => {
        const id = await repository.insertMedia(db, viewer, {
          kind: type.kind,
          storageKey,
          previewKey,
          thumbnailKey,
          originalName: name,
          mimeType: type.mime,
          size: file.size,
          sha256: file.sha256,
          width: photo?.width ?? null,
          height: photo?.height ?? null,
          takenAt: photo?.takenAt ?? options.date ?? this.now(),
          visibility: options.visibility,
        });
        if (options.album) await repository.addToAlbum(db, viewer, options.album, [id]);
        await this.audit(db, auth, 'gallery.added', { type: 'media', id }, ip);
        return id;
      });
      return { id, duplicate: false };
    } catch (error) {
      await this.removeFiles(written);
      throw error;
    }
  }

  /** The browser draws one frame of a video, because the server cannot decode videos. */
  async setPoster(auth: AuthContext, id: string, data: Buffer): Promise<void> {
    const { kind } = await this.findForChange(this.pool, auth, id);
    if (kind !== 'video') throw new AppError(409, 'NOT_A_VIDEO', 'Only videos can have a picture.');
    const poster = await processPoster(data);
    const key = await this.storage.saveFile('media/thumbnails', 'webp', poster);
    let previous: string | null;
    try {
      previous = await withTransaction(this.pool, (db) => repository.setThumbnail(db, id, key));
    } catch (error) {
      await this.removeFiles([key]);
      throw error;
    }
    if (previous) await this.removeFiles([previous]);
  }

  async update(
    auth: AuthContext,
    id: string,
    version: number,
    input: MediaInput,
    ip: string,
  ): Promise<void> {
    await withTransaction(this.pool, async (db) => {
      await repository.lockMedia(db, id);
      const media = await this.findForChange(db, auth, id);
      assertMayChangeVisibility(media, input.visibility);
      const saved = await explainConflicts(() =>
        repository.updateMedia(db, auth.user.familyId, id, version, input),
      );
      if (!saved) throw changedMeanwhile();
      await this.audit(db, auth, 'gallery.updated', { type: 'media', id }, ip);
    });
  }

  async setFavourite(auth: AuthContext, id: string, favourite: boolean): Promise<void> {
    await this.find(this.pool, auth, id);
    await repository.setFavourite(this.pool, auth.user.id, id, favourite);
  }

  async setTrashed(auth: AuthContext, id: string, trashed: boolean, ip: string): Promise<void> {
    await withTransaction(this.pool, async (db) => {
      await repository.lockMedia(db, id);
      const media = await this.find(db, auth, id);
      if (media.trashed === trashed) return;
      await repository.setTrashed(db, id, trashed);
      const action = trashed ? 'gallery.trashed' : 'gallery.restored';
      await this.audit(db, auth, action, { type: 'media', id }, ip);
    });
  }

  /** Only from the trash, so deleting for good always takes two deliberate steps. */
  async deleteForever(auth: AuthContext, id: string, ip: string): Promise<void> {
    const keys = await withTransaction(this.pool, async (db) => {
      await repository.lockMedia(db, id);
      const media = await this.find(db, auth, id);
      // Nobody else can see a private photo, so its owner must be able to delete it.
      const ownPrivate = media.own && media.visibility === 'private';
      if (!ownPrivate && !auth.user.permissions.includes('gallery.delete')) {
        throw new AppError(403, 'NOT_ALLOWED', 'You do not have permission to do this.');
      }
      if (!media.trashed) throw new AppError(409, 'NOT_IN_TRASH', 'Move it to the trash first.');
      await this.audit(db, auth, 'gallery.deleted', { type: 'media', id }, ip);
      return repository.deleteMedia(db, id);
    });
    await this.removeFiles(keys);
  }

  async file(
    auth: AuthContext,
    id: string,
    kind: FileKind,
    download: boolean,
    ip: string,
  ): Promise<MediaFile> {
    const files = await repository.findFiles(this.pool, viewerOf(auth), id);
    const keys = {
      original: files?.storageKey,
      preview: files?.previewKey,
      thumbnail: files?.thumbnailKey,
    };
    const key = keys[kind];
    if (!files || !key) throw notFound();
    if (download) {
      await this.audit(this.pool, auth, 'gallery.downloaded', { type: 'media', id }, ip);
    }
    const mimeType = kind === 'original' ? files.mimeType : 'image/webp';
    return { key, mimeType, originalName: files.originalName };
  }

  // Albums

  listAlbums(auth: AuthContext): Promise<AlbumRow[]> {
    return repository.listAlbums(this.pool, viewerOf(auth));
  }

  async findAlbum(auth: AuthContext, id: string): Promise<AlbumRow> {
    const album = await repository.findAlbum(this.pool, viewerOf(auth), id);
    if (!album) throw albumNotFound();
    return album;
  }

  createAlbum(auth: AuthContext, input: AlbumInput, ip: string): Promise<string> {
    return withTransaction(this.pool, async (db) => {
      const id = await repository.insertAlbum(db, viewerOf(auth), input);
      await this.audit(db, auth, 'gallery.album_created', { type: 'album', id }, ip);
      return id;
    });
  }

  async updateAlbum(
    auth: AuthContext,
    id: string,
    version: number,
    input: AlbumInput,
    ip: string,
  ): Promise<void> {
    const album = await this.findAlbum(auth, id);
    assertMayChangeVisibility(album, input.visibility);
    await withTransaction(this.pool, async (db) => {
      if (!(await repository.updateAlbum(db, id, version, input))) throw changedMeanwhile();
      await this.audit(db, auth, 'gallery.album_updated', { type: 'album', id }, ip);
    });
  }

  /** The photos and videos in it stay. */
  async deleteAlbum(auth: AuthContext, id: string, ip: string): Promise<void> {
    await this.findAlbum(auth, id);
    await withTransaction(this.pool, async (db) => {
      await repository.deleteAlbum(db, id);
      await this.audit(db, auth, 'gallery.album_deleted', { type: 'album', id }, ip);
    });
  }

  async addToAlbum(auth: AuthContext, id: string, mediaIds: string[]): Promise<number> {
    await this.findAlbum(auth, id);
    return repository.addToAlbum(this.pool, viewerOf(auth), id, mediaIds);
  }

  async removeFromAlbum(auth: AuthContext, id: string, mediaId: string): Promise<void> {
    await this.findAlbum(auth, id);
    await this.find(this.pool, auth, mediaId);
    await repository.removeFromAlbum(this.pool, id, mediaId);
  }

  private async find(
    db: pg.Pool | pg.PoolClient,
    auth: AuthContext,
    id: string,
  ): Promise<MediaDetails> {
    const media = await repository.findMedia(db, viewerOf(auth), id);
    if (!media) throw notFound();
    return media;
  }

  private async findForChange(
    db: pg.Pool | pg.PoolClient,
    auth: AuthContext,
    id: string,
  ): Promise<MediaDetails> {
    const media = await this.find(db, auth, id);
    if (media.trashed) throw new AppError(409, 'IN_TRASH', 'Restore it from the trash first.');
    return media;
  }

  private now(): string {
    const { timezone } = this.settings.current.general;
    return new Date().toLocaleString('sv', { timeZone: timezone }).replace(' ', 'T');
  }

  private async removeFiles(keys: string[]): Promise<void> {
    for (const key of keys) {
      await this.storage.deleteFile(key).catch((error: Error) => {
        this.logger.error({ key, reason: error.message }, 'A file was not removed');
      });
    }
  }

  /** The log never contains captions or titles, which not every reader may see. */
  private audit(
    db: pg.Pool | pg.PoolClient,
    auth: AuthContext,
    action: string,
    target: { type: string; id: string },
    ip: string,
  ): Promise<void> {
    const { familyId, id: actorId } = auth.user;
    return recordAudit(db, { familyId, actorId, action, target, ip });
  }
}

function assertMayChangeVisibility(
  item: { own: boolean; visibility: string },
  visibility: string,
): void {
  if (item.own || item.visibility === visibility) return;
  const message = 'Only the person who added it can change who sees it.';
  throw new AppError(403, 'NOT_YOURS', message, { visibility: message });
}

async function explainConflicts<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if ((error as { table?: string }).table !== 'media_members') throw error;
    const message = 'A chosen family member was not found.';
    throw new AppError(409, 'CONFLICT', message, { memberIds: message });
  }
}
