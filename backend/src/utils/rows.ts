import type pg from 'pg';
import { AppError } from './app-error.js';

type Db = pg.Pool | pg.PoolClient;

/** Input fields and their columns. Table and column names come only from the code. */
export type Columns = Readonly<Record<string, string>>;

export const changedMeanwhile = () =>
  new AppError(
    409,
    'CHANGED_MEANWHILE',
    'Someone else changed this. Reload the page and try again.',
  );
export const conflict = (field: string, message: string) =>
  new AppError(409, 'CONFLICT', message, { [field]: message });

/** Adds a row that belongs to a family and returns its id. */
export async function insertRow(
  db: Db,
  table: string,
  columns: Columns,
  { familyId, userId }: { familyId: string; userId: string },
  input: Record<string, unknown>,
): Promise<string> {
  const fields = Object.keys(columns);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO ${table} (family_id, created_by, ${Object.values(columns).join(', ')})
     VALUES ($1, $2, ${fields.map((_, index) => `$${index + 3}`).join(', ')}) RETURNING id`,
    [familyId, userId, ...fields.map((field) => input[field])],
  );
  return rows[0]!.id;
}

/** Changes only the given columns. Throws if someone else changed it since `version`. */
export async function updateRow(
  db: Db,
  table: string,
  columns: Columns,
  { familyId, id, version }: { familyId: string; id: string; version: number },
  input: Record<string, unknown>,
): Promise<void> {
  const entries = Object.entries(columns);
  const { rowCount } = await db.query(
    `UPDATE ${table} SET version = version + 1,
            ${entries.map(([, column], index) => `${column} = $${index + 4}`).join(', ')}
      WHERE family_id = $1 AND id = $2 AND version = $3`,
    [familyId, id, version, ...entries.map(([field]) => input[field])],
  );
  if (rowCount !== 1) throw changedMeanwhile();
}

export async function setArchived(
  db: Db,
  table: string,
  familyId: string,
  id: string,
  archived: boolean,
): Promise<void> {
  await db.query(
    `UPDATE ${table} SET archived_at = CASE WHEN $3 THEN now() END
      WHERE family_id = $1 AND id = $2`,
    [familyId, id, archived],
  );
}

/** Turns a refused constraint into a message at a field: { constraint: [field, message] }. */
export async function explainConflicts<T>(
  known: Readonly<Record<string, readonly [field: string, message: string]>>,
  work: () => Promise<T>,
): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const found = known[(error as { constraint?: string }).constraint ?? ''];
    throw found ? conflict(...found) : error;
  }
}
