import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTestStack } from '../../../test-db/harness';

// The 6-step candidate flow in docs/architecture/ARCHITECTURE.md ("Request flow"), through the real HTTP API
// and a real Postgres: import → invite → kiosk check-in → card issue → REJECT → check-out.

// 10:00 in Asia/Kolkata (the default timezone).
const stack = await createTestStack('2026-12-15T04:30:00Z');

const SHEET = [
  'candidate_id,full_name,phone,email,interview_date,round,start_time,end_time,panel',
  'CAND-1,Asha Rao,9876543210,asha@example.com,2026-12-15,LVL1,10:15,11:15,Panel A',
  'CAND-1,Asha Rao,9876543210,asha@example.com,2026-12-15,LVL2,11:30,12:30,Panel B',
  'CAND-1,Asha Rao,9876543210,asha@example.com,2026-12-15,HR,13:00,13:30,HR',
].join('\n');

beforeAll(async () => {
  await stack.reset();
  await stack.container.cards.registerCard({ code: 'C-01', label: 'Card 1' }, { id: null, role: 'ADMIN' });
});
afterAll(() => stack.prisma.$disconnect());

describe('R2/R3/R4/R6 candidate flow end to end (database)', () => {
  it('import → invite → kiosk → issue → REJECT → check-out keeps the card count right', async () => {
    const ta = await stack.userAgent('TA');
    const kiosk = await stack.userAgent('KIOSK');
    const reception = await stack.userAgent('RECEPTION');

    // 1. TA uploads the sheet.
    const imported = await ta.post('/api/imports').attach('file', Buffer.from(SHEET), 'schedule.csv');
    expect(imported.status, JSON.stringify(imported.body)).toBe(201);
    expect(imported.body).toMatchObject({ created: 1, errors: [] });

    // 2. The invite carries a signed QR token.
    const invites = await ta.get('/api/verification/invites?date=2026-12-15');
    expect(invites.status).toBe(200);
    const [, row] = invites.text.trim().split('\n');
    const token = row.split(',')[4];
    expect(token).toMatch(/^[\w-]+\.[\w-]+$/);

    // 3. The candidate scans it at the kiosk: a verified, scheduled candidate gets ISSUE.
    const checkIn = await kiosk.post('/api/visits/check-in').send({ declaredPurpose: 'INTERVIEW', qrToken: token });
    expect(checkIn.status, JSON.stringify(checkIn.body)).toBe(201);
    expect(checkIn.body.decision).toMatchObject({ action: 'ISSUE', priorityTier: 1 });
    const visitId: string = checkIn.body.visit.id;

    // 4. Reception sees them first in the queue and scans a card.
    const queue = await reception.get('/api/visits/queue');
    expect(queue.body.queue[0]).toMatchObject({ id: visitId, queuePosition: 1, decision: { action: 'ISSUE' } });
    const issued = await reception.post(`/api/visits/${visitId}/issue-card`).send({ cardCode: 'c-01' });
    expect(issued.status, JSON.stringify(issued.body)).toBe(200);
    expect((await reception.get('/api/allocation/pool')).body.state).toMatchObject({ totalCards: 1, inUse: 1 });

    // 5. The interviewer rejects at LVL1: reception is told the card is coming back.
    stack.clock.set('2026-12-15T05:50:00Z'); // 11:20 IST
    const today = await ta.get('/api/interviews/today');
    const lvl1 = today.body.candidates[0].rounds.find((r: { roundType: string }) => r.roundType === 'LVL1');
    const rejected = await ta.post(`/api/interviews/rounds/${lvl1.id}/result`).send({ result: 'REJECT' });
    expect(rejected.status, JSON.stringify(rejected.body)).toBe(200);
    const alerts = await reception.get('/api/notifications');
    expect(alerts.body.notifications.map((n: { type: string }) => n.type)).toContain('CARD_RETURN_EXPECTED');

    // 6. At the exit reception scans the card back.
    const out = await reception.post('/api/visits/check-out').send({ cardCode: 'C-01' });
    expect(out.status, JSON.stringify(out.body)).toBe(200);

    expect((await reception.get('/api/allocation/pool')).body.state).toMatchObject({
      inUse: 0,
      physicallyAvailable: 1,
    });
    const visit = await stack.prisma.visit.findUniqueOrThrow({ where: { id: visitId } });
    expect(visit.status).toBe('CHECKED_OUT');
    const candidate = await stack.prisma.candidate.findUniqueOrThrow({ where: { externalId: 'CAND-1' } });
    expect(candidate.status).toBe('REJECTED');
    const actions = (await stack.prisma.auditLog.findMany({ select: { action: true } })).map((a) => a.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'IMPORT_COMPLETED',
        'CANDIDATE_VERIFIED_QR',
        'CARD_ISSUED',
        'ROUND_RESULT_RECORDED',
        'CARD_RETURNED',
      ]),
    );
  });
});
