import type pg from 'pg';
import type { AuthContext } from '../auth/auth.types.js';
import { PAYMENTS_PER_YEAR } from '../insurance/insurance.schemas.js';
import type { InsuranceService } from '../insurance/insurance.service.js';
import type { AssetService, PropertyService } from '../property/property.service.js';
import { OwnedItems } from '../records/owned-items.js';
import type { ModuleName } from '../settings/settings.schemas.js';
import { todayIn, type SettingsService } from '../settings/settings.service.js';
import type { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import type { Permission } from '../users/permissions.js';
import type { VehiclesService } from '../vehicles/vehicles.service.js';
import * as repository from './finances.repository.js';
import type { CommitmentRow, LoanRow, Saving } from './finances.repository.js';
import {
  COMMITMENT_RECORDS,
  LOAN_RECORDS,
  MONTHS_BETWEEN,
  SAVING_RECORDS,
  type CommitmentInput,
  type LoanInput,
  type SavingInput,
} from './finances.schemas.js';
import { monthlyOf, outstandingOf } from './loans.js';

type Settings = Pick<SettingsService, 'current'>;
const NOT_FOUND = 'The chosen family member was not found.';

export class SavingsService extends OwnedItems<Saving, SavingInput, keyof typeof SAVING_RECORDS> {
  constructor(pool: pg.Pool, settings: Settings) {
    super(pool, settings, {
      table: 'savings',
      singular: 'saving',
      columns: repository.SAVING_COLUMNS,
      records: SAVING_RECORDS,
      conflicts: { savings_owner_fkey: ['ownerId', NOT_FOUND] },
    });
  }

  protected load(familyId: string, id?: string) {
    return repository.findSavings(this.pool, familyId, id);
  }
}

type Loan = LoanRow & { outstanding: number | null; estimated: boolean; monthlyNow: number };

export class LoansService extends OwnedItems<Loan, LoanInput, keyof typeof LOAN_RECORDS> {
  constructor(pool: pg.Pool, settings: Settings) {
    super(pool, settings, {
      table: 'loans',
      singular: 'loan',
      columns: repository.LOAN_COLUMNS,
      records: LOAN_RECORDS,
      conflicts: { loans_borrower_fkey: ['borrowerId', NOT_FOUND] },
    });
  }

  protected async load(familyId: string, id?: string): Promise<Loan[]> {
    const today = todayIn(this.settings.current.general.timezone);
    return (await repository.findLoans(this.pool, familyId, id)).map((loan) => ({
      ...loan,
      ...outstandingOf(loan, today),
      monthlyNow: monthlyOf(loan, today),
    }));
  }
}

type Commitment = CommitmentRow & { ended: boolean; monthlyNow: number };

export class CommitmentsService extends OwnedItems<
  Commitment,
  CommitmentInput,
  keyof typeof COMMITMENT_RECORDS
> {
  constructor(pool: pg.Pool, settings: Settings) {
    super(pool, settings, {
      table: 'commitments',
      singular: 'commitment',
      columns: repository.COMMITMENT_COLUMNS,
      records: COMMITMENT_RECORDS,
      conflicts: { commitments_payer_fkey: ['payerId', NOT_FOUND] },
    });
  }

  protected async load(familyId: string, id?: string): Promise<Commitment[]> {
    const today = todayIn(this.settings.current.general.timezone);
    return (await repository.findCommitments(this.pool, familyId, id)).map((row) => {
      const ended = row.endsOn !== null && row.endsOn < today;
      return {
        ...row,
        ended,
        monthlyNow: ended ? 0 : row.amount / MONTHS_BETWEEN[row.frequency],
        // Nothing is due after the last day.
        dueOn: row.endsOn && row.dueOn && row.dueOn > row.endsOn ? null : row.dueOn,
      };
    });
  }
}

/** One line of the overview, from whichever module it comes. */
interface Line {
  source:
    'saving' | 'loan' | 'commitment' | 'property' | 'asset' | 'vehicle' | 'policy' | 'subscription';
  id: string;
  name: string;
  /** What it is: a kind of saving, loan or commitment, or `property`, `rent`, `bills`, ... */
  kind: string;
  /** Null when nothing was entered to work it out. */
  amount: number | null;
  /** Worked out by the app, or the price once paid, and not a known amount. */
  estimated: boolean;
}

interface Part {
  assets: Line[];
  liabilities: Line[];
  monthly: Line[];
}

interface Modules {
  property: PropertyService;
  assets: AssetService;
  vehicles: VehiclesService;
  insurance: InsuranceService;
  subscriptions: SubscriptionsService;
}

/** The permission for each part that comes from another page. */
const PARTS = {
  property: 'property.view',
  inventory: 'property.view',
  vehicles: 'vehicles.view',
  insurance: 'insurance.view',
  subscriptions: 'subscriptions.view',
} as const satisfies Partial<Record<ModuleName, Permission>>;

const current = <T extends { archived: boolean }>(items: T[]) =>
  items.filter(({ archived }) => !archived);
const total = (lines: Line[]) =>
  Math.round(lines.reduce((sum, { amount }) => sum + (amount ?? 0), 0) * 100) / 100;
const largestFirst = (lines: Line[]) =>
  lines.sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0) || a.name.localeCompare(b.name));

export class FinancesService {
  readonly savings: SavingsService;
  readonly loans: LoansService;
  readonly commitments: CommitmentsService;

  constructor(
    pool: pg.Pool,
    private readonly settings: Settings,
    private readonly modules: Modules,
  ) {
    this.savings = new SavingsService(pool, settings);
    this.loans = new LoansService(pool, settings);
    this.commitments = new CommitmentsService(pool, settings);
  }

  /**
   * What the family owns, owes and pays every month. What comes from other pages is
   * added only for people who may see those, and `missing` says what was left out.
   */
  async overview(auth: AuthContext) {
    const { modules } = this.settings.current;
    const sees = (module: keyof typeof PARTS) =>
      modules[module] && auth.user.permissions.includes(PARTS[module]);
    const [savings, loans, commitments, ...others] = await Promise.all([
      this.savings.list(auth),
      this.loans.list(auth),
      this.commitments.list(auth),
      sees('property') ? this.propertyLines(auth) : undefined,
      sees('inventory') ? this.assetLines(auth) : undefined,
      sees('vehicles') ? this.vehicleLines(auth) : undefined,
      sees('insurance') ? this.insuranceLines(auth) : undefined,
      sees('subscriptions') ? this.subscriptionLines(auth) : undefined,
    ]);
    const added = others.filter((part) => part !== undefined);

    const assets = largestFirst([
      ...current(savings).map(({ id, name, kind, value, valuedOn }) => ({
        source: 'saving' as const,
        id,
        name,
        kind,
        amount: value,
        estimated: valuedOn === null,
      })),
      ...added.flatMap((part) => part.assets),
    ]);
    const liabilities = largestFirst([
      ...current(loans).map(({ id, name, kind, outstanding, estimated }) => ({
        source: 'loan' as const,
        id,
        name,
        kind,
        amount: outstanding,
        estimated,
      })),
      ...added.flatMap((part) => part.liabilities),
    ]).filter(({ amount }) => amount !== 0);
    const monthly = largestFirst([
      ...current(commitments).map(({ id, name, kind, monthlyNow }) => ({
        source: 'commitment' as const,
        id,
        name,
        kind,
        amount: monthlyNow,
        estimated: false,
      })),
      ...current(loans).map(({ id, name, monthlyNow }) => ({
        source: 'loan' as const,
        id,
        name,
        kind: 'loan',
        amount: monthlyNow,
        estimated: false,
      })),
      ...added.flatMap((part) => part.monthly),
    ]).filter(({ amount }) => amount);

    const [owned, owed] = [total(assets), total(liabilities)];
    return {
      assets,
      liabilities,
      monthly,
      totals: {
        assets: owned,
        liabilities: owed,
        netWorth: Math.round((owned - owed) * 100) / 100,
        monthly: total(monthly),
      },
      missing: (Object.keys(PARTS) as (keyof typeof PARTS)[]).filter(
        (module) => modules[module] && !sees(module),
      ),
      former: [...savings, ...loans, ...commitments].filter(({ archived }) => archived).length,
    };
  }

  /** For the start page: payments, and savings that mature. */
  async summary(auth: AuthContext, until: string, limit: number) {
    const today = this.today();
    const [savings, commitments] = await Promise.all([
      this.savings.list(auth),
      this.commitments.list(auth),
    ]);
    const due = [
      ...current(commitments).map(({ id, name: title, dueOn }) => ({
        kind: 'commitment' as const,
        id,
        title,
        dueOn,
      })),
      ...current(savings).map(({ id, name: title, maturesOn, valuedOn }) => ({
        kind: 'maturity' as const,
        id,
        title,
        // A balance noted since then shows that someone looked after it.
        dueOn: maturesOn && maturesOn < today && (valuedOn ?? '') >= maturesOn ? null : maturesOn,
      })),
    ];
    return {
      due: due
        .filter((item): item is typeof item & { dueOn: string } => item.dueOn !== null)
        .filter(({ dueOn }) => dueOn <= until)
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
        .slice(0, limit),
    };
  }

  private today(): string {
    return todayIn(this.settings.current.general.timezone);
  }

  /** A home the family rents is neither owned nor owed: only its rent counts. */
  private async propertyLines(auth: AuthContext): Promise<Part> {
    const [allProperties, bills] = await Promise.all([
      this.modules.property.list(auth),
      this.modules.property.monthlyBills(auth),
    ]);
    const properties = current(allProperties);
    const own = properties.filter(({ usage }) => usage !== 'rented');
    const about = { source: 'property' as const };
    const loans = own.map((home) => this.loanLines(about.source, home.name, home));
    return {
      assets: own.map(({ id, name, value, valuedOn }) => ({
        ...about,
        id,
        name,
        kind: 'property',
        amount: value,
        estimated: valuedOn === null,
      })),
      liabilities: loans.flatMap(({ liabilities }) => liabilities),
      monthly: [
        ...loans.flatMap(({ monthly }) => monthly),
        ...properties
          .filter(({ usage }) => usage === 'rented')
          .map(({ id, name, rentMonthly }) => ({
            ...about,
            id,
            name,
            kind: 'rent',
            amount: rentMonthly,
            estimated: false,
          })),
        ...bills.map(({ id, name, monthly }) => ({
          ...about,
          id,
          name,
          kind: 'bills',
          amount: monthly,
          estimated: false,
        })),
      ],
    };
  }

  /** Only things with a value: most of a household has none. */
  private async assetLines(auth: AuthContext): Promise<Part> {
    return {
      assets: current(await this.modules.assets.list(auth))
        .filter(({ value }) => value !== null)
        .map(({ id, name, value, valuedOn }) => ({
          source: 'asset' as const,
          id,
          name,
          kind: 'asset',
          amount: value,
          estimated: valuedOn === null,
        })),
      liabilities: [],
      monthly: [],
    };
  }

  private async subscriptionLines(auth: AuthContext): Promise<Part> {
    return {
      assets: [],
      liabilities: [],
      monthly: current(await this.modules.subscriptions.list(auth)).map(
        ({ id, name, monthlyNow }) => ({
          source: 'subscription' as const,
          id,
          name,
          kind: 'subscription',
          amount: monthlyNow,
          estimated: false,
        }),
      ),
    };
  }

  private async vehicleLines(auth: AuthContext): Promise<Part> {
    const vehicles = current(await this.modules.vehicles.list(auth)).map((vehicle) => ({
      ...vehicle,
      name: [vehicle.brand, vehicle.model].filter(Boolean).join(' '),
    }));
    const loans = vehicles.map((vehicle) => this.loanLines('vehicle', vehicle.name, vehicle));
    return {
      assets: vehicles.map(({ id, name, currentValue, purchasePrice }) => ({
        source: 'vehicle' as const,
        id,
        name,
        kind: 'vehicle',
        amount: currentValue ?? purchasePrice,
        estimated: currentValue === null,
      })),
      liabilities: loans.flatMap(({ liabilities }) => liabilities),
      monthly: loans.flatMap(({ monthly }) => monthly),
    };
  }

  private async insuranceLines(auth: AuthContext): Promise<Part> {
    const { policies } = await this.modules.insurance.overview(auth);
    return {
      assets: [],
      liabilities: [],
      monthly: policies
        .filter(({ active }) => active)
        .map(({ id, plan, provider, premiumAmount, frequency }) => ({
          source: 'policy' as const,
          id,
          name: plan ?? provider,
          kind: 'insurance',
          amount: ((premiumAmount ?? 0) * PAYMENTS_PER_YEAR[frequency]) / 12,
          estimated: false,
        })),
    };
  }

  /** The loan written down with a property or vehicle, if there is one. */
  private loanLines(
    source: 'property' | 'vehicle',
    name: string,
    item: {
      id: string;
      loanLender: string | null;
      loanAmount: number | null;
      loanMonthly: number | null;
      loanEndsOn: string | null;
    },
  ): Omit<Part, 'assets'> {
    const { id, loanLender, loanAmount: amount, loanMonthly: monthly, loanEndsOn: endsOn } = item;
    if (!loanLender && amount === null && monthly === null && !endsOn) {
      return { liabilities: [], monthly: [] };
    }
    const facts = { amount, monthly, endsOn };
    const today = this.today();
    const { outstanding, estimated } = outstandingOf(facts, today);
    const about = { source, id, name };
    return {
      liabilities: [
        {
          ...about,
          kind: source === 'property' ? 'housing' : 'vehicle',
          amount: outstanding,
          estimated,
        },
      ],
      monthly: [{ ...about, kind: 'loan', amount: monthlyOf(facts, today), estimated: false }],
    };
  }
}
