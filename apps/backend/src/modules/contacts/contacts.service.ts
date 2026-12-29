import type pg from 'pg';
import { withTransaction } from '../../../../../databases/connection/database.pool.js';
import type { AuthContext } from '../auth/auth.types.js';
import { OwnedItems } from '../records/owned-items.js';
import { todayIn, type SettingsService } from '../settings/settings.service.js';
import type { ModuleName } from '../settings/settings.schemas.js';
import type { Permission } from '../users/permissions.js';
import * as repository from './contacts.repository.js';
import type { Contact, FoundContact, Source } from './contacts.repository.js';
import type { ContactInput } from './contacts.schemas.js';

/** Whoever may not see a page does not see the contacts entered on it either. */
const SOURCES: [Source, ModuleName, ...Permission[]][] = [
  ['policy', 'insurance', 'insurance.view'],
  ['vehicle', 'vehicles', 'vehicles.view'],
  ['health', 'children', 'children.view', 'children.medical'],
  ['school', 'children', 'children.view'],
];

export class ContactsService extends OwnedItems<Contact, ContactInput, never> {
  constructor(pool: pg.Pool, settings: Pick<SettingsService, 'current'>) {
    super(pool, settings, {
      table: 'contacts',
      singular: 'contact',
      columns: repository.CONTACT_COLUMNS,
      records: {},
      conflicts: {},
    });
  }

  protected load(familyId: string, id?: string) {
    return repository.findContacts(this.pool, familyId, id);
  }

  /** Agents, workshops, doctors and teachers from other pages. They are changed there. */
  async elsewhere(auth: AuthContext): Promise<FoundContact[]> {
    const { modules, general } = this.settings.current;
    const { familyId, permissions } = auth.user;
    const today = todayIn(general.timezone);
    const lists = await Promise.all(
      SOURCES.filter(
        ([, module, ...needed]) =>
          modules[module] && needed.every((permission) => permissions.includes(permission)),
      ).map(([source]) => repository.findElsewhere(this.pool, source, familyId, today)),
    );
    return lists.flat();
  }

  async setFavourite(auth: AuthContext, id: string, favourite: boolean, ip: string): Promise<void> {
    await this.find(auth, id);
    await withTransaction(this.pool, async (db) => {
      await repository.setFavourite(db, auth.user.familyId, id, favourite);
      await this.audit(db, auth, 'contacts.updated', id, ip);
    });
  }
}
