import { describe, it, expect } from 'vitest';
import { localDate, localDayBounds, localTime, tzOffsetMinutes, zonedToUtc } from './time';
import { normalisePhone } from './phone';

describe('time helpers', () => {
  it('converts IST wall time to UTC and back', () => {
    const d = zonedToUtc('2026-12-15', '10:00', 'Asia/Kolkata');
    expect(d.toISOString()).toBe('2026-12-15T04:30:00.000Z');
    expect(localTime(d, 'Asia/Kolkata')).toBe('10:00');
    expect(tzOffsetMinutes(d, 'Asia/Kolkata')).toBe(330);
  });

  it('handles DST zones', () => {
    expect(zonedToUtc('2026-07-01', '09:00', 'Europe/London').toISOString()).toBe('2026-07-01T08:00:00.000Z');
    expect(zonedToUtc('2026-12-01', '09:00', 'Europe/London').toISOString()).toBe('2026-12-01T09:00:00.000Z');
  });

  it('local date crosses midnight correctly', () => {
    expect(localDate(new Date('2026-12-14T19:00:00Z'), 'Asia/Kolkata')).toBe('2026-12-15');
  });

  it('local day bounds', () => {
    const b = localDayBounds(new Date('2026-12-15T05:00:00Z'), 'Asia/Kolkata');
    expect(b.start.toISOString()).toBe('2026-12-14T18:30:00.000Z');
    expect(b.end.toISOString()).toBe('2026-12-15T18:30:00.000Z');
  });
});

describe('normalisePhone', () => {
  it.each([
    ['+91 98765 43210', '919876543210'],
    ['9876543210', '919876543210'],
    ['09876543210', '919876543210'],
    ['123', null],
    ['x', null],
  ])('%s → %s', (input, out) => expect(normalisePhone(input)).toBe(out));
});
