# allocation: tasks

**Depends on:** phase 0 scaffolding. Settings values are passed in, so nothing else needs to exist yet.
**Blocks:** `visitors`, `ta-portal` booking-cap planner, `reception` wait estimate.
**Suggested order:** build this **first**. It is pure, needs no database, and its tests fix the business rules for every other module.

## Tasks
- [x] AL1. Create `allocation.types.ts` with the types in the spec.
- [x] AL2. Export `DEFAULT_ALLOCATION_SETTINGS` and make the `defaults` test pass.
- [x] AL3. `countReserved` (R1): window edges, show-up rate, release at 31 min late.
- [x] AL4. `computePoolState` (R2), including the `minOtherVisitorCards` floor and the clamp against data drift.
- [x] AL5. `priorityTierOf` and `decideCardRequest` (R3, R4), with a reason string per branch.
- [x] AL6. `rankQueue` (R5), stable and without changing its input.
- [x] AL7. `leaveProbabilityWithin`, `expectedReturns`, `expectedArrivals` (R6–R8).
- [x] AL8. `estimateWaitMinutes` (R9) with step and horizon options.
- [x] AL9. `expectedStayHours`, `survival`, `projectOccupancy` (R10–R12).
- [x] AL10. `checkBookingCap`, `maxCandidateSlotsPerHour` (R13, R14).
- [x] AL11. `allocation.routes.ts`. Endpoints read-only; state loaded via the visitors, cards and interviews repositories:
  - Done differently: one `GET /api/allocation/pool` (state, wait estimate, capacity) for RECEPTION and TA, plus `POST /booking-check`. The kiosk gets its wait estimate from check-in. See allocation R15.
  - `GET /api/allocation/state` (RECEPTION, ADMIN) → `PoolState`
  - `GET /api/allocation/wait-estimate` (RECEPTION, KIOSK) → `{ minutes | null }`
  - `POST /api/allocation/booking-check` (TA) → booking-cap result
  - `GET /api/allocation/capacity` (TA, ADMIN) → `{ expectedStayHours, maxCandidateSlotsPerHour }`
- [x] AL12. Coverage gate: 100% branches for `allocation.engine.ts` in `vitest.config.ts`.

## Done when
- `npx vitest run src/modules/allocation` is green. **Automated** (`npm test`).
- No `Date.now()` and no Prisma or Express imports in `allocation.engine.ts`. **Automated** (eslint `no-restricted-imports`, `no-restricted-properties`).
- 100% branch coverage and under 5 ms per call. **Automated** (coverage thresholds and the `non-functional` test).

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
