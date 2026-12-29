import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect } from 'vitest';
import { createAccount } from '../../backend/src/modules/auth/account-admin.js';
import { createTestApp } from './app.js';
import { createPatchedDatabase, type TestDatabase } from './database.js';

export const PASSWORD = 'river lamp orange 7';
export const NEW_PASSWORD = 'window cactus train 9';

/** Registers a temporary database, an app, and a new account before each test. */
export function useAuthFixture() {
  let counter = 0;
  const fixture = {
    db: undefined as unknown as TestDatabase,
    test: undefined as unknown as Awaited<ReturnType<typeof createTestApp>>,
    email: '',
    userId: '',

    newAgent: () => request.agent(fixture.test.app),

    login: (agent: Agent, password = PASSWORD) =>
      agent.post('/api/auth/login').send({ email: fixture.email, password }),

    currentUser: async (agent: Agent) => {
      const response = await agent.get('/api/auth/session');
      return (response.body as { data: { user: { email: string } | null } }).data.user;
    },

    loggedIn: async () => {
      const agent = fixture.newAgent();
      expect((await fixture.login(agent)).status).toBe(200);
      return agent;
    },

    /** Requests a password reset and returns the token from the email. */
    resetToken: async () => {
      const { app, mails } = fixture.test;
      const response = await request(app)
        .post('/api/auth/password/forgot')
        .send({ email: fixture.email });
      expect(response.status).toBe(202);
      await expect.poll(() => mails.length).toBeGreaterThan(0);
      const mail = mails.pop()!;
      expect(mail.to).toBe(fixture.email);
      return /https:\/\/vault\.example\/#\/reset\?token=(\S+)/.exec(mail.text)![1]!;
    },
  };

  beforeAll(async () => {
    fixture.db = await createPatchedDatabase();
    fixture.test = await createTestApp({ database: fixture.db.config });
  });
  afterAll(async () => {
    await fixture.test.close();
    await fixture.db.drop();
  });
  beforeEach(async () => {
    await fixture.db.owner.query('DELETE FROM login_attempts');
    fixture.test.mails.length = 0;
    fixture.email = `member${++counter}@example.com`;
    fixture.userId = await createAccount(fixture.test.pool, {
      email: fixture.email,
      displayName: 'Aminah',
      password: PASSWORD,
    });
  });
  return fixture;
}

export type Agent = ReturnType<typeof request.agent>;
