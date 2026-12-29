import { createHash } from 'node:crypto';
import type pg from 'pg';
import type { Logger } from 'pino';
import type { Mailer } from '../../services/mail/mailer.js';
import { findUserById, toPublicUser } from '../auth/auth.repository.js';
import type { AuthContext } from '../auth/auth.types.js';
import type { CalendarService } from '../calendar/calendar.service.js';
import {
  byDate,
  SECTION_OF,
  type DatedItem,
  type DatesService,
  type Section,
} from '../calendar/dates.service.js';
import { addDays } from '../calendar/recurrence.js';
import { todayIn, type SettingsService } from '../settings/settings.service.js';
import * as repository from './reminders.repository.js';
import type { Recipient } from './reminders.repository.js';
import type { ReminderSettings } from './reminders.schemas.js';

const MANY = 500;
/** The earliest a reminder for an event can be. */
const EVENT_DAYS = 60;
/** There is nothing to prepare for a birthday months ahead. */
const BIRTHDAY_DAYS = 7;
/** Not before this hour where the family lives. */
const EMAIL_HOUR = 7;

/** For the email, which has no names or details in it. */
const LABELS: Record<Section | 'events', string> = {
  events: 'Events',
  birthdays: 'Birthdays',
  documents: 'Documents and IDs',
  children: 'Children',
  insurance: 'Insurance',
  vehicles: 'Vehicles',
  property: 'Property',
  inventory: 'Warranties',
  subscriptions: 'Subscriptions',
  finances: 'Finances',
  emergency: 'Emergency information',
};

export interface Reminder extends Omit<DatedItem, 'source'> {
  source: DatedItem['source'] | 'event';
  section: Section | 'events';
  time: string | null;
  /** What it is about and its date, as a hash. Used to hide it. */
  item: string;
}

const hash = (...parts: (string | null)[]) =>
  createHash('sha256').update(JSON.stringify(parts)).digest('hex');

/**
 * What each person should think of now. Worked out from the calendar and the dates of other
 * pages every time, so it always follows what someone may see and what has been done since.
 */
export class RemindersService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly settings: Pick<SettingsService, 'current'>,
    private readonly calendar: CalendarService,
    private readonly dates: DatesService,
    private readonly mailer: Mailer,
    private readonly appUrl: string,
    private readonly logger: Logger,
  ) {}

  async overview(auth: AuthContext) {
    const { id } = auth.user;
    const [chosen, hidden] = await Promise.all([
      repository.findSettings(this.pool, id),
      repository.findHidden(this.pool, id),
    ]);
    const all = await this.collect(auth, chosen);
    const reminders = all.filter(({ item }) => !hidden.has(item));
    return {
      reminders,
      hidden: all.length - reminders.length,
      settings: chosen,
      emailAvailable: this.mailer.enabled,
    };
  }

  async saveSettings(auth: AuthContext, input: ReminderSettings): Promise<void> {
    await repository.saveSettings(this.pool, ownerOf(auth), input);
  }

  /** Only for this person. Things stay on the start page until they are done. */
  async hide(auth: AuthContext, items: string[]): Promise<void> {
    const known = await this.collect(auth, await repository.findSettings(this.pool, auth.user.id));
    const usable = known.map(({ item }) => item).filter((item) => items.includes(item));
    await repository.hide(this.pool, ownerOf(auth), [...new Set(usable)]);
  }

  async showAll(auth: AuthContext): Promise<void> {
    await repository.showAll(this.pool, auth.user.id);
  }

  private async collect(
    auth: AuthContext,
    { leadDays, muted }: ReminderSettings,
  ): Promise<Reminder[]> {
    const { modules, general } = this.settings.current;
    const today = todayIn(general.timezone);
    const seesEvents = modules.calendar && auth.user.permissions.includes('calendar.view');
    const [due, birthdays, events] = await Promise.all([
      this.dates.due(auth, addDays(today, leadDays), MANY),
      this.dates.birthdays(auth, today, addDays(today, Math.min(leadDays, BIRTHDAY_DAYS))),
      seesEvents ? this.calendar.between(auth, today, addDays(today, EVENT_DAYS)) : [],
    ]);
    const fromPages = [...birthdays, ...due]
      .map((found) => ({
        ...found,
        section: SECTION_OF[found.source],
        time: null,
        item: hash(found.source, found.id, found.title, found.detail, found.date),
      }))
      .filter(({ section }) => !muted.includes(section));
    const fromCalendar = events
      .filter(
        ({ remindDays, startsOn }) =>
          remindDays !== null && addDays(startsOn, -remindDays) <= today,
      )
      // Of a repeating event only the next time.
      .filter(({ id }, index, all) => all.findIndex((other) => other.id === id) === index)
      .map((event) => ({
        source: 'event' as const,
        section: 'events' as const,
        id: event.id,
        title: event.name,
        detail: event.kind,
        date: event.startsOn,
        time: event.startTime,
        item: hash('event', event.id, event.startsOn),
      }));
    return [...fromCalendar, ...fromPages].sort(byDate);
  }

  /** Called every hour. Returns how many emails were sent. */
  async sendEmails(now = new Date()): Promise<number> {
    const { modules, general } = this.settings.current;
    if (!modules.reminders || !this.mailer.enabled) return 0;
    const { timezone } = general;
    const hour = Number(
      now.toLocaleString('en-GB', { timeZone: timezone, hour: '2-digit', hourCycle: 'h23' }),
    );
    if (hour < EMAIL_HOUR) return 0;
    const today = now.toLocaleDateString('sv', { timeZone: timezone });
    const isMonday = new Date(`${today}T00:00:00Z`).getUTCDay() === 1;
    let sent = 0;
    for (const recipient of await repository.findRecipients(this.pool, today)) {
      const { email, lastEmailedOn } = recipient;
      // Also when the server was off on Monday.
      const waited = lastEmailedOn !== null && lastEmailedOn <= addDays(today, -7);
      if (email === 'weekly' && !isMonday && !waited) continue;
      try {
        if (await this.sendEmail(recipient, today)) sent++;
      } catch (error) {
        // One wrong address must not stop the others.
        this.logger.error({ reason: (error as Error).message }, 'A reminder email was not sent');
      }
    }
    return sent;
  }

  private async sendEmail(recipient: Recipient, today: string): Promise<boolean> {
    const user = await findUserById(this.pool, recipient.userId);
    if (!user) return false;
    const { reminders } = await this.overview({ sessionId: '', user: toPublicUser(user) });
    const items = reminders.map(({ item }) => item);
    if (!(await repository.claimEmail(this.pool, user.id, today, items))) return false;
    const isNew = items.some((item) => !recipient.emailed.includes(item));
    if (!items.length || (recipient.email === 'daily' && !isNew)) return false;

    const { appName } = this.settings.current.general;
    const counts = Map.groupBy(reminders, ({ section }) => section);
    try {
      await this.mailer.send({
        to: user.email,
        subject: `${appName}: ${items.length} ${items.length === 1 ? 'reminder' : 'reminders'}`,
        text: [
          `Hello ${user.displayName},`,
          `There is something to think of in ${appName}:`,
          [...counts].map(([section, list]) => `- ${LABELS[section]}: ${list.length}`).join('\n'),
          `See what it is, after logging in:\n${this.appUrl}/#/reminders`,
          'To keep your family private, this email contains no names or details. You can change or stop these emails on the same page.',
        ].join('\n\n'),
      });
    } catch (error) {
      await repository.releaseEmail(this.pool, recipient);
      throw error;
    }
    return true;
  }
}

const ownerOf = ({ user }: AuthContext) => ({ userId: user.id, familyId: user.familyId });
