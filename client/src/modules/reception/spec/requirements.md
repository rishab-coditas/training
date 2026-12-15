# reception (client): requirements

## Purpose
The reception desk console, used all day on a PC with a USB barcode scanner. At a glance it has to answer **"how many cards can I give out, and to whom next?"**, and issuing or returning a card should take one scan.

## Route
`/reception`, role `RECEPTION`

## Layout
```
┌──────────────── Pool counter ────────────────┐ ┌──── Alerts ────┐
│ Total 30 · In use 24 · Held 3 · Free 3 ●live │ │ C-07 overdue…  │
└──────────────────────────────────────────────┘ │ Walk-in ok…    │
┌──────── Waiting queue (ranked) ───────┐ ┌───── Scan box ──────┐
│ 1 Asha Rao  Candidate T1  READY      │ │ [ scan card… ]      │
│ 2 Vikram    Walk-in   T4  AWAIT TA   │ │ mode: Issue|Return  │
│ 3 Courier   Vendor    T3  WAIT ~15m  │ └─────────────────────┘
└──────────────────────────────────────┘ [Inside now] [Register visitor] [Backfill]
```

## Functional requirements
- **R1 `PoolCounter`:**
  - Shows total, in use, held for candidates (`reserved`), free for others and the live status dot.
  - When `freeForOthers` is 0, the "Free" tile shows a warning (role `status`, text "No cards free for other visitors").
  - When `physicallyAvailable` is 0, it shows "All cards in use".
- **R2 `QueueList`:**
  - Ranked as received from `GET /api/visits/queue`. Each row shows its position, name, visitor type and tier badge.
  - Status label by decision:

    | decision | label |
    |---|---|
    | ISSUE | READY |
    | WAIT | WAIT ~N min, or WAIT |
    | VERIFY | CHECK ID |
    | AWAIT_APPROVAL | AWAITING TA |

  - Clicking a row selects it (`onSelect(visitId)`).
- **R3 `ScanBox`:**
  - Auto-focused, for keyboard-wedge input. Enter submits the trimmed value and clears the box. Empty input is ignored.
  - Has a mode toggle **Issue | Return** (default Issue). F2 switches mode.
  - Issue mode needs a selected visit. Otherwise it shows "Select a visitor first".
- **R4 Issue (in `ReceptionConsole`; `IssueCardDialog` is the override dialog):**
  - Calls `api.issueCard(visitId, cardCode)`.
  - On `409 NOT_ALLOWED_NOW`, shows the server's reason and an **Override** button. Override asks for a reason (required) and resends with `{ override: true, reason }`.
  - On `CARD_NOT_AVAILABLE`, shows "Card C-07 is already issued — scan another".
  - `CARD_NOT_FOUND`, `VISIT_HAS_CARD` and (on return) `CARD_NOT_ISSUED` each show their own toast.
  - A selected VERIFY row shows a **Check photo ID** button that opens R6.
- **R5 Return (Return mode):** calls `api.checkOut(cardCode)` and shows a toast: "C-07 returned" or "C-07 returned, 12 min overdue".
- **R6 `PhotoIdDialog`:**
  - For a VERIFY row: ID type select and "Last 4 characters" input (max length 4, letters and digits only).
  - Calls `api.photoId(visitId, { idType, idLast4 })`.
- **R7 `AlertsPanel`:** open notifications, newest first, with an **Acknowledge** button each (`api.ack(id)`). Overdue alerts show the card code and minutes.
- **R8 `RegisterVisitorForm`:** the same fields as the kiosk vendor form plus "Interview" purpose, submitted with `channel: 'RECEPTION'`. _Untested: RegisterVisitorForm has no test._
- **R9 `InsideList`:** who holds which card, since when, due back, and the current round for candidates. Overdue rows are highlighted. _Untested: InsideList has no test._
- **R10 `BackfillForm`:** _Untested: BackfillForm has no test._
  - Shown with a banner "Use after a system outage to enter the paper register".
  - Rows of name, type, card, time in and time out. Server conflicts are shown next to the row numbers.
- **R11 Live:** `useReceptionLive` subscribes to `POOL_STATE_CHANGED`, `QUEUE_CHANGED`, alert types and `NOTIFICATION_ACKED`, and refetches the affected panel. It also polls every 60 s as a safety net, and refetches every panel when the stream reconnects. _Untested: useReceptionLive has no test._
- **R12 Offline banner:** if the event stream has been `reconnecting` for more than 30 s, a red banner reads "Connection lost — switch to the paper register".

## Known gaps (spec not yet met)
- **R4:** the `CARD_NOT_AVAILABLE` text always says "already issued", even for a LOST or RETIRED card (the server's message tells them apart).
- **R4:** Override is offered for every `NOT_ALLOWED_NOW`, but the server accepts it only when the decision is WAIT (visitors R3). On a VERIFY or AWAIT_APPROVAL row it always fails.
- **R7:** alert text expects fields several payloads don't carry. `CARD_RETURN_EXPECTED` sends no name or card ("A visitor is finished"), `NO_SHOW_RELEASED` sends `names[]` but the client reads `name`, and `VERIFICATION_FAILED` and `WALK_IN_DECIDED` carry no name. Only `CARD_OVERDUE` matches.
- No UI yet for `POST /api/visits/:id/deny` or for marking a card lost, though both are RECEPTION actions.
- `useReceptionLive`, `InsideList`, `RegisterVisitorForm` and `BackfillForm` have no tests.
