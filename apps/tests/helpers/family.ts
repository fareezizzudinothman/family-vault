import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import type { Permission, Role } from '../../backend/src/modules/users/permissions.js';
import { createToken } from '../../backend/src/utils/crypto.js';
import { createTestApp } from './app.js';
import { createPatchedDatabase, type TestDatabase } from './database.js';

// Logging in is tested elsewhere. Here sessions are created directly, which avoids the
// deliberately slow password hash.
const FAKE_HASH = '$argon2id$not-a-usable-hash';

export interface Person {
  id: string;
  email: string;
  familyId: string;
  /** Sends requests as this person. */
  as: ReturnType<typeof request.agent>;
}

/** Registers a temporary database and app, with a new, empty family before each test. */
export function useFamilyFixture() {
  const fixture = {
    db: undefined as unknown as TestDatabase,
    test: undefined as unknown as Awaited<ReturnType<typeof createTestApp>>,
    familyId: '',

    createFamily: async (name = 'Keluarga Test') => {
      const { rows } = await fixture.db.owner.query<{ id: string }>(
        'INSERT INTO families (name) VALUES ($1) RETURNING id',
        [name],
      );
      return rows[0]!.id;
    },

    person: async (
      role: Role,
      options: { familyId?: string; allow?: Permission[]; deny?: Permission[] } = {},
    ): Promise<Person> => {
      const { owner } = fixture.db;
      const familyId = options.familyId ?? fixture.familyId;
      const email = `${role}-${randomUUID()}@example.com`;
      const { rows } = await owner.query<{ id: string }>(
        `INSERT INTO users (email, display_name, password_hash, family_id, role)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [email, `Test ${role}`, FAKE_HASH, familyId, role],
      );
      const id = rows[0]!.id;
      for (const [list, allowed] of [
        [options.allow, true],
        [options.deny, false],
      ] as const) {
        for (const permission of list ?? []) {
          await owner.query('INSERT INTO user_permissions VALUES ($1, $2, $3)', [
            id,
            permission,
            allowed,
          ]);
        }
      }
      const { token, hash } = createToken();
      await owner.query(
        `INSERT INTO sessions (user_id, token_hash, stage, expires_at)
         VALUES ($1, $2, 'active', now() + interval '1 hour')`,
        [id, hash],
      );
      const agent = request.agent(fixture.test.app);
      agent.set('Cookie', `fv_session=${token}`);
      return { id, email, familyId, as: agent };
    },

    /** Audit actions of the current family, oldest first. */
    auditActions: async () => {
      const { rows } = await fixture.db.owner.query<{ action: string }>(
        'SELECT action FROM audit_log WHERE family_id = $1 ORDER BY id',
        [fixture.familyId],
      );
      return rows.map((row) => row.action);
    },
  };

  beforeAll(async () => {
    fixture.db = await createPatchedDatabase();
    fixture.test = await createTestApp({ database: fixture.db.config, apiRateLimit: 100_000 });
  });
  afterAll(async () => {
    await fixture.test.close();
    await fixture.db.drop();
  });
  beforeEach(async () => {
    fixture.test.mails.length = 0;
    fixture.familyId = await fixture.createFamily();
  });
  return fixture;
}
