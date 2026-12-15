# cards: requirements

## Purpose
Tracks the physical card pool (30 at launch). Every card has a barcode or QR sticker read by a USB scanner. Each card is **bound to exactly one visit** between issue and return. Since nobody can leave without returning their card, the "in use" count stays accurate. That's what the whole allocation model relies on.

## Files to create
`cards.service.ts`, `cards.repository.ts`, `cards.routes.ts`, `cards.types.ts`

## Card lifecycle
```
AVAILABLE ──issue──▶ ISSUED ──return──▶ AVAILABLE
    │                   │
    │                   └──markLost──▶ LOST ──found──▶ AVAILABLE
    └──retire──▶ RETIRED (terminal)
```

## Functional requirements
- **R1 `registerCard({ code, label }, actor)`:** creates an AVAILABLE card. A duplicate `code` throws `DuplicateCardError`. Audit: `CARD_REGISTERED`.
- **R2 `issueCard({ cardCode, visitId, dueBackAt }, actor)`:**
  - An unknown code throws `CardNotFoundError`.
  - A card that isn't AVAILABLE throws `CardNotAvailableError` with the current status.
  - A visit that already holds an open card throws `VisitAlreadyHasCardError`.
  - Creates a `CardAssignment` and sets the card to ISSUED, in **one transaction** with the audit row (`CARD_ISSUED`).
  - If two receptionists scan the same card at once, the database's partial unique index makes the second fail with `CardNotAvailableError`. The repository's unique-violation error is mapped.
  - Publishes `POOL_STATE_CHANGED`.
- **R3 `returnCard({ cardCode }, actor)`:**
  - The card must be ISSUED, or `CardNotIssuedError` is thrown.
  - Closes the open assignment (`returnedAt`, `returnedTo`) and sets the card to AVAILABLE.
  - Returns `{ visitId, assignmentId, overdueMinutes }`, where `overdueMinutes` is 0 if returned on time.
  - Audit: `CARD_RETURNED`. Publishes `POOL_STATE_CHANGED`.
- **R4 `markLost(cardCode, actor)`:** ISSUED or AVAILABLE → LOST. An open assignment is closed with `returnedAt = null` and `lost = true`, so the visit can still be checked out by reception. ADMIN or RECEPTION. Audit.
- **R5 `markFound(cardCode, actor)`:** LOST → AVAILABLE. ADMIN only.
- **R6 `retireCard(cardCode, actor)`:** AVAILABLE → RETIRED. ADMIN only. A card that is ISSUED cannot be retired.
- **R7 `getInventory()`:** `{ total, available, issued, lost, retired }`. `total` counts active cards (everything except RETIRED). LOST cards count towards total but can't be issued. Allocation uses `totalCards = available + issued`, so lost cards shrink the pool.
- **R8 `countActive()`:** `available + issued`. Settings uses it to validate the buffer.
- **R9 `findOverdue(now)`:** open assignments where `dueBackAt < now`, with card code, visit ID and minutes overdue.
- **R10 `countInUse()`:** the number of open assignments. This is allocation's `inUse`.
- **R11 `setDueBack(visitId, at)`:** moves `dueBackAt` on the visit's open assignment. `visitors` calls it when a REJECT or HR PASS makes the card due back early, so the `overdue-cards` job flags it on time. Does nothing if the visit has no open card.
- **R12 Endpoints:**
  - `GET /api/cards` (ADMIN, RECEPTION): list and inventory
  - `POST /api/cards` (ADMIN)
  - `POST /api/cards/:code/issue` (RECEPTION)
  - `POST /api/cards/:code/return` (RECEPTION)
  - `POST /api/cards/:code/lost`
  - `POST /api/cards/:code/found`
  - `POST /api/cards/:code/retire`

## Non-functional
- Scanner input is the card code followed by Enter. Codes are trimmed and upper-cased before lookup.
- `dueBackAt` is decided by the caller (`visitors`) from `maxStayMinutes`. This module has no visitor-type logic.
