import type pg from 'pg';
import type { z } from 'zod';
import type { Permission } from '../modules/users/permissions.js';

type Db = pg.Pool | pg.PoolClient;

/**
 * A list of similar records that belong to one thing, such as the vaccinations of a child
 * or the claims of a policy. Table and column names come only from these descriptions,
 * never from a request.
 */
export interface RecordType {
  table: string;
  /** The column that refers to the thing the records belong to. */
  owner: string;
  /** Who can see these. */
  permission: Permission;
  /** Field names and their columns. */
  columns: Record<string, string>;
  /** Columns PostgreSQL would otherwise return as text. */
  numeric?: readonly string[];
  order: string;
  item: z.ZodType<Record<string, unknown>>;
}
export type StoredRecord = Record<string, unknown> & { id: string; version: number };

/** Which list: `type` of the thing `ownerId` in this family. */
export interface RecordList {
  type: RecordType;
  familyId: string;
  ownerId: string;
}

export async function listRecords(
  db: Db,
  { type, familyId, ownerId }: RecordList,
): Promise<StoredRecord[]> {
  const { table, owner, columns, numeric = [], order } = type;
  const selected = Object.entries(columns).map(
    ([field, column]) => `${column}${numeric.includes(field) ? '::float8' : ''} AS "${field}"`,
  );
  const { rows } = await db.query<StoredRecord>(
    `SELECT id, version, ${selected.join(', ')} FROM ${table}
      WHERE family_id = $1 AND ${owner} = $2 ORDER BY ${order}, created_at DESC, id`,
    [familyId, ownerId],
  );
  return rows;
}

export async function insertRecord(
  db: Db,
  { type, familyId, ownerId }: RecordList,
  input: Record<string, unknown>,
): Promise<string> {
  const fields = Object.keys(type.columns);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO ${type.table} (family_id, ${type.owner}, ${Object.values(type.columns).join(', ')})
     VALUES ($1, $2, ${fields.map((_, index) => `$${index + 3}`).join(', ')}) RETURNING id`,
    [familyId, ownerId, ...fields.map((field) => input[field])],
  );
  return rows[0]!.id;
}

/** False if it is gone or was changed since `version` was loaded. */
export async function updateRecord(
  db: Db,
  { type, familyId, ownerId }: RecordList,
  id: string,
  version: number,
  input: Record<string, unknown>,
): Promise<boolean> {
  const entries = Object.entries(type.columns);
  const { rowCount } = await db.query(
    `UPDATE ${type.table} SET version = version + 1,
            ${entries.map(([, column], index) => `${column} = $${index + 5}`).join(', ')}
      WHERE family_id = $1 AND ${type.owner} = $2 AND id = $3 AND version = $4`,
    [familyId, ownerId, id, version, ...entries.map(([field]) => input[field])],
  );
  return rowCount === 1;
}

export async function deleteRecord(
  db: Db,
  { type, familyId, ownerId }: RecordList,
  id: string,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `DELETE FROM ${type.table} WHERE family_id = $1 AND ${type.owner} = $2 AND id = $3`,
    [familyId, ownerId, id],
  );
  return rowCount === 1;
}
