import type pg from 'pg';
import { withTransaction } from '../../../../../databases/connection/database.pool.js';
import { AppError } from '../../utils/app-error.js';
import type { RecordType } from '../../utils/records.js';
import {
  explainConflicts,
  insertRow,
  setArchived,
  updateRow,
  type Columns,
} from '../../utils/rows.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { AuthContext } from '../auth/auth.types.js';
import type { SettingsService } from '../settings/settings.service.js';
import { OwnedRecords } from './owned-records.js';
import { DocumentLinks, PhotoLinks } from './private-links.js';

const notFound = () => new AppError(404, 'NOT_FOUND', 'This was not found.');

interface Description<RecordName extends string> {
  /** Names come only from the code. The log uses them too: `<table>.created`. */
  table: string;
  /** Of the tables with links: `<singular>_documents` with `<singular>_id`. */
  singular: string;
  /** Whether there is a table `<singular>_photos`. */
  hasPhotos?: boolean;
  columns: Columns;
  conflicts: Parameters<typeof explainConflicts>[0];
  records: Record<RecordName, RecordType>;
}
interface Input {
  documentIds: string[];
  [field: string]: unknown;
}

/**
 * What properties, savings, contacts, emergency profiles and the like have in common:
 * records, documents, photos and archiving.
 */
export abstract class OwnedItems<
  Row extends { id: string; archived: boolean },
  In extends Input,
  RecordName extends string,
> {
  readonly records: OwnedRecords<RecordName>;
  private readonly documents: DocumentLinks;
  private readonly photos: PhotoLinks | null;

  constructor(
    protected readonly pool: pg.Pool,
    protected readonly settings: Pick<SettingsService, 'current'>,
    private readonly about: Description<RecordName>,
  ) {
    const { singular, table, records, hasPhotos } = about;
    const links = (what: string) => ({ table: `${singular}_${what}`, owner: `${singular}_id` });
    this.documents = new DocumentLinks(pool, settings, links('documents'));
    this.photos = hasPhotos ? new PhotoLinks(pool, settings, links('photos')) : null;
    this.records = new OwnedRecords(pool, records, {
      assertExists: (auth, id) => this.find(auth, id),
      audit: (db, auth, event, id, ip) => this.audit(db, auth, `${table}.${event}`, id, ip),
    });
  }

  /** All of the family, or only the one with this id. */
  protected abstract load(familyId: string, id?: string): Promise<Row[]>;
  /** Saves what is not in a column. */
  protected afterSave?(db: pg.PoolClient, familyId: string, id: string, input: In): Promise<void>;
  /**
   * For things with private ones. Whatever is refused here is not listed, and nobody can open
   * or change it: every way to a thing goes through `find` or `list`.
   */
  protected maySee?(row: Row, auth: AuthContext): boolean;
  /** Hides what this person may not see. */
  protected present?(row: Row, auth: AuthContext): Row;
  /** The columns this person may change, if not all. */
  protected columnsFor?(auth: AuthContext): Columns;

  async list(auth: AuthContext) {
    const [rows, covers] = await Promise.all([
      this.load(auth.user.familyId),
      this.photos?.covers(auth),
    ]);
    const visible = rows.filter((row) => this.maySee?.(row, auth) ?? true);
    return visible.map((row) => ({
      ...(this.present?.(row, auth) ?? row),
      ...(covers && { coverId: covers.get(row.id) ?? null }),
    }));
  }

  async get(auth: AuthContext, id: string) {
    const row = await this.find(auth, id);
    const [documents, photos, records] = await Promise.all([
      this.documents.list(auth, id),
      this.photos?.list(auth, id),
      this.records.all(auth, id),
    ]);
    return {
      ...(this.present?.(row, auth) ?? row),
      documents,
      ...(photos && { photos: photos.map((p) => p.id) }),
      records,
    };
  }

  async create(auth: AuthContext, input: In, ip: string): Promise<string> {
    const { familyId, id: userId } = auth.user;
    const { table, columns, conflicts } = this.about;
    await this.documents.assertUsable(auth, input.documentIds);
    return withTransaction(this.pool, async (db) => {
      const id = await explainConflicts(conflicts, async () => {
        const added = await insertRow(
          db,
          table,
          this.columnsFor?.(auth) ?? columns,
          { familyId, userId },
          input,
        );
        await this.afterSave?.(db, familyId, added, input);
        return added;
      });
      await this.documents.replace(db, familyId, id, [], input.documentIds);
      await this.audit(db, auth, `${table}.created`, id, ip);
      return id;
    });
  }

  async update(
    auth: AuthContext,
    id: string,
    version: number,
    input: In,
    ip: string,
  ): Promise<void> {
    const { familyId } = auth.user;
    const { table, columns, conflicts } = this.about;
    await this.find(auth, id);
    await this.documents.assertUsable(auth, input.documentIds);
    const known = await this.documents.list(auth, id);
    await withTransaction(this.pool, async (db) => {
      await explainConflicts(conflicts, async () => {
        await updateRow(
          db,
          table,
          this.columnsFor?.(auth) ?? columns,
          { familyId, id, version },
          input,
        );
        await this.afterSave?.(db, familyId, id, input);
      });
      await this.documents.replace(db, familyId, id, known, input.documentIds);
      await this.audit(db, auth, `${table}.updated`, id, ip);
    });
  }

  async setPhotos(auth: AuthContext, id: string, mediaIds: string[], ip: string): Promise<void> {
    const { photos } = this;
    if (!photos) throw notFound();
    await this.find(auth, id);
    await photos.assertUsable(auth, mediaIds);
    const known = await photos.list(auth, id);
    await withTransaction(this.pool, async (db) => {
      await photos.replace(db, auth.user.familyId, id, known, mediaIds);
      await this.audit(db, auth, `${this.about.table}.photos_changed`, id, ip);
    });
  }

  async setArchived(auth: AuthContext, id: string, archived: boolean, ip: string): Promise<void> {
    const row = await this.find(auth, id);
    if (row.archived === archived) return;
    const { table } = this.about;
    await withTransaction(this.pool, async (db) => {
      await setArchived(db, table, auth.user.familyId, id, archived);
      await this.audit(db, auth, `${table}.${archived ? 'archived' : 'restored'}`, id, ip);
    });
  }

  protected async find(auth: AuthContext, id: string): Promise<Row> {
    const [row] = await this.load(auth.user.familyId, id);
    if (!row || !(this.maySee?.(row, auth) ?? true)) throw notFound();
    return row;
  }

  /** The log never contains names, addresses or amounts. */
  protected audit(
    db: pg.Pool | pg.PoolClient,
    auth: AuthContext,
    action: string,
    id: string,
    ip: string,
  ): Promise<void> {
    const { familyId, id: actorId } = auth.user;
    const target = { type: this.about.singular, id };
    return recordAudit(db, { familyId, actorId, action, target, ip });
  }
}
