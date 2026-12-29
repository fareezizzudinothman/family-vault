import type pg from 'pg';
import type { SubscriptionInput } from './subscriptions.schemas.js';

export type SubscriptionRow = Omit<SubscriptionInput, 'documentIds' | 'payerId'> & {
  id: string;
  version: number;
  archived: boolean;
  payer: { id: string; name: string } | null;
};

export const SUBSCRIPTION_COLUMNS = {
  name: 'name',
  provider: 'provider',
  kind: 'kind',
  payerId: 'payer_id',
  amount: 'amount',
  frequency: 'frequency',
  startedOn: 'started_on',
  renewsOn: 'renews_on',
  endsOn: 'ends_on',
  notes: 'notes',
} as const satisfies Partial<Record<keyof SubscriptionInput, string>>;

export async function findSubscriptions(
  db: pg.Pool,
  familyId: string,
  id?: string,
): Promise<SubscriptionRow[]> {
  const { rows } = await db.query<SubscriptionRow>(
    `SELECT s.id, s.version, s.archived_at IS NOT NULL AS archived, s.name, s.provider, s.kind,
            s.amount::float8 AS amount, s.frequency, s.started_on AS "startedOn",
            s.renews_on AS "renewsOn", s.ends_on AS "endsOn", s.notes,
            CASE WHEN m.id IS NOT NULL
                 THEN jsonb_build_object('id', m.id, 'name', m.full_name) END AS payer
       FROM subscriptions s LEFT JOIN family_members m ON m.id = s.payer_id
      WHERE s.family_id = $1 AND ($2::uuid IS NULL OR s.id = $2)
      ORDER BY lower(s.name), s.id`,
    [familyId, id ?? null],
  );
  return rows;
}
