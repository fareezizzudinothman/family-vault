import { z } from 'zod';
import {
  amount,
  date,
  optional,
  pastDate,
  phone,
  requiredAmount,
  requiredText,
  text,
} from '../../utils/fields.js';
import type { RecordType } from '../../utils/records.js';

export const CATEGORIES = [
  'life',
  'medical',
  'critical_illness',
  'accident',
  'education',
  'vehicle',
  'home',
  'travel',
  'other',
] as const;
/** How many premiums there are in a year. A single premium is not a yearly cost. */
export const PAYMENTS_PER_YEAR = {
  monthly: 12,
  quarterly: 4,
  half_yearly: 2,
  yearly: 1,
  single: 0,
} as const;

const ids = z
  .array(z.uuid())
  .max(50)
  .default([])
  .transform((list) => [...new Set(list)]);

export const policySchema = z
  .object({
    category: z.enum(CATEGORIES),
    provider: requiredText(150, 'Enter the insurance company.'),
    plan: text(150),
    policyNumber: text(60),
    holderId: optional(z.uuid()),
    coverageAmount: amount,
    premiumAmount: amount,
    frequency: z.enum(['monthly', 'quarterly', 'half_yearly', 'yearly', 'single']),
    startsOn: optional(date),
    expiresOn: optional(date),
    renewsOn: optional(date),
    agentName: text(150),
    agentPhone: optional(phone),
    agentEmail: optional(z.email('Enter a valid email address.').max(254)),
    notes: text(2000),
    insuredIds: ids,
    documentIds: ids,
  })
  .refine((v) => !v.startsOn || !v.expiresOn || v.expiresOn >= v.startsOn, {
    path: ['expiresOn'],
    message: 'This is before the start.',
  });
export type PolicyInput = z.infer<typeof policySchema>;
export const versionSchema = z.object({ version: z.number().int().min(1) });

export const RECORD_TYPES = {
  claims: {
    table: 'insurance_claims',
    owner: 'policy_id',
    permission: 'insurance.view',
    columns: {
      title: 'title',
      status: 'status',
      claimedOn: 'claimed_on',
      amount: 'amount',
      paidAmount: 'paid_amount',
      reference: 'reference',
      note: 'note',
    },
    numeric: ['amount', 'paidAmount'],
    order: 'claimed_on DESC',
    item: z.object({
      title: requiredText(150, 'Enter what the claim is for.'),
      status: z.enum(['submitted', 'approved', 'paid', 'rejected']),
      claimedOn: pastDate,
      amount,
      paidAmount: amount,
      reference: text(60),
      note: text(2000),
    }),
  },
  payments: {
    table: 'insurance_payments',
    owner: 'policy_id',
    permission: 'insurance.view',
    columns: { paidOn: 'paid_on', amount: 'amount', reference: 'reference', note: 'note' },
    numeric: ['amount'],
    order: 'paid_on DESC',
    item: z.object({
      paidOn: pastDate,
      amount: requiredAmount,
      reference: text(60),
      note: text(2000),
    }),
  },
} as const satisfies Record<string, RecordType>;
export type RecordTypeName = keyof typeof RECORD_TYPES;
export const RECORD_TYPE_NAMES = Object.keys(RECORD_TYPES) as RecordTypeName[];
