import type pg from 'pg';
import { conflict, type Columns } from '../../utils/rows.js';
import type { AuthContext } from '../auth/auth.types.js';
import { todayIn, type SettingsService } from '../settings/settings.service.js';
import { OwnedItems } from '../records/owned-items.js';
import * as repository from './property.repository.js';
import type { Asset, Property } from './property.repository.js';
import {
  ASSET_RECORDS,
  PROPERTY_RECORDS,
  type AssetInput,
  type PropertyInput,
} from './property.schemas.js';

type Settings = Pick<SettingsService, 'current'>;

const NO_POLICY = ['policyId', 'The chosen policy was not found.'] as const;

export class PropertyService extends OwnedItems<
  Property,
  PropertyInput,
  keyof typeof PROPERTY_RECORDS
> {
  constructor(pool: pg.Pool, settings: Settings) {
    super(pool, settings, {
      table: 'properties',
      singular: 'property',
      hasPhotos: true,
      columns: repository.PROPERTY_COLUMNS,
      records: PROPERTY_RECORDS,
      conflicts: {
        properties_policy_fkey: NO_POLICY,
        property_owners_member_fkey: ['owners', 'A chosen family member was not found.'],
      },
    });
  }

  override async create(auth: AuthContext, input: PropertyInput, ip: string): Promise<string> {
    if (input.policyId && !this.seesInsurance(auth)) throw conflict(...NO_POLICY);
    return super.create(auth, input, ip);
  }

  /** For the start page: what has a date soon. */
  async summary(auth: AuthContext, until: string, limit: number) {
    const { familyId } = auth.user;
    const [properties, due] = await Promise.all([
      this.load(familyId),
      repository.listDue(this.pool, familyId, until, limit),
    ]);
    return { count: properties.filter(({ archived }) => !archived).length, due };
  }

  /** What the bills of each property come to in a month. */
  monthlyBills(auth: AuthContext) {
    return repository.monthlyBills(this.pool, auth.user.familyId);
  }

  protected load(familyId: string, id?: string) {
    return repository.findProperties(this.pool, familyId, id);
  }

  protected override afterSave(
    db: pg.PoolClient,
    familyId: string,
    id: string,
    { owners }: PropertyInput,
  ) {
    return repository.setOwners(db, familyId, id, owners);
  }

  protected override present(property: Property, auth: AuthContext): Property {
    return this.seesInsurance(auth) ? property : { ...property, policy: null };
  }

  /** Someone who cannot see the policy sends none, and must not remove it that way. */
  protected override columnsFor(auth: AuthContext): Columns {
    const { policyId, ...others } = repository.PROPERTY_COLUMNS;
    return this.seesInsurance(auth) ? { ...others, policyId } : others;
  }

  private seesInsurance(auth: AuthContext): boolean {
    return (
      this.settings.current.modules.insurance && auth.user.permissions.includes('insurance.view')
    );
  }
}

export class AssetService extends OwnedItems<Asset, AssetInput, keyof typeof ASSET_RECORDS> {
  constructor(pool: pg.Pool, settings: Settings) {
    super(pool, settings, {
      table: 'assets',
      singular: 'asset',
      hasPhotos: true,
      columns: repository.ASSET_COLUMNS,
      records: ASSET_RECORDS,
      conflicts: {
        assets_owner_fkey: ['ownerId', 'The chosen family member was not found.'],
        assets_property_fkey: ['propertyId', 'The chosen property was not found.'],
      },
    });
  }

  /** For the start page: warranties that end. One that has ended needs nothing any more. */
  async summary(auth: AuthContext, until: string, limit: number) {
    const today = todayIn(this.settings.current.general.timezone);
    const things = (await this.load(auth.user.familyId)).filter(({ archived }) => !archived);
    return {
      count: things.length,
      due: things
        .flatMap(({ id, name: title, warrantyUntil: dueOn }) =>
          dueOn && dueOn >= today && dueOn <= until ? [{ id, title, dueOn }] : [],
        )
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
        .slice(0, limit),
    };
  }

  protected load(familyId: string, id?: string) {
    return repository.findAssets(this.pool, familyId, id);
  }
}
