# ta-portal (client): tasks

**Depends on:** `shell`, server `ta-import`, `interviews`, `allocation` (capacity, booking-check), `verification` (invites), `notifications`.
**Blocks:** nothing.

## Tasks
- [x] TP1. `ImportUpload` (client checks on type and size) and `ImportResult` (counts, error table, warnings). Page `/ta/import` with batch history.
- [x] TP2. `TodaySchedule` with round chips and arrival filters. Page `/ta`.
- [x] TP3. `RoundResultControl`, with reject confirmation and "Saved + next round" feedback. Page `/ta/rounds` (interviewer: own panel only).
- [x] TP4. `WalkInApprovals`: round form with client-side order and overlap validation, reject with a reason. Live toast and sound on `WALK_IN_APPROVAL_NEEDED`.
- [x] TP5. `BookingPlanner`: capacity sentence, check form, result banner, hourly expected-occupancy bar chart vs budget. Page `/ta/planner`.
  - Done differently: the chart is computed in the browser for today; there is no save action.
- [x] TP6. `InviteExport`. Page `/ta/invites`.
- [x] TP7. Move round-order and overlap validation to a small shared pure function, duplicated from server `ta-import` with a test, or moved to a shared package in phase 0.
  - `validateRoundSequence` in `shared/src/rounds.ts`, used by the portal, ta-import and interviews.

## Done when
- `npx vitest run src/modules/ta-portal` is green. **Automated** (`npm test`).
- TA uploads the real sheet, sees today's candidates, approves a walk-in, and the planner warns at 25 bookings in one hour. **Manual, not yet done** (only the WARN banner is unit-tested).

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
