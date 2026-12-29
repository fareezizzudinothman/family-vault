import type pg from 'pg';
import type { CommitmentInput, LoanInput, SavingInput } from './finances.schemas.js';

type Db = pg.Pool | pg.PoolClient;
interface Item {
  id: string;
  version: number;
  archived: boolean;
}
type Named = { id: string; name: string } | null;

export type Saving = Item &
  Omit<SavingInput, 'documentIds' | 'ownerId'> & {
    owner: Named;
    /** The newest balance, or else what was paid in. */
    value: number | null;
    valuedOn: string | null;
  };
export type LoanRow = Item &
  Omit<LoanInput, 'documentIds' | 'borrowerId'> & {
    borrower: Named;
    balance: number | null;
    balanceOn: string | null;
    paid: number;
  };
export type CommitmentRow = Item &
  Omit<CommitmentInput, 'documentIds' | 'payerId'> & {
    payer: Named;
    /** From the newest payment, or else `nextOn`. */
    dueOn: string | null;
  };

export const SAVING_COLUMNS = {
  name: 'name',
  kind: 'kind',
  institution: 'institution',
  lastDigits: 'last_digits',
  ownerId: 'owner_id',
  grams: 'grams',
  paidIn: 'paid_in',
  maturesOn: 'matures_on',
  notes: 'notes',
} as const satisfies Partial<Record<keyof SavingInput, string>>;

export const LOAN_COLUMNS = {
  name: 'name',
  kind: 'kind',
  lender: 'lender',
  reference: 'reference',
  borrowerId: 'borrower_id',
  amount: 'amount',
  monthly: 'monthly',
  interestRate: 'interest_rate',
  startsOn: 'starts_on',
  endsOn: 'ends_on',
  notes: 'notes',
} as const satisfies Partial<Record<keyof LoanInput, string>>;

export const COMMITMENT_COLUMNS = {
  name: 'name',
  kind: 'kind',
  payee: 'payee',
  payerId: 'payer_id',
  amount: 'amount',
  frequency: 'frequency',
  nextOn: 'next_on',
  endsOn: 'ends_on',
  notes: 'notes',
} as const satisfies Partial<Record<keyof CommitmentInput, string>>;

const COMMON = 't.id, t.version, t.archived_at IS NOT NULL AS archived, t.name, t.kind, t.notes';
const person = (name: string) =>
  `CASE WHEN m.id IS NOT NULL
        THEN jsonb_build_object('id', m.id, 'name', m.full_name) END AS ${name}`;
/** $1 is the family, and $2 one id or null for all. */
const CHOSEN = `
   WHERE t.family_id = $1 AND ($2::uuid IS NULL OR t.id = $2)
   ORDER BY lower(t.name), t.id`;

const SAVINGS = `
  SELECT ${COMMON}, t.institution, t.last_digits AS "lastDigits", t.grams::float8 AS grams,
         t.paid_in::float8 AS "paidIn", t.matures_on AS "maturesOn", ${person('owner')},
         coalesce(b.amount, t.paid_in)::float8 AS value, b.noted_on AS "valuedOn"
    FROM savings t
    LEFT JOIN family_members m ON m.id = t.owner_id
    LEFT JOIN LATERAL (
          SELECT amount, noted_on FROM saving_balances WHERE saving_id = t.id
           ORDER BY noted_on DESC, created_at DESC LIMIT 1) b ON true ${CHOSEN}`;
const LOANS = `
  SELECT ${COMMON}, t.lender, t.reference, t.amount::float8 AS amount,
         t.monthly::float8 AS monthly, t.interest_rate::float8 AS "interestRate",
         t.starts_on AS "startsOn", t.ends_on AS "endsOn", ${person('borrower')},
         b.balance_after::float8 AS balance, b.paid_on AS "balanceOn",
         (SELECT coalesce(sum(amount), 0)::float8 FROM loan_payments WHERE loan_id = t.id) AS paid
    FROM loans t
    LEFT JOIN family_members m ON m.id = t.borrower_id
    LEFT JOIN LATERAL (
          SELECT balance_after, paid_on FROM loan_payments
           WHERE loan_id = t.id AND balance_after IS NOT NULL
           ORDER BY paid_on DESC, created_at DESC LIMIT 1) b ON true ${CHOSEN}`;
const COMMITMENTS = `
  SELECT ${COMMON}, t.payee, t.amount::float8 AS amount, t.frequency, t.next_on AS "nextOn",
         t.ends_on AS "endsOn", ${person('payer')},
         CASE WHEN p.id IS NULL THEN t.next_on ELSE p.next_on END AS "dueOn"
    FROM commitments t
    LEFT JOIN family_members m ON m.id = t.payer_id
    LEFT JOIN LATERAL (
          SELECT id, next_on FROM commitment_payments WHERE commitment_id = t.id
           ORDER BY paid_on DESC, created_at DESC LIMIT 1) p ON true ${CHOSEN}`;

export async function findSavings(db: Db, familyId: string, id?: string): Promise<Saving[]> {
  return (await db.query<Saving>(SAVINGS, [familyId, id ?? null])).rows;
}
export async function findLoans(db: Db, familyId: string, id?: string): Promise<LoanRow[]> {
  return (await db.query<LoanRow>(LOANS, [familyId, id ?? null])).rows;
}
export async function findCommitments(
  db: Db,
  familyId: string,
  id?: string,
): Promise<CommitmentRow[]> {
  return (await db.query<CommitmentRow>(COMMITMENTS, [familyId, id ?? null])).rows;
}
