import type pg from 'pg';
import { recordType, type ChildInput, type RecordTypeName } from './children.schemas.js';

type Db = pg.Pool | pg.PoolClient;

export interface ChildSummary {
  id: string;
  fullName: string;
  nickname: string | null;
  dateOfBirth: string | null;
  hasPhoto: boolean;
}
export interface Child extends ChildSummary, ChildInput {
  gender: string | null;
  version: number;
  archived: boolean;
}
export type ChildRecord = Record<string, unknown> & { id: string; version: number };
export interface DueItem {
  childId: string;
  childName: string;
  title: string;
  dueOn: string;
}

const SUMMARY = `
  c.member_id AS id, m.full_name AS "fullName", m.nickname,
  m.date_of_birth AS "dateOfBirth", m.photo_key IS NOT NULL AS "hasPhoto"`;
const FROM = 'FROM children c JOIN family_members m ON m.id = c.member_id';

/** Youngest first. People archived in the family list are left out. */
export async function listChildren(
  db: Db,
  familyId: string,
  archived: boolean,
): Promise<ChildSummary[]> {
  const { rows } = await db.query<ChildSummary>(
    `SELECT ${SUMMARY} ${FROM}
      WHERE c.family_id = $1 AND m.archived_at IS NULL AND (c.archived_at IS NOT NULL) = $2
      ORDER BY m.date_of_birth DESC NULLS LAST, m.full_name`,
    [familyId, archived],
  );
  return rows;
}

export async function findChild(db: Db, familyId: string, id: string): Promise<Child | undefined> {
  const { rows } = await db.query<Child>(
    `SELECT ${SUMMARY}, m.gender, to_char(c.birth_time, 'HH24:MI') AS "birthTime",
            c.birth_place AS "birthPlace", c.birth_weight_kg::float8 AS "birthWeightKg",
            c.birth_length_cm::float8 AS "birthLengthCm", c.birth_head_cm::float8 AS "birthHeadCm",
            c.birth_weeks AS "birthWeeks", c.notes, c.version,
            c.archived_at IS NOT NULL AS archived
       ${FROM} WHERE c.family_id = $1 AND c.member_id = $2`,
    [familyId, id],
  );
  return rows[0];
}

/** Adds a family member, or brings an archived child back. False if there is no such person. */
export async function addChild(db: Db, familyId: string, memberId: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `INSERT INTO children (member_id, family_id)
     SELECT id, family_id FROM family_members
      WHERE id = $2 AND family_id = $1 AND archived_at IS NULL
     ON CONFLICT (member_id) DO UPDATE SET archived_at = NULL`,
    [familyId, memberId],
  );
  return rowCount === 1;
}

/** False if someone else changed it since `version` was loaded. */
export async function updateChild(
  db: Db,
  familyId: string,
  id: string,
  version: number,
  input: ChildInput,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE children SET birth_time = $4, birth_place = $5, birth_weight_kg = $6,
            birth_length_cm = $7, birth_head_cm = $8, birth_weeks = $9, notes = $10,
            version = version + 1
      WHERE family_id = $1 AND member_id = $2 AND version = $3`,
    [
      familyId,
      id,
      version,
      input.birthTime,
      input.birthPlace,
      input.birthWeightKg,
      input.birthLengthCm,
      input.birthHeadCm,
      input.birthWeeks,
      input.notes,
    ],
  );
  return rowCount === 1;
}

export async function setArchived(
  db: Db,
  familyId: string,
  id: string,
  archived: boolean,
): Promise<void> {
  await db.query(
    `UPDATE children SET archived_at = CASE WHEN $3 THEN now() END
      WHERE family_id = $1 AND member_id = $2`,
    [familyId, id, archived],
  );
}

// Records. Table and column names come from RECORD_TYPES, never from a request.

export async function listRecords(
  db: Db,
  familyId: string,
  childId: string,
  name: RecordTypeName,
): Promise<ChildRecord[]> {
  const { table, columns, numeric = [], order } = recordType(name);
  const selected = Object.entries(columns).map(
    ([field, column]) => `${column}${numeric.includes(field) ? '::float8' : ''} AS "${field}"`,
  );
  const { rows } = await db.query<ChildRecord>(
    `SELECT id, version, ${selected.join(', ')} FROM ${table}
      WHERE family_id = $1 AND child_id = $2 ORDER BY ${order}, created_at DESC, id`,
    [familyId, childId],
  );
  return rows;
}

export async function insertRecord(
  db: Db,
  familyId: string,
  childId: string,
  name: RecordTypeName,
  input: Record<string, unknown>,
): Promise<string> {
  const { table, columns } = recordType(name);
  const fields = Object.keys(columns);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO ${table} (family_id, child_id, ${Object.values(columns).join(', ')})
     VALUES ($1, $2, ${fields.map((_, index) => `$${index + 3}`).join(', ')}) RETURNING id`,
    [familyId, childId, ...fields.map((field) => input[field])],
  );
  return rows[0]!.id;
}

/** False if it is gone or was changed since `version` was loaded. */
export async function updateRecord(
  db: Db,
  familyId: string,
  childId: string,
  name: RecordTypeName,
  recordId: string,
  version: number,
  input: Record<string, unknown>,
): Promise<boolean> {
  const { table, columns } = recordType(name);
  const entries = Object.entries(columns);
  const { rowCount } = await db.query(
    `UPDATE ${table} SET version = version + 1,
            ${entries.map(([, column], index) => `${column} = $${index + 5}`).join(', ')}
      WHERE family_id = $1 AND child_id = $2 AND id = $3 AND version = $4`,
    [familyId, childId, recordId, version, ...entries.map(([field]) => input[field])],
  );
  return rowCount === 1;
}

export async function deleteRecord(
  db: Db,
  familyId: string,
  childId: string,
  name: RecordTypeName,
  recordId: string,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `DELETE FROM ${recordType(name).table} WHERE family_id = $1 AND child_id = $2 AND id = $3`,
    [familyId, childId, recordId],
  );
  return rowCount === 1;
}

/** For the start page: not yet given or paid, and due by `until`. Overdue ones come first. */
export async function listDue(
  db: Db,
  familyId: string,
  kind: 'vaccinations' | 'fees',
  until: string,
  limit: number,
): Promise<DueItem[]> {
  const [table, title, done] =
    kind === 'vaccinations'
      ? ['child_vaccinations', 'r.vaccine', 'r.given_on']
      : ['child_school_fees', 'r.description', 'r.paid_on'];
  const { rows } = await db.query<DueItem>(
    `SELECT c.member_id AS "childId", m.full_name AS "childName", ${title} AS title,
            r.due_on AS "dueOn"
       ${FROM} JOIN ${table} r ON r.child_id = c.member_id
      WHERE c.family_id = $1 AND c.archived_at IS NULL AND m.archived_at IS NULL
        AND ${done} IS NULL AND r.due_on <= $2
      ORDER BY r.due_on, m.full_name LIMIT $3`,
    [familyId, until, limit],
  );
  return rows;
}
