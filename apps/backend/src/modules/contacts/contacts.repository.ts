import type pg from 'pg';
import type { ContactInput, ContactKind } from './contacts.schemas.js';

type Db = pg.Pool | pg.PoolClient;

export type Contact = Omit<ContactInput, 'documentIds'> & {
  id: string;
  version: number;
  archived: boolean;
  favourite: boolean;
};

export const CONTACT_COLUMNS = {
  name: 'name',
  kind: 'kind',
  organisation: 'organisation',
  phone: 'phone',
  otherPhone: 'other_phone',
  whatsapp: 'whatsapp',
  email: 'email',
  address: 'address',
  notes: 'notes',
} as const satisfies Partial<Record<keyof ContactInput, string>>;

export async function findContacts(db: Db, familyId: string, id?: string): Promise<Contact[]> {
  const { rows } = await db.query<Contact>(
    `SELECT id, version, archived_at IS NOT NULL AS archived, favourite, name, kind,
            organisation, phone, other_phone AS "otherPhone", whatsapp, email, address, notes
       FROM contacts
      WHERE family_id = $1 AND ($2::uuid IS NULL OR id = $2)
      ORDER BY lower(name), id`,
    [familyId, id ?? null],
  );
  return rows;
}

export async function setFavourite(
  db: Db,
  familyId: string,
  id: string,
  favourite: boolean,
): Promise<void> {
  await db.query('UPDATE contacts SET favourite = $3 WHERE family_id = $1 AND id = $2', [
    familyId,
    id,
    favourite,
  ]);
}

/** Someone entered on the page of a policy, vehicle or child. */
export interface FoundContact {
  source: Source;
  /** The policy, vehicle or child. */
  sourceId: string;
  kind: ContactKind;
  name: string;
  organisation: string | null;
  phone: string | null;
  email: string | null;
}
export type Source = 'policy' | 'vehicle' | 'health' | 'school';

/**
 * The same person is often entered more than once, for example the agent of three policies.
 * Each query returns them once. $1 is the family and $2 today's date.
 */
const FOUND: Record<Source, string> = {
  policy: `
    SELECT DISTINCT ON (lower(agent_name), agent_phone)
           id AS "sourceId", 'insurance_agent' AS kind, agent_name AS name,
           provider AS organisation, agent_phone AS phone, agent_email AS email
      FROM insurance_policies
     WHERE family_id = $1 AND agent_name IS NOT NULL AND archived_at IS NULL
       AND coalesce(expires_on >= $2::date, true)
     ORDER BY lower(agent_name), agent_phone, created_at`,
  vehicle: `
    SELECT DISTINCT ON (lower(w.name), w.phone)
           w.vehicle_id AS "sourceId", 'workshop' AS kind, w.name, NULL AS organisation,
           w.phone, NULL AS email
      FROM vehicle_workshops w JOIN vehicles v ON v.id = w.vehicle_id
     WHERE w.family_id = $1 AND v.archived_at IS NULL AND $2::date IS NOT NULL
     ORDER BY lower(w.name), w.phone, w.created_at`,
  health: `
    SELECT DISTINCT ON (lower(d.name), d.phone)
           d.child_id AS "sourceId", 'doctor' AS kind, d.name, d.clinic AS organisation,
           d.phone, NULL AS email
      FROM child_doctors d JOIN children c ON c.member_id = d.child_id
     WHERE d.family_id = $1 AND c.archived_at IS NULL AND $2::date IS NOT NULL
     ORDER BY lower(d.name), d.phone, d.created_at`,
  school: `
    SELECT DISTINCT ON (lower(s.teacher), s.teacher_phone)
           s.child_id AS "sourceId", 'teacher' AS kind, s.teacher AS name,
           s.school AS organisation, s.teacher_phone AS phone, s.teacher_email AS email
      FROM child_schools s JOIN children c ON c.member_id = s.child_id
     WHERE s.family_id = $1 AND s.teacher IS NOT NULL AND c.archived_at IS NULL
       AND coalesce(s.ended_on >= $2::date, true)
     ORDER BY lower(s.teacher), s.teacher_phone, s.created_at`,
};

export async function findElsewhere(
  db: Db,
  source: Source,
  familyId: string,
  today: string,
): Promise<FoundContact[]> {
  const { rows } = await db.query<Omit<FoundContact, 'source'>>(FOUND[source], [familyId, today]);
  return rows.map((row) => ({ source, ...row }));
}
