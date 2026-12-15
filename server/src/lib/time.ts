// Timezone helpers using Intl only (no dependency). Times are stored in UTC and
// interpreted in settings.timezone (default Asia/Kolkata).

function partsIn(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
  };
}

/** Minutes the zone is ahead of UTC at that instant (IST = 330). */
export function tzOffsetMinutes(date: Date, timeZone: string): number {
  const p = partsIn(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60_000);
}

/** "2026-12-15" + "10:00" in Asia/Kolkata → 2026-12-15T04:30:00Z. */
export function zonedToUtc(ymd: string, hhmm: string, timeZone: string): Date {
  const [y, mo, d] = ymd.split('-').map(Number) as [number, number, number];
  const [h, mi] = hhmm.split(':').map(Number) as [number, number];
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let result = guess - tzOffsetMinutes(new Date(guess), timeZone) * 60_000;
  // Second pass handles DST transitions in zones that have them.
  result = guess - tzOffsetMinutes(new Date(result), timeZone) * 60_000;
  return new Date(result);
}

/** Local calendar date "YYYY-MM-DD" of an instant. */
export function localDate(date: Date, timeZone: string): string {
  const p = partsIn(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Local "HH:mm" of an instant. */
export function localTime(date: Date, timeZone: string): string {
  const p = partsIn(date, timeZone);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

/** UTC instants bounding the local day that contains `date`. */
export function localDayBounds(date: Date, timeZone: string): { start: Date; end: Date } {
  const ymd = localDate(date, timeZone);
  const start = zonedToUtc(ymd, '00:00', timeZone);
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const nextDay = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  const end = zonedToUtc(nextDay, '00:00', timeZone);
  return { start, end };
}

/** A local date as the Date Prisma stores in a @db.Date column (UTC midnight). */
export const dateOnly = (ymd: string) => new Date(`${ymd}T00:00:00.000Z`);
