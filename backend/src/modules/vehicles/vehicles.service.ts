import type pg from 'pg';
import { withTransaction } from '../../../../databases/connection/database.pool.js';
import { AppError } from '../../utils/app-error.js';
import * as records from '../../utils/records.js';
import type { StoredRecord } from '../../utils/records.js';
import { recordAudit } from '../audit/audit.repository.js';
import type { AuthContext } from '../auth/auth.types.js';
import { DocumentLinks } from '../documents/document-links.js';
import { todayIn, type SettingsService } from '../settings/settings.service.js';
import * as repository from './vehicles.repository.js';
import type { Vehicle } from './vehicles.repository.js';
import {
  RECORD_TYPE_NAMES,
  RECORD_TYPES,
  type RecordTypeName,
  type VehicleInput,
} from './vehicles.schemas.js';

type Db = pg.Pool | pg.PoolClient;

const changedMeanwhile = () =>
  new AppError(
    409,
    'CHANGED_MEANWHILE',
    'Someone else changed this. Reload the page and try again.',
  );
const listOf = ({ user }: AuthContext, ownerId: string, name: RecordTypeName) => ({
  type: RECORD_TYPES[name],
  familyId: user.familyId,
  ownerId,
});
const mileageReached = ({ currentMileage, serviceDueMileage }: Vehicle) =>
  currentMileage !== null && serviceDueMileage !== null && currentMileage >= serviceDueMileage;

export class VehiclesService {
  private readonly documents: DocumentLinks;

  constructor(
    private readonly pool: pg.Pool,
    private readonly settings: Pick<SettingsService, 'current'>,
  ) {
    const link = { table: 'vehicle_documents', owner: 'vehicle_id' };
    this.documents = new DocumentLinks(pool, settings, link);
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
    const [documents, ...lists] = await Promise.all([
      this.documents.list(auth, id),
      ...RECORD_TYPE_NAMES.map((name) => records.listRecords(this.pool, listOf(auth, id, name))),
    ]);
    return {
      ...this.present(auth, vehicle),
      documents,
      records: Object.fromEntries(
        RECORD_TYPE_NAMES.map((name, index) => [name, lists[index]!]),
      ) as Record<RecordTypeName, StoredRecord[]>,
    };
  }

  async create(auth: AuthContext, input: VehicleInput, ip: string): Promise<string> {
    const { familyId, id: userId } = auth.user;
    if (input.policyId && !this.seesInsurance(auth)) throw policyNotFound();
    await this.documents.assertUsable(auth, input.documentIds);
    return withTransaction(this.pool, async (db) => {
      const id = await explainConflicts(() =>
        repository.insertVehicle(db, familyId, userId, input),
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
    await withTransaction(this.pool, async (db) => {
      const saved = await explainConflicts(() =>
        repository.updateVehicle(db, familyId, id, version, input, this.seesInsurance(auth)),
      );
      if (!saved) throw changedMeanwhile();
      await this.documents.replace(db, familyId, id, known, input.documentIds);
      await this.audit(db, auth, 'vehicles.updated', id, ip);
    });
  }

  async setArchived(auth: AuthContext, id: string, archived: boolean, ip: string): Promise<void> {
    const vehicle = await this.find(auth, id);
    if (vehicle.archived === archived) return;
    await withTransaction(this.pool, async (db) => {
      await explainConflicts(() => repository.setArchived(db, auth.user.familyId, id, archived));
      await this.audit(db, auth, archived ? 'vehicles.sold' : 'vehicles.restored', id, ip);
    });
  }

  async addRecord(
    auth: AuthContext,
    id: string,
    name: RecordTypeName,
    input: Record<string, unknown>,
    ip: string,
  ): Promise<string> {
    await this.find(auth, id);
    return withTransaction(this.pool, async (db) => {
      const recordId = await records.insertRecord(db, listOf(auth, id, name), input);
      await this.audit(db, auth, `vehicles.${name}_added`, id, ip);
      return recordId;
    });
  }

  async updateRecord(
    auth: AuthContext,
    id: string,
    name: RecordTypeName,
    recordId: string,
    version: number,
    input: Record<string, unknown>,
    ip: string,
  ): Promise<void> {
    await this.find(auth, id);
    await withTransaction(this.pool, async (db) => {
      const list = listOf(auth, id, name);
      if (!(await records.updateRecord(db, list, recordId, version, input))) {
        throw changedMeanwhile();
      }
      await this.audit(db, auth, `vehicles.${name}_updated`, id, ip);
    });
  }

  async deleteRecord(
    auth: AuthContext,
    id: string,
    name: RecordTypeName,
    recordId: string,
    ip: string,
  ): Promise<void> {
    await this.find(auth, id);
    await withTransaction(this.pool, async (db) => {
      if (!(await records.deleteRecord(db, listOf(auth, id, name), recordId))) {
        throw new AppError(404, 'NOT_FOUND', 'This record was not found.');
      }
      await this.audit(db, auth, `vehicles.${name}_deleted`, id, ip);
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

const conflict = (field: string, message: string) =>
  new AppError(409, 'CONFLICT', message, { [field]: message });
const policyNotFound = () => conflict('policyId', 'The chosen policy was not found.');

async function explainConflicts<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    switch ((error as { constraint?: string }).constraint) {
      case 'vehicles_registration_key':
        throw conflict('registrationNumber', 'There is already a vehicle with this number.');
      case 'vehicles_owner_fkey':
        throw conflict('ownerId', 'The chosen family member was not found.');
      case 'vehicles_policy_fkey':
        throw policyNotFound();
      default:
        throw error;
    }
  }
}
