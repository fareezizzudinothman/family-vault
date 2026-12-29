import { z } from 'zod';
import { optional, pastDate, phone, requiredText, text } from '../../utils/fields.js';
import type { RecordType } from '../../utils/records.js';
import { linkedIds } from '../records/owned-items.routes.js';

export const emergencySchema = z.object({
  memberId: z.uuid('Choose a person.'),
  hospital: text(150),
  hospitalPhone: optional(phone),
  doctor: text(150),
  doctorPhone: optional(phone),
  cardProvider: text(150),
  cardNumber: text(60),
  instructions: text(4000),
  checkedOn: pastDate,
  documentIds: linkedIds,
});
export type EmergencyInput = z.infer<typeof emergencySchema>;

const about = { owner: 'profile_id', permission: 'emergency.view' } as const;
const note = text(2000);

export const EMERGENCY_RECORDS = {
  conditions: {
    ...about,
    table: 'emergency_conditions',
    columns: { name: 'name', since: 'since', note: 'note' },
    order: 'lower(name)',
    item: z.object({
      name: requiredText(150, 'Enter the condition.'),
      since: optional(pastDate),
      note,
    }),
  },
  allergies: {
    ...about,
    table: 'emergency_allergies',
    columns: { allergen: 'allergen', severity: 'severity', reaction: 'reaction', note: 'note' },
    // The most dangerous first.
    order: `array_position(ARRAY['severe', 'moderate', 'mild'], severity), lower(allergen)`,
    item: z.object({
      allergen: requiredText(150, 'Enter what causes it.'),
      severity: optional(z.enum(['mild', 'moderate', 'severe'])),
      reaction: text(500),
      note,
    }),
  },
  medications: {
    ...about,
    table: 'emergency_medications',
    columns: { name: 'name', dosage: 'dosage', note: 'note' },
    order: 'lower(name)',
    item: z.object({
      name: requiredText(150, 'Enter the medicine.'),
      dosage: text(200),
      note,
    }),
  },
} as const satisfies Record<string, RecordType>;
