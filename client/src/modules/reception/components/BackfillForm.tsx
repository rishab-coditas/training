'use client';

import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from '@/components/ui/Table';
import type { VisitorType } from '@vr/shared';
import { VISITOR_TYPES } from '@vr/shared';
import { errorInfo, staffErrorMessage, visitorTypeLabel, type BackfillEntry } from '../reception.types';

export interface BackfillFormProps {
  /** `POST /api/visits/backfill`. A `BACKFILL_CONFLICT` error lists the conflicting entries in `fields` as paths like `entries.1.cardCode`. */
  onSubmit: (entries: BackfillEntry[]) => Promise<unknown>;
  onSaved?: (count: number) => void;
}

interface Row {
  key: number;
  fullName: string;
  visitorType: VisitorType;
  cardCode: string;
  checkedInAt: string;
  checkedOutAt: string;
}

let nextKey = 1;
const emptyRow = (): Row => ({
  key: nextKey++,
  fullName: '',
  visitorType: 'VENDOR',
  cardCode: '',
  checkedInAt: '',
  checkedOutAt: '',
});

const cellInput =
  'min-h-10 w-full rounded-md border border-slate-400 px-2 focus:outline-3 focus:outline-blue-600 aria-invalid:border-red-600';

/** Enter the paper register after an outage. Each row becomes a backfilled visit. */
export function BackfillForm({ onSubmit, onSaved }: BackfillFormProps) {
  const [rows, setRows] = useState<Row[]>(() => [emptyRow()]);
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const update = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function validate(): Record<number, string> {
    const errors: Record<number, string> = {};
    rows.forEach((r, i) => {
      const n = i + 1;
      if (!r.fullName.trim() || !r.cardCode.trim() || !r.checkedInAt) errors[n] = 'Name, card and time in are required';
      else if (r.checkedOutAt && Date.parse(r.checkedOutAt) < Date.parse(r.checkedInAt))
        errors[n] = 'Time out is before time in';
    });
    return errors;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setOutcome(null);
    const errors = validate();
    setRowErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const entries: BackfillEntry[] = rows.map((r) => ({
      fullName: r.fullName.trim(),
      visitorType: r.visitorType,
      cardCode: r.cardCode.trim().toUpperCase(),
      checkedInAt: new Date(r.checkedInAt).toISOString(),
      ...(r.checkedOutAt ? { checkedOutAt: new Date(r.checkedOutAt).toISOString() } : {}),
    }));
    setBusy(true);
    try {
      await onSubmit(entries);
      setOutcome({ tone: 'success', text: `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} saved` });
      setRows([emptyRow()]);
      onSaved?.(entries.length);
    } catch (err) {
      const info = errorInfo(err);
      if (info.code === 'BACKFILL_CONFLICT' && info.fields?.length) {
        // The server names fields as paths ("entries.1.cardCode", 0-based); a bare number is a 1-based row.
        const rowOf = (f: string) => {
          const m = /^entries\.(\d+)\./.exec(f);
          return m ? Number(m[1]) + 1 : Number(f);
        };
        const rowNumbers = [...new Set(info.fields.map(rowOf).filter((n) => Number.isInteger(n) && n > 0))];
        const conflicts: Record<number, string> = {};
        for (const n of rowNumbers) conflicts[n] = 'Card already in use by another visit at that time';
        setRowErrors(conflicts);
        setOutcome({
          tone: 'error',
          text: `Conflicts in row${rowNumbers.length > 1 ? 's' : ''} ${rowNumbers.join(', ')}`,
        });
      } else {
        setOutcome({ tone: 'error', text: staffErrorMessage(err) });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Alert tone="warning">Use after a system outage to enter the paper register</Alert>
      <Table aria-label="Paper register entries">
        <TableHead>
          <TableRow>
            <TableHeaderCell>Row</TableHeaderCell>
            <TableHeaderCell>Name</TableHeaderCell>
            <TableHeaderCell>Type</TableHeaderCell>
            <TableHeaderCell>Card</TableHeaderCell>
            <TableHeaderCell>Time in</TableHeaderCell>
            <TableHeaderCell>Time out</TableHeaderCell>
            <TableHeaderCell>
              <span className="sr-only">Actions</span>
            </TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r, i) => {
            const n = i + 1;
            const error = rowErrors[n];
            const errorId = `backfill-row-${r.key}-error`;
            const invalid = error ? true : undefined;
            const describedBy = error ? errorId : undefined;
            return (
              <TableRow key={r.key} className={error ? 'bg-red-50' : undefined}>
                <TableCell className="align-top">
                  <span className="font-semibold tabular-nums">{n}</span>
                  {error && (
                    <p id={errorId} role="alert" className="text-sm font-medium text-red-800">
                      {error}
                    </p>
                  )}
                </TableCell>
                <TableCell className="align-top">
                  <input
                    aria-label={`Name, row ${n}`}
                    aria-invalid={invalid}
                    aria-describedby={describedBy}
                    className={cellInput}
                    value={r.fullName}
                    onChange={(e) => update(r.key, { fullName: e.target.value })}
                  />
                </TableCell>
                <TableCell className="align-top">
                  <select
                    aria-label={`Type, row ${n}`}
                    className={cellInput}
                    value={r.visitorType}
                    onChange={(e) => update(r.key, { visitorType: e.target.value as VisitorType })}
                  >
                    {VISITOR_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {visitorTypeLabel(t)}
                      </option>
                    ))}
                  </select>
                </TableCell>
                <TableCell className="align-top">
                  <input
                    aria-label={`Card, row ${n}`}
                    aria-invalid={invalid}
                    aria-describedby={describedBy}
                    className={`${cellInput} font-mono uppercase`}
                    value={r.cardCode}
                    onChange={(e) => update(r.key, { cardCode: e.target.value })}
                  />
                </TableCell>
                <TableCell className="align-top">
                  <input
                    type="datetime-local"
                    aria-label={`Time in, row ${n}`}
                    aria-invalid={invalid}
                    aria-describedby={describedBy}
                    className={cellInput}
                    value={r.checkedInAt}
                    onChange={(e) => update(r.key, { checkedInAt: e.target.value })}
                  />
                </TableCell>
                <TableCell className="align-top">
                  <input
                    type="datetime-local"
                    aria-label={`Time out, row ${n}`}
                    className={cellInput}
                    value={r.checkedOutAt}
                    onChange={(e) => update(r.key, { checkedOutAt: e.target.value })}
                  />
                </TableCell>
                <TableCell className="align-top">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove row ${n}`}
                    disabled={rows.length === 1}
                    onClick={() => {
                      setRows((rs) => rs.filter((x) => x.key !== r.key));
                      setRowErrors({});
                    }}
                  >
                    Remove
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {outcome && (
        <Alert tone={outcome.tone} role={outcome.tone === 'error' ? 'alert' : 'status'}>
          {outcome.text}
        </Alert>
      )}
      <div className="flex justify-between gap-2">
        <Button variant="secondary" onClick={() => setRows((rs) => [...rs, emptyRow()])}>
          Add row
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save entries'}
        </Button>
      </div>
    </form>
  );
}
