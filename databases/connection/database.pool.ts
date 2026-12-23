import pg from 'pg';
import type { DatabaseConfig } from './database.types.js';

// Dates such as birthdays have no time zone. As JavaScript dates they could shift by a day.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

/**
 * The application's single connection pool. Always pass user input through the
 * `values` array of `pool.query(text, values)`, never by building SQL strings.
 */
export function createDatabasePool(
  config: DatabaseConfig,
  onError: (error: Error) => void,
): pg.Pool {
  const pool = new pg.Pool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    ssl: config.ssl ? { rejectUnauthorized: true } : false,
    max: config.poolMax,
    connectionTimeoutMillis: config.connectTimeoutMs,
    idleTimeoutMillis: config.idleTimeoutMs,
    // The server cancels a slow query; the client limit covers an unresponsive server.
    statement_timeout: config.queryTimeoutMs,
    query_timeout: config.queryTimeoutMs + 1_000,
    // Lets queries name tables without repeating the schema.
    options: `-c search_path=${config.schema}`,
    application_name: 'family-vault',
  });
  // Without a listener, losing an idle connection would crash the process.
  pool.on('error', onError);
  return pool;
}

/** Runs `work` in one transaction: commits on success, rolls back on any error. */
export async function withTransaction<T>(
  pool: pg.Pool,
  work: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let broken: Error | undefined;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: Error) => {
      broken = rollbackError;
    });
    throw error;
  } finally {
    // A connection that could not roll back is destroyed, not reused.
    client.release(broken);
  }
}
