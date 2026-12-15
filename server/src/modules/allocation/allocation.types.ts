import type { DecisionAction, PriorityTier, RequestKind, RoundType } from '@vr/shared';

export type { DecisionAction, PriorityTier, RequestKind, RoundType };

/** Allocation-relevant results. CANCELLED never reaches the engine (interviews skips it). */
export type EngineRoundResult = 'PENDING' | 'PASS' | 'REJECT' | 'HOLD';

export interface AllocationSettings {
  otherVisitorBuffer: number;
  minOtherVisitorCards: number;
  holdBackWindowMinutes: number;
  showUpRate: number;
  noShowReleaseMinutes: number;
  rejectReturnMinutes: number;
  passRates: { LVL1: number; LVL2: number; MANAGERIAL: number };
  timeInsideIfLeavingAfterHours: Record<RoundType, number>;
  bookingCapMode: 'WARN' | 'BLOCK';
}

export interface UpcomingCandidate {
  candidateId: string;
  firstRoundStart: Date;
  checkedIn: boolean;
}

export interface CurrentRound {
  type: RoundType;
  scheduledEnd: Date;
  result: EngineRoundResult;
  resultAt?: Date;
}

export interface InsideVisitor {
  visitId: string;
  visitorType: 'CANDIDATE' | 'VENDOR' | 'OTHER';
  checkedInAt: Date;
  expectedExitAt: Date;
  currentRound?: CurrentRound;
}

export interface PoolSnapshot {
  totalCards: number;
  inUse: number;
  upcoming: UpcomingCandidate[];
  inside: InsideVisitor[];
}

export interface PoolState {
  totalCards: number;
  inUse: number;
  physicallyAvailable: number;
  reservedRaw: number;
  reserved: number;
  freeForOthers: number;
}

export interface CardRequest {
  kind: RequestKind;
  verified: boolean;
}

export interface Decision {
  action: DecisionAction;
  priorityTier: PriorityTier;
  reason: string;
}

export interface Waiting {
  visitId: string;
  priorityTier: PriorityTier;
  arrivedAt: Date;
}

export type BookingLevel = 'OK' | 'WARN' | 'BLOCK';

export interface BookingCheck {
  level: BookingLevel;
  peakExpected: number;
  peakAt: Date;
  candidateBudget: number;
}
