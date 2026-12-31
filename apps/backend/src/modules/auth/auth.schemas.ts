import { z } from 'zod';
import { PASSWORD_MAX } from './password.js';

export const emailSchema = z
  .string('Enter your email address.')
  .trim()
  .toLowerCase()
  .max(254, 'Enter a valid email address.')
  .pipe(z.email('Enter a valid email address.'));
export const usernameSchema = z
  .string('Choose a username.')
  .trim()
  .toLowerCase()
  .min(3, 'Use at least 3 characters.')
  .max(30, 'Use at most 30 characters.')
  .regex(
    /^[a-z0-9][a-z0-9._-]*$/,
    'Use letters, numbers, dots, - and _. Start with a letter or number.',
  );
/** A username or an email address. */
const login = z
  .string('Enter your username or email.')
  .trim()
  .toLowerCase()
  .min(1, 'Enter your username or email.')
  .max(254, 'Enter your username or email.');
// The length limit stops very long inputs from reaching the slow password hash.
const password = z
  .string('Enter your password.')
  .min(1, 'Enter your password.')
  .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters.`);
const code = z.string('Enter the code.').trim().min(6, 'Enter the full code.').max(40);

export const newUserSchema = z.object({
  email: emailSchema,
  username: usernameSchema,
  displayName: z.string().trim().min(1, 'Enter a name.').max(100, 'Use at most 100 characters.'),
});
export const loginSchema = z.object({ login, password });
export const codeSchema = z.object({ code });
export const forgotSchema = z.object({ login });
export const resetSchema = z.object({ token: z.string().min(1).max(100), password });
export const changePasswordSchema = z.object({ currentPassword: password, newPassword: password });
export const changeUsernameSchema = z.object({ username: usernameSchema });
export const passwordSchema = z.object({ password });
