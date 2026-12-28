import type pg from 'pg';
import type { VehicleInput } from './vehicles.schemas.js';

type Db = pg.Pool | pg.PoolClient;

export type Vehicle = Omit<VehicleInput, 'documentIds' | 'ownerId' | 'policyId'> & {
  id: string;
  version: number;
  archived: boolean;
  owner: { id: string; name: string } | null;
  policy: { id: string; title: string; dueOn: string | null } | null;
  /** The highest reading known, also from the maintenance records. */
  currentMileage: number | null;
  roadTaxExpiresOn: string | null;
  serviceDueOn: string | null;
  serviceDueMileage: number | null;
  /** Maintenance and road tax paid in the past 12 months. */
  yearCost: number;
};

/** Every column of `vehicles` that a person fills in, with its field. */
const COLUMNS = {
  registrationNumber: 'registration_number',
  type: 'type',
  brand: 'brand',
  model: 'model',
  year: 'year',
  colour: 'colour',
  chassisNumber: 'chassis_number',
  engineNumber: 'engine_number',
  ownerId: 'owner_id',
  purchasedOn: 'purchased_on',
  purchasePrice: 'purchase_price',
  mileage: 'mileage',
  nextServiceOn: 'next_service_on',
  nextServiceMileage: 'next_service_mileage',
  policyId: 'policy_id',
  loanLender: 'loan_lender',
  loanReference: 'loan_reference',
  loanAmount: 'loan_amount',
  loanMonthly: 'loan_monthly',
  loanStartsOn: 'loan_starts_on',
  loanEndsOn: 'loan_ends_on',
  notes: 'notes',
} as const satisfies Partial<Record<keyof VehicleInput, string>>;
const names = Object.values(COLUMNS);
const values = (input: VehicleInput) =>
  (Object.keys(COLUMNS) as (keyof typeof COLUMNS)[]).map((field) => input[field]);

/** $1 is the family and $2 today's date. */
const SELECT = `
  SELECT v.id, v.registration_number AS "registrationNumber", v.type, v.brand, v.model, v.year,
         v.colour, v.chassis_number AS "chassisNumber", v.engine_number AS "engineNumber",
         v.purchased_on AS "purchasedOn", v.purchase_price::float8 AS "purchasePrice", v.mileage,
         v.next_service_on AS "nextServiceOn", v.next_service_mileage AS "nextServiceMileage",
         v.loan_lender AS "loanLender", v.loan_reference AS "loanReference",
         v.loan_amount::float8 AS "loanAmount", v.loan_monthly::float8 AS "loanMonthly",
         v.loan_starts_on AS "loanStartsOn", v.loan_ends_on AS "loanEndsOn", v.notes, v.version,
         v.archived_at IS NOT NULL AS archived,
         CASE WHEN o.id IS NOT NULL
              THEN jsonb_build_object('id', o.id, 'name', o.full_name) END AS owner,
         CASE WHEN p.id IS NOT NULL
              THEN jsonb_build_object('id', p.id, 'title', coalesce(p.plan, p.provider),
                                      'dueOn', least(p.renews_on, p.expires_on)) END AS policy,
         greatest(v.mileage, work.mileage) AS "currentMileage",
         tax.expires_on AS "roadTaxExpiresOn",
         CASE WHEN service.id IS NULL THEN v.next_service_on ELSE service.next_on
         END AS "serviceDueOn",
         CASE WHEN service.id IS NULL THEN v.next_service_mileage ELSE service.next_mileage
         END AS "serviceDueMileage",
         (coalesce(work.cost, 0) + coalesce(tax.cost, 0))::float8 AS "yearCost"
    FROM vehicles v
    LEFT JOIN family_members o ON o.id = v.owner_id
    LEFT JOIN insurance_policies p ON p.id = v.policy_id AND p.archived_at IS NULL
   CROSS JOIN LATERAL (
          SELECT max(mileage) AS mileage,
                 sum(cost) FILTER (WHERE done_on > $2::date - interval '1 year') AS cost
            FROM vehicle_maintenance WHERE vehicle_id = v.id) work
   CROSS JOIN LATERAL (
          SELECT max(expires_on) AS expires_on,
                 sum(amount) FILTER (WHERE paid_on > $2::date - interval '1 year') AS cost
            FROM vehicle_road_tax WHERE vehicle_id = v.id) tax
    LEFT JOIN LATERAL (
          SELECT id, next_on, next_mileage FROM vehicle_maintenance
           WHERE vehicle_id = v.id AND kind = 'service'
           ORDER BY done_on DESC, created_at DESC LIMIT 1) service ON true
   WHERE v.family_id = $1`;

export async function listVehicles(db: Db, familyId: string, today: string): Promise<Vehicle[]> {
  const { rows } = await db.query<Vehicle>(
    `${SELECT} ORDER BY lower(v.brand), lower(v.model), v.registration_number`,
    [familyId, today],
  );
  return rows;
}

export async function findVehicle(
  db: Db,
  familyId: string,
  today: string,
  id: string,
): Promise<Vehicle | undefined> {
  const { rows } = await db.query<Vehicle>(`${SELECT} AND v.id = $3`, [familyId, today, id]);
  return rows[0];
}

export async function insertVehicle(
  db: Db,
  familyId: string,
  userId: string,
  input: VehicleInput,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO vehicles (family_id, created_by, ${names.join(', ')})
     VALUES ($1, $2, ${names.map((_, index) => `$${index + 3}`).join(', ')}) RETURNING id`,
    [familyId, userId, ...values(input)],
  );
  return rows[0]!.id;
}

/**
 * False if someone else changed it since `version` was loaded. Without `withPolicy` the
 * linked policy stays as it is.
 */
export async function updateVehicle(
  db: Db,
  familyId: string,
  id: string,
  version: number,
  input: VehicleInput,
  withPolicy: boolean,
): Promise<boolean> {
  const changes = names.map((name, index) =>
    name === 'policy_id'
      ? `policy_id = CASE WHEN $4 THEN $${index + 5}::uuid ELSE policy_id END`
      : `${name} = $${index + 5}`,
  );
  const { rowCount } = await db.query(
    `UPDATE vehicles SET ${changes.join(', ')}, version = version + 1
      WHERE family_id = $1 AND id = $2 AND version = $3`,
    [familyId, id, version, withPolicy, ...values(input)],
  );
  return rowCount === 1;
}

export async function setArchived(
  db: Db,
  familyId: string,
  id: string,
  archived: boolean,
): Promise<void> {
  await db.query(
    `UPDATE vehicles SET archived_at = CASE WHEN $3 THEN now() END
      WHERE family_id = $1 AND id = $2`,
    [familyId, id, archived],
  );
}
