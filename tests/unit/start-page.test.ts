import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { timeOfDay } from '../../frontend/src/js/components/animations/house-scene.js';
import { inDays } from '../../frontend/src/js/utils/format.js';

beforeEach(() => {
  // Already 24 December in Malaysia.
  vi.useFakeTimers({ now: new Date('2026-12-23T18:00:00Z') });
});
afterEach(() => vi.useRealTimers());

it.each([
  [4, 'night'],
  [5, 'dawn'],
  [9, 'day'],
  [17, 'dusk'],
  [20, 'night'],
])('shows at %i:00 the sky of %s', (hour, sky) => {
  expect(timeOfDay(hour)).toBe(sky);
});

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
