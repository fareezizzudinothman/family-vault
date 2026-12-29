import { randomBytes } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';
import { loadDatabaseConfig } from '../../../databases/connection/database.config.js';
import type { DatabaseConfig } from '../../../databases/connection/database.types.js';

export interface TestDatabase {
  /** Settings of the restricted application account. */
  config: DatabaseConfig;
  /** Connection as the schema owner, for applying patches. */
  owner: pg.Client;
  drop: () => Promise<void>;
}

/** Creates a temporary database, so tests never touch the development data. */
export async function createTestDatabase(): Promise<TestDatabase> {
  // Always the in-memory test server, never the server in DB_HOST and DB_PORT.
  const base = {
    ...loadDatabaseConfig(process.env),
    host: '127.0.0.1',
    port: Number(process.env.TEST_DB_PORT ?? 55419),
  };
  const ownerLogin = {
    host: base.host,
    port: base.port,
    user: process.env.DB_OWNER_USER,
    password: process.env.DB_OWNER_PASSWORD,
  };
  const name = `family_vault_test_${randomBytes(6).toString('hex')}`;

  const admin = new pg.Client({ ...ownerLogin, database: base.database });
  await admin.connect().catch((cause: unknown) => {
    throw new Error('The test database is not running. Start it: npm run test:db', { cause });
  });
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.query(`GRANT CONNECT ON DATABASE ${name} TO ${pg.escapeIdentifier(base.user)}`);

  const options = `-c search_path=${base.schema}`;
  const owner = new pg.Client({ ...ownerLogin, database: name, options });
  await owner.connect();

  return {
    config: { ...base, database: name },
    owner,
    drop: async () => {
      await owner.end();
      await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
      await admin.end();
    },
  };
}

/** All forward patches in order, whether or not the owner has recorded them as applied. */
export async function listPatches(): Promise<{ name: string; sql: string; rollback: string }[]> {
  const patches = [];
  for (const folder of ['applied', 'pending']) {
    const files = await readdir(`databases/patches/${folder}`);
    for (const file of files.filter((entry) => entry.endsWith('.sql'))) {
      patches.push({
        name: file.replace('.sql', ''),
        sql: await readFile(`databases/patches/${folder}/${file}`, 'utf8'),
        rollback: await readFile(`databases/patches/rollback/${file}`, 'utf8'),
      });
    }
  }
  return patches.sort((a, b) => a.name.localeCompare(b.name));
}

/** A temporary database with every patch applied, like a correctly set up installation. */
export async function createPatchedDatabase(): Promise<TestDatabase> {
  const db = await createTestDatabase();
  for (const patch of await listPatches()) await db.owner.query(patch.sql);
  return db;
}
