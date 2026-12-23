import path from 'node:path';
import { z } from 'zod';
import { loadDatabaseConfig } from '../../../databases/connection/database.config.js';
import type { DatabaseConfig } from '../../../databases/connection/database.types.js';
import { isInside } from '../utils/path.js';
import { FRONTEND_ROOT, PROJECT_ROOT } from './paths.js';

export interface AppConfig {
  env: 'development' | 'test' | 'production';
  host: string;
  port: number;
  logLevel: string;
  trustProxyHops: number;
  apiRateLimit: number;
  database: DatabaseConfig;
  storage: { root: string; maxFileSize: number };
}

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3100),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  API_RATE_LIMIT: z.coerce.number().int().min(1).default(300),
  STORAGE_DRIVER: z.literal('local').default('local'),
  STORAGE_ROOT: z.string().min(1).default('./storage'),
  MAX_FILE_SIZE: z.coerce.number().int().min(1).default(52_428_800),
});

/** Validates the environment once, at startup. Errors name variables, never values. */
export function loadAppConfig(env: NodeJS.ProcessEnv): AppConfig {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))];
    throw new Error(`Invalid application settings: ${names.join(', ')}`);
  }
  const v = parsed.data;

  const storageRoot = path.resolve(PROJECT_ROOT, v.STORAGE_ROOT);
  if (isInside(FRONTEND_ROOT, storageRoot) || isInside(storageRoot, FRONTEND_ROOT)) {
    throw new Error('STORAGE_ROOT must not overlap the public frontend directory');
  }

  return {
    env: v.NODE_ENV,
    host: v.HOST,
    port: v.PORT,
    logLevel: v.LOG_LEVEL,
    trustProxyHops: v.TRUST_PROXY_HOPS,
    apiRateLimit: v.API_RATE_LIMIT,
    database: loadDatabaseConfig(env),
    storage: { root: storageRoot, maxFileSize: v.MAX_FILE_SIZE },
  };
}
