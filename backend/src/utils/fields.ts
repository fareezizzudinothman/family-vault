import { z } from 'zod';

/** Optional text: empty input is stored as "unknown" (null). */
export const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .transform((value) => value || null)
    .nullable()
    .default(null);
export const requiredText = (max: number, message: string) =>
  z.string(message).trim().min(1, message).max(max, `Use at most ${max} characters.`);
export const phone = z
  .string('Enter a phone number.')
  .trim()
  .regex(/^\+?[\d\s()./-]{3,29}$/, 'Enter a valid phone number.');
const emptyToNull = (value: unknown) => (value === '' ? null : value);

// One day of tolerance: it may already be tomorrow where the user is.
const notInFuture = (value: string) => new Date(value).getTime() < Date.now() + 86_400_000;
export const date = z.iso
  .date('Enter a valid date.')
  .refine((v) => v >= '1800-01-01', 'Enter a valid date.');
export const pastDate = date.refine(notInFuture, 'This date is in the future.');
export const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(emptyToNull, schema.nullable().default(null));
