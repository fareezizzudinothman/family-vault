import { spawn } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { createDatabasePool } from '../../../databases/connection/database.pool.js';
import { createAccount } from '../../backend/src/modules/auth/account-admin.js';
import { createPatchedDatabase } from '../helpers/database.js';
import { E2E_DIRECTORY, E2E_PASSWORD, OUTBOX, STORAGE, USERS } from './accounts.js';

// Runs the real server against a temporary database, then removes the database.
await rm(E2E_DIRECTORY, { recursive: true, force: true });
await mkdir(STORAGE, { recursive: true });

const db = await createPatchedDatabase();
const pool = createDatabasePool(db.config, () => undefined);
await Promise.all(
  USERS.map((email) =>
    createAccount(pool, { email, displayName: 'Aminah', password: E2E_PASSWORD }),
  ),
);
await pool.end();

const server = spawn(process.execPath, ['--import', 'tsx', 'apps/backend/src/server.ts'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    DB_PORT: String(db.config.port),
    DB_NAME: db.config.database,
    MAIL_DRIVER: 'outbox',
    MAIL_OUTBOX_DIR: OUTBOX,
    STORAGE_ROOT: STORAGE,
  },
});
for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.on(signal, () => server.kill('SIGTERM'));
server.on('exit', (code) => {
  void db.drop().finally(() => process.exit(code ?? 1));
});
