import { describe, expect, it } from 'vitest';
import { createTestDatabase, listPatches } from '../helpers/database.js';
import { useFamilyFixture } from '../helpers/family.js';

const f = useFamilyFixture();

interface View {
  id: string;
  role: string;
  permissions: string[];
  canManage: boolean;
}

describe('managing accounts', () => {
  it('lists the family with what the caller may do', async () => {
    const admin = await f.person('family_admin');
    const boss = await f.person('super_admin');
    const child = await f.person('child');
    const response = await admin.as.get('/api/users');
    const { users, assignableRoles } = (
      response.body as { data: { users: View[]; assignableRoles: string[] } }
    ).data;
    expect(Object.fromEntries(users.map((user) => [user.id, user.canManage]))).toEqual({
      [admin.id]: false,
      [boss.id]: false,
      [child.id]: true,
    });
    expect(assignableRoles).toEqual(['adult', 'viewer', 'child']);
    expect(response.text).not.toContain('argon2');
  });

  it('changes name and role, clears exceptions, and records the change', async () => {
    const admin = await f.person('super_admin');
    const person = await f.person('viewer', { allow: ['audit.view'] });
    const response = await admin.as
      .patch(`/api/users/${person.id}`)
      .send({ displayName: ' Siti ', role: 'adult' });
    expect(response.body).toMatchObject({
      data: {
        user: { displayName: 'Siti', role: 'adult', overrides: {}, permissions: ['users.view'] },
      },
    });
    const { rows } = await f.db.owner.query(
      "SELECT actor_id, target_id, details FROM audit_log WHERE action = 'users.updated' AND family_id = $1",
      [f.familyId],
    );
    expect(rows).toEqual([
      {
        actor_id: admin.id,
        target_id: person.id,
        details: {
          displayName: { from: 'Test viewer', to: 'Siti' },
          role: { from: 'viewer', to: 'adult' },
        },
      },
    ]);
  });

  it('deactivates at once and can activate again', async () => {
    const admin = await f.person('family_admin');
    const person = await f.person('adult');
    expect((await person.as.get('/api/users')).status).toBe(200);
    await admin.as.patch(`/api/users/${person.id}`).send({ isActive: false });
    expect((await person.as.get('/api/users')).status).toBe(401);
    const response = await admin.as.patch(`/api/users/${person.id}`).send({ isActive: true });
    expect(response.body).toMatchObject({ data: { user: { isActive: true } } });
    // The old session does not come back.
    expect((await person.as.get('/api/users')).status).toBe(401);
  });

  it('applies permission changes to the next request', async () => {
    const admin = await f.person('super_admin');
    const person = await f.person('viewer');
    const set = (value: boolean | null) =>
      admin.as
        .put(`/api/users/${person.id}/permissions`)
        .send({ permissions: { 'users.view': value } });
    expect((await person.as.get('/api/users')).status).toBe(403);
    await set(true);
    expect((await person.as.get('/api/users')).status).toBe(200);
    await set(null);
    expect((await person.as.get('/api/users')).status).toBe(403);
    expect(await f.auditActions()).toEqual([
      'users.permissions_changed',
      'users.permissions_changed',
    ]);
  });

  it('logs a person out everywhere and sends a reset link', async () => {
    const admin = await f.person('super_admin');
    const person = await f.person('adult');
    expect((await admin.as.post(`/api/users/${person.id}/logout`)).status).toBe(204);
    expect((await person.as.get('/api/users')).status).toBe(401);
    expect((await admin.as.post(`/api/users/${person.id}/password-reset`)).status).toBe(202);
    expect(f.test.mails.map((mail) => mail.to)).toEqual([person.email]);
  });

  it('keeps at least one Super Admin, even when two demote each other at once', async () => {
    const [first, second] = [await f.person('super_admin'), await f.person('super_admin')];
    const statuses = await Promise.all([
      first.as.patch(`/api/users/${second.id}`).send({ role: 'adult' }),
      second.as.patch(`/api/users/${first.id}`).send({ isActive: false }),
    ]);
    // The second one is refused either as the last admin (409) or as already demoted (403).
    expect(statuses.filter((response) => response.status === 200)).toHaveLength(1);
    const { rowCount } = await f.db.owner.query(
      "SELECT 1 FROM users WHERE family_id = $1 AND role = 'super_admin' AND is_active",
      [f.familyId],
    );
    expect(rowCount).toBe(1);
  });

  it('renames the family', async () => {
    const admin = await f.person('family_admin');
    expect((await admin.as.patch('/api/family').send({ name: 'Keluarga Baru' })).status).toBe(204);
    const session = await admin.as.get('/api/auth/session');
    expect(session.body).toMatchObject({ data: { user: { familyName: 'Keluarga Baru' } } });
  });
});

describe('own devices', () => {
  it('lists and ends only the caller’s sessions', async () => {
    const person = await f.person('child');
    const other = await f.person('child');
    const list = async (who: typeof person) =>
      (
        (await who.as.get('/api/auth/sessions')).body as {
          data: { sessions: { id: string; current: boolean }[] };
        }
      ).data.sessions;
    const [own] = await list(person);
    const [foreign] = await list(other);
    expect(own?.current).toBe(true);
    expect((await person.as.delete(`/api/auth/sessions/${foreign!.id}`)).status).toBe(404);
    expect((await person.as.delete(`/api/auth/sessions/${own!.id}`)).status).toBe(204);
    expect((await person.as.get('/api/auth/sessions')).status).toBe(401);
    expect(await list(other)).toHaveLength(1);
  });
});

describe('activity log', () => {
  it('pages through entries, newest first, and filters by category', async () => {
    const admin = await f.person('family_admin');
    await f.db.owner.query(
      `INSERT INTO audit_log (family_id, action)
       SELECT $1, CASE WHEN n % 2 = 0 THEN 'auth.login' ELSE 'users.updated' END
         FROM generate_series(1, 60) n`,
      [f.familyId],
    );
    type Page = { data: { entries: { id: string }[]; next: string | null } };
    const first = ((await admin.as.get('/api/audit')).body as Page).data;
    const second = ((await admin.as.get(`/api/audit?before=${first.next}`)).body as Page).data;
    expect([first.entries.length, second.entries.length, second.next]).toEqual([50, 10, null]);
    expect(new Set([...first.entries, ...second.entries].map((entry) => entry.id)).size).toBe(60);
    const logins = ((await admin.as.get('/api/audit?category=auth')).body as Page).data;
    expect(logins.entries).toHaveLength(30);
    expect((await admin.as.get('/api/audit?before=x')).status).toBe(400);
  });

  it('cannot be changed by the application', async () => {
    for (const sql of ['DELETE FROM audit_log', "UPDATE audit_log SET action = 'a.b'"]) {
      await expect(f.test.pool.query(sql)).rejects.toThrow('permission denied');
    }
  });
});

it('patch 0003 keeps accounts that existed before families', async () => {
  const db = await createTestDatabase();
  try {
    const patches = await listPatches();
    const index = patches.findIndex((patch) => patch.name === '0003_user_management');
    for (const patch of patches.slice(0, index)) await db.owner.query(patch.sql);
    await db.owner.query(
      `INSERT INTO users (email, display_name, password_hash, is_active, created_at) VALUES
        ('old@example.com', 'Inactive', '$argon2id$x', false, now() - interval '3 days'),
        ('first@example.com', 'First', '$argon2id$x', true, now() - interval '2 days'),
        ('second@example.com', 'Second', '$argon2id$x', true, now())`,
    );
    await db.owner.query(patches[index]!.sql);
    const { rows } = await db.owner.query(
      'SELECT u.display_name, u.role, f.name FROM users u JOIN families f ON f.id = u.family_id ORDER BY u.created_at',
    );
    expect(rows).toEqual([
      { display_name: 'Inactive', role: 'adult', name: 'My Family' },
      { display_name: 'First', role: 'super_admin', name: 'My Family' },
      { display_name: 'Second', role: 'adult', name: 'My Family' },
    ]);
  } finally {
    await db.drop();
  }
});
