/** Monthly payments from `today` until the end of a loan. Dates are `YYYY-MM-DD`. */
export function paymentsLeft(endsOn: string, today: string): number {
  if (endsOn < today) return 0;
  const [endYear, endMonth, endDay] = endsOn.split('-').map(Number) as [number, number, number];
  const [year, month, day] = today.split('-').map(Number) as [number, number, number];
  return (endYear - year) * 12 + endMonth - month + (endDay >= day ? 1 : 0);
}

export interface LoanFacts {
  amount: number | null;
  monthly: number | null;
  endsOn: string | null;
  /** The newest balance the bank gave, and what was paid in all. */
  balance?: number | null;
  paid?: number;
}

/**
 * What is still to pay, and whether that is only an estimate. A balance from the bank counts
 * first, then the payments left, then the amount less what was paid. Null when nobody can tell.
 * The payments left contain interest, so they count only up to the amount that was borrowed.
 */
export function outstandingOf(
  { amount, monthly, endsOn, balance = null, paid = 0 }: LoanFacts,
  today: string,
): { outstanding: number | null; estimated: boolean } {
  if (balance !== null) return { outstanding: balance, estimated: false };
  if (endsOn && endsOn < today) return { outstanding: 0, estimated: true };
  if (endsOn && monthly !== null) {
    const payments = paymentsLeft(endsOn, today) * monthly;
    return { outstanding: Math.min(payments, amount ?? payments), estimated: true };
  }
  if (amount !== null) return { outstanding: Math.max(0, amount - paid), estimated: true };
  return { outstanding: null, estimated: true };
}

/** What it costs every month now: nothing once it has ended or is paid off. */
export const monthlyOf = (loan: LoanFacts, today: string): number =>
  outstandingOf(loan, today).outstanding === 0 || (loan.endsOn !== null && loan.endsOn < today)
    ? 0
    : (loan.monthly ?? 0);
