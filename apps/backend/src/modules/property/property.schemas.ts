import { z } from 'zod';
import {
  amount,
  date,
  number,
  optional,
  pastDate,
  phone,
  requiredAmount,
  requiredText,
  text,
} from '../../utils/fields.js';
import type { RecordType } from '../../utils/records.js';
import { linkedIds } from '../records/owned-items.routes.js';

const owners = z
  .array(z.object({ memberId: z.uuid(), share: optional(number(0.01, 100)) }))
  .max(20)
  .default([])
  .refine((list) => new Set(list.map(({ memberId }) => memberId)).size === list.length, {
    message: 'Choose each person once.',
  })
  .refine(
    // Three thirds of 33.33 are fine, rounding errors too.
    (list) => list.reduce((sum, { share }) => sum + (share ?? 0), 0) <= 100.001,
    { message: 'The shares add up to more than 100%.' },
  );

export const propertySchema = z
  .object({
    name: requiredText(100, 'Enter a name.'),
    type: z.enum(['house', 'apartment', 'land', 'commercial', 'other']),
    usage: z.enum(['home', 'rented_out', 'rented', 'empty', 'other']),
    address: text(500),
    size: text(60),
    titleNumber: text(60),
    tenure: optional(z.enum(['freehold', 'leasehold'])),
    leaseEndsOn: optional(date),
    purchasedOn: optional(pastDate),
    purchasePrice: amount,
    policyId: optional(z.uuid()),
    rentMonthly: amount,
    rentContact: text(150),
    rentPhone: optional(phone),
    rentStartsOn: optional(date),
    rentEndsOn: optional(date),
    loanLender: text(150),
    loanReference: text(60),
    loanAmount: amount,
    loanMonthly: amount,
    loanStartsOn: optional(date),
    loanEndsOn: optional(date),
    notes: text(2000),
    owners,
    documentIds: linkedIds,
  })
  .refine((v) => !v.rentStartsOn || !v.rentEndsOn || v.rentEndsOn >= v.rentStartsOn, {
    path: ['rentEndsOn'],
    message: 'This is before the start.',
  })
  .refine((v) => !v.loanStartsOn || !v.loanEndsOn || v.loanEndsOn >= v.loanStartsOn, {
    path: ['loanEndsOn'],
    message: 'This is before the start.',
  });
export type PropertyInput = z.infer<typeof propertySchema>;

export const assetSchema = z.object({
  name: requiredText(100, 'Enter a name.'),
  category: z.enum([
    'jewellery',
    'electronics',
    'appliance',
    'furniture',
    'collectible',
    'equipment',
    'other',
  ]),
  brand: text(60),
  model: text(80),
  serialNumber: text(80),
  condition: optional(z.enum(['new', 'good', 'worn', 'broken'])),
  ownerId: optional(z.uuid()),
  propertyId: optional(z.uuid()),
  place: text(150),
  purchasedOn: optional(pastDate),
  purchasePrice: amount,
  seller: text(150),
  warrantyUntil: optional(date),
  warrantyContact: text(200),
  notes: text(2000),
  documentIds: linkedIds,
});
export type AssetInput = z.infer<typeof assetSchema>;

const permission = 'property.view';
const valuations = {
  permission,
  columns: { valuedOn: 'valued_on', amount: 'amount', source: 'source', note: 'note' },
  numeric: ['amount'],
  order: 'valued_on DESC',
  item: z.object({
    valuedOn: pastDate,
    amount: requiredAmount,
    source: text(150),
    note: text(2000),
  }),
} as const;

const maintenance = {
  permission,
  columns: {
    title: 'title',
    doneOn: 'done_on',
    cost: 'cost',
    contractor: 'contractor',
    phone: 'phone',
    note: 'note',
  },
  numeric: ['cost'],
  order: 'done_on DESC',
  item: z.object({
    title: requiredText(150, 'Enter what was done.'),
    doneOn: pastDate,
    cost: amount,
    contractor: text(150),
    phone: optional(phone),
    note: text(2000),
  }),
} as const;

export const PROPERTY_RECORDS = {
  valuations: { ...valuations, table: 'property_valuations', owner: 'property_id' },
  maintenance: { ...maintenance, table: 'property_maintenance', owner: 'property_id' },
  utilities: {
    table: 'property_utilities',
    owner: 'property_id',
    permission,
    columns: {
      kind: 'kind',
      provider: 'provider',
      accountNumber: 'account_number',
      amount: 'amount',
      frequency: 'frequency',
      dueOn: 'due_on',
      note: 'note',
    },
    numeric: ['amount'],
    order: 'kind',
    item: z.object({
      kind: z.enum([
        'electricity',
        'water',
        'gas',
        'internet',
        'sewerage',
        'management',
        'assessment',
        'quit_rent',
        'other',
      ]),
      provider: text(150),
      accountNumber: text(60),
      amount,
      frequency: z.enum(['monthly', 'quarterly', 'half_yearly', 'yearly']),
      dueOn: optional(date),
      note: text(2000),
    }),
  },
} as const satisfies Record<string, RecordType>;

export const ASSET_RECORDS = {
  valuations: { ...valuations, table: 'asset_valuations', owner: 'asset_id' },
  maintenance: { ...maintenance, table: 'asset_maintenance', owner: 'asset_id' },
} as const satisfies Record<string, RecordType>;
