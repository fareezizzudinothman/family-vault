import { z } from 'zod';
import type { DatabaseConfig } from './database.types.js';

const schema = z.object({
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_SSL: z.enum(['true', 'false']).default('false'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(100).default(5_000),
  DB_IDLE_TIMEOUT_MS: z.coerce.number().int().min(0).default(30_000),
  DB_QUERY_TIMEOUT_MS: z.coerce.number().int().min(100).default(15_000),
});

/** Reads and validates DB_* variables. Error text names variables, never their values. */
export function loadDatabaseConfig(env: NodeJS.ProcessEnv): DatabaseConfig {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))];
    throw new Error(`Invalid or missing database settings: ${names.join(', ')}`);
  }
  const v = parsed.data;
  return {
    host: v.DB_HOST,
    port: v.DB_PORT,
    database: v.DB_NAME,
    user: v.DB_USER,
    password: v.DB_PASSWORD,
    ssl: v.DB_SSL === 'true',
    poolMax: v.DB_POOL_MAX,
    connectTimeoutMs: v.DB_CONNECT_TIMEOUT_MS,
    idleTimeoutMs: v.DB_IDLE_TIMEOUT_MS,
    queryTimeoutMs: v.DB_QUERY_TIMEOUT_MS,
  };
}
