import type pg from 'pg';
import type { EmergencyInput } from './emergency.schemas.js';

type Db = pg.Pool | pg.PoolClient;

export type EmergencyProfile = Omit<EmergencyInput, 'documentIds'> & {
  id: string;
  version: number;
  archived: boolean;
  name: string;
  /** From the profile of the family member. */
  dateOfBirth: string | null;
  bloodGroup: string | null;
  hasPhoto: boolean;
  isChild: boolean;
  contacts: { name: string; relationship: string | null; phone: string }[];
};

/** Everyone who can have a profile. Nothing here is about health. */
export interface Listed {
  memberId: string;
  name: string;
  dateOfBirth: string | null;
  hasPhoto: boolean;
  /** Null when there is no profile yet. */
  id: string | null;
  archived: boolean;
  checkedOn: string | null;
  checkAgainOn: string | null;
}

export const EMERGENCY_COLUMNS = {
  memberId: 'member_id',
  hospital: 'hospital',
  hospitalPhone: 'hospital_phone',
  doctor: 'doctor',
  doctorPhone: 'doctor_phone',
  cardProvider: 'card_provider',
  cardNumber: 'card_number',
  instructions: 'instructions',
  checkedOn: 'checked_on',
} as const satisfies Partial<Record<keyof EmergencyInput, string>>;

export async function findProfiles(
  db: Db,
  familyId: string,
  id?: string,
): Promise<EmergencyProfile[]> {
  const { rows } = await db.query<EmergencyProfile>(
    `SELECT e.id, e.version, e.archived_at IS NOT NULL AS archived, e.member_id AS "memberId",
            e.hospital, e.hospital_phone AS "hospitalPhone", e.doctor,
            e.doctor_phone AS "doctorPhone", e.card_provider AS "cardProvider",
            e.card_number AS "cardNumber", e.instructions, e.checked_on AS "checkedOn",
            m.full_name AS name, m.date_of_birth AS "dateOfBirth",
            m.blood_group AS "bloodGroup", m.photo_key IS NOT NULL AS "hasPhoto",
            EXISTS (SELECT 1 FROM children WHERE member_id = m.id) AS "isChild",
            (SELECT coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'relationship',
                             c.relationship, 'phone', c.phone) ORDER BY c.position), '[]')
               FROM member_emergency_contacts c WHERE c.member_id = m.id) AS contacts
       FROM emergency_profiles e JOIN family_members m ON m.id = e.member_id
      WHERE e.family_id = $1 AND ($2::uuid IS NULL OR e.id = $2)
      ORDER BY lower(m.full_name), e.id`,
    [familyId, id ?? null],
  );
  return rows;
}

/** Living people in the family list, eldest first, with or without a profile. */
export async function listPeople(db: Db, familyId: string): Promise<Listed[]> {
  const { rows } = await db.query<Listed>(
    `SELECT m.id AS "memberId", m.full_name AS name, m.date_of_birth AS "dateOfBirth",
            m.photo_key IS NOT NULL AS "hasPhoto", e.id, e.archived_at IS NOT NULL AS archived,
            e.checked_on AS "checkedOn", (e.checked_on + interval '1 year')::date AS "checkAgainOn"
       FROM family_members m LEFT JOIN emergency_profiles e ON e.member_id = m.id
      WHERE m.family_id = $1 AND m.archived_at IS NULL AND m.date_of_death IS NULL
      ORDER BY m.date_of_birth NULLS LAST, lower(m.full_name)`,
    [familyId],
  );
  return rows;
}

/** Whether this person opened it in the last minutes, so one visit is logged once. */
export async function openedRecently(db: Db, actorId: string, familyId: string, id: string) {
  const { rowCount } = await db.query(
    `SELECT 1 FROM audit_log
      WHERE family_id = $1 AND actor_id = $2 AND target_id = $3
        AND action = 'emergency_profiles.viewed' AND created_at > now() - interval '10 minutes'
      LIMIT 1`,
    [familyId, actorId, id],
  );
  return rowCount === 1;
}
