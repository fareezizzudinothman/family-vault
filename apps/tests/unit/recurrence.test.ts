import { expect, it } from 'vitest';
import {
  addMonths,
  occurrences,
  type Repeating,
} from '../../backend/src/modules/calendar/recurrence.js';

const starts = (event: Partial<Repeating>, from: string, to: string) =>
  occurrences(
    { startsOn: '2026-01-31', endsOn: null, repeat: 'none', repeatUntil: null, ...event },
    from,
    to,
  ).map(({ startsOn }) => startsOn);

it('finds an event that happens once, also when only its end is in the range', () => {
  expect(starts({}, '2026-01-31', '2026-01-31')).toEqual(['2026-01-31']);
  expect(starts({}, '2026-02-01', '2026-03-01')).toEqual([]);
  expect(starts({}, '2026-01-01', '2026-01-30')).toEqual([]);
  expect(
    occurrences(
      { startsOn: '2026-01-30', endsOn: '2026-02-02', repeat: 'none', repeatUntil: null },
      '2026-02-02',
      '2026-02-28',
    ),
  ).toEqual([{ startsOn: '2026-01-30', endsOn: '2026-02-02' }]);
});

it.each([
  ['daily', '2027-01-01', '2027-01-03', ['2027-01-01', '2027-01-02', '2027-01-03']],
  ['weekly', '2026-02-01', '2026-02-20', ['2026-02-07', '2026-02-14']],
  ['fortnightly', '2026-02-01', '2026-03-01', ['2026-02-14', '2026-02-28']],
  // The 31st comes back after a shorter month.
  ['monthly', '2026-02-01', '2026-05-31', ['2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']],
  ['yearly', '2028-01-01', '2029-12-31', ['2028-01-31', '2029-01-31']],
] as const)('repeats %s', (repeat, from, to, expected) => {
  expect(starts({ repeat }, from, to)).toEqual(expected);
});

it('stops after the last day, and never starts early', () => {
  const event = { repeat: 'weekly', repeatUntil: '2026-02-14' } as const;
  expect(starts(event, '2026-01-01', '2026-12-31')).toEqual([
    '2026-01-31',
    '2026-02-07',
    '2026-02-14',
  ]);
  expect(starts(event, '2025-01-01', '2026-01-30')).toEqual([]);
  expect(starts({ repeat: 'monthly' }, '2025-01-01', '2026-01-30')).toEqual([]);
});

it('includes a repeating event that began before the range', () => {
  const trip = { startsOn: '2026-01-30', endsOn: '2026-02-02', repeat: 'monthly' } as const;
  expect(starts(trip, '2026-04-02', '2026-04-29')).toEqual(['2026-03-30']);
  expect(starts(trip, '2030-05-01', '2030-05-01')).toEqual(['2030-04-30']);
});

it('celebrates 29 February on the 28th in other years', () => {
  const leap = { startsOn: '2024-02-29', repeat: 'yearly' } as const;
  expect(starts(leap, '2027-01-01', '2028-12-31')).toEqual(['2027-02-28', '2028-02-29']);
  expect(addMonths('2026-12-31', 2)).toBe('2027-02-28');
});

it('finds the same days whatever part is asked for', () => {
  for (const repeat of ['daily', 'weekly', 'fortnightly', 'monthly', 'yearly'] as const) {
    const event = { startsOn: '2023-08-31', endsOn: '2023-09-01', repeat };
    if (repeat === 'daily') event.endsOn = '2023-08-31';
    const whole = starts(event, '2023-01-01', '2033-12-31');
    for (let year = 2023; year <= 2033; year++) {
      const part = starts(event, `${year}-03-01`, `${year}-09-30`);
      const expected = whole.filter((d) => d >= `${year}-03-01` && d <= `${year}-09-30`);
      expect(part.filter((d) => d >= `${year}-03-01`)).toEqual(expected);
    }
  }
});
