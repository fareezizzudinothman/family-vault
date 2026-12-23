import type pg from 'pg';
import type { Role } from '../users/permissions.js';

type Db = pg.Pool | pg.PoolClient;

export interface Invitation {
  id: string;
  email: string;
  role: Role;
  invitedByName: string;
  createdAt: Date;
  expiresAt: Date;
  expired: boolean;
}

export interface OpenInvitation {
  id: string;
  familyId: string;
  familyName: string;
  email: string;
  role: Role;
  inviterRole: Role;
}

export async function listInvitations(db: Db, familyId: string): Promise<Invitation[]> {
  const { rows } = await db.query<Invitation>(
    `SELECT i.id, i.email, i.role, u.display_name AS "invitedByName", i.created_at AS "createdAt",
            i.expires_at AS "expiresAt", i.expires_at <= now() AS expired
       FROM invitations i JOIN users u ON u.id = i.invited_by
      WHERE i.family_id = $1 AND i.accepted_at IS NULL AND i.revoked_at IS NULL
      ORDER BY i.created_at DESC`,
    [familyId],
  );
  return rows;
}

export async function insertInvitation(
  db: Db,
  invitation: {
    familyId: string;
    email: string;
    role: Role;
    tokenHash: Buffer;
    invitedBy: string;
    days: number;
  },
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO invitations (family_id, email, role, token_hash, invited_by, expires_at)
     VALUES ($1, $2, $3, $4, $5, now() + $6 * interval '1 day') RETURNING id`,
    [
      invitation.familyId,
      invitation.email,
      invitation.role,
      invitation.tokenHash,
      invitation.invitedBy,
      invitation.days,
    ],
  );
  return rows[0]!.id;
}

/** Withdraws the open invitation with this ID or email. Returns its details if there was one. */
export async function revokeInvitation(
  db: Db,
  familyId: string,
  by: { id: string } | { email: string },
): Promise<{ id: string; email: string; role: Role } | undefined> {
  const [column, value] = 'id' in by ? ['id', by.id] : ['email', by.email];
  const { rows } = await db.query<{ id: string; email: string; role: Role }>(
    `UPDATE invitations SET revoked_at = now()
      WHERE family_id = $1 AND ${column} = $2 AND accepted_at IS NULL AND revoked_at IS NULL
      RETURNING id, email, role`,
    [familyId, value],
  );
  return rows[0];
}

/** Also requires that the person who invited is still active. */
export async function findOpenInvitation(
  db: Db,
  tokenHash: Buffer,
): Promise<OpenInvitation | undefined> {
  const { rows } = await db.query<OpenInvitation>(
    `SELECT i.id, i.family_id AS "familyId", f.name AS "familyName", i.email, i.role,
            u.role AS "inviterRole"
       FROM invitations i
       JOIN families f ON f.id = i.family_id
       JOIN users u ON u.id = i.invited_by AND u.is_active
      WHERE i.token_hash = $1 AND i.accepted_at IS NULL AND i.revoked_at IS NULL
        AND i.expires_at > now()`,
    [tokenHash],
  );
  return rows[0];
}

/** Atomic, so one invitation creates one account. */
export async function markAccepted(db: Db, id: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE invitations SET accepted_at = now()
      WHERE id = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()`,
    [id],
  );
  return rowCount === 1;
}
