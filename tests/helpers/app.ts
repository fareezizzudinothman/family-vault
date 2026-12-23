import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type pg from 'pg';
import { loadDatabaseConfig } from '../../databases/connection/database.config.js';
import { createDatabasePool } from '../../databases/connection/database.pool.js';
import type { DatabaseConfig } from '../../databases/connection/database.types.js';
import { createApp } from '../../backend/src/app.js';
import { LocalStorageService } from '../../backend/src/services/storage/local-storage.service.js';
import { createLogger } from '../../backend/src/utils/logger.js';

export async function createTestApp(
  overrides: {
    database?: Partial<DatabaseConfig>;
    storageRoot?: string;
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
  const app = createApp({
    config: { trustProxyHops: 0, apiRateLimit: overrides.apiRateLimit ?? 1_000 },
    logger,
    pool,
    storage: new LocalStorageService(overrides.storageRoot ?? directory),
  });
  return {
    app,
    logs,
    close: async () => {
      await pool.end();
      await rm(directory, { recursive: true, force: true });
    },
  };
}
