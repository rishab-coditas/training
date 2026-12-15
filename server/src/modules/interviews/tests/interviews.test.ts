import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createInterviewsService } from '../interviews.service';
import { ForbiddenError, InvalidStateError } from '../interviews.types';

const at = (hhmm: string) => new Date(`2026-12-15T${hhmm}:00Z`);
let now = at('11:05');

const ta = { id: 't1', role: 'TA' as const, name: 'Tara' };
const interviewerA = { id: 'i1', role: 'INTERVIEWER' as const, name: 'Panel A' };
const interviewerB = { id: 'i2', role: 'INTERVIEWER' as const, name: 'Panel B' };
const reception = { id: 'r1', role: 'RECEPTION' as const, name: 'Rita' };

function seed() {
  const candidates = new Map<string, any>([
    ['c1', { id: 'c1', externalId: 'CAND-1', status: 'CHECKED_IN', phone: '919876543210', visitId: 'v1' }],
    ['c2', { id: 'c2', externalId: 'CAND-2', status: 'SCHEDULED', phone: '919000000002', visitId: null }],
  ]);
  const rounds = new Map<string, any>([
    [
      'r1',
      {
        id: 'r1',
        candidateId: 'c1',
        roundType: 'LVL1',
        scheduledStart: at('10:00'),
        scheduledEnd: at('11:00'),
        panel: 'Panel A',
        result: 'PENDING',
      },
    ],
    [
      'r2',
      {
        id: 'r2',
        candidateId: 'c1',
        roundType: 'LVL2',
        scheduledStart: at('11:30'),
        scheduledEnd: at('12:30'),
        panel: 'Panel B',
        result: 'PENDING',
      },
    ],
    [
      'r3',
      {
        id: 'r3',
        candidateId: 'c1',
        roundType: 'MANAGERIAL',
        scheduledStart: at('13:30'),
        scheduledEnd: at('14:30'),
        panel: 'Panel C',
        result: 'PENDING',
      },
    ],
    [
      'r4',
      {
        id: 'r4',
        candidateId: 'c1',
        roundType: 'HR',
        scheduledStart: at('15:00'),
        scheduledEnd: at('15:30'),
        panel: 'HR',
        result: 'PENDING',
      },
    ],
    [
      'r5',
      {
        id: 'r5',
        candidateId: 'c2',
        roundType: 'LVL1',
        scheduledStart: at('10:30'),
        scheduledEnd: at('11:30'),
        panel: 'Panel A',
        result: 'PENDING',
      },
    ],
  ]);
  return { candidates, rounds };
}

function makeDeps() {
  const { candidates, rounds } = seed();
  const repo = {
    findCandidate: vi.fn(async (id: string) => candidates.get(id) ?? null),
    findForDate: vi.fn(
      async ({ externalId, phone }: any) =>
        [...candidates.values()].find((c) => c.externalId === externalId || c.phone === phone) ?? null,
    ),
    roundsOf: vi.fn(async (cid: string) =>
      [...rounds.values()].filter((r) => r.candidateId === cid).sort((a, b) => a.scheduledStart - b.scheduledStart),
    ),
    findRound: vi.fn(async (id: string) => rounds.get(id) ?? null),
    updateRound: vi.fn(async (id: string, patch: any) => Object.assign(rounds.get(id), patch)),
    updateCandidate: vi.fn(async (id: string, patch: any) => Object.assign(candidates.get(id), patch)),
    createCandidate: vi.fn(async (c: any) => {
      const row = { id: `c${candidates.size + 1}`, ...c };
      candidates.set(row.id, row);
      return row;
    }),
    createRounds: vi.fn(async () => undefined),
    countWalkInsOn: vi.fn(async () => 2),
    findLateScheduled: vi.fn(async (cutoff: Date) =>
      [...candidates.values()].filter(
        (c) =>
          c.status === 'SCHEDULED' &&
          [...rounds.values()].some(
            (r) => r.candidateId === c.id && r.roundType === 'LVL1' && r.scheduledStart < cutoff,
          ),
      ),
    ),
  };
  const visits = { setExpectedExit: vi.fn(async () => undefined) };
  const notifications = { notify: vi.fn(async () => ({})) };
  const audit = { record: vi.fn(async () => undefined) };
  const settings = { getAll: async () => ({ rejectReturnMinutes: 15, noShowReleaseMinutes: 30, timezone: 'UTC' }) };
  const service = createInterviewsService({ repo, visits, notifications, audit, settings, clock: { now: () => now } });
  return { service, repo, visits, notifications, audit, candidates, rounds };
}

beforeEach(() => (now = at('11:05')));

describe('R1 findScheduledCandidate', () => {
  it('matches by external ID or phone', async () => {
    const d = makeDeps();
    expect((await d.service.findScheduledCandidate({ externalId: 'CAND-2', date: now }))?.id).toBe('c2');
    expect((await d.service.findScheduledCandidate({ phone: '+91 90000 00002', date: now }))?.id).toBe('c2');
  });

  it('returns null for a candidate who is no longer SCHEDULED', async () => {
    const d = makeDeps();
    d.candidates.get('c2').status = 'NO_SHOW';
    expect(await d.service.findScheduledCandidate({ externalId: 'CAND-2', date: now })).toBeNull();
  });
});

describe('R3 getCurrentRound', () => {
  it('is the first undecided round', async () => {
    const d = makeDeps();
    d.rounds.get('r1').result = 'PASS';
    expect((await d.service.getCurrentRound('c1', now))?.type).toBe('LVL2');
  });

  it('treats HOLD as still current', async () => {
    const d = makeDeps();
    d.rounds.get('r1').result = 'HOLD';
    expect((await d.service.getCurrentRound('c1', now))?.type).toBe('LVL1');
  });
});

describe('R6 recordRoundResult', () => {
  it('PASS on Lvl1 leaves the candidate CHECKED_IN', async () => {
    const d = makeDeps();
    await d.service.recordRoundResult({ roundId: 'r1', result: 'PASS' }, interviewerA);
    expect(d.rounds.get('r1')).toMatchObject({ result: 'PASS', resultBy: 'i1', resultAt: now });
    expect(d.candidates.get('c1').status).toBe('CHECKED_IN');
    expect(d.notifications.notify).not.toHaveBeenCalled();
  });

  it('REJECT: candidate REJECTED, later rounds cancelled, card expected back in 15 min', async () => {
    const d = makeDeps();
    await d.service.recordRoundResult({ roundId: 'r1', result: 'REJECT' }, interviewerA);
    expect(d.candidates.get('c1').status).toBe('REJECTED');
    expect(['r2', 'r3', 'r4'].map((id) => d.rounds.get(id).result)).toEqual(['CANCELLED', 'CANCELLED', 'CANCELLED']);
    expect(d.visits.setExpectedExit).toHaveBeenCalledWith('v1', at('11:20'));
    expect(d.notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'CARD_RETURN_EXPECTED', audienceRoles: ['RECEPTION'] }),
    );
    expect(d.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'ROUND_RESULT_RECORDED' }));
  });

  it('HR PASS completes the candidate and expects the card back', async () => {
    const d = makeDeps();
    for (const id of ['r1', 'r2', 'r3']) d.rounds.get(id).result = 'PASS';
    now = at('15:30');
    await d.service.recordRoundResult({ roundId: 'r4', result: 'PASS' }, ta);
    expect(d.candidates.get('c1').status).toBe('COMPLETED');
    expect(d.notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ type: 'CARD_RETURN_EXPECTED' }));
  });

  it('HOLD changes nothing else', async () => {
    const d = makeDeps();
    await d.service.recordRoundResult({ roundId: 'r1', result: 'HOLD' }, ta);
    expect(d.candidates.get('c1').status).toBe('CHECKED_IN');
    expect(d.rounds.get('r2').result).toBe('PENDING');
  });

  it('an interviewer can only record for their own panel', async () => {
    const d = makeDeps();
    await expect(d.service.recordRoundResult({ roundId: 'r1', result: 'PASS' }, interviewerB)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it('reception cannot record results', async () => {
    const d = makeDeps();
    await expect(d.service.recordRoundResult({ roundId: 'r1', result: 'PASS' }, reception)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it('rejects results for a candidate who has not checked in', async () => {
    const d = makeDeps();
    await expect(d.service.recordRoundResult({ roundId: 'r5', result: 'PASS' }, ta)).rejects.toBeInstanceOf(
      InvalidStateError,
    );
  });

  it('rejects deciding Lvl2 while Lvl1 is still pending', async () => {
    const d = makeDeps();
    await expect(d.service.recordRoundResult({ roundId: 'r2', result: 'PASS' }, interviewerB)).rejects.toBeInstanceOf(
      InvalidStateError,
    );
  });

  it('an interviewer cannot edit a recorded result', async () => {
    const d = makeDeps();
    await d.service.recordRoundResult({ roundId: 'r1', result: 'PASS' }, interviewerA);
    await expect(d.service.recordRoundResult({ roundId: 'r1', result: 'REJECT' }, interviewerA)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it('TA may edit a PASS within 30 min', async () => {
    const d = makeDeps();
    await d.service.recordRoundResult({ roundId: 'r1', result: 'PASS' }, interviewerA); // 11:05
    now = at('11:20');
    await d.service.recordRoundResult({ roundId: 'r1', result: 'REJECT' }, ta);
    expect(d.rounds.get('r1').result).toBe('REJECT');
  });

  it('TA may not edit a PASS after 30 min', async () => {
    const d = makeDeps();
    await d.service.recordRoundResult({ roundId: 'r1', result: 'PASS' }, interviewerA); // 11:05
    now = at('11:36');
    await expect(d.service.recordRoundResult({ roundId: 'r1', result: 'REJECT' }, ta)).rejects.toBeInstanceOf(
      InvalidStateError,
    );
    expect(d.rounds.get('r1').result).toBe('PASS');
  });

  it('HOLD can be decided later at any time (not an edit)', async () => {
    const d = makeDeps();
    await d.service.recordRoundResult({ roundId: 'r1', result: 'HOLD' }, interviewerA); // 11:05
    now = at('13:00');
    await d.service.recordRoundResult({ roundId: 'r1', result: 'PASS' }, interviewerA);
    expect(d.rounds.get('r1').result).toBe('PASS');
  });

  it('after a REJECT the current round is the rejected one, not a cancelled later round (R3)', async () => {
    const d = makeDeps();
    await d.service.recordRoundResult({ roundId: 'r1', result: 'REJECT' }, interviewerA);
    expect(await d.service.getCurrentRound('c1', now)).toMatchObject({ type: 'LVL1', result: 'REJECT', resultAt: now });
  });
});

describe('walk-ins', () => {
  it('requestWalkIn creates a pending candidate and pings TA (R7)', async () => {
    const d = makeDeps();
    const c = await d.service.requestWalkIn({ fullName: 'Vikram', phone: '9811111111', visitId: 'v9' }, reception);
    expect(c).toMatchObject({ status: 'WALK_IN_PENDING', externalId: 'WALKIN-20261215-3', visitId: 'v9' });
    expect(d.notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'WALK_IN_APPROVAL_NEEDED', audienceRoles: ['TA'] }),
    );
  });

  it('only TA can approve, and approval creates rounds and tells reception (R8)', async () => {
    const d = makeDeps();
    const c = await d.service.requestWalkIn({ fullName: 'Vikram', phone: '9811111111', visitId: 'v9' }, reception);
    const rounds = [{ roundType: 'LVL1', scheduledStart: at('12:00'), scheduledEnd: at('13:00'), panel: 'Panel A' }];
    await expect(d.service.approveWalkIn({ candidateId: c.id, rounds }, reception)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await d.service.approveWalkIn({ candidateId: c.id, rounds }, ta);
    expect(d.candidates.get(c.id).status).toBe('WALK_IN_APPROVED');
    expect(d.repo.createRounds).toHaveBeenCalled();
    expect(d.notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'WALK_IN_DECIDED', audienceRoles: ['RECEPTION'] }),
    );
  });

  it('rejects overlapping rounds on approval (R8)', async () => {
    const d = makeDeps();
    const c = await d.service.requestWalkIn({ fullName: 'Vikram', phone: '9811111111', visitId: 'v9' }, reception);
    const rounds = [
      { roundType: 'LVL1', scheduledStart: at('12:00'), scheduledEnd: at('13:00') },
      { roundType: 'LVL2', scheduledStart: at('12:30'), scheduledEnd: at('13:30') },
    ];
    await expect(d.service.approveWalkIn({ candidateId: c.id, rounds }, ta)).rejects.toThrow(/overlap/i);
  });

  it('rejectWalkIn cancels the candidate (R9)', async () => {
    const d = makeDeps();
    const c = await d.service.requestWalkIn({ fullName: 'Vikram', phone: '9811111111', visitId: 'v9' }, reception);
    await d.service.rejectWalkIn({ candidateId: c.id, reason: 'No opening' }, ta);
    expect(d.candidates.get(c.id).status).toBe('CANCELLED');
  });
});

describe('R10 markNoShows', () => {
  it('marks SCHEDULED candidates more than 30 min late', async () => {
    const d = makeDeps(); // c2 Lvl1 at 10:30
    now = at('11:00');
    expect(await d.service.markNoShows(now)).toHaveLength(0);
    now = at('11:01');
    const marked = await d.service.markNoShows(now);
    expect(marked.map((c: any) => c.id)).toEqual(['c2']);
    expect(d.candidates.get('c2').status).toBe('NO_SHOW');
    expect(d.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'NO_SHOW_MARKED', actor: { id: null, role: 'SYSTEM' } }),
    );
  });
});

describe('R5 markCheckedIn', () => {
  it('accepts a candidate marked NO_SHOW who is at the desk after all', async () => {
    const d = makeDeps();
    d.candidates.get('c2').status = 'NO_SHOW';
    await d.service.markCheckedIn('c2', 'v7');
    expect(d.candidates.get('c2')).toMatchObject({ status: 'CHECKED_IN', visitId: 'v7' });
  });

  it('refuses a cancelled candidate', async () => {
    const d = makeDeps();
    d.candidates.get('c2').status = 'CANCELLED';
    await expect(d.service.markCheckedIn('c2', 'v7')).rejects.toBeInstanceOf(InvalidStateError);
  });
});
