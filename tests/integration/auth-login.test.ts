import argon2 from 'argon2';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createAccount } from '../../backend/src/modules/auth/account-admin.js';
import { deleteExpiredAuthData } from '../../backend/src/modules/auth/auth.repository.js';
import { useAuthFixture, PASSWORD } from '../helpers/auth.js';

const f = useAuthFixture();

describe('login and logout', () => {
  it('logs in, keeps the session, and logs out for good', async () => {
    const agent = f.newAgent();
    const response = await f.login(agent);
    expect(response.body).toMatchObject({
      data: {
        mfaRequired: false,
        user: {
          id: f.userId,
          email: f.email,
          displayName: 'Aminah',
          mfaEnabled: false,
          role: 'super_admin',
        },
      },
    });
    expect(response.text).not.toMatch(/argon2|passwordHash|overrides/);
    const cookie = response.headers['set-cookie']![0]!;
    expect(cookie).toMatch(/^fv_session=[\w-]{43};/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(await f.currentUser(agent)).toMatchObject({ email: f.email });

    expect((await agent.post('/api/auth/logout')).status).toBe(204);
    // The old cookie value must be useless even if someone kept a copy.
    const replay = await request(f.test.app)
      .get('/api/auth/session')
      .set('Cookie', cookie.split(';')[0]!);
    expect(replay.body).toEqual({ data: { user: null } });
  });

  it('ignores letter case and spaces in the email', async () => {
    const response = await request(f.test.app)
      .post('/api/auth/login')
      .send({ email: `  ${f.email.toUpperCase()} `, password: PASSWORD });
    expect(response.status).toBe(200);
  });

  it('gives the same answer for wrong password, unknown and deactivated accounts', async () => {
    const wrong = await f.login(f.newAgent(), 'not the password');
    const unknown = await request(f.test.app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: PASSWORD });
    await f.db.owner.query('UPDATE users SET is_active = false WHERE id = $1', [f.userId]);
    const inactive = await f.login(f.newAgent());
    for (const response of [wrong, unknown, inactive]) {
      expect(response.status).toBe(401);
      expect(response.headers['set-cookie']).toBeUndefined();
      expect(response.body).toMatchObject({
        error: { code: 'INVALID_LOGIN', message: 'The email or password is not correct.' },
      });
    }
  });

  it('reports invalid input per field', async () => {
    const response = await request(f.test.app).post('/api/auth/login').send({ email: 'x' });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: {
        fields: { email: 'Enter a valid email address.', password: 'Enter your password.' },
      },
    });
  });

  it('upgrades an older password hash at login', async () => {
    const weak = await argon2.hash(PASSWORD, { memoryCost: 19_456, timeCost: 2 });
    await f.db.owner.query('UPDATE users SET password_hash = $2 WHERE id = $1', [f.userId, weak]);
    await f.loggedIn();
    const { rows } = await f.db.owner.query<{ hash: string }>(
      'SELECT password_hash AS hash FROM users WHERE id = $1',
      [f.userId],
    );
    expect(rows[0]?.hash).toContain('m=65536,t=3');
    await f.loggedIn();
  });

  it('refuses a duplicate account', async () => {
    const duplicate = { email: f.email.toUpperCase(), displayName: 'Other', password: PASSWORD };
    await expect(createAccount(f.test.pool, duplicate)).rejects.toThrow('already exists');
  });
});

describe('session expiration', () => {
  it.each([
    ['idle too long', "last_seen_at = now() - interval '31 minutes'"],
    ['past its maximum age', "expires_at = now() - interval '1 second'"],
  ])('ends a session that is %s, and cleanup removes it', async (_name, change) => {
    const agent = await f.loggedIn();
    await f.db.owner.query(`UPDATE sessions SET ${change} WHERE user_id = $1`, [f.userId]);
    expect(await f.currentUser(agent)).toBeNull();
    await deleteExpiredAuthData(f.test.pool, 30 * 60_000);
    const { rowCount } = await f.db.owner.query('SELECT 1 FROM sessions WHERE user_id = $1', [
      f.userId,
    ]);
    expect(rowCount).toBe(0);
  });

  it('extends an active session but never past its maximum age', async () => {
    const agent = await f.loggedIn();
    await f.db.owner.query(
      "UPDATE sessions SET last_seen_at = now() - interval '20 minutes' WHERE user_id = $1",
      [f.userId],
    );
    expect(await f.currentUser(agent)).not.toBeNull();
    const { rows } = await f.db.owner.query<{ fresh: boolean; capped: boolean }>(
      `SELECT last_seen_at > now() - interval '1 minute' AS fresh,
              expires_at <= created_at + interval '12 hours 1 second' AS capped
         FROM sessions WHERE user_id = $1`,
      [f.userId],
    );
    expect(rows[0]).toEqual({ fresh: true, capped: true });
  });

  it('ends at once when the account is deactivated', async () => {
    const agent = await f.loggedIn();
    await f.db.owner.query('UPDATE users SET is_active = false WHERE id = $1', [f.userId]);
    expect(await f.currentUser(agent)).toBeNull();
  });
});
