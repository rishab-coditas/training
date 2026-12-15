// Domain vocabulary shared by server and client.
// Kept as `as const` arrays so both runtime checks (zod enums, selects) and types come from one list.

export const ROLES = ['ADMIN', 'RECEPTION', 'TA', 'INTERVIEWER', 'KIOSK'] as const;
export type Role = (typeof ROLES)[number];

export const VISITOR_TYPES = ['CANDIDATE', 'VENDOR', 'OTHER'] as const;
export type VisitorType = (typeof VISITOR_TYPES)[number];

export const ROUND_TYPES = ['LVL1', 'LVL2', 'MANAGERIAL', 'HR'] as const;
export type RoundType = (typeof ROUND_TYPES)[number];

export const ROUND_RESULTS = ['PENDING', 'PASS', 'REJECT', 'HOLD', 'CANCELLED'] as const;
export type RoundResult = (typeof ROUND_RESULTS)[number];

export const CANDIDATE_STATUSES = [
  'SCHEDULED',
  'WALK_IN_PENDING',
  'WALK_IN_APPROVED',
  'CHECKED_IN',
  'REJECTED',
  'COMPLETED',
  'NO_SHOW',
  'CANCELLED',
] as const;
export type CandidateStatus = (typeof CANDIDATE_STATUSES)[number];

export const VISIT_STATUSES = ['WAITING', 'CHECKED_IN', 'CHECKED_OUT', 'DENIED'] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export const CARD_STATUSES = ['AVAILABLE', 'ISSUED', 'LOST', 'RETIRED'] as const;
export type CardStatus = (typeof CARD_STATUSES)[number];

/** What the allocation engine decides for a card request. */
export const DECISION_ACTIONS = ['ISSUE', 'WAIT', 'VERIFY', 'AWAIT_APPROVAL'] as const;
export type DecisionAction = (typeof DECISION_ACTIONS)[number];

/** Request kinds the allocation engine ranks, mapped to priority tiers 1–4. */
export const REQUEST_KINDS = ['SCHEDULED_CANDIDATE', 'WALK_IN_APPROVED', 'VENDOR', 'OTHER', 'WALK_IN_PENDING'] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];
export type PriorityTier = 1 | 2 | 3 | 4;

/** Error body every API error response uses. See docs/architecture/ARCHITECTURE.md "HTTP error contract". */
export interface ApiErrorBody {
  error: { code: string; message: string; fields?: string[] };
}
