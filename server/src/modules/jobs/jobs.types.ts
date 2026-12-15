export interface JobResult {
  job: string;
  ok: boolean;
  counts: Record<string, number>;
  skipped?: string;
}

export type JobHandler = (now: Date) => Promise<JobResult>;

export const JOB_NAMES = [
  'no-show-release',
  'overdue-cards',
  'sheet-sync',
  'watched-folder',
  'retention-purge',
] as const;
export type JobName = (typeof JOB_NAMES)[number];
