# jobs: requirements

## Purpose
Covers the work nobody clicks a button for:
- releasing holds for no-shows
- catching cards that haven't come back
- pulling the TA sheet
- deleting old personal data

It uses **pg-boss** (a queue stored in Postgres), so there's no Redis on-prem and jobs survive restarts.

## Files to create
`jobs.registry.ts` (schedules), `handlers/no-show.job.ts`, `handlers/overdue-cards.job.ts`, `handlers/sheet-sync.job.ts`, `handlers/watched-folder.job.ts`, `handlers/retention.job.ts`

Each handler is `createXJob(deps) → (now: Date) => Promise<JobResult>`, so it can be tested without pg-boss.

## Jobs
| Job | Schedule | What it does |
|---|---|---|
| `no-show-release` | every 5 min | `interviews.markNoShows(now)`. If any are marked, `notify NO_SHOW_RELEASED` (RECEPTION, TA) with the count and names, and `publishLive POOL_STATE_CHANGED`. |
| `overdue-cards` | every 5 min | `cards.findOverdue(now)` → one `CARD_OVERDUE` per card (RECEPTION) with `entityKey = card:<code>`. Notifications handles the dedupe. The payload has card code, visitor name, type and minutes overdue. |
| `sheet-sync` | every `googleSheets.syncIntervalMinutes` (if enabled) | `GoogleSheetsSource.fetch` → `importSchedule(source: GOOGLE_SHEETS, actor: SYSTEM)`. Skipped (`{ skipped: 'disabled' }`) when disabled. On failure, `notify IMPORT_FAILED` (TA). |
| `watched-folder` | every 2 min (if enabled) | For each `.xlsx` or `.csv` in `watchedFolder.path`: parse → `importSchedule(source: WATCHED_FOLDER)`. Moves the file to `processed/` (no errors) or `failed/` (any error), keeping the timestamped name. Files modified less than 10 s ago are ignored (they may still be copying). |
| `retention-purge` | daily 02:00 local | `cutoff = now − retentionDays`. Anonymises visits and candidates older than the cutoff: name → `Anonymised`, phone, email and company → null. Calls `audit.anonymiseOlderThan(cutoff)`. Writes an audit entry `RETENTION_PURGED` with counts. Never touches open visits. |

## Functional requirements
- **R1** Each handler returns a `JobResult`: `{ job, ok, counts, skipped? }`. Errors are caught, logged and rethrown so pg-boss retries (3 retries, exponential backoff).
- **R2** Jobs are **idempotent**. Running a job twice in the same minute must not double-notify or double-import. This relies on notification dedupe, import idempotency and the file move.
- **R3** Only one instance of each job runs at a time (pg-boss `singletonKey`).
- **R4** Every job uses the SYSTEM actor `{ id: null, role: 'SYSTEM' }` for audit.
- **R5** `registerJobs(boss, deps, settings)` reads the schedules from settings and re-registers on `settings.changed`.
- **R6** `GET /api/jobs/status` (ADMIN) shows each job's last run time, result and next run.

## Open assumptions
ASM-10, ASM-12, ASM-13, ASM-15.
