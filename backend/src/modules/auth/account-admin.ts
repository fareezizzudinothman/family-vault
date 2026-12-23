import type pg from 'pg';
import { withTransaction } from '../../../../databases/connection/database.pool.js';
import { AppError } from '../../utils/app-error.js';
import { validate } from '../../utils/validate.js';
import * as repository from './auth.repository.js';
import { newUserSchema } from './auth.schemas.js';
import { assertAcceptablePassword, hashPassword } from './password.js';

/** Account actions for the server's command line. Not reachable over HTTP. */
export async function createAccount(
  pool: pg.Pool,
  input: { email: string; displayName: string; password: string },
): Promise<string> {
  const { email, displayName } = validate(newUserSchema, input);
  assertAcceptablePassword(input.password, email, 'password');
  const passwordHash = await hashPassword(input.password);
  const id = await repository.insertUser(pool, { email, displayName, passwordHash });
  if (!id) throw new AppError(409, 'EMAIL_IN_USE', 'An account with this email already exists.');
  return id;
}

/** For a forgotten password without email, or a lost phone. Logs the account out everywhere. */
export async function recoverAccount(
  pool: pg.Pool,
  input: { email: string; password: string; disableMfa: boolean },
): Promise<void> {
  const user = await repository.findUserByEmail(pool, input.email.trim().toLowerCase());
  if (!user) throw new AppError(404, 'NOT_FOUND', 'No account has this email.');
  assertAcceptablePassword(input.password, user.email, 'password');
  const passwordHash = await hashPassword(input.password);
  await withTransaction(pool, async (db) => {
    await repository.setPasswordHash(db, user.id, passwordHash);
    await repository.invalidateResetTokens(db, user.id);
    await repository.deleteUserSessions(db, user.id);
    if (input.disableMfa) await repository.deleteMfa(db, user.id);
  });
}
