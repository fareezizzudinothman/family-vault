import argon2 from 'argon2';
import { AppError } from '../../utils/app-error.js';

const OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65_536, // KiB
  timeCost: 3,
  parallelism: 1,
} as const;

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
const MIN_DIFFERENT_CHARACTERS = 5;

export const hashPassword = (password: string) => argon2.hash(password, OPTIONS);
export const needsRehash = (hash: string) => argon2.needsRehash(hash, OPTIONS);

let decoy: Promise<string> | undefined;

/**
 * Without a hash (unknown account) it still does the same work, so response time
 * does not reveal which email addresses have accounts.
 */
export async function verifyPassword(hash: string | undefined, password: string): Promise<boolean> {
  if (hash) return argon2.verify(hash, password);
  decoy ??= hashPassword('decoy');
  await argon2.verify(await decoy, password);
  return false;
}

/** `field` is the form field that should show the message. */
export function assertAcceptablePassword(
  password: string,
  account: { email: string; username: string | null },
  field: string,
  min = PASSWORD_MIN,
): void {
  const fail = (message: string) => {
    throw new AppError(400, 'WEAK_PASSWORD', message, { [field]: message });
  };
  if (password.length < min) fail(`Use at least ${min} characters.`);
  if (password.length > PASSWORD_MAX) fail(`Use at most ${PASSWORD_MAX} characters.`);
  if (new Set(password).size < MIN_DIFFERENT_CHARACTERS) fail('Use more different characters.');
  for (const name of [account.email.split('@')[0], account.username]) {
    if (name && name.length >= 3 && password.toLowerCase().includes(name)) {
      fail('Do not use your username or email address in your password.');
    }
  }
}
