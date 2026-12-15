# cards: tasks

**Depends on:** phase 0 (Prisma `Card`, `CardAssignment`), `audit`, `notifications` (`publishLive`), `auth`.
**Blocks:** `visitors` (issue/checkout), `allocation` routes (`inUse`), `jobs` (overdue), `admin` card inventory UI, `reception` UI.

## Tasks
- [x] C1. Add the `Card` and `CardAssignment` models. Partial unique indexes: `CardAssignment(cardId) WHERE closed = false` and `CardAssignment(visitId) WHERE closed = false` (raw SQL in the migration).
  - Done in the phase 0 `init` migration, which created every model.
- [x] C2. `cards.types.ts`: status enum and the error classes in the spec.
- [x] C3. `cards.repository.ts`: card and assignment queries, plus a `tx.run` helper over `prisma.$transaction`.
  - Done differently: the transaction helper is `lib/tx.ts`.
- [x] C4. `cards.service.ts`: register, issue, return, markLost, markFound, retire, getInventory, countActive, findOverdue.
- [x] C5. Map Prisma `P2002` to `CardNotAvailableError` or `DuplicateCardError`.
- [x] C6. `cards.routes.ts` with role checks per the spec.
  - Done differently: issue and return are visit endpoints (`/api/visits`). See cards R12.
- [x] C7. Seed script: register `C-01` … `C-30` (a dev and pilot helper, **not** run automatically in prod).
- [x] C8. Integration test against a real Postgres (docker) for the concurrent-issue race. This is the one DB test worth having here.
  - `cards.db.test.ts`, run by `npm run test:db`.

## Done when
- `npx vitest run src/modules/cards` is green. **Automated** (`npm test`).
- Issuing the same card from two terminals at once gives one success and one `409`. **Automated** at service level (`cards.db.test.ts`).

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
