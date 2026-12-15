# admin (client): requirements

## Purpose
Setup and tuning. During the 2-week pilot, the admin adjusts the allocation levers (buffer, hold-back, show-up rate, pass rates) from real arrival data. This screen is where that happens.

## Routes (role `ADMIN`)
| Route | Purpose |
|---|---|
| `/admin` | overview: pool, job status, links |
| `/admin/settings` | all settings |
| `/admin/users` | users and roles |
| `/admin/cards` | card inventory |
| `/admin/audit` | audit log |

## Functional requirements
- **R1 `SettingsForm`:**
  - Groups:
    - **Card allocation:** buffer, minimum for others, hold-back, show-up rate, no-show release, reject return.
    - **Interview model:** pass rates and time inside per round.
    - **Stay limits.**
    - **Office and time:** hours, timezone.
    - **TA sheet sources:** Google Sheets and watched folder.
    - **Privacy:** retention days.
    - **Booking cap mode.**
  - Rates are shown as percentages (0–100) and sent as 0–1.
  - Client validation mirrors the server by hand (ranges, min ≤ buffer, office start < end, increasing hours). Errors appear inline and the server's `fields` errors are mapped to the same inputs.
  - **Save** sends only the changed top-level keys, each as its whole value (`PATCH /api/settings`). It is disabled when nothing has changed.
  - The Google Sheets section shows a note: "Needs outbound internet from the server — off by default for on-prem".
- **R2 `CapacityPreview`:** updates live as the pass rates, time inside or buffer change, using the same maths as the server (`expectedStayHours`, `maxCandidateSlotsPerHour`). Example: "Expected stay ≈ 2.98 h → max 8 new candidates/hour". The maths is imported from a shared pure module, so the client and server can't drift apart.
- **R3 `UsersTable`:**
  - List with name, email, role and active.
  - Create with name, email, role and temporary password.
  - Change role, deactivate or reactivate, reset password.
  - The admin can't deactivate their own account or change their own role.
- **R4 `CardInventory`:**
  - Counts (available, issued, lost, retired) and a table of cards with their status and current holder (name, since).
  - Register cards one at a time or as a range (`C-31` … `C-40`), sent as one `POST /api/cards` per code.
  - Mark lost, found or retired, with confirmation. Retire is enabled only for AVAILABLE cards.
- **R5 `AuditLogViewer`:**
  - Filters: date range, action, actor ID, entity type and entity ID.
  - Paginated (50 a page) and newest first. Details appear as formatted JSON, already redacted by the server.
- **R6 `JobStatus`:** each job's last run, result and next run, from `GET /api/jobs/status`. _Untested: JobStatus has no test._

## Known gaps (spec not yet met)
- **"Done when" (counter updates within 2 s):** not met. A settings change isn't pushed to reception (see settings' known gaps); it shows on the next 60 s poll.
- **R1:** the hand-made mirror misses `googleSheets.syncIntervalMinutes` ≤ 1440, and the user form doesn't check the server's 12-character password minimum. A shared settings schema (task AM1's first option) would remove the mirror.
- **R4:** the server and cards R6 allow retiring a LOST card; the UI doesn't.
- **R5:** the action filter's list is a copy and lacks `VISIT_DENIED`, `CARD_MARKED_FOUND` and `CANDIDATE_CANCELLED`.
