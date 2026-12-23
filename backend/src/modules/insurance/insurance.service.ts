import type pg from 'pg';
import { withTransaction } from '../../../../databases/connection/database.pool.js';
import { AppError } from '../../utils/app-error.js';
import * as records from '../../utils/records.js';
import type { StoredRecord } from '../../utils/records.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { AuthContext } from '../auth/auth.types.js';
import { visibleDocuments } from '../documents/documents.repository.js';
import { viewerOf } from '../documents/documents.service.js';
import { todayIn, type SettingsService } from '../settings/settings.service.js';
import * as repository from './insurance.repository.js';
import type { Policy } from './insurance.repository.js';
import {
  PAYMENTS_PER_YEAR,
  RECORD_TYPE_NAMES,
  RECORD_TYPES,
  type PolicyInput,
  type RecordTypeName,
} from './insurance.schemas.js';

type Db = pg.Pool | pg.PoolClient;

const notFound = () => new AppError(404, 'NOT_FOUND', 'This policy was not found.');
const changedMeanwhile = () =>
  new AppError(
    409,
    'CHANGED_MEANWHILE',
    'Someone else changed this. Reload the page and try again.',
  );
const listOf = ({ user }: AuthContext, ownerId: string, name: RecordTypeName) => ({
  type: RECORD_TYPES[name],
  familyId: user.familyId,
  ownerId,
});

export class InsuranceService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly settings: Pick<SettingsService, 'current'>,
  ) {}

  /** All policies, and what the active ones add up to. */
  async overview(auth: AuthContext) {
    const { familyId } = auth.user;
    const [policies, people] = await Promise.all([
      repository.listPolicies(this.pool, familyId, this.today()),
      repository.listPeople(this.pool, familyId),
    ]);
    return { policies, totals: totalsOf(policies, people) };
  }

  /** For the start page. */
  async summary(auth: AuthContext, until: string, limit: number) {
    const { policies, totals } = await this.overview(auth);
    const due = policies
      .filter(({ archived }) => !archived)
      .map(({ id, provider, plan, renewsOn, expiresOn }) => ({
        id,
        title: plan ?? provider,
        // Whichever is still to come first. An expired policy stays due until it is ended.
        dueOn: [renewsOn, expiresOn].filter((day) => day !== null).sort()[0],
      }))
      .filter((item): item is typeof item & { dueOn: string } => Boolean(item.dueOn))
      .filter(({ dueOn }) => dueOn <= until)
      .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
      .slice(0, limit);
    return { ...totals, due };
  }

  async get(auth: AuthContext, id: string) {
    const policy = await this.find(this.pool, auth, id);
    const [documentIds, ...lists] = await Promise.all([
      repository.listDocumentIds(this.pool, auth.user.familyId, id),
      ...RECORD_TYPE_NAMES.map((name) => records.listRecords(this.pool, listOf(auth, id, name))),
    ]);
    const documents = await this.visibleDocuments(auth, documentIds);
    return {
      ...policy,
      documents,
      records: Object.fromEntries(
        RECORD_TYPE_NAMES.map((name, index) => [name, lists[index]!]),
      ) as Record<RecordTypeName, StoredRecord[]>,
    };
  }

  async create(auth: AuthContext, input: PolicyInput, ip: string): Promise<string> {
    const { familyId, id: userId } = auth.user;
    await this.assertDocuments(auth, input.documentIds);
    return withTransaction(this.pool, async (db) => {
      const id = await explainConflicts(() => repository.insertPolicy(db, familyId, userId, input));
      await repository.replaceDocuments(db, familyId, id, [], input.documentIds);
      await this.audit(db, auth, 'insurance.created', id, ip);
      return id;
    });
  }

  async update(
    auth: AuthContext,
    id: string,
    version: number,
    input: PolicyInput,
    ip: string,
  ): Promise<void> {
    const { familyId } = auth.user;
    await this.find(this.pool, auth, id);
    await this.assertDocuments(auth, input.documentIds);
    const linked = await repository.listDocumentIds(this.pool, familyId, id);
    const known = (await this.visibleDocuments(auth, linked)).map((document) => document.id);
    await withTransaction(this.pool, async (db) => {
      const saved = await explainConflicts(() =>
        repository.updatePolicy(db, familyId, id, version, input),
      );
      if (!saved) throw changedMeanwhile();
      await repository.replaceDocuments(db, familyId, id, known, input.documentIds);
      await this.audit(db, auth, 'insurance.updated', id, ip);
    });
  }

  async setArchived(auth: AuthContext, id: string, archived: boolean, ip: string): Promise<void> {
    const policy = await this.find(this.pool, auth, id);
    if (policy.archived === archived) return;
    await withTransaction(this.pool, async (db) => {
      await repository.setArchived(db, auth.user.familyId, id, archived);
      await this.audit(db, auth, archived ? 'insurance.ended' : 'insurance.restored', id, ip);
    });
  }

  async addRecord(
    auth: AuthContext,
    id: string,
    name: RecordTypeName,
    input: Record<string, unknown>,
    ip: string,
  ): Promise<string> {
    await this.find(this.pool, auth, id);
    return withTransaction(this.pool, async (db) => {
      const recordId = await records.insertRecord(db, listOf(auth, id, name), input);
      await this.audit(db, auth, `insurance.${name}_added`, id, ip);
      return recordId;
    });
  }

  async updateRecord(
    auth: AuthContext,
    id: string,
    name: RecordTypeName,
    recordId: string,
    version: number,
    input: Record<string, unknown>,
    ip: string,
  ): Promise<void> {
    await this.find(this.pool, auth, id);
    await withTransaction(this.pool, async (db) => {
      const list = listOf(auth, id, name);
      if (!(await records.updateRecord(db, list, recordId, version, input))) {
        throw changedMeanwhile();
      }
      await this.audit(db, auth, `insurance.${name}_updated`, id, ip);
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
      await this.audit(db, auth, `insurance.${name}_deleted`, id, ip);
    });
  }

  private today(): string {
    return todayIn(this.settings.current.general.timezone);
  }

  private async find(db: Db, auth: AuthContext, id: string): Promise<Policy> {
    const policy = await repository.findPolicy(db, auth.user.familyId, this.today(), id);
    if (!policy) throw notFound();
    return policy;
  }

  /** Linked documents keep their own privacy. */
  private visibleDocuments(
    auth: AuthContext,
    ids: string[],
  ): Promise<{ id: string; title: string }[]> {
    const mayLook =
      this.settings.current.modules.documents && auth.user.permissions.includes('documents.view');
    if (!mayLook || ids.length === 0) return Promise.resolve([]);
    return visibleDocuments(this.pool, viewerOf(auth), ids);
  }

  private async assertDocuments(auth: AuthContext, ids: string[]): Promise<void> {
    if ((await this.visibleDocuments(auth, ids)).length === ids.length) return;
    const message = 'A chosen document was not found.';
    throw new AppError(409, 'CONFLICT', message, { documentIds: message });
  }

  /** The log never contains policy numbers or amounts. */
  private audit(db: Db, auth: AuthContext, action: string, id: string, ip: string): Promise<void> {
    const { familyId, id: actorId } = auth.user;
    return recordAudit(db, { familyId, actorId, action, target: { type: 'policy', id }, ip });
  }
}

function totalsOf(policies: Policy[], people: { id: string; name: string }[]) {
  const active = policies.filter((policy) => policy.active);
  const sum = (list: Policy[], value: (policy: Policy) => number) =>
    Math.round(list.reduce((total, policy) => total + value(policy), 0) * 100) / 100;
  const coverage = (list: Policy[]) => sum(list, (policy) => policy.coverageAmount ?? 0);
  const byCategory = Map.groupBy(active, ({ category }) => category);
  return {
    active: active.length,
    coverage: coverage(active),
    yearlyPremium: sum(
      active,
      ({ premiumAmount, frequency }) => (premiumAmount ?? 0) * PAYMENTS_PER_YEAR[frequency],
    ),
    categories: [...byCategory]
      .map(([category, list]) => ({ category, count: list.length, coverage: coverage(list) }))
      .sort((a, b) => b.coverage - a.coverage),
    /** Includes people without any insurance, because that is worth knowing. */
    people: people.map(({ id, name }) => {
      const own = active.filter(({ insured }) => insured.some((person) => person.id === id));
      return {
        id,
        name,
        coverage: coverage(own),
        categories: [...new Set(own.map(({ category }) => category))],
      };
    }),
  };
}

async function explainConflicts<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { code, constraint, table } = error as Record<string, string | undefined>;
    if (code !== '23503') throw error;
    const field =
      constraint === 'insurance_policies_holder_fkey'
        ? 'holderId'
        : table === 'insurance_insured'
          ? 'insuredIds'
          : undefined;
    if (!field) throw error;
    const message = 'A chosen family member was not found.';
    throw new AppError(409, 'CONFLICT', message, { [field]: message });
  }
}
