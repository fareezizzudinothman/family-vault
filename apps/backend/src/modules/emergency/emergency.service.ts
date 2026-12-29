import type pg from 'pg';
import { conflict } from '../../utils/rows.js';
import type { AuthContext } from '../auth/auth.types.js';
import type { ChildrenService } from '../children/children.service.js';
import type { InsuranceService } from '../insurance/insurance.service.js';
import { OwnedItems } from '../records/owned-items.js';
import { todayIn, type SettingsService } from '../settings/settings.service.js';
import type { Permission } from '../users/permissions.js';
import * as repository from './emergency.repository.js';
import type { EmergencyProfile } from './emergency.repository.js';
import { EMERGENCY_RECORDS, type EmergencyInput } from './emergency.schemas.js';

/** The kinds of insurance that matter in a hospital. */
const HEALTH_COVER: string[] = ['medical', 'critical_illness', 'accident'];

interface Modules {
  children: ChildrenService;
  insurance: InsuranceService;
}

export class EmergencyService extends OwnedItems<
  EmergencyProfile,
  EmergencyInput,
  keyof typeof EMERGENCY_RECORDS
> {
  constructor(
    pool: pg.Pool,
    settings: Pick<SettingsService, 'current'>,
    private readonly modules: Modules,
  ) {
    super(pool, settings, {
      table: 'emergency_profiles',
      singular: 'emergency_profile',
      columns: repository.EMERGENCY_COLUMNS,
      records: EMERGENCY_RECORDS,
      conflicts: {
        emergency_profiles_member_fkey: ['memberId', 'This person was not found.'],
        emergency_profiles_member_key: [
          'memberId',
          'This person already has one. It may be under "No longer needed".',
        ],
      },
    });
  }

  protected load(familyId: string, id?: string) {
    return repository.findProfiles(this.pool, familyId, id);
  }

  /** Who has a profile, without anything about their health. */
  people(auth: AuthContext) {
    return repository.listPeople(this.pool, auth.user.familyId);
  }

  /**
   * One profile, with what is known from other pages. Every visit is logged. `missing` says
   * what was left out, because an incomplete list could otherwise look complete.
   */
  async open(auth: AuthContext, id: string, ip: string) {
    const profile = await this.get(auth, id);
    const { id: userId, familyId, permissions } = auth.user;
    if (!(await repository.openedRecently(this.pool, userId, familyId, id))) {
      await this.audit(this.pool, auth, 'emergency_profiles.viewed', id, ip);
    }
    const { modules } = this.settings.current;
    const may = (...needed: Permission[]) => needed.every((p) => permissions.includes(p));
    const seesChildren = modules.children && may('children.view', 'children.medical');
    const seesInsurance = modules.insurance && may('insurance.view');
    const [child, insurance] = await Promise.all([
      profile.isChild && seesChildren ? this.childHealth(auth, profile.memberId) : null,
      seesInsurance ? this.cover(auth, profile.memberId) : [],
    ]);
    return {
      ...profile,
      child,
      insurance,
      missing: [
        ...(profile.isChild && !seesChildren ? ['children'] : []),
        ...(seesInsurance ? [] : ['insurance']),
      ],
    };
  }

  /** The records are about one person, so a profile never moves to someone else. */
  override async update(
    auth: AuthContext,
    id: string,
    version: number,
    input: EmergencyInput,
    ip: string,
  ): Promise<void> {
    const { memberId } = await this.find(auth, id);
    if (memberId !== input.memberId) throw conflict('memberId', 'The person cannot be changed.');
    await super.update(auth, id, version, input, ip);
  }

  /** For the start page: profiles nobody has checked for a year. */
  async summary(auth: AuthContext, until: string, limit: number) {
    const people = await this.people(auth);
    return {
      due: people
        .filter(({ id, archived, checkAgainOn }) => id && !archived && checkAgainOn! <= until)
        .map(({ id, name, checkAgainOn }) => ({ id: id!, title: name, dueOn: checkAgainOn! }))
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
        .slice(0, limit),
    };
  }

  /** What is written down on the Children page. */
  private async childHealth(auth: AuthContext, memberId: string) {
    const { records } = await this.modules.children.get(auth, memberId);
    const today = todayIn(this.settings.current.general.timezone);
    return {
      allergies: records.allergies ?? [],
      medications: (records.medications ?? []).filter(
        ({ endedOn }) => !endedOn || (endedOn as string) >= today,
      ),
      doctors: records.doctors ?? [],
    };
  }

  private async cover(auth: AuthContext, memberId: string) {
    const { policies } = await this.modules.insurance.overview(auth);
    return policies
      .filter(
        ({ active, category, insured }) =>
          active && HEALTH_COVER.includes(category) && insured.some(({ id }) => id === memberId),
      )
      .map(({ id, category, provider, plan, policyNumber, agentName, agentPhone }) => ({
        id,
        category,
        provider,
        plan,
        policyNumber,
        agentName,
        agentPhone,
      }));
  }
}
