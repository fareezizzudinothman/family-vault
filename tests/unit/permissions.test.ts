import { describe, expect, it } from 'vitest';
import {
  ALL_PERMISSIONS,
  canManageRole,
  effectivePermissions,
  ROLES,
} from '../../backend/src/modules/users/permissions.js';

describe('effectivePermissions', () => {
  it('starts from the role and applies individual exceptions', () => {
    const viewer = effectivePermissions('viewer', {});
    expect(viewer).toContain('members.view');
    expect(viewer).not.toContain('users.view');
    expect(effectivePermissions('viewer', { 'users.view': true })).toContain('users.view');
    expect(effectivePermissions('adult', { 'users.view': false })).not.toContain('users.view');
  });

  it('never restricts a Super Admin', () => {
    expect(effectivePermissions('super_admin', { 'users.view': false })).toEqual(ALL_PERMISSIONS);
  });

  it('ignores names it does not know', () => {
    const unknown = { 'system.everything': true } as Record<string, boolean>;
    expect(effectivePermissions('child', unknown)).toEqual(effectivePermissions('child', {}));
  });
});

describe('canManageRole', () => {
  it('allows only lower roles, except for a Super Admin', () => {
    const manageable = (actor: (typeof ROLES)[number]) =>
      ROLES.filter((target) => canManageRole(actor, target));
    expect(manageable('super_admin')).toEqual([...ROLES]);
    expect(manageable('family_admin')).toEqual(['adult', 'viewer', 'child']);
    expect(manageable('adult')).toEqual(['viewer', 'child']);
    expect(manageable('child')).toEqual([]);
  });
});
