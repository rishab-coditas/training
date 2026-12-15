'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { AuditFilters, AuditPage } from '../types';

export const AUDIT_ACTIONS = [
  'LOGIN_SUCCEEDED',
  'LOGIN_FAILED',
  'ACCOUNT_LOCKED',
  'USER_CREATED',
  'USER_UPDATED',
  'SETTINGS_UPDATED',
  'IMPORT_COMPLETED',
  'CANDIDATE_VERIFIED_QR',
  'CANDIDATE_VERIFIED_PHOTO_ID',
  'VERIFICATION_FAILED',
  'VISIT_CHECKED_IN',
  'VISIT_CHECKED_OUT',
  'VISIT_BACKFILLED',
  'CARD_REGISTERED',
  'CARD_ISSUED',
  'CARD_RETURNED',
  'CARD_MARKED_LOST',
  'CARD_RETIRED',
  'ROUND_RESULT_RECORDED',
  'WALK_IN_REQUESTED',
  'WALK_IN_APPROVED',
  'WALK_IN_REJECTED',
  'NO_SHOW_MARKED',
  'RETENTION_PURGED',
] as const;

export const AUDIT_PAGE_SIZE = 50;

export interface AuditLogViewerProps {
  /** `GET /api/audit` with the filters. The server returns newest first. */
  query: (filters: AuditFilters) => Promise<AuditPage>;
}

interface Draft {
  from: string;
  to: string;
  action: string;
  actorId: string;
  entityType: string;
  entityId: string;
}

const EMPTY: Draft = { from: '', to: '', action: '', actorId: '', entityType: '', entityId: '' };

const message = (err: unknown) =>
  err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' && err.message
    ? err.message
    : 'Could not load the audit log';

const formatTime = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString('en-GB', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      });
};

/** Only the filters that are set; dates become a whole-day range in the browser's zone. */
function toFilters(d: Draft, page: number): AuditFilters {
  const f: AuditFilters = { page, pageSize: AUDIT_PAGE_SIZE };
  if (d.from) f.from = new Date(`${d.from}T00:00:00`).toISOString();
  if (d.to) f.to = new Date(`${d.to}T23:59:59.999`).toISOString();
  if (d.action) f.action = d.action;
  if (d.actorId.trim()) f.actorId = d.actorId.trim();
  if (d.entityType.trim()) f.entityType = d.entityType.trim();
  if (d.entityId.trim()) f.entityId = d.entityId.trim();
  return f;
}

export function AuditLogViewer({ query }: AuditLogViewerProps) {
  const id = useId();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [applied, setApplied] = useState<Draft | null>(null);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AuditPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const requestNo = useRef(0);

  const load = async (filters: Draft, p: number) => {
    const n = ++requestNo.current;
    setLoading(true);
    setError(null);
    try {
      const res = await query(toFilters(filters, p));
      if (n === requestNo.current) setData(res);
    } catch (err) {
      if (n === requestNo.current) setError(message(err));
    } finally {
      if (n === requestNo.current) setLoading(false);
    }
  };

  // First page, newest first, as soon as the viewer opens.
  const queryRef = useRef(query);
  useEffect(() => {
    queryRef.current = query;
  });
  useEffect(() => {
    const n = ++requestNo.current;
    queryRef.current(toFilters(EMPTY, 1)).then(
      (res) => {
        if (n === requestNo.current) setData(res);
      },
      (err) => {
        if (n === requestNo.current) setError(message(err));
      },
    );
  }, []);

  const onApply = (e: FormEvent) => {
    e.preventDefault();
    setApplied(draft);
    setPage(1);
    void load(draft, 1);
  };

  const goTo = (p: number) => {
    setPage(p);
    void load(applied ?? EMPTY, p);
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / AUDIT_PAGE_SIZE)) : 1;
  const set = (key: keyof Draft) => (e: { target: { value: string } }) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }));
  const input = 'rounded border border-slate-300 px-2 py-1 text-sm';

  return (
    <section className="flex flex-col gap-4">
      <form
        onSubmit={onApply}
        className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4"
      >
        <div className="flex flex-col">
          <label htmlFor={`${id}-from`} className="text-xs font-medium">
            From date
          </label>
          <input id={`${id}-from`} type="date" value={draft.from} onChange={set('from')} className={input} />
        </div>
        <div className="flex flex-col">
          <label htmlFor={`${id}-to`} className="text-xs font-medium">
            To date
          </label>
          <input id={`${id}-to`} type="date" value={draft.to} onChange={set('to')} className={input} />
        </div>
        <div className="flex flex-col">
          <label htmlFor={`${id}-action`} className="text-xs font-medium">
            Action
          </label>
          <select id={`${id}-action`} value={draft.action} onChange={set('action')} className={input}>
            <option value="">Any</option>
            {AUDIT_ACTIONS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col">
          <label htmlFor={`${id}-actor`} className="text-xs font-medium">
            Actor ID
          </label>
          <input id={`${id}-actor`} value={draft.actorId} onChange={set('actorId')} className={input} />
        </div>
        <div className="flex flex-col">
          <label htmlFor={`${id}-etype`} className="text-xs font-medium">
            Entity type
          </label>
          <input id={`${id}-etype`} value={draft.entityType} onChange={set('entityType')} className={input} />
        </div>
        <div className="flex flex-col">
          <label htmlFor={`${id}-eid`} className="text-xs font-medium">
            Entity ID
          </label>
          <input id={`${id}-eid`} value={draft.entityId} onChange={set('entityId')} className={input} />
        </div>
        <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">
          Apply
        </button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      {data && (
        <>
          <table className="w-full rounded-lg bg-white text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="p-2">Time</th>
                <th className="p-2">Action</th>
                <th className="p-2">Actor</th>
                <th className="p-2">Entity</th>
                <th className="p-2">Details</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((item) => {
                const actorId = item.actor?.id ?? item.actorId ?? null;
                const actorRole = item.actor?.role ?? item.actorRole ?? '';
                return (
                  <tr key={item.id} className="border-b border-slate-100 align-top">
                    <td className="whitespace-nowrap p-2">{formatTime(item.createdAt)}</td>
                    <td className="p-2 font-mono text-xs">{item.action}</td>
                    <td className="p-2 text-xs">
                      {actorRole} {actorId ?? ''}
                    </td>
                    <td className="p-2 text-xs">
                      {item.entityType ?? ''} {item.entityId ?? ''}
                    </td>
                    <td className="p-2">
                      {item.details !== undefined && item.details !== null && (
                        <details>
                          <summary className="cursor-pointer text-xs text-blue-700">Show</summary>
                          <pre className="mt-1 max-w-md overflow-x-auto rounded bg-slate-50 p-2 text-xs">
                            {JSON.stringify(item.details, null, 2)}
                          </pre>
                        </details>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data.items.length === 0 && <p className="text-sm text-slate-500">No entries match these filters.</p>}
        </>
      )}

      <nav className="flex items-center gap-3 text-sm" aria-label="Audit log pages">
        <button
          type="button"
          disabled={page <= 1 || loading || !data}
          onClick={() => goTo(page - 1)}
          className="rounded border border-slate-300 px-3 py-1 disabled:opacity-50"
        >
          Previous
        </button>
        <span>
          Page {page} of {pages}
        </span>
        <button
          type="button"
          disabled={page >= pages || loading || !data}
          onClick={() => goTo(page + 1)}
          className="rounded border border-slate-300 px-3 py-1 disabled:opacity-50"
        >
          Next
        </button>
      </nav>
    </section>
  );
}
