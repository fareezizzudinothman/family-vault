import { describe, expect, it } from 'vitest';
import {
  monthlyOf,
  outstandingOf,
  paymentsLeft,
} from '../../backend/src/modules/finances/loans.js';
import { addMonths } from '../../frontend/src/js/utils/format.js';

const TODAY = '2026-06-15';
const NOTHING = { amount: null, monthly: null, endsOn: null };

it.each([
  ['2026-06-14', 0],
  ['2026-06-15', 1],
  ['2026-07-14', 1],
  ['2026-07-15', 2],
  ['2028-06-20', 25],
])('counts the payments left until %s', (end, left) => {
  expect(paymentsLeft(end, TODAY)).toBe(left);
});

describe('what is left of a loan', () => {
  it.each([
    ['the balance of the bank', { amount: 900, monthly: 10, endsOn: '2030-01-01', balance: 5 }, 5],
    ['a balance of nothing', { amount: 900, monthly: 10, balance: 0 }, 0],
    ['the payments left', { amount: 900, monthly: 10, endsOn: '2026-08-15' }, 30],
    ['at most the amount borrowed', { amount: 20, monthly: 10, endsOn: '2026-08-15' }, 20],
    ['nothing after its end', { amount: 900, monthly: 10, endsOn: '2026-01-01' }, 0],
    ['the amount less what was paid', { amount: 900, monthly: 10, paid: 100 }, 800],
    ['never less than nothing', { amount: 900, paid: 1000 }, 0],
    ['not known', { monthly: 10 }, null],
  ])('%s', (_name, facts, outstanding) => {
    const loan = { ...NOTHING, ...facts };
    expect(outstandingOf(loan, TODAY)).toEqual({ outstanding, estimated: !('balance' in facts) });
  });

  it('costs nothing any more once it has ended or is paid off', () => {
    const loan = { ...NOTHING, monthly: 10 };
    expect(monthlyOf(loan, TODAY)).toBe(10);
    expect(monthlyOf({ ...loan, endsOn: '2026-01-01', balance: 50 }, TODAY)).toBe(0);
    expect(monthlyOf({ ...loan, balance: 0 }, TODAY)).toBe(0);
    expect(monthlyOf(NOTHING, TODAY)).toBe(0);
  });
});

it.each([
  ['2026-01-31', 1, '2026-02-28'],
  ['2026-11-30', 3, '2027-02-28'],
  ['2026-06-15', 12, '2027-06-15'],
])('moves %s by %i months', (date, months, expected) => {
  expect(addMonths(date, months)).toBe(expected);
});
