import { afterEach, expect, it, vi } from 'vitest';
import { addDays } from '../../backend/src/modules/calendar/recurrence.js';
import { todayIn } from '../../backend/src/modules/settings/settings.service.js';
import { createServices } from '../../backend/src/services.js';
import type { MailMessage } from '../../backend/src/services/mail/mailer.js';
import { createLogger } from '../../backend/src/utils/logger.js';
import { useFamilyFixture, type Person } from '../helpers/family.js';

const f = useFamilyFixture();
const REMINDERS = '/api/reminders';
const today = todayIn('Asia/Kuala_Lumpur');
const day = (days: number) => addDays(today, days);
/** Half past nine in Malaysia. */
const morning = (date: string) => new Date(`${date}T01:30:00Z`);
interface Overview {
  reminders: { title: string; item: string; date: string; source: string }[];
  hidden: number;
  settings: object;
  emailAvailable: boolean;
}

afterEach(async () => {
  // Emails go to everyone who wants them, so people of earlier tests must not count.
  await f.db.owner.query('DELETE FROM reminder_settings');
});

async function create(person: Person, address: string, body: object): Promise<string> {
  const response = await person.as.post(address).send(body);
  expect([address, response.status, response.text]).toEqual([address, 201, response.text]);
  return (response.body as { data: { id: string } }).data.id;
}
const addEvent = (person: Person, name: string, startsOn: string, more: object = {}) =>
  create(person, '/api/calendar/events', {
    name,
    kind: 'family',
    visibility: 'family',
    startsOn,
    repeat: 'none',
    remindDays: 3,
    ...more,
  });
const addPolicy = (person: Person, provider: string, expiresOn: string) =>
  create(person, '/api/insurance', { category: 'life', frequency: 'yearly', provider, expiresOn });
async function overview(person: Person) {
  const response = await person.as.get(REMINDERS);
  expect(response.status).toBe(200);
  return (response.body as { data: Overview }).data;
}
const titles = async (person: Person) => (await overview(person)).reminders.map((r) => r.title);
const choose = async (person: Person, settings: object) => {
  const body = { email: 'off', leadDays: 30, muted: [], ...settings };
  expect((await person.as.put(`${REMINDERS}/settings`).send(body)).status).toBe(204);
};
function sender(send?: (message: MailMessage) => Promise<void>, enabled = true) {
  const { pool, storage, settings } = f.test;
  const mails: MailMessage[] = [];
  const logs: string[] = [];
  const { reminders } = createServices({
    pool,
    storage,
    settings,
    mailer: { enabled, send: send ?? ((mail) => Promise.resolve(void mails.push(mail))) },
    logger: createLogger('info', { write: (line: string) => void logs.push(line) }),
    appUrl: 'https://vault.example',
  });
  return { mails, logs, run: (date: Date) => reminders.sendEmails(date) };
}

it('reminds of events, birthdays and dates in time', async () => {
  const adult = await f.person('adult');
  await addEvent(adult, 'In 3 days', day(3));
  await addEvent(adult, 'In 4 days', day(4));
  await addEvent(adult, 'Without', day(1), { remindDays: '' });
  await addEvent(adult, 'Weekly', day(-7), { repeat: 'weekly', remindDays: 10 });
  await addEvent(adult, 'Yesterday', day(-1));
  await addEvent(adult, 'Still going on', day(-1), { endsOn: day(1) });
  await addPolicy(adult, 'Late', day(-10));
  await addPolicy(adult, 'In 30 days', day(30));
  await addPolicy(adult, 'In 31 days', day(31));
  await create(adult, '/api/members', {
    fullName: 'Birthday',
    dateOfBirth: `2000${day(7).slice(4)}`,
  });
  await create(adult, '/api/members', { fullName: 'Later', dateOfBirth: `2000${day(8).slice(4)}` });

  const found = await overview(adult);
  expect(found.reminders.map(({ title }) => title)).toEqual([
    'Late',
    'Still going on',
    'Weekly',
    'In 3 days',
    'Birthday',
    'In 30 days',
  ]);
  expect(found.reminders[2]).toMatchObject({ date: today, source: 'event' });
  expect(found).toMatchObject({
    hidden: 0,
    emailAvailable: true,
    settings: { email: 'off', leadDays: 30, muted: [] },
  });

  await choose(adult, { leadDays: 31, muted: ['birthdays', 'birthdays'] });
  expect((await overview(adult)).settings).toEqual({
    email: 'off',
    leadDays: 31,
    muted: ['birthdays'],
  });
  expect(await titles(adult)).toContain('In 31 days');
  expect(await titles(adult)).not.toContain('Birthday');
});

it('follows what someone may see and which modules are on', async () => {
  const adult = await f.person('adult');
  await addEvent(adult, 'Clinic', day(0), { kind: 'medical' });
  await addEvent(adult, 'Gift', day(0), { visibility: 'private' });
  await addEvent(adult, 'Picnic', day(0));
  await addPolicy(adult, 'Policy', day(0));
  expect((await titles(adult)).sort()).toEqual(['Clinic', 'Gift', 'Picnic', 'Policy']);
  expect(await titles(await f.person('viewer'))).toEqual(['Picnic']);
  expect(await titles(await f.person('child', { deny: ['calendar.view'] }))).toEqual([]);
  const stranger = await f.person('super_admin', { familyId: await f.createFamily('Other') });
  expect(await titles(stranger)).toEqual([]);

  const { settings } = f.test;
  const before = settings.current;
  settings.current = { ...before, modules: { ...before.modules, calendar: false } };
  expect(await titles(adult)).toEqual(['Policy']);
  settings.current = before;
});

it('hides a reminder only for one person, and until its date changes', async () => {
  const [adult, other] = [await f.person('adult'), await f.person('adult')];
  const id = await addEvent(adult, 'Picnic', day(1));
  await addPolicy(adult, 'Policy', day(5));
  const hide = (items: string[]) => adult.as.post(`${REMINDERS}/hide`).send({ items });
  const picnic = (await overview(adult)).reminders[0]!.item;
  expect((await hide([picnic])).status).toBe(204);
  expect((await hide([picnic])).status).toBe(204);
  expect(await overview(adult)).toMatchObject({ hidden: 1, reminders: [{ title: 'Policy' }] });
  expect(await titles(other)).toEqual(['Picnic', 'Policy']);

  // Only what is on the list can be hidden.
  await hide(['a'.repeat(64)]);
  const { rows } = await f.db.owner.query('SELECT 1 FROM hidden_reminders WHERE user_id = $1', [
    adult.id,
  ]);
  expect(rows).toHaveLength(1);
  for (const items of [[], ['x'], 'x']) {
    expect((await adult.as.post(`${REMINDERS}/hide`).send({ items })).status).toBe(400);
  }

  const moved = {
    name: 'Picnic',
    kind: 'family',
    visibility: 'family',
    repeat: 'none',
    remindDays: 3,
    startsOn: day(2),
    version: 1,
  };
  await adult.as.put(`/api/calendar/events/${id}`).send(moved);
  expect(await titles(adult)).toEqual(['Picnic', 'Policy']);
  await hide((await overview(adult)).reminders.map(({ item }) => item));
  expect(await titles(adult)).toEqual([]);
  await adult.as.post(`${REMINDERS}/show-all`);
  expect(await titles(adult)).toEqual(['Picnic', 'Policy']);
});

it('refuses wrong settings', async () => {
  const adult = await f.person('adult');
  for (const wrong of [{ email: 'hourly' }, { leadDays: 0 }, { muted: ['events'] }]) {
    const body = { email: 'off', leadDays: 30, muted: [], ...wrong };
    expect((await adult.as.put(`${REMINDERS}/settings`).send(body)).status).toBe(400);
  }
});

it('sends an email a day without private details, only when something is new', async () => {
  const [adult, without] = [await f.person('adult'), await f.person('adult')];
  await addEvent(adult, 'Secret party', day(1), { remindDays: 10 });
  await addPolicy(adult, 'Contoh Life', day(5));
  await choose(adult, { email: 'daily' });
  await choose(without, { email: 'off' });
  const { mails, logs, run } = sender();

  expect(await run(new Date(`${today}T06:59:00+08:00`))).toBe(0);
  // Two servers at the same moment still send only one.
  const sent = await Promise.all([run(morning(today)), run(morning(today))]);
  expect(sent[0] + sent[1]).toBe(1);
  expect(mails).toHaveLength(1);
  expect(mails[0]).toMatchObject({ to: adult.email, subject: 'Family Vault: 2 reminders' });
  expect(mails[0]!.text).toContain('- Events: 1\n- Insurance: 1');
  expect(mails[0]!.text).toContain('https://vault.example/#/reminders');
  expect(mails[0]!.text).not.toMatch(/Secret|Contoh/);
  expect(logs.join()).not.toContain(adult.email);

  expect(await run(morning(today))).toBe(0);
  expect(await run(morning(day(1)))).toBe(0);
  await addPolicy(adult, 'Another', day(6));
  expect(await run(morning(day(2)))).toBe(1);
  expect(mails[1]!.subject).toContain('3 reminders');
});

it('sends weekly emails on Monday, or as soon as possible after it', async () => {
  const adult = await f.person('adult');
  await addPolicy(adult, 'Policy', day(5));
  await choose(adult, { email: 'weekly' });
  const { run } = sender();
  // 4 January 2027 is a Monday.
  expect(await run(morning('2027-01-03'))).toBe(0);
  expect(await run(morning('2027-01-04'))).toBe(1);
  expect(await run(morning('2027-01-10'))).toBe(0);
  expect(await run(morning('2027-01-12'))).toBe(1);
});

it('tries again after a failure, and leaves out people without access', async () => {
  const [adult, former] = [await f.person('adult'), await f.person('adult')];
  await addPolicy(adult, 'Policy', day(5));
  await choose(adult, { email: 'daily' });
  await choose(former, { email: 'daily' });
  await f.db.owner.query('UPDATE users SET is_active = false WHERE id = $1', [former.id]);

  const send = vi.fn(() => Promise.reject(new Error('Mail server is down')));
  const broken = sender(send);
  expect(await broken.run(morning(today))).toBe(0);
  expect(send).toHaveBeenCalledTimes(1);
  expect(broken.logs.join()).toContain('Mail server is down');
  expect(await sender(undefined, false).run(morning(today))).toBe(0);

  const { settings } = f.test;
  const before = settings.current;
  settings.current = { ...before, modules: { ...before.modules, reminders: false } };
  expect(await sender().run(morning(today))).toBe(0);
  settings.current = before;

  const { mails, run } = sender();
  expect(await run(morning(today))).toBe(1);
  expect(mails.map(({ to }) => to)).toEqual([adult.email]);
  expect(mails[0]!.subject).toBe('Family Vault: 1 reminder');
});
