/** Injected everywhere instead of calling `new Date()` directly, so time-based rules can be tested. */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

/** A clock for tests: starts at `start` and only moves when told to. */
export function fixedClock(start: Date) {
  let current = new Date(start);
  return {
    now: () => new Date(current),
    set: (d: Date) => {
      current = new Date(d);
    },
    advanceMinutes: (min: number) => {
      current = new Date(current.getTime() + min * 60_000);
    },
  };
}
