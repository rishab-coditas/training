import { describe, it, expect, vi, beforeEach } from 'vitest';
import { classifyVisitor } from '../visitors.classifier';
import { createVisitorsService } from '../visitors.service';
import { DuplicateVisitError, NotAllowedNowError, BackfillConflictError } from '../visitors.types';

const at = (hhmm: string) => new Date(`2026-12-15T${hhmm}:00Z`);
let now = at('10:00');
const kiosk = { id: 'k1', role: 'KIOSK' as const };
const reception = { id: 'r1', role: 'RECEPTION' as const };

describe('R1 classifyVisitor', () => {
  const scheduled = { id: 'c1', status: 'SCHEDULED' };

  it('verified QR → scheduled candidate', () => {
    expect(classifyVisitor({ declaredPurpose: 'INTERVIEW', verifiedCandidate: scheduled }, null)).toEqual({
      visitorType: 'CANDIDATE',
      kind: 'SCHEDULED_CANDIDATE',
      candidateId: 'c1',
    });
  });

  it('approved walk-in keeps its own kind', () => {
    expect(
      classifyVisitor(
        { declaredPurpose: 'INTERVIEW', verifiedCandidate: { id: 'c9', status: 'WALK_IN_APPROVED' } },
        null,
      ).kind,
    ).toBe('WALK_IN_APPROVED');
  });

  it('says interview but not on the sheet → walk-in pending', () => {
    expect(classifyVisitor({ declaredPurpose: 'INTERVIEW', phone: '9811111111' }, null)).toEqual({
      visitorType: 'CANDIDATE',
      kind: 'WALK_IN_PENDING',
    });
  });

  it('delivery and vendor work → VENDOR; other → OTHER', () => {
    expect(classifyVisitor({ declaredPurpose: 'DELIVERY' }, null).kind).toBe('VENDOR');
    expect(classifyVisitor({ declaredPurpose: 'VENDOR_WORK' }, null).kind).toBe('VENDOR');
    expect(classifyVisitor({ declaredPurpose: 'OTHER' }, null)).toEqual({ visitorType: 'OTHER', kind: 'OTHER' });
  });

  it('a phone match on the sheet wins over the declared purpose', () => {
    expect(classifyVisitor({ declaredPurpose: 'DELIVERY', phone: '9876543210' }, scheduled)).toMatchObject({
      visitorType: 'CANDIDATE',
      kind: 'SCHEDULED_CANDIDATE',
      candidateId: 'c1',
    });
  });
});

function makeDeps(opts: { inUse?: number; upcoming?: any[]; candidate?: any } = {}) {
  const visits: any[] = [];
  const visitsRepo = {
    create: vi.fn(async (v: any) => {
      const row = { id: `v${visits.length + 1}`, ...v };
      visits.push(row);
      return row;
    }),
    findById: vi.fn(async (id: string) => visits.find((v) => v.id === id) ?? null),
    update: vi.fn(async (id: string, patch: any) =>
      Object.assign(
        visits.find((v) => v.id === id),
        patch,
      ),
    ),
    findOpenForCandidateToday: vi.fn(
      async (cid: string) =>
        visits.find((v) => v.candidateId === cid && ['WAITING', 'CHECKED_IN'].includes(v.status)) ?? null,
    ),
    listWaiting: vi.fn(async () => visits.filter((v) => v.status === 'WAITING')),
    listInside: vi.fn(async () => []),
    findCardConflicts: vi.fn(async () => []),
    createBackfilled: vi.fn(async () => undefined),
  };
  const candidate = opts.candidate ?? null;
  const interviews = {
    findScheduledCandidate: vi.fn(async () => candidate),
    requestWalkIn: vi.fn(async () => ({ id: 'cw', status: 'WALK_IN_PENDING' })),
    listUpcoming: vi.fn(async () => opts.upcoming ?? []),
    lastRoundEnd: vi.fn(async () => at('15:30')),
    markCheckedIn: vi.fn(async () => undefined),
  };
  const verification = {
    verifyQr: vi.fn(async () =>
      candidate ? { ok: true, candidate } : { ok: false, reason: 'NOT_FOUND', nextStep: 'GO_TO_RECEPTION' },
    ),
    verifyPhotoId: vi.fn(async () => ({ ok: true, method: 'PHOTO_ID' })),
  };
  const cards = {
    countInUse: vi.fn(async () => opts.inUse ?? 0),
    countActive: vi.fn(async () => 30),
    issueCard: vi.fn(async () => ({ id: 'as1' })),
    returnCard: vi.fn(async () => ({ visitId: 'v1', assignmentId: 'as1', overdueMinutes: 0 })),
    setDueBack: vi.fn(async () => undefined),
  };
  const notifications = { notify: vi.fn(async () => ({})), publishLive: vi.fn() };
  const audit = { record: vi.fn(async () => undefined) };
  const settings = {
    getAll: async () => ({
      otherVisitorBuffer: 6,
      minOtherVisitorCards: 3,
      holdBackWindowMinutes: 60,
      showUpRate: 0.85,
      noShowReleaseMinutes: 30,
      rejectReturnMinutes: 15,
      passRates: { LVL1: 0.4, LVL2: 0.5, MANAGERIAL: 0.7 },
      timeInsideIfLeavingAfterHours: { LVL1: 1.75, LVL2: 3.5, MANAGERIAL: 5.25, HR: 6.5 },
      maxStayMinutes: { CANDIDATE: 420, VENDOR: 30, OTHER: 60 },
      bookingCapMode: 'WARN',
    }),
  };
  const service = createVisitorsService({
    visitsRepo,
    interviews,
    verification,
    cards,
    notifications,
    audit,
    settings,
    tx: { run: (fn: any) => fn({}) },
    clock: { now: () => now },
  });
  return { service, visits, visitsRepo, interviews, verification, cards, notifications, audit };
}

const scheduledCand = { id: 'c1', status: 'SCHEDULED' };

beforeEach(() => (now = at('10:00')));

describe('R2 checkIn', () => {
  it('scheduled candidate with QR → WAITING visit with decision ISSUE, tier 1', async () => {
    const d = makeDeps({ candidate: scheduledCand });
    const r = await d.service.checkIn(
      { channel: 'KIOSK', declaredPurpose: 'INTERVIEW', qrToken: 'tok', fullName: 'Asha' },
      kiosk,
    );
    expect(r.visit).toMatchObject({
      status: 'WAITING',
      visitorType: 'CANDIDATE',
      candidateId: 'c1',
      priorityTier: 1,
      verificationMethod: 'QR',
      channel: 'KIOSK',
      arrivedAt: now,
    });
    expect(r.decision.action).toBe('ISSUE');
    expect(r.queuePosition).toBe(1);
    expect(d.notifications.publishLive).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'QUEUE_CHANGED' }),
      expect.anything(),
    );
  });

  it('a failed QR leads to VERIFY (go to reception)', async () => {
    const d = makeDeps({ candidate: null });
    d.interviews.findScheduledCandidate.mockResolvedValueOnce(scheduledCand as any);
    d.verification.verifyQr.mockResolvedValueOnce({
      ok: false,
      reason: 'BAD_SIGNATURE',
      nextStep: 'GO_TO_RECEPTION',
    } as any);
    const r = await d.service.checkIn(
      { channel: 'KIOSK', declaredPurpose: 'INTERVIEW', qrToken: 'bad', phone: '9876543210', fullName: 'Asha' },
      kiosk,
    );
    expect(r.decision.action).toBe('VERIFY');
    expect(r.visit.verificationMethod).toBe('NONE');
  });

  it('rejects a second open visit for the same candidate', async () => {
    const d = makeDeps({ candidate: scheduledCand });
    await d.service.checkIn(
      { channel: 'KIOSK', declaredPurpose: 'INTERVIEW', qrToken: 'tok', fullName: 'Asha' },
      kiosk,
    );
    await expect(
      d.service.checkIn({ channel: 'KIOSK', declaredPurpose: 'INTERVIEW', qrToken: 'tok', fullName: 'Asha' }, kiosk),
    ).rejects.toBeInstanceOf(DuplicateVisitError);
  });

  it('unknown interview visitor → walk-in requested, AWAIT_APPROVAL, tier 4', async () => {
    const d = makeDeps();
    const r = await d.service.checkIn(
      { channel: 'RECEPTION', declaredPurpose: 'INTERVIEW', phone: '9811111111', fullName: 'Vikram' },
      reception,
    );
    expect(d.interviews.requestWalkIn).toHaveBeenCalled();
    expect(r.decision).toMatchObject({ action: 'AWAIT_APPROVAL', priorityTier: 4 });
  });

  it('vendor when the pool is full → WAIT with an estimate, and a pool-low alert', async () => {
    const d = makeDeps({ inUse: 30 });
    const r = await d.service.checkIn(
      { channel: 'KIOSK', declaredPurpose: 'DELIVERY', fullName: 'Courier', company: 'BlueDart' },
      kiosk,
    );
    expect(r.decision.action).toBe('WAIT');
    expect(r).toHaveProperty('waitEstimateMinutes');
    expect(d.notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ type: 'CARD_POOL_LOW' }));
  });

  it('vendor still gets one of the 3 cards kept for others when candidates are due soon', async () => {
    const upcoming = Array.from({ length: 10 }, (_, i) => ({
      candidateId: `u${i}`,
      firstRoundStart: at('10:30'),
      checkedIn: false,
    }));
    const d = makeDeps({ inUse: 24, upcoming });
    // 6 physically free, 9 wanted for holds → capped at 6 − 3 = 3 held → 3 free for others → vendor gets ISSUE
    const r = await d.service.checkIn({ channel: 'KIOSK', declaredPurpose: 'DELIVERY', fullName: 'Courier' }, kiosk);
    expect(r.decision.action).toBe('ISSUE');
  });
});

describe('R3 issueCardForVisit', () => {
  it('vendor: card due back in 30 min; visit CHECKED_IN; audited', async () => {
    const d = makeDeps();
    const { visit } = await d.service.checkIn(
      { channel: 'KIOSK', declaredPurpose: 'DELIVERY', fullName: 'Courier' },
      kiosk,
    );
    await d.service.issueCardForVisit({ visitId: visit.id, cardCode: 'C-07' }, reception);
    expect(d.cards.issueCard).toHaveBeenCalledWith(
      { cardCode: 'C-07', visitId: visit.id, dueBackAt: at('10:30') },
      reception,
    );
    expect(d.visits[0]).toMatchObject({ status: 'CHECKED_IN', checkedInAt: now, expectedExitAt: at('10:30') });
    expect(d.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'VISIT_CHECKED_IN' }));
  });

  it('candidate: due back at the later of 7 h and last round end + 30 min', async () => {
    const d = makeDeps({ candidate: scheduledCand });
    const { visit } = await d.service.checkIn(
      { channel: 'KIOSK', declaredPurpose: 'INTERVIEW', qrToken: 'tok', fullName: 'Asha' },
      kiosk,
    );
    await d.service.issueCardForVisit({ visitId: visit.id, cardCode: 'C-01' }, reception);
    // 10:00 + 420 min = 17:00, later than last round end 15:30 + 30 min
    expect(d.cards.issueCard).toHaveBeenCalledWith(expect.objectContaining({ dueBackAt: at('17:00') }), reception);
    expect(d.interviews.markCheckedIn).toHaveBeenCalledWith('c1', expect.anything());
  });

  it('refuses when the decision is no longer ISSUE, unless overridden with a reason', async () => {
    const d = makeDeps({ inUse: 30 });
    const { visit } = await d.service.checkIn(
      { channel: 'KIOSK', declaredPurpose: 'DELIVERY', fullName: 'Courier' },
      kiosk,
    );
    await expect(
      d.service.issueCardForVisit({ visitId: visit.id, cardCode: 'C-07' }, reception),
    ).rejects.toBeInstanceOf(NotAllowedNowError);
    await d.service.issueCardForVisit(
      { visitId: visit.id, cardCode: 'C-07', override: true, reason: 'Urgent server delivery' },
      reception,
    );
    expect(d.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        details: expect.objectContaining({ override: true, reason: 'Urgent server delivery' }),
      }),
    );
  });
});

describe('R4 checkOut', () => {
  it('returns the card and closes the visit', async () => {
    const d = makeDeps();
    const { visit } = await d.service.checkIn(
      { channel: 'KIOSK', declaredPurpose: 'DELIVERY', fullName: 'Courier' },
      kiosk,
    );
    await d.service.issueCardForVisit({ visitId: visit.id, cardCode: 'C-07' }, reception);
    now = at('10:20');
    await d.service.checkOut({ cardCode: 'C-07' }, reception);
    expect(d.cards.returnCard).toHaveBeenCalledWith({ cardCode: 'C-07' }, reception);
    expect(d.visits[0]).toMatchObject({ status: 'CHECKED_OUT', checkedOutAt: at('10:20') });
    expect(d.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'VISIT_CHECKED_OUT' }));
  });
});

describe('R9 setExpectedExit', () => {
  it('moves both the visit exit time and the card due-back time', async () => {
    const d = makeDeps({ candidate: scheduledCand });
    const { visit } = await d.service.checkIn(
      { channel: 'KIOSK', declaredPurpose: 'INTERVIEW', qrToken: 'tok', fullName: 'Asha' },
      kiosk,
    );
    await d.service.issueCardForVisit({ visitId: visit.id, cardCode: 'C-01' }, reception);
    await d.service.setExpectedExit(visit.id, at('11:20'));
    expect(d.visits[0].expectedExitAt).toEqual(at('11:20'));
    expect(d.cards.setDueBack).toHaveBeenCalledWith(visit.id, at('11:20'));
  });
});

describe('R5 photo ID fallback', () => {
  it('moves a VERIFY visitor to ISSUE', async () => {
    const d = makeDeps();
    d.interviews.findScheduledCandidate.mockResolvedValue(scheduledCand as any);
    d.verification.verifyQr.mockResolvedValueOnce({ ok: false, reason: 'BAD_SIGNATURE' } as any);
    const { visit, decision } = await d.service.checkIn(
      { channel: 'KIOSK', declaredPurpose: 'INTERVIEW', qrToken: 'x', phone: '9876543210', fullName: 'Asha' },
      kiosk,
    );
    expect(decision.action).toBe('VERIFY');
    const after = await d.service.markPhotoIdVerified(visit.id, { idType: 'PAN', idLast4: '234F' }, reception);
    expect(after.decision.action).toBe('ISSUE');
    expect(d.visits[0].verificationMethod).toBe('PHOTO_ID');
  });
});

describe('R6 listQueue', () => {
  it('ranks candidates ahead of vendors who came earlier', async () => {
    const d = makeDeps();
    await d.service.checkIn({ channel: 'KIOSK', declaredPurpose: 'DELIVERY', fullName: 'Courier' }, kiosk);
    now = at('10:05');
    d.interviews.findScheduledCandidate.mockResolvedValue(scheduledCand as any);
    d.verification.verifyQr.mockResolvedValue({ ok: true, candidate: scheduledCand } as any);
    await d.service.checkIn(
      { channel: 'KIOSK', declaredPurpose: 'INTERVIEW', qrToken: 'tok', fullName: 'Asha' },
      kiosk,
    );
    const q = await d.service.listQueue();
    expect(q.map((x: any) => x.fullName)).toEqual(['Asha', 'Courier']);
  });
});

describe('R11 backfill', () => {
  it('rejects entries whose card overlaps another visit', async () => {
    const d = makeDeps();
    d.visitsRepo.findCardConflicts.mockResolvedValueOnce([{ row: 2, cardCode: 'C-03' }] as any);
    const entries = [
      { fullName: 'A', visitorType: 'VENDOR', cardCode: 'C-03', checkedInAt: at('09:00'), checkedOutAt: at('09:20') },
      { fullName: 'B', visitorType: 'VENDOR', cardCode: 'C-03', checkedInAt: at('09:10'), checkedOutAt: at('09:30') },
    ];
    await expect(d.service.backfill(entries, reception)).rejects.toBeInstanceOf(BackfillConflictError);
  });

  it('creates backfilled visits and audits them', async () => {
    const d = makeDeps();
    await d.service.backfill(
      [{ fullName: 'A', visitorType: 'VENDOR', cardCode: 'C-03', checkedInAt: at('09:00'), checkedOutAt: at('09:20') }],
      reception,
    );
    expect(d.visitsRepo.createBackfilled).toHaveBeenCalled();
    expect(d.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'VISIT_BACKFILLED' }));
  });
});

describe('R3 issueCardForVisit: candidate state', () => {
  it('checks the candidate before the card moves', async () => {
    const d = makeDeps({ candidate: scheduledCand });
    const { visit } = await d.service.checkIn(
      { channel: 'KIOSK', declaredPurpose: 'INTERVIEW', qrToken: 'tok', fullName: 'Asha' },
      kiosk,
    );
    (d.interviews as any).findCandidate = vi.fn(async () => ({ id: 'c1', status: 'CANCELLED' }));
    await expect(d.service.issueCardForVisit({ visitId: visit.id, cardCode: 'C-01' }, reception)).rejects.toThrow(
      /cancelled/,
    );
    expect(d.cards.issueCard).not.toHaveBeenCalled();
    expect(d.visits[0].status).toBe('WAITING');
  });

  it('a candidate the no-show job released while waiting still gets the card', async () => {
    const d = makeDeps({ candidate: scheduledCand });
    const { visit } = await d.service.checkIn(
      { channel: 'KIOSK', declaredPurpose: 'INTERVIEW', qrToken: 'tok', fullName: 'Asha' },
      kiosk,
    );
    (d.interviews as any).findCandidate = vi.fn(async () => ({ id: 'c1', status: 'NO_SHOW' }));
    await d.service.issueCardForVisit({ visitId: visit.id, cardCode: 'C-01' }, reception);
    expect(d.cards.issueCard).toHaveBeenCalled();
    expect(d.interviews.markCheckedIn).toHaveBeenCalledWith('c1', visit.id);
  });
});
