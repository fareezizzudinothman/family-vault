import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { recoverAccount } from '../../backend/src/modules/auth/account-admin.js';
import { useAuthFixture, type Agent, NEW_PASSWORD, PASSWORD } from '../helpers/auth.js';
import { codeFromKey } from '../helpers/totp.js';

const f = useAuthFixture();

async function enableMfa(agent: Agent) {
  const setup = await agent.post('/api/auth/mfa/setup').send({ password: PASSWORD });
  expect(setup.status).toBe(200);
  const { secret } = (setup.body as { data: { secret: string } }).data;
  const confirm = await agent.post('/api/auth/mfa/confirm').send({ code: codeFromKey(secret) });
  expect(confirm.status).toBe(200);
  const { recoveryCodes } = (confirm.body as { data: { recoveryCodes: string[] } }).data;
  return { secret, recoveryCodes };
}

describe('two-step login', () => {
  it('needs a code after the password, and each code works once', async () => {
    const { secret } = await enableMfa(await f.loggedIn());
    const agent = f.newAgent();
    const first = await f.login(agent);
    expect(first.body).toEqual({ data: { mfaRequired: true } });
    const pendingCookie = first.headers['set-cookie']![0]!.split(';')[0]!;

    // The password alone gives no access.
    expect(await f.currentUser(agent)).toBeNull();
    expect((await agent.post('/api/auth/mfa/disable').send({ password: PASSWORD })).status).toBe(
      401,
    );

    // The setup used the current code, so log in with the next one.
    const code = codeFromKey(secret, 1);
    expect((await agent.post('/api/auth/login/mfa').send({ code })).status).toBe(200);
    expect(await f.currentUser(agent)).toMatchObject({ email: f.email, mfaEnabled: true });

    const pendingReplay = await request(f.test.app)
      .post('/api/auth/login/mfa')
      .set('Cookie', pendingCookie)
      .send({ code: codeFromKey(secret, 1) });
    expect(pendingReplay.status).toBe(401);

    const other = f.newAgent();
    await f.login(other);
    expect((await other.post('/api/auth/login/mfa').send({ code })).status).toBe(401);
  });

  it('accepts each recovery code once, however it is typed', async () => {
    const { recoveryCodes } = await enableMfa(await f.loggedIn());
    expect(new Set(recoveryCodes).size).toBe(10);
    const typed = recoveryCodes[0]!.toLowerCase().replaceAll('-', ' ');
    for (const expected of [200, 401]) {
      const agent = f.newAgent();
      await f.login(agent);
      const response = await agent.post('/api/auth/login/mfa').send({ code: typed });
      expect(response.status).toBe(expected);
    }
  });

  it('expires an unfinished login', async () => {
    const { secret } = await enableMfa(await f.loggedIn());
    const agent = f.newAgent();
    await f.login(agent);
    await f.db.owner.query(
      "UPDATE sessions SET expires_at = now() - interval '1 second' WHERE stage = 'mfa_pending'",
    );
    const response = await agent.post('/api/auth/login/mfa').send({ code: codeFromKey(secret) });
    expect(response.body).toMatchObject({ error: { code: 'LOGIN_EXPIRED' } });
  });

  it('stays off until a correct code confirms the setup', async () => {
    const agent = await f.loggedIn();
    expect((await agent.post('/api/auth/mfa/setup').send({ password: 'wrong' })).status).toBe(400);
    const setup = await agent.post('/api/auth/mfa/setup').send({ password: PASSWORD });
    const { secret } = (setup.body as { data: { secret: string } }).data;
    const wrong = codeFromKey(secret, 50);
    expect((await agent.post('/api/auth/mfa/confirm').send({ code: wrong })).status).toBe(400);
    expect((await f.login(f.newAgent())).body).toMatchObject({ data: { mfaRequired: false } });
  });

  it('cannot be silently replaced, but can be turned off with the password', async () => {
    const agent = await f.loggedIn();
    await enableMfa(agent);
    expect((await agent.post('/api/auth/mfa/setup').send({ password: PASSWORD })).status).toBe(409);
    expect((await agent.post('/api/auth/mfa/disable').send({ password: 'wrong' })).status).toBe(
      400,
    );
    expect((await agent.post('/api/auth/mfa/disable').send({ password: PASSWORD })).status).toBe(
      204,
    );
    expect((await f.login(f.newAgent())).body).toMatchObject({ data: { mfaRequired: false } });
  });

  it('survives a password reset, and the server command can remove it', async () => {
    await enableMfa(await f.loggedIn());
    const token = await f.resetToken();
    await request(f.test.app)
      .post('/api/auth/password/reset')
      .send({ token, password: NEW_PASSWORD });
    expect((await f.login(f.newAgent(), NEW_PASSWORD)).body).toEqual({
      data: { mfaRequired: true },
    });

    await recoverAccount(f.test.pool, { email: f.email, password: PASSWORD, disableMfa: true });
    expect((await f.login(f.newAgent())).body).toMatchObject({ data: { mfaRequired: false } });
  });
});
