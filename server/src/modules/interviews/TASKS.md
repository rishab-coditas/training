# interviews: tasks

**Depends on:** `ta-import` (schema for Candidate and InterviewRound), `settings`, `audit`, `notifications`, `auth`. Needs `visitors.setExpectedExit`, so pass an interface and fake it until `visitors` exists.
**Blocks:** `verification` (candidate lookup), `visitors` (classification), `jobs` (no-show), `ta-portal` UI, and the allocation `upcoming`/`inside` inputs.

## Tasks
- [x] I1. Extend the Prisma enums: candidate status (as in the spec), round result plus `CANCELLED`. A migration.
  - Done in the phase 0 `init` migration, which created every model.
- [x] I2. `interviews.types.ts`: `ForbiddenError`, `InvalidStateError`, DTOs.
- [x] I3. `interviews.repository.ts`: the queries used in the tests, plus `listUpcoming(dayStart, dayEnd)`.
  - Done differently: `listForDay(date)`.
- [x] I4. `findScheduledCandidate`, with phone normalisation shared with `ta-import`. Move the shared helper to `server/src/lib/phone.ts`.
- [x] I5. `getCurrentRound`.
- [x] I6. `recordRoundResult`: permission matrix, order check, PASS/REJECT/HOLD/HR-PASS effects, 30-min edit window, audit.
- [x] I7. Walk-ins: `requestWalkIn` (ID generator per day), `approveWalkIn` (reuse the round validation from `ta-import`), `rejectWalkIn`.
- [x] I8. `markNoShows(now)`, `cancelCandidate`, `listUpcoming`.
- [x] I9. `interviews.routes.ts` with role checks.

## Done when
- `npx vitest run src/modules/interviews` is green. **Automated** (`npm test`).
- After a REJECT, reception gets the "card back in about 15 min" alert. **Automated** (`candidate-flow.db.test.ts`).
- …and the wait estimate drops. **Manual, not yet recorded.**

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
