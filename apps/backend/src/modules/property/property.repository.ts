import type pg from 'pg';
import type { AssetInput, PropertyInput } from './property.schemas.js';

type Db = pg.Pool | pg.PoolClient;
interface Named {
  id: string;
  name: string;
}

export type Property = Omit<PropertyInput, 'documentIds' | 'owners' | 'policyId'> & {
  id: string;
  version: number;
  archived: boolean;
  owners: (Named & { share: number | null })[];
  policy: { id: string; title: string; dueOn: string | null } | null;
  /** The newest valuation, or else the price paid. */
  value: number | null;
  valuedOn: string | null;
};
export type Asset = Omit<AssetInput, 'documentIds' | 'ownerId' | 'propertyId'> & {
  id: string;
  version: number;
  archived: boolean;
  owner: Named | null;
  property: Named | null;
  value: number | null;
  valuedOn: string | null;
};

export const PROPERTY_COLUMNS = {
  name: 'name',
  type: 'type',
  usage: 'usage',
  address: 'address',
  size: 'size',
  titleNumber: 'title_number',
  tenure: 'tenure',
  leaseEndsOn: 'lease_ends_on',
  purchasedOn: 'purchased_on',
  purchasePrice: 'purchase_price',
  policyId: 'policy_id',
  rentMonthly: 'rent_monthly',
  rentContact: 'rent_contact',
  rentPhone: 'rent_phone',
  rentStartsOn: 'rent_starts_on',
  rentEndsOn: 'rent_ends_on',
  loanLender: 'loan_lender',
  loanReference: 'loan_reference',
  loanAmount: 'loan_amount',
  loanMonthly: 'loan_monthly',
  loanStartsOn: 'loan_starts_on',
  loanEndsOn: 'loan_ends_on',
  notes: 'notes',
} as const satisfies Partial<Record<keyof PropertyInput, string>>;

export const ASSET_COLUMNS = {
  name: 'name',
  category: 'category',
  brand: 'brand',
  model: 'model',
  serialNumber: 'serial_number',
  ownerId: 'owner_id',
  propertyId: 'property_id',
  place: 'place',
  purchasedOn: 'purchased_on',
  purchasePrice: 'purchase_price',
  seller: 'seller',
  warrantyUntil: 'warranty_until',
  warrantyContact: 'warranty_contact',
  notes: 'notes',
} as const satisfies Partial<Record<keyof AssetInput, string>>;

const NUMBERS = new Set(['purchase_price', 'rent_monthly', 'loan_amount', 'loan_monthly']);
/** References are returned with a name instead of only an id. */
const selected = (columns: Record<string, string>) =>
  Object.entries(columns)
    .filter(([field]) => !field.endsWith('Id'))
    .map(([field, column]) => `t.${column}${NUMBERS.has(column) ? '::float8' : ''} AS "${field}"`)
    .join(', ');
const named = (table: string, name: string) =>
  `CASE WHEN ${table}.id IS NOT NULL
        THEN jsonb_build_object('id', ${table}.id, 'name', ${table}.${name}) END`;
const newestValuation = (table: string, owner: string) => `
    LEFT JOIN LATERAL (
          SELECT amount, valued_on FROM ${table} WHERE ${owner} = t.id
           ORDER BY valued_on DESC, created_at DESC LIMIT 1) valuation ON true`;
const COMMON = `
  t.id, t.version, t.archived_at IS NOT NULL AS archived,
  coalesce(valuation.amount, t.purchase_price)::float8 AS value,
  valuation.valued_on AS "valuedOn"`;

/** $1 is the family, and $2 one id or null for all. */
const PROPERTIES = `
  SELECT ${COMMON}, ${selected(PROPERTY_COLUMNS)},
         CASE WHEN p.id IS NOT NULL
              THEN jsonb_build_object('id', p.id, 'title', coalesce(p.plan, p.provider),
                                      'dueOn', least(p.renews_on, p.expires_on)) END AS policy,
         (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.full_name,
                                                       'share', o.share)
                                    ORDER BY o.share DESC NULLS LAST, m.full_name), '[]')
            FROM property_owners o JOIN family_members m ON m.id = o.member_id
           WHERE o.property_id = t.id) AS owners
    FROM properties t
    LEFT JOIN insurance_policies p ON p.id = t.policy_id AND p.archived_at IS NULL
    ${newestValuation('property_valuations', 'property_id')}
   WHERE t.family_id = $1 AND ($2::uuid IS NULL OR t.id = $2)
   ORDER BY lower(t.name), t.id`;
const ASSETS = `
  SELECT ${COMMON}, ${selected(ASSET_COLUMNS)},
         ${named('o', 'full_name')} AS owner, ${named('p', 'name')} AS property
    FROM assets t
    LEFT JOIN family_members o ON o.id = t.owner_id
    LEFT JOIN properties p ON p.id = t.property_id
    ${newestValuation('asset_valuations', 'asset_id')}
   WHERE t.family_id = $1 AND ($2::uuid IS NULL OR t.id = $2)
   ORDER BY lower(t.name), t.id`;

export async function findProperties(db: Db, familyId: string, id?: string): Promise<Property[]> {
  return (await db.query<Property>(PROPERTIES, [familyId, id ?? null])).rows;
}
export async function findAssets(db: Db, familyId: string, id?: string): Promise<Asset[]> {
  return (await db.query<Asset>(ASSETS, [familyId, id ?? null])).rows;
}

export async function setOwners(
  db: Db,
  familyId: string,
  propertyId: string,
  owners: PropertyInput['owners'],
): Promise<void> {
  await db.query('DELETE FROM property_owners WHERE property_id = $1', [propertyId]);
  await db.query(
    `INSERT INTO property_owners (property_id, family_id, member_id, share)
     SELECT $1, $2, o.member_id, o.share
       FROM unnest($3::uuid[], $4::numeric[]) AS o (member_id, share)`,
    [propertyId, familyId, owners.map((o) => o.memberId), owners.map((o) => o.share)],
  );
}

/** Bills of current properties, spread over their months. */
export async function monthlyBills(
  db: Db,
  familyId: string,
): Promise<(Named & { monthly: number })[]> {
  const { rows } = await db.query<Named & { monthly: number }>(
    `SELECT p.id, p.name,
            sum(u.amount / CASE u.frequency WHEN 'monthly' THEN 1 WHEN 'quarterly' THEN 3
                                            WHEN 'half_yearly' THEN 6 ELSE 12 END)::float8 AS monthly
       FROM property_utilities u JOIN properties p ON p.id = u.property_id
      WHERE p.family_id = $1 AND p.archived_at IS NULL AND u.amount > 0
      GROUP BY p.id ORDER BY lower(p.name), p.id`,
    [familyId],
  );
  return rows;
}

export interface DueItem {
  kind: 'bill' | 'rent' | 'lease' | 'warranty';
  /** Of the property, or of the asset for a warranty. */
  id: string;
  title: string;
  /** The kind of bill. */
  detail: string | null;
  dueOn: string;
}

/** Dates until `until`. A warranty that has ended needs nothing any more, so it is left out. */
export async function listDue(
  db: Db,
  familyId: string,
  today: string,
  until: string,
  limit: number,
): Promise<DueItem[]> {
  const { rows } = await db.query<DueItem>(
    `WITH current AS (SELECT * FROM properties WHERE family_id = $1 AND archived_at IS NULL)
     SELECT kind, id, title, detail, due_on AS "dueOn" FROM (
       SELECT 'bill' AS kind, p.id, p.name AS title, u.kind AS detail, u.due_on
         FROM property_utilities u JOIN current p ON p.id = u.property_id
       UNION ALL SELECT 'rent', id, name, NULL, rent_ends_on FROM current
        WHERE usage IN ('rented_out', 'rented')
       UNION ALL SELECT 'lease', id, name, NULL, lease_ends_on FROM current
       UNION ALL SELECT 'warranty', id, name, NULL, warranty_until FROM assets
        WHERE family_id = $1 AND archived_at IS NULL AND warranty_until >= $2::date) due
      WHERE due_on <= $3::date ORDER BY due_on, title LIMIT $4`,
    [familyId, today, until, limit],
  );
  return rows;
}
