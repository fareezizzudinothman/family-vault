import type pg from 'pg';
import { conflict } from '../../utils/rows.js';
import type { AuthContext } from '../auth/auth.types.js';
import { visibleDocuments } from '../documents/documents.repository.js';
import { viewerOf } from '../documents/documents.service.js';
import { visibleMedia } from '../gallery/gallery.repository.js';
import type { SettingsService } from '../settings/settings.service.js';

type Db = pg.Pool | pg.PoolClient;
type Settings = Pick<SettingsService, 'current'>;

/** A table that links something to its owner. Names come only from the code. */
interface LinkTable {
  table: string;
  /** The column that refers to the thing they are linked to, such as a policy. */
  owner: string;
}

/**
 * Documents or photos linked to something else. They keep their own privacy: whoever cannot
 * see one is not told about it and cannot remove the link.
 */
abstract class PrivateLinks<Item extends { id: string }> {
  /** The column of the linked document or photo. */
  protected abstract readonly target: string;
  /** The input field with the chosen ids, and what to say when one cannot be used. */
  protected abstract readonly refusal: readonly [field: string, message: string];

  constructor(
    protected readonly pool: pg.Pool,
    protected readonly settings: Settings,
    protected readonly link: LinkTable,
  ) {}

  /** Which of these this person may see. */
  protected abstract visible(auth: AuthContext, ids: string[]): Promise<Item[]>;

  /** What is linked and may be seen by this person. */
  async list(auth: AuthContext, ownerId: string): Promise<Item[]> {
    const { rows } = await this.pool.query<{ id: string }>(
      `SELECT ${this.target} AS id FROM ${this.link.table}
        WHERE family_id = $1 AND ${this.link.owner} = $2`,
      [auth.user.familyId, ownerId],
    );
    return this.visible(
      auth,
      rows.map(({ id }) => id),
    );
  }

  async assertUsable(auth: AuthContext, ids: string[]): Promise<void> {
    if ((await this.visible(auth, ids)).length !== ids.length) throw conflict(...this.refusal);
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
    await db.query(
      `DELETE FROM ${table} WHERE ${owner} = $1 AND ${this.target} = ANY($2::uuid[])`,
      [ownerId, known.map(({ id }) => id)],
    );
    await db.query(
      `INSERT INTO ${table} (${owner}, family_id, ${this.target})
       SELECT $1, $2, unnest($3::uuid[]) ON CONFLICT DO NOTHING`,
      [ownerId, familyId, chosen],
    );
  }
}

export class DocumentLinks extends PrivateLinks<{ id: string; title: string }> {
  protected readonly target = 'document_id';
  protected readonly refusal = ['documentIds', 'A chosen document was not found.'] as const;

  protected visible(auth: AuthContext, ids: string[]) {
    const mayLook =
      this.settings.current.modules.documents && auth.user.permissions.includes('documents.view');
    if (!mayLook || ids.length === 0) return Promise.resolve([]);
    return visibleDocuments(this.pool, viewerOf(auth), ids);
  }
}

export class PhotoLinks extends PrivateLinks<{ id: string }> {
  protected readonly target = 'media_id';
  protected readonly refusal = ['mediaIds', 'A chosen photo was not found.'] as const;

  /** Oldest first. */
  protected async visible(auth: AuthContext, ids: string[]) {
    const { familyId, id: userId, permissions } = auth.user;
    const mayLook = this.settings.current.modules.gallery && permissions.includes('gallery.view');
    if (!mayLook || ids.length === 0) return [];
    const found = await visibleMedia(this.pool, { familyId, userId }, ids);
    return [...found].map((id) => ({ id }));
  }

  /** One photo for each owner in the family that has one this person may see. */
  async covers(auth: AuthContext): Promise<Map<string, string>> {
    const { rows } = await this.pool.query<{ ownerId: string; id: string }>(
      `SELECT ${this.link.owner} AS "ownerId", media_id AS id FROM ${this.link.table}
        WHERE family_id = $1`,
      [auth.user.familyId],
    );
    const shown = await this.visible(auth, [...new Set(rows.map(({ id }) => id))]);
    const covers = new Map<string, string>();
    for (const { id } of shown) {
      for (const row of rows) {
        if (row.id === id && !covers.has(row.ownerId)) covers.set(row.ownerId, id);
      }
    }
    return covers;
  }
}
