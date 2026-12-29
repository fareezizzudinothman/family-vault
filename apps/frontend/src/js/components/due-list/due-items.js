import { BILLS, formatHour, ID_TYPES } from '../../utils/format.js';

const nameOf = (list, kind) => list.find(([key]) => key === kind)?.[1] ?? kind;
const EXPIRES = ['Expires', 'Expired'];

/** How each kind of date from another page looks. */
const SOURCES = {
  birthday: {
    tone: 'family',
    icon: 'cake',
    href: (id) => `#/members/${id}`,
    title: ({ title }) => `Birthday: ${title}`,
    what: ({ detail }) => [`Turns ${detail}`, `Turned ${detail}`],
    happy: true,
  },
  identity: {
    tone: 'family',
    icon: 'identity',
    href: (id) => `#/members/${id}`,
    title: ({ title, detail }) => `${nameOf(ID_TYPES, detail)}: ${title}`,
    what: EXPIRES,
  },
  document: {
    tone: 'documents',
    icon: 'documents',
    href: (id) => `#/documents/${id}`,
    what: EXPIRES,
  },
  vaccination: {
    tone: 'children',
    icon: 'vaccination',
    href: (id) => `#/children/${id}/health`,
    what: ['Vaccination due', 'Vaccination overdue'],
  },
  fee: {
    tone: 'children',
    icon: 'money',
    href: (id) => `#/children/${id}/school`,
    what: ['Fee due', 'Fee overdue'],
  },
  insurance: {
    tone: 'insurance',
    icon: 'insurance',
    href: (id) => `#/insurance/${id}`,
    what: ['Renew or check', 'Renewal date passed'],
  },
  road_tax: {
    tone: 'vehicles',
    icon: 'vehicle',
    href: (id) => `#/vehicles/${id}`,
    title: ({ title }) => `${title}: road tax`,
    what: EXPIRES,
  },
  service: {
    tone: 'vehicles',
    icon: 'vehicle',
    href: (id) => `#/vehicles/${id}`,
    title: ({ title }) => `${title}: service`,
    what: ['Service due', 'Service overdue'],
  },
  bill: {
    tone: 'property',
    icon: 'money',
    href: (id) => `#/property/${id}`,
    title: ({ title, detail }) => `${title}: ${nameOf(BILLS, detail).toLowerCase()}`,
    what: ['Payment due', 'Payment overdue'],
  },
  rent: {
    tone: 'property',
    icon: 'property',
    href: (id) => `#/property/${id}`,
    what: ['Rental contract ends', 'Rental contract ended'],
  },
  lease: {
    tone: 'property',
    icon: 'property',
    href: (id) => `#/property/${id}`,
    what: ['Lease ends', 'Lease ended'],
  },
  warranty: {
    tone: 'inventory',
    icon: 'inventory',
    href: (id) => `#/inventory/${id}`,
    what: ['Warranty ends', 'Warranty ended'],
  },
  subscription: {
    tone: 'subscriptions',
    icon: 'renew',
    href: (id) => `#/subscriptions/${id}`,
    what: ['Renews', 'Renewed'],
  },
  commitment: {
    tone: 'finances',
    icon: 'money',
    href: (id) => `#/finances/commitments/${id}`,
    what: ['Payment due', 'Payment overdue'],
  },
  maturity: {
    tone: 'finances',
    icon: 'wallet',
    href: (id) => `#/finances/savings/${id}`,
    what: ['Matures', 'Matured'],
  },
  emergency: {
    tone: 'emergency',
    icon: 'emergency',
    href: (id) => `#/emergency/${id}`,
    title: ({ title }) => `Emergency information: ${title}`,
    what: ['Check it again', 'Not checked for a year'],
  },
};

export const EVENT_KINDS = [
  ['family', 'Family'],
  ['school', 'School'],
  ['medical', 'Medical appointment'],
  ['anniversary', 'Anniversary'],
  ['vacation', 'Holiday or journey'],
  ['other', 'Other'],
];
const EVENT_ICONS = {
  family: 'family',
  school: 'education',
  medical: 'vaccination',
  anniversary: 'star',
};
export const eventKind = (kind) => nameOf(EVENT_KINDS, kind);
export const eventIcon = (kind) => EVENT_ICONS[kind] ?? 'calendar';

/** Turns a date or reminder from the server into what `dueRow` and the calendar show. */
export function dueItem(item) {
  if (item.source === 'event') {
    const text = [eventKind(item.detail), item.time && formatHour(item.time)]
      .filter(Boolean)
      .join(', ');
    return {
      tone: 'calendar',
      icon: eventIcon(item.detail),
      href: `#/calendar/events/${item.id}`,
      title: item.title,
      // It lasts several days when it is still on the list after its first day.
      what: [text, text],
      date: item.date,
      happy: true,
    };
  }
  const { tone, icon, href, title, what, happy } = SOURCES[item.source];
  return {
    tone,
    icon,
    href: href(item.id),
    title: title ? title(item) : item.title,
    what: typeof what === 'function' ? what(item) : what,
    date: item.date,
    happy,
  };
}
