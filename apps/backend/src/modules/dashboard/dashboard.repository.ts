import type pg from 'pg';

export interface Birthday {
  id: string;
  fullName: string;
  hasPhoto: boolean;
  date: string;
  turns: number;
}

/** Living, not archived people. Someone born on 29 February celebrates on the 28th in other years. */
export async function memberSummary(
  pool: pg.Pool,
  familyId: string,
  today: string,
  days: number,
  limit: number,
): Promise<{ count: number; birthdays: Birthday[] }> {
  const [count, birthdays] = await Promise.all([
    pool.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM family_members
        WHERE family_id = $1 AND archived_at IS NULL`,
      [familyId],
    ),
    pool.query<Birthday>(
      `SELECT m.id, m.full_name AS "fullName", m.photo_key IS NOT NULL AS "hasPhoto",
              next.date, next.turns
         FROM family_members m
        CROSS JOIN LATERAL extract(year FROM age($2::date, m.date_of_birth)) AS years
        CROSS JOIN LATERAL (
          SELECT turns::int, (m.date_of_birth + make_interval(years => turns::int))::date AS date
            FROM (VALUES (years), (years + 1)) AS candidate (turns)
           WHERE turns > 0) AS next
        WHERE m.family_id = $1 AND m.archived_at IS NULL AND m.date_of_death IS NULL
          AND m.date_of_birth <= $2::date
          AND next.date BETWEEN $2::date AND $2::date + $3::int
        ORDER BY next.date, m.full_name LIMIT $4`,
      [familyId, today, days, limit],
    ),
  ]);
  return { count: count.rows[0]!.count, birthdays: birthdays.rows };
}

/** Never returns the number itself. */
export async function expiringIdentifications(
  pool: pg.Pool,
  familyId: string,
  until: string,
  limit: number,
): Promise<{ memberId: string; fullName: string; type: string; expiresOn: string }[]> {
  const { rows } = await pool.query<{
    memberId: string;
    fullName: string;
    type: string;
    expiresOn: string;
  }>(
    `SELECT m.id AS "memberId", m.full_name AS "fullName", i.type, i.expires_on AS "expiresOn"
       FROM member_identifications i JOIN family_members m ON m.id = i.member_id
      WHERE m.family_id = $1 AND m.archived_at IS NULL AND m.date_of_death IS NULL
        AND i.expires_on <= $2::date
      ORDER BY i.expires_on, m.full_name LIMIT $3`,
    [familyId, until, limit],
  );
  return rows;
}
