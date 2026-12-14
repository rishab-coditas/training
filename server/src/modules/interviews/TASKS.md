# interviews: tasks

**Depends on:** `ta-import` (schema for Candidate and InterviewRound), `settings`, `audit`, `notifications`, `auth`. Needs `visitors.setExpectedExit`, so pass an interface and fake it until `visitors` exists.
**Blocks:** `verification` (candidate lookup), `visitors` (classification), `jobs` (no-show), `ta-portal` UI, and the allocation `upcoming`/`inside` inputs.

## Tasks
- [ ] I1. Extend the Prisma enums: candidate status (as in the spec), round result plus `CANCELLED`. A migration.
- [ ] I2. `interviews.types.ts`: `ForbiddenError`, `InvalidStateError`, DTOs.
- [ ] I3. `interviews.repository.ts`: the queries used in the tests, plus `listUpcoming(dayStart, dayEnd)`.
- [ ] I4. `findScheduledCandidate`, with phone normalisation shared with `ta-import`. Move the shared helper to `server/src/lib/phone.ts`.
- [ ] I5. `getCurrentRound`.
- [ ] I6. `recordRoundResult`: permission matrix, order check, PASS/REJECT/HOLD/HR-PASS effects, 30-min edit window, audit.
- [ ] I7. Walk-ins: `requestWalkIn` (ID generator per day), `approveWalkIn` (reuse the round validation from `ta-import`), `rejectWalkIn`.
- [ ] I8. `markNoShows(now)`, `cancelCandidate`, `listUpcoming`.
- [ ] I9. `interviews.routes.ts` with role checks.

## Done when
- `npx vitest run src/modules/interviews` is green.
- After a REJECT in the TA portal, reception gets the "card back in about 15 min" alert, and the allocation wait estimate drops.
