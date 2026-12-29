import { z } from 'zod';
import { FILE_TYPES } from '../../services/storage/file-type.js';
import { PASSWORD_MIN } from '../auth/password.js';

/** Parts that can be turned off. Each new module that is optional adds itself here. */
export const MODULES = {
  familyTree: 'Family tree',
  documents: 'Documents',
  gallery: 'Photos and videos',
  children: 'Children',
  insurance: 'Insurance',
  vehicles: 'Vehicles',
  property: 'Property',
  inventory: 'Inventory and warranties',
  finances: 'Finances',
  contacts: 'Contacts',
  emergency: 'Emergency information',
  calendar: 'Calendar',
  reminders: 'Reminders',
  notes: 'Notes',
  subscriptions: 'Subscriptions',
} as const;
export type ModuleName = keyof typeof MODULES;

const isTimezone = (value: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};
const whole = (min: number, max: number) => {
  const message = `Enter a whole number from ${min} to ${max}.`;
  return z.coerce.number(message).int(message).min(min, message).max(max, message);
};

export const settingsSchema = z.strictObject({
  general: z.strictObject({
    appName: z.string().trim().min(1, 'Enter a name.').max(40, 'Use at most 40 characters.'),
    timezone: z.string().max(60).refine(isTimezone, 'Choose a time zone from the list.'),
    dateFormat: z.enum(['auto', 'dmy', 'mdy', 'ymd']),
    currency: z.string().regex(/^[A-Z]{3}$/, 'Use a three-letter code, such as MYR.'),
    theme: z.enum(['system', 'light', 'dark']),
  }),
  modules: z.strictObject({
    familyTree: z.boolean(),
    documents: z.boolean(),
    gallery: z.boolean(),
    children: z.boolean(),
    insurance: z.boolean(),
    vehicles: z.boolean(),
    property: z.boolean(),
    inventory: z.boolean(),
    finances: z.boolean(),
    contacts: z.boolean(),
    emergency: z.boolean(),
    calendar: z.boolean(),
    reminders: z.boolean(),
    notes: z.boolean(),
    subscriptions: z.boolean(),
  }),
  uploads: z.strictObject({
    maxFileSizeMb: whole(1, 2048),
    maxVideoSizeMb: whole(1, 10_240),
    extensions: z
      .array(
        z.enum(Object.keys(FILE_TYPES) as [string, ...string[]], 'One of these is not supported.'),
      )
      .min(1, 'Allow at least one type.')
      .transform((list) => [...new Set(list)].sort()),
  }),
  security: z
    .strictObject({
      sessionIdleMinutes: whole(5, 1440),
      sessionMaxHours: whole(1, 720),
      passwordMin: whole(PASSWORD_MIN, 64),
    })
    .refine((s) => s.sessionIdleMinutes <= s.sessionMaxHours * 60, {
      path: ['sessionIdleMinutes'],
      message: 'This is longer than the longest login time.',
    }),
});
export type Settings = z.infer<typeof settingsSchema>;

export const updateSchema = z.object({
  version: z.number().int().min(1),
  settings: settingsSchema,
});
