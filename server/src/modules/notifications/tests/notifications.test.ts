import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { EventEmitter } from 'node:events';
import { createNotificationsService } from '../notifications.service';
import { createSseBroadcaster } from '../sse.broadcaster';
import type { Broadcaster } from '../notifications.types';

let now = new Date('2026-12-15T10:00:00Z');
const clock = { now: () => now };
const advance = (min: number) => (now = new Date(now.getTime() + min * 60_000));

function makeRepo() {
  const rows: any[] = [];
  return {
    rows,
    insert: vi.fn(async (n: any) => {
      const row = { id: `n${rows.length + 1}`, acknowledgedAt: null, acknowledgedBy: null, ...n };
      rows.push(row);
      return row;
    }),
    findRecentOpen: vi.fn(
      async (type: string, entityKey: string, since: Date) =>
        rows.find((r) => r.type === type && r.entityKey === entityKey && !r.acknowledgedAt && r.createdAt >= since) ??
        null,
    ),
    findById: vi.fn(async (id: string) => rows.find((r) => r.id === id) ?? null),
    acknowledge: vi.fn(async (id: string, by: string, at: Date) => {
      const r = rows.find((x) => x.id === id);
      r.acknowledgedBy = by;
      r.acknowledgedAt = at;
      return r;
    }),
    listOpenForRole: vi.fn(async () => []),
  };
}

describe('notifications service', () => {
  let repo: ReturnType<typeof makeRepo>;
  let broadcaster: { publish: Mock<Broadcaster['publish']> };
  let service: ReturnType<typeof createNotificationsService>;

  beforeEach(() => {
    now = new Date('2026-12-15T10:00:00Z');
    repo = makeRepo();
    broadcaster = { publish: vi.fn<Broadcaster['publish']>() };
    service = createNotificationsService({ notificationsRepo: repo, broadcaster, clock });
  });

  it('stores and publishes to the audience (R1)', async () => {
    const n = await service.notify({
      type: 'CARD_OVERDUE',
      audienceRoles: ['RECEPTION'],
      entityKey: 'card:C-07',
      payload: { card: 'C-07' },
    });
    expect(n.id).toBe('n1');
    expect(broadcaster.publish).toHaveBeenCalledWith(expect.objectContaining({ type: 'CARD_OVERDUE' }), ['RECEPTION']);
  });

  it('dedupes the same type and entity within 10 minutes (R2)', async () => {
    const args = { type: 'CARD_OVERDUE', audienceRoles: ['RECEPTION'], entityKey: 'card:C-07', payload: {} } as const;
    await service.notify(args);
    advance(5);
    const second = await service.notify(args);
    expect(repo.insert).toHaveBeenCalledTimes(1);
    expect(broadcaster.publish).toHaveBeenCalledTimes(1);
    expect(second.id).toBe('n1');
  });

  it('notifies again after 10 minutes, or after acknowledgement (R2)', async () => {
    const args = { type: 'CARD_OVERDUE', audienceRoles: ['RECEPTION'], entityKey: 'card:C-07', payload: {} } as const;
    await service.notify(args);
    advance(11);
    await service.notify(args);
    expect(repo.insert).toHaveBeenCalledTimes(2);

    await service.acknowledge('n2', { id: 'u1', role: 'RECEPTION' });
    await service.notify(args);
    expect(repo.insert).toHaveBeenCalledTimes(3);
  });

  it('acknowledge does nothing the second time and publishes NOTIFICATION_ACKED once (R3)', async () => {
    await service.notify({ type: 'CARD_OVERDUE', audienceRoles: ['RECEPTION'], entityKey: 'k', payload: {} });
    await service.acknowledge('n1', { id: 'u1', role: 'RECEPTION' });
    await service.acknowledge('n1', { id: 'u2', role: 'RECEPTION' });
    expect(repo.acknowledge).toHaveBeenCalledTimes(1);
    const acks = broadcaster.publish.mock.calls.filter(([e]) => e.type === 'NOTIFICATION_ACKED');
    expect(acks).toHaveLength(1);
  });

  it('rejects payloads holding a full phone number or email (R8)', async () => {
    await expect(
      service.notify({
        type: 'WALK_IN_APPROVAL_NEEDED',
        audienceRoles: ['TA'],
        entityKey: 'c1',
        payload: { phone: '9876543210' },
      }),
    ).rejects.toThrow(/personal data/i);
  });

  it.each(['9876543210', '+91 98765 43210', '98765-43210', 'call 9876543210 now', 'a@example.com'])(
    'rejects a phone number or email inside a value (R8): %s',
    async (value) => {
      await expect(
        service.notify({
          type: 'CARD_OVERDUE',
          audienceRoles: ['RECEPTION'],
          entityKey: 'k',
          payload: { note: value },
        }),
      ).rejects.toThrow(/personal data/i);
    },
  );

  // Regression: hyphens used to be stripped first, so ~9% of random UUIDs looked like a phone number.
  it.each([
    '12345678-1234-1234-1234-123456789012',
    '00000000-0000-4000-8000-000000000000',
    'WALKIN-20261215-10',
    'card:C-01',
  ])('accepts an ID that merely contains digits (R8): %s', async (value) => {
    await expect(
      service.notify({
        type: 'CARD_OVERDUE',
        audienceRoles: ['RECEPTION'],
        entityKey: value,
        payload: { visitId: value },
      }),
    ).resolves.toBeDefined();
  });

  it('publishLive does not store anything (R5)', () => {
    service.publishLive({ type: 'POOL_STATE_CHANGED', data: { freeForOthers: 3 } }, ['RECEPTION']);
    expect(repo.insert).not.toHaveBeenCalled();
    expect(broadcaster.publish).toHaveBeenCalled();
  });
});

describe('R6 SSE broadcaster', () => {
  const fakeRes = () => {
    const res: any = new EventEmitter();
    res.writeHead = vi.fn();
    res.setHeader = vi.fn();
    res.flushHeaders = vi.fn();
    res.write = vi.fn();
    return res;
  };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('sets SSE headers and sends heartbeats every 25 s', () => {
    const b = createSseBroadcaster();
    const res = fakeRes();
    b.subscribe(res, { id: 'u1', role: 'RECEPTION' });
    const headers = JSON.stringify([res.writeHead.mock.calls, res.setHeader.mock.calls]);
    expect(headers).toContain('text/event-stream');
    vi.advanceTimersByTime(25_000);
    expect(res.write).toHaveBeenCalledWith(': ping\n\n');
  });

  it('sends only to matching roles; ADMIN gets everything', () => {
    const b = createSseBroadcaster();
    const reception = fakeRes();
    const ta = fakeRes();
    const admin = fakeRes();
    b.subscribe(reception, { id: 'u1', role: 'RECEPTION' });
    b.subscribe(ta, { id: 'u2', role: 'TA' });
    b.subscribe(admin, { id: 'u3', role: 'ADMIN' });
    b.publish({ type: 'CARD_OVERDUE', data: { card: 'C-07' } }, ['RECEPTION']);
    expect(reception.write).toHaveBeenCalledWith('event: CARD_OVERDUE\ndata: {"card":"C-07"}\n\n');
    expect(admin.write).toHaveBeenCalledWith(expect.stringContaining('CARD_OVERDUE'));
    expect(ta.write).not.toHaveBeenCalledWith(expect.stringContaining('CARD_OVERDUE'));
  });

  it('removes the subscriber on close', () => {
    const b = createSseBroadcaster();
    const res = fakeRes();
    b.subscribe(res, { id: 'u1', role: 'RECEPTION' });
    res.emit('close');
    expect(b.subscriberCount()).toBe(0);
  });
});
