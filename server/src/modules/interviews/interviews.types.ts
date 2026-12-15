import type { CandidateStatus, RoundResult, RoundType } from '@vr/shared';
import { AppError, ForbiddenError } from '../../lib/errors';

export { ForbiddenError };

export class InvalidStateError extends AppError {
  constructor(message: string) {
    super(409, 'INVALID_STATE', message);
  }
}

export interface CandidateRow {
  id: string;
  externalId: string;
  fullName?: string;
  phone: string;
  email?: string | null;
  interviewDate?: Date;
  status: CandidateStatus;
  visitId: string | null;
}

export interface RoundRow {
  id: string;
  candidateId: string;
  roundType: RoundType;
  scheduledStart: Date;
  scheduledEnd: Date;
  panel: string | null;
  result: RoundResult;
  resultBy?: string | null;
  resultAt?: Date | null;
  note?: string | null;
}

export interface NewRound {
  /** Checked against ROUND_TYPES by approveWalkIn. */
  roundType: RoundType | string;
  scheduledStart: Date;
  scheduledEnd: Date;
  panel?: string | null;
}

export interface CurrentRoundView {
  type: RoundType;
  scheduledStart: Date;
  scheduledEnd: Date;
  result: RoundResult;
  resultAt: Date | null;
}

export interface UpcomingView {
  candidateId: string;
  firstRoundStart: Date;
  checkedIn: boolean;
}

/** Minutes after a recorded PASS/REJECT during which TA or an admin may still change it. */
export const EDIT_WINDOW_MINUTES = 30;
