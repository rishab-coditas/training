# visitors: requirements

## Purpose
Covers each person's **visit**, from arrival to exit. This is the module that ties the others together: it classifies the visitor, uses `verification`, asks `allocation` for a decision, and hands off to `cards` for the physical card.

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
  1. Classify (R1). For interviews, look up the candidate (`interviews.findScheduledCandidate`) and verify (`verification.verifyQr` if a QR is given). A QR that fails verification is treated as no QR: the visitor falls back to the phone lookup and, if found, gets VERIFY.
     - A name is required unless the candidate is on the sheet. A walk-in needs a phone. A malformed phone is 422.
  2. A candidate with an open visit today throws `DuplicateVisitError`.
  3. `WALK_IN_PENDING` → `interviews.requestWalkIn`. If that fails, the visit is marked DENIED.
  4. Build the pool snapshot (cards `inUse`, `interviews.listUpcoming`, the inside list) and call `allocation.decideCardRequest`.
  5. Create the visit as WAITING with `priorityTier`, `verificationMethod` (QR, PHOTO_ID or NONE), `channel` (taken from the caller's role, not the body) and `arrivedAt`.
  6. Return `{ visit, decision, queuePosition, waitEstimateMinutes }`. The kiosk shows this to the visitor. The route trims `visit` to `{ id, fullName, visitorType, status }`, since the kiosk is a public screen.
  7. Publish `QUEUE_CHANGED`. If `freeForOthers` is 0 and a tier-3 visitor is waiting, `notify CARD_POOL_LOW` (RECEPTION, ADMIN; entity key `pool`).
- **R3 `issueCardForVisit({ visitId, cardCode }, actor)`** (reception scans a card):
  - The visit must be WAITING (`VisitStateError` otherwise). For a candidate, the candidate's state is checked **before** the card moves: SCHEDULED, WALK_IN_APPROVED or NO_SHOW (see interviews R5); anything else fails and no card is issued.
  - Re-checks the allocation decision at that moment. If it is no longer `ISSUE`, throws `NotAllowedNowError` with the reason. Reception can override a **WAIT** with `override: true` and a required `reason`, which is audited. VERIFY and AWAIT_APPROVAL can't be overridden.
  - `dueBackAt = now + maxStayMinutes[visitorType]`, and for candidates `max(that, lastRoundEnd + 30 min)`.
  - Calls `cards.issueCard`. Visit → CHECKED_IN, `checkedInAt = now`, `expectedExitAt = dueBackAt`. Candidate → CHECKED_IN.
  - Audit `VISIT_CHECKED_IN`. Publish `QUEUE_CHANGED`.
- **R4 `checkOut({ cardCode }, actor)`:**
  - `cards.returnCard`. Visit → CHECKED_OUT with `checkedOutAt`. `Candidate.visitId` is cleared.
  - A candidate still CHECKED_IN (left without a recorded result) stays CHECKED_IN, and the visit is flagged `leftWithoutResult` for TA.
  - Audit `VISIT_CHECKED_OUT`.
- **R5 `markPhotoIdVerified(visitId, ...)`:** calls `verification.verifyPhotoId`, sets `verificationMethod = PHOTO_ID`, and recomputes the decision so the visitor moves from VERIFY to ISSUE or WAIT. Only for a WAITING candidate visit.
- **R6 `listQueue()`:** WAITING visits ranked by `allocation.rankQueue`, each with `queuePosition`, its current decision and wait estimate. Phone is sent only as `phoneLast4`.
- **R7 `listInside()`:** CHECKED_IN visits with their card code, `overdue` flag and current round (for candidates), used both for the reception screen and for allocation's `inside` input. Phone is sent only as `phoneLast4`. A visit with no `expectedExitAt` counts as leaving 60 min after check-in. _Untested: no test calls listInside._
- **R8 `deny(visitId, reason, actor)`:** WAITING → DENIED, for example when a vendor leaves. Clears `Candidate.visitId`. Audit `VISIT_DENIED`. _Untested: no test calls deny._
- **R9 `setExpectedExit(visitId, at)`:** used by `interviews` on a REJECT or HR PASS. Updates `Visit.expectedExitAt` **and** calls `cards.setDueBack(visitId, at)`, so the overdue job uses the new time and not the original 7 h.
  - `at = null` (an edit took the result back) restores the normal due time.
  - The card's due time moves only while the visit is CHECKED_IN. Publishes `POOL_STATE_CHANGED`.
- **R10 `findById(visitId)`:** the visit with name and visitor type. Used by the `overdue-cards` job to build the alert text. _Untested: no test calls findById._
- **R11 `backfill(entries[], actor)`** (paper register after an outage):
  - RECEPTION (and ADMIN). Each entry is `{ fullName, phone?, visitorType, cardCode, checkedInAt, checkedOutAt? }`. Times in the future, and a check-out at or before check-in, are refused.
  - Backfilled visits are never linked to a candidate.
  - Creates visits with `backfilled = true` and card assignments with past times. Entries still open leave the card ISSUED, due back 60 min after check-in.
  - Rejects an entry whose card was in use by another visit in the same time range (`BackfillConflictError`, listing the rows).
  - Audit `VISIT_BACKFILLED`.
- **R12 Endpoints:** _Untested: only check-in, queue, issue-card and check-out are exercised over HTTP (candidate-flow.db.test.ts); photo-id, deny, inside and backfill are not._
  - `POST /api/visits/check-in` (KIOSK, RECEPTION)
  - `POST /api/visits/:id/issue-card` (RECEPTION)
  - `POST /api/visits/check-out` (RECEPTION)
  - `POST /api/visits/:id/photo-id` (RECEPTION)
  - `POST /api/visits/:id/deny` (RECEPTION)
  - `GET /api/visits/queue` (RECEPTION)
  - `GET /api/visits/inside` (RECEPTION, TA)
  - `POST /api/visits/backfill` (RECEPTION)
- **R13 `walkInDecided(visitId, approved, actor)`:** called by `interviews` when TA decides a walk-in. Approved → the visit moves to tier 2. Rejected → DENIED, audit `VISIT_DENIED`. _Untested: no test calls walkInDecided._

## Open assumptions
ASM-7, ASM-10–ASM-12. The kiosk **does not hand out cards**: it tells the visitor to collect one at reception. A card dispenser is out of scope.

## Known gaps (spec not yet met)
- **R3 (task VI7):** the card issue isn't one transaction. `cards.issueCard` commits on its own; the visit update, `markCheckedIn` and the audit run afterwards.
- **R11:** the backfill conflict check runs before, not inside, the transaction that writes the rows.
- **R2 step 2:** the open-visit check isn't limited to today, so an open visit left from an earlier day also blocks check-in.
- Open question: a NO_SHOW candidate who arrives later isn't matched (`findScheduledCandidate` and `verifyQr` both refuse NO_SHOW), so they register as a walk-in, vendor or other. Decide whether that's intended.
