import type pg from 'pg';
import { withTransaction } from '../../../../../databases/connection/database.pool.js';
import { AppError } from '../../utils/app-error.js';
import { recordAudit } from '../audit/audit.repository.js';
import { deleteUserSessions } from '../auth/auth.repository.js';
import type { AuthContext } from '../auth/auth.types.js';
import {
  canManageRole,
  effectivePermissions,
  type Permission,
  type PermissionOverrides,
  type Role,
} from './permissions.js';
import * as repository from './users.repository.js';
import type { ManagedUser } from './users.repository.js';

export interface UserChange {
  displayName?: string | undefined;
  role?: Role | undefined;
  isActive?: boolean | undefined;
}

export type UserView = ManagedUser & { permissions: Permission[]; canManage: boolean };

const notFound = () => new AppError(404, 'NOT_FOUND', 'This person was not found.');

export class UsersService {
  constructor(private readonly pool: pg.Pool) {}

  async list(auth: AuthContext): Promise<UserView[]> {
    const users = await repository.listUsers(this.pool, auth.user.familyId);
    return users.map((user) => toView(user, auth));
  }

  async get(auth: AuthContext, id: string): Promise<UserView> {
    const user = await repository.findUser(this.pool, auth.user.familyId, id);
    if (!user) throw notFound();
    return toView(user, auth);
  }

  async update(auth: AuthContext, id: string, change: UserChange, ip: string): Promise<UserView> {
    return this.changeUser(auth, id, async (db, user) => {
      const next = {
        displayName: change.displayName ?? user.displayName,
        role: change.role ?? user.role,
        isActive: change.isActive ?? user.isActive,
      };
      if (next.role !== user.role && !canManageRole(auth.user.role, next.role)) {
        throw new AppError(403, 'ROLE_TOO_HIGH', 'You cannot give someone this role.');
      }
      await repository.updateUser(db, id, next);
      if (
        user.role === 'super_admin' &&
        (await repository.countActiveSuperAdmins(db, auth.user.familyId)) === 0
      ) {
        throw new AppError(409, 'LAST_ADMIN', 'The family needs at least one active Super Admin.');
      }
      // Exceptions were chosen for the old role and could be wrong for the new one.
      if (next.role !== user.role) await repository.clearOverrides(db, id);
      if (!next.isActive) await deleteUserSessions(db, id);

      const details: Record<string, unknown> = {};
      for (const key of ['displayName', 'role', 'isActive'] as const) {
        if (next[key] !== user[key]) details[key] = { from: user[key], to: next[key] };
      }
      if (Object.keys(details).length === 0) return;
      await this.audit(db, auth, 'users.updated', id, ip, details);
    });
  }

  async setPermissions(
    auth: AuthContext,
    id: string,
    changes: Partial<Record<Permission, boolean | null>>,
    ip: string,
  ): Promise<UserView> {
    return this.changeUser(auth, id, async (db, user) => {
      if (user.role === 'super_admin') {
        throw new AppError(409, 'ALWAYS_ALLOWED', 'A Super Admin always has every permission.');
      }
      const details: PermissionOverrides | Record<string, unknown> = {};
      for (const [permission, allowed] of Object.entries(changes) as [
        Permission,
        boolean | null,
      ][]) {
        // Otherwise someone could hand out more access than they have.
        if (!auth.user.permissions.includes(permission)) {
          throw new AppError(
            403,
            'NOT_YOURS',
            'You can only change permissions you have yourself.',
          );
        }
        await repository.setOverride(db, id, permission, allowed);
        details[permission] = allowed ?? 'role default';
      }
      await this.audit(db, auth, 'users.permissions_changed', id, ip, details);
    });
  }

  async logoutEverywhere(auth: AuthContext, id: string, ip: string): Promise<void> {
    await this.changeUser(auth, id, async (db) => {
      await deleteUserSessions(db, id);
      await this.audit(db, auth, 'users.logged_out', id, ip);
    });
  }

  /** Returns the person if the caller may manage them, for actions outside this service. */
  async getManageable(auth: AuthContext, id: string): Promise<ManagedUser> {
    const user = await repository.findUser(this.pool, auth.user.familyId, id);
    assertManageable(auth, user);
    return user;
  }

  async renameFamily(auth: AuthContext, name: string, ip: string): Promise<void> {
    await withTransaction(this.pool, async (db) => {
      await repository.renameFamily(db, auth.user.familyId, name);
      await recordAudit(db, {
        familyId: auth.user.familyId,
        actorId: auth.user.id,
        action: 'family.renamed',
        details: { from: auth.user.familyName, to: name },
        ip,
      });
    });
  }

  /** Loads the person, checks authority, applies `work`, all in one transaction. */
  private async changeUser(
    auth: AuthContext,
    id: string,
    work: (db: pg.PoolClient, user: ManagedUser) => Promise<void>,
  ): Promise<UserView> {
    const { familyId } = auth.user;
    return withTransaction(this.pool, async (db) => {
      await repository.lockFamily(db, familyId);
      const user = await repository.findUser(db, familyId, id);
      assertManageable(auth, user);
      await work(db, user);
      return toView((await repository.findUser(db, familyId, id))!, auth);
    });
  }

  private audit(
    db: pg.PoolClient,
    auth: AuthContext,
    action: string,
    id: string,
    ip: string,
    details?: Record<string, unknown>,
  ): Promise<void> {
    return recordAudit(db, {
      familyId: auth.user.familyId,
      actorId: auth.user.id,
      action,
      target: { type: 'user', id },
      ...(details && { details }),
      ip,
    });
  }
}

function toView(user: ManagedUser, auth: AuthContext): UserView {
  return {
    ...user,
    permissions: effectivePermissions(user.role, user.overrides),
    canManage: user.id !== auth.user.id && canManageRole(auth.user.role, user.role),
  };
}

function assertManageable(
  auth: AuthContext,
  user: ManagedUser | undefined,
): asserts user is ManagedUser {
  if (!user) throw notFound();
  if (user.id === auth.user.id) {
    throw new AppError(409, 'OWN_ACCOUNT', 'Ask another administrator to change your own account.');
  }
  if (!canManageRole(auth.user.role, user.role)) {
    throw new AppError(403, 'ROLE_TOO_HIGH', 'You cannot change someone with this role.');
  }
}
