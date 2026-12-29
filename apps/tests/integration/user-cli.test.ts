import { spawn } from 'node:child_process';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createTestDatabase, listPatches, type TestDatabase } from '../helpers/database.js';

let db: TestDatabase;
beforeAll(async () => {
  db = await createTestDatabase();
});
afterAll(() => db.drop());

function run(args: string[], lines: string[]): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve) => {
    const child = spawn('node_modules/.bin/tsx', ['apps/backend/src/cli/user.ts', ...args], {
      env: { ...process.env, DB_PORT: String(db.config.port), DB_NAME: db.config.database },
    });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.on('close', (code) => resolve({ code, output }));
    child.stdin.end(`${lines.join('\n')}\n`);
  });
}

it('creates and recovers accounts, and explains problems', async () => {
  const account = ['aminah@example.com', 'Aminah', 'Keluarga Test'];
  const [first, second] = ['river lamp orange 7', 'window cactus train 9'];

  // Independent commands run together; each one starts its own Node.js process.
  const [early, usage] = await Promise.all([run(['create'], []), run(['delete'], [])]);
  expect(early.code).toBe(1);
  expect(early.output).toContain('0003_user_management');
  expect(usage.output).toContain('Usage');

  for (const patch of await listPatches()) await db.owner.query(patch.sql);
  const [mismatch, unknown, created] = await Promise.all([
    run(['create'], ['other@example.com', 'Other', '', first, second]),
    run(['recover'], ['nobody@example.com', first, first]),
    run(['create'], [...account, first, first]),
  ]);
  expect(mismatch.code).toBe(1);
  expect(mismatch.output).toContain('do not match');
  expect(unknown.code).toBe(1);
  expect(created.code).toBe(0);
  expect(created.output).toContain('created');
  expect(created.output).not.toContain(first);

  const { rows } = await db.owner.query(
    'SELECT f.name, u.role FROM users u JOIN families f ON f.id = u.family_id',
  );
  expect(rows).toEqual([{ name: 'Keluarga Test', role: 'super_admin' }]);
  // Later accounts join by invitation, unless a separate family is asked for.
  const third = ['third@example.com', 'Third', 'Other family', first, first];
  const [again, newFamily] = await Promise.all([
    run(['create'], third),
    run(['create', '--new-family'], third),
  ]);
  expect(again.output).toContain('invite people');
  expect(newFamily.code).toBe(0);

  const recovered = await run(['recover', '--disable-mfa'], [account[0]!, second, second]);
  expect(recovered.code).toBe(0);
});
