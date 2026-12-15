import { validateRoundSequence, type RoundType } from '@vr/shared';
import { normalisePhone } from '../../lib/phone';
import { localTime, zonedToUtc } from '../../lib/time';
import type { NormalizedCandidate, NormalizedRound, RawRow, RowError, RowWarning } from './ta-import.types';

export interface ValidateOptions {
  timezone: string;
  officeHours: { start: string; end: string };
}

const ROUND_ALIASES: Record<string, RoundType> = {
  lvl1: 'LVL1',
  l1: 'LVL1',
  level1: 'LVL1',
  round1: 'LVL1',
  lvl2: 'LVL2',
  l2: 'LVL2',
  level2: 'LVL2',
  round2: 'LVL2',
  managerial: 'MANAGERIAL',
  manager: 'MANAGERIAL',
  mgr: 'MANAGERIAL',
  hr: 'HR',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const pad = (n: number) => String(n).padStart(2, '0');

export function normaliseRound(v: unknown): RoundType | null {
  return (
    ROUND_ALIASES[
      String(v ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
    ] ?? null
  );
}

function validYmd(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** "2026-12-15", "15/12/2026", an Excel serial number, or a Date cell → "YYYY-MM-DD". */
export function parseDate(v: unknown): string | null {
  if (v instanceof Date) return validYmd(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86_400_000);
    return validYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }
  const s = String(v ?? '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return validYmd(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return validYmd(Number(m[3]), Number(m[2]), Number(m[1]));
  return null;
}

/** "10:00", "10:00:00", "9:30", an Excel time fraction, or a Date cell → "HH:mm". */
export function parseTime(v: unknown): string | null {
  if (v instanceof Date) return `${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}`;
  if (typeof v === 'number' && v >= 0 && v < 1) {
    const mins = Math.round(v * 24 * 60);
    return `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`;
  }
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(String(v ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return `${pad(h)}:${pad(mi)}`;
}

interface ParsedRow {
  rowNumber: number;
  externalId: string;
  fullName: string;
  phone: string;
  email: string;
  date: string;
  round: NormalizedRound;
}

/** Validates rows, groups them per candidate, and skips any candidate with an error. */
export function validateRows(
  rows: RawRow[],
  opts: ValidateOptions,
): { candidates: NormalizedCandidate[]; errors: RowError[]; warnings: RowWarning[] } {
  const errors: RowError[] = [];
  const warnings: RowWarning[] = [];
  const badCandidates = new Set<string>();
  const parsed: ParsedRow[] = [];

  rows.forEach((raw, i) => {
    const rowNumber = i + 2; // header is row 1
    const fail = (field: RowError['field'], message: string) => errors.push({ row: rowNumber, field, message });
    const externalId = String(raw.candidate_id ?? '').trim();
    const before = errors.length;

    if (!externalId) fail('candidate_id', 'Candidate ID is required');
    const fullName = String(raw.full_name ?? '').trim();
    if (!fullName) fail('full_name', 'Name is required');
    const phone = normalisePhone(raw.phone);
    if (!phone) fail('phone', 'Phone must have 10 to 13 digits');
    const email = String(raw.email ?? '')
      .trim()
      .toLowerCase();
    if (!EMAIL_RE.test(email)) fail('email', 'Email is not valid');
    const date = parseDate(raw.interview_date);
    if (!date) fail('interview_date', 'Date must be YYYY-MM-DD or DD/MM/YYYY');
    const roundType = normaliseRound(raw.round);
    if (!roundType) fail('round', 'Round must be LVL1, LVL2, MANAGERIAL or HR');
    const start = parseTime(raw.start_time);
    if (!start) fail('start_time', 'Start time must be HH:mm');
    const end = parseTime(raw.end_time);
    if (!end) fail('end_time', 'End time must be HH:mm');
    else if (start && end <= start) fail('end_time', 'End time must be after the start time');

    if (errors.length > before) {
      if (externalId) badCandidates.add(externalId);
      return;
    }

    const panel = String(raw.panel ?? '').trim() || null;
    parsed.push({
      rowNumber,
      externalId,
      fullName,
      phone: phone!,
      email,
      date: date!,
      round: {
        roundType: roundType!,
        scheduledStart: zonedToUtc(date!, start!, opts.timezone),
        scheduledEnd: zonedToUtc(date!, end!, opts.timezone),
        panel,
      },
    });
  });

  const groups = new Map<string, ParsedRow[]>();
  for (const p of parsed) {
    const list = groups.get(p.externalId) ?? [];
    list.push(p);
    groups.set(p.externalId, list);
  }

  const candidates: NormalizedCandidate[] = [];
  for (const [externalId, list] of groups) {
    if (badCandidates.has(externalId)) continue;
    const first = list[0]!;
    const before = errors.length;

    for (const p of list.slice(1)) {
      if (p.fullName !== first.fullName)
        errors.push({ row: p.rowNumber, field: 'full_name', message: `Name differs from row ${first.rowNumber}` });
      if (p.phone !== first.phone)
        errors.push({ row: p.rowNumber, field: 'phone', message: `Phone differs from row ${first.rowNumber}` });
      if (p.email !== first.email)
        errors.push({ row: p.rowNumber, field: 'email', message: `Email differs from row ${first.rowNumber}` });
    }
    if (errors.length === before) {
      for (const problem of validateRoundSequence(list.map((p) => p.round))) {
        errors.push({ row: list[problem.index]!.rowNumber, field: 'round', message: problem.message });
      }
    }
    if (errors.length > before) continue;

    for (const p of list) {
      const s = localTime(p.round.scheduledStart, opts.timezone);
      const e = localTime(p.round.scheduledEnd, opts.timezone);
      if (s < opts.officeHours.start || e > opts.officeHours.end) {
        warnings.push({
          row: p.rowNumber,
          message: `${p.round.roundType} (${s}–${e}) is outside office hours ${opts.officeHours.start}–${opts.officeHours.end}`,
        });
      }
    }

    const rounds = list.map((p) => p.round).sort((a, b) => a.scheduledStart.getTime() - b.scheduledStart.getTime());
    const earliest = list.reduce((a, b) => (a.round.scheduledStart <= b.round.scheduledStart ? a : b));
    candidates.push({
      externalId,
      fullName: first.fullName,
      phone: first.phone,
      email: first.email,
      interviewDate: earliest.date,
      rounds,
    });
  }

  errors.sort((a, b) => a.row - b.row);
  return { candidates, errors, warnings };
}
