import { z } from 'zod';
import { PASSWORD_MAX } from './password.js';

export const emailSchema = z
  .string('Enter your email address.')
  .trim()
  .toLowerCase()
  .max(254, 'Enter a valid email address.')
  .pipe(z.email('Enter a valid email address.'));
// The length limit stops very long inputs from reaching the slow password hash.
const password = z
  .string('Enter your password.')
  .min(1, 'Enter your password.')
  .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters.`);
const code = z.string('Enter the code.').trim().min(6, 'Enter the full code.').max(40);

export const newUserSchema = z.object({
  email: emailSchema,
  displayName: z.string().trim().min(1, 'Enter a name.').max(100, 'Use at most 100 characters.'),
});
export const loginSchema = z.object({ email: emailSchema, password });
export const codeSchema = z.object({ code });
export const forgotSchema = z.object({ email: emailSchema });
export const resetSchema = z.object({ token: z.string().min(1).max(100), password });
export const changePasswordSchema = z.object({ currentPassword: password, newPassword: password });
export const passwordSchema = z.object({ password });
