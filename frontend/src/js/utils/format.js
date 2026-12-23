const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const formatDateTime = (value) => dateTime.format(new Date(value));

const dateOnly = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

/** For dates without a time, such as birthdays: `YYYY-MM-DD`. */
export const formatDate = (value) => dateOnly.format(new Date(`${value}T00:00:00Z`));

/** Full years from a birth date until `until`, both `YYYY-MM-DD`. */
export function ageAt(birth, until = new Date().toLocaleDateString('sv')) {
  const years = Number(until.slice(0, 4)) - Number(birth.slice(0, 4));
  return until.slice(5) < birth.slice(5) ? years - 1 : years;
}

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
