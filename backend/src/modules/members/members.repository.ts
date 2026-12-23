import type pg from 'pg';
import { LISTS, type EventInput, type ListName, type MemberInput } from './members.schemas.js';

type Db = pg.Pool | pg.PoolClient;

export interface MemberSummary {
  id: string;
  fullName: string;
  nickname: string | null;
  dateOfBirth: string | null;
  dateOfDeath: string | null;
  hasPhoto: boolean;
  archived: boolean;
}

export interface Member extends MemberInput {
  id: string;
  photoKey: string | null;
  version: number;
  archived: boolean;
}

export interface Relative extends MemberSummary {
  /** Null for siblings, which are derived from shared parents. */
  relationshipId: string | null;
  relation: 'parent' | 'child' | 'spouse' | 'sibling';
}

const SUMMARY = `
  m.id, m.full_name AS "fullName", m.nickname, m.date_of_birth AS "dateOfBirth",
  m.date_of_death AS "dateOfDeath", m.photo_key IS NOT NULL AS "hasPhoto",
  m.archived_at IS NOT NULL AS archived`;

export async function listMembers(
  db: Db,
  familyId: string,
  archived: boolean,
): Promise<MemberSummary[]> {
  const { rows } = await db.query<MemberSummary>(
    `SELECT ${SUMMARY} FROM family_members m
      WHERE m.family_id = $1 AND (m.archived_at IS NOT NULL) = $2
      ORDER BY m.date_of_birth NULLS LAST, lower(m.full_name)`,
    [familyId, archived],
  );
  return rows;
}

export async function findMember(
  db: Db,
  familyId: string,
  id: string,
): Promise<Member | undefined> {
  const { rows } = await db.query<Member>(
    `SELECT id, full_name AS "fullName", nickname, date_of_birth AS "dateOfBirth",
            date_of_death AS "dateOfDeath", gender, nationality, birthplace, occupation, email,
            blood_group AS "bloodGroup", notes, user_id AS "userId", photo_key AS "photoKey",
            version, archived_at IS NOT NULL AS archived
       FROM family_members WHERE family_id = $1 AND id = $2`,
    [familyId, id],
  );
  return rows[0];
}

const memberValues = (m: MemberInput) => [
  m.fullName,
  m.nickname,
  m.dateOfBirth,
  m.dateOfDeath,
  m.gender,
  m.nationality,
  m.birthplace,
  m.occupation,
  m.email,
  m.bloodGroup,
  m.notes,
  m.userId,
];

export async function insertMember(
  db: Db,
  familyId: string,
  createdBy: string,
  member: MemberInput,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO family_members
       (full_name, nickname, date_of_birth, date_of_death, gender, nationality, birthplace,
        occupation, email, blood_group, notes, user_id, family_id, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
    [...memberValues(member), familyId, createdBy],
  );
  return rows[0]!.id;
}

export async function updateMember(db: Db, id: string, member: MemberInput): Promise<void> {
  await db.query(
    `UPDATE family_members SET
       full_name = $1, nickname = $2, date_of_birth = $3, date_of_death = $4, gender = $5,
       nationality = $6, birthplace = $7, occupation = $8, email = $9, blood_group = $10,
       notes = $11, user_id = $12
     WHERE id = $13`,
    [...memberValues(member), id],
  );
}

/** Locks the member and raises the version, but only if the caller saw the latest one. */
export async function claimVersion(
  db: pg.PoolClient,
  familyId: string,
  id: string,
  version: number,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE family_members SET version = version + 1
      WHERE family_id = $1 AND id = $2 AND version = $3`,
    [familyId, id, version],
  );
  return rowCount === 1;
}

export async function setArchived(db: Db, id: string, archived: boolean): Promise<void> {
  await db.query(
    `UPDATE family_members SET archived_at = CASE WHEN $2 THEN now() END, version = version + 1
      WHERE id = $1`,
    [id, archived],
  );
}

/** Returns the previous photo's key, so its file can be removed afterwards. */
export async function setPhoto(
  db: pg.PoolClient,
  familyId: string,
  id: string,
  key: string | null,
): Promise<{ previous: string | null } | undefined> {
  const { rows } = await db.query<{ previous: string | null }>(
    `SELECT photo_key AS previous FROM family_members
      WHERE family_id = $1 AND id = $2 FOR UPDATE`,
    [familyId, id],
  );
  if (!rows[0]) return undefined;
  await db.query('UPDATE family_members SET photo_key = $2 WHERE id = $1', [id, key]);
  return rows[0];
}

export async function getList(db: Db, name: ListName, memberId: string): Promise<unknown[]> {
  const { table, columns } = LISTS[name];
  const selected = Object.entries(columns).map(([field, column]) => `${column} AS "${field}"`);
  const { rows } = await db.query<Record<string, unknown>>(
    `SELECT ${selected.join(', ')} FROM ${table} WHERE member_id = $1 ORDER BY position`,
    [memberId],
  );
  return rows;
}

export async function replaceList(
  db: pg.PoolClient,
  name: ListName,
  familyId: string,
  memberId: string,
  items: Record<string, unknown>[],
): Promise<void> {
  const { table, columns } = LISTS[name];
  await db.query(`DELETE FROM ${table} WHERE member_id = $1`, [memberId]);
  const fields = Object.entries(columns);
  const names = fields.map(([, column]) => column).join(', ');
  const placeholders = fields.map((_, index) => `$${index + 4}`).join(', ');
  for (const [position, item] of items.entries()) {
    await db.query(
      `INSERT INTO ${table} (family_id, member_id, position, ${names})
       VALUES ($1, $2, $3, ${placeholders})`,
      [familyId, memberId, position, ...fields.map(([field]) => item[field])],
    );
  }
}

// Relationships

export async function listRelatives(db: Db, familyId: string, id: string): Promise<Relative[]> {
  const { rows } = await db.query<Relative>(
    `WITH links AS (
       SELECT id AS relationship_id, member_id AS other_id, 'parent' AS relation
         FROM member_relationships WHERE type = 'parent' AND related_id = $2
       UNION ALL
       SELECT id, related_id, 'child' FROM member_relationships
        WHERE type = 'parent' AND member_id = $2
       UNION ALL
       SELECT id, CASE WHEN member_id = $2 THEN related_id ELSE member_id END, 'spouse'
         FROM member_relationships WHERE type = 'spouse' AND $2 IN (member_id, related_id)
       UNION ALL
       SELECT DISTINCT NULL::uuid, other.related_id, 'sibling'
         FROM member_relationships mine
         JOIN member_relationships other
           ON other.member_id = mine.member_id AND other.type = 'parent' AND other.related_id <> $2
        WHERE mine.type = 'parent' AND mine.related_id = $2
     )
     SELECT ${SUMMARY}, l.relationship_id AS "relationshipId", l.relation
       FROM links l JOIN family_members m ON m.id = l.other_id AND m.family_id = $1
      ORDER BY m.date_of_birth NULLS LAST, lower(m.full_name)`,
    [familyId, id],
  );
  return rows;
}

/** False if the relationship already exists. */
export async function insertRelationship(
  db: Db,
  familyId: string,
  type: 'parent' | 'spouse',
  memberId: string,
  relatedId: string,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `INSERT INTO member_relationships (family_id, type, member_id, related_id)
     VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
    [familyId, type, memberId, relatedId],
  );
  return rowCount === 1;
}

/** Is `ancestorId` a parent, grandparent and so on of `memberId`? */
export async function isAncestor(db: Db, ancestorId: string, memberId: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `WITH RECURSIVE ancestors AS (
       SELECT member_id AS id FROM member_relationships WHERE type = 'parent' AND related_id = $2
       UNION
       SELECT r.member_id FROM member_relationships r
         JOIN ancestors a ON r.related_id = a.id WHERE r.type = 'parent'
     )
     SELECT 1 FROM ancestors WHERE id = $1`,
    [ancestorId, memberId],
  );
  return rowCount !== 0;
}

export async function deleteRelationship(
  db: Db,
  familyId: string,
  memberId: string,
  id: string,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `DELETE FROM member_relationships
      WHERE family_id = $1 AND id = $3 AND $2 IN (member_id, related_id)`,
    [familyId, memberId, id],
  );
  return rowCount === 1;
}

// Timeline

export interface MemberEvent extends EventInput {
  id: string;
}

export async function listEvents(db: Db, memberId: string): Promise<MemberEvent[]> {
  const { rows } = await db.query<MemberEvent>(
    `SELECT id, happened_on AS "happenedOn", title, description FROM member_events
      WHERE member_id = $1 ORDER BY happened_on, created_at`,
    [memberId],
  );
  return rows;
}

export async function insertEvent(
  db: Db,
  familyId: string,
  memberId: string,
  event: EventInput,
): Promise<void> {
  await db.query(
    `INSERT INTO member_events (family_id, member_id, happened_on, title, description)
     VALUES ($1, $2, $3, $4, $5)`,
    [familyId, memberId, event.happenedOn, event.title, event.description],
  );
}

export async function deleteEvent(
  db: Db,
  familyId: string,
  memberId: string,
  id: string,
): Promise<boolean> {
  const { rowCount } = await db.query(
    'DELETE FROM member_events WHERE family_id = $1 AND member_id = $2 AND id = $3',
    [familyId, memberId, id],
  );
  return rowCount === 1;
}
