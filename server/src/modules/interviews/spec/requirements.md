# interviews: requirements

## Purpose
Covers what happens to a candidate after import:
- which round they're in
- each round's outcome (pass, reject, hold)
- walk-in approval by TA
- no-show marking

A **REJECT frees a card soon**, so this module feeds allocation's "expected returns".

## Files to create
`interviews.service.ts`, `interviews.repository.ts`, `interviews.routes.ts`, `interviews.types.ts`

## Candidate status
```
SCHEDULED ─check-in─▶ CHECKED_IN ─REJECT─▶ REJECTED
                         └──HR PASS──▶ COMPLETED
SCHEDULED ─(late > noShowRelease)─▶ NO_SHOW
WALK_IN_PENDING ─approve─▶ WALK_IN_APPROVED ─check-in─▶ CHECKED_IN
               └─reject──▶ CANCELLED
SCHEDULED ─TA cancels─▶ CANCELLED
```

## Functional requirements
- **R1 `findScheduledCandidate({ externalId?, phone?, date })`:**
  - Looks up a candidate for that **local date** by external ID, or by phone (normalised).
  - Only SCHEDULED or WALK_IN_APPROVED candidates count as a match. Returns `null` otherwise.
  - Used by `visitors` to classify a visitor.
- **R2 `findByExternalId(externalId)`:** a candidate by external ID, any status, or `null`. Used by `verification`.
- **R3 `getCurrentRound(candidateId, now)`:**
  - Rounds with result `CANCELLED` are **skipped**.
  - Returns the first remaining round with `result ∈ {PENDING, HOLD}`, or the last decided round if every round is decided.
  - After an LVL1 REJECT the current round is therefore **LVL1 / REJECT**, which is what allocation needs to count the card as coming back. `CANCELLED` never reaches allocation.
  - Returns `{ type, scheduledStart, scheduledEnd, result, resultAt }`.
- **R4 `lastRoundEnd(candidateId)`:** `scheduledEnd` of the last round that isn't CANCELLED. Used by `visitors` for `dueBackAt`.
- **R5 `markCheckedIn(candidateId, visitId)`:** SCHEDULED or WALK_IN_APPROVED → CHECKED_IN, and sets `Candidate.visitId` (the open visit). Called by `visitors` when a card is issued.
- **R6 `recordRoundResult({ roundId, result, note? }, actor)`:**
  - Allowed roles: TA, ADMIN, or an INTERVIEWER whose name matches the round's `panel`. Others throw `ForbiddenError`.
  - The candidate must be CHECKED_IN, or `InvalidStateError` is thrown.
  - Rounds must be decided in order. An earlier round still PENDING throws `InvalidStateError`.
  - **PASS** on a non-final round: no status change.
  - **REJECT**: the candidate becomes REJECTED. The visit's `expectedExitAt = now + rejectReturnMinutes`. `notify CARD_RETURN_EXPECTED` to RECEPTION. Every later round is set to `CANCELLED`.
  - **HR PASS**: the candidate becomes COMPLETED, with the same expected-exit update and notification.
  - **HOLD**: no status change. The round stays current.
  - Moving a round from HOLD to PASS or REJECT is a normal decision and is allowed at any time.
  - Changing a PASS or REJECT already recorded is an **edit**. Only TA or ADMIN may edit (otherwise `ForbiddenError`), and only within 30 min of the original `resultAt` (otherwise `InvalidStateError`). Edits are audited.
  - Audit: `ROUND_RESULT_RECORDED`.
- **R7 `requestWalkIn({ fullName, phone, email?, position?, visitId }, actor)`:**
  - Creates a candidate `WALK_IN_PENDING` with `externalId = WALKIN-<yyyyMMdd>-<n>` and links it to the waiting visit.
  - `notify WALK_IN_APPROVAL_NEEDED` to TA.
  - Audit: `WALK_IN_REQUESTED`.
- **R8 `approveWalkIn({ candidateId, rounds[] }, actor)`:**
  - TA only. Status must be WALK_IN_PENDING.
  - Creates the rounds (same order and overlap rules as `ta-import`). Status becomes WALK_IN_APPROVED.
  - `notify WALK_IN_DECIDED` to RECEPTION, so the visit moves to priority tier 2.
  - Audit: `WALK_IN_APPROVED`.
- **R9 `rejectWalkIn({ candidateId, reason }, actor)`:** status CANCELLED, notifies reception. Audit.
- **R10 `markNoShows(now)`:**
  - Every SCHEDULED candidate whose first round started more than `noShowReleaseMinutes` ago and who hasn't checked in becomes NO_SHOW.
  - Returns the list. The `jobs` module notifies.
  - Audit per candidate as SYSTEM.
- **R11 `listUpcoming(now)`** for allocation: SCHEDULED and WALK_IN_APPROVED candidates today, with `firstRoundStart` and `checkedIn`.
- **R12 `cancelCandidate(candidateId, actor)`:** TA. Only from SCHEDULED.
- **R13 Endpoints:**
  - `GET /api/interviews/today`
  - `POST /api/interviews/rounds/:id/result`
  - `POST /api/interviews/walk-ins`
  - `POST /api/interviews/walk-ins/:id/approve`
  - `POST /api/interviews/walk-ins/:id/reject`
  - `POST /api/interviews/candidates/:id/cancel`

## Open assumptions
ASM-1–ASM-3, ASM-10, ASM-11. Matching INTERVIEWER to `panel` by name is a pilot simplification. Later the panel becomes a user reference.
