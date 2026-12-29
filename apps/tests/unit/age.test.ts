import { describe, expect, it } from 'vitest';
import { monthTicks, niceTicks } from '../../frontend/src/js/components/charts/line-chart.js';
import { describeAge } from '../../frontend/src/js/utils/age.js';

describe('describeAge', () => {
  it.each([
    ['2024-01-10', '2024-01-10', '0 days'],
    ['2024-01-10', '2024-01-11', '1 day'],
    ['2024-01-31', '2024-02-28', '28 days'],
    ['2024-01-31', '2024-02-29', '1 month'],
    ['2023-12-15', '2024-03-14', '2 months'],
    ['2022-05-05', '2024-05-04', '23 months'],
    ['2022-05-05', '2024-05-05', '2 years'],
    ['2020-02-29', '2023-03-28', '3 years'],
    ['2020-02-29', '2023-03-29', '3 years 1 month'],
    ['2010-06-01', '2024-01-01', '13 years'],
  ])('%s to %s is %s', (birth, date, expected) => {
    expect(describeAge(birth, date)).toBe(expected);
  });
});

it('shows months in steps people count in', () => {
  expect(monthTicks(0.4)).toEqual([0, 1]);
  expect(monthTicks(12)).toEqual([0, 3, 6, 9, 12]);
  expect(monthTicks(23.9)).toEqual([0, 6, 12, 18, 24]);
});

describe('niceTicks', () => {
  it.each([
    [50, 90, [50, 60, 70, 80, 90]],
    [3.2, 9.8, [2, 4, 6, 8, 10]],
    [0, 0, [0, 0.5]],
    [80, 80, [80, 85]],
  ])('covers %s to %s', (min, max, expected) => {
    expect(niceTicks(min, max)).toEqual(expected);
  });
});
