import { z } from 'zod';
import {
  amount,
  date,
  number,
  optional,
  pastDate,
  requiredAmount,
  requiredText,
  text,
} from '../../utils/fields.js';
import type { RecordType } from '../../utils/records.js';
import { linkedIds } from '../records/owned-items.routes.js';

export const MONTHS_BETWEEN = { monthly: 1, quarterly: 3, half_yearly: 6, yearly: 12 } as const;

export const savingSchema = z.object({
  name: requiredText(100, 'Enter a name.'),
  kind: z.enum(['savings', 'fixed_deposit', 'investment', 'retirement', 'gold', 'cash', 'other']),
  institution: text(150),
  // Enough to recognise an account. The whole number is never stored.
  lastDigits: optional(
    z
      .string()
      .trim()
      .regex(/^\d{4}$/, 'Enter only the last 4 digits.'),
  ),
  ownerId: optional(z.uuid()),
  grams: optional(number(0, 9_999_999)),
  paidIn: amount,
  maturesOn: optional(date),
  notes: text(2000),
  documentIds: linkedIds,
});
export type SavingInput = z.infer<typeof savingSchema>;

export const loanSchema = z
  .object({
    name: requiredText(100, 'Enter a name.'),
    kind: z.enum(['personal', 'education', 'housing', 'vehicle', 'other']),
    lender: text(150),
    reference: text(60),
    borrowerId: optional(z.uuid()),
    amount,
    monthly: amount,
    interestRate: optional(number(0, 100)),
    startsOn: optional(date),
    endsOn: optional(date),
    notes: text(2000),
    documentIds: linkedIds,
  })
  .refine((v) => !v.startsOn || !v.endsOn || v.endsOn >= v.startsOn, {
    path: ['endsOn'],
    message: 'This is before the start.',
  });
export type LoanInput = z.infer<typeof loanSchema>;

export const commitmentSchema = z.object({
  name: requiredText(100, 'Enter a name.'),
  kind: z.enum([
    'household',
    'school',
    'childcare',
    'support',
    'phone',
    'transport',
    'savings',
    'donation',
    'other',
  ]),
  payee: text(150),
  payerId: optional(z.uuid()),
  amount: requiredAmount,
  frequency: z.enum(['monthly', 'quarterly', 'half_yearly', 'yearly']),
  nextOn: optional(date),
  endsOn: optional(date),
  notes: text(2000),
  documentIds: linkedIds,
});
export type CommitmentInput = z.infer<typeof commitmentSchema>;

const permission = 'finances.view';
const note = text(2000);

export const SAVING_RECORDS = {
  balances: {
    table: 'saving_balances',
    owner: 'saving_id',
    permission,
    columns: { notedOn: 'noted_on', amount: 'amount', note: 'note' },
    numeric: ['amount'],
    order: 'noted_on DESC',
    item: z.object({ notedOn: pastDate, amount: requiredAmount, note }),
  },
} as const satisfies Record<string, RecordType>;

export const LOAN_RECORDS = {
  payments: {
    table: 'loan_payments',
    owner: 'loan_id',
    permission,
    columns: { paidOn: 'paid_on', amount: 'amount', balanceAfter: 'balance_after', note: 'note' },
    numeric: ['amount', 'balanceAfter'],
    order: 'paid_on DESC',
    item: z.object({ paidOn: pastDate, amount: requiredAmount, balanceAfter: amount, note }),
  },
} as const satisfies Record<string, RecordType>;

export const COMMITMENT_RECORDS = {
  payments: {
    table: 'commitment_payments',
    owner: 'commitment_id',
    permission,
    columns: { paidOn: 'paid_on', amount: 'amount', nextOn: 'next_on', note: 'note' },
    numeric: ['amount'],
    order: 'paid_on DESC',
    item: z.object({ paidOn: pastDate, amount: requiredAmount, nextOn: optional(date), note }),
  },
} as const satisfies Record<string, RecordType>;
