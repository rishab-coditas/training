import type { PriorityTier, RequestKind, VisitorType, VisitStatus } from '@vr/shared';
import { AppError } from '../../lib/errors';
import type { Decision } from '../allocation/allocation.types';

export type DeclaredPurpose = 'INTERVIEW' | 'DELIVERY' | 'VENDOR_WORK' | 'OTHER';
export type VerificationMethod = 'QR' | 'PHOTO_ID' | 'NONE';
export type Channel = 'KIOSK' | 'RECEPTION';

export interface Classification {
  visitorType: VisitorType;
  kind: RequestKind;
  candidateId?: string;
}

export interface VisitRow {
  id: string;
  visitorType: VisitorType;
  candidateId: string | null;
  fullName: string;
  phone: string | null;
  company: string | null;
  purpose: string | null;
  hostName: string | null;
  channel: Channel;
  priorityTier: PriorityTier;
  verificationMethod: VerificationMethod;
  status: VisitStatus;
  arrivedAt: Date;
  checkedInAt: Date | null;
  checkedOutAt: Date | null;
  expectedExitAt: Date | null;
  leftWithoutResult?: boolean;
  backfilled?: boolean;
  createdBy?: string | null;
}

export interface CheckInInput {
  channel: Channel;
  declaredPurpose: DeclaredPurpose;
  /** Optional when a QR or phone match finds the candidate on the sheet. */
  fullName?: string;
  qrToken?: string;
  phone?: string;
  email?: string;
  company?: string;
  purpose?: string;
  hostName?: string;
  position?: string;
}

export interface CheckInResult {
  visit: VisitRow;
  decision: Decision;
  queuePosition: number | null;
  waitEstimateMinutes: number | null;
}

export interface BackfillEntry {
  fullName: string;
  phone?: string | null;
  visitorType: VisitorType;
  cardCode: string;
  checkedInAt: Date;
  checkedOutAt?: Date | null;
}

export class DuplicateVisitError extends AppError {
  constructor() {
    super(409, 'DUPLICATE_VISIT', 'This candidate is already checked in or waiting');
  }
}

export class NotAllowedNowError extends AppError {
  constructor(reason: string) {
    super(409, 'NOT_ALLOWED_NOW', reason);
  }
}

export class VisitStateError extends AppError {
  constructor(message: string) {
    super(409, 'INVALID_STATE', message);
  }
}

export class BackfillConflictError extends AppError {
  constructor(public readonly conflicts: { row: number; cardCode: string }[]) {
    super(
      409,
      'BACKFILL_CONFLICT',
      `Card already in use at that time: ${conflicts.map((c) => `row ${c.row} (${c.cardCode})`).join(', ')}`,
      conflicts.map((c) => `entries.${c.row - 1}.cardCode`),
    );
  }
}
