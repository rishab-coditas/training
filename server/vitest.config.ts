import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Unit tests never touch Postgres: services get fake repositories.
    // Database tests (*.db.test.ts) run separately with `npm run test:db`.
    exclude: ['src/**/*.db.test.ts', 'node_modules/**'],
    env: { TZ: 'UTC' },
    // Only checked when run with --coverage (`npm test` does). allocation spec: 100% branch coverage.
    coverage: {
      provider: 'v8',
      include: ['src/modules/allocation/allocation.engine.ts'],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
