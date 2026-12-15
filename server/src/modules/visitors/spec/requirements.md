# visitors: requirements

## Purpose
Covers each person's **visit**, from arrival to exit. This is the module that ties the others together: it classifies the visitor, uses `verification`, asks `allocation` for a decision, and hands off to `cards` for the physical card.

## Files to create
`visitors.classifier.ts`, `visitors.service.ts`, `visitors.repository.ts`, `visitors.routes.ts`, `visitors.types.ts`

## Visit status
`WAITING → CHECKED_IN → CHECKED_OUT`, or `WAITING → DENIED` (left without a card, or a walk-in rejected).
A visit becomes **CHECKED_IN only when a card is issued**, because the card is what gets the person past the gate.

## Functional requirements
- **R1 `classifyVisitor(input, lookup)`**, pure:
  - Input: `{ declaredPurpose: 'INTERVIEW' | 'DELIVERY' | 'VENDOR_WORK' | 'OTHER', qrToken?, phone?, verifiedCandidate? }`
  - Output: `{ visitorType, kind, candidateId? }`, where `kind` is one of allocation's request kinds:
    - Verified QR or matched scheduled candidate → `CANDIDATE` / `SCHEDULED_CANDIDATE` (or `WALK_IN_APPROVED`)
    - Declared `INTERVIEW` but not on the sheet → `CANDIDATE` / `WALK_IN_PENDING`
    - `DELIVERY` / `VENDOR_WORK` → `VENDOR` / `VENDOR`
    - `OTHER` → `OTHER` / `OTHER`
  - **A phone match on the sheet wins over the declared purpose.** A candidate who taps "Delivery" by mistake is still treated as a candidate. It's the sheet, not the visitor's own claim, that decides.
- **R2 `checkIn(input, actor)`** (kiosk or reception):
  1. Classify (R1). For interviews, look up the candidate (`interviews.findScheduledCandidate`) and verify (`verification.verifyQr` if a QR is given).
  2. A candidate with an open visit today throws `DuplicateVisitError`.
  3. `WALK_IN_PENDING` → `interviews.requestWalkIn`.
  4. Build the pool snapshot (cards `inUse`, `interviews.listUpcoming`, the inside list) and call `allocation.decideCardRequest`.
  5. Create the visit as WAITING with `priorityTier`, `verificationMethod` (QR, PHOTO_ID or NONE), `channel` and `arrivedAt`.
  6. Return `{ visit, decision, queuePosition, waitEstimateMinutes }`. The kiosk shows this to the visitor.
  7. Publish `QUEUE_CHANGED`. If `freeForOthers` is 0 and a tier-3 visitor is waiting, `notify CARD_POOL_LOW`.
- **R3 `issueCardForVisit({ visitId, cardCode }, actor)`** (reception scans a card):
  - Re-checks the allocation decision at that moment. If it is no longer `ISSUE`, throws `NotAllowedNowError` with the reason. Reception can override with `override: true` and a `reason`, which is audited.
  - `dueBackAt = now + maxStayMinutes[visitorType]`, and for candidates `max(that, lastRoundEnd + 30 min)`.
  - Calls `cards.issueCard`. Visit → CHECKED_IN, `checkedInAt = now`, `expectedExitAt = dueBackAt`. Candidate → CHECKED_IN.
  - Audit `VISIT_CHECKED_IN`. Publish `QUEUE_CHANGED`.
- **R4 `checkOut({ cardCode }, actor)`:**
  - `cards.returnCard`. Visit → CHECKED_OUT with `checkedOutAt`.
  - A candidate still CHECKED_IN (left without a recorded result) stays CHECKED_IN, and the visit is flagged `leftWithoutResult` for TA.
  - Audit `VISIT_CHECKED_OUT`.
- **R5 `markPhotoIdVerified(visitId, ...)`:** calls `verification.verifyPhotoId`, sets `verificationMethod = PHOTO_ID`, and recomputes the decision so the visitor moves from VERIFY to ISSUE or WAIT.
- **R6 `listQueue()`:** WAITING visits ranked by `allocation.rankQueue`, each with its current decision and wait estimate.
- **R7 `listInside()`:** CHECKED_IN visits with their current round (for candidates), used both for the reception screen and for allocation's `inside` input.
- **R8 `deny(visitId, reason, actor)`:** WAITING → DENIED, for example when a vendor leaves.
- **R9 `setExpectedExit(visitId, at)`:** used by `interviews` on a REJECT or HR PASS. Updates `Visit.expectedExitAt` **and** calls `cards.setDueBack(visitId, at)`, so the overdue job uses the new time and not the original 7 h.
- **R10 `findById(visitId)`:** the visit with name and visitor type. Used by the `overdue-cards` job to build the alert text.
- **R11 `backfill(entries[], actor)`** (paper register after an outage):
  - RECEPTION only. Each entry is `{ fullName, phone?, visitorType, cardCode, checkedInAt, checkedOutAt? }`.
  - Creates visits with `backfilled = true` and card assignments with past times. Entries still open leave the card ISSUED.
  - Rejects an entry whose card was in use by another visit in the same time range (`BackfillConflictError`, listing the rows).
  - Audit `VISIT_BACKFILLED`.
- **R12 Endpoints:**
  - `POST /api/visits/check-in` (KIOSK, RECEPTION)
  - `POST /api/visits/:id/issue-card` (RECEPTION)
  - `POST /api/visits/check-out` (RECEPTION)
  - `POST /api/visits/:id/photo-id` (RECEPTION)
  - `POST /api/visits/:id/deny` (RECEPTION)
  - `GET /api/visits/queue` (RECEPTION)
  - `GET /api/visits/inside` (RECEPTION, TA)
  - `POST /api/visits/backfill` (RECEPTION)

## Open assumptions
ASM-7, ASM-10–ASM-12. The kiosk **does not hand out cards**: it tells the visitor to collect one at reception. A card dispenser is out of scope.
