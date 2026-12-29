import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type pg from 'pg';
import { loadDatabaseConfig } from '../../../databases/connection/database.config.js';
import { createDatabasePool } from '../../../databases/connection/database.pool.js';
import type { DatabaseConfig } from '../../../databases/connection/database.types.js';
import { createApp } from '../../backend/src/app.js';
import { LocalStorageService } from '../../backend/src/services/storage/local-storage.service.js';
import {
  defaultSettings,
  SettingsService,
} from '../../backend/src/modules/settings/settings.service.js';
import type { MailMessage } from '../../backend/src/services/mail/mailer.js';
import { createLogger } from '../../backend/src/utils/logger.js';

export async function createTestApp(
  overrides: {
    database?: Partial<DatabaseConfig>;
    storageRoot?: string;
    secureCookies?: boolean;
    mailEnabled?: boolean;
    apiRateLimit?: number;
  } = {},
) {
  const directory = await mkdtemp(path.join(tmpdir(), 'family-vault-test-'));
  const logs: string[] = [];
  const logger = createLogger('info', { write: (line: string) => void logs.push(line) });
  const pool: pg.Pool = createDatabasePool(
    { ...loadDatabaseConfig(process.env), ...overrides.database },
    () => undefined,
  );
  const storage = new LocalStorageService(overrides.storageRoot ?? directory);
  if (!overrides.storageRoot) await storage.ensureStructure();
  const mails: MailMessage[] = [];
  const auth = {
    appUrl: 'https://vault.example',
    secureCookies: overrides.secureCookies ?? false,
    sessionIdleMs: 30 * 60_000,
    sessionMaxMs: 12 * 3_600_000,
    passwordMin: 12,
    encryptionKey: Buffer.alloc(32, 7),
  };
  const defaults = defaultSettings({
    auth,
    storage: { root: directory, maxFileSize: 1024 * 1024 },
  });
  const settings = new SettingsService(pool, storage, defaults, logger);
  const app = createApp({
    settings,
    config: {
      trustProxyHops: 0,
      apiRateLimit: overrides.apiRateLimit ?? 1_000,
      auth,
    },
    mailer: {
      enabled: overrides.mailEnabled ?? true,
      send: (message) => {
        mails.push(message);
        return Promise.resolve();
      },
    },
    logger,
    pool,
    storage,
  });
  return {
    app,
    logs,
    storageRoot: directory,
    storage,
    settings,
    mails,
    pool,
    close: async () => {
      await pool.end();
      await rm(directory, { recursive: true, force: true });
    },
  };
}
