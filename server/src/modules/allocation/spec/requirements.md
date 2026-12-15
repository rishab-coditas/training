# allocation: requirements

## Purpose
This module decides **who gets a card and when**. It is the heart of the product. It is a set of **pure functions**: no database, no HTTP, no clock of its own. Callers pass in `now` and a snapshot of the pool, and get a decision back. That keeps the rules easy to test and easy to tune.

## Inputs

```ts
type RoundType = 'LVL1' | 'LVL2' | 'MANAGERIAL' | 'HR';
type RoundResult = 'PENDING' | 'PASS' | 'REJECT' | 'HOLD';

interface AllocationSettings {
  otherVisitorBuffer: number;          // default 6, planning split → 24 for candidates
  minOtherVisitorCards: number;        // default 3, live floor for other visitors
  holdBackWindowMinutes: number;       // default 60
  showUpRate: number;                  // default 0.85
  noShowReleaseMinutes: number;        // default 30
  rejectReturnMinutes: number;         // default 15
  passRates: { LVL1: number; LVL2: number; MANAGERIAL: number }; // 0.4 / 0.5 / 0.7
  timeInsideIfLeavingAfterHours: Record<RoundType, number>;      // 1.75 / 3.5 / 5.25 / 6.5
  bookingCapMode: 'WARN' | 'BLOCK';    // default WARN
}

interface UpcomingCandidate { candidateId: string; firstRoundStart: Date; checkedIn: boolean }

interface InsideVisitor {
  visitId: string;
  visitorType: 'CANDIDATE' | 'VENDOR' | 'OTHER';
  checkedInAt: Date;
  expectedExitAt: Date;                // vendors/others: checkedIn + maxStay
  currentRound?: { type: RoundType; scheduledEnd: Date; result: RoundResult; resultAt?: Date };
}

interface PoolSnapshot { totalCards: number; inUse: number; upcoming: UpcomingCandidate[]; inside: InsideVisitor[] }
```

`DEFAULT_ALLOCATION_SETTINGS` is exported with the defaults above.

## Functional requirements

### R1 `countReserved(now, upcoming, settings): number`
- Counts candidates with `checkedIn === false` and `now − noShowReleaseMinutes ≤ firstRoundStart ≤ now + holdBackWindowMinutes`. Both ends are inclusive.
- Returns `ceil(count × showUpRate)`. Returns 0 when nobody is due.
- A candidate more than `noShowReleaseMinutes` late no longer holds a card.

### R2 `computePoolState(now, snapshot, settings): PoolState`
Returns `{ totalCards, inUse, physicallyAvailable, reservedRaw, reserved, freeForOthers }`:
- `physicallyAvailable = max(0, totalCards − inUse)`
- `reservedRaw = countReserved(...)`
- `reserved = min(reservedRaw, max(0, physicallyAvailable − minOtherVisitorCards))`. Holds for candidates who haven't arrived never eat into the floor kept for other visitors.
- `freeForOthers = physicallyAvailable − reserved`

### R3 `priorityTierOf(kind): 1 | 2 | 3 | 4`
| kind | tier |
|---|---|
| `SCHEDULED_CANDIDATE` | 1 |
| `WALK_IN_APPROVED` | 2 |
| `VENDOR`, `OTHER` | 3 |
| `WALK_IN_PENDING` | 4 |

### R4 `decideCardRequest(request, state): Decision`
`request = { kind, verified: boolean }` → `{ action, priorityTier, reason }`, where `action ∈ ISSUE | WAIT | VERIFY | AWAIT_APPROVAL`:
1. `SCHEDULED_CANDIDATE` with `verified=false` → `VERIFY`
2. `WALK_IN_PENDING` → `AWAIT_APPROVAL`
3. Tier 1 or 2 → `ISSUE` if `physicallyAvailable > 0`, otherwise `WAIT`. **A candidate may take a held card.**
4. Tier 3 → `ISSUE` if `freeForOthers > 0`, otherwise `WAIT`
- `reason` is a short human-readable string shown to reception.

### R5 `rankQueue(waiting): Waiting[]`
- Input `{ visitId, priorityTier, arrivedAt }[]`. Sorted by tier ascending, then arrival ascending.
- Returns a **new** array. The input is not changed.

### R6 `leaveProbabilityWithin(now, deltaMinutes, visitor, settings): number`, between 0 and 1
- VENDOR/OTHER: 1 if `expectedExitAt ≤ now + Δ`, otherwise 0.
- CANDIDATE, current round `REJECT`: 1 if `resultAt + rejectReturnMinutes ≤ now + Δ`, otherwise 0.
- CANDIDATE, current round `HR`, result `PASS`: same rule as REJECT (finished, leaving).
- CANDIDATE, current round `HR`, result `PENDING`: 1 if `scheduledEnd ≤ now + Δ`.
- CANDIDATE, current round LVL1/LVL2/MANAGERIAL `PENDING`: `1 − passRates[round]` if `scheduledEnd ≤ now + Δ`, otherwise 0.
- `HOLD`, or a non-final `PASS`: 0.
- CANDIDATE with no `currentRound` (no rounds left): same rule as VENDOR/OTHER, using `expectedExitAt`.
- A REJECT or HR PASS without `resultAt` counts the return window from `now`.
- `CANCELLED` never appears as `currentRound`, because `interviews.getCurrentRound` skips cancelled rounds. After a REJECT the current round is the rejected one.

### R7 `expectedReturns(now, Δ, inside, settings)` = Σ R6 over everyone inside.

### R8 `expectedArrivals(now, Δ, upcoming, settings)` = (count of not-checked-in with `now < firstRoundStart ≤ now + Δ`) × showUpRate. Not rounded.

### R9 `estimateWaitMinutes(now, snapshot, settings, { stepMinutes = 5, maxMinutes = 120 })`, for a tier-3 visitor
- Returns 0 if `computePoolState(...).freeForOthers > 0`.
- Otherwise, for Δ = step, 2·step … max: `expectedFree = physicallyAvailable + expectedReturns(Δ) − expectedArrivals(Δ)`. Returns the first Δ where `floor(expectedFree) ≥ 1`.
- Returns `null` if nothing is expected within `maxMinutes`. The UI then shows "no estimate".

### R10 `expectedStayHours(settings)`
- Share leaving after each round: LVL1 `1−p1`, LVL2 `p1(1−p2)`, MANAGERIAL `p1·p2(1−p3)`, HR `p1·p2·p3`.
- Returns Σ share × `timeInsideIfLeavingAfterHours`. **Default = 2.975 h.**

### R11 `survival(hoursSinceArrival, settings)`, the probability a candidate is still inside
With defaults: `<1.75 → 1`, `<3.5 → 0.4`, `<5.25 → 0.2`, `<6.5 → 0.14`, `≥6.5 → 0`.

### R12 `projectOccupancy(arrivals: Date[], at: Date, settings)` = Σ survival(at − arrival) for arrivals ≤ at.

### R13 `checkBookingCap({ existingArrivals, proposedArrival, totalCards, settings })`
- `candidateBudget = totalCards − otherVisitorBuffer` (24 by default).
- Evaluates `projectOccupancy(existing + proposed)` every 15 min from `proposedArrival` to `proposedArrival + timeInside.HR`.
- Returns `{ level, peakExpected, peakAt, candidateBudget }`. The level is `OK` if peak ≤ budget, otherwise `WARN`, or `BLOCK` when `bookingCapMode = 'BLOCK'`.

### R14 `maxCandidateSlotsPerHour(totalCards, settings)` = `floor((totalCards − otherVisitorBuffer) / expectedStayHours)`. **Default = 8.**

### R15 Endpoints (read-only; ADMIN passes every role check) _Untested: no HTTP test in this module; only the visitors candidate-flow.db.test.ts calls the pool endpoint, and no test calls booking-check._
- `GET /api/allocation/pool` (RECEPTION, TA) → `{ at, state: PoolState, waitEstimateMinutes, capacity: { expectedStayHours, maxCandidateSlotsPerHour, candidateBudget } }`. `candidateBudget` is shown clamped at 0.
- `POST /api/allocation/booking-check` (TA), body `{ proposedArrival }` → R13's result. `existingArrivals` are the first-round starts of that local day's SCHEDULED, WALK_IN_APPROVED and CHECKED_IN candidates, skipping CANCELLED rounds.
- The kiosk has no allocation endpoint: it gets its wait estimate in the check-in response (visitors R2).

## Non-functional
- Pure and deterministic: no `Date.now()`, no I/O, no mutation of the inputs.
- Each call takes under 5 ms for 200 people inside and 200 upcoming. Checked by the `non-functional` test (median of 25 runs).
- 100% branch coverage in unit tests (this is the riskiest module). Enforced by the coverage thresholds in `server/vitest.config.ts`; `npm test` fails below 100%.

## Open assumptions
ASM-1, ASM-2, ASM-5–ASM-11 in `docs/product/OPEN-ASSUMPTIONS.md`. Note ASM-10: the reservation window starts at `now − noShowReleaseMinutes` (30), not the `t − 15` from the first draft, so hold and release use the same number.

## Out of scope
- Persisting decisions (that's `visitors`). Physically binding a card (that's `cards`).
- Learning parameters from history. A later phase can fit `passRates` from past data.
