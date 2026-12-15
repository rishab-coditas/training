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

## Files to create
`components/ImportUpload.tsx`, `components/ImportResult.tsx`, `components/TodaySchedule.tsx`, `components/RoundResultControl.tsx`, `components/WalkInApprovals.tsx`, `components/BookingPlanner.tsx`, `components/InviteExport.tsx`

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
  - Shows `GET /api/allocation/capacity`: "With current settings a candidate stays ≈ 2.98 h on average, so the card pool supports **8 new candidates per hour**."
  - The user enters a proposed arrival time and gets `POST /api/allocation/booking-check`, shown as OK (green), WARN (amber: "Expected peak 25 cards at 11:15 — above the 24-card candidate budget") or BLOCK (red, with the save action disabled).
  - An hourly bar chart of expected candidate cards vs the 24 budget for the selected day (`projectOccupancy` data from the API).
- **R7 `InviteExport`:** pick a date and download the CSV or ZIP of QR invites.
- **R8 Live:** subscribes to `WALK_IN_APPROVAL_NEEDED` (adds the walk-in and shows a toast with a sound) and `IMPORT_FAILED`.

## Open assumptions
ASM-1, ASM-5 (WARN mode default).
