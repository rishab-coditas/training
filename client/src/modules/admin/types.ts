import type { CreateUserBody, UpdateUserBody } from '@vr/shared';

// Shapes the admin screens work with. Enum-like fields are `string` on input (JSON from the API).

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
  bookingCapMode: string;
  retentionDays: number;
  timezone: string;
  googleSheets: { enabled: boolean; spreadsheetId: string | null; range: string | null; syncIntervalMinutes: number };
  watchedFolder: { enabled: boolean; path: string | null };
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
}

/** `POST /api/auth/users`, from the shared request contract. */
export type NewUserInput = CreateUserBody;

/** `PATCH /api/auth/users/:id`, from the shared request contract. */
export type UserPatch = Pick<UpdateUserBody, 'role' | 'active' | 'password'>;

export interface CardRow {
  code: string;
  status: string;
  label?: string | null;
  holder: { name: string; since: string } | null;
}

export interface CardCounts {
  total: number;
  available: number;
  issued: number;
  lost: number;
  retired: number;
}

export interface AuditFilters {
  from?: string;
  to?: string;
  actorId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  page: number;
  pageSize: number;
}

export interface AuditEntry {
  id: string;
  createdAt: string;
  action: string;
  actorId?: string | null;
  actorRole?: string | null;
  actor?: { id: string | null; role: string } | null;
  entityType?: string | null;
  entityId?: string | null;
  details?: unknown;
}

export interface AuditPage {
  items: AuditEntry[];
  total: number;
}

export interface JobStatusEntry {
  job: string;
  lastRunAt: string | null;
  nextRunAt: string | null;
  lastResult?: { ok: boolean; skipped?: string; counts?: Record<string, number> } | null;
  error?: string | null;
}
