import { z } from 'zod';
import {
  amount,
  date,
  number,
  optional,
  pastDate,
  phone,
  requiredText,
  text,
} from '../../utils/fields.js';
import type { RecordType } from '../../utils/records.js';

const kilometres = optional(number(0, 9_999_999).int('Enter a whole number.'));

export const vehicleSchema = z
  .object({
    // One way of writing it, so the same plate is recognised.
    registrationNumber: requiredText(20, 'Enter the registration number.').transform((value) =>
      value.toUpperCase().replace(/\s+/g, ' '),
    ),
    type: z.enum(['car', 'motorcycle', 'van', 'truck', 'bicycle', 'other']),
    brand: requiredText(60, 'Enter the brand.'),
    model: text(80),
    year: optional(number(1900, 2100).int('Enter a whole number.')),
    colour: text(40),
    chassisNumber: text(40),
    engineNumber: text(40),
    ownerId: optional(z.uuid()),
    purchasedOn: optional(pastDate),
    purchasePrice: amount,
    mileage: kilometres,
    nextServiceOn: optional(date),
    nextServiceMileage: kilometres,
    policyId: optional(z.uuid()),
    loanLender: text(150),
    loanReference: text(60),
    loanAmount: amount,
    loanMonthly: amount,
    loanStartsOn: optional(date),
    loanEndsOn: optional(date),
    notes: text(2000),
    documentIds: z
      .array(z.uuid())
      .max(50)
      .default([])
      .transform((list) => [...new Set(list)]),
  })
  .refine((v) => !v.loanStartsOn || !v.loanEndsOn || v.loanEndsOn >= v.loanStartsOn, {
    path: ['loanEndsOn'],
    message: 'This is before the start.',
  });
export type VehicleInput = z.infer<typeof vehicleSchema>;
export const versionSchema = z.object({ version: z.number().int().min(1) });

const owner = 'vehicle_id';
const permission = 'vehicles.view';

export const RECORD_TYPES = {
  maintenance: {
    table: 'vehicle_maintenance',
    owner,
    permission,
    columns: {
      kind: 'kind',
      title: 'title',
      doneOn: 'done_on',
      mileage: 'mileage',
      cost: 'cost',
      workshop: 'workshop',
      nextOn: 'next_on',
      nextMileage: 'next_mileage',
      note: 'note',
    },
    numeric: ['cost'],
    order: 'done_on DESC',
    item: z
      .object({
        kind: z.enum(['service', 'repair', 'tyres', 'inspection', 'other']),
        title: requiredText(150, 'Enter what was done.'),
        doneOn: pastDate,
        mileage: kilometres,
        cost: amount,
        workshop: text(150),
        nextOn: optional(date),
        nextMileage: kilometres,
        note: text(2000),
      })
      .refine((v) => v.kind === 'service' || v.nextOn === null, {
        path: ['nextOn'],
        message: 'Only a service has a next service.',
      })
      .refine((v) => v.kind === 'service' || v.nextMileage === null, {
        path: ['nextMileage'],
        message: 'Only a service has a next service.',
      }),
  },
  tax: {
    table: 'vehicle_road_tax',
    owner,
    permission,
    columns: {
      expiresOn: 'expires_on',
      paidOn: 'paid_on',
      amount: 'amount',
      reference: 'reference',
      note: 'note',
    },
    numeric: ['amount'],
    order: 'expires_on DESC',
    item: z.object({
      expiresOn: date,
      paidOn: optional(pastDate),
      amount,
      reference: text(60),
      note: text(2000),
    }),
  },
  workshops: {
    table: 'vehicle_workshops',
    owner,
    permission,
    columns: { name: 'name', phone: 'phone', address: 'address', note: 'note' },
    order: 'lower(name)',
    item: z.object({
      name: requiredText(150, 'Enter the name of the workshop.'),
      phone: optional(phone),
      address: text(300),
      note: text(2000),
    }),
  },
} as const satisfies Record<string, RecordType>;
export type RecordTypeName = keyof typeof RECORD_TYPES;
export const RECORD_TYPE_NAMES = Object.keys(RECORD_TYPES) as RecordTypeName[];
