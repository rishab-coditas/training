import { describe, it, expect, vi } from 'vitest';
import { createNoShowJob } from '../handlers/no-show.job';
import { createOverdueCardsJob } from '../handlers/overdue-cards.job';
import { createSheetSyncJob } from '../handlers/sheet-sync.job';
import { createWatchedFolderJob } from '../handlers/watched-folder.job';
import { createRetentionJob } from '../handlers/retention.job';
import { registerJobs } from '../jobs.registry';

const NOW = new Date('2026-12-15T10:00:00Z');
const SYSTEM = { id: null, role: 'SYSTEM' };

describe('no-show-release', () => {
  it('marks no-shows, notifies reception and TA, and refreshes the pool (R1)', async () => {
    const interviews = { markNoShows: vi.fn(async () => [{ id: 'c2', fullName: 'Ravi' }]) };
    const notifications = { notify: vi.fn(), publishLive: vi.fn() };
    const r = await createNoShowJob({ interviews, notifications })(NOW);
    expect(interviews.markNoShows).toHaveBeenCalledWith(NOW);
    expect(notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'NO_SHOW_RELEASED', audienceRoles: ['RECEPTION', 'TA'] }),
    );
    expect(notifications.publishLive).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'POOL_STATE_CHANGED' }),
      expect.anything(),
    );
    expect(r).toMatchObject({ job: 'no-show-release', ok: true, counts: { marked: 1 } });
  });

  it('stays quiet when nobody is late', async () => {
    const notifications = { notify: vi.fn(), publishLive: vi.fn() };
    await createNoShowJob({ interviews: { markNoShows: vi.fn(async () => []) }, notifications })(NOW);
    expect(notifications.notify).not.toHaveBeenCalled();
  });
});

describe('overdue-cards', () => {
  it('raises one alert per overdue card, keyed by card', async () => {
    const cards = {
      findOverdue: vi.fn(async () => [
        { cardCode: 'C-07', visitId: 'v1', overdueMinutes: 12 },
        { cardCode: 'C-11', visitId: 'v2', overdueMinutes: 40 },
      ]),
    };
    const visits = {
      findById: vi.fn(async (id: string) => ({
        id,
        fullName: id === 'v1' ? 'Courier' : 'Asha',
        visitorType: id === 'v1' ? 'VENDOR' : 'CANDIDATE',
      })),
    };
    const notifications = { notify: vi.fn() };
    const r = await createOverdueCardsJob({ cards, visits, notifications })(NOW);
    expect(notifications.notify).toHaveBeenCalledTimes(2);
    expect(notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'CARD_OVERDUE',
        entityKey: 'card:C-07',
        payload: expect.objectContaining({
          cardCode: 'C-07',
          visitorName: 'Courier',
          visitorType: 'VENDOR',
          overdueMinutes: 12,
        }),
      }),
    );
    expect(r.counts).toEqual({ overdue: 2 });
  });
});

describe('sheet-sync', () => {
  it('is skipped when Google Sheets is disabled', async () => {
    const source = { fetch: vi.fn() };
    const r = await createSheetSyncJob({
      source,
      importer: { importSchedule: vi.fn() },
      notifications: { notify: vi.fn() },
      settings: { getAll: async () => ({ googleSheets: { enabled: false } }) },
    })(NOW);
    expect(r).toMatchObject({ ok: true, skipped: 'disabled' });
    expect(source.fetch).not.toHaveBeenCalled();
  });

  it('imports as SYSTEM when enabled (R4)', async () => {
    const importer = {
      importSchedule: vi.fn(async () => ({ created: 2, updated: 0, unchanged: 5, skipped: 0, errors: [] })),
    };
    const cfg = { enabled: true, spreadsheetId: 's', range: 'A:I', syncIntervalMinutes: 15 };
    await createSheetSyncJob({
      source: { fetch: vi.fn(async () => [{}]) },
      importer,
      notifications: { notify: vi.fn() },
      settings: { getAll: async () => ({ googleSheets: cfg }) },
    })(NOW);
    expect(importer.importSchedule).toHaveBeenCalledWith(expect.objectContaining({ source: 'GOOGLE_SHEETS' }), SYSTEM);
  });

  it('notifies TA and rethrows on failure so pg-boss retries (R1)', async () => {
    const notifications = { notify: vi.fn() };
    const job = createSheetSyncJob({
      source: {
        fetch: vi.fn(async () => {
          throw new Error('network unreachable');
        }),
      },
      importer: { importSchedule: vi.fn() },
      notifications,
      settings: { getAll: async () => ({ googleSheets: { enabled: true, spreadsheetId: 's', range: 'A:I' } }) },
    });
    await expect(job(NOW)).rejects.toThrow('network unreachable');
    expect(notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'IMPORT_FAILED', audienceRoles: ['TA'] }),
    );
  });
});

describe('watched-folder', () => {
  function fakeFs(files: { name: string; mtime: Date }[]) {
    return {
      list: vi.fn(async () => files),
      read: vi.fn(async () => Buffer.from('x')),
      move: vi.fn(async () => undefined),
    };
  }

  it('imports finished files, moves them to processed/ or failed/, and skips files still copying', async () => {
    const fs = fakeFs([
      { name: 'ok.xlsx', mtime: new Date(NOW.getTime() - 60_000) },
      { name: 'bad.csv', mtime: new Date(NOW.getTime() - 60_000) },
      { name: 'copying.xlsx', mtime: new Date(NOW.getTime() - 3_000) },
      { name: 'notes.txt', mtime: new Date(NOW.getTime() - 60_000) },
    ]);
    const parser = { parseSpreadsheet: vi.fn(async () => [{}]) };
    const importer = {
      importSchedule: vi.fn(async ({ fileName }: any) => ({ errors: fileName === 'bad.csv' ? [{ row: 2 }] : [] })),
    };
    const job = createWatchedFolderJob({
      fs,
      parser,
      importer,
      settings: { getAll: async () => ({ watchedFolder: { enabled: true, path: '/share/ta' } }) },
    });
    const r = await job(NOW);
    expect(importer.importSchedule).toHaveBeenCalledTimes(2);
    expect(fs.move).toHaveBeenCalledWith(
      '/share/ta/ok.xlsx',
      expect.stringMatching(/^\/share\/ta\/processed\/.*ok\.xlsx$/),
    );
    expect(fs.move).toHaveBeenCalledWith(
      '/share/ta/bad.csv',
      expect.stringMatching(/^\/share\/ta\/failed\/.*bad\.csv$/),
    );
    expect(r.counts).toEqual({ processed: 1, failed: 1, waiting: 1 });
  });
});

describe('retention-purge', () => {
  it('anonymises closed records older than retentionDays and audits the counts (R4)', async () => {
    const repo = { anonymiseVisitsBefore: vi.fn(async () => 120), anonymiseCandidatesBefore: vi.fn(async () => 40) };
    const audit = { anonymiseOlderThan: vi.fn(async () => 900), record: vi.fn() };
    const r = await createRetentionJob({ repo, audit, settings: { getAll: async () => ({ retentionDays: 90 }) } })(NOW);
    const cutoff = new Date('2026-09-16T10:00:00Z');
    expect(repo.anonymiseVisitsBefore).toHaveBeenCalledWith(cutoff);
    expect(repo.anonymiseCandidatesBefore).toHaveBeenCalledWith(cutoff);
    expect(audit.anonymiseOlderThan).toHaveBeenCalledWith(cutoff);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RETENTION_PURGED',
        actor: SYSTEM,
        details: { visits: 120, candidates: 40, auditRows: 900 },
      }),
    );
    expect(r.counts).toEqual({ visits: 120, candidates: 40, auditRows: 900 });
  });
});

describe('registerJobs', () => {
  it('schedules every job once, using singleton keys (R3/R5)', async () => {
    const boss = { schedule: vi.fn(async () => undefined), work: vi.fn(async () => undefined), unschedule: vi.fn() };
    const settings = {
      getAll: async () => ({
        googleSheets: { enabled: true, syncIntervalMinutes: 15 },
        watchedFolder: { enabled: false },
        timezone: 'Asia/Kolkata',
      }),
      on: vi.fn(),
    };
    await registerJobs(boss as any, {} as any, settings as any);
    const names = boss.schedule.mock.calls.map((c: any[]) => c[0]).sort();
    expect(names).toEqual(['no-show-release', 'overdue-cards', 'retention-purge', 'sheet-sync']);
    expect(boss.schedule).toHaveBeenCalledWith(
      'no-show-release',
      '*/5 * * * *',
      expect.anything(),
      expect.objectContaining({ singletonKey: 'no-show-release' }),
    );
    expect(boss.schedule).toHaveBeenCalledWith(
      'retention-purge',
      '0 2 * * *',
      expect.anything(),
      expect.objectContaining({ tz: 'Asia/Kolkata' }),
    );
    expect(settings.on).toHaveBeenCalledWith('settings.changed', expect.any(Function));
  });
});
