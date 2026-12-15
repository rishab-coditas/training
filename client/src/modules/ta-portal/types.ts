import type { RoundType } from '@vr/shared';
// Shapes the TA portal works with. Enum-like fields are typed as `string` on input
// (the API sends JSON) and narrowed where they matter.

export interface ImportRowError {
  row: number;
  field: string;
  message: string;
}

export interface ImportRowWarning {
  row: number;
  message: string;
}

export interface ImportResultData {
  batchId?: string;
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
  errors: ImportRowError[];
  warnings: ImportRowWarning[];
}

export interface ScheduleRound {
  id: string;
  roundType: string;
  result: string;
  scheduledStart: string;
  scheduledEnd?: string;
  panel?: string | null;
}

export interface ScheduleCandidate {
  id: string;
  fullName: string;
  status: string;
  rounds: ScheduleRound[];
  phoneLast4?: string;
  createdAt?: string;
}

export interface PendingWalkIn {
  id: string;
  fullName: string;
  phoneLast4: string;
  waitingMinutes: number;
}

export interface WalkInRoundInput {
  roundType: RoundType;
  scheduledStart: string;
  scheduledEnd: string;
  panel?: string;
}

export interface CapacityInfo {
  expectedStayHours: number;
  maxCandidateSlotsPerHour: number;
  candidateBudget?: number;
}

export interface BookingCheckResult {
  level: string;
  peakExpected: number;
  peakAt: string;
  candidateBudget: number;
}

export interface OccupancyPoint {
  /** ISO time of the start of the hour. */
  at: string;
  expected: number;
}
