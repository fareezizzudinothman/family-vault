import { el } from '../../utils/dom.js';
import { formatDate, formatMoney, today } from '../../utils/format.js';
import { card } from '../cards/cards.js';

/** Names and values, without those that are empty. */
export const factList = (facts) =>
  el(
    'dl',
    { class: 'facts' },
    ...facts
      .filter(([, value]) => value)
      .flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, value)]),
  );

/** Monthly payments from today until the end of the loan, or null when the end is unknown. */
export function paymentsLeft({ loanEndsOn }) {
  if (!loanEndsOn) return null;
  const now = today();
  if (loanEndsOn < now) return 0;
  const [endYear, endMonth, endDay] = loanEndsOn.split('-').map(Number);
  const [year, month, day] = now.split('-').map(Number);
  return (endYear - year) * 12 + endMonth - month + (endDay >= day ? 1 : 0);
}

/** What is paid every month now: nothing once the loan has ended. */
export const loanPerMonth = (item) =>
  paymentsLeft(item) === 0 ? 0 : Number(item.loanMonthly ?? 0);

/** The loan of a vehicle or property. An empty list when there is none. */
export function loanCard(item) {
  const { loanLender, loanReference, loanAmount, loanMonthly, loanStartsOn, loanEndsOn } = item;
  if (!loanLender && loanAmount === null && loanMonthly === null && !loanEndsOn) return [];
  const left = paymentsLeft(item);
  const estimate = () =>
    `About ${formatMoney(left * loanMonthly, 0)}, in ${left} ${left === 1 ? 'payment' : 'payments'}`;
  return [
    card(
      'Loan',
      factList([
        ['Bank', loanLender],
        ['Reference', loanReference],
        ['Amount', loanAmount !== null && formatMoney(loanAmount)],
        ['Every month', loanMonthly !== null && formatMoney(loanMonthly)],
        ['Started', loanStartsOn && formatDate(loanStartsOn)],
        ['Ends', loanEndsOn && formatDate(loanEndsOn)],
        [
          'Still to pay',
          left === 0 ? 'Nothing, the loan has ended' : left && loanMonthly !== null && estimate(),
        ],
      ]),
    ),
  ];
}
