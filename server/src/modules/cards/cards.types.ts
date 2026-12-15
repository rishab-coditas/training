import type { CardStatus } from '@vr/shared';
import { AppError } from '../../lib/errors';

export type { CardStatus };

export interface CardRow {
  id: string;
  code: string;
  label: string | null;
  status: CardStatus;
}

export interface AssignmentRow {
  id: string;
  cardId: string;
  cardCode?: string;
  visitId: string;
  issuedAt: Date;
  issuedBy: string;
  dueBackAt: Date;
  closed: boolean;
  returnedAt: Date | null;
  lost: boolean;
}

export interface Inventory {
  total: number;
  available: number;
  issued: number;
  lost: number;
  retired: number;
}

export interface OverdueCard {
  cardCode: string;
  visitId: string;
  assignmentId: string;
  dueBackAt: Date;
  overdueMinutes: number;
}

export class CardNotFoundError extends AppError {
  constructor(code: string) {
    super(404, 'CARD_NOT_FOUND', `Card ${code} is not registered`);
  }
}

export class CardNotAvailableError extends AppError {
  constructor(code: string, status?: string) {
    super(
      409,
      'CARD_NOT_AVAILABLE',
      status === 'ISSUED' || status === undefined
        ? `Card ${code} is already issued — scan another`
        : `Card ${code} is ${status.toLowerCase()} and can't be used`,
    );
  }
}

export class CardNotIssuedError extends AppError {
  constructor(code: string) {
    super(409, 'CARD_NOT_ISSUED', `Card ${code} is not issued to anyone`);
  }
}

export class VisitAlreadyHasCardError extends AppError {
  constructor() {
    super(409, 'VISIT_HAS_CARD', 'This visitor already has a card');
  }
}

export class DuplicateCardError extends AppError {
  constructor(code: string) {
    super(409, 'DUPLICATE_CARD', `Card ${code} is already registered`);
  }
}

/** Trim and upper-case scanner input. */
export const normaliseCode = (code: string) => code.trim().toUpperCase();
