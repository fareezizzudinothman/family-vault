import { z } from 'zod';
import { SECTIONS } from '../calendar/dates.service.js';

export const reminderSettingsSchema = z.object({
  email: z.enum(['off', 'daily', 'weekly']),
  leadDays: z.coerce.number().int().min(1).max(90),
  muted: z.array(z.enum(SECTIONS)).transform((list) => [...new Set(list)]),
});
export type ReminderSettings = z.infer<typeof reminderSettingsSchema>;

export const hideSchema = z.object({
  items: z
    .array(z.string().regex(/^[\da-f]{64}$/))
    .min(1)
    .max(1000),
});
