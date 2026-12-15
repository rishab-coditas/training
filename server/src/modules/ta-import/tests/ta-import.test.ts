import { describe, it, expect, vi } from 'vitest';
import { mapHeaders, MissingColumnsError } from '../ta-import.parser';
import { parseSpreadsheet, UnsupportedFileError } from '../ta-import.parser';
import { validateRows } from '../ta-import.validator';
import { createImportService } from '../ta-import.service';
import { createGoogleSheetsSource, SourceDisabledError } from '../sources/google-sheets.source';

const opts = { timezone: 'Asia/Kolkata', officeHours: { start: '09:00', end: '19:00' } };
const ta = { id: 't1', role: 'TA' as const };

const row = (over: Record<string, unknown> = {}) => ({
  candidate_id: 'CAND-1',
  full_name: 'Asha Rao',
  phone: '+91 98765 43210',
  email: 'asha@example.com',
  interview_date: '2026-12-15',
  round: 'LVL1',
  start_time: '10:00',
  end_time: '11:00',
  panel: 'Panel A',
  ...over,
});

const fourRounds = (id = 'CAND-1') => [
  row({ candidate_id: id, round: 'LVL1', start_time: '10:00', end_time: '11:00' }),
  row({ candidate_id: id, round: 'LVL2', start_time: '11:30', end_time: '12:30' }),
  row({ candidate_id: id, round: 'MANAGERIAL', start_time: '13:30', end_time: '14:30' }),
  row({ candidate_id: id, round: 'HR', start_time: '15:00', end_time: '15:30' }),
];

describe('R2 mapHeaders', () => {
  it('accepts aliases regardless of case and spacing', () => {
    const m = mapHeaders([
      'Candidate ID',
      'Name',
      'Mobile',
      'Email ID',
      'Date',
      'Level',
      'Start',
      'End',
      'Interviewer',
    ]);
    expect(Object.values(m).sort()).toEqual(
      [
        'candidate_id',
        'email',
        'end_time',
        'full_name',
        'interview_date',
        'panel',
        'phone',
        'round',
        'start_time',
      ].sort(),
    );
  });

  it('lists every missing required column', () => {
    const err = (() => {
      try {
        mapHeaders(['Name', 'Date']);
      } catch (e) {
        return e as MissingColumnsError;
      }
    })();
    expect(err).toBeInstanceOf(MissingColumnsError);
    expect(err!.missing).toEqual(
      expect.arrayContaining(['candidate_id', 'phone', 'email', 'round', 'start_time', 'end_time']),
    );
    expect(err!.missing).not.toContain('panel');
  });
});

describe('R1 parseSpreadsheet', () => {
  it('parses CSV with a BOM', async () => {
    const csv =
      '﻿candidate_id,full_name,phone,email,interview_date,round,start_time,end_time,panel\nC1,Asha,9876543210,a@x.com,2026-12-15,L1,10:00,11:00,P\n';
    const rows = await parseSpreadsheet(Buffer.from(csv), 'schedule.csv');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ candidate_id: 'C1', round: 'L1' });
  });

  it('rejects unsupported file types', async () => {
    await expect(parseSpreadsheet(Buffer.from('x'), 'schedule.pdf')).rejects.toBeInstanceOf(UnsupportedFileError);
  });
});

describe('R3 validateRows', () => {
  it('groups rows into one candidate with 4 ordered rounds, in UTC', () => {
    const { candidates, errors } = validateRows(fourRounds(), opts);
    expect(errors).toEqual([]);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({ externalId: 'CAND-1', phone: '919876543210', email: 'asha@example.com' });
    expect(candidates[0].rounds.map((r) => r.roundType)).toEqual(['LVL1', 'LVL2', 'MANAGERIAL', 'HR']);
    // 10:00 IST = 04:30 UTC
    expect(candidates[0].rounds[0].scheduledStart.toISOString()).toBe('2026-12-15T04:30:00.000Z');
  });

  it.each([
    ['L1', 'LVL1'],
    ['Level 1', 'LVL1'],
    ['l2', 'LVL2'],
    ['Manager', 'MANAGERIAL'],
    ['hr', 'HR'],
  ])('normalises round "%s" → %s', (input, expected) => {
    const { candidates } = validateRows([row({ round: input })], opts);
    expect(candidates[0].rounds[0].roundType).toBe(expected);
  });

  it('accepts DD/MM/YYYY dates', () => {
    const { candidates } = validateRows([row({ interview_date: '15/12/2026' })], opts);
    expect(candidates[0].rounds[0].scheduledStart.toISOString()).toBe('2026-12-15T04:30:00.000Z');
  });

  it('reports field errors with the sheet row number (header = row 1)', () => {
    const { errors } = validateRows([row(), row({ candidate_id: 'C2', email: 'not-an-email' })], opts);
    expect(errors).toEqual([expect.objectContaining({ row: 3, field: 'email' })]);
  });

  it.each([
    [{ round: 'LVL9' }, 'round'],
    [{ phone: '123' }, 'phone'],
    [{ end_time: '09:30' }, 'end_time'],
    [{ full_name: '' }, 'full_name'],
    [{ interview_date: '2026-13-45' }, 'interview_date'],
  ])('rejects %j', (over, field) => {
    const { errors, candidates } = validateRows([row(over)], opts);
    expect(errors[0].field).toBe(field);
    expect(candidates).toHaveLength(0);
  });

  it('rejects overlapping, duplicated or out-of-order rounds', () => {
    const overlap = validateRows([row(), row({ round: 'LVL2', start_time: '10:30', end_time: '11:30' })], opts);
    expect(overlap.errors[0].message).toMatch(/overlap/i);

    const dup = validateRows([row(), row({ start_time: '12:00', end_time: '13:00' })], opts);
    expect(dup.errors[0].message).toMatch(/duplicate/i);

    const order = validateRows([row({ round: 'HR', start_time: '09:00', end_time: '09:30' }), row()], opts);
    expect(order.errors[0].message).toMatch(/order/i);
  });

  it('rejects conflicting personal details across rows of one candidate', () => {
    const { errors } = validateRows(
      [row(), row({ round: 'LVL2', start_time: '11:30', end_time: '12:30', email: 'other@example.com' })],
      opts,
    );
    expect(errors[0]).toMatchObject({ field: 'email' });
  });

  it('skips only the candidate with an error and keeps the others', () => {
    const { candidates, errors } = validateRows(
      [...fourRounds('GOOD'), row({ candidate_id: 'BAD', phone: 'x' })],
      opts,
    );
    expect(candidates.map((c) => c.externalId)).toEqual(['GOOD']);
    expect(errors).toHaveLength(1);
  });

  it('warns (does not fail) when a round is outside office hours', () => {
    const { candidates, warnings } = validateRows([row({ start_time: '18:30', end_time: '19:30' })], opts);
    expect(candidates).toHaveLength(1);
    expect(warnings[0].message).toMatch(/office hours/i);
  });
});

describe('R4 importSchedule', () => {
  function makeDeps(existing: any[] = []) {
    const db = new Map(existing.map((c) => [c.externalId, c]));
    const candidatesRepo = {
      findByExternalIds: vi.fn(async (ids: string[]) => ids.map((id) => db.get(id)).filter(Boolean)),
      create: vi.fn(async (c: any) => db.set(c.externalId, { ...c, status: 'SCHEDULED' })),
      update: vi.fn(async (id: string, c: any) => db.set(id, { ...db.get(id), ...c })),
    };
    const batchesRepo = { create: vi.fn(async (b: any) => ({ id: 'b1', ...b })), complete: vi.fn() };
    const audit = { record: vi.fn() };
    const notifications = { notify: vi.fn() };
    const service = createImportService({
      candidatesRepo,
      batchesRepo,
      audit,
      notifications,
      settings: { getAll: async () => opts },
      tx: { run: (fn: any) => fn({}) },
    });
    return { service, candidatesRepo, audit, notifications, db };
  }

  it('creates new candidates and audits the counts', async () => {
    const d = makeDeps();
    const r = await d.service.importSchedule({ rows: fourRounds(), source: 'UPLOAD', fileName: 's.xlsx' }, ta);
    expect(r).toMatchObject({ batchId: 'b1', created: 1, updated: 0, unchanged: 0, skipped: 0 });
    expect(d.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'IMPORT_COMPLETED' }));
  });

  it('is idempotent: the same rows a second time change nothing (R5)', async () => {
    const d = makeDeps();
    await d.service.importSchedule({ rows: fourRounds(), source: 'UPLOAD', fileName: 's.xlsx' }, ta);
    const r2 = await d.service.importSchedule({ rows: fourRounds(), source: 'UPLOAD', fileName: 's.xlsx' }, ta);
    expect(r2).toMatchObject({ created: 0, updated: 0, unchanged: 1 });
  });

  it('updates a scheduled candidate whose round moved', async () => {
    const d = makeDeps();
    await d.service.importSchedule({ rows: fourRounds(), source: 'UPLOAD', fileName: 's.xlsx' }, ta);
    const moved = fourRounds();
    moved[0] = row({ start_time: '09:30', end_time: '10:30' });
    const r = await d.service.importSchedule({ rows: moved, source: 'UPLOAD', fileName: 's.xlsx' }, ta);
    expect(r.updated).toBe(1);
  });

  it('never changes a candidate who is already checked in', async () => {
    const d = makeDeps([{ id: 'x', externalId: 'CAND-1', status: 'CHECKED_IN', rounds: [] }]);
    const r = await d.service.importSchedule({ rows: fourRounds(), source: 'UPLOAD', fileName: 's.xlsx' }, ta);
    expect(r).toMatchObject({ updated: 0, skipped: 1 });
    expect(d.candidatesRepo.update).not.toHaveBeenCalled();
  });

  it('notifies TA when some rows failed', async () => {
    const d = makeDeps();
    await d.service.importSchedule(
      { rows: [...fourRounds(), row({ candidate_id: 'BAD', email: 'x' })], source: 'UPLOAD', fileName: 's.xlsx' },
      ta,
    );
    expect(d.notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'IMPORT_FAILED', audienceRoles: ['TA'] }),
    );
  });
});

describe('R6 Google Sheets source', () => {
  it('refuses to fetch when disabled (on-prem default)', async () => {
    const src = createGoogleSheetsSource({ client: { getValues: vi.fn() } });
    await expect(src.fetch({ enabled: false, spreadsheetId: null, range: null })).rejects.toBeInstanceOf(
      SourceDisabledError,
    );
  });

  it('turns sheet values into rows using the header row', async () => {
    const client = {
      getValues: vi.fn(async () => [
        ['candidate_id', 'full_name', 'phone', 'email', 'interview_date', 'round', 'start_time', 'end_time'],
        ['C1', 'Asha', '9876543210', 'a@x.com', '2026-12-15', 'LVL1', '10:00', '11:00'],
      ]),
    };
    const src = createGoogleSheetsSource({ client });
    const rows = await src.fetch({ enabled: true, spreadsheetId: 'sheet', range: 'A:I' });
    expect(rows).toEqual([expect.objectContaining({ candidate_id: 'C1', round: 'LVL1' })]);
  });
});
