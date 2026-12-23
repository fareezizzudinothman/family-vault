import type pg from 'pg';
import { AppError } from '../../utils/app-error.js';
import { sha256 } from '../../utils/crypto.js';
import * as repository from './auth.repository.js';
import type { AttemptOutcome } from './auth.types.js';

const WINDOW_MINUTES = 15;
/** Failures allowed per window: one address on one account, one account, one address. */
const LIMITS = { pair: 5, email: 20, ip: 30 };

/**
 * Limits password and code guessing. Stored in PostgreSQL so a restart does not reset it.
 *
 * The attempt is recorded as failed before the password is checked, so many
 * simultaneous guesses are all counted. Call the returned function when it succeeds.
 */
export async function beginAttempt(
  pool: pg.Pool,
  email: string,
  ip: string,
): Promise<(outcome: AttemptOutcome) => Promise<void>> {
  const emailHash = sha256(email);
  const id = await repository.insertAttempt(pool, emailHash, ip);
  const failures = await repository.countRecentFailures(pool, emailHash, ip, WINDOW_MINUTES);

  if (failures.pair > LIMITS.pair || failures.email > LIMITS.email || failures.ip > LIMITS.ip) {
    // Blocked attempts do not count, otherwise retrying would extend the block forever.
    await repository.setAttemptOutcome(pool, id, 'blocked');
    throw new AppError(
      429,
      'TOO_MANY_ATTEMPTS',
      `Too many attempts. Please wait ${WINDOW_MINUTES} minutes and try again.`,
    );
  }
  return (outcome) => repository.setAttemptOutcome(pool, id, outcome);
}
