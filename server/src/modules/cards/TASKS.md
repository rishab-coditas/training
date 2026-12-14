# cards: tasks

**Depends on:** phase 0 (Prisma `Card`, `CardAssignment`), `audit`, `notifications` (`publishLive`), `auth`.
**Blocks:** `visitors` (issue/checkout), `allocation` routes (`inUse`), `jobs` (overdue), `admin` card inventory UI, `reception` UI.

## Tasks
- [ ] C1. Add the `Card` and `CardAssignment` models. Partial unique indexes: `CardAssignment(cardId) WHERE closed = false` and `CardAssignment(visitId) WHERE closed = false` (raw SQL in the migration).
- [ ] C2. `cards.types.ts`: status enum and the error classes in the spec.
- [ ] C3. `cards.repository.ts`: card and assignment queries, plus a `tx.run` helper over `prisma.$transaction`.
- [ ] C4. `cards.service.ts`: register, issue, return, markLost, markFound, retire, getInventory, countActive, findOverdue.
- [ ] C5. Map Prisma `P2002` to `CardNotAvailableError` or `DuplicateCardError`.
- [ ] C6. `cards.routes.ts` with role checks per the spec.
- [ ] C7. Seed script: register `C-01` … `C-30` (a dev and pilot helper, **not** run automatically in prod).
- [ ] C8. Integration test against a real Postgres (docker) for the concurrent-issue race. This is the one DB test worth having here.

## Done when
- `npx vitest run src/modules/cards` is green.
- Issuing the same card from two terminals at once gives one success and one `409`.
