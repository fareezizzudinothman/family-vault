import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestApp } from '../helpers/app.js';
import { useAuthFixture, NEW_PASSWORD, PASSWORD } from '../helpers/auth.js';

const f = useAuthFixture();

describe('password recovery', () => {
  it('sets a new password once and logs out every device', async () => {
    const agent = await f.loggedIn();
    const token = await f.resetToken();
    const reset = (password: string) =>
      request(f.test.app).post('/api/auth/password/reset').send({ token, password });

    // A weak choice must not use up the link.
    expect((await reset('short')).status).toBe(400);
    expect((await reset(NEW_PASSWORD)).status).toBe(204);
    expect((await reset(PASSWORD)).body).toMatchObject({ error: { code: 'INVALID_RESET_LINK' } });

    expect(await f.currentUser(agent)).toBeNull();
    expect((await f.login(f.newAgent())).status).toBe(401);
    expect((await f.login(f.newAgent(), NEW_PASSWORD)).status).toBe(200);
    expect(f.test.mails.at(-1)?.subject).toContain('was changed');
  });

  it('accepts a link only once even when used twice at the same moment', async () => {
    const token = await f.resetToken();
    const statuses = await Promise.all(
      [NEW_PASSWORD, `${NEW_PASSWORD} b`].map(
        async (password) =>
          (await request(f.test.app).post('/api/auth/password/reset').send({ token, password }))
            .status,
      ),
    );
    expect(statuses.sort()).toEqual([204, 400]);
  });

  it('rejects expired, replaced and invented links', async () => {
    const replaced = await f.resetToken();
    const expired = await f.resetToken();
    await f.db.owner.query(
      "UPDATE password_reset_tokens SET expires_at = now() - interval '1 second' WHERE user_id = $1",
      [f.userId],
    );
    for (const token of [replaced, expired, 'invented']) {
      const response = await request(f.test.app)
        .post('/api/auth/password/reset')
        .send({ token, password: NEW_PASSWORD });
      expect(response.status).toBe(400);
    }
  });

  it('answers the same for unknown accounts and sends nothing', async () => {
    const response = await request(f.test.app)
      .post('/api/auth/password/forgot')
      .send({ email: 'nobody@example.com' });
    expect(response.status).toBe(202);
    expect(response.body).toEqual({ data: { accepted: true } });
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(f.test.mails).toEqual([]);
  });

  it('sends at most three links per hour', async () => {
    for (let i = 0; i < 3; i++) await f.resetToken();
    await request(f.test.app).post('/api/auth/password/forgot').send({ email: f.email });
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(f.test.mails).toEqual([]);
  });

  it('logs a warning when email is not set up', async () => {
    const noMail = await createTestApp({ database: f.db.config, mailEnabled: false });
    const response = await request(noMail.app)
      .post('/api/auth/password/forgot')
      .send({ email: f.email });
    expect(response.status).toBe(202);
    await expect.poll(() => noMail.logs.join()).toContain('email is not set up');
    expect(noMail.logs.join()).not.toContain(f.email);
    await noMail.close();
  });
});

describe('changing the password', () => {
  it('requires the current one, keeps this device and logs out the others', async () => {
    const [here, elsewhere] = [await f.loggedIn(), await f.loggedIn()];
    const change = (currentPassword: string, newPassword: string) =>
      here.post('/api/auth/password/change').send({ currentPassword, newPassword });

    expect((await change('wrong password', NEW_PASSWORD)).body).toMatchObject({
      error: { code: 'WRONG_PASSWORD', fields: { currentPassword: expect.any(String) as string } },
    });
    expect((await change(PASSWORD, 'short')).body).toMatchObject({
      error: { fields: { newPassword: expect.any(String) as string } },
    });
    expect((await change(PASSWORD, NEW_PASSWORD)).status).toBe(204);
    expect(await f.currentUser(here)).not.toBeNull();
    expect(await f.currentUser(elsewhere)).toBeNull();
    expect((await f.login(f.newAgent(), NEW_PASSWORD)).status).toBe(200);
  });
});
