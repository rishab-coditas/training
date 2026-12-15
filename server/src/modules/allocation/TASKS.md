# allocation: tasks

**Depends on:** phase 0 scaffolding. Settings values are passed in, so nothing else needs to exist yet.
**Blocks:** `visitors`, `ta-portal` booking-cap planner, `reception` wait estimate.
**Suggested order:** build this **first**. It is pure, needs no database, and its tests fix the business rules for every other module.

## Tasks
- [ ] AL1. Create `allocation.types.ts` with the types in the spec.
- [ ] AL2. Export `DEFAULT_ALLOCATION_SETTINGS` and make the `defaults` test pass.
- [ ] AL3. `countReserved` (R1): window edges, show-up rate, release at 31 min late.
- [ ] AL4. `computePoolState` (R2), including the `minOtherVisitorCards` floor and the clamp against data drift.
- [ ] AL5. `priorityTierOf` and `decideCardRequest` (R3, R4), with a reason string per branch.
- [ ] AL6. `rankQueue` (R5), stable and without changing its input.
- [ ] AL7. `leaveProbabilityWithin`, `expectedReturns`, `expectedArrivals` (R6–R8).
- [ ] AL8. `estimateWaitMinutes` (R9) with step and horizon options.
- [ ] AL9. `expectedStayHours`, `survival`, `projectOccupancy` (R10–R12).
- [ ] AL10. `checkBookingCap`, `maxCandidateSlotsPerHour` (R13, R14).
- [ ] AL11. `allocation.routes.ts`. Endpoints read-only; state loaded via the visitors, cards and interviews repositories:
  - `GET /api/allocation/state` (RECEPTION, ADMIN) → `PoolState`
  - `GET /api/allocation/wait-estimate` (RECEPTION, KIOSK) → `{ minutes | null }`
  - `POST /api/allocation/booking-check` (TA) → booking-cap result
  - `GET /api/allocation/capacity` (TA, ADMIN) → `{ expectedStayHours, maxCandidateSlotsPerHour }`
- [ ] AL12. Coverage gate: 100% branches for `allocation.engine.ts` in `vitest.config.ts`.

## Done when
- `npx vitest run src/modules/allocation` is green.
- No `Date.now()` and no imports from Prisma or Express in `allocation.engine.ts` (checked by an eslint `no-restricted-imports` rule).
