export const ROLES = ['super_admin', 'family_admin', 'adult', 'viewer', 'child'] as const;
export type Role = (typeof ROLES)[number];

/** Everything that can be allowed or denied. Each module adds its own entries here. */
export const PERMISSIONS = {
  'users.view': 'See who has an account',
  'users.manage': 'Invite people and manage accounts',
  'users.permissions': 'Change individual permissions',
  'family.manage': 'Rename the family',
  'audit.view': 'See the activity log',
  'settings.manage': 'Change system settings',
  'members.view': 'See family member profiles',
  'members.manage': 'Add and change family member profiles',
  'members.identity': 'See and change ID and passport numbers',
  'documents.view': 'See shared documents',
  'documents.sensitive': 'See shared identity, medical, financial and legal documents',
  'documents.manage': 'Add and change documents',
  'documents.delete': 'Delete shared documents in the trash for good',
  'gallery.view': 'See shared photos and videos',
  'gallery.manage': 'Add and change photos, videos and albums',
  'gallery.delete': 'Delete shared photos and videos in the trash for good',
  'insurance.view': 'See insurance policies, claims and payments',
  'insurance.manage': 'Add and change insurance policies',
  'vehicles.view': 'See vehicles, their loans, road tax and service history',
  'vehicles.manage': 'Add and change vehicles',
  'property.view': 'See properties, their loans and bills, and the inventory',
  'property.manage': 'Add and change properties and the inventory',
  'finances.view': 'See savings, loans, commitments and what the family owns and owes',
  'finances.manage': 'Add and change savings, loans and commitments',
  'contacts.view': 'See the contacts',
  'contacts.manage': 'Add and change contacts',
  'emergency.view': 'See emergency profiles with health information',
  'emergency.manage': 'Add and change emergency profiles',
  'calendar.view': 'See the calendar',
  'calendar.medical': 'See medical appointments of others in the calendar',
  'calendar.manage': 'Add and change events',
  'notes.view': 'See shared notes',
  'notes.manage': 'Add and change notes',
  'notes.delete': 'Delete shared notes in the trash for good',
  'subscriptions.view': 'See subscriptions and what they cost',
  'subscriptions.manage': 'Add and change subscriptions',
  'children.view': "See children's growth, schools and milestones",
  'children.medical': "See children's health records",
  'children.manage': "Add and change children's records, and see school fees",
} as const;
export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as [Permission, ...Permission[]];

const ROLE_DEFAULTS: Record<Role, readonly Permission[]> = {
  super_admin: ALL_PERMISSIONS,
  // System settings affect the server itself, so only a Super Admin has them by default.
  family_admin: ALL_PERMISSIONS.filter((permission) => permission !== 'settings.manage'),
  // Without the finances: an administrator decides who may see them.
  adult: [
    'users.view',
    'members.view',
    'members.manage',
    'documents.view',
    'documents.sensitive',
    'documents.manage',
    'gallery.view',
    'gallery.manage',
    'children.view',
    'children.medical',
    'children.manage',
    'insurance.view',
    'insurance.manage',
    'vehicles.view',
    'vehicles.manage',
    'property.view',
    'property.manage',
    'contacts.view',
    'contacts.manage',
    'emergency.view',
    'emergency.manage',
    'calendar.view',
    'calendar.medical',
    'calendar.manage',
    'notes.view',
    'notes.manage',
    'subscriptions.view',
    'subscriptions.manage',
  ],
  viewer: [
    'members.view',
    'documents.view',
    'gallery.view',
    'children.view',
    'contacts.view',
    'calendar.view',
    'notes.view',
  ],
  child: ['members.view', 'gallery.view', 'calendar.view', 'notes.view'],
};

export type PermissionOverrides = Partial<Record<Permission, boolean>>;

/** Role defaults plus individual exceptions. A Super Admin always has everything. */
export function effectivePermissions(role: Role, overrides: PermissionOverrides): Permission[] {
  if (role === 'super_admin') return [...ALL_PERMISSIONS];
  return ALL_PERMISSIONS.filter(
    (permission) => overrides[permission] ?? ROLE_DEFAULTS[role].includes(permission),
  );
}

/**
 * Who may manage whom: a Super Admin everyone, others only roles below their own.
 * Used both for the person being changed and for the role being given.
 */
export function canManageRole(actor: Role, target: Role): boolean {
  return actor === 'super_admin' || ROLES.indexOf(actor) < ROLES.indexOf(target);
}
