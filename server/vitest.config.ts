import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Unit tests never touch Postgres: services get fake repositories.
    env: { TZ: 'UTC' },
  },
});
