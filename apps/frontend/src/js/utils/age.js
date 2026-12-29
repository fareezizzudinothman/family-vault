const parts = (date) => date.split('-').map(Number);
const days = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Full months between two dates, both `YYYY-MM-DD`. */
export function monthsBetween(from, to) {
  const [y1, m1, d1] = parts(from);
  const [y2, m2, d2] = parts(to);
  const lastDay = new Date(Date.UTC(y2, m2, 0)).getUTCDate();
  // Someone born on the 31st completes a month on the last day of a shorter one.
  return (y2 - y1) * 12 + m2 - m1 - (d2 < Math.min(d1, lastDay) ? 1 : 0);
}

/** Exact enough for a chart: average years of 365.25 days. */
export const yearsBetween = (from, to) => days(from, to) / 365.25;

const count = (number, unit) => `${number} ${unit}${number === 1 ? '' : 's'}`;

/** "12 days", "5 months", "2 years 3 months" or, from ten years, "11 years". */
export function describeAge(birth, date) {
  const months = monthsBetween(birth, date);
  if (months < 1) return count(days(birth, date), 'day');
  if (months < 24) return count(months, 'month');
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return years >= 10 || rest === 0
    ? count(years, 'year')
    : `${count(years, 'year')} ${count(rest, 'month')}`;
}
