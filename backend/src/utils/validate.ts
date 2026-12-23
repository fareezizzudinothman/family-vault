import type { Request } from 'express';
import { z } from 'zod';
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

const uuid = z.uuid();

/** The `:id` in the address. Anything that is not a UUID cannot exist, so it is a 404. */
export function idParam(req: Request, name = 'id'): string {
  const parsed = uuid.safeParse(req.params[name]);
  if (!parsed.success) throw new AppError(404, 'NOT_FOUND', 'Not found.');
  return parsed.data;
}
