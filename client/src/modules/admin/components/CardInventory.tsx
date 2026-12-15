'use client';

import { useId, useState, type FormEvent } from 'react';
import type { CardCounts, CardRow } from '../types';

export interface CardsApi {
  register: (input: { code: string; label?: string }) => Promise<unknown>;
  markLost: (code: string) => Promise<unknown>;
  markFound: (code: string) => Promise<unknown>;
  retire: (code: string) => Promise<unknown>;
}

export interface CardInventoryProps {
  cards: CardRow[];
  counts: CardCounts;
  api: CardsApi;
  onChanged?: () => void;
}

const MAX_RANGE = 200;

const normalise = (code: string) => code.trim().toUpperCase();

/** `C-31` … `C-40` → every code in between, keeping the prefix and zero-padding. */
export function expandCardRange(from: string, to: string): { codes: string[]; error?: string } {
  const a = normalise(from);
  const b = normalise(to);
  if (!a) return { codes: [], error: 'Enter a card code' };
  if (!b || a === b) return { codes: [a] };
  const ma = /^(.*?)(\d+)$/.exec(a);
  const mb = /^(.*?)(\d+)$/.exec(b);
  if (!ma || !mb || ma[1] !== mb[1]) {
    return { codes: [], error: 'Both codes need the same prefix and end in a number, e.g. C-31 and C-40' };
  }
  const start = Number(ma[2]);
  const end = Number(mb[2]);
  if (end < start) return { codes: [], error: 'The last code must come after the first' };
  if (end - start + 1 > MAX_RANGE) return { codes: [], error: `Register at most ${MAX_RANGE} cards at once` };
  const width = ma[2]!.length;
  const codes: string[] = [];
  for (let n = start; n <= end; n++) codes.push(`${ma[1]}${String(n).padStart(width, '0')}`);
  return { codes };
}

type Action = 'lost' | 'found' | 'retire';

const ACTION_TEXT: Record<Action, { button: string; confirm: (code: string) => string }> = {
  lost: { button: 'Mark lost', confirm: (c) => `Mark ${c} as lost? Any open assignment is closed.` },
  found: { button: 'Mark found', confirm: (c) => `Mark ${c} as found and put it back in the pool?` },
  retire: { button: 'Retire', confirm: (c) => `Retire ${c} for good? This cannot be undone.` },
};

const STATUS_CLASSES: Record<string, string> = {
  AVAILABLE: 'bg-green-100 text-green-800',
  ISSUED: 'bg-sky-100 text-sky-800',
  LOST: 'bg-amber-100 text-amber-900',
  RETIRED: 'bg-slate-100 text-slate-500',
};

const message = (err: unknown, fallback: string) =>
  err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' && err.message
    ? err.message
    : fallback;

const formatSince = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      });
};

export function CardInventory({ cards, counts, api, onChanged }: CardInventoryProps) {
  const id = useId();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<{ code: string; action: Action } | null>(null);

  const onRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatus(null);
    const { codes, error: rangeError } = expandCardRange(from, to);
    if (rangeError) {
      setError(rangeError);
      return;
    }
    setBusy(true);
    const failed: string[] = [];
    for (const code of codes) {
      try {
        await api.register(label.trim() ? { code, label: label.trim() } : { code });
      } catch (err) {
        failed.push(`${code} (${message(err, 'failed')})`);
      }
    }
    setBusy(false);
    const ok = codes.length - failed.length;
    if (ok > 0) {
      setStatus(`Registered ${ok} card${ok === 1 ? '' : 's'}.`);
      setFrom('');
      setTo('');
      setLabel('');
      onChanged?.();
    }
    if (failed.length > 0) setError(`Not registered: ${failed.join(', ')}`);
  };

  const runAction = async (code: string, action: Action) => {
    setError(null);
    setStatus(null);
    try {
      if (action === 'lost') await api.markLost(code);
      else if (action === 'found') await api.markFound(code);
      else await api.retire(code);
      setStatus(`${code}: done.`);
      setConfirming(null);
      onChanged?.();
    } catch (err) {
      setError(message(err, 'Could not update the card'));
    }
  };

  const button = 'rounded border border-slate-300 px-2 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-50';
  const input = 'rounded border border-slate-300 px-2 py-1';

  return (
    <section className="flex flex-col gap-5">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {(
          [
            ['Active', counts.total],
            ['Available', counts.available],
            ['Issued', counts.issued],
            ['Lost', counts.lost],
            ['Retired', counts.retired],
          ] as const
        ).map(([name, value]) => (
          <div key={name} className="rounded-lg bg-white p-3">
            <dt className="text-xs uppercase text-slate-500">{name}</dt>
            <dd className="text-2xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <form
        onSubmit={onRegister}
        className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4"
      >
        <div className="flex flex-col">
          <label htmlFor={`${id}-from`} className="text-sm font-medium">
            From
          </label>
          <input
            id={`${id}-from`}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            placeholder="C-31"
            className={input}
          />
        </div>
        <div className="flex flex-col">
          <label htmlFor={`${id}-to`} className="text-sm font-medium">
            To (blank for one card)
          </label>
          <input
            id={`${id}-to`}
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="C-40"
            className={input}
          />
        </div>
        <div className="flex flex-col">
          <label htmlFor={`${id}-label`} className="text-sm font-medium">
            Label
          </label>
          <input id={`${id}-label`} value={label} onChange={(e) => setLabel(e.target.value)} className={input} />
        </div>
        <button
          type="submit"
          disabled={busy || !from.trim()}
          className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? 'Registering…' : 'Register cards'}
        </button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="text-sm text-green-700">
          {status}
        </p>
      )}

      <table className="w-full rounded-lg bg-white text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            <th className="p-2">Card</th>
            <th className="p-2">Status</th>
            <th className="p-2">Holder</th>
            <th className="p-2">Actions</th>
          </tr>
        </thead>
        <tbody>
          {cards.map((c) => (
            <tr key={c.code} className="border-b border-slate-100 align-top">
              <td className="p-2 font-mono">{c.code}</td>
              <td className="p-2">
                <span className={`rounded px-2 py-0.5 text-xs ${STATUS_CLASSES[c.status] ?? ''}`}>{c.status}</span>
              </td>
              <td className="p-2">
                {c.holder ? (
                  <>
                    <span>{c.holder.name}</span>
                    <span className="block text-xs text-slate-500">since {formatSince(c.holder.since)}</span>
                  </>
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </td>
              <td className="p-2">
                {confirming?.code === c.code ? (
                  <div className="flex flex-col gap-1">
                    <p className="text-xs">{ACTION_TEXT[confirming.action].confirm(c.code)}</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => runAction(c.code, confirming.action)}
                        className={`${button} bg-slate-900 text-white`}
                      >
                        Confirm
                      </button>
                      <button type="button" onClick={() => setConfirming(null)} className={button}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  c.status !== 'RETIRED' && (
                    <div className="flex flex-wrap gap-2">
                      {c.status === 'LOST' ? (
                        <button
                          type="button"
                          onClick={() => setConfirming({ code: c.code, action: 'found' })}
                          className={button}
                        >
                          {ACTION_TEXT.found.button}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirming({ code: c.code, action: 'lost' })}
                          className={button}
                        >
                          {ACTION_TEXT.lost.button}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={c.status !== 'AVAILABLE'}
                        title={c.status === 'ISSUED' ? 'An issued card cannot be retired' : undefined}
                        onClick={() => setConfirming({ code: c.code, action: 'retire' })}
                        className={button}
                      >
                        {ACTION_TEXT.retire.button}
                      </button>
                    </div>
                  )
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
