import { describe, it, expect } from 'vitest';
import { fixedClock } from './clock';

describe('fixedClock', () => {
  it('stays put until advanced, and hands out copies', () => {
    const c = fixedClock(new Date('2026-12-15T10:00:00Z'));
    const t = c.now();
    t.setFullYear(2000);
    expect(c.now().toISOString()).toBe('2026-12-15T10:00:00.000Z');
    c.advanceMinutes(31);
    expect(c.now().toISOString()).toBe('2026-12-15T10:31:00.000Z');
  });
});
