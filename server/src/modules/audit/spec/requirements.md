# audit: requirements

## Purpose
An append-only record of **who did what and when**: every card issue and return, check-in, verification, round result, settings change and login. Required by the privacy constraint ("keep an audit log of who issued which card").

## Functional requirements
- **R1 `record({ actor, action, entityType, entityId, details })`:**
  - Inserts one row.
  - `actor` is `{ id, role }`, or `{ id: null, role: 'SYSTEM' }` for jobs.
  - `createdAt` comes from the injected clock.
- **R2 Redaction:** before storing, `redact(details)` masks values whose key looks like personal data:
  - Keys `phone`, `email`, `idNumber`, `password`, `token`, at any depth, case-insensitive.
  - Phone and `idNumber` keep only the last 4 characters (`******3210`). Email keeps the first letter and the domain (`r***@example.com`). `password` and `token` become `[REDACTED]`, and so does an `email` value with no `@`. `null` and `undefined` pass through.
  - `redact` must not change its input.
- **R3 Append-only:** the service exposes no update or delete. The only bulk change allowed is **R5**.
- **R4 `query({ from, to, actorId, action, entityType, entityId, page, pageSize })`:**
  - ADMIN only. Newest first. `pageSize` defaults to 50 and is capped at 200.
  - Returns `{ items, total }`.
- **R5 `anonymiseOlderThan(cutoff)`:** called by the retention job. Strips `details` to `{ anonymised: true }` for rows older than the cutoff, keeping action, entity and time for statistics. Returns the number of rows changed.
- **R6 Failure policy:** if the audit insert fails, the calling business action **fails too**. It runs in the same transaction, since card issue without an audit row is not allowed. The service accepts an optional `tx` argument.
- **R7 Endpoint:** `GET /api/audit` (ADMIN) with the query filters above. _Untested: router has no HTTP test._

## Standard action names
`LOGIN_SUCCEEDED, LOGIN_FAILED, ACCOUNT_LOCKED, USER_CREATED, USER_UPDATED, SETTINGS_UPDATED, IMPORT_COMPLETED, CANDIDATE_VERIFIED_QR, CANDIDATE_VERIFIED_PHOTO_ID, VERIFICATION_FAILED, VISIT_CHECKED_IN, VISIT_CHECKED_OUT, VISIT_BACKFILLED, CARD_REGISTERED, CARD_ISSUED, CARD_RETURNED, CARD_MARKED_LOST, CARD_RETIRED, ROUND_RESULT_RECORDED, CANDIDATE_CANCELLED, VISIT_DENIED, CARD_MARKED_FOUND, WALK_IN_REQUESTED, WALK_IN_APPROVED, WALK_IN_REJECTED, NO_SHOW_MARKED, RETENTION_PURGED`

These are exported as `AuditAction` so typos fail at compile time.

## Known gaps (spec not yet met)
- **R6:** only card issue, return and mark-lost write the audit row in the same transaction. Settings, card register/found/retire, auth, interviews, visitors and ta-import audit after the change is saved, so an audit failure doesn't undo the action.
- **Task AD7:** there is no database-level guard yet (no REVOKE of UPDATE/DELETE on `AuditLog`). Append-only is enforced only by the service having no update or delete.
