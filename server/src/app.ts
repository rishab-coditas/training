import express, { type Express } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import type { Logger } from 'pino';
import { errorHandler, notFoundHandler } from './lib/errors';
import type { Clock } from './lib/clock';

export interface AppDeps {
  logger: Logger;
  clock: Clock;
  /** Resolves true when the database answers. Used by the health check. */
  checkDb: () => Promise<boolean>;
  /** Request logging is off in unit tests. */
  logRequests?: boolean;
}

export function createApp(deps: AppDeps): Express {
  const app = express();

  // Behind nginx on the on-prem VM.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet());
  if (deps.logRequests !== false) app.use(pinoHttp({ logger: deps.logger }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', async (_req, res) => {
    const db = await deps.checkDb().catch(() => false);
    res.status(db ? 200 : 503).json({ status: db ? 'ok' : 'degraded', db, time: deps.clock.now().toISOString() });
  });

  // Module routers are mounted here as each module is built, in the order in TASKS.md, e.g.:
  // app.use('/api/auth', createAuthRouter(...));

  app.use('/api', notFoundHandler);
  app.use(errorHandler(deps.logger));

  return app;
}
