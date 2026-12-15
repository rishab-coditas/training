import { PgBoss } from 'pg-boss';
import { loadEnv, EnvError } from './config/env';
import { createLogger } from './lib/logger';
import { createPrismaClient } from './lib/prisma';
import { systemClock } from './lib/clock';
import { createApp } from './app';
import { createContainer } from './container';
import { registerJobs, type BossLike } from './modules/jobs/jobs.registry';

async function main() {
  let env;
  try {
    env = loadEnv();
  } catch (e) {
    if (e instanceof EnvError) {
      console.error(e.message);
      process.exit(1);
    }
    throw e;
  }

  const logger = createLogger(env.LOG_LEVEL);
  const prisma = createPrismaClient(env.DATABASE_URL);
  const container = createContainer({ prisma, env, logger, clock: systemClock });

  if (await container.auth.seedAdmin(env.ADMIN_EMAIL, env.ADMIN_PASSWORD)) {
    logger.info('Created the first admin user from ADMIN_EMAIL');
  }

  // Background jobs: pg-boss keeps its queue in the same Postgres (schema "pgboss").
  const boss = new PgBoss(env.DATABASE_URL);
  boss.on('error', (err) => logger.error({ err }, 'pg-boss error'));
  await boss.start();
  const jobs = await registerJobs(boss as unknown as BossLike, container.jobDeps, container.settings as never);
  container.setJobStatus(jobs.status);

  const app = createApp({
    logger,
    clock: systemClock,
    checkDb: async () => {
      await prisma.$queryRaw`SELECT 1`;
      return true;
    },
    mount: container.mount,
  });

  const server = app.listen(env.PORT, () => logger.info({ port: env.PORT }, 'API listening'));

  let stopping = false;
  const shutdown = (signal: string) => {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, 'Shutting down');
    // Force exit if connections (e.g. SSE streams) keep the server open.
    setTimeout(() => process.exit(0), 10_000).unref();
    server.close(async () => {
      await boss.stop({ graceful: true, timeout: 5_000 }).catch(() => undefined);
      await prisma.$disconnect();
      process.exit(0);
    });
    server.closeAllConnections?.();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
