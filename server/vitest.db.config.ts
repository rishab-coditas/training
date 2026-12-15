import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Database tests: real Postgres at TEST_DATABASE_URL (a database whose name ends in _test).
// Run with `npm run test:db`. Files run one at a time because they share the database.
if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.db.test.ts'],
    globalSetup: ['src/test-db/global-setup.ts'],
    env: { TZ: 'UTC' },
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
