import { EventEmitter } from 'node:events';
import type { Express } from 'express';
import type { Logger } from 'pino';
import type { PrismaClient } from './generated/prisma/client';
import type { Env } from './config/env';
import type { Clock } from './lib/clock';
import type { Guard } from './lib/http';
import { prismaTxRunner } from './lib/tx';
import { dateOnly } from './lib/time';

import { createAuditRepository } from './modules/audit/audit.repository';
import { createAuditService } from './modules/audit/audit.service';
import { createAuditRouter } from './modules/audit/audit.routes';
import { createUsersRepository } from './modules/auth/auth.repository';
import { createAuthService } from './modules/auth/auth.service';
import { requireRole } from './modules/auth/auth.middleware';
import { createAuthRouter } from './modules/auth/auth.routes';
import { createSettingsRepository } from './modules/settings/settings.repository';
import { createSettingsService } from './modules/settings/settings.service';
import { createSettingsRouter } from './modules/settings/settings.routes';
import { createNotificationsRepository } from './modules/notifications/notifications.repository';
import { createNotificationsService } from './modules/notifications/notifications.service';
import { createNotificationsRouter } from './modules/notifications/notifications.routes';
import { createSseBroadcaster } from './modules/notifications/sse.broadcaster';
import { createAssignmentsRepository, createCardsRepository } from './modules/cards/cards.repository';
import { createCardsService } from './modules/cards/cards.service';
import { createCardsRouter } from './modules/cards/cards.routes';
import { createBatchesRepository, createImportCandidatesRepository } from './modules/ta-import/ta-import.repository';
import { createImportService } from './modules/ta-import/ta-import.service';
import { createImportRouter } from './modules/ta-import/ta-import.routes';
import { createGoogleSheetsSource, createSheetsHttpClient } from './modules/ta-import/sources/google-sheets.source';
import { createInterviewsRepository } from './modules/interviews/interviews.repository';
import { createInterviewsService } from './modules/interviews/interviews.service';
import { createInterviewsRouter } from './modules/interviews/interviews.routes';
import { createVerificationService } from './modules/verification/verification.service';
import { createVerificationRouter } from './modules/verification/verification.routes';
import { createVisitsRepository } from './modules/visitors/visitors.repository';
import { createVisitorsService, type VisitorsService } from './modules/visitors/visitors.service';
import { createVisitorsRouter } from './modules/visitors/visitors.routes';
import { createAllocationRouter } from './modules/allocation/allocation.routes';
import { createJobsRouter } from './modules/jobs/jobs.routes';
import { createRetentionRepository } from './modules/jobs/jobs.repository';
import { nodeFolderFs } from './modules/jobs/handlers/watched-folder.job';
import { parseSpreadsheet } from './modules/ta-import/ta-import.parser';
import type { JobDeps, JobStatus } from './modules/jobs/jobs.registry';

export function createContainer(deps: { prisma: PrismaClient; env: Env; logger: Logger; clock: Clock }) {
  const { prisma, env, logger, clock } = deps;
  const tx = prismaTxRunner(prisma);
  const events = new EventEmitter();

  // audit, auth
  const audit = createAuditService({ auditRepo: createAuditRepository(prisma), clock });
  const auth = createAuthService({ usersRepo: createUsersRepository(prisma), audit, clock, secret: env.AUTH_SECRET });
  const guard: Guard = (...roles) => requireRole({ verifyToken: auth.verifyToken }, ...roles);

  // notifications
  const broadcaster = createSseBroadcaster();
  const notifications = createNotificationsService({
    notificationsRepo: createNotificationsRepository(prisma),
    broadcaster,
    clock,
  });

  // cards
  const cardsRepo = createCardsRepository(prisma);
  const cards = createCardsService({
    cardsRepo,
    assignmentsRepo: createAssignmentsRepository(prisma),
    audit,
    notifications,
    tx,
    clock,
  });

  // settings
  const settings = createSettingsService({ settingsRepo: createSettingsRepository(prisma), audit, events, cards });

  // ta-import
  const batches = createBatchesRepository(prisma);
  const importer = createImportService({
    candidatesRepo: createImportCandidatesRepository(prisma),
    batchesRepo: batches,
    audit,
    notifications,
    settings,
    tx,
  });

  // interviews ↔ visitors refer to each other; bind visitors after it exists.
  let visitorsRef: VisitorsService | null = null;
  const visitorsLate = () => {
    if (!visitorsRef) throw new Error('visitors not wired yet');
    return visitorsRef;
  };
  const interviewsRepo = createInterviewsRepository(prisma);
  const interviews = createInterviewsService({
    repo: interviewsRepo,
    visits: { setExpectedExit: (visitId, at) => visitorsLate().setExpectedExit(visitId, at) },
    notifications,
    audit,
    settings,
    clock,
    onWalkInDecided: (visitId, approved, actor) => visitorsLate().walkInDecided(visitId, approved, actor),
  });

  // verification
  const verification = createVerificationService({
    interviews,
    audit,
    notifications,
    secret: env.INVITE_SECRET,
    settings,
    clock,
  });

  // visitors
  const visitsRepo = createVisitsRepository(prisma);
  const visitors = createVisitorsService({
    visitsRepo,
    interviews,
    verification,
    cards,
    notifications,
    audit,
    settings,
    tx,
    clock,
  });
  visitorsRef = visitors;

  // jobs (registered in index.ts once pg-boss is running)
  const jobDeps: JobDeps = {
    interviews,
    notifications,
    cards,
    visits: visitors,
    source: createGoogleSheetsSource({ client: createSheetsHttpClient() }),
    importer,
    fs: nodeFolderFs,
    parser: { parseSpreadsheet },
    repo: createRetentionRepository(prisma),
    audit,
    clock,
    logger,
  };
  let jobStatus: () => JobStatus[] = () => [];

  function mount(app: Express) {
    app.use('/api/auth', createAuthRouter({ auth, guard, secureCookies: env.NODE_ENV === 'production' }));
    app.use('/api/audit', createAuditRouter({ audit, guard }));
    app.use('/api/settings', createSettingsRouter({ settings, guard }));
    app.use('/api/notifications', createNotificationsRouter({ notifications, broadcaster, guard }));
    app.use('/api/cards', createCardsRouter({ cards, listWithHolders: cardsRepo.listWithHolders, guard }));
    app.use('/api/imports', createImportRouter({ importer, batches, guard }));
    app.use('/api/interviews', createInterviewsRouter({ interviews, guard, clock }));
    app.use(
      '/api/verification',
      createVerificationRouter({
        verification,
        candidates: {
          listForDate: async (ymd: string) => (await interviews.listForDate(ymd)) as never,
          findByExternalId: async (id: string) => (await interviewsRepo.findByExternalId(id)) as never,
        },
        settings,
        clock,
        guard,
      }),
    );
    app.use('/api/visits', createVisitorsRouter({ visitors, guard }));
    app.use(
      '/api/allocation',
      createAllocationRouter({
        getSnapshot: visitors.getSnapshot,
        bookedArrivals: async (ymd) => {
          const rounds = await prisma.interviewRound.findMany({
            where: {
              result: { not: 'CANCELLED' },
              candidate: {
                interviewDate: dateOnly(ymd),
                status: { in: ['SCHEDULED', 'WALK_IN_APPROVED', 'CHECKED_IN'] },
              },
            },
            select: { candidateId: true, scheduledStart: true },
            orderBy: { scheduledStart: 'asc' },
          });
          const first = new Map<string, Date>();
          for (const r of rounds) if (!first.has(r.candidateId)) first.set(r.candidateId, r.scheduledStart);
          return [...first.values()];
        },
        timezone: async () => (await settings.getAll()).timezone,
        guard,
        clock,
      }),
    );
    app.use('/api/jobs', createJobsRouter({ status: () => jobStatus(), guard }));
  }

  return {
    mount,
    auth,
    settings,
    cards,
    jobDeps,
    setJobStatus(fn: () => JobStatus[]) {
      jobStatus = fn;
    },
  };
}
