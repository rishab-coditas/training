import { promises as fsp } from 'node:fs';
import path from 'node:path';
import { SYSTEM_ACTOR, type Actor } from '../../../lib/types';
import type { RawRow } from '../../ta-import/ta-import.types';
import type { JobResult } from '../jobs.types';

/** Files touched more recently than this may still be copying. */
const SETTLE_MS = 10_000;
const IMPORTABLE = /\.(xlsx|csv)$/i;

export interface FolderFs {
  list(dir: string): Promise<{ name: string; mtime: Date }[]>;
  read(file: string): Promise<Buffer>;
  move(from: string, to: string): Promise<void>;
}

export const nodeFolderFs: FolderFs = {
  async list(dir) {
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    return Promise.all(
      entries
        .filter((e) => e.isFile())
        .map(async (e) => ({ name: e.name, mtime: (await fsp.stat(path.join(dir, e.name))).mtime })),
    );
  },
  read: (file) => fsp.readFile(file),
  async move(from, to) {
    await fsp.mkdir(path.dirname(to), { recursive: true });
    await fsp.rename(from, to);
  },
};

export function createWatchedFolderJob(deps: {
  fs: FolderFs;
  parser: { parseSpreadsheet(buffer: Buffer, filename: string): Promise<RawRow[]> };
  importer: {
    importSchedule(
      input: { rows: RawRow[]; source: 'WATCHED_FOLDER'; fileName?: string | null },
      actor: Actor,
    ): Promise<{ errors: unknown[] }>;
  };
  settings: { getAll(): Promise<{ watchedFolder: { enabled: boolean; path: string | null } }> };
}) {
  return async (now: Date): Promise<JobResult> => {
    const { watchedFolder } = await deps.settings.getAll();
    if (!watchedFolder.enabled || !watchedFolder.path) {
      return { job: 'watched-folder', ok: true, counts: {}, skipped: 'disabled' };
    }
    const dir = watchedFolder.path;
    const stamp = now.toISOString().replace(/[:.]/g, '-');
    const counts = { processed: 0, failed: 0, waiting: 0 };

    for (const f of await deps.fs.list(dir)) {
      if (!IMPORTABLE.test(f.name)) continue;
      if (now.getTime() - f.mtime.getTime() < SETTLE_MS) {
        counts.waiting++;
        continue;
      }
      const from = path.posix.join(dir, f.name);
      let ok: boolean;
      try {
        const rows = await deps.parser.parseSpreadsheet(await deps.fs.read(from), f.name);
        const r = await deps.importer.importSchedule(
          { rows, source: 'WATCHED_FOLDER', fileName: f.name },
          SYSTEM_ACTOR,
        );
        ok = r.errors.length === 0;
      } catch {
        ok = false; // the import batch / notification records why; the file goes to failed/
      }
      await deps.fs.move(from, path.posix.join(dir, ok ? 'processed' : 'failed', `${stamp}-${f.name}`));
      if (ok) counts.processed++;
      else counts.failed++;
    }
    return { job: 'watched-folder', ok: true, counts };
  };
}
