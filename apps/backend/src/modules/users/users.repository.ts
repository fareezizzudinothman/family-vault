import type pg from 'pg';
import type { Permission, PermissionOverrides, Role } from './permissions.js';

type Db = pg.Pool | pg.PoolClient;

export interface ManagedUser {
  id: string;
  email: string;
  username: string | null;
  displayName: string;
  role: Role;
  isActive: boolean;
  mfaEnabled: boolean;
  overrides: PermissionOverrides;
  lastSeenAt: Date | null;
  createdAt: Date;
}

const COLUMNS = `
  u.id, u.email, u.username, u.display_name AS "displayName", u.role, u.is_active AS "isActive",
  EXISTS (SELECT 1 FROM user_totp t WHERE t.user_id = u.id AND t.confirmed_at IS NOT NULL)
    AS "mfaEnabled",
  (SELECT coalesce(jsonb_object_agg(p.permission, p.allowed), '{}')
     FROM user_permissions p WHERE p.user_id = u.id) AS overrides,
  (SELECT max(s.last_seen_at) FROM sessions s WHERE s.user_id = u.id AND s.stage = 'active')
    AS "lastSeenAt",
  u.created_at AS "createdAt"`;

export async function listUsers(db: Db, familyId: string): Promise<ManagedUser[]> {
  const { rows } = await db.query<ManagedUser>(
    `SELECT ${COLUMNS} FROM users u WHERE u.family_id = $1 ORDER BY lower(u.display_name), u.id`,
    [familyId],
  );
  return rows;
}

/** The family is part of every lookup, so another family's ID behaves like an unknown one. */
export async function findUser(
  db: Db,
  familyId: string,
  id: string,
): Promise<ManagedUser | undefined> {
  const { rows } = await db.query<ManagedUser>(
    `SELECT ${COLUMNS} FROM users u WHERE u.family_id = $1 AND u.id = $2`,
    [familyId, id],
  );
  return rows[0];
}

/**
 * Makes account changes in one family wait for each other. Without this, two admins
 * could demote each other at the same moment and leave nobody in charge.
 */
export async function lockFamily(db: pg.PoolClient, familyId: string): Promise<void> {
  await db.query('SELECT 1 FROM families WHERE id = $1 FOR UPDATE', [familyId]);
}

export async function countActiveSuperAdmins(db: Db, familyId: string): Promise<number> {
  const { rows } = await db.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM users
      WHERE family_id = $1 AND role = 'super_admin' AND is_active`,
    [familyId],
  );
  return rows[0]!.count;
}

export async function updateUser(
  db: Db,
  id: string,
  change: { displayName: string; role: Role; isActive: boolean },
): Promise<void> {
  await db.query('UPDATE users SET display_name = $2, role = $3, is_active = $4 WHERE id = $1', [
    id,
    change.displayName,
    change.role,
    change.isActive,
  ]);
}

export async function setOverride(
  db: Db,
  userId: string,
  permission: Permission,
  allowed: boolean | null,
): Promise<void> {
  if (allowed === null) {
    await db.query('DELETE FROM user_permissions WHERE user_id = $1 AND permission = $2', [
      userId,
      permission,
    ]);
    return;
  }
  await db.query(
    `INSERT INTO user_permissions (user_id, permission, allowed) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, permission) DO UPDATE SET allowed = excluded.allowed`,
    [userId, permission, allowed],
  );
}

export async function clearOverrides(db: Db, userId: string): Promise<void> {
  await db.query('DELETE FROM user_permissions WHERE user_id = $1', [userId]);
}

export async function insertFamily(db: Db, name: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    'INSERT INTO families (name) VALUES ($1) RETURNING id',
    [name],
  );
  return rows[0]!.id;
}

export async function renameFamily(db: Db, id: string, name: string): Promise<void> {
  await db.query('UPDATE families SET name = $2 WHERE id = $1', [id, name]);
}

export async function anyUserExists(db: Db): Promise<boolean> {
  return (await db.query('SELECT 1 FROM users LIMIT 1')).rowCount === 1;
}
