import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  test: {
    include: ['apps/tests/{unit,integration,security}/**/*.test.ts'],
    env: { NODE_ENV: 'test', LOG_LEVEL: 'silent' },
    testTimeout: 15_000,
    hookTimeout: 30_000,
    coverage: {
      provider: 'v8',
      include: ['apps/backend/src/**/*.ts', 'databases/connection/**/*.ts'],
      // Entry points: covered by the browser and command-line tests, which run them as processes.
      exclude: [
        'apps/backend/src/server.ts',
        'apps/backend/src/cli/**',
        'apps/backend/src/jobs/**',
        '**/*.types.ts',
      ],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
