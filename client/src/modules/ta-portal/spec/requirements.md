# ta-portal (client): requirements

## Purpose
Where Talent Acquisition and interviewers work:
- get the schedule in
- see who's arrived and which round they're in
- record outcomes (this frees cards)
- approve walk-ins
- **plan bookings that the card pool can actually support**

## Routes
| Route | Role |
|---|---|
| `/ta` | TA. Today's schedule, walk-in approvals, import |
| `/ta/import` | TA. Upload and history |
| `/ta/planner` | TA. Booking-cap planner |
| `/ta/rounds` | INTERVIEWER and TA. My rounds today, record results |
| `/ta/invites` | TA. QR invite export |

## Functional requirements
- **R1 `ImportUpload`:**
  - Accepts `.xlsx` and `.csv` only, 5 MB or smaller. Anything else is refused on the client with a message.
  - A "Download template" link points to `/api/imports/template.xlsx`.
  - Upload goes to `POST /api/imports`.
- **R2 `ImportResult`:**
  - Shows created, updated, unchanged and skipped counts.
  - Errors appear in a table (row, field, message) and warnings in a separate list.
  - With errors: "N candidates were not imported — fix the rows below and upload again".
- **R3 `TodaySchedule`:**
  - One row per candidate with a chip per round (PENDING grey, PASS green, REJECT red, HOLD amber, CANCELLED struck through) and a status (Scheduled, Arrived, Rejected, Completed, No-show).
  - Filters: All, Arrived, Not arrived.
- **R4 `RoundResultControl`:**
  - **Pass**, **Reject** and **Hold** buttons for the current round.
  - Reject asks for confirmation: "This candidate will be asked to return their card."
  - Disabled with the tooltip "Candidate has not arrived" when not checked in.
  - After a result, shows "Saved" and the next round's time.
- **R5 `WalkInApprovals`:**
  - Pending walk-ins with name, phone (last 4 only) and time waiting.
  - **Approve** opens a round form (round type, start, end, panel; add or remove rows) and validates on the client: no overlap, order LVL1 < LVL2 < MANAGERIAL < HR.
  - **Reject** needs a reason.
- **R6 `BookingPlanner`:**
  - Shows `capacity` from `GET /api/allocation/pool` (allocation R15): "With current settings a candidate stays ≈ 2.98 h on average, so the card pool supports **8 new candidates per hour**."
  - The user enters a proposed arrival time and gets `POST /api/allocation/booking-check`, shown as OK (green), WARN (amber: "Expected peak 25 cards at 11:15 — above the 24-card candidate budget") or BLOCK (red). There is no booking save action in the portal; TA books in the sheet.
  - An hourly bar chart of expected candidate cards vs the 24 budget for today, computed in the browser with the shared `survival` maths from `GET /api/settings` and `GET /api/interviews/today`.
- **R7 `InviteExport`:** pick a date and download the CSV or ZIP of QR invites. _Untested: InviteExport has no test._
- **R8 Live (on `/ta`):** subscribes to `WALK_IN_APPROVAL_NEEDED` (adds the walk-in and shows a toast with a sound) and `IMPORT_FAILED`. _Untested: the live subscriptions on the TA page have no test._
- **R9 Interviewer view:** `/ta/rounds` shows an INTERVIEWER only the rounds whose `panel` matches their name. This is a display filter; the server enforces it only when a result is recorded (interviews R6). _Untested: the interviewer panel filter has no test._

## Open assumptions
ASM-1, ASM-5 (WARN mode default).

## Known gaps (spec not yet met)
- **R5:** `GET /api/interviews/today` sends no `phoneLast4` or request time, so every pending walk-in shows `????` and 0 min waiting. (The unit test passes because it injects `phoneLast4`.)
- **R8:** the walk-in toast reads `payload.fullName`, but the server sends `name`, so the toast never shows the name.
- **R1 history:** `GET /api/imports` returns no counts, so the history table shows 0/0/0/0 (see ta-import's known gaps).
- **R6:** the chart always shows today whatever date is picked, and counts REJECTED and COMPLETED candidates, which the server's booking check doesn't. The two can disagree.
- No UI for `POST /api/interviews/candidates/:id/cancel`.
