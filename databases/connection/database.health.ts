import type pg from 'pg';
import type { DatabaseHealth } from './database.types.js';

/** Never throws. `reason` is for server logs only, not for API responses. */
export async function checkDatabaseHealth(pool: pg.Pool): Promise<DatabaseHealth> {
  const startedAt = performance.now();
  try {
    await pool.query('SELECT 1');
    return { status: 'up', latencyMs: Math.round(performance.now() - startedAt) };
  } catch (error) {
    // A refused connection to several addresses is an AggregateError with an empty message.
    const { code, message } = error as Error & { code?: string };
    return { status: 'down', reason: message || code || 'unknown error' };
  }
}
