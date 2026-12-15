# ta-import: requirements

## Purpose
Brings the TA interview schedule into the system. TA keeps working in their **Google Sheet or Excel file**, and the system reads it. Interviews have 4 rounds, so the sheet has **one row per round**.

## Agreed columns (header row, case and spacing ignored)
| Column | Aliases accepted | Rules |
|---|---|---|
| `candidate_id` | Candidate ID, CandidateID, ID | required; unique per candidate; the key for re-imports |
| `full_name` | Name, Candidate Name | required |
| `phone` | Mobile, Phone Number | required; normalised to digits, 10–13 long |
| `email` | Email ID | required; valid format |
| `interview_date` | Date | required; `YYYY-MM-DD`, `DD/MM/YYYY` or an Excel serial date |
| `round` | Round, Level | required; `LVL1`/`L1`/`Level 1`, `LVL2`/`L2`, `MANAGERIAL`/`Manager`, `HR` |
| `start_time` | Start | required; `HH:mm` or Excel time |
| `end_time` | End | required; after start |
| `panel` | Panel, Interviewer | optional |

## Sources
1. **Upload** (`.xlsx`, `.csv`) through the TA portal. This is the primary path.
2. **Watched folder** (on-prem share). The `jobs` module picks up new files and moves them to `processed/` or `failed/`.
3. **Google Sheets pull**: optional, off by default (needs outbound internet). Uses a service account with read-only access, through a `GoogleSheetsSource` adapter.

All three sources produce the same `RawRow[]` and go through one pipeline.

## Files to create
`ta-import.parser.ts`, `ta-import.validator.ts`, `ta-import.service.ts`, `ta-import.repository.ts`, `sources/google-sheets.source.ts`, `ta-import.routes.ts`

## Functional requirements
- **R1 `parseSpreadsheet(buffer, filename)`** → `RawRow[]`:
  - Reads the first sheet for xlsx and UTF-8 (with BOM) for csv.
  - Unsupported extensions throw `UnsupportedFileError`.
  - Over 5 MB or 5 000 rows throws `FileTooLargeError`.
- **R2 `mapHeaders(headerRow)`:** maps aliases to canonical names. Missing required columns throw `MissingColumnsError` listing them.
- **R3 `validateRows(rows, { timezone, officeHours })`** → `{ candidates: NormalizedCandidate[], errors: RowError[], warnings: RowWarning[] }`:
  - Rows are grouped by `candidate_id`, each group becoming one candidate with its `rounds[]`.
  - Each field is checked as in the table. Errors carry `{ row, field, message }`, where row is the 1-based sheet row including the header.
  - Within a candidate, the rounds must not repeat, must not overlap, and must run in order LVL1 < LVL2 < MANAGERIAL < HR by start time. Breaking this is an error.
  - Name, phone or email differing between rows of the same candidate is an error.
  - A round outside office hours is a **warning**, not an error.
  - **If any row of a candidate has an error, that whole candidate is skipped.** Other candidates still import.
  - Times are read in `settings.timezone` and stored as UTC.
- **R4 `importSchedule({ rows, source, fileName }, actor)`:**
  - Creates an `ImportBatch`.
  - Upserts candidates by `externalId`:
    - New → `created`.
    - Changed details or rounds → `updated`.
    - Identical → `unchanged`.
  - **A candidate already CHECKED_IN or past it is never changed.** They count as `skipped` with a reason.
  - Rounds that are already decided (result ≠ PENDING) are never changed.
  - Candidates missing from a later import are **not** deleted. TA cancels them in the portal.
  - Returns `{ batchId, created, updated, unchanged, skipped, errors, warnings }`.
  - Audit: `IMPORT_COMPLETED` with the counts.
  - If errors > 0, notifies `IMPORT_FAILED` to TA with the batch ID (partial import).
- **R5 Idempotency:** importing the same file twice gives `created=0, updated=0` the second time.
- **R6 `GoogleSheetsSource.fetch(config)`** returns `RawRow[]`. When `googleSheets.enabled` is false, it throws `SourceDisabledError`.
- **R7 Endpoints:**
  - `POST /api/imports` (TA; multipart `file`)
  - `GET /api/imports` (TA): batch history
  - `GET /api/imports/:id` (TA): errors and warnings
  - `GET /api/imports/template.xlsx`: a blank template with the agreed headers

## Open assumptions
ASM-3 (rounds may be on different days; each row has its own date), ASM-14, ASM-15, ASM-16.
