'use client';

import { useId, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type { Settings } from '../types';
import { CapacityPreview } from './CapacityPreview';

export interface SettingsFormProps {
  initial: Settings;
  /** Active cards (available + issued); the buffer must stay below it. */
  totalCards: number;
  /** `PATCH /api/settings` with only the changed top-level keys. Rates are sent as 0–1. */
  save: (patch: Partial<Settings>) => Promise<unknown>;
  onSaved?: (patch: Partial<Settings>) => void;
}

type Kind = 'int' | 'number' | 'percent' | 'time' | 'text' | 'checkbox' | 'mode';

interface Field {
  path: string;
  label: string;
  kind: Kind;
  min?: number;
  max?: number;
  hint?: string;
}

type FormValues = Record<string, string | boolean>;
type Errors = Record<string, string>;

const ROUND_KEYS = ['LVL1', 'LVL2', 'MANAGERIAL', 'HR'] as const;

const GROUPS: { title: string; note?: string; fields: Field[] }[] = [
  {
    title: 'Card allocation',
    fields: [
      { path: 'otherVisitorBuffer', label: 'Buffer for other visitors (cards)', kind: 'int', min: 0 },
      { path: 'minOtherVisitorCards', label: 'Minimum cards for other visitors', kind: 'int', min: 0 },
      { path: 'holdBackWindowMinutes', label: 'Hold-back window (minutes)', kind: 'int', min: 0, max: 240 },
      { path: 'showUpRate', label: 'Show-up rate (%)', kind: 'percent', min: 0, max: 100 },
      { path: 'noShowReleaseMinutes', label: 'No-show release (minutes late)', kind: 'int', min: 5, max: 180 },
      { path: 'rejectReturnMinutes', label: 'Reject return (minutes)', kind: 'int', min: 1, max: 120 },
    ],
  },
  {
    title: 'Interview model',
    fields: [
      { path: 'passRates.LVL1', label: 'LVL1 pass rate (%)', kind: 'percent', min: 0, max: 100 },
      { path: 'passRates.LVL2', label: 'LVL2 pass rate (%)', kind: 'percent', min: 0, max: 100 },
      { path: 'passRates.MANAGERIAL', label: 'MANAGERIAL pass rate (%)', kind: 'percent', min: 0, max: 100 },
      ...ROUND_KEYS.map((r): Field => ({
        path: `timeInsideIfLeavingAfterHours.${r}`,
        label: `Time inside if leaving after ${r} (hours)`,
        kind: 'number',
      })),
    ],
  },
  {
    title: 'Stay limits',
    fields: [
      { path: 'maxStayMinutes.CANDIDATE', label: 'Max stay, candidate (minutes)', kind: 'int', min: 1 },
      { path: 'maxStayMinutes.VENDOR', label: 'Max stay, vendor (minutes)', kind: 'int', min: 1 },
      { path: 'maxStayMinutes.OTHER', label: 'Max stay, other visitor (minutes)', kind: 'int', min: 1 },
    ],
  },
  {
    title: 'Office and time',
    fields: [
      { path: 'officeHours.start', label: 'Office opens', kind: 'time' },
      { path: 'officeHours.end', label: 'Office closes', kind: 'time' },
      { path: 'timezone', label: 'Timezone (IANA, e.g. Asia/Kolkata)', kind: 'text' },
    ],
  },
  {
    title: 'TA sheet sources',
    note: 'Needs outbound internet from the server — off by default for on-prem',
    fields: [
      { path: 'googleSheets.enabled', label: 'Pull the schedule from Google Sheets', kind: 'checkbox' },
      { path: 'googleSheets.spreadsheetId', label: 'Spreadsheet ID', kind: 'text' },
      { path: 'googleSheets.range', label: 'Sheet range', kind: 'text' },
      { path: 'googleSheets.syncIntervalMinutes', label: 'Sync interval (minutes)', kind: 'int', min: 1 },
      { path: 'watchedFolder.enabled', label: 'Import files from a watched folder', kind: 'checkbox' },
      { path: 'watchedFolder.path', label: 'Folder path', kind: 'text' },
    ],
  },
  {
    title: 'Privacy',
    fields: [{ path: 'retentionDays', label: 'Keep personal data for (days)', kind: 'int', min: 7, max: 3650 }],
  },
  {
    title: 'Booking cap mode',
    fields: [
      {
        path: 'bookingCapMode',
        label: 'When a booking goes over the candidate budget',
        kind: 'mode',
      },
    ],
  },
];

const FIELDS = GROUPS.flatMap((g) => g.fields);
const FIELD_BY_PATH = new Map(FIELDS.map((f) => [f.path, f]));

/** Trims float noise: 0.85 → "85", 0.07 → "7". */
const toPercent = (fraction: number) => String(Number((fraction * 100).toPrecision(10)));
const toFraction = (percent: number) => Number((percent / 100).toPrecision(10));

function getPath(obj: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), obj);
}

function setPath(obj: Record<string, unknown>, path: string, value: unknown) {
  const keys = path.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) {
    o[k] = { ...((o[k] as Record<string, unknown>) ?? {}) };
    o = o[k] as Record<string, unknown>;
  }
  o[keys[keys.length - 1]!] = value;
}

export function toFormValues(s: Settings): FormValues {
  const values: FormValues = {};
  for (const f of FIELDS) {
    const v = getPath(s, f.path);
    if (f.kind === 'checkbox') values[f.path] = Boolean(v);
    else if (f.kind === 'percent') values[f.path] = typeof v === 'number' ? toPercent(v) : '';
    else values[f.path] = v === null || v === undefined ? '' : String(v);
  }
  return values;
}

const isTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

function isTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Parses the form into settings and mirrors the server's validation rules. */
export function parseForm(
  values: FormValues,
  base: Settings,
  totalCards: number,
): { settings: Settings; errors: Errors } {
  const out = structuredClone(base) as unknown as Record<string, unknown>;
  const errors: Errors = {};

  for (const f of FIELDS) {
    const raw = values[f.path];
    if (f.kind === 'checkbox') {
      setPath(out, f.path, Boolean(raw));
      continue;
    }
    const str = String(raw ?? '').trim();
    if (f.kind === 'text' || f.kind === 'time' || f.kind === 'mode') {
      setPath(out, f.path, str === '' && f.path !== 'timezone' ? null : str);
      continue;
    }
    if (str === '') {
      errors[f.path] = 'Required';
      continue;
    }
    const n = Number(str);
    if (!Number.isFinite(n)) {
      errors[f.path] = 'Must be a number';
      continue;
    }
    if (f.kind === 'int' && !Number.isInteger(n)) errors[f.path] = 'Must be a whole number';
    else if (f.min !== undefined && f.max !== undefined && (n < f.min || n > f.max))
      errors[f.path] = `Must be between ${f.min} and ${f.max}`;
    else if (f.min !== undefined && n < f.min) errors[f.path] = `Must be at least ${f.min}`;
    setPath(out, f.path, f.kind === 'percent' ? toFraction(n) : n);
  }

  const s = out as unknown as Settings;

  if (!errors.otherVisitorBuffer && s.otherVisitorBuffer >= totalCards) {
    errors.otherVisitorBuffer = `Must be less than the ${totalCards} active cards`;
  }
  if (!errors.minOtherVisitorCards && !errors.otherVisitorBuffer && s.minOtherVisitorCards > s.otherVisitorBuffer) {
    errors.minOtherVisitorCards = 'Cannot be more than the buffer for other visitors';
  }
  ROUND_KEYS.forEach((r, i) => {
    const path = `timeInsideIfLeavingAfterHours.${r}`;
    if (errors[path]) return;
    const t = s.timeInsideIfLeavingAfterHours[r];
    if (t <= 0) {
      errors[path] = 'Must be more than 0';
      return;
    }
    const prev = ROUND_KEYS[i - 1];
    if (prev && !errors[`timeInsideIfLeavingAfterHours.${prev}`] && t <= s.timeInsideIfLeavingAfterHours[prev]) {
      errors[path] = `Must be longer than the time after ${prev}`;
    }
  });
  const { start, end } = s.officeHours;
  if (!isTime(start ?? '')) errors['officeHours.start'] = 'Use HH:mm';
  if (!isTime(end ?? '')) errors['officeHours.end'] = 'Use HH:mm';
  if (!errors['officeHours.start'] && !errors['officeHours.end'] && start >= end) {
    errors['officeHours.end'] = 'Closing time must be after opening time';
  }
  if (!s.timezone || !isTimeZone(s.timezone)) errors.timezone = 'Not a valid IANA timezone';
  if (s.bookingCapMode !== 'WARN' && s.bookingCapMode !== 'BLOCK') errors.bookingCapMode = 'Choose warn or block';
  if (s.googleSheets.enabled) {
    if (!s.googleSheets.spreadsheetId) errors['googleSheets.spreadsheetId'] = 'Required when Google Sheets is on';
    if (!s.googleSheets.range) errors['googleSheets.range'] = 'Required when Google Sheets is on';
  }
  if (s.watchedFolder.enabled && !s.watchedFolder.path) {
    errors['watchedFolder.path'] = 'Required when the watched folder is on';
  }
  return { settings: s, errors };
}

/** Maps the server's `fields` (paths like `passRates.LVL1` or `officeHours`) onto form inputs. */
function mapServerFields(fields: string[]): { errors: Errors; unmatched: string[] } {
  const errors: Errors = {};
  const unmatched: string[] = [];
  for (const field of fields) {
    if (FIELD_BY_PATH.has(field)) {
      errors[field] = 'Rejected by the server';
      continue;
    }
    const nested = FIELDS.find((f) => f.path.startsWith(`${field}.`));
    if (nested) errors[nested.path] = 'Rejected by the server';
    else unmatched.push(field);
  }
  return { errors, unmatched };
}

function serverFields(err: unknown): string[] {
  if (err && typeof err === 'object' && 'fields' in err && Array.isArray(err.fields)) {
    return err.fields.filter((f): f is string => typeof f === 'string');
  }
  return [];
}

function serverMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' && err.message)
    return err.message;
  return 'Could not save the settings';
}

const inputId = (base: string, path: string) => `${base}-${path.replace(/\./g, '-')}`;

export function SettingsForm({ initial, totalCards, save, onSaved }: SettingsFormProps) {
  const baseId = useId();
  const [baseline, setBaseline] = useState<FormValues>(() => toFormValues(initial));
  const [values, setValues] = useState<FormValues>(baseline);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const changedPaths = FIELDS.filter((f) => values[f.path] !== baseline[f.path]).map((f) => f.path);
  const dirty = changedPaths.length > 0;

  const parsed = useMemo(() => parseForm(values, initial, totalCards), [values, initial, totalCards]);
  const fallback = useMemo(() => parseForm(baseline, initial, totalCards).settings, [baseline, initial, totalCards]);

  // The preview follows valid inputs as they are typed and keeps the saved value for invalid ones.
  const pick = <T,>(path: string, v: T, saved: T) => (parsed.errors[path] ? saved : v);
  const previewPassRates = {
    LVL1: pick('passRates.LVL1', parsed.settings.passRates.LVL1, fallback.passRates.LVL1),
    LVL2: pick('passRates.LVL2', parsed.settings.passRates.LVL2, fallback.passRates.LVL2),
    MANAGERIAL: pick('passRates.MANAGERIAL', parsed.settings.passRates.MANAGERIAL, fallback.passRates.MANAGERIAL),
  };
  const anyTimeError = ROUND_KEYS.some((r) => parsed.errors[`timeInsideIfLeavingAfterHours.${r}`]);
  const previewTimeInside = anyTimeError
    ? fallback.timeInsideIfLeavingAfterHours
    : parsed.settings.timeInsideIfLeavingAfterHours;
  const previewBuffer = pick('otherVisitorBuffer', parsed.settings.otherVisitorBuffer, fallback.otherVisitorBuffer);

  const setValue = (path: string, v: string | boolean) => {
    setValues((prev) => ({ ...prev, [path]: v }));
    setStatus(null);
  };

  const focusFirst = (errs: Errors) => {
    const first = FIELDS.find((f) => errs[f.path]);
    if (first) document.getElementById(inputId(baseId, first.path))?.focus();
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!dirty) return;
    setFormError(null);
    setStatus(null);
    if (Object.keys(parsed.errors).length > 0) {
      setErrors(parsed.errors);
      focusFirst(parsed.errors);
      return;
    }
    setErrors({});
    const topKeys = [...new Set(changedPaths.map((p) => p.split('.')[0]!))] as (keyof Settings)[];
    const patch: Partial<Settings> = {};
    for (const k of topKeys) (patch as Record<string, unknown>)[k] = parsed.settings[k];

    setBusy(true);
    try {
      await save(patch);
      setBaseline(values);
      setStatus('Settings saved.');
      onSaved?.(patch);
    } catch (err) {
      const { errors: mapped, unmatched } = mapServerFields(serverFields(err));
      setErrors(mapped);
      setFormError(unmatched.length > 0 ? `${serverMessage(err)} (${unmatched.join(', ')})` : serverMessage(err));
      focusFirst(mapped);
    } finally {
      setBusy(false);
    }
  };

  const renderField = (f: Field): ReactNode => {
    const id = inputId(baseId, f.path);
    const error = errors[f.path];
    const errorId = `${id}-error`;
    const common = {
      id,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': error ? errorId : undefined,
    };
    const inputClass = `w-full rounded border px-2 py-1 ${error ? 'border-red-500' : 'border-slate-300'}`;
    const errorText = error && (
      <p id={errorId} data-testid={`error-${f.path}`} className="text-xs text-red-700">
        {error}
      </p>
    );

    if (f.kind === 'checkbox') {
      return (
        <div key={f.path} className="flex flex-col gap-1 sm:col-span-2">
          <div className="flex items-center gap-2">
            <input
              {...common}
              type="checkbox"
              checked={Boolean(values[f.path])}
              onChange={(e) => setValue(f.path, e.target.checked)}
            />
            <label htmlFor={id} className="text-sm">
              {f.label}
            </label>
          </div>
          {errorText}
        </div>
      );
    }

    let control: ReactNode;
    if (f.kind === 'mode') {
      control = (
        <select
          {...common}
          value={String(values[f.path])}
          onChange={(e) => setValue(f.path, e.target.value)}
          className={inputClass}
        >
          <option value="WARN">Warn TA but allow the booking</option>
          <option value="BLOCK">Block the booking</option>
        </select>
      );
    } else {
      const numeric = f.kind === 'int' || f.kind === 'number' || f.kind === 'percent';
      control = (
        <input
          {...common}
          type={numeric ? 'number' : f.kind === 'time' ? 'time' : 'text'}
          step={f.kind === 'int' ? 1 : numeric ? 'any' : undefined}
          min={numeric ? f.min : undefined}
          max={numeric ? f.max : undefined}
          value={String(values[f.path])}
          onChange={(e) => setValue(f.path, e.target.value)}
          className={inputClass}
        />
      );
    }
    return (
      <div key={f.path} className="flex flex-col gap-1">
        <label htmlFor={id} className="text-sm font-medium">
          {f.label}
        </label>
        {control}
        {errorText}
      </div>
    );
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {GROUPS.map((g) => (
        <fieldset key={g.title} className="rounded-lg border border-slate-200 bg-white p-4">
          <legend className="px-1 font-semibold">{g.title}</legend>
          {g.note && <p className="mb-3 rounded bg-amber-50 px-3 py-2 text-sm text-amber-900">{g.note}</p>}
          <div className="grid gap-4 sm:grid-cols-2">{g.fields.map(renderField)}</div>
          {g.title === 'Interview model' && (
            <div className="mt-4">
              <CapacityPreview
                passRates={previewPassRates}
                timeInside={previewTimeInside}
                totalCards={totalCards}
                otherVisitorBuffer={previewBuffer}
              />
            </div>
          )}
        </fieldset>
      ))}

      {formError && (
        <p role="alert" className="text-sm text-red-700">
          {formError}
        </p>
      )}
      {status && (
        <p role="status" className="text-sm text-green-700">
          {status}
        </p>
      )}

      <div className="sticky bottom-0 flex gap-3 bg-slate-50 py-3">
        <button
          type="submit"
          disabled={!dirty || busy}
          className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Save changes'}
        </button>
        <button
          type="button"
          disabled={!dirty || busy}
          onClick={() => {
            setValues(baseline);
            setErrors({});
            setFormError(null);
          }}
          className="rounded border border-slate-300 px-4 py-2 text-sm disabled:opacity-50"
        >
          Discard
        </button>
      </div>
    </form>
  );
}
