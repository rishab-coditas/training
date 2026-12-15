# jobs: requirements

## Purpose
Covers the work nobody clicks a button for:
- releasing holds for no-shows
- catching cards that haven't come back
- pulling the TA sheet
- deleting old personal data

It uses **pg-boss** (a queue stored in Postgres), so there's no Redis on-prem and jobs survive restarts.

## Jobs
| Job | Schedule | What it does |
|---|---|---|
| `no-show-release` | every 5 min | `interviews.markNoShows(now)`. If any are marked, `notify NO_SHOW_RELEASED` (RECEPTION, TA) with the count and names, and `publishLive POOL_STATE_CHANGED`. |
| `overdue-cards` | every 5 min | `cards.findOverdue(now)` → one `CARD_OVERDUE` per card (RECEPTION) with `entityKey = card:<code>`. Notifications handles the dedupe. The payload has card code, visitor name, type and minutes overdue. |
| `sheet-sync` | every `googleSheets.syncIntervalMinutes` (if enabled; 60 min or more rounds to whole hours) | `GoogleSheetsSource.fetch` → `importSchedule(source: GOOGLE_SHEETS, actor: SYSTEM)`. Skipped (`{ skipped: 'disabled' }`) when disabled. On failure, `notify IMPORT_FAILED` (TA). |
| `watched-folder` | every 2 min (if enabled) | For each `.xlsx` or `.csv` in `watchedFolder.path`: parse → `importSchedule(source: WATCHED_FOLDER)`. Moves the file to `processed/` (no errors) or `failed/` (any error), renamed `<ISO timestamp>-<name>`. Files modified less than 10 s ago are ignored (they may still be copying). |
| `retention-purge` | daily 02:00 local | `cutoff = now − retentionDays`. Anonymises CHECKED_OUT and DENIED visits and finished candidates older than the cutoff (CHECKED_IN and WALK_IN_PENDING candidates are left alone): name → `Anonymised`; visit phone, company and host → null; candidate email → null and phone → empty. Calls `audit.anonymiseOlderThan(cutoff)`. Writes an audit entry `RETENTION_PURGED` with counts. Never touches open visits. |

## Functional requirements
- **R1** Each handler returns a `JobResult`: `{ job, ok, counts, skipped? }`. The registry wraps every handler: errors are caught, logged and rethrown so pg-boss retries (3 retries, exponential backoff). A handler that returns always has `ok: true`; failures throw.
- **R2** Jobs are **idempotent**. Running a job twice in the same minute must not double-notify or double-import. This relies on notification dedupe, import idempotency and the file move. _Untested: no test runs a job twice._
- **R3** Only one instance of each job runs at a time (pg-boss `singletonKey`).
- **R4** Every job uses the SYSTEM actor `{ id: null, role: 'SYSTEM' }` for audit.
- **R5** `registerJobs(boss, deps, settings)` reads the schedules from settings and re-registers on `settings.changed`.
- **R6** `GET /api/jobs/status` (ADMIN) → `{ jobs }`: each job's last run time, result and next run (`nextRunAt` from pg-boss). _Untested: no router test for the status endpoint._

## Open assumptions
ASM-10, ASM-12, ASM-13, ASM-15.

## Known gaps (spec not yet met)
- **R6 (task J8):** last runs are kept in memory, so the status page is empty after a restart. There is no `JobRun` table and no pg-boss archive lookup.
- `watched-folder`: a file that fails to parse is moved to `failed/` but leaves no import batch and no `IMPORT_FAILED` notification, so TA isn't told.
