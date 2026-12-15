import { isDeepStrictEqual } from 'node:util';
import { AppError } from '../../lib/errors';
import type { Actor } from '../../lib/types';
import type { AuditRecorder } from '../audit/audit.types';
import type { AllocationSettings } from '../allocation/allocation.types';
import { DEFAULT_SETTINGS, SETTINGS_KEYS, type Settings, type SettingsKey } from './settings.defaults';
import { settingsSchema } from './settings.schema';

export class SettingsValidationError extends AppError {
  constructor(public readonly problems: { field: string; message: string }[]) {
    super(
      422,
      'VALIDATION',
      'Some settings are invalid',
      problems.map((p) => p.field),
    );
  }
}

export interface SettingsRepo {
  readAll(): Promise<Record<string, unknown>>;
  upsertMany(entries: Partial<Record<SettingsKey, unknown>>): Promise<void>;
}

export interface SettingsEvents {
  emit(event: 'settings.changed', payload: unknown): void;
  on?(event: 'settings.changed', fn: (payload: unknown) => void): void;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function mergeValue(base: unknown, over: unknown): unknown {
  if (isPlainObject(base) && isPlainObject(over)) {
    const out: Record<string, unknown> = { ...base };
    for (const [k, v] of Object.entries(over)) out[k] = mergeValue(base[k], v);
    return out;
  }
  return over === undefined ? base : over;
}

function merge(base: Settings, over: Record<string, unknown>): Settings {
  const out = { ...base } as Record<string, unknown>;
  for (const key of SETTINGS_KEYS) {
    if (key in over) out[key] = mergeValue(base[key], over[key]);
  }
  return out as unknown as Settings;
}

export function toAllocationSettings(s: Settings): AllocationSettings {
  return {
    otherVisitorBuffer: s.otherVisitorBuffer,
    minOtherVisitorCards: s.minOtherVisitorCards,
    holdBackWindowMinutes: s.holdBackWindowMinutes,
    showUpRate: s.showUpRate,
    noShowReleaseMinutes: s.noShowReleaseMinutes,
    rejectReturnMinutes: s.rejectReturnMinutes,
    passRates: s.passRates,
    timeInsideIfLeavingAfterHours: s.timeInsideIfLeavingAfterHours,
    bookingCapMode: s.bookingCapMode,
  };
}

export function createSettingsService(deps: {
  settingsRepo: SettingsRepo;
  audit: AuditRecorder;
  events: SettingsEvents;
  cards: { countActive(): Promise<number> };
}) {
  const { settingsRepo, audit, events, cards } = deps;
  let cache: Settings | null = null;

  async function getAll(): Promise<Settings> {
    if (!cache) cache = merge(DEFAULT_SETTINGS, await settingsRepo.readAll());
    return cache;
  }

  async function get<K extends SettingsKey>(key: K): Promise<Settings[K]> {
    return (await getAll())[key];
  }

  async function update(patch: Record<string, unknown>, actor: Actor): Promise<Settings> {
    const current = await getAll();
    const unknownKeys = Object.keys(patch).filter((k) => !SETTINGS_KEYS.includes(k as SettingsKey));
    const next = merge(current, patch);

    const problems: { field: string; message: string }[] = unknownKeys.map((k) => ({
      field: k,
      message: 'unknown setting',
    }));
    const parsed = settingsSchema.safeParse(next);
    if (!parsed.success) {
      for (const i of parsed.error.issues) problems.push({ field: i.path.join('.'), message: i.message });
    }
    const activeCards = await cards.countActive();
    if (typeof next.otherVisitorBuffer === 'number' && next.otherVisitorBuffer >= activeCards) {
      problems.push({ field: 'otherVisitorBuffer', message: `must be less than the ${activeCards} active cards` });
    }
    if (problems.length > 0) throw new SettingsValidationError(problems);

    const changed: Partial<Record<SettingsKey, unknown>> = {};
    for (const key of SETTINGS_KEYS) {
      if (!isDeepStrictEqual(current[key], next[key])) changed[key] = next[key];
    }
    if (Object.keys(changed).length === 0) return current;

    await settingsRepo.upsertMany(changed); // who changed what is in the audit log
    for (const [key, to] of Object.entries(changed)) {
      await audit.record({
        actor,
        action: 'SETTINGS_UPDATED',
        entityType: 'Setting',
        entityId: key,
        details: { key, from: current[key as SettingsKey], to },
      });
    }
    cache = null;
    events.emit('settings.changed', { keys: Object.keys(changed) });
    return getAll();
  }

  function on(event: 'settings.changed', fn: (payload: unknown) => void) {
    events.on?.(event, fn);
  }

  /** Drop the cache (another process changed settings). */
  function invalidate() {
    cache = null;
  }

  return { getAll, get, update, on, invalidate };
}

export type SettingsService = ReturnType<typeof createSettingsService>;
