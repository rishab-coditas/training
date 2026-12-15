import { z } from 'zod';

const rate = z.number().min(0).max(1);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'must be HH:mm');

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Validates a complete (merged) settings object. Cross-field rules that need the card count live in the service. */
export const settingsSchema = z
  .object({
    otherVisitorBuffer: z.number().int().min(0),
    minOtherVisitorCards: z.number().int().min(0),
    holdBackWindowMinutes: z.number().int().min(0).max(240),
    showUpRate: rate,
    noShowReleaseMinutes: z.number().int().min(5).max(180),
    rejectReturnMinutes: z.number().int().min(1).max(120),
    passRates: z.object({ LVL1: rate, LVL2: rate, MANAGERIAL: rate }).strict(),
    timeInsideIfLeavingAfterHours: z
      .object({
        LVL1: z.number().positive(),
        LVL2: z.number().positive(),
        MANAGERIAL: z.number().positive(),
        HR: z.number().positive(),
      })
      .strict()
      .refine((t) => t.LVL1 < t.LVL2 && t.LVL2 < t.MANAGERIAL && t.MANAGERIAL < t.HR, {
        message: 'must increase from LVL1 to HR',
      }),
    maxStayMinutes: z
      .object({
        CANDIDATE: z.number().int().positive(),
        VENDOR: z.number().int().positive(),
        OTHER: z.number().int().positive(),
      })
      .strict(),
    officeHours: z
      .object({ start: hhmm, end: hhmm })
      .strict()
      .refine((o) => o.start < o.end, { message: 'start must be before end' }),
    bookingCapMode: z.enum(['WARN', 'BLOCK']),
    retentionDays: z.number().int().min(7).max(3650),
    timezone: z.string().refine(isValidTimeZone, { message: 'unknown time zone' }),
    googleSheets: z
      .object({
        enabled: z.boolean(),
        spreadsheetId: z.string().min(1).nullable(),
        range: z.string().min(1).nullable(),
        syncIntervalMinutes: z.number().int().min(1).max(1440),
      })
      .strict()
      .refine((g) => !g.enabled || (g.spreadsheetId !== null && g.range !== null), {
        message: 'spreadsheetId and range are required when enabled',
      }),
    watchedFolder: z
      .object({ enabled: z.boolean(), path: z.string().min(1).nullable() })
      .strict()
      .refine((w) => !w.enabled || w.path !== null, { message: 'path is required when enabled' }),
  })
  .strict()
  .refine((s) => s.minOtherVisitorCards <= s.otherVisitorBuffer, {
    message: 'cannot be more than the buffer',
    path: ['minOtherVisitorCards'],
  });
