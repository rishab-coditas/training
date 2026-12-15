import { describe, it, expect, vi } from 'vitest';
import { createAuditService } from '../audit.service';
import { redact } from '../audit.redact';

const NOW = new Date('2026-12-15T10:00:00Z');

function makeDeps() {
  const auditRepo = {
    insert: vi.fn(async (row: unknown, _tx?: unknown) => ({ id: 'a1', ...(row as object) })),
    find: vi.fn(async () => ({ items: [], total: 0 })),
    anonymiseOlderThan: vi.fn(async () => 7),
  };
  const service = createAuditService({ auditRepo, clock: { now: () => NOW } });
  return { service, auditRepo };
}

describe('R2 redact', () => {
  it('masks phone to the last 4 digits and email to the first letter plus domain', () => {
    expect(redact({ phone: '+91 98765 43210', email: 'riya.sharma@example.com' })).toEqual({
      phone: '******3210',
      email: 'r***@example.com',
    });
  });

  it('removes passwords and tokens', () => {
    expect(redact({ password: 'x', token: 'abc' })).toEqual({ password: '[REDACTED]', token: '[REDACTED]' });
  });

  it('works at any depth and ignores key case', () => {
    expect(redact({ visitor: { Phone: '9876543210', name: 'Riya' } })).toEqual({
      visitor: { Phone: '******3210', name: 'Riya' },
    });
  });

  it('does not change its input', () => {
    const input = { phone: '9876543210' };
    redact(input);
    expect(input.phone).toBe('9876543210');
  });
});

describe('record', () => {
  it('stores a redacted row with the clock time (R1/R2)', async () => {
    const { service, auditRepo } = makeDeps();
    await service.record({
      actor: { id: 'u1', role: 'RECEPTION' },
      action: 'CARD_ISSUED',
      entityType: 'Card',
      entityId: 'C-07',
      details: { visitId: 'v1', phone: '9876543210' },
    });
    expect(auditRepo.insert).toHaveBeenCalledWith(
      {
        actorUserId: 'u1',
        actorRole: 'RECEPTION',
        action: 'CARD_ISSUED',
        entityType: 'Card',
        entityId: 'C-07',
        details: { visitId: 'v1', phone: '******3210' },
        createdAt: NOW,
      },
      undefined,
    );
  });

  it('records SYSTEM actions with a null user (R1)', async () => {
    const { service, auditRepo } = makeDeps();
    await service.record({
      actor: { id: null, role: 'SYSTEM' },
      action: 'NO_SHOW_MARKED',
      entityType: 'Candidate',
      entityId: 'c1',
      details: {},
    });
    expect(auditRepo.insert.mock.calls[0][0]).toMatchObject({ actorUserId: null, actorRole: 'SYSTEM' });
  });

  it('passes the transaction through and fails if the insert fails (R6)', async () => {
    const { service, auditRepo } = makeDeps();
    const tx = { id: 'tx' };
    auditRepo.insert.mockRejectedValueOnce(new Error('db down'));
    await expect(
      service.record(
        {
          actor: { id: 'u1', role: 'RECEPTION' },
          action: 'CARD_ISSUED',
          entityType: 'Card',
          entityId: 'C-1',
          details: {},
        },
        tx,
      ),
    ).rejects.toThrow('db down');
    expect(auditRepo.insert.mock.calls[0][1]).toBe(tx);
  });

  it('exposes no update or delete (R3)', () => {
    const { service } = makeDeps();
    expect(Object.keys(service).sort()).toEqual(['anonymiseOlderThan', 'query', 'record']);
  });
});

describe('R4 query', () => {
  it('caps the page size at 200', async () => {
    const { service, auditRepo } = makeDeps();
    await service.query({ page: 1, pageSize: 5000 });
    expect(auditRepo.find).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 200 }));
  });
});

describe('R5 anonymiseOlderThan', () => {
  it('delegates to the repository and returns the count', async () => {
    const { service, auditRepo } = makeDeps();
    const cutoff = new Date('2026-09-16T00:00:00Z');
    expect(await service.anonymiseOlderThan(cutoff)).toBe(7);
    expect(auditRepo.anonymiseOlderThan).toHaveBeenCalledWith(cutoff);
  });
});
