import type pg from 'pg';
import { effectivePermissions, type Role } from '../users/permissions.js';
import type {
  AttemptOutcome,
  AuthContext,
  PublicUser,
  ClientInfo,
  SessionInfo,
  SessionStage,
  UserRecord,
} from './auth.types.js';

type Db = pg.Pool | pg.PoolClient;

const USER_COLUMNS = `
  u.id, u.email, u.username, u.display_name AS "displayName", u.password_hash AS "passwordHash",
  u.is_active AS "isActive", u.family_id AS "familyId", u.role,
  (SELECT f.name FROM families f WHERE f.id = u.family_id) AS "familyName",
  (SELECT coalesce(jsonb_object_agg(p.permission, p.allowed), '{}')
     FROM user_permissions p WHERE p.user_id = u.id) AS overrides,
  EXISTS (SELECT 1 FROM user_totp t WHERE t.user_id = u.id AND t.confirmed_at IS NOT NULL)
    AS "mfaEnabled"`;

export const toPublicUser = (user: UserRecord): PublicUser => ({
  id: user.id,
  email: user.email,
  username: user.username,
  displayName: user.displayName,
  mfaEnabled: user.mfaEnabled,
  familyId: user.familyId,
  familyName: user.familyName,
  role: user.role,
  permissions: effectivePermissions(user.role, user.overrides),
});

// Users

/** Returns nothing if the email address or the username is already in use. */
export async function insertUser(
  db: Db,
  user: {
    email: string;
    username: string;
    displayName: string;
    passwordHash: string;
    familyId: string;
    role: Role;
  },
): Promise<string | undefined> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO users (email, username, display_name, password_hash, family_id, role)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT DO NOTHING RETURNING id`,
    [user.email, user.username, user.displayName, user.passwordHash, user.familyId, user.role],
  );
  return rows[0]?.id;
}

export async function findUserByEmail(db: Db, email: string): Promise<UserRecord | undefined> {
  const { rows } = await db.query<UserRecord>(
    `SELECT ${USER_COLUMNS} FROM users u WHERE u.email = $1`,
    [email],
  );
  return rows[0];
}

/** `login` is a username or an email address. Only an email address contains "@". */
export async function findUserByLogin(db: Db, login: string): Promise<UserRecord | undefined> {
  const { rows } = await db.query<UserRecord>(
    `SELECT ${USER_COLUMNS} FROM users u WHERE u.email = $1 OR u.username = $1`,
    [login],
  );
  return rows[0];
}

/** False if someone else has this username. */
export async function setUsername(db: Db, userId: string, username: string): Promise<boolean> {
  try {
    await db.query('UPDATE users SET username = $2 WHERE id = $1', [userId, username]);
    return true;
  } catch (error) {
    if ((error as pg.DatabaseError).constraint === 'users_username_key') return false;
    throw error;
  }
}

export async function findUserById(db: Db, id: string): Promise<UserRecord | undefined> {
  const { rows } = await db.query<UserRecord>(
    `SELECT ${USER_COLUMNS} FROM users u WHERE u.id = $1`,
    [id],
  );
  return rows[0];
}

export async function setPasswordHash(db: Db, userId: string, hash: string): Promise<void> {
  await db.query('UPDATE users SET password_hash = $2, password_changed_at = now() WHERE id = $1', [
    userId,
    hash,
  ]);
}

/** Same password, stronger hash settings. Skipped if the password changed meanwhile. */
export async function upgradePasswordHash(
  db: Db,
  userId: string,
  oldHash: string,
  newHash: string,
): Promise<void> {
  await db.query('UPDATE users SET password_hash = $3 WHERE id = $1 AND password_hash = $2', [
    userId,
    oldHash,
    newHash,
  ]);
}

// Sessions

export async function insertSession(
  db: Db,
  session: { userId: string; tokenHash: Buffer; stage: SessionStage; lifetimeMs: number },
  client: ClientInfo,
): Promise<void> {
  await db.query(
    `INSERT INTO sessions (user_id, token_hash, stage, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5, now() + $6 * interval '1 millisecond')`,
    [
      session.userId,
      session.tokenHash,
      session.stage,
      client.ip,
      client.userAgent?.slice(0, 300),
      session.lifetimeMs,
    ],
  );
}

/** Finds an active session that has not expired or been idle too long, and marks it as used. */
export async function useSession(
  db: Db,
  tokenHash: Buffer,
  idleMs: number,
): Promise<AuthContext | undefined> {
  const { rows } = await db.query<UserRecord & { sessionId: string; stale: boolean }>(
    `SELECT ${USER_COLUMNS}, s.id AS "sessionId",
            s.last_seen_at < now() - interval '1 minute' AS stale
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.stage = 'active' AND u.is_active
        AND s.expires_at > now()
        AND s.last_seen_at > now() - $2 * interval '1 millisecond'`,
    [tokenHash, idleMs],
  );
  const row = rows[0];
  if (!row) return undefined;
  // At most one write per minute, instead of one per request.
  if (row.stale)
    await db.query('UPDATE sessions SET last_seen_at = now() WHERE id = $1', [row.sessionId]);
  return { sessionId: row.sessionId, user: toPublicUser(row) };
}

export async function findPendingUser(db: Db, tokenHash: Buffer): Promise<UserRecord | undefined> {
  const { rows } = await db.query<UserRecord>(
    `SELECT ${USER_COLUMNS} FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.stage = 'mfa_pending' AND s.expires_at > now() AND u.is_active`,
    [tokenHash],
  );
  return rows[0];
}

/** Returns whether the session existed, so a login step can be completed only once. */
export async function deleteSessionByToken(db: Db, tokenHash: Buffer): Promise<boolean> {
  const { rowCount } = await db.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
  return rowCount === 1;
}

export async function deleteUserSessions(db: Db, userId: string, exceptId?: string): Promise<void> {
  await db.query('DELETE FROM sessions WHERE user_id = $1 AND id IS DISTINCT FROM $2', [
    userId,
    exceptId ?? null,
  ]);
}

export async function listSessions(
  db: Db,
  userId: string,
  currentId: string,
  idleMs: number,
): Promise<SessionInfo[]> {
  const { rows } = await db.query<SessionInfo>(
    `SELECT id, user_agent AS device, host(ip_address) AS ip, created_at AS "createdAt",
            last_seen_at AS "lastSeenAt", id = $2 AS current
       FROM sessions
      WHERE user_id = $1 AND stage = 'active' AND expires_at > now()
        AND last_seen_at > now() - $3 * interval '1 millisecond'
      ORDER BY last_seen_at DESC`,
    [userId, currentId, idleMs],
  );
  return rows;
}

export async function deleteSession(db: Db, userId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query('DELETE FROM sessions WHERE user_id = $1 AND id = $2', [
    userId,
    id,
  ]);
  return rowCount === 1;
}

// Login attempts

export async function insertAttempt(db: Db, emailHash: Buffer, ip: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO login_attempts (email_hash, ip_address, outcome) VALUES ($1, $2, 'failed')
     RETURNING id`,
    [emailHash, ip],
  );
  return rows[0]!.id;
}

export async function setAttemptOutcome(
  db: Db,
  id: string,
  outcome: AttemptOutcome,
): Promise<void> {
  await db.query('UPDATE login_attempts SET outcome = $2 WHERE id = $1', [id, outcome]);
}

export async function countRecentFailures(
  db: Db,
  emailHash: Buffer,
  ip: string,
  windowMinutes: number,
): Promise<{ pair: number; email: number; ip: number }> {
  const { rows } = await db.query<{ pair: number; email: number; ip: number }>(
    `WITH recent AS (
       SELECT id, email_hash = $1 AS same_email, ip_address = $2::inet AS same_ip, outcome
         FROM login_attempts
        WHERE attempted_at > now() - $3 * interval '1 minute'
          AND (email_hash = $1 OR ip_address = $2::inet)
     ), last_success AS (
       SELECT coalesce(max(id), 0) AS id FROM recent
        WHERE same_email AND same_ip AND outcome = 'success'
     )
     SELECT count(*) FILTER (WHERE same_email AND same_ip AND recent.id > last_success.id)::int AS pair,
            count(*) FILTER (WHERE same_email)::int AS email,
            count(*) FILTER (WHERE same_ip)::int AS ip
       FROM recent, last_success WHERE outcome = 'failed'`,
    [emailHash, ip, windowMinutes],
  );
  return rows[0]!;
}

// Password recovery

export async function countRecentResets(db: Db, userId: string): Promise<number> {
  const { rows } = await db.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM password_reset_tokens
      WHERE user_id = $1 AND created_at > now() - interval '1 hour'`,
    [userId],
  );
  return rows[0]!.count;
}

export async function insertResetToken(
  db: Db,
  userId: string,
  tokenHash: Buffer,
  lifetimeMinutes: number,
): Promise<void> {
  await db.query(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, now() + $3 * interval '1 minute')`,
    [userId, tokenHash, lifetimeMinutes],
  );
}

export async function findUserByResetToken(
  db: Db,
  tokenHash: Buffer,
): Promise<UserRecord | undefined> {
  const { rows } = await db.query<UserRecord>(
    `SELECT ${USER_COLUMNS} FROM password_reset_tokens r JOIN users u ON u.id = r.user_id
      WHERE r.token_hash = $1 AND r.used_at IS NULL AND r.expires_at > now() AND u.is_active`,
    [tokenHash],
  );
  return rows[0];
}

/** Atomic: of two simultaneous requests with one token, only one gets `true`. */
export async function consumeResetToken(db: Db, tokenHash: Buffer): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE password_reset_tokens SET used_at = now()
      WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()`,
    [tokenHash],
  );
  return rowCount === 1;
}

export async function invalidateResetTokens(db: Db, userId: string): Promise<void> {
  await db.query(
    'UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
    [userId],
  );
}

// Two-step login

/** Starts a new setup. Does nothing, and returns false, if two-step login is already on. */
export async function saveUnconfirmedTotp(
  db: Db,
  userId: string,
  secret: Buffer,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `INSERT INTO user_totp (user_id, secret_encrypted) VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE
       SET secret_encrypted = excluded.secret_encrypted, last_used_step = NULL, created_at = now()
       WHERE user_totp.confirmed_at IS NULL`,
    [userId, secret],
  );
  return rowCount === 1;
}

export async function findTotpSecret(
  db: Db,
  userId: string,
  confirmed: boolean,
): Promise<Buffer | undefined> {
  const { rows } = await db.query<{ secret: Buffer }>(
    `SELECT secret_encrypted AS secret FROM user_totp
      WHERE user_id = $1 AND (confirmed_at IS NOT NULL) = $2`,
    [userId, confirmed],
  );
  return rows[0]?.secret;
}

/** Records the time step and rejects any that is not newer, so a code works only once. */
export async function claimTotpStep(db: Db, userId: string, step: number): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE user_totp SET last_used_step = $2, confirmed_at = coalesce(confirmed_at, now())
      WHERE user_id = $1 AND (last_used_step IS NULL OR last_used_step < $2)`,
    [userId, step],
  );
  return rowCount === 1;
}

export async function replaceRecoveryCodes(
  db: Db,
  userId: string,
  hashes: Buffer[],
): Promise<void> {
  await db.query('DELETE FROM user_recovery_codes WHERE user_id = $1', [userId]);
  await db.query(
    'INSERT INTO user_recovery_codes (user_id, code_hash) SELECT $1, unnest($2::bytea[])',
    [userId, hashes],
  );
}

export async function consumeRecoveryCode(db: Db, userId: string, hash: Buffer): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE user_recovery_codes SET used_at = now()
      WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL`,
    [userId, hash],
  );
  return rowCount === 1;
}

export async function deleteMfa(db: Db, userId: string): Promise<void> {
  await db.query('DELETE FROM user_recovery_codes WHERE user_id = $1', [userId]);
  await db.query('DELETE FROM user_totp WHERE user_id = $1', [userId]);
}

// Housekeeping

export async function deleteExpiredAuthData(db: Db, idleMs: number): Promise<void> {
  await db.query(
    `DELETE FROM sessions
      WHERE expires_at < now() OR last_seen_at < now() - $1 * interval '1 millisecond'`,
    [idleMs],
  );
  await db.query("DELETE FROM password_reset_tokens WHERE expires_at < now() - interval '1 day'");
  await db.query("DELETE FROM login_attempts WHERE attempted_at < now() - interval '90 days'");
}
