import { z } from 'zod';
import { date, optional, requiredText, text } from '../../utils/fields.js';
import { linkedIds } from '../records/owned-items.routes.js';
import { daysBetween, REPEATS, shortestStep } from './recurrence.js';

export const EVENT_KINDS = [
  'family',
  'school',
  'medical',
  'anniversary',
  'vacation',
  'other',
] as const;
const MAX_LENGTH_DAYS = 366;
const MAX_RANGE_DAYS = 400;

const time = optional(
  z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time, such as 14:30.'),
);

export const eventSchema = z
  .object({
    name: requiredText(150, 'Enter what it is.'),
    kind: z.enum(EVENT_KINDS),
    visibility: z.enum(['family', 'private']),
    startsOn: date,
    startTime: time,
    endsOn: optional(date),
    endTime: time,
    repeat: z.enum(REPEATS),
    repeatUntil: optional(date),
    remindDays: optional(z.coerce.number().int().min(0).max(60)),
    place: text(300),
    notes: text(2000),
    memberIds: linkedIds,
    documentIds: linkedIds,
  })
  .transform((event) => ({
    ...event,
    endsOn: event.endsOn === event.startsOn ? null : event.endsOn,
    repeatUntil: event.repeat === 'none' ? null : event.repeatUntil,
  }))
  .superRefine((event, context) => {
    const refuse = (field: string, message: string) =>
      context.addIssue({ code: 'custom', path: [field], message });
    const { startsOn, endsOn, startTime, endTime, repeat, repeatUntil } = event;
    const length = endsOn ? daysBetween(startsOn, endsOn) : 0;
    if (length < 0) refuse('endsOn', 'This is before the start.');
    else if (length > MAX_LENGTH_DAYS) refuse('endsOn', 'This is more than a year.');
    else if (length >= shortestStep(repeat)) {
      refuse('repeat', 'It would start again before it has ended.');
    }
    if (endTime && !startTime) refuse('startTime', 'Enter when it starts, too.');
    else if (endTime && !endsOn && endTime <= startTime!) {
      refuse('endTime', 'This is not after the start.');
    }
    if (repeatUntil && repeatUntil < startsOn) refuse('repeatUntil', 'This is before the start.');
  });
export type EventInput = z.infer<typeof eventSchema>;

export const rangeSchema = z
  .object({ from: date, to: date })
  .refine(({ from, to }) => from <= to && daysBetween(from, to) <= MAX_RANGE_DAYS, {
    path: ['to'],
    message: `Choose at most ${MAX_RANGE_DAYS} days.`,
  });
