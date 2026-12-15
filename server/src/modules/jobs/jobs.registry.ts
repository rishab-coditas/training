import type { Logger } from 'pino';
import { createNoShowJob } from './handlers/no-show.job';
import { createOverdueCardsJob } from './handlers/overdue-cards.job';
import { createSheetSyncJob } from './handlers/sheet-sync.job';
import { createWatchedFolderJob } from './handlers/watched-folder.job';
import { createRetentionJob } from './handlers/retention.job';
import type { JobHandler, JobName, JobResult } from './jobs.types';

/** The subset of PgBoss the registry uses (so it can be faked in tests). */
export interface BossLike {
  createQueue?(name: string, options?: Record<string, unknown>): Promise<void>;
  schedule(name: string, cron: string, data?: object | null, options?: Record<string, unknown>): Promise<void>;
  unschedule(name: string): Promise<void> | void;
  work(
    name: string,
    options: Record<string, unknown>,
    handler: (jobs: unknown[]) => Promise<unknown>,
  ): Promise<unknown>;
  previewSchedule?(cron: string, options?: { tz?: string; count?: number }): Date[];
}

export type JobDeps = Parameters<typeof createNoShowJob>[0] &
  Parameters<typeof createOverdueCardsJob>[0] &
  Omit<Parameters<typeof createSheetSyncJob>[0], 'settings'> &
  Omit<Parameters<typeof createWatchedFolderJob>[0], 'settings' | 'importer'> &
  Omit<Parameters<typeof createRetentionJob>[0], 'settings'> & {
    clock: { now(): Date };
    logger?: Pick<Logger, 'info' | 'error'>;
  };

interface JobSettings {
  googleSheets: { enabled: boolean; syncIntervalMinutes?: number };
  watchedFolder: { enabled: boolean };
  timezone: string;
}

export interface JobStatus {
  job: JobName;
  cron: string | null;
  lastRunAt: Date | null;
  nextRunAt: Date | null;
  lastResult: JobResult | null;
  error: string | null;
}

const RETRY = { retryLimit: 3, retryDelay: 30, retryBackoff: true };

/** Every N minutes as cron; whole hours become hourly steps. */
export function intervalCron(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `*/${m} * * * *`;
  const h = Math.max(1, Math.round(m / 60));
  return h >= 24 ? '0 0 * * *' : `0 */${h} * * *`;
}

function cronsFor(s: JobSettings): Record<JobName, string | null> {
  return {
    'no-show-release': '*/5 * * * *',
    'overdue-cards': '*/5 * * * *',
    'sheet-sync': s.googleSheets.enabled ? intervalCron(s.googleSheets.syncIntervalMinutes ?? 15) : null,
    'watched-folder': s.watchedFolder.enabled ? '*/2 * * * *' : null,
    'retention-purge': '0 2 * * *',
  };
}

export async function registerJobs(
  boss: BossLike,
  deps: JobDeps,
  settings: {
    getAll(): Promise<JobSettings & Record<string, unknown>>;
    on(event: 'settings.changed', fn: () => void): void;
  },
) {
  const anySettings = settings as never;
  const handlers: Record<JobName, () => JobHandler> = {
    'no-show-release': () => createNoShowJob(deps),
    'overdue-cards': () => createOverdueCardsJob(deps),
    'sheet-sync': () => createSheetSyncJob({ ...deps, settings: anySettings }),
    'watched-folder': () =>
      createWatchedFolderJob({ ...deps, importer: deps.importer as never, settings: anySettings }),
    'retention-purge': () => createRetentionJob({ ...deps, settings: anySettings }),
  };

  const status = new Map<JobName, JobStatus>();
  const names = Object.keys(handlers) as JobName[];
  for (const name of names) {
    status.set(name, { job: name, cron: null, lastRunAt: null, nextRunAt: null, lastResult: null, error: null });
  }
  let tz = 'UTC';

  for (const name of names) {
    await boss.createQueue?.(name, { policy: 'singleton', ...RETRY });
    await boss.work(name, { batchSize: 1 }, async () => {
      const now = deps.clock.now();
      const s = status.get(name)!;
      s.lastRunAt = now;
      try {
        const result = await handlers[name]()(now);
        s.lastResult = result;
        s.error = null;
        deps.logger?.info({ job: name, counts: result.counts, skipped: result.skipped }, 'job finished');
        return result;
      } catch (e) {
        s.error = e instanceof Error ? e.message : String(e);
        deps.logger?.error({ job: name, err: e }, 'job failed');
        throw e; // pg-boss retries
      }
    });
  }

  async function apply() {
    const s = await settings.getAll();
    const crons = cronsFor(s);
    tz = s.timezone;
    for (const name of names) {
      const cron = crons[name];
      status.get(name)!.cron = cron;
      if (cron) {
        await boss.schedule(name, cron, {}, { tz: s.timezone, singletonKey: name, ...RETRY });
      } else {
        await boss.unschedule(name);
      }
    }
  }

  await apply();
  settings.on('settings.changed', () => {
    apply().catch((e) => deps.logger?.error({ err: e }, 'could not re-register jobs'));
  });

  const nextRun = (cron: string | null) => {
    if (!cron || !boss.previewSchedule) return null;
    try {
      return boss.previewSchedule(cron, { tz, count: 1 })[0] ?? null;
    } catch {
      return null;
    }
  };

  return { status: () => [...status.values()].map((s) => ({ ...s, nextRunAt: nextRun(s.cron) })) };
}
