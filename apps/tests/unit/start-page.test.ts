import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { inDays } from '../../frontend/src/js/utils/format.js';

beforeEach(() => {
  // Already 24 December in Malaysia.
  vi.useFakeTimers({ now: new Date('2026-12-23T18:00:00Z') });
});
afterEach(() => vi.useRealTimers());

it.each([
  ['2026-12-24', 'today'],
  ['2026-12-25', 'tomorrow'],
  ['2026-12-18', '6 days ago'],
  ['2027-02-21', 'in 59 days'],
  ['2027-03-10', 'in 2 months'],
  ['2023-12-24', '3 years ago'],
])('says how far away %s is', (date, words) => {
  expect(inDays(date)).toBe(words);
});
