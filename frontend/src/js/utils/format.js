const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const formatDateTime = (value) => dateTime.format(new Date(value));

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
