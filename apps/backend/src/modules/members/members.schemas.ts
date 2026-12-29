import { z } from 'zod';
import { date, optional, pastDate, phone, requiredText, text } from '../../utils/fields.js';
import type { Permission } from '../users/permissions.js';

export const memberSchema = z
  .object({
    fullName: requiredText(150, 'Enter the full name.'),
    nickname: text(60),
    dateOfBirth: optional(pastDate),
    dateOfDeath: optional(pastDate),
    gender: optional(z.enum(['male', 'female'])),
    nationality: text(60),
    birthplace: text(120),
    occupation: text(120),
    email: optional(z.email('Enter a valid email address.').max(254)),
    bloodGroup: optional(z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])),
    notes: text(2000),
    userId: optional(z.uuid()),
  })
  .refine((m) => !m.dateOfBirth || !m.dateOfDeath || m.dateOfDeath >= m.dateOfBirth, {
    path: ['dateOfDeath'],
    message: 'This is before the date of birth.',
  });
export type MemberInput = z.infer<typeof memberSchema>;

export const versionSchema = z.object({ version: z.number().int().min(1) });

/**
 * Details a member can have several of. Each is saved as a whole list. The keys are used
 * in the address and the columns map to the table, so nothing here comes from user input.
 */
export const LISTS = {
  phones: {
    table: 'member_phones',
    permission: 'members.manage',
    columns: { label: 'label', number: 'number' },
    item: z.object({ label: requiredText(40, 'Enter a label.'), number: phone }),
  },
  addresses: {
    table: 'member_addresses',
    permission: 'members.manage',
    columns: {
      label: 'label',
      street: 'street',
      postcode: 'postcode',
      city: 'city',
      state: 'state',
      country: 'country',
    },
    item: z.object({
      label: requiredText(40, 'Enter a label.'),
      street: requiredText(250, 'Enter the street address.'),
      postcode: text(20),
      city: text(100),
      state: text(100),
      country: text(60),
    }),
  },
  emergencyContacts: {
    table: 'member_emergency_contacts',
    permission: 'members.manage',
    columns: { name: 'name', relationship: 'relationship', phone: 'phone' },
    item: z.object({
      name: requiredText(150, 'Enter a name.'),
      relationship: text(60),
      phone,
    }),
  },
  identifications: {
    table: 'member_identifications',
    permission: 'members.identity',
    columns: { type: 'type', number: 'number', country: 'country', expiresOn: 'expires_on' },
    item: z.object({
      type: z.enum(['national_id', 'passport', 'birth_certificate', 'driving_licence', 'other']),
      number: requiredText(60, 'Enter the number.'),
      country: text(60),
      expiresOn: optional(date),
    }),
  },
} as const satisfies Record<
  string,
  {
    table: string;
    permission: Permission;
    columns: Record<string, string>;
    item: z.ZodType<Record<string, unknown>>;
  }
>;
export type ListName = keyof typeof LISTS;
export const LIST_NAMES = Object.keys(LISTS) as ListName[];
export const listSchema = (name: ListName) =>
  versionSchema.extend({
    items: z
      .array(LISTS[name].item as z.ZodType<Record<string, unknown>>)
      .max(20, 'Use at most 20.'),
  });

export const relationshipSchema = z.object({
  type: z.enum(['parent', 'child', 'spouse']),
  relatedId: z.uuid('Choose a person.'),
});
export type RelationshipInput = z.infer<typeof relationshipSchema>;

export const eventSchema = z.object({
  happenedOn: pastDate,
  title: requiredText(150, 'Enter a title.'),
  description: text(2000),
});
export type EventInput = z.infer<typeof eventSchema>;
