import type pg from 'pg';
import type { AuthContext } from '../auth/auth.types.js';
import { nextTime } from '../calendar/recurrence.js';
import { MONTHS_BETWEEN } from '../finances/finances.schemas.js';
import { OwnedItems } from '../records/owned-items.js';
import { todayIn, type SettingsService } from '../settings/settings.service.js';
import { findSubscriptions, SUBSCRIPTION_COLUMNS } from './subscriptions.repository.js';
import type { SubscriptionRow } from './subscriptions.repository.js';
import type { SubscriptionInput } from './subscriptions.schemas.js';

type Subscription = SubscriptionRow & {
  /** After the last day of a cancelled one. */
  ended: boolean;
  /** What it costs in a month, and nothing once it has ended. */
  monthlyNow: number;
  /** It renews by itself, so this moves on without anyone changing it. */
  nextOn: string | null;
};

export class SubscriptionsService extends OwnedItems<Subscription, SubscriptionInput, never> {
  constructor(pool: pg.Pool, settings: Pick<SettingsService, 'current'>) {
    super(pool, settings, {
      table: 'subscriptions',
      singular: 'subscription',
      columns: SUBSCRIPTION_COLUMNS,
      records: {},
      conflicts: {
        subscriptions_payer_fkey: ['payerId', 'The chosen family member was not found.'],
      },
    });
  }

  protected async load(familyId: string, id?: string): Promise<Subscription[]> {
    const today = todayIn(this.settings.current.general.timezone);
    return (await findSubscriptions(this.pool, familyId, id)).map((row) => {
      const { endsOn, renewsOn, frequency, amount } = row;
      const months = MONTHS_BETWEEN[frequency];
      const ended = endsOn !== null && endsOn < today;
      const next = renewsOn && nextTime(renewsOn, months, today);
      return {
        ...row,
        ended,
        monthlyNow: ended ? 0 : amount / months,
        nextOn: endsOn && next && next >= endsOn ? null : next,
      };
    });
  }

  /**
   * For the start page and reminders. Monthly ones are left out: they would be there all the
   * time, and are easy to cancel later.
   */
  async summary(auth: AuthContext, until: string, limit: number) {
    const current = (await this.list(auth)).filter(({ archived, ended }) => !archived && !ended);
    return {
      count: current.length,
      due: current
        .flatMap(({ id, name: title, frequency, nextOn: dueOn }) =>
          frequency !== 'monthly' && dueOn && dueOn <= until ? [{ id, title, dueOn }] : [],
        )
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
        .slice(0, limit),
    };
  }
}
