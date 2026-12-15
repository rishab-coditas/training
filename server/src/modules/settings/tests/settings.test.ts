import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DEFAULT_SETTINGS } from '../settings.defaults';
import { createSettingsService, SettingsValidationError, toAllocationSettings } from '../settings.service';

function makeDeps(stored: Record<string, unknown> = {}, activeCardCount = 30) {
  const store = new Map(Object.entries(stored));
  const settingsRepo = {
    readAll: vi.fn(async () => Object.fromEntries(store)),
    upsertMany: vi.fn(async (entries: Record<string, unknown>) => {
      for (const [k, v] of Object.entries(entries)) store.set(k, v);
    }),
  };
  const audit = { record: vi.fn(async () => undefined) };
  const events = { emit: vi.fn() };
  const cards = { countActive: vi.fn(async () => activeCardCount) };
  const service = createSettingsService({ settingsRepo, audit, events, cards });
  return { service, settingsRepo, audit, events, store };
}

const admin = { id: 'a1', role: 'ADMIN' as const };

describe('defaults', () => {
  it('match docs/product/OPEN-ASSUMPTIONS.md', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      otherVisitorBuffer: 6,
      minOtherVisitorCards: 3,
      holdBackWindowMinutes: 60,
      showUpRate: 0.85,
      noShowReleaseMinutes: 30,
      rejectReturnMinutes: 15,
      passRates: { LVL1: 0.4, LVL2: 0.5, MANAGERIAL: 0.7 },
      timeInsideIfLeavingAfterHours: { LVL1: 1.75, LVL2: 3.5, MANAGERIAL: 5.25, HR: 6.5 },
      maxStayMinutes: { CANDIDATE: 420, VENDOR: 30, OTHER: 60 },
      officeHours: { start: '09:00', end: '19:00' },
      bookingCapMode: 'WARN',
      retentionDays: 90,
      timezone: 'Asia/Kolkata',
    });
    expect(DEFAULT_SETTINGS.googleSheets.enabled).toBe(false);
  });
});

describe('R1 getAll', () => {
  it('returns defaults when nothing is stored', async () => {
    const { service } = makeDeps();
    expect(await service.getAll()).toEqual(DEFAULT_SETTINGS);
  });

  it('deep-merges stored values over defaults', async () => {
    const { service } = makeDeps({ showUpRate: 0.9, passRates: { LVL1: 0.3 } });
    const all = await service.getAll();
    expect(all.showUpRate).toBe(0.9);
    expect(all.passRates).toEqual({ LVL1: 0.3, LVL2: 0.5, MANAGERIAL: 0.7 });
  });

  it('ignores unknown stored keys', async () => {
    const { service } = makeDeps({ legacyThing: 1 });
    expect(await service.getAll()).not.toHaveProperty('legacyThing');
  });

  it('caches: the second read does not hit the repository (R7)', async () => {
    const { service, settingsRepo } = makeDeps();
    await service.getAll();
    await service.getAll();
    expect(settingsRepo.readAll).toHaveBeenCalledTimes(1);
  });
});

describe('R3 update', () => {
  let d: ReturnType<typeof makeDeps>;
  beforeEach(() => (d = makeDeps()));

  it.each([
    [{ showUpRate: 1.2 }, 'showUpRate'],
    [{ otherVisitorBuffer: 30 }, 'otherVisitorBuffer'],
    [{ minOtherVisitorCards: 7 }, 'minOtherVisitorCards'],
    [{ passRates: { LVL1: -0.1 } }, 'passRates.LVL1'],
    [{ officeHours: { start: '19:00', end: '09:00' } }, 'officeHours'],
    [{ timeInsideIfLeavingAfterHours: { LVL2: 1 } }, 'timeInsideIfLeavingAfterHours'],
    [{ bookingCapMode: 'MAYBE' }, 'bookingCapMode'],
    [{ googleSheets: { enabled: true } }, 'googleSheets'],
    [{ timezone: 'Mars/Olympus' }, 'timezone'],
  ])('rejects %j (field %s)', async (patch, field) => {
    const err = await d.service.update(patch as any, admin).catch((e) => e);
    expect(err).toBeInstanceOf(SettingsValidationError);
    expect(err.fields.join(',')).toContain(field);
    expect(d.settingsRepo.upsertMany).not.toHaveBeenCalled();
  });

  it('writes only the changed keys, audits each change and emits an event', async () => {
    await d.service.update({ showUpRate: 0.9, holdBackWindowMinutes: 60 }, admin);
    expect(d.settingsRepo.upsertMany).toHaveBeenCalledWith({ showUpRate: 0.9 });
    expect(d.audit.record).toHaveBeenCalledTimes(1);
    expect(d.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SETTINGS_UPDATED',
        actor: admin,
        details: { key: 'showUpRate', from: 0.85, to: 0.9 },
      }),
    );
    expect(d.events.emit).toHaveBeenCalledWith('settings.changed', expect.anything());
  });

  it('drops the cache after an update (R7)', async () => {
    await d.service.getAll();
    await d.service.update({ showUpRate: 0.9 }, admin);
    expect((await d.service.getAll()).showUpRate).toBe(0.9);
  });
});

describe('R5 toAllocationSettings', () => {
  it('maps to the allocation engine shape', () => {
    const a = toAllocationSettings(DEFAULT_SETTINGS);
    expect(a).toEqual({
      otherVisitorBuffer: 6,
      minOtherVisitorCards: 3,
      holdBackWindowMinutes: 60,
      showUpRate: 0.85,
      noShowReleaseMinutes: 30,
      rejectReturnMinutes: 15,
      passRates: DEFAULT_SETTINGS.passRates,
      timeInsideIfLeavingAfterHours: DEFAULT_SETTINGS.timeInsideIfLeavingAfterHours,
      bookingCapMode: 'WARN',
    });
  });
});
