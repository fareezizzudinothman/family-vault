import type pg from 'pg';
import type { ReminderSettings } from './reminders.schemas.js';

type Db = pg.Pool | pg.PoolClient;

const DEFAULTS: ReminderSettings = { email: 'off', leadDays: 30, muted: [] };

export async function findSettings(db: Db, userId: string): Promise<ReminderSettings> {
  const { rows } = await db.query<ReminderSettings>(
    'SELECT email, lead_days AS "leadDays", muted FROM reminder_settings WHERE user_id = $1',
    [userId],
  );
  return rows[0] ?? DEFAULTS;
}

export async function saveSettings(
  db: Db,
  { userId, familyId }: { userId: string; familyId: string },
  { email, leadDays, muted }: ReminderSettings,
): Promise<void> {
  await db.query(
    `INSERT INTO reminder_settings (user_id, family_id, email, lead_days, muted)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id) DO UPDATE SET email = $3, lead_days = $4, muted = $5`,
    [userId, familyId, email, leadDays, muted],
  );
}

export async function findHidden(db: Db, userId: string): Promise<Set<string>> {
  const { rows } = await db.query<{ item: string }>(
    'SELECT item FROM hidden_reminders WHERE user_id = $1',
    [userId],
  );
  return new Set(rows.map(({ item }) => item));
}

export async function hide(
  db: Db,
  { userId, familyId }: { userId: string; familyId: string },
  items: string[],
): Promise<void> {
  await db.query(
    `INSERT INTO hidden_reminders (user_id, family_id, item)
     SELECT $1, $2, unnest($3::text[]) ON CONFLICT DO NOTHING`,
    [userId, familyId, items],
  );
}

export async function showAll(db: Db, userId: string): Promise<void> {
  await db.query('DELETE FROM hidden_reminders WHERE user_id = $1', [userId]);
}

export interface Recipient {
  userId: string;
  email: 'daily' | 'weekly';
  lastEmailedOn: string | null;
  emailed: string[];
}

/** Active people who want emails and did not get one today. */
export async function findRecipients(db: Db, today: string): Promise<Recipient[]> {
  const { rows } = await db.query<Recipient>(
    `SELECT s.user_id AS "userId", s.email, s.last_emailed_on AS "lastEmailedOn", s.emailed
       FROM reminder_settings s JOIN users u ON u.id = s.user_id
      WHERE s.email <> 'off' AND u.is_active AND s.last_emailed_on IS DISTINCT FROM $1::date`,
    [today],
  );
  return rows;
}

/** Atomic: when two servers run at the same time, only one of them gets `true` and sends. */
export async function claimEmail(
  db: Db,
  userId: string,
  today: string,
  items: string[],
): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE reminder_settings SET last_emailed_on = $2, emailed = $3
      WHERE user_id = $1 AND last_emailed_on IS DISTINCT FROM $2::date`,
    [userId, today, items],
  );
  return rowCount === 1;
}

/** After a failure, so the next run tries again. */
export async function releaseEmail(db: Db, recipient: Recipient): Promise<void> {
  await db.query(
    'UPDATE reminder_settings SET last_emailed_on = $2, emailed = $3 WHERE user_id = $1',
    [recipient.userId, recipient.lastEmailedOn, recipient.emailed],
  );
}
