import type pg from 'pg';
import type { EventInput } from './calendar.schemas.js';

type Db = pg.Pool | pg.PoolClient;

export type CalendarEvent = Omit<EventInput, 'documentIds' | 'memberIds'> & {
  id: string;
  version: number;
  archived: boolean;
  createdBy: string | null;
  people: { id: string; name: string }[];
};

export const EVENT_COLUMNS = {
  name: 'name',
  kind: 'kind',
  visibility: 'visibility',
  startsOn: 'starts_on',
  startTime: 'start_time',
  endsOn: 'ends_on',
  endTime: 'end_time',
  repeat: 'repeat',
  repeatUntil: 'repeat_until',
  remindDays: 'remind_days',
  place: 'place',
  notes: 'notes',
} as const satisfies Partial<Record<keyof EventInput, string>>;

const SELECT = `
  SELECT e.id, e.version, e.archived_at IS NOT NULL AS archived, e.created_by AS "createdBy",
         e.name, e.kind, e.visibility, e.starts_on AS "startsOn",
         to_char(e.start_time, 'HH24:MI') AS "startTime", e.ends_on AS "endsOn",
         to_char(e.end_time, 'HH24:MI') AS "endTime", e.repeat, e.repeat_until AS "repeatUntil",
         e.remind_days AS "remindDays", e.place, e.notes,
         (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.full_name)
                          ORDER BY lower(m.full_name)), '[]')
            FROM calendar_event_members l JOIN family_members m ON m.id = l.member_id
           WHERE l.event_id = e.id) AS people
    FROM calendar_events e`;

/** Contains private events of others: `CalendarService` leaves them out. */
export async function findEvents(db: Db, familyId: string, id?: string): Promise<CalendarEvent[]> {
  const { rows } = await db.query<CalendarEvent>(
    `${SELECT} WHERE e.family_id = $1 AND ($2::uuid IS NULL OR e.id = $2)
      ORDER BY e.starts_on DESC, e.start_time, lower(e.name), e.id`,
    [familyId, id ?? null],
  );
  return rows;
}

/** Those that are not cancelled and may take place in the range. The same applies here. */
export async function findEventsBetween(
  db: Db,
  familyId: string,
  from: string,
  to: string,
): Promise<CalendarEvent[]> {
  const { rows } = await db.query<CalendarEvent>(
    `${SELECT} WHERE e.family_id = $1 AND e.archived_at IS NULL AND e.starts_on <= $3::date
        AND (e.repeat <> 'none' OR coalesce(e.ends_on, e.starts_on) >= $2::date)`,
    [familyId, from, to],
  );
  return rows;
}

export async function setPeople(
  db: Db,
  familyId: string,
  eventId: string,
  memberIds: string[],
): Promise<void> {
  await db.query('DELETE FROM calendar_event_members WHERE family_id = $1 AND event_id = $2', [
    familyId,
    eventId,
  ]);
  await db.query(
    `INSERT INTO calendar_event_members (family_id, event_id, member_id)
     SELECT $1, $2, unnest($3::uuid[])`,
    [familyId, eventId, memberIds],
  );
}

/** Living people in the family list with a known birthday. */
export async function findBirthdays(
  db: Db,
  familyId: string,
): Promise<{ id: string; name: string; dateOfBirth: string }[]> {
  const { rows } = await db.query<{ id: string; name: string; dateOfBirth: string }>(
    `SELECT id, full_name AS name, date_of_birth AS "dateOfBirth" FROM family_members
      WHERE family_id = $1 AND archived_at IS NULL AND date_of_death IS NULL
        AND date_of_birth IS NOT NULL`,
    [familyId],
  );
  return rows;
}
