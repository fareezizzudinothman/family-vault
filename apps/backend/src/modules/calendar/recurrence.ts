export const REPEATS = ['none', 'daily', 'weekly', 'fortnightly', 'monthly', 'yearly'] as const;
export type Repeat = (typeof REPEATS)[number];

/** All dates are `YYYY-MM-DD`, without a time zone. */
export interface Repeating {
  startsOn: string;
  endsOn: string | null;
  repeat: Repeat;
  repeatUntil: string | null;
}
export interface Occurrence {
  startsOn: string;
  endsOn: string;
}

const DAY_MS = 86_400_000;
const STEP_DAYS = { daily: 1, weekly: 7, fortnightly: 14 };
const STEP_MONTHS = { monthly: 1, yearly: 12 };

const toDay = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;
const fromDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
export const addDays = (date: string, days: number) => fromDay(toDay(date) + days);
export const daysBetween = (from: string, to: string) => toDay(to) - toDay(from);

/** The same day of a later month, or the last day of a shorter one. */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return fromDay(Date.UTC(year, month - 1 + months, Math.min(day, lastDay)) / DAY_MS);
}

/** Something every few months: the first time on or after `today`, counted from `date`. */
export function nextTime(date: string, months: number, today: string): string {
  let next = date;
  for (let step = 1; next < today; step++) next = addMonths(date, step * months);
  return next;
}

/** The shortest time from one start to the next. */
export const shortestStep = (repeat: Repeat): number =>
  ({ none: Infinity, ...STEP_DAYS, monthly: 28, yearly: 365 })[repeat];

/** Every time it takes place that is at least partly in the range, both days included. */
export function occurrences(event: Repeating, from: string, to: string): Occurrence[] {
  const { startsOn, repeat, repeatUntil } = event;
  const length = event.endsOn ? daysBetween(startsOn, event.endsOn) : 0;
  const last = repeatUntil && repeatUntil < to ? repeatUntil : to;
  const found: Occurrence[] = [];
  const add = (start: string) => {
    if (start > last) return false;
    const endsOn = addDays(start, length);
    if (endsOn >= from) found.push({ startsOn: start, endsOn });
    return true;
  };
  if (repeat === 'none') {
    if (startsOn <= to) add(startsOn);
    return found;
  }
  // Counted from the first time, so the 31st stays the 31st after a shorter month.
  const wait = Math.max(0, daysBetween(startsOn, from) - length);
  if (repeat === 'monthly' || repeat === 'yearly') {
    const step = STEP_MONTHS[repeat];
    let index = Math.floor(wait / (31 * step));
    while (add(addMonths(startsOn, index * step))) index++;
  } else {
    const step = STEP_DAYS[repeat];
    let index = Math.floor(wait / step);
    while (add(addDays(startsOn, index * step))) index++;
  }
  return found;
}
