import { settings } from '../core/settings.js';

const LOCALES = { auto: undefined, dmy: 'en-GB', mdy: 'en-US', ymd: 'sv' };

function format(date, options) {
  const { dateFormat } = settings;
  const dateStyle = dateFormat === 'ymd' ? 'short' : 'medium';
  return new Intl.DateTimeFormat(LOCALES[dateFormat], { dateStyle, ...options }).format(date);
}

export const formatDateTime = (value) =>
  format(new Date(value), { timeStyle: 'short', timeZone: settings.timezone });

/** Only the day, or only the time, of a moment. */
export const formatDay = (value) => format(new Date(value), { timeZone: settings.timezone });
export const formatTime = (value) =>
  new Intl.DateTimeFormat(undefined, { timeStyle: 'short', timeZone: settings.timezone }).format(
    new Date(value),
  );

/** A time on the clock, `HH:MM`, without a time zone. */
export const formatHour = (value) =>
  new Intl.DateTimeFormat(undefined, { timeStyle: 'short', timeZone: 'UTC' }).format(
    new Date(`2000-01-01T${value}:00Z`),
  );

/** For dates without a time, such as birthdays: `YYYY-MM-DD`. */
export const formatDate = (value) => format(new Date(`${value}T00:00:00Z`), { timeZone: 'UTC' });

/** For the clock of a camera, which has no time zone: `YYYY-MM-DDTHH:MM:SS`. */
export const formatClockTime = (value) =>
  format(new Date(`${value}Z`), { timeStyle: 'short', timeZone: 'UTC' });

/** `YYYY-MM` as "May 2024". */
export const formatMonth = (value) =>
  new Intl.DateTimeFormat(LOCALES[settings.dateFormat === 'ymd' ? 'auto' : settings.dateFormat], {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}-01T00:00:00Z`));

/** Today where the family lives, or some days later: `YYYY-MM-DD`. */
export const today = (plusDays = 0) =>
  new Date(Date.now() + plusDays * 86_400_000).toLocaleDateString('sv', {
    timeZone: settings.timezone,
  });

/** Some days before or after a date: `YYYY-MM-DD`. */
export const addDays = (date, days) =>
  new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

/** Full years from a birth date until `until`, both `YYYY-MM-DD`. */
export function ageAt(birth, until = today()) {
  const years = Number(until.slice(0, 4)) - Number(birth.slice(0, 4));
  return until.slice(5) < birth.slice(5) ? years - 1 : years;
}

export const ID_TYPES = [
  ['national_id', 'National ID (MyKad)'],
  ['passport', 'Passport'],
  ['birth_certificate', 'Birth certificate'],
  ['driving_licence', 'Driving licence'],
  ['other', 'Other'],
];

/** The bills of a property. */
export const BILLS = [
  ['electricity', 'Electricity'],
  ['water', 'Water'],
  ['gas', 'Gas'],
  ['internet', 'Internet and phone'],
  ['sewerage', 'Sewerage'],
  ['management', 'Management fee'],
  ['assessment', 'Assessment tax'],
  ['quit_rent', 'Quit rent'],
  ['other', 'Other'],
];

export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} bytes`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

export const ROLE_NAMES = {
  super_admin: 'Super Admin',
  family_admin: 'Family Admin',
  adult: 'Adult Member',
  viewer: 'Viewer',
  child: 'Child',
};

/** A short, recognisable name such as "Chrome on Android". */
export function describeDevice(userAgent) {
  const find = (names) => names.find(([pattern]) => pattern.test(userAgent ?? ''))?.[1];
  const browser = find([
    [/Edg\//, 'Edge'],
    [/OPR\//, 'Opera'],
    [/Firefox|FxiOS/, 'Firefox'],
    [/Chrome|CriOS/, 'Chrome'],
    [/Safari/, 'Safari'],
  ]);
  const system = find([
    [/Android/, 'Android'],
    [/iPhone|iPad/, 'iPhone or iPad'],
    [/Windows/, 'Windows'],
    [/Mac OS/, 'Mac'],
    [/Linux/, 'Linux'],
  ]);
  if (!browser && !system) return 'Unknown device';
  return [browser ?? 'Browser', system && `on ${system}`].filter(Boolean).join(' ');
}

/** An amount in the family's currency. `digits` limits the decimals. */
export const formatMoney = (amount, digits) =>
  new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: settings.currency,
    ...(digits !== undefined && { maximumFractionDigits: digits, minimumFractionDigits: digits }),
  }).format(amount);

/** The same day some months later, or the last day of a shorter month: `YYYY-MM-DD`. */
export function addMonths(date, months) {
  const [year, month, day] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  const moved = new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay)));
  return moved.toISOString().slice(0, 10);
}

/** "Wednesday, 23 December", for `YYYY-MM-DD`. */
export const formatLongDate = (value) =>
  new Intl.DateTimeFormat(LOCALES[settings.dateFormat === 'ymd' ? 'auto' : settings.dateFormat], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));

/** How far away a date is: "today", "in 5 days", "3 months ago". */
export function inDays(date) {
  const days = Math.round((Date.parse(date) - Date.parse(today())) / 86_400_000);
  const words = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (Math.abs(days) < 60) return words.format(days, 'day');
  if (Math.abs(days) < 730) return words.format(Math.trunc(days / 30.44), 'month');
  return words.format(Math.trunc(days / 365.25), 'year');
}
