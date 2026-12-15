import { execFileSync } from 'node:child_process';
import { testDatabaseUrl } from './url';

/** Brings the test database up to the latest migration before any database test runs. */
export default function setup() {
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: 'pipe',
  });
}
