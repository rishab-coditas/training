'use client';

import { useId, useState } from 'react';

export interface InviteExportProps {
  /** Initial date (`YYYY-MM-DD`). */
  initialDate?: string;
}

/** Links straight to `GET /api/verification/invites` so the browser downloads with the session cookie. */
export function inviteUrl(date: string, format: 'csv' | 'zip'): string {
  return `/api/verification/invites?${new URLSearchParams({ date, format }).toString()}`;
}

export function InviteExport({ initialDate = '' }: InviteExportProps) {
  const id = useId();
  const [date, setDate] = useState(initialDate);

  const link = 'rounded px-4 py-2 text-sm font-medium';
  const disabled = 'pointer-events-none bg-slate-200 text-slate-500';

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-col">
        <label htmlFor={id} className="text-sm font-medium">
          Interview date
        </label>
        <input
          id={id}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded border border-slate-300 px-2 py-1"
        />
      </div>
      <a
        href={date ? inviteUrl(date, 'csv') : undefined}
        aria-disabled={!date}
        className={`${link} ${date ? 'bg-slate-900 text-white' : disabled}`}
      >
        Download CSV
      </a>
      <a
        href={date ? inviteUrl(date, 'zip') : undefined}
        aria-disabled={!date}
        className={`${link} ${date ? 'border border-slate-900 text-slate-900' : disabled}`}
      >
        Download QR codes (ZIP)
      </a>
    </div>
  );
}
