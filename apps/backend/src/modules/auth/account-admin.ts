import type pg from 'pg';
import { withTransaction } from '../../../../../databases/connection/database.pool.js';
import { AppError } from '../../utils/app-error.js';
import { validate } from '../../utils/validate.js';
import { recordAudit } from '../audit/audit.repository.js';
import { insertFamily } from '../users/users.repository.js';
import * as repository from './auth.repository.js';
import { newUserSchema } from './auth.schemas.js';
import { assertAcceptablePassword, hashPassword } from './password.js';

/**
 * Creates a new family and its first administrator. Used by the server's command line and
 * not reachable over HTTP; everyone else joins through an invitation.
 */
export async function createAccount(
  pool: pg.Pool,
  input: {
    email: string;
    username: string;
    displayName: string;
    password: string;
    familyName?: string;
  },
): Promise<string> {
  const { email, username, displayName } = validate(newUserSchema, input);
  assertAcceptablePassword(input.password, { email, username }, 'password');
  const passwordHash = await hashPassword(input.password);
  const familyName = input.familyName?.trim() || 'My Family';
  return withTransaction(pool, async (db) => {
    const familyId = await insertFamily(db, familyName);
    const id = await repository.insertUser(db, {
      email,
      username,
      displayName,
      passwordHash,
      familyId,
      role: 'super_admin',
    });
    if (!id) {
      throw new AppError(409, 'IN_USE', 'An account with this email or username already exists.');
    }
    await recordAudit(db, { familyId, actorId: id, action: 'family.created' });
    return id;
  });
}

/** For a forgotten password without email, or a lost phone. Logs the account out everywhere. */
export async function recoverAccount(
  pool: pg.Pool,
  input: { login: string; password: string; disableMfa: boolean },
): Promise<void> {
  const user = await repository.findUserByLogin(pool, input.login.trim().toLowerCase());
  if (!user) throw new AppError(404, 'NOT_FOUND', 'No account has this username or email.');
  assertAcceptablePassword(input.password, user, 'password');
  const passwordHash = await hashPassword(input.password);
  await withTransaction(pool, async (db) => {
    await repository.setPasswordHash(db, user.id, passwordHash);
    await repository.invalidateResetTokens(db, user.id);
    await repository.deleteUserSessions(db, user.id);
    if (input.disableMfa) await repository.deleteMfa(db, user.id);
    await recordAudit(db, {
      familyId: user.familyId,
      actorId: null,
      action: 'auth.recovered_on_server',
      target: { type: 'user', id: user.id },
      details: { twoStepRemoved: input.disableMfa },
    });
  });
}
