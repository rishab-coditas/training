// Defaults for every tunable parameter. See docs/product/OPEN-ASSUMPTIONS.md.

export interface Settings {
  otherVisitorBuffer: number;
  minOtherVisitorCards: number;
  holdBackWindowMinutes: number;
  showUpRate: number;
  noShowReleaseMinutes: number;
  rejectReturnMinutes: number;
  passRates: { LVL1: number; LVL2: number; MANAGERIAL: number };
  timeInsideIfLeavingAfterHours: { LVL1: number; LVL2: number; MANAGERIAL: number; HR: number };
  maxStayMinutes: { CANDIDATE: number; VENDOR: number; OTHER: number };
  officeHours: { start: string; end: string };
  bookingCapMode: 'WARN' | 'BLOCK';
  retentionDays: number;
  timezone: string;
  googleSheets: { enabled: boolean; spreadsheetId: string | null; range: string | null; syncIntervalMinutes: number };
  watchedFolder: { enabled: boolean; path: string | null };
}

export type SettingsKey = keyof Settings;

export const DEFAULT_SETTINGS: Settings = {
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
  googleSheets: { enabled: false, spreadsheetId: null, range: null, syncIntervalMinutes: 15 },
  watchedFolder: { enabled: false, path: null },
};

export const SETTINGS_KEYS = Object.keys(DEFAULT_SETTINGS) as SettingsKey[];
