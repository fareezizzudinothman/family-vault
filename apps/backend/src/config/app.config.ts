import path from 'node:path';
import { z } from 'zod';
import { loadDatabaseConfig } from '../../../../databases/connection/database.config.js';
import type { DatabaseConfig } from '../../../../databases/connection/database.types.js';
import type { MailConfig } from '../services/mail/mailer.js';
import { isInside } from '../utils/path.js';
import { PASSWORD_MIN } from '../modules/auth/password.js';
import { FRONTEND_ROOT, PROJECT_ROOT } from './paths.js';

export interface AuthConfig {
  /** Public address of the app, used in emailed links. Never taken from a request. */
  appUrl: string;
  secureCookies: boolean;
  sessionIdleMs: number;
  sessionMaxMs: number;
  passwordMin: number;
  encryptionKey: Buffer;
}

export interface AppConfig {
  env: 'development' | 'test' | 'production';
  host: string;
  port: number;
  logLevel: string;
  trustProxyHops: number;
  apiRateLimit: number;
  auth: AuthConfig;
  mail: MailConfig;
  database: DatabaseConfig;
  storage: { root: string; maxFileSize: number };
}

const flag = z.enum(['true', 'false']).default('false');
// `NAME=` in the settings file means "not set".
const optional = z
  .string()
  .optional()
  .transform((value) => value || undefined);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3100),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  API_RATE_LIMIT: z.coerce.number().int().min(1).default(300),
  APP_URL: z.url({ protocol: /^https?$/ }).default('http://localhost:3100'),
  APP_ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i),
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(1).max(1_440).default(30),
  SESSION_MAX_HOURS: z.coerce.number().int().min(1).max(720).default(12),
  MAIL_DRIVER: z.enum(['none', 'outbox', 'smtp']).default('none'),
  MAIL_OUTBOX_DIR: z.string().min(1).default('./outbox'),
  MAIL_FROM: optional,
  SMTP_HOST: optional,
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: flag,
  SMTP_USER: optional,
  SMTP_PASSWORD: optional,
  STORAGE_DRIVER: z.literal('local').default('local'),
  STORAGE_ROOT: z.string().min(1).default('./storage'),
  MAX_FILE_SIZE: z.coerce.number().int().min(1).default(52_428_800),
});

function toMailConfig(v: z.infer<typeof schema>): MailConfig {
  if (v.MAIL_DRIVER === 'none') return { driver: 'none' };
  if (v.MAIL_DRIVER === 'outbox') {
    if (v.NODE_ENV === 'production') {
      throw new Error('MAIL_DRIVER=outbox is for development only');
    }
    return { driver: 'outbox', directory: path.resolve(PROJECT_ROOT, v.MAIL_OUTBOX_DIR) };
  }
  if (!v.SMTP_HOST || !v.MAIL_FROM) {
    throw new Error('MAIL_DRIVER=smtp needs SMTP_HOST and MAIL_FROM');
  }
  return {
    driver: 'smtp',
    from: v.MAIL_FROM,
    host: v.SMTP_HOST,
    port: v.SMTP_PORT,
    secure: v.SMTP_SECURE === 'true',
    user: v.SMTP_USER,
    password: v.SMTP_PASSWORD,
  };
}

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
    auth: {
      appUrl: v.APP_URL.replace(/\/+$/, ''),
      secureCookies: v.NODE_ENV === 'production',
      sessionIdleMs: v.SESSION_IDLE_MINUTES * 60_000,
      sessionMaxMs: v.SESSION_MAX_HOURS * 3_600_000,
      passwordMin: PASSWORD_MIN,
      encryptionKey: Buffer.from(v.APP_ENCRYPTION_KEY, 'hex'),
    },
    mail: toMailConfig(v),
    database: loadDatabaseConfig(env),
    storage: { root: storageRoot, maxFileSize: v.MAX_FILE_SIZE },
  };
}
