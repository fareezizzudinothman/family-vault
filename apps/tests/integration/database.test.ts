import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkDatabaseHealth } from '../../../databases/connection/database.health.js';
import {
  createDatabasePool,
  withTransaction,
} from '../../../databases/connection/database.pool.js';
import {
  findMissingPatches,
  REQUIRED_PATCHES,
} from '../../../databases/connection/required-patches.js';
import { createTestDatabase, listPatches, type TestDatabase } from '../helpers/database.js';

let db: TestDatabase;
let pool: pg.Pool;

beforeAll(async () => {
  db = await createTestDatabase();
  pool = createDatabasePool({ ...db.config, queryTimeoutMs: 300 }, () => undefined);
  await db.owner.query(`CREATE SCHEMA ${db.config.schema}`);
  await db.owner.query(`GRANT USAGE ON SCHEMA ${db.config.schema} TO ${db.config.user}`);
  await db.owner.query('CREATE TABLE items (name text)');
  await db.owner.query(`GRANT SELECT, INSERT ON items TO ${db.config.user}`);
});
afterAll(async () => {
  await pool.end();
  await db.drop();
});

const countItems = async (name: string) =>
  (await pool.query('SELECT 1 FROM items WHERE name = $1', [name])).rowCount;

describe('connection pool', () => {
  it('runs PostgreSQL 17 and reports healthy', async () => {
    const { rows } = await pool.query<{ server_version: string }>('SHOW server_version');
    expect(rows[0]?.server_version).toMatch(/^17\./);
    expect(await checkDatabaseHealth(pool)).toMatchObject({ status: 'up' });
  });

  it('treats parameters as data, not SQL', async () => {
    const hostile = "x'); DROP TABLE items; --";
    await pool.query('INSERT INTO items (name) VALUES ($1)', [hostile]);
    expect(await countItems(hostile)).toBe(1);
  });

  it('cancels queries that exceed the time limit and stays usable', async () => {
    await expect(pool.query('SELECT pg_sleep(5)')).rejects.toThrow('statement timeout');
    expect(await checkDatabaseHealth(pool)).toMatchObject({ status: 'up' });
  });

  it('reports a wrong password as down without throwing', async () => {
    const bad = createDatabasePool({ ...db.config, password: 'wrong' }, () => undefined);
    const health = await checkDatabaseHealth(bad);
    expect(health.status).toBe('down');
    expect(JSON.stringify(health)).not.toContain('wrong');
    await bad.end();
  });

  it('survives the server closing an idle connection', async () => {
    const errors: Error[] = [];
    const victim = createDatabasePool({ ...db.config, poolMax: 1 }, (error) => errors.push(error));
    const { rows } = await victim.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
    await db.owner.query('SELECT pg_terminate_backend($1)', [rows[0]?.pid]);
    await expect.poll(() => errors.length).toBe(1);
    expect(await checkDatabaseHealth(victim)).toMatchObject({ status: 'up' });
    await victim.end();
  });
});

describe('withTransaction', () => {
  it('commits on success', async () => {
    const result = await withTransaction(pool, async (client) => {
      await client.query("INSERT INTO items VALUES ('committed')");
      return 'done';
    });
    expect(result).toBe('done');
    expect(await countItems('committed')).toBe(1);
  });

  it('rolls everything back on error and passes the error on', async () => {
    const work = withTransaction(pool, async (client) => {
      await client.query("INSERT INTO items VALUES ('undone')");
      throw new Error('stop');
    });
    await expect(work).rejects.toThrow('stop');
    expect(await countItems('undone')).toBe(0);
  });

  it('discards a connection that died mid-transaction', async () => {
    const work = withTransaction(pool, async (client) => {
      const { rows } = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
      client.on('error', () => undefined);
      await db.owner.query('SELECT pg_terminate_backend($1)', [rows[0]?.pid]);
      await client.query('SELECT 1');
    });
    await expect(work).rejects.toThrow();
    expect(await checkDatabaseHealth(pool)).toMatchObject({ status: 'up' });
  });
});

describe('SQL patches', () => {
  it('apply in order, record themselves, limit the app account, and roll back', async () => {
    const patches = await listPatches();
    const patchDb = await createTestDatabase();
    const app = createDatabasePool(patchDb.config, () => undefined);
    const objects = async () =>
      (
        await patchDb.owner.query<{ name: string }>(`
          SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname IN ('public', 'family_vault')
          UNION ALL
          SELECT nspname FROM pg_namespace WHERE nspname = 'family_vault'`)
      ).rows;

    try {
      expect(await findMissingPatches(app)).toEqual([...REQUIRED_PATCHES]);
      await patchDb.owner.query(patches[0]!.sql);
      expect(await findMissingPatches(app)).toEqual(REQUIRED_PATCHES.slice(1));
      for (const patch of patches.slice(1)) await patchDb.owner.query(patch.sql);
      expect(await findMissingPatches(app)).toEqual([]);

      const ledger = await app.query<{ patch_name: string }>(
        'SELECT patch_name FROM schema_patches ORDER BY patch_name',
      );
      expect(ledger.rows.map((row) => row.patch_name)).toEqual(patches.map((patch) => patch.name));

      // A patch that was already applied must refuse to run twice.
      await expect(patchDb.owner.query(patches[0]!.sql)).rejects.toThrow('already exists');
      await patchDb.owner.query('ROLLBACK');

      await expect(app.query('CREATE TABLE sneaky (id int)')).rejects.toThrow('permission denied');
      await expect(app.query('DELETE FROM schema_patches')).rejects.toThrow('permission denied');

      await expect(app.query('DELETE FROM users')).rejects.toThrow('permission denied');

      await patchDb.owner.query(`
        CREATE TABLE trigger_check (id int, updated_at timestamptz NOT NULL DEFAULT '2000-01-01');
        CREATE TRIGGER touch BEFORE UPDATE ON trigger_check
          FOR EACH ROW EXECUTE FUNCTION set_updated_at();
        INSERT INTO trigger_check (id) VALUES (1);
        UPDATE trigger_check SET id = 2;`);
      const { rows } = await patchDb.owner.query<{ recent: boolean }>(
        "SELECT updated_at > now() - interval '1 minute' AS recent FROM trigger_check",
      );
      expect(rows[0]?.recent).toBe(true);
      await patchDb.owner.query('DROP TABLE trigger_check');

      for (const patch of patches.toReversed()) await patchDb.owner.query(patch.rollback);
      expect(await objects()).toEqual([]);
    } finally {
      await app.end();
      await patchDb.drop();
    }
  });
});
