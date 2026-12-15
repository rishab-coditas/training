'use client';

import { useState } from 'react';
import { api } from '@/modules/shell/api-client';
import { AppLayout } from '@/modules/shell/components/AppLayout';
import type { SessionUser } from '@/modules/shell/roles';
import { ImportResult } from '@/modules/ta-portal/components/ImportResult';
import { ImportUpload } from '@/modules/ta-portal/components/ImportUpload';
import { TaNav } from '@/modules/ta-portal/components/TaNav';
import { asList, useRemote } from '@/modules/ta-portal/hooks/useRemote';
import type { ImportResultData } from '@/modules/ta-portal/types';

interface ImportBatch {
  id: string;
  createdAt?: string;
  fileName?: string | null;
  source?: string;
  created?: number;
  updated?: number;
  unchanged?: number;
  skipped?: number;
  errors?: unknown;
  errorCount?: number;
}

/** Fills in missing lists so a partial body (e.g. a batch summary) still renders. */
function normalise(res: unknown): ImportResultData {
  const r = (res ?? {}) as Partial<ImportResultData>;
  return {
    batchId: r.batchId,
    created: r.created ?? 0,
    updated: r.updated ?? 0,
    unchanged: r.unchanged ?? 0,
    skipped: r.skipped ?? 0,
    errors: Array.isArray(r.errors) ? r.errors : [],
    warnings: Array.isArray(r.warnings) ? r.warnings : [],
  };
}

const errorCount = (b: ImportBatch) =>
  b.errorCount ?? (Array.isArray(b.errors) ? b.errors.length : typeof b.errors === 'number' ? b.errors : 0);

const formatWhen = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      })
    : '';

export function ImportApp({ user }: { user: SessionUser }) {
  const history = useRemote(async () => asList<ImportBatch>(await api.get('/imports'), 'batches'));
  const [result, setResult] = useState<{ title: string; data: ImportResultData } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return normalise(await api.upload('/imports', form));
  };

  const view = async (batch: ImportBatch) => {
    setError(null);
    try {
      const data = normalise(await api.get(`/imports/${encodeURIComponent(batch.id)}`));
      setResult({
        title: `Batch from ${formatWhen(batch.createdAt)}${batch.fileName ? ` · ${batch.fileName}` : ''}`,
        data,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the batch');
    }
  };

  return (
    <AppLayout user={user} title="Visitor Registry · TA">
      <TaNav current="/ta/import" />
      <div className="flex max-w-4xl flex-col gap-6">
        <h1 className="text-xl font-semibold">Import the interview schedule</h1>
        <ImportUpload
          upload={upload}
          onDone={(data) => {
            setResult({ title: 'Upload result', data });
            void history.reload();
          }}
        />
        {result && (
          <div className="flex flex-col gap-2">
            <h2 className="font-semibold">{result.title}</h2>
            <ImportResult result={result.data} />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">History</h2>
          {history.error && <p className="text-sm text-red-700">{history.error}</p>}
          {history.data && history.data.length === 0 && <p className="text-sm text-slate-500">No imports yet.</p>}
          {history.data && history.data.length > 0 && (
            <table className="w-full rounded-lg bg-white text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="p-2">When</th>
                  <th className="p-2">Source</th>
                  <th className="p-2">File</th>
                  <th className="p-2">Created / updated / unchanged / skipped</th>
                  <th className="p-2">Errors</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {history.data.map((b) => (
                  <tr key={b.id} className="border-b border-slate-100">
                    <td className="p-2">{formatWhen(b.createdAt)}</td>
                    <td className="p-2">{b.source ?? ''}</td>
                    <td className="p-2">{b.fileName ?? ''}</td>
                    <td className="p-2">
                      {b.created ?? 0} / {b.updated ?? 0} / {b.unchanged ?? 0} / {b.skipped ?? 0}
                    </td>
                    <td className={`p-2 ${errorCount(b) > 0 ? 'text-red-700' : ''}`}>{errorCount(b)}</td>
                    <td className="p-2">
                      <button type="button" onClick={() => view(b)} className="text-blue-700 underline">
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </AppLayout>
  );
}
