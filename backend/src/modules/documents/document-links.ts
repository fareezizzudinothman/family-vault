import type pg from 'pg';
import { AppError } from '../../utils/app-error.js';
import type { AuthContext } from '../auth/auth.types.js';
import type { SettingsService } from '../settings/settings.service.js';
import { visibleDocuments } from './documents.repository.js';
import { viewerOf } from './documents.service.js';

type Db = pg.Pool | pg.PoolClient;

/** A table that links documents to something. Names come only from the code, never a request. */
interface LinkTable {
  table: string;
  /** The column that refers to the thing the documents are linked to. */
  owner: string;
}

/**
 * Documents linked to something else, such as a policy or a vehicle. They keep their own
 * privacy: whoever cannot see one is not told about it and cannot remove the link.
 */
export class DocumentLinks {
  constructor(
    private readonly pool: pg.Pool,
    private readonly settings: Pick<SettingsService, 'current'>,
    private readonly link: LinkTable,
  ) {}

  /** The linked documents this person may see. */
  async list(auth: AuthContext, ownerId: string): Promise<{ id: string; title: string }[]> {
    const { rows } = await this.pool.query<{ id: string }>(
      `SELECT document_id AS id FROM ${this.link.table}
        WHERE family_id = $1 AND ${this.link.owner} = $2`,
      [auth.user.familyId, ownerId],
    );
    return this.visible(
      auth,
      rows.map(({ id }) => id),
    );
  }

  async assertUsable(auth: AuthContext, ids: string[]): Promise<void> {
    if ((await this.visible(auth, ids)).length === ids.length) return;
    const message = 'A chosen document was not found.';
    throw new AppError(409, 'CONFLICT', message, { documentIds: message });
  }

  /** Replaces the links in `known`, which `list` returned, with `chosen`. Others stay. */
  async replace(
    db: Db,
    familyId: string,
    ownerId: string,
    known: { id: string }[],
    chosen: string[],
  ): Promise<void> {
    const { table, owner } = this.link;
    await db.query(`DELETE FROM ${table} WHERE ${owner} = $1 AND document_id = ANY($2::uuid[])`, [
      ownerId,
      known.map(({ id }) => id),
    ]);
    await db.query(
      `INSERT INTO ${table} (${owner}, family_id, document_id)
       SELECT $1, $2, unnest($3::uuid[]) ON CONFLICT DO NOTHING`,
      [ownerId, familyId, chosen],
    );
  }

  private visible(auth: AuthContext, ids: string[]): Promise<{ id: string; title: string }[]> {
    const mayLook =
      this.settings.current.modules.documents && auth.user.permissions.includes('documents.view');
    if (!mayLook || ids.length === 0) return Promise.resolve([]);
    return visibleDocuments(this.pool, viewerOf(auth), ids);
  }
}
