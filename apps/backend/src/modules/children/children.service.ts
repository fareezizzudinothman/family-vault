import type pg from 'pg';
import { withTransaction } from '../../../../../databases/connection/database.pool.js';
import { AppError } from '../../utils/app-error.js';
import * as records from '../../utils/records.js';
import type { StoredRecord } from '../../utils/records.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { AuthContext } from '../auth/auth.types.js';
import { visibleMedia } from '../gallery/gallery.repository.js';
import type { SettingsService } from '../settings/settings.service.js';
import * as repository from './children.repository.js';
import type { Child, ChildSummary } from './children.repository.js';
import {
  RECORD_TYPE_NAMES,
  recordType,
  type ChildInput,
  type RecordTypeName,
} from './children.schemas.js';

type Db = pg.Pool | pg.PoolClient;
type Input = Record<string, unknown>;

const notFound = () => new AppError(404, 'NOT_FOUND', 'This child was not found.');
const changedMeanwhile = () =>
  new AppError(
    409,
    'CHANGED_MEANWHILE',
    'Someone else changed this. Reload the page and try again.',
  );
const invalid = (field: string, message: string) =>
  new AppError(400, 'VALIDATION_FAILED', message, { [field]: message });

export class ChildrenService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly settings: Pick<SettingsService, 'current'>,
  ) {}

  list(auth: AuthContext, archived: boolean): Promise<ChildSummary[]> {
    return repository.listChildren(this.pool, auth.user.familyId, archived);
  }

  /** Kinds of records this person may not see are left out completely. */
  async get(
    auth: AuthContext,
    id: string,
  ): Promise<Child & { records: Partial<Record<RecordTypeName, StoredRecord[]>> }> {
    const child = await this.find(this.pool, auth, id);
    const names = RECORD_TYPE_NAMES.filter((name) =>
      auth.user.permissions.includes(recordType(name).permission),
    );
    const lists = await Promise.all(
      names.map(async (name) => {
        const list = await records.listRecords(this.pool, listOf(auth, id, name));
        return [name, name === 'milestones' ? await this.hideMedia(auth, list) : list] as const;
      }),
    );
    return { ...child, records: Object.fromEntries(lists) };
  }

  /** For the start page. */
  async summary(auth: AuthContext, until: string, limit: number) {
    const { familyId, permissions } = auth.user;
    const due = (kind: 'vaccinations' | 'fees') =>
      permissions.includes(recordType(kind).permission)
        ? repository.listDue(this.pool, familyId, kind, until, limit)
        : undefined;
    const [vaccinations, fees] = await Promise.all([due('vaccinations'), due('fees')]);
    return { vaccinations, fees };
  }

  async add(auth: AuthContext, memberId: string, ip: string): Promise<void> {
    await withTransaction(this.pool, async (db) => {
      if (!(await repository.addChild(db, auth.user.familyId, memberId))) {
        throw invalid('memberId', 'This person was not found.');
      }
      await this.audit(db, auth, 'children.added', memberId, ip);
    });
  }

  async update(
    auth: AuthContext,
    id: string,
    version: number,
    input: ChildInput,
    ip: string,
  ): Promise<void> {
    await this.find(this.pool, auth, id);
    await withTransaction(this.pool, async (db) => {
      if (!(await repository.updateChild(db, auth.user.familyId, id, version, input))) {
        throw changedMeanwhile();
      }
      await this.audit(db, auth, 'children.updated', id, ip);
    });
  }

  async setArchived(auth: AuthContext, id: string, archived: boolean, ip: string): Promise<void> {
    const child = await this.find(this.pool, auth, id);
    if (child.archived === archived) return;
    await withTransaction(this.pool, async (db) => {
      await repository.setArchived(db, auth.user.familyId, id, archived);
      await this.audit(db, auth, archived ? 'children.archived' : 'children.restored', id, ip);
    });
  }

  async addRecord(
    auth: AuthContext,
    id: string,
    name: RecordTypeName,
    input: Input,
    ip: string,
  ): Promise<string> {
    const child = await this.find(this.pool, auth, id);
    assertAfterBirth(child, name, input);
    if (name === 'milestones') await this.assertMediaVisible(auth, input);
    return withTransaction(this.pool, async (db) => {
      const recordId = await records.insertRecord(db, listOf(auth, id, name), input);
      await this.audit(db, auth, 'children.record_added', id, ip);
      return recordId;
    });
  }

  async updateRecord(
    auth: AuthContext,
    id: string,
    name: RecordTypeName,
    recordId: string,
    version: number,
    input: Input,
    ip: string,
  ): Promise<void> {
    const child = await this.find(this.pool, auth, id);
    assertAfterBirth(child, name, input);
    const changes =
      name === 'milestones' ? await this.keepHiddenMedia(auth, id, recordId, input) : input;
    await withTransaction(this.pool, async (db) => {
      const saved = await records.updateRecord(
        db,
        listOf(auth, id, name),
        recordId,
        version,
        changes,
      );
      if (!saved) throw changedMeanwhile();
      await this.audit(db, auth, 'children.record_updated', id, ip);
    });
  }

  async deleteRecord(
    auth: AuthContext,
    id: string,
    name: RecordTypeName,
    recordId: string,
    ip: string,
  ): Promise<void> {
    await this.find(this.pool, auth, id);
    await withTransaction(this.pool, async (db) => {
      if (!(await records.deleteRecord(db, listOf(auth, id, name), recordId))) {
        throw new AppError(404, 'NOT_FOUND', 'This record was not found.');
      }
      await this.audit(db, auth, 'children.record_deleted', id, ip);
    });
  }

  // Milestone photos keep their own privacy, so another person's private photo stays unknown.

  private async visibleMedia(auth: AuthContext, ids: unknown[]): Promise<Set<string>> {
    const { familyId, id: userId, permissions } = auth.user;
    const wanted = ids.filter((id): id is string => typeof id === 'string');
    const mayLook = this.settings.current.modules.gallery && permissions.includes('gallery.view');
    if (!mayLook || wanted.length === 0) return new Set();
    return visibleMedia(this.pool, { familyId, userId }, wanted);
  }

  private async hideMedia(auth: AuthContext, list: StoredRecord[]): Promise<StoredRecord[]> {
    const visible = await this.visibleMedia(
      auth,
      list.map(({ mediaId }) => mediaId),
    );
    return list.map((item) => ({
      ...item,
      mediaId: visible.has(item.mediaId as string) ? item.mediaId : null,
    }));
  }

  private async assertMediaVisible(auth: AuthContext, { mediaId }: Input): Promise<void> {
    if (mediaId === null || (await this.visibleMedia(auth, [mediaId])).size) return;
    throw invalid('mediaId', 'This photo was not found.');
  }

  /** Someone who cannot see the current photo sends none, and must not remove it that way. */
  private async keepHiddenMedia(
    auth: AuthContext,
    id: string,
    recordId: string,
    input: Input,
  ): Promise<Input> {
    await this.assertMediaVisible(auth, input);
    if (input.mediaId !== null) return input;
    const list = await records.listRecords(this.pool, listOf(auth, id, 'milestones'));
    const current = list.find((item) => item.id === recordId)?.mediaId;
    if (!current || (await this.visibleMedia(auth, [current])).size) return input;
    return { ...input, mediaId: current };
  }

  private async find(db: Db, auth: AuthContext, id: string): Promise<Child> {
    const child = await repository.findChild(db, auth.user.familyId, id);
    if (!child) throw notFound();
    return child;
  }

  /** The log says that something changed, but not what kind of record it was. */
  private audit(db: Db, auth: AuthContext, action: string, id: string, ip: string): Promise<void> {
    const { familyId, id: actorId } = auth.user;
    return recordAudit(db, { familyId, actorId, action, target: { type: 'child', id }, ip });
  }
}

const listOf = ({ user }: AuthContext, ownerId: string, name: RecordTypeName) => ({
  type: recordType(name),
  familyId: user.familyId,
  ownerId,
});

function assertAfterBirth({ dateOfBirth }: Child, name: RecordTypeName, input: Input): void {
  if (!dateOfBirth) return;
  for (const field of recordType(name).afterBirth ?? []) {
    const value = input[field];
    if (typeof value === 'string' && value < dateOfBirth) {
      throw invalid(field, 'This is before the date of birth.');
    }
  }
}
