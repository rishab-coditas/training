# visitors: tasks

**Depends on:** `allocation`, `cards`, `interviews`, `verification`, `notifications`, `audit`, `settings`, `auth`. **Build this after all of them.**
**Blocks:** `kiosk` and `reception` UIs, the allocation routes' `inside` input, `jobs` retention.

## Tasks
- [ ] VI1. Add the `Visit` model with indexes `(status)`, `(candidateId, arrivedAt)`, `(arrivedAt)`. A migration.
- [ ] VI2. `visitors.types.ts`: `DuplicateVisitError`, `NotAllowedNowError`, `BackfillConflictError`, DTOs.
- [ ] VI3. `visitors.classifier.ts`: the pure `classifyVisitor`.
- [ ] VI4. `visitors.repository.ts`: CRUD, `findOpenForCandidateToday`, `listWaiting`, `listInside` (joined with the current round), `findCardConflicts`, `createBackfilled`.
- [ ] VI5. `buildPoolSnapshot()` helper: cards `inUse` and `active`, `interviews.listUpcoming`, `listInside` → `PoolSnapshot`.
- [ ] VI6. `checkIn` (R2): classify → verify → walk-in request → decide → persist → live events.
- [ ] VI7. `issueCardForVisit` (R3): re-decide, override path, `dueBackAt` rule, `cards.issueCard`, mark the candidate checked in, all in one transaction.
- [ ] VI8. `checkOut` (R4), `deny` (R8), `setExpectedExit` (R9).
- [ ] VI9. `markPhotoIdVerified` (R5), `listQueue` (R6), `listInside` (R7).
- [ ] VI10. `backfill` (R10) with conflict detection.
- [ ] VI11. `visitors.routes.ts` with role checks. The kiosk role may only call `check-in`.
- [ ] VI12. supertest end-to-end on the happy path: check-in → issue → check-out. Mocked services, real router.

## Done when
- `npx vitest run src/modules/visitors` is green.
- Walking through the 6-step candidate flow in `docs/ARCHITECTURE.md` works by hand on a dev stack.
