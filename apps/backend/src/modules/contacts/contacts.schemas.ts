import { z } from 'zod';
import { optional, phone, requiredText, text } from '../../utils/fields.js';
import { linkedIds } from '../records/owned-items.routes.js';

export const CONTACT_KINDS = [
  'relative',
  'friend',
  'emergency',
  'doctor',
  'hospital',
  'school',
  'teacher',
  'insurance_agent',
  'bank',
  'lawyer',
  'property_agent',
  'workshop',
  'service',
  'other',
] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];

export const contactSchema = z.object({
  name: requiredText(150, 'Enter a name.'),
  kind: z.enum(CONTACT_KINDS),
  organisation: text(150),
  phone: optional(phone),
  otherPhone: optional(phone),
  // WhatsApp finds a number only with its country code.
  whatsapp: optional(
    phone.refine((value) => value.startsWith('+'), 'Start with + and the country code.'),
  ),
  email: optional(z.email('Enter a valid email address.').max(254)),
  address: text(300),
  notes: text(2000),
  documentIds: linkedIds,
});
export type ContactInput = z.infer<typeof contactSchema>;
export const favouriteSchema = z.object({ favourite: z.boolean() });
