import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccount } from '../../backend/src/modules/auth/account-admin.js';
import { createTestApp } from '../helpers/app.js';
import { createPatchedDatabase, type TestDatabase } from '../helpers/database.js';

const email = 'aminah@example.com';
const PASSWORD = 'river lamp orange 7';

let db: TestDatabase;
let test: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  db = await createPatchedDatabase();
  test = await createTestApp({ database: db.config });
  await createAccount(test.pool, { email, displayName: 'Aminah', password: PASSWORD });
});
beforeEach(async () => {
  await db.owner.query('DELETE FROM login_attempts');
});
afterAll(async () => {
  await test.close();
  await db.drop();
});

const attempt = async (password: string, address = email) =>
  (await request(test.app).post('/api/auth/login').send({ email: address, password })).status;

describe('password guessing', () => {
  it('blocks after five failures, even with the right password, and recovers later', async () => {
    for (let i = 0; i < 5; i++) expect(await attempt(`wrong ${i}`)).toBe(401);
    expect(await attempt(PASSWORD)).toBe(429);
    // Other accounts on the same network are not affected.
    expect(await attempt('wrong', 'other@example.com')).toBe(401);

    await db.owner.query(
      "UPDATE login_attempts SET attempted_at = attempted_at - interval '16 minutes'",
    );
    expect(await attempt(PASSWORD)).toBe(200);
  });

  it('counts guesses that are sent at the same time', async () => {
    const statuses = await Promise.all(Array.from({ length: 12 }, (_, i) => attempt(`wrong ${i}`)));
    expect(statuses.filter((status) => status === 401).length).toBeLessThanOrEqual(5);
    expect(statuses).toContain(429);
  });

  it('starts counting again after a successful login', async () => {
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < 4; i++) expect(await attempt(`wrong ${i}`)).toBe(401);
      expect(await attempt(PASSWORD)).toBe(200);
    }
  });

  it('limits one address trying many accounts', async () => {
    await db.owner.query(
      `INSERT INTO login_attempts (email_hash, ip_address, outcome)
       SELECT sha256(n::text::bytea), '127.0.0.1', 'failed' FROM generate_series(1, 30) n`,
    );
    // The test client may connect as an IPv4-mapped IPv6 address.
    await db.owner.query(
      `INSERT INTO login_attempts (email_hash, ip_address, outcome)
       SELECT email_hash, '::ffff:127.0.0.1', outcome FROM login_attempts`,
    );
    expect(await attempt(PASSWORD)).toBe(429);
  });

  it('limits many addresses trying one account', async () => {
    await db.owner.query(
      `INSERT INTO login_attempts (email_hash, ip_address, outcome)
       SELECT sha256($1::text::bytea), ('10.0.0.' || n)::inet, 'failed' FROM generate_series(1, 20) n`,
      [email],
    );
    expect(await attempt(PASSWORD)).toBe(429);
  });
});

describe('requests from other websites', () => {
  const login = (headers: Record<string, string>) =>
    request(test.app).post('/api/auth/login').set(headers).send({ email, password: PASSWORD });

  it.each([
    [{ 'Sec-Fetch-Site': 'cross-site' }],
    [{ 'Sec-Fetch-Site': 'same-site' }],
    [{ Origin: 'https://evil.example' }],
    [{ Origin: 'null' }],
  ])('rejects %j', async (headers) => {
    expect((await login(headers)).status).toBe(403);
  });

  it('accepts requests from the app itself', async () => {
    const own = { Host: 'vault.example', Origin: 'https://vault.example' };
    expect((await login({ 'Sec-Fetch-Site': 'same-origin' })).status).toBe(200);
    expect((await login(own)).status).toBe(200);
  });

  it('ignores form posts, which other sites could send without permission', async () => {
    const response = await request(test.app)
      .post('/api/auth/login')
      .type('form')
      .send({ email, password: PASSWORD });
    expect(response.status).toBe(400);
  });
});

describe('protected data', () => {
  it.each(['password/change', 'mfa/setup', 'mfa/confirm', 'mfa/disable'])(
    'requires login for %s',
    async (path) => {
      const response = await request(test.app).post(`/api/auth/${path}`).send({});
      expect(response.status).toBe(401);
    },
  );

  it.each(["' OR 1=1 --", 'x'.repeat(5000), '../../etc/passwd'])(
    'treats a hostile session cookie as logged out',
    async (value) => {
      const response = await request(test.app)
        .get('/api/auth/session')
        .set('Cookie', `fv_session=${encodeURIComponent(value)}`);
      expect(response.body).toEqual({ data: { user: null } });
    },
  );

  it('uses a __Host- cookie with Secure in production', async () => {
    const production = await createTestApp({ database: db.config, secureCookies: true });
    const response = await request(production.app)
      .post('/api/auth/login')
      .send({ email, password: PASSWORD });
    const cookie = response.headers['set-cookie']![0]!;
    expect(cookie).toMatch(/^__Host-fv_session=/);
    expect(cookie).toMatch(/; Secure/);
    expect(cookie).toContain('Path=/');
    await production.close();
  });

  it('stores no usable tokens and logs no passwords, emails or tokens', async () => {
    const response = await request(test.app)
      .post('/api/auth/login')
      .send({ email, password: PASSWORD });
    const token = /fv_session=([^;]+)/.exec(response.headers['set-cookie']![0]!)![1]!;
    const { rows } = await db.owner.query(
      'SELECT to_jsonb(s) AS session, to_jsonb(u) AS account FROM sessions s JOIN users u ON u.id = s.user_id',
    );
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(JSON.stringify(rows)).not.toContain(PASSWORD);
    for (const secret of [token, PASSWORD, email]) expect(test.logs.join()).not.toContain(secret);
  });
});
