import path from 'node:path';

export const E2E_DIRECTORY = path.resolve('test-results/e2e-data');
export const OUTBOX = path.join(E2E_DIRECTORY, 'outbox');
export const STORAGE = path.join(E2E_DIRECTORY, 'storage');
export const E2E_PASSWORD = 'river lamp orange 7';

const SCENARIOS = [
  'login',
  'reset',
  'mfa',
  'expired',
  'people',
  'members',
  'tree',
  'documents',
  'settings',
  'gallery',
  'children',
  'insurance',
  'vehicles',
  'property',
  'finances',
  'contacts',
  'emergency',
  'calendar',
  'notes',
  'subscriptions',
  'guide',
  'theme',
  'motion',
  'app',
] as const;
/** Each test has its own account, so tests can run at the same time. */
export const accountFor = (scenario: (typeof SCENARIOS)[number], project: string) =>
  `${scenario}.${project}@example.com`;
export const USERS = SCENARIOS.flatMap((scenario) =>
  ['desktop', 'mobile'].map((project) => accountFor(scenario, project)),
);
