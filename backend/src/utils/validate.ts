import type { z } from 'zod';
import { AppError } from './app-error.js';

/** Returns validated input or throws a 400 with one message per field. */
export function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;
  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const name = issue.path.join('.');
    if (name) fields[name] ??= issue.message;
  }
  throw new AppError(400, 'VALIDATION_FAILED', 'Please check the highlighted fields.', fields);
}
