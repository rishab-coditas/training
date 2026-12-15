import type { RoundType } from '@vr/shared';
import { AppError } from '../../lib/errors';

export const CANONICAL_FIELDS = [
  'candidate_id',
  'full_name',
  'phone',
  'email',
  'interview_date',
  'round',
  'start_time',
  'end_time',
  'panel',
] as const;
export type CanonicalField = (typeof CANONICAL_FIELDS)[number];
export const REQUIRED_FIELDS: CanonicalField[] = CANONICAL_FIELDS.filter((f) => f !== 'panel');

/** One sheet row keyed by canonical column name; values as read from the file. */
export type RawRow = Partial<Record<CanonicalField, unknown>>;

export interface RowError {
  row: number;
  field: CanonicalField | 'round';
  message: string;
}
export interface RowWarning {
  row: number;
  message: string;
}

export interface NormalizedRound {
  roundType: RoundType;
  scheduledStart: Date;
  scheduledEnd: Date;
  panel: string | null;
}

export interface NormalizedCandidate {
  externalId: string;
  fullName: string;
  phone: string;
  email: string;
  /** Local date "YYYY-MM-DD" of the first round. */
  interviewDate: string;
  rounds: NormalizedRound[];
}

export type ImportSourceKind = 'UPLOAD' | 'WATCHED_FOLDER' | 'GOOGLE_SHEETS';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 5000;

export class UnsupportedFileError extends AppError {
  constructor(name: string) {
    super(400, 'UNSUPPORTED_FILE', `Only .xlsx or .csv files can be imported (got ${name})`);
  }
}

export class FileTooLargeError extends AppError {
  constructor(what: string) {
    super(413, 'FILE_TOO_LARGE', `File too large: ${what}`);
  }
}

export class MissingColumnsError extends AppError {
  constructor(public readonly missing: CanonicalField[]) {
    super(400, 'MISSING_COLUMNS', `Missing required columns: ${missing.join(', ')}`, missing);
  }
}

export class SourceDisabledError extends AppError {
  constructor(source: string) {
    super(409, 'SOURCE_DISABLED', `${source} import is turned off in settings`);
  }
}
