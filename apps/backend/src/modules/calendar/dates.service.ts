import type pg from 'pg';
import type { AuthContext } from '../auth/auth.types.js';
import type { ChildrenService } from '../children/children.service.js';
import { expiringIdentifications } from '../dashboard/dashboard.repository.js';
import type { DocumentsService } from '../documents/documents.service.js';
import type { EmergencyService } from '../emergency/emergency.service.js';
import type { FinancesService } from '../finances/finances.service.js';
import type { InsuranceService } from '../insurance/insurance.service.js';
import type { AssetService, PropertyService } from '../property/property.service.js';
import type { SettingsService } from '../settings/settings.service.js';
import type { ModuleName } from '../settings/settings.schemas.js';
import type { Permission } from '../users/permissions.js';
import type { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import type { VehiclesService } from '../vehicles/vehicles.service.js';
import { findBirthdays } from './calendar.repository.js';
import { occurrences } from './recurrence.js';

export interface DatedModules {
  documents: DocumentsService;
  children: ChildrenService;
  insurance: InsuranceService;
  vehicles: VehiclesService;
  property: PropertyService;
  assets: AssetService;
  subscriptions: SubscriptionsService;
  finances: FinancesService;
  emergency: EmergencyService;
}

/** What each kind of date belongs to. People can turn off reminders for a whole section. */
export const SECTION_OF = {
  birthday: 'birthdays',
  identity: 'documents',
  document: 'documents',
  vaccination: 'children',
  fee: 'children',
  insurance: 'insurance',
  road_tax: 'vehicles',
  service: 'vehicles',
  bill: 'property',
  rent: 'property',
  lease: 'property',
  warranty: 'inventory',
  subscription: 'subscriptions',
  commitment: 'finances',
  maturity: 'finances',
  emergency: 'emergency',
} as const;
export type DateSource = keyof typeof SECTION_OF;
export type Section = (typeof SECTION_OF)[DateSource];
export const SECTIONS = [...new Set(Object.values(SECTION_OF))] as [Section, ...Section[]];

/** A day to act on or to celebrate that is known from another page. */
export interface DatedItem {
  source: DateSource;
  /** What to open: a document, person, child, policy, vehicle, property and so on. */
  id: string;
  title: string;
  /** The kind of bill or identification, or the new age. */
  detail: string | null;
  date: string;
}

/**
 * Dates from all pages. They are read where they were entered and never copied. Each part is
 * included only if this person may see it.
 */
export class DatesService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly settings: Pick<SettingsService, 'current'>,
    private readonly from: DatedModules,
  ) {}

  /** The summary of each module, with up to `limit` dates until `until`, also past ones. */
  async parts(auth: AuthContext, until: string, limit: number) {
    const { modules } = this.settings.current;
    const { familyId, permissions } = auth.user;
    const may = (...needed: Permission[]) => needed.every((p) => permissions.includes(p));
    const ask = <T>(module: ModuleName, needed: Permission, find: () => Promise<T>) =>
      modules[module] && may(needed) ? find() : undefined;
    const { from } = this;
    const [
      identifications,
      documents,
      children,
      insurance,
      vehicles,
      property,
      inventory,
      subscriptions,
      finances,
      emergency,
    ] = await Promise.all([
      may('members.view', 'members.identity')
        ? expiringIdentifications(this.pool, familyId, until, limit)
        : undefined,
      ask('documents', 'documents.view', () => from.documents.summary(auth, until, limit)),
      ask('children', 'children.view', () => from.children.summary(auth, until, limit)),
      ask('insurance', 'insurance.view', () => from.insurance.summary(auth, until, limit)),
      ask('vehicles', 'vehicles.view', () => from.vehicles.summary(auth, until, limit)),
      ask('property', 'property.view', () => from.property.summary(auth, until, limit)),
      ask('inventory', 'property.view', () => from.assets.summary(auth, until, limit)),
      ask('subscriptions', 'subscriptions.view', () =>
        from.subscriptions.summary(auth, until, limit),
      ),
      ask('finances', 'finances.view', () => from.finances.summary(auth, until, limit)),
      ask('emergency', 'emergency.view', () => from.emergency.summary(auth, until, limit)),
    ]);
    return {
      identifications,
      documents,
      children,
      insurance,
      vehicles,
      property,
      inventory,
      subscriptions,
      finances,
      emergency,
    };
  }

  /** What has to be done until this day, also what is late. The soonest first. */
  async due(auth: AuthContext, until: string, limit: number): Promise<DatedItem[]> {
    return flatten(await this.parts(auth, until, limit));
  }

  /** Someone born on 29 February celebrates on the 28th in other years. */
  async birthdays(auth: AuthContext, from: string, to: string): Promise<DatedItem[]> {
    if (!auth.user.permissions.includes('members.view')) return [];
    const people = await findBirthdays(this.pool, auth.user.familyId);
    return people.flatMap(({ id, name, dateOfBirth }) =>
      occurrences(
        { startsOn: dateOfBirth, endsOn: null, repeat: 'yearly', repeatUntil: null },
        from,
        to,
      )
        // The day someone is born is not a birthday yet.
        .filter(({ startsOn }) => startsOn > dateOfBirth)
        .map(({ startsOn: date }) => ({
          source: 'birthday' as const,
          id,
          title: name,
          detail: String(Number(date.slice(0, 4)) - Number(dateOfBirth.slice(0, 4))),
          date,
        })),
    );
  }
}

type Parts = Awaited<ReturnType<DatesService['parts']>>;

export const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date);

/** The dates of all parts in one list. */
export function flatten(parts: Partial<Parts>): DatedItem[] {
  const { identifications, documents, children, insurance, vehicles } = parts;
  const { property, inventory, subscriptions, finances, emergency } = parts;
  const of = <T>(
    source: DateSource,
    list: T[] | undefined,
    read: (item: T) => Omit<DatedItem, 'source' | 'detail'> & { detail?: string | null },
  ): DatedItem[] => (list ?? []).map((item) => ({ detail: null, ...read(item), source }));
  const forChild = (item: {
    childId: string;
    childName: string;
    title: string;
    dueOn: string;
  }) => ({
    id: item.childId,
    title: `${item.childName}: ${item.title}`,
    date: item.dueOn,
  });
  const dated = ({ id, title, dueOn }: { id: string; title: string; dueOn: string }) => ({
    id,
    title,
    date: dueOn,
  });
  return [
    ...of('identity', identifications, ({ memberId, fullName, type, expiresOn }) => ({
      id: memberId,
      title: fullName,
      detail: type,
      date: expiresOn,
    })),
    ...of('document', documents?.expiring, ({ id, title, expiresOn }) => ({
      id,
      title,
      date: expiresOn!,
    })),
    ...of('vaccination', children?.vaccinations, forChild),
    ...of('fee', children?.fees, forChild),
    ...of('insurance', insurance?.due, dated),
    ...(vehicles?.due ?? []).map((item) => ({
      source: item.kind as 'road_tax' | 'service',
      ...dated(item),
      detail: null,
    })),
    ...(property?.due ?? []).map((item) => ({
      source: item.kind,
      ...dated(item),
      detail: item.detail,
    })),
    ...of('warranty', inventory?.due, dated),
    ...of('subscription', subscriptions?.due, dated),
    ...(finances?.due ?? []).map((item) => ({ source: item.kind, ...dated(item), detail: null })),
    ...of('emergency', emergency?.due, dated),
  ].sort(byDate);
}
