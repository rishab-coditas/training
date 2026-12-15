# visitors: tasks

**Depends on:** `allocation`, `cards`, `interviews`, `verification`, `notifications`, `audit`, `settings`, `auth`. **Build this after all of them.**
**Blocks:** `kiosk` and `reception` UIs, the allocation routes' `inside` input, `jobs` retention.

## Tasks
- [x] VI1. Add the `Visit` model with indexes `(status)`, `(candidateId, arrivedAt)`, `(arrivedAt)`. A migration.
  - Done in the phase 0 `init` migration, which created every model.
- [x] VI2. `visitors.types.ts`: `DuplicateVisitError`, `NotAllowedNowError`, `BackfillConflictError`, DTOs.
- [x] VI3. `visitors.classifier.ts`: the pure `classifyVisitor`.
- [x] VI4. `visitors.repository.ts`: CRUD, `findOpenForCandidateToday`, `listWaiting`, `listInside` (joined with the current round), `findCardConflicts`, `createBackfilled`.
  - Done differently: the current-round join is in the service.
- [x] VI5. `buildPoolSnapshot()` helper: cards `inUse` and `active`, `interviews.listUpcoming`, `listInside` → `PoolSnapshot`.
- [x] VI6. `checkIn` (R2): classify → verify → walk-in request → decide → persist → live events.
- [ ] VI7. `issueCardForVisit` (R3): re-decide, override path, `dueBackAt` rule, `cards.issueCard`, mark the candidate checked in, all in one transaction.
  - Partial: not one transaction (see the spec's known gaps).
- [x] VI8. `checkOut` (R4), `deny` (R8), `setExpectedExit` (R9).
- [x] VI9. `markPhotoIdVerified` (R5), `listQueue` (R6), `listInside` (R7).
- [x] VI10. `backfill` (R11) with conflict detection.
- [x] VI11. `visitors.routes.ts` with role checks. The kiosk role may only call `check-in`.
- [x] VI12. supertest end-to-end on the happy path: check-in → issue → check-out. Mocked services, real router.
  - Done differently: `candidate-flow.db.test.ts` runs the real router and services against Postgres.

## Done when
- `npx vitest run src/modules/visitors` is green. **Automated** (`npm test`).
- The 6-step candidate flow in `docs/architecture/ARCHITECTURE.md` works. **Automated** (`candidate-flow.db.test.ts`, `npm run test:db`).

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
