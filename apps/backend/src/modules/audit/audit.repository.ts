import type pg from 'pg';

type Db = pg.Pool | pg.PoolClient;

export interface AuditEntry {
  familyId: string;
  actorId: string | null;
  action: string;
  target?: { type: string; id: string };
  /** Only what is needed to understand the action. Never passwords, tokens or codes. */
  details?: Record<string, unknown>;
  ip?: string | undefined;
}

/** Pass the transaction's client, so a change and its audit record are saved together. */
export async function recordAudit(db: Db, entry: AuditEntry): Promise<void> {
  await db.query(
    `INSERT INTO audit_log (family_id, actor_id, action, target_type, target_id, details, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      entry.familyId,
      entry.actorId,
      entry.action,
      entry.target?.type,
      entry.target?.id,
      entry.details ?? {},
      entry.ip,
    ],
  );
}

export interface AuditRow {
  id: string;
  action: string;
  actorName: string | null;
  targetType: string | null;
  targetId: string | null;
  targetName: string | null;
  details: Record<string, unknown>;
  ip: string | null;
  createdAt: Date;
}

/** Newest first. `before` is the ID of the last row already shown. */
export async function listAudit(
  db: Db,
  familyId: string,
  filter: { before?: string | undefined; category?: string | undefined; limit: number },
): Promise<AuditRow[]> {
  const { rows } = await db.query<AuditRow>(
    `SELECT a.id, a.action, actor.display_name AS "actorName", a.target_type AS "targetType",
            a.target_id AS "targetId",
            coalesce(target.display_name, member.full_name) AS "targetName", a.details,
            host(a.ip_address) AS ip, a.created_at AS "createdAt"
       FROM audit_log a
       LEFT JOIN users actor ON actor.id = a.actor_id
       LEFT JOIN users target ON a.target_type = 'user' AND target.id = a.target_id
       LEFT JOIN emergency_profiles e ON a.target_type = 'emergency_profile' AND e.id = a.target_id
       LEFT JOIN family_members member ON member.id =
                 CASE WHEN a.target_type IN ('member', 'child') THEN a.target_id ELSE e.member_id END
      WHERE a.family_id = $1
        AND ($2::bigint IS NULL OR a.id < $2)
        AND ($3::text IS NULL OR split_part(a.action, '.', 1) = $3)
      ORDER BY a.id DESC LIMIT $4`,
    [familyId, filter.before ?? null, filter.category ?? null, filter.limit],
  );
  return rows;
}
