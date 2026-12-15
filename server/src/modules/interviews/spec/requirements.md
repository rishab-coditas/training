# interviews: requirements

## Purpose
Covers what happens to a candidate after import:
- which round they're in
- each round's outcome (pass, reject, hold)
- walk-in approval by TA
- no-show marking

A **REJECT frees a card soon**, so this module feeds allocation's "expected returns".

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
- **R2 `findByExternalId(externalId)`:** a candidate by external ID, any status, or `null`. Used by `verification`. _Untested: no test calls findByExternalId._
- **R3 `getCurrentRound(candidateId, now)`:**
  - Rounds with result `CANCELLED` are **skipped**.
  - Returns the first remaining round with `result ∈ {PENDING, HOLD}`, or the last decided round if every round is decided.
  - After an LVL1 REJECT the current round is therefore **LVL1 / REJECT**, which is what allocation needs to count the card as coming back. `CANCELLED` never reaches allocation.
  - Returns `{ type, scheduledStart, scheduledEnd, result, resultAt }`.
- **R4 `lastRoundEnd(candidateId)`:** `scheduledEnd` of the last round that isn't CANCELLED. Used by `visitors` for `dueBackAt`. _Untested: no test calls lastRoundEnd._
- **R5 `markCheckedIn(candidateId, visitId)`:** SCHEDULED, WALK_IN_APPROVED or NO_SHOW → CHECKED_IN, and sets `Candidate.visitId` (the open visit). Called by `visitors` when a card is issued.
  - NO_SHOW is accepted because the no-show job can mark a candidate who is already waiting in the lobby; they still get their card.
  - Any other status (for example CANCELLED) throws `InvalidStateError`.
- **R6 `recordRoundResult({ roundId, result, note? }, actor)`:**
  - Allowed roles: TA, ADMIN, or an INTERVIEWER whose name matches the round's `panel`. Others throw `ForbiddenError`.
  - The candidate must be CHECKED_IN (or, for an edit, REJECTED or COMPLETED), or `InvalidStateError` is thrown. A CANCELLED round can't be decided.
  - Rounds must be decided in order. An earlier round still PENDING throws `InvalidStateError`.
  - **PASS** on a non-final round: no status change.
  - **REJECT**: the candidate becomes REJECTED. The visit's `expectedExitAt = now + rejectReturnMinutes`. `notify CARD_RETURN_EXPECTED` to RECEPTION (only when the candidate has an open visit). Every later PENDING or HOLD round is set to `CANCELLED`.
  - **PASS on the final round** (HR, or the last round the candidate has): the candidate becomes COMPLETED, with the same expected-exit update and notification.
  - **HOLD**: no status change. The round stays current.
  - Moving a round from HOLD to PASS or REJECT is a normal decision and is allowed at any time.
  - Changing a PASS or REJECT already recorded is an **edit**. Only TA or ADMIN may edit (otherwise `ForbiddenError`), and only within 30 min of the original `resultAt` (otherwise `InvalidStateError`). Edits are audited.
  - Recording the same result again inside the window changes nothing and writes no audit entry.
  - An edit that takes back a REJECT or a final PASS reopens the candidate: status CHECKED_IN, rounds cancelled by that REJECT back to PENDING, and the normal expected exit restored.
  - Audit: `ROUND_RESULT_RECORDED`.
- **R7 `requestWalkIn({ fullName, phone, email?, position?, visitId }, actor)`:**
  - Creates a candidate `WALK_IN_PENDING` with `externalId = WALKIN-<yyyyMMdd>-<n>` and links it to the waiting visit. An invalid phone is 422.
  - `notify WALK_IN_APPROVAL_NEEDED` to TA.
  - Audit: `WALK_IN_REQUESTED`.
- **R8 `approveWalkIn({ candidateId, rounds[] }, actor)`:**
  - TA only. Status must be WALK_IN_PENDING.
  - Creates the rounds (same order and overlap rules as `ta-import`). Status becomes WALK_IN_APPROVED.
  - `notify WALK_IN_DECIDED` to RECEPTION, so the visit moves to priority tier 2.
  - Audit: `WALK_IN_APPROVED`.
- **R9 `rejectWalkIn({ candidateId, reason }, actor)`:** status CANCELLED, unlinks the visit and tells `visitors`, which marks it DENIED. Notifies reception (`WALK_IN_DECIDED` with the reason). Audit.
- **R10 `markNoShows(now)`:**
  - Every SCHEDULED candidate whose first round started more than `noShowReleaseMinutes` ago and who hasn't checked in becomes NO_SHOW. A candidate with a WAITING or CHECKED_IN visit is skipped.
  - Returns the list. The `jobs` module notifies.
  - Audit per candidate as SYSTEM.
- **R11 `listUpcoming(now)`** for allocation: today's SCHEDULED, WALK_IN_APPROVED and CHECKED_IN candidates, with `firstRoundStart` and `checkedIn`. _Untested: no test calls listUpcoming._
- **R12 `cancelCandidate(candidateId, actor)`:** TA. Only from SCHEDULED. _Untested: no test calls cancelCandidate._
- **R13 Endpoints:** _Untested: no router test in this module; some routes are only exercised by the visitors candidate-flow.db.test.ts._
  - `GET /api/interviews/today` (TA, INTERVIEWER, RECEPTION): candidates with rounds. Phone and email only for TA and ADMIN.
  - `POST /api/interviews/rounds/:id/result` (TA, INTERVIEWER)
  - `POST /api/interviews/walk-ins` (RECEPTION)
  - `POST /api/interviews/walk-ins/:id/approve` (TA)
  - `POST /api/interviews/walk-ins/:id/reject` (TA) → 204
  - `POST /api/interviews/candidates/:id/cancel` (TA)
  - ADMIN passes every role check. Request bodies are defined in `shared/src/api.ts`.

## Open assumptions
ASM-1–ASM-3, ASM-10, ASM-11. Matching INTERVIEWER to `panel` by name is a pilot simplification. Later the panel becomes a user reference.

## Known gaps (spec not yet met)
- The walk-in number `<n>` comes from a count, so two walk-ins requested at the same moment can get the same `externalId`; the second then fails on the unique key.
- No method runs in a transaction. A failure halfway through a REJECT (for example in the notification) leaves the result saved without the expected-exit update or audit entry.
- `/today` returns every candidate to an INTERVIEWER. "Own panel" is enforced when recording a result (R6), but the list is filtered only on the client.
