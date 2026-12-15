import { SYSTEM_ACTOR, type Actor } from '../../../lib/types';
import type { Notifier } from '../../notifications/notifications.types';
import type { RawRow } from '../../ta-import/ta-import.types';
import type { SheetsConfig } from '../../ta-import/sources/google-sheets.source';
import type { JobResult } from '../jobs.types';

export function createSheetSyncJob(deps: {
  source: { fetch(config: SheetsConfig): Promise<RawRow[]> };
  importer: {
    importSchedule(
      input: { rows: RawRow[]; source: 'GOOGLE_SHEETS'; fileName?: string | null },
      actor: Actor,
    ): Promise<{ created: number; updated: number; unchanged: number; skipped: number; errors: unknown[] }>;
  };
  notifications: Pick<Notifier, 'notify'>;
  settings: { getAll(): Promise<{ googleSheets: Partial<SheetsConfig> & { enabled: boolean } }> };
}) {
  return async (now: Date): Promise<JobResult> => {
    const { googleSheets } = await deps.settings.getAll();
    if (!googleSheets.enabled) return { job: 'sheet-sync', ok: true, counts: {}, skipped: 'disabled' };
    try {
      const rows = await deps.source.fetch({
        enabled: true,
        spreadsheetId: googleSheets.spreadsheetId ?? null,
        range: googleSheets.range ?? null,
      });
      const r = await deps.importer.importSchedule({ rows, source: 'GOOGLE_SHEETS', fileName: null }, SYSTEM_ACTOR);
      return {
        job: 'sheet-sync',
        ok: true,
        counts: {
          created: r.created,
          updated: r.updated,
          unchanged: r.unchanged,
          skipped: r.skipped,
          errors: r.errors.length,
        },
      };
    } catch (e) {
      await deps.notifications.notify({
        type: 'IMPORT_FAILED',
        audienceRoles: ['TA'],
        entityKey: 'sheet-sync',
        payload: {
          source: 'GOOGLE_SHEETS',
          message: e instanceof Error ? e.message.slice(0, 200) : 'Unknown error',
          at: now.toISOString(),
        },
      });
      throw e;
    }
  };
}
