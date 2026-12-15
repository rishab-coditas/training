# ta-portal (client): tasks

**Depends on:** `shell`, server `ta-import`, `interviews`, `allocation` (capacity, booking-check), `verification` (invites), `notifications`.
**Blocks:** nothing.

## Tasks
- [ ] TP1. `ImportUpload` (client checks on type and size) and `ImportResult` (counts, error table, warnings). Page `/ta/import` with batch history.
- [ ] TP2. `TodaySchedule` with round chips and arrival filters. Page `/ta`.
- [ ] TP3. `RoundResultControl`, with reject confirmation and "Saved + next round" feedback. Page `/ta/rounds` (interviewer: own panel only).
- [ ] TP4. `WalkInApprovals`: round form with client-side order and overlap validation, reject with a reason. Live toast and sound on `WALK_IN_APPROVAL_NEEDED`.
- [ ] TP5. `BookingPlanner`: capacity sentence, check form, result banner, hourly expected-occupancy bar chart vs budget. Page `/ta/planner`.
- [ ] TP6. `InviteExport`. Page `/ta/invites`.
- [ ] TP7. Move round-order and overlap validation to a small shared pure function, duplicated from server `ta-import` with a test, or moved to a shared package in phase 0.

## Done when
- `npx vitest run src/modules/ta-portal` is green.
- TA can upload the real sheet, see today's candidates, approve a walk-in, and see the planner warn when 25 candidates are booked into the same hour.
