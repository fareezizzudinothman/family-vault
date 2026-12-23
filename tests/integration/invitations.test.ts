import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
const PASSWORD = 'river lamp orange 7';

async function invite(person: Person, email: string, role = 'viewer'): Promise<string> {
  const response = await person.as.post('/api/invitations').send({ email, role });
  expect(response.status).toBe(201);
  const { link } = (response.body as { data: { link: string } }).data;
  return link.split('token=')[1]!;
}
const accept = (token: string) =>
  request(f.test.app)
    .post('/api/invitations/accept')
    .send({ token, displayName: 'Siti', password: PASSWORD });
const lookup = (token: string) =>
  request(f.test.app).post('/api/invitations/lookup').send({ token });

describe('invitations', () => {
  it('creates a working account with the chosen role, once', async () => {
    const admin = await f.person('family_admin');
    const token = await invite(admin, 'Siti@Example.com');
    expect(f.test.mails[0]).toMatchObject({ to: 'siti@example.com' });
    expect(f.test.mails[0]?.text).toContain(token);
    expect((await lookup(token)).body).toEqual({
      data: { email: 'siti@example.com', familyName: 'Keluarga Test' },
    });

    const statuses = await Promise.all([accept(token), accept(token)]);
    expect(statuses.map((response) => response.status).sort()).toEqual([201, 400]);

    const login = await request(f.test.app)
      .post('/api/auth/login')
      .send({ email: 'siti@example.com', password: PASSWORD });
    expect(login.body).toMatchObject({
      data: { user: { role: 'viewer', familyId: f.familyId, permissions: [] } },
    });
    expect(await f.auditActions()).toEqual([
      'invitations.created',
      'invitations.accepted',
      'auth.login',
    ]);
  });

  it('stops working when withdrawn, replaced or expired', async () => {
    const admin = await f.person('super_admin');
    const replaced = await invite(admin, 'a@example.com');
    const withdrawn = await invite(admin, 'a@example.com');
    const list = await admin.as.get('/api/invitations');
    const { invitations } = (list.body as { data: { invitations: { id: string }[] } }).data;
    expect(invitations).toHaveLength(1);
    const url = `/api/invitations/${invitations[0]!.id}`;
    expect((await admin.as.delete(url)).status).toBe(204);
    expect((await admin.as.delete(url)).status).toBe(404);

    const expired = await invite(admin, 'b@example.com');
    await f.db.owner.query(
      "UPDATE invitations SET expires_at = now() WHERE email = 'b@example.com'",
    );
    for (const token of [replaced, withdrawn, expired, 'invented']) {
      expect((await lookup(token)).status).toBe(400);
      expect((await accept(token)).status).toBe(400);
    }
  });

  it('stops working when the inviter loses the authority to give the role', async () => {
    const inviter = await f.person('family_admin');
    const token = await invite(inviter, 'c@example.com', 'adult');
    await f.db.owner.query("UPDATE users SET role = 'viewer' WHERE id = $1", [inviter.id]);
    expect((await accept(token)).status).toBe(400);
    await f.db.owner.query(
      "UPDATE users SET role = 'family_admin', is_active = false WHERE id = $1",
      [inviter.id],
    );
    expect((await accept(token)).status).toBe(400);
  });

  it('refuses roles above the inviter, existing accounts and weak passwords', async () => {
    const admin = await f.person('family_admin');
    const existing = await f.person('child');
    const send = (email: string, role: string) =>
      admin.as.post('/api/invitations').send({ email, role });
    expect((await send('d@example.com', 'super_admin')).status).toBe(403);
    expect((await send('d@example.com', 'family_admin')).status).toBe(403);
    expect((await send('d@example.com', 'king')).status).toBe(400);
    expect((await send(existing.email, 'child')).status).toBe(409);

    const token = await invite(admin, 'd@example.com');
    const weak = await request(f.test.app)
      .post('/api/invitations/accept')
      .send({ token, displayName: 'Siti', password: 'short' });
    expect(weak.body).toMatchObject({ error: { code: 'WEAK_PASSWORD' } });
    expect((await accept(token)).status).toBe(201);
  });

  it('handles two invitations to one person at the same moment', async () => {
    const admin = await f.person('super_admin');
    await Promise.all([invite(admin, 'e@example.com'), invite(admin, 'e@example.com')]);
    const list = await admin.as.get('/api/invitations');
    expect((list.body as { data: { invitations: unknown[] } }).data.invitations).toHaveLength(1);
  });
});
