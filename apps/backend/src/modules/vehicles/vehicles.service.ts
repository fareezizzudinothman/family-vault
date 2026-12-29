import type pg from 'pg';
import { withTransaction } from '../../../../../databases/connection/database.pool.js';
import { AppError } from '../../utils/app-error.js';
import { conflict, explainConflicts, insertRow, setArchived, updateRow } from '../../utils/rows.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { AuthContext } from '../auth/auth.types.js';
import { OwnedRecords } from '../records/owned-records.js';
import { DocumentLinks } from '../records/private-links.js';
import { todayIn, type SettingsService } from '../settings/settings.service.js';
import * as repository from './vehicles.repository.js';
import type { Vehicle } from './vehicles.repository.js';
import { RECORD_TYPES, type RecordTypeName, type VehicleInput } from './vehicles.schemas.js';

type Db = pg.Pool | pg.PoolClient;

const CONFLICTS = {
  vehicles_registration_key: ['registrationNumber', 'There is already a vehicle with this number.'],
  vehicles_owner_fkey: ['ownerId', 'The chosen family member was not found.'],
  vehicles_policy_fkey: ['policyId', 'The chosen policy was not found.'],
} as const;
const mileageReached = ({ currentMileage, serviceDueMileage }: Vehicle) =>
  currentMileage !== null && serviceDueMileage !== null && currentMileage >= serviceDueMileage;

export class VehiclesService {
  readonly records: OwnedRecords<RecordTypeName>;
  private readonly documents: DocumentLinks;

  constructor(
    private readonly pool: pg.Pool,
    private readonly settings: Pick<SettingsService, 'current'>,
  ) {
    const link = { table: 'vehicle_documents', owner: 'vehicle_id' };
    this.documents = new DocumentLinks(pool, settings, link);
    this.records = new OwnedRecords(pool, RECORD_TYPES, {
      assertExists: (auth, id) => this.find(auth, id),
      audit: (db, auth, event, id, ip) => this.audit(db, auth, `vehicles.${event}`, id, ip),
    });
  }

  async list(auth: AuthContext) {
    const vehicles = await repository.listVehicles(this.pool, auth.user.familyId, this.today());
    return vehicles.map((vehicle) => this.present(auth, vehicle));
  }

  /** For the start page. The insurance of a vehicle is already listed under insurance. */
  async summary(auth: AuthContext, until: string, limit: number) {
    const vehicles = (await this.list(auth)).filter(({ archived }) => !archived);
    const today = this.today();
    const due = vehicles
      .flatMap((vehicle) => {
        const { id, registrationNumber: title, roadTaxExpiresOn, serviceDueOn } = vehicle;
        // The distance is reached now, whatever the date for the service is.
        const service = mileageReached(vehicle)
          ? [today, serviceDueOn ?? today].sort()[0]!
          : serviceDueOn;
        return [
          { id, title, kind: 'road_tax', dueOn: roadTaxExpiresOn },
          { id, title, kind: 'service', dueOn: service },
        ];
      })
      .filter((item): item is typeof item & { dueOn: string } => item.dueOn !== null)
      .filter(({ dueOn }) => dueOn <= until)
      .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
      .slice(0, limit);
    return { active: vehicles.length, due };
  }

  async get(auth: AuthContext, id: string) {
    const vehicle = await this.find(auth, id);
    const [documents, records] = await Promise.all([
      this.documents.list(auth, id),
      this.records.all(auth, id),
    ]);
    return {
      ...this.present(auth, vehicle),
      documents,
      records,
    };
  }

  async create(auth: AuthContext, input: VehicleInput, ip: string): Promise<string> {
    const { familyId, id: userId } = auth.user;
    if (input.policyId && !this.seesInsurance(auth))
      throw conflict(...CONFLICTS.vehicles_policy_fkey);
    await this.documents.assertUsable(auth, input.documentIds);
    return withTransaction(this.pool, async (db) => {
      const id = await explainConflicts(CONFLICTS, () =>
        insertRow(db, 'vehicles', repository.COLUMNS, { familyId, userId }, input),
      );
      await this.documents.replace(db, familyId, id, [], input.documentIds);
      await this.audit(db, auth, 'vehicles.created', id, ip);
      return id;
    });
  }

  async update(
    auth: AuthContext,
    id: string,
    version: number,
    input: VehicleInput,
    ip: string,
  ): Promise<void> {
    const { familyId } = auth.user;
    await this.find(auth, id);
    await this.documents.assertUsable(auth, input.documentIds);
    const known = await this.documents.list(auth, id);
    // Someone who cannot see the policy sends none, and must not remove it that way.
    const { policyId, ...others } = repository.COLUMNS;
    const columns = this.seesInsurance(auth) ? { ...others, policyId } : others;
    await withTransaction(this.pool, async (db) => {
      await explainConflicts(CONFLICTS, () =>
        updateRow(db, 'vehicles', columns, { familyId, id, version }, input),
      );
      await this.documents.replace(db, familyId, id, known, input.documentIds);
      await this.audit(db, auth, 'vehicles.updated', id, ip);
    });
  }

  async setArchived(auth: AuthContext, id: string, archived: boolean, ip: string): Promise<void> {
    const vehicle = await this.find(auth, id);
    if (vehicle.archived === archived) return;
    await withTransaction(this.pool, async (db) => {
      await explainConflicts(CONFLICTS, () =>
        setArchived(db, 'vehicles', auth.user.familyId, id, archived),
      );
      await this.audit(db, auth, archived ? 'vehicles.sold' : 'vehicles.restored', id, ip);
    });
  }

  private today(): string {
    return todayIn(this.settings.current.general.timezone);
  }

  private async find(auth: AuthContext, id: string): Promise<Vehicle> {
    const { familyId } = auth.user;
    const vehicle = await repository.findVehicle(this.pool, familyId, this.today(), id);
    if (!vehicle) throw new AppError(404, 'NOT_FOUND', 'This vehicle was not found.');
    return vehicle;
  }

  private seesInsurance(auth: AuthContext): boolean {
    return (
      this.settings.current.modules.insurance && auth.user.permissions.includes('insurance.view')
    );
  }

  private present(auth: AuthContext, vehicle: Vehicle) {
    return {
      ...vehicle,
      mileageReached: mileageReached(vehicle),
      policy: this.seesInsurance(auth) ? vehicle.policy : null,
    };
  }

  /** The log never contains plates, numbers or amounts. */
  private audit(db: Db, auth: AuthContext, action: string, id: string, ip: string): Promise<void> {
    const { familyId, id: actorId } = auth.user;
    return recordAudit(db, { familyId, actorId, action, target: { type: 'vehicle', id }, ip });
  }
}
