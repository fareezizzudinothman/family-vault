import type pg from 'pg';
import type { PolicyInput } from './insurance.schemas.js';

type Db = pg.Pool | pg.PoolClient;
interface PersonName {
  id: string;
  name: string;
}

export type Policy = Omit<PolicyInput, 'insuredIds' | 'documentIds' | 'holderId'> & {
  id: string;
  version: number;
  archived: boolean;
  /** Counts for the family's cover: neither ended nor expired. */
  active: boolean;
  holder: PersonName | null;
  insured: PersonName[];
};

/** $1 is the family and $2 today's date. */
const SELECT = `
  SELECT p.id, p.category, p.provider, p.plan, p.policy_number AS "policyNumber",
         p.coverage_amount::float8 AS "coverageAmount",
         p.premium_amount::float8 AS "premiumAmount", p.frequency, p.starts_on AS "startsOn",
         p.expires_on AS "expiresOn", p.renews_on AS "renewsOn", p.agent_name AS "agentName",
         p.agent_phone AS "agentPhone", p.agent_email AS "agentEmail", p.notes, p.version,
         p.archived_at IS NOT NULL AS archived,
         p.archived_at IS NULL AND coalesce(p.expires_on >= $2::date, true) AS active,
         CASE WHEN h.id IS NOT NULL
              THEN jsonb_build_object('id', h.id, 'name', h.full_name) END AS holder,
         (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.full_name)
                                    ORDER BY m.full_name), '[]')
            FROM insurance_insured i JOIN family_members m ON m.id = i.member_id
           WHERE i.policy_id = p.id) AS insured
    FROM insurance_policies p LEFT JOIN family_members h ON h.id = p.holder_id
   WHERE p.family_id = $1`;

export async function listPolicies(db: Db, familyId: string, today: string): Promise<Policy[]> {
  const { rows } = await db.query<Policy>(
    `${SELECT} ORDER BY coalesce(p.renews_on, p.expires_on), lower(p.provider), p.id`,
    [familyId, today],
  );
  return rows;
}

export async function findPolicy(
  db: Db,
  familyId: string,
  today: string,
  id: string,
): Promise<Policy | undefined> {
  const { rows } = await db.query<Policy>(`${SELECT} AND p.id = $3`, [familyId, today, id]);
  return rows[0];
}

/** Everyone who can be insured: living people in the family list. */
export async function listPeople(db: Db, familyId: string): Promise<PersonName[]> {
  const { rows } = await db.query<PersonName>(
    `SELECT id, full_name AS name FROM family_members
      WHERE family_id = $1 AND archived_at IS NULL AND date_of_death IS NULL
      ORDER BY date_of_birth NULLS LAST, full_name`,
    [familyId],
  );
  return rows;
}

const values = (input: PolicyInput) => [
  input.category,
  input.provider,
  input.plan,
  input.policyNumber,
  input.holderId,
  input.coverageAmount,
  input.premiumAmount,
  input.frequency,
  input.startsOn,
  input.expiresOn,
  input.renewsOn,
  input.agentName,
  input.agentPhone,
  input.agentEmail,
  input.notes,
];

export async function insertPolicy(
  db: pg.PoolClient,
  familyId: string,
  userId: string,
  input: PolicyInput,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO insurance_policies (family_id, created_by, category, provider, plan,
            policy_number, holder_id, coverage_amount, premium_amount, frequency, starts_on,
            expires_on, renews_on, agent_name, agent_phone, agent_email, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
     RETURNING id`,
    [familyId, userId, ...values(input)],
  );
  const id = rows[0]!.id;
  await setInsured(db, familyId, id, input.insuredIds);
  return id;
}

/** False if someone else changed it since `version` was loaded. */
export async function updatePolicy(
  db: pg.PoolClient,
  familyId: string,
  id: string,
  version: number,
  input: PolicyInput,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE insurance_policies SET category = $4, provider = $5, plan = $6, policy_number = $7,
            holder_id = $8, coverage_amount = $9, premium_amount = $10, frequency = $11,
            starts_on = $12, expires_on = $13, renews_on = $14, agent_name = $15,
            agent_phone = $16, agent_email = $17, notes = $18, version = version + 1
      WHERE family_id = $1 AND id = $2 AND version = $3`,
    [familyId, id, version, ...values(input)],
  );
  if (rowCount !== 1) return false;
  await setInsured(db, familyId, id, input.insuredIds);
  return true;
}

async function setInsured(
  db: pg.PoolClient,
  familyId: string,
  id: string,
  memberIds: string[],
): Promise<void> {
  await db.query('DELETE FROM insurance_insured WHERE policy_id = $1', [id]);
  await db.query(
    `INSERT INTO insurance_insured (policy_id, family_id, member_id)
     SELECT $1, $2, unnest($3::uuid[])`,
    [id, familyId, memberIds],
  );
}

export async function setArchived(
  db: Db,
  familyId: string,
  id: string,
  archived: boolean,
): Promise<void> {
  await db.query(
    `UPDATE insurance_policies SET archived_at = CASE WHEN $3 THEN now() END
      WHERE family_id = $1 AND id = $2`,
    [familyId, id, archived],
  );
}

export async function listDocumentIds(db: Db, familyId: string, id: string): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    'SELECT document_id AS id FROM insurance_documents WHERE family_id = $1 AND policy_id = $2',
    [familyId, id],
  );
  return rows.map((row) => row.id);
}

/** Replaces the links in `known` with `chosen`. Others stay, because the person cannot see them. */
export async function replaceDocuments(
  db: Db,
  familyId: string,
  id: string,
  known: string[],
  chosen: string[],
): Promise<void> {
  await db.query(
    'DELETE FROM insurance_documents WHERE policy_id = $1 AND document_id = ANY($2::uuid[])',
    [id, known],
  );
  await db.query(
    `INSERT INTO insurance_documents (policy_id, family_id, document_id)
     SELECT $1, $2, unnest($3::uuid[]) ON CONFLICT DO NOTHING`,
    [id, familyId, chosen],
  );
}
