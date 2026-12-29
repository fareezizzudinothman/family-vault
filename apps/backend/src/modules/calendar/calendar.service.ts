import type pg from 'pg';
import { AppError } from '../../utils/app-error.js';
import { conflict } from '../../utils/rows.js';
import type { AuthContext } from '../auth/auth.types.js';
import { OwnedItems } from '../records/owned-items.js';
import type { SettingsService } from '../settings/settings.service.js';
import * as repository from './calendar.repository.js';
import type { CalendarEvent } from './calendar.repository.js';
import type { EventInput } from './calendar.schemas.js';
import { byDate, type DatesService } from './dates.service.js';
import { occurrences } from './recurrence.js';

/** More than a family can have in a year. */
const MANY = 500;

type Private = Pick<CalendarEvent, 'visibility' | 'kind' | 'createdBy'>;

/** Private events are only for whoever added them, and medical ones need a permission. */
function maySee(auth: AuthContext, { visibility, kind, createdBy }: Private): boolean {
  const { id, permissions } = auth.user;
  if (createdBy === id) return true;
  return (
    visibility === 'family' && (kind !== 'medical' || permissions.includes('calendar.medical'))
  );
}

export class CalendarService extends OwnedItems<CalendarEvent, EventInput, never> {
  constructor(
    pool: pg.Pool,
    settings: Pick<SettingsService, 'current'>,
    private readonly dates: DatesService,
  ) {
    super(pool, settings, {
      table: 'calendar_events',
      singular: 'calendar_event',
      columns: repository.EVENT_COLUMNS,
      records: {},
      conflicts: {
        calendar_event_members_member_fkey: ['memberIds', 'A chosen person was not found.'],
      },
    });
  }

  protected load(familyId: string, id?: string) {
    return repository.findEvents(this.pool, familyId, id);
  }

  /** Also used before every change, so nobody can change what they do not see. */
  protected override async find(auth: AuthContext, id: string): Promise<CalendarEvent> {
    const event = await super.find(auth, id);
    if (!maySee(auth, event)) throw new AppError(404, 'NOT_FOUND', 'This was not found.');
    return event;
  }

  override async list(auth: AuthContext) {
    return (await super.list(auth)).filter((event) => maySee(auth, event));
  }

  protected override present(event: CalendarEvent, auth: AuthContext): CalendarEvent {
    return auth.user.permissions.includes('members.view') ? event : { ...event, people: [] };
  }

  protected override afterSave(
    db: pg.PoolClient,
    familyId: string,
    id: string,
    { memberIds }: EventInput,
  ) {
    return repository.setPeople(db, familyId, id, memberIds);
  }

  /** Nobody can hide an event of someone else from themselves, which would lose it. */
  override async update(
    auth: AuthContext,
    id: string,
    version: number,
    input: EventInput,
    ip: string,
  ): Promise<void> {
    const { createdBy, people } = await this.find(auth, id);
    if (!maySee(auth, { ...input, createdBy })) {
      throw input.visibility === 'private'
        ? conflict('visibility', 'Only the person who added this can make it private.')
        : conflict('kind', 'You are not allowed to see medical appointments of others.');
    }
    // Whoever cannot see the people sends none, and must not remove them that way.
    const memberIds = auth.user.permissions.includes('members.view')
      ? input.memberIds
      : people.map((person) => person.id);
    await super.update(auth, id, version, { ...input, memberIds }, ip);
  }

  /** Every time an event takes place between two days, in order. */
  async between(auth: AuthContext, from: string, to: string) {
    const events = await repository.findEventsBetween(this.pool, auth.user.familyId, from, to);
    return events
      .filter((event) => maySee(auth, event))
      .flatMap((event) => {
        const { id, name, kind, visibility, startTime, endTime, place, remindDays } = event;
        return occurrences(event, from, to).map((time) => ({
          id,
          name,
          kind,
          private: visibility === 'private',
          startTime,
          endTime,
          place,
          remindDays,
          repeats: event.repeat !== 'none',
          /** Which anniversary it is. */
          years:
            kind === 'anniversary'
              ? Number(time.startsOn.slice(0, 4)) - Number(event.startsOn.slice(0, 4))
              : 0,
          ...time,
        }));
      })
      .sort((a, b) =>
        `${a.startsOn}${a.startTime ?? ''}${a.name}`.localeCompare(
          `${b.startsOn}${b.startTime ?? ''}${b.name}`,
        ),
      );
  }

  /** Events, birthdays and what has to be done, for the calendar. */
  async overview(auth: AuthContext, from: string, to: string) {
    const [events, birthdays, due] = await Promise.all([
      this.between(auth, from, to),
      this.dates.birthdays(auth, from, to),
      this.dates.due(auth, to, MANY),
    ]);
    return {
      events,
      dates: [...birthdays, ...due.filter(({ date }) => date >= from)].sort(byDate),
    };
  }
}
