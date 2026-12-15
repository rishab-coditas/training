import type { JobStatusEntry } from '../types';

export interface JobStatusProps {
  /** From `GET /api/jobs/status`. */
  jobs: JobStatusEntry[];
}

const formatTime = (iso: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      });
};

function resultOf(j: JobStatusEntry): { text: string; className: string } {
  if (j.error) return { text: `Failed: ${j.error}`, className: 'text-red-700' };
  const r = j.lastResult;
  if (!r) return { text: j.lastRunAt ? 'Unknown' : 'Not run yet', className: 'text-slate-500' };
  if (r.skipped) return { text: `Skipped (${r.skipped})`, className: 'text-slate-500' };
  if (!r.ok) return { text: 'Failed', className: 'text-red-700' };
  const counts = r.counts
    ? Object.entries(r.counts)
        .map(([k, v]) => `${k} ${v}`)
        .join(', ')
    : '';
  return { text: counts ? `OK · ${counts}` : 'OK', className: 'text-green-700' };
}

export function JobStatus({ jobs }: JobStatusProps) {
  if (jobs.length === 0) return <p className="text-sm text-slate-500">No background jobs are registered.</p>;
  return (
    <table className="w-full rounded-lg bg-white text-left text-sm">
      <thead>
        <tr className="border-b border-slate-200">
          <th className="p-2">Job</th>
          <th className="p-2">Last run</th>
          <th className="p-2">Result</th>
          <th className="p-2">Next run</th>
        </tr>
      </thead>
      <tbody>
        {jobs.map((j) => {
          const result = resultOf(j);
          return (
            <tr key={j.job} className="border-b border-slate-100">
              <td className="p-2 font-mono text-xs">{j.job}</td>
              <td className="p-2">{formatTime(j.lastRunAt)}</td>
              <td className={`p-2 ${result.className}`}>{result.text}</td>
              <td className="p-2">{formatTime(j.nextRunAt)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
