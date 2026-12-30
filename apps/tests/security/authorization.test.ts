import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { useFamilyFixture } from '../helpers/family.js';

const f = useFamilyFixture();
const SOME_ID = '00000000-0000-4000-8000-000000000000';

/** Every protected route, with the permission it needs. Add new routes here. */
const ROUTES: [method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string][] = [
  ['get', '/api/users'],
  ['get', `/api/users/${SOME_ID}`],
  ['patch', `/api/users/${SOME_ID}`],
  ['put', `/api/users/${SOME_ID}/permissions`],
  ['post', `/api/users/${SOME_ID}/logout`],
  ['post', `/api/users/${SOME_ID}/password-reset`],
  ['patch', '/api/family'],
  ['get', '/api/invitations'],
  ['post', '/api/invitations'],
  ['delete', `/api/invitations/${SOME_ID}`],
  ['get', '/api/audit'],
  ['post', '/api/members'],
  ['put', `/api/members/${SOME_ID}`],
  ['put', `/api/members/${SOME_ID}/phones`],
  ['put', `/api/members/${SOME_ID}/addresses`],
  ['put', `/api/members/${SOME_ID}/emergencyContacts`],
  ['put', `/api/members/${SOME_ID}/identifications`],
  ['post', `/api/members/${SOME_ID}/archive`],
  ['post', `/api/members/${SOME_ID}/restore`],
  ['put', `/api/members/${SOME_ID}/photo`],
  ['delete', `/api/members/${SOME_ID}/photo`],
  ['post', `/api/members/${SOME_ID}/relationships`],
  ['delete', `/api/members/${SOME_ID}/relationships/${SOME_ID}`],
  ['post', `/api/members/${SOME_ID}/events`],
  ['delete', `/api/members/${SOME_ID}/events/${SOME_ID}`],
  ['get', '/api/settings'],
  ['put', '/api/settings'],
  ['put', '/api/settings/logo'],
  ['delete', '/api/settings/logo'],
  ['get', '/api/settings/system'],
  ['get', '/api/contacts'],
  ['post', '/api/contacts'],
  ['get', `/api/contacts/${SOME_ID}`],
  ['put', `/api/contacts/${SOME_ID}`],
  ['put', `/api/contacts/${SOME_ID}/photos`],
  ['post', `/api/contacts/${SOME_ID}/archive`],
  ['post', `/api/contacts/${SOME_ID}/restore`],
  ['get', '/api/contacts/elsewhere'],
  ['put', `/api/contacts/${SOME_ID}/favourite`],
  ['post', '/api/calendar/events'],
  ['put', `/api/calendar/events/${SOME_ID}`],
  ['put', `/api/calendar/events/${SOME_ID}/photos`],
  ['post', `/api/calendar/events/${SOME_ID}/archive`],
  ['post', `/api/calendar/events/${SOME_ID}/restore`],
  ['get', '/api/emergency'],
  ['post', '/api/emergency'],
  ['get', `/api/emergency/${SOME_ID}`],
  ['put', `/api/emergency/${SOME_ID}`],
  ['put', `/api/emergency/${SOME_ID}/photos`],
  ['post', `/api/emergency/${SOME_ID}/archive`],
  ['post', `/api/emergency/${SOME_ID}/restore`],
  ['post', `/api/emergency/${SOME_ID}/conditions`],
  ['put', `/api/emergency/${SOME_ID}/conditions/${SOME_ID}`],
  ['delete', `/api/emergency/${SOME_ID}/conditions/${SOME_ID}`],
  ['post', `/api/emergency/${SOME_ID}/allergies`],
  ['put', `/api/emergency/${SOME_ID}/allergies/${SOME_ID}`],
  ['delete', `/api/emergency/${SOME_ID}/allergies/${SOME_ID}`],
  ['post', `/api/emergency/${SOME_ID}/medications`],
  ['put', `/api/emergency/${SOME_ID}/medications/${SOME_ID}`],
  ['delete', `/api/emergency/${SOME_ID}/medications/${SOME_ID}`],
  ['get', '/api/finances'],
  ['get', `/api/finances/savings`],
  ['post', `/api/finances/savings`],
  ['get', `/api/finances/savings/${SOME_ID}`],
  ['put', `/api/finances/savings/${SOME_ID}`],
  ['put', `/api/finances/savings/${SOME_ID}/photos`],
  ['post', `/api/finances/savings/${SOME_ID}/archive`],
  ['post', `/api/finances/savings/${SOME_ID}/restore`],
  ['post', `/api/finances/savings/${SOME_ID}/balances`],
  ['put', `/api/finances/savings/${SOME_ID}/balances/${SOME_ID}`],
  ['delete', `/api/finances/savings/${SOME_ID}/balances/${SOME_ID}`],
  ['get', `/api/finances/loans`],
  ['post', `/api/finances/loans`],
  ['get', `/api/finances/loans/${SOME_ID}`],
  ['put', `/api/finances/loans/${SOME_ID}`],
  ['put', `/api/finances/loans/${SOME_ID}/photos`],
  ['post', `/api/finances/loans/${SOME_ID}/archive`],
  ['post', `/api/finances/loans/${SOME_ID}/restore`],
  ['post', `/api/finances/loans/${SOME_ID}/payments`],
  ['put', `/api/finances/loans/${SOME_ID}/payments/${SOME_ID}`],
  ['delete', `/api/finances/loans/${SOME_ID}/payments/${SOME_ID}`],
  ['get', `/api/finances/commitments`],
  ['post', `/api/finances/commitments`],
  ['get', `/api/finances/commitments/${SOME_ID}`],
  ['put', `/api/finances/commitments/${SOME_ID}`],
  ['put', `/api/finances/commitments/${SOME_ID}/photos`],
  ['post', `/api/finances/commitments/${SOME_ID}/archive`],
  ['post', `/api/finances/commitments/${SOME_ID}/restore`],
  ['post', `/api/finances/commitments/${SOME_ID}/payments`],
  ['put', `/api/finances/commitments/${SOME_ID}/payments/${SOME_ID}`],
  ['delete', `/api/finances/commitments/${SOME_ID}/payments/${SOME_ID}`],
  ['get', `/api/properties`],
  ['post', `/api/properties`],
  ['get', `/api/properties/${SOME_ID}`],
  ['put', `/api/properties/${SOME_ID}`],
  ['put', `/api/properties/${SOME_ID}/photos`],
  ['post', `/api/properties/${SOME_ID}/archive`],
  ['post', `/api/properties/${SOME_ID}/restore`],
  ['post', `/api/properties/${SOME_ID}/valuations`],
  ['put', `/api/properties/${SOME_ID}/valuations/${SOME_ID}`],
  ['delete', `/api/properties/${SOME_ID}/valuations/${SOME_ID}`],
  ['post', `/api/properties/${SOME_ID}/maintenance`],
  ['put', `/api/properties/${SOME_ID}/maintenance/${SOME_ID}`],
  ['delete', `/api/properties/${SOME_ID}/maintenance/${SOME_ID}`],
  ['post', `/api/properties/${SOME_ID}/utilities`],
  ['put', `/api/properties/${SOME_ID}/utilities/${SOME_ID}`],
  ['delete', `/api/properties/${SOME_ID}/utilities/${SOME_ID}`],
  ['get', `/api/assets`],
  ['post', `/api/assets`],
  ['get', `/api/assets/${SOME_ID}`],
  ['put', `/api/assets/${SOME_ID}`],
  ['put', `/api/assets/${SOME_ID}/photos`],
  ['post', `/api/assets/${SOME_ID}/archive`],
  ['post', `/api/assets/${SOME_ID}/restore`],
  ['post', `/api/assets/${SOME_ID}/valuations`],
  ['put', `/api/assets/${SOME_ID}/valuations/${SOME_ID}`],
  ['delete', `/api/assets/${SOME_ID}/valuations/${SOME_ID}`],
  ['post', `/api/assets/${SOME_ID}/maintenance`],
  ['put', `/api/assets/${SOME_ID}/maintenance/${SOME_ID}`],
  ['delete', `/api/assets/${SOME_ID}/maintenance/${SOME_ID}`],
  ['get', `/api/subscriptions`],
  ['post', `/api/subscriptions`],
  ['get', `/api/subscriptions/${SOME_ID}`],
  ['put', `/api/subscriptions/${SOME_ID}`],
  ['put', `/api/subscriptions/${SOME_ID}/photos`],
  ['post', `/api/subscriptions/${SOME_ID}/archive`],
  ['post', `/api/subscriptions/${SOME_ID}/restore`],
  ['post', `/api/notes`],
  ['put', `/api/notes/${SOME_ID}`],
  ['put', `/api/notes/${SOME_ID}/photos`],
  ['put', `/api/notes/${SOME_ID}/pinned`],
  ['post', `/api/notes/${SOME_ID}/archive`],
  ['post', `/api/notes/${SOME_ID}/restore`],
  ['delete', `/api/notes/${SOME_ID}`],
  ['get', `/api/vehicles`],
  ['post', `/api/vehicles`],
  ['get', `/api/vehicles/${SOME_ID}`],
  ['put', `/api/vehicles/${SOME_ID}`],
  ['post', `/api/vehicles/${SOME_ID}/sold`],
  ['post', `/api/vehicles/${SOME_ID}/restore`],
  ['post', `/api/vehicles/${SOME_ID}/maintenance`],
  ['put', `/api/vehicles/${SOME_ID}/maintenance/${SOME_ID}`],
  ['delete', `/api/vehicles/${SOME_ID}/maintenance/${SOME_ID}`],
  ['post', `/api/vehicles/${SOME_ID}/tax`],
  ['put', `/api/vehicles/${SOME_ID}/tax/${SOME_ID}`],
  ['delete', `/api/vehicles/${SOME_ID}/tax/${SOME_ID}`],
  ['post', `/api/vehicles/${SOME_ID}/workshops`],
  ['put', `/api/vehicles/${SOME_ID}/workshops/${SOME_ID}`],
  ['delete', `/api/vehicles/${SOME_ID}/workshops/${SOME_ID}`],
  ['get', `/api/insurance`],
  ['post', `/api/insurance`],
  ['get', `/api/insurance/${SOME_ID}`],
  ['put', `/api/insurance/${SOME_ID}`],
  ['post', `/api/insurance/${SOME_ID}/end`],
  ['post', `/api/insurance/${SOME_ID}/restore`],
  ['post', `/api/insurance/${SOME_ID}/claims`],
  ['put', `/api/insurance/${SOME_ID}/claims/${SOME_ID}`],
  ['delete', `/api/insurance/${SOME_ID}/claims/${SOME_ID}`],
  ['post', `/api/insurance/${SOME_ID}/payments`],
  ['put', `/api/insurance/${SOME_ID}/payments/${SOME_ID}`],
  ['delete', `/api/insurance/${SOME_ID}/payments/${SOME_ID}`],
  ['get', '/api/children'],
  ['post', '/api/children'],
  ['get', `/api/children/${SOME_ID}`],
  ['put', `/api/children/${SOME_ID}`],
  ['post', `/api/children/${SOME_ID}/archive`],
  ['post', `/api/children/${SOME_ID}/restore`],
  ['post', `/api/children/${SOME_ID}/growth`],
  ['put', `/api/children/${SOME_ID}/growth/${SOME_ID}`],
  ['delete', `/api/children/${SOME_ID}/growth/${SOME_ID}`],
  ['post', `/api/children/${SOME_ID}/vaccinations`],
  ['put', `/api/children/${SOME_ID}/vaccinations/${SOME_ID}`],
  ['delete', `/api/children/${SOME_ID}/vaccinations/${SOME_ID}`],
  ['post', `/api/children/${SOME_ID}/allergies`],
  ['put', `/api/children/${SOME_ID}/allergies/${SOME_ID}`],
  ['delete', `/api/children/${SOME_ID}/allergies/${SOME_ID}`],
  ['post', `/api/children/${SOME_ID}/medications`],
  ['put', `/api/children/${SOME_ID}/medications/${SOME_ID}`],
  ['delete', `/api/children/${SOME_ID}/medications/${SOME_ID}`],
  ['post', `/api/children/${SOME_ID}/medicalRecords`],
  ['put', `/api/children/${SOME_ID}/medicalRecords/${SOME_ID}`],
  ['delete', `/api/children/${SOME_ID}/medicalRecords/${SOME_ID}`],
  ['post', `/api/children/${SOME_ID}/doctors`],
  ['put', `/api/children/${SOME_ID}/doctors/${SOME_ID}`],
  ['delete', `/api/children/${SOME_ID}/doctors/${SOME_ID}`],
  ['post', `/api/children/${SOME_ID}/schools`],
  ['put', `/api/children/${SOME_ID}/schools/${SOME_ID}`],
  ['delete', `/api/children/${SOME_ID}/schools/${SOME_ID}`],
  ['post', `/api/children/${SOME_ID}/fees`],
  ['put', `/api/children/${SOME_ID}/fees/${SOME_ID}`],
  ['delete', `/api/children/${SOME_ID}/fees/${SOME_ID}`],
  ['post', `/api/children/${SOME_ID}/milestones`],
  ['put', `/api/children/${SOME_ID}/milestones/${SOME_ID}`],
  ['delete', `/api/children/${SOME_ID}/milestones/${SOME_ID}`],
  ['post', '/api/gallery'],
  ['put', `/api/gallery/${SOME_ID}`],
  ['delete', `/api/gallery/${SOME_ID}`],
  ['put', `/api/gallery/${SOME_ID}/poster`],
  ['post', `/api/gallery/${SOME_ID}/trash`],
  ['post', `/api/gallery/${SOME_ID}/restore`],
  ['post', '/api/gallery/albums'],
  ['put', `/api/gallery/albums/${SOME_ID}`],
  ['delete', `/api/gallery/albums/${SOME_ID}`],
  ['post', `/api/gallery/albums/${SOME_ID}/media`],
  ['delete', `/api/gallery/albums/${SOME_ID}/media/${SOME_ID}`],
  ['get', '/api/documents'],
  ['post', '/api/documents'],
  ['post', '/api/documents/uploads'],
  ['get', `/api/documents/${SOME_ID}`],
  ['put', `/api/documents/${SOME_ID}`],
  ['delete', `/api/documents/${SOME_ID}`],
  ['get', `/api/documents/${SOME_ID}/content`],
  ['post', `/api/documents/${SOME_ID}/versions`],
  ['post', `/api/documents/${SOME_ID}/trash`],
  ['post', `/api/documents/${SOME_ID}/restore`],
];

/** Every role may use these unless an administrator takes it away. */
const READABLE: typeof ROUTES = [
  ['get', '/api/members'],
  ['get', '/api/members/tree'],
  ['get', `/api/members/${SOME_ID}`],
  ['get', `/api/members/${SOME_ID}/photo`],
  ['get', '/api/gallery'],
  ['get', `/api/gallery/${SOME_ID}`],
  ['get', `/api/gallery/${SOME_ID}/original`],
  ['get', `/api/gallery/${SOME_ID}/preview`],
  ['get', `/api/gallery/${SOME_ID}/thumbnail`],
  ['get', '/api/gallery/albums'],
  ['get', `/api/gallery/albums/${SOME_ID}`],
  ['get', '/api/calendar'],
  ['get', '/api/calendar/events'],
  ['get', `/api/calendar/events/${SOME_ID}`],
  ['put', `/api/gallery/${SOME_ID}/favourite`],
  ['delete', `/api/gallery/${SOME_ID}/favourite`],
  ['get', '/api/notes'],
  ['get', `/api/notes/${SOME_ID}`],
  ['put', `/api/notes/${SOME_ID}/favourite`],
];

/** Everyone with an account may use these. The answer depends on what the person may see. */
const LOGIN_ONLY: typeof ROUTES = [
  ['get', '/api/reminders'],
  ['put', '/api/reminders/settings'],
  ['post', '/api/reminders/hide'],
  ['post', '/api/reminders/show-all'],
  ['get', '/api/dashboard'],
  ['get', '/api/auth/sessions'],
  ['delete', `/api/auth/sessions/${SOME_ID}`],
  ['post', '/api/auth/password/change'],
  ['post', '/api/auth/mfa/setup'],
  ['post', '/api/auth/mfa/confirm'],
  ['post', '/api/auth/mfa/disable'],
];

/** Works without a login, on purpose. Keep this list as short as possible. */
const PUBLIC: typeof ROUTES = [
  ['get', '/api/health/live'],
  ['get', '/api/health/ready'],
  ['get', '/api/settings/public'],
  ['get', '/api/settings/logo'],
  ['get', '/api/auth/session'],
  ['post', '/api/auth/login'],
  ['post', '/api/auth/login/mfa'],
  ['post', '/api/auth/logout'],
  ['post', '/api/auth/password/forgot'],
  ['post', '/api/auth/password/reset'],
  ['post', '/api/invitations/lookup'],
  ['post', '/api/invitations/accept'],
  ['get', '/sw.js'],
  ['get', '/version.json'],
];

describe('every protected route', () => {
  it.each(ROUTES)('%s %s needs a login and a permission', async (method, path) => {
    expect((await request(f.test.app)[method](path)).status).toBe(401);
    const child = await f.person('child');
    expect((await child.as[method](path)).status).toBe(403);
  });
});

describe('routes every role may use by default', () => {
  it.each(READABLE)('%s %s needs a login and the view permission', async (method, path) => {
    expect((await request(f.test.app)[method](path)).status).toBe(401);
    const child = await f.person('child', {
      deny: ['members.view', 'gallery.view', 'calendar.view', 'notes.view'],
    });
    expect((await child.as[method](path)).status).toBe(403);
  });

  it.each(LOGIN_ONLY)('%s %s needs a login', async (method, path) => {
    expect((await request(f.test.app)[method](path)).status).toBe(401);
  });
});

interface Layer {
  match: (path: string) => false | { path: string };
  route?: { path: string; methods: Record<string, boolean> };
  handle: { stack?: Layer[] };
}

describe('the lists above', () => {
  /** All routes that the app really has, found by looking into Express. */
  const routesIn = (stack: Layer[]): { layer: Layer; method: string }[] =>
    stack.flatMap((layer) =>
      layer.route
        ? Object.keys(layer.route.methods).map((method) => ({ layer, method }))
        : routesIn(layer.handle.stack ?? []),
    );
  /** The route that answers this address, found in the same order as Express does. */
  const answering = (stack: Layer[], method: string, path: string): Layer | undefined => {
    for (const layer of stack) {
      const match = layer.match(path);
      if (!match) continue;
      if (layer.route) {
        if (layer.route.methods[method]) return layer;
      } else if (layer.handle.stack) {
        const rest = path.slice(match.path.length) || '/';
        const found = answering(layer.handle.stack, method, rest);
        if (found) return found;
      }
    }
    return undefined;
  };

  it('contain every route of the app, so none can be forgotten', () => {
    const { stack } = f.test.app.router as unknown as { stack: Layer[] };
    const covered = new Set<string>();
    const known = new Map<Layer, number>();
    const all = routesIn(stack);
    all.forEach(({ layer }) => known.set(layer, known.get(layer) ?? known.size));
    const unknown: string[] = [];
    for (const [method, path] of [...ROUTES, ...READABLE, ...LOGIN_ONLY, ...PUBLIC]) {
      const layer = answering(stack, method, path);
      if (layer) covered.add(`${known.get(layer)} ${method}`);
      else unknown.push(`${method} ${path}`);
    }
    expect(all.length).toBeGreaterThan(200);
    expect(unknown).toEqual([]);
    const forgotten = all
      .filter(({ layer, method }) => !covered.has(`${known.get(layer)} ${method}`))
      .map(({ layer, method }) => `${method} ${layer.route!.path}`);
    // The Emergency page answers these two itself, before the shared ones, to log each visit.
    // One more entry here is a route that is missing in the lists.
    expect(forgotten).toEqual(['get /', 'get /:id']);
  });
});

describe('family isolation', () => {
  it('hides other families completely, even from a Super Admin', async () => {
    const admin = await f.person('super_admin');
    const familyId = await f.createFamily('Other');
    const stranger = await f.person('viewer', { familyId });
    const strangerAdmin = await f.person('super_admin', { familyId });
    await strangerAdmin.as
      .post('/api/invitations')
      .send({ email: 'other-family@example.com', role: 'child' });
    const { rows } = await f.db.owner.query<{ id: string }>(
      'SELECT id FROM invitations WHERE family_id = $1',
      [familyId],
    );

    const url = `/api/users/${stranger.id}`;
    const responses = await Promise.all([
      admin.as.get(url),
      admin.as.patch(url).send({ role: 'child' }),
      admin.as.put(`${url}/permissions`).send({ permissions: { 'users.view': true } }),
      admin.as.post(`${url}/logout`),
      admin.as.post(`${url}/password-reset`),
      admin.as.delete(`/api/invitations/${rows[0]!.id}`),
    ]);
    expect(responses.map((response) => response.status)).toEqual([404, 404, 404, 404, 404, 404]);

    for (const path of ['/api/users', '/api/invitations', '/api/audit']) {
      const { text } = await admin.as.get(path);
      expect(text).not.toContain(stranger.id);
      expect(text).not.toContain('other-family@example.com');
    }
    expect((await stranger.as.get('/api/auth/session')).body).toMatchObject({
      data: { user: { role: 'viewer' } },
    });
  });
});

describe('privilege escalation', () => {
  it('blocks changes to equal or higher roles and to oneself', async () => {
    const admin = await f.person('family_admin');
    const equal = await f.person('family_admin');
    const boss = await f.person('super_admin');
    const change = async (id: string, body: object) =>
      (await admin.as.patch(`/api/users/${id}`).send(body)).status;
    expect(await change(equal.id, { isActive: false })).toBe(403);
    expect(await change(boss.id, { role: 'child' })).toBe(403);
    expect(await change(admin.id, { role: 'super_admin' })).toBe(409);
    const child = await f.person('child');
    expect(await change(child.id, { role: 'family_admin' })).toBe(403);
  });

  it('does not let anyone grant a permission they lack', async () => {
    const admin = await f.person('family_admin', { deny: ['audit.view'] });
    const child = await f.person('child');
    const response = await admin.as
      .put(`/api/users/${child.id}/permissions`)
      .send({ permissions: { 'users.view': true, 'audit.view': true } });
    expect(response.status).toBe(403);
    // Nothing is half-applied.
    expect((await child.as.get('/api/users')).status).toBe(403);
  });

  it('rejects unknown fields and permissions', async () => {
    const admin = await f.person('super_admin');
    const child = await f.person('child');
    const url = `/api/users/${child.id}`;
    expect((await admin.as.patch(url).send({ family_id: SOME_ID })).status).toBe(400);
    const permissions = { 'system.everything': true };
    expect((await admin.as.put(`${url}/permissions`).send({ permissions })).status).toBe(400);
    expect((await admin.as.get('/api/users/not-an-id')).status).toBe(404);
  });
});
