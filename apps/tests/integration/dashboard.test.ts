import { expect, it } from 'vitest';
import { memberSummary } from '../../backend/src/modules/dashboard/dashboard.repository.js';
import { todayIn } from '../../backend/src/modules/settings/settings.service.js';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
async function add(person: Person, fullName: string, more: object = {}): Promise<string> {
  const response = await person.as.post('/api/members').send({ fullName, ...more });
  expect(response.status).toBe(201);
  return (response.body as { data: { id: string } }).data.id;
}

it('shows each person only what they may see', async () => {
  const admin = await f.person('super_admin');
  const viewer = await f.person('viewer');
  const nobody = await f.person('child', {
    deny: ['members.view', 'gallery.view', 'calendar.view', 'notes.view'],
  });
  const stranger = await f.person('super_admin', { familyId: await f.createFamily() });
  const id = await add(admin, 'Aminah');
  const items = [{ type: 'passport', number: 'A12345678', expiresOn: '2020-01-01' }];
  const saved = await admin.as
    .put(`/api/members/${id}/identifications`)
    .send({ version: 1, items });
  expect(saved.status).toBe(204);
  const upload = await admin.as
    .post('/api/documents/uploads')
    .set('Content-Type', 'application/octet-stream')
    .set('X-File-Name', 'a.txt')
    .send(Buffer.from('hidden'));
  await admin.as.post('/api/documents').send({
    title: 'Blood test',
    category: 'medical',
    expiresOn: '2020-01-01',
    uploadId: (upload.body as { data: { upload: { id: string } } }).data.upload.id,
  });

  const full = await admin.as.get('/api/dashboard');
  expect(full.body).toMatchObject({
    data: {
      members: { count: 1 },
      identifications: [{ memberId: id, type: 'passport', expiresOn: '2020-01-01' }],
      documents: {
        count: 1,
        recent: [{ title: 'Blood test' }],
        expiring: [{ title: 'Blood test' }],
      },
      due: [
        { source: 'identity', id, title: 'Aminah', detail: 'passport', date: '2020-01-01' },
        { source: 'document', title: 'Blood test', date: '2020-01-01' },
      ],
      activity: [{ action: 'documents.created' }, {}, {}],
    },
  });
  expect(full.text).not.toContain('A12345678');

  const limited = await viewer.as.get('/api/dashboard');
  expect((limited.body as { data: object }).data).toEqual({
    members: { count: 1, birthdays: [] },
    notes: [],
    documents: { count: 0, recent: [], expiring: [] },
    gallery: { photos: 0, videos: 0, newest: [] },
    children: {},
    events: [],
    due: [],
  });
  expect((await nobody.as.get('/api/dashboard')).body).toEqual({ data: {} });
  expect((await stranger.as.get('/api/dashboard')).body).toMatchObject({
    data: { members: { count: 0 }, identifications: [], documents: { count: 0 } },
  });
  expect((await admin.as.get('/api/dashboard').set('Cookie', 'fv_session=x')).status).toBe(401);
});

it('finds upcoming birthdays, also today, across the new year and on 29 February', async () => {
  const adult = await f.person('adult');
  await add(adult, 'Today', { dateOfBirth: '1990-12-23' });
  await add(adult, 'January', { dateOfBirth: '2000-01-05' });
  await add(adult, 'Leap', { dateOfBirth: '2004-02-29' });
  await add(adult, 'Yesterday', { dateOfBirth: '1990-12-22' });
  await add(adult, 'Newborn', { dateOfBirth: '2025-12-23' });
  await add(adult, 'Late', { dateOfBirth: '1940-12-25', dateOfDeath: '2020-01-01' });
  const find = async (today: string, days: number) =>
    (await memberSummary(f.test.pool, f.familyId, today, days, 10)).birthdays.map(
      ({ fullName, date, turns }) => `${fullName} ${date} ${turns}`,
    );
  expect(await find('2025-12-23', 30)).toEqual(['Today 2025-12-23 35', 'January 2026-01-05 26']);
  expect(await find('2026-02-28', 0)).toEqual(['Leap 2026-02-28 22']);
  expect(await find('2026-03-01', 0)).toEqual([]);
  expect(await find('2028-02-28', 1)).toEqual(['Leap 2028-02-29 24']);
});

it('knows the date where the family lives', () => {
  expect(todayIn('Pacific/Kiritimati') > todayIn('Pacific/Pago_Pago')).toBe(true);
  expect(Date.parse(todayIn('UTC', 90)) - Date.parse(todayIn('UTC'))).toBe(90 * 86_400_000);
});
