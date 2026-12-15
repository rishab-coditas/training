# Visitor Registry: Architecture

## Problem

Reception hands out a pool of **30 visitor cards** to interview candidates and other visitors, by priority. The business problem and its requirements (`BR-1`…`BR-4`) are in [`docs/product/BRD.md`](../product/BRD.md); constraints on every module are in [`docs/product/NFR.md`](../product/NFR.md).

## Stack (decided)

| Layer | Choice | Notes | Why |
|---|---|---|---|
| Front end | **Next.js** (App Router, TypeScript) | UI only. No business logic in Next route handlers. | [ADR-001](../adr/ADR-001-express-api-next-ui.md) |
| API | **Node.js + Express** (TypeScript) | All business rules live here. | [ADR-001](../adr/ADR-001-express-api-next-ui.md) |
| Database | **PostgreSQL 16** | Schema and migrations via **Prisma**. | [ADR-002](../adr/ADR-002-postgres-prisma.md) |
| Background jobs | **pg-boss** | A Postgres-backed queue, so there's no Redis to run on-prem. | [ADR-003](../adr/ADR-003-pg-boss-jobs.md) |
| Live updates | Server-Sent Events (SSE) from Express | Card counter, queue and alerts. | [ADR-004](../adr/ADR-004-sse-live-updates.md) |
| Validation | **zod** | Request schemas shared by server and client in `shared/src/api.ts`. | [ADR-005](../adr/ADR-005-shared-zod-contract.md) |
| Tests | **Vitest** (server and client), **supertest** (HTTP), **React Testing Library** (client) | Unit tests fake the repositories, so they need no database. `*.db.test.ts` run against a real Postgres (`npm run test:db`). | — |
| Deploy | **Docker Compose** on one on-prem VM | Services: `client`, `server`, `postgres`, `proxy` (nginx). Reachable only on the office LAN. | [ADR-006](../adr/ADR-006-compose-on-prem-vm.md) |

## Code layout

The whole repository (docs, changes, agent instructions) is mapped in [`docs/FACTORY.md`](../FACTORY.md). The code:

```
server/src/modules/<module>/    ← Express API
client/src/modules/<module>/    ← Next.js app
shared/src/                     ← pure code used by both: enums, the HTTP request contract (api.ts), capacity maths, round validation
```

Each module folder holds `spec/requirements.md`, `tests/` and `TASKS.md` next to its code.

Every server module follows the same layering:

```
<module>.routes.ts      Express router: HTTP ↔ service, zod validation, requireRole
<module>.service.ts     business rules; created via createXService(deps) for DI
<module>.repository.ts  Prisma queries only
<module>.types.ts       exported types and errors
```

Services take their collaborators (repositories, `clock`, `audit`, `notifications`) as arguments. That way the unit tests pass in fakes and never touch Postgres. `clock.now()` is injected everywhere, because the allocation rules depend on time.

## Modules

### Server (`server/src/modules`)

| # | Module | Responsibility | Depends on |
|---|---|---|---|
| 1 | `auth` | Users, roles (ADMIN, RECEPTION, TA, INTERVIEWER, KIOSK), login, JWT in an httpOnly cookie, `requireRole` middleware, lockout | — |
| 2 | `settings` | All tunable parameters (buffer, hold-back, show-up rate, pass rates…) with defaults and validation | auth, audit |
| 3 | `audit` | Append-only audit log: who issued which card, who changed what; PII redaction; anonymisation for retention | — |
| 4 | `notifications` | Store and push alerts to roles over SSE; dedupe | — |
| 5 | `cards` | The 30-card inventory (barcode per card), issue/return, lost/retired, overdue detection | audit, notifications |
| 6 | `ta-import` | Parse Excel/CSV upload, watched folder, optional Google Sheets pull; validate fixed columns; idempotent upsert of candidates and rounds | interviews (repo), audit |
| 7 | `interviews` | Candidates, rounds, round results (pass/reject/hold), walk-in approval, no-show marking | audit, notifications, settings |
| 8 | `verification` | Signed QR invite token (HMAC), kiosk verification, photo-ID fallback at the desk | interviews, audit |
| 9 | `allocation` | **Core engine, pure functions.** Reservations, free-for-others, priority tiers, queue ranking, expected returns, wait estimate, TA booking cap | settings (values only) |
| 10 | `visitors` | Visits: classification, check-in (kiosk/reception), check-out, waiting queue, paper-register backfill | interviews, verification, allocation, cards, notifications, audit |
| 11 | `jobs` | Scheduled work: no-show release, overdue-card alerts, sheet sync, retention purge | interviews, cards, ta-import, notifications, audit |

### Client (`client/src/modules`)

| # | Module | Users | Responsibility |
|---|---|---|---|
| 12 | `shell` | all | Login, session, role guard, API client, layout, SSE hook |
| 13 | `kiosk` | visitors (tablet) | Self check-in: scan QR invite, or register as vendor/other; shows the next step |
| 14 | `reception` | reception | Live card counter, ranked waiting queue, issue/return by barcode scan, photo-ID verification, overdue alerts, paper backfill |
| 15 | `ta-portal` | TA, interviewers | Upload the sheet, view today's schedule, record round results, approve walk-ins, booking-cap planner, invite QR export |
| 16 | `admin` | admin | Settings, users, card inventory, audit log viewer |

## Data model (summary; `server/prisma/schema.prisma` is authoritative)

```
User(id, name, email, passwordHash, role, active, failedLogins, lockedUntil, createdAt)
Setting(key PK, value JSONB, updatedBy, updatedAt)
ImportBatch(id, source, fileName, rowCount, errorCount, status, errors JSONB, createdBy, createdAt)
Candidate(id, externalId UNIQUE, fullName, phone, email, interviewDate, status, visitId?, sourceBatchId, createdAt)
   visitId: the open visit, set by markCheckedIn
   status: SCHEDULED | WALK_IN_PENDING | WALK_IN_APPROVED | CHECKED_IN | REJECTED | COMPLETED | NO_SHOW | CANCELLED
InterviewRound(id, candidateId, roundType, scheduledStart, scheduledEnd, panel, result, resultBy, resultAt)
   roundType: LVL1 | LVL2 | MANAGERIAL | HR      result: PENDING | PASS | REJECT | HOLD | CANCELLED
Visit(id, visitorType, candidateId?, fullName, phone, company, purpose, hostName, channel,
      priorityTier, verificationMethod, status, arrivedAt, checkedInAt, checkedOutAt, expectedExitAt, backfilled, createdBy)
   visitorType: CANDIDATE | VENDOR | OTHER   status: WAITING | CHECKED_IN | CHECKED_OUT | DENIED
Card(id, code UNIQUE, label, status, createdAt)          status: AVAILABLE | ISSUED | LOST | RETIRED
CardAssignment(id, cardId, visitId, issuedAt, issuedBy, dueBackAt, returnedAt, returnedTo)
   partial unique index: one open assignment per card, one open assignment per visit
Notification(id, type, audienceRoles[], entityKey, payload JSONB, createdAt, acknowledgedBy, acknowledgedAt)
AuditLog(id, actorUserId, action, entityType, entityId, details JSONB, createdAt)
```

## HTTP error contract

Every error response has the body `{ "error": { "code": string, "message": string, "fields"?: string[] } }`. `message` is safe to show to staff. A central Express error handler maps domain errors:

| Error class (module) | HTTP | `code` |
|---|---|---|
| zod failure / `SettingsValidationError` | 422 | `VALIDATION` (with `fields`) |
| missing or invalid session | 401 | `UNAUTHENTICATED` |
| `ForbiddenError`, role check | 403 | `FORBIDDEN` |
| `InvalidCredentialsError` (auth) | 401 | `INVALID_CREDENTIALS` |
| `AccountLockedError` (auth) | 423 | `LOCKED` |
| `CardNotFoundError` (cards) | 404 | `CARD_NOT_FOUND` |
| `CardNotAvailableError` (cards) | 409 | `CARD_NOT_AVAILABLE` |
| `CardNotIssuedError` (cards) | 409 | `CARD_NOT_ISSUED` |
| `VisitAlreadyHasCardError` (cards) | 409 | `VISIT_HAS_CARD` |
| `DuplicateCardError` (cards) | 409 | `DUPLICATE_CARD` |
| `NotAllowedNowError` (visitors) | 409 | `NOT_ALLOWED_NOW` (message = allocation reason) |
| `DuplicateVisitError` (visitors) | 409 | `DUPLICATE_VISIT` |
| `BackfillConflictError` (visitors) | 409 | `BACKFILL_CONFLICT` (with `fields` = row numbers) |
| `InvalidStateError` (interviews), `VisitStateError` (visitors) | 409 | `INVALID_STATE` |
| `DuplicateUserError` (auth) | 409 | `DUPLICATE_USER` |
| `SourceDisabledError` (ta-import) | 409 | `SOURCE_DISABLED` |
| `NotFoundError`, `UserNotFoundError` | 404 | `NOT_FOUND` / `USER_NOT_FOUND` |
| `UnsupportedFileError`, `MissingColumnsError`, `FileTooLargeError` (ta-import) | 400 / 400 / 413 | `UNSUPPORTED_FILE` / `MISSING_COLUMNS` / `FILE_TOO_LARGE` |
| anything else | 500 | `INTERNAL` (message is generic; details only in server logs) |

## The allocation model (summary; full detail in `allocation/spec`)

```
physicallyAvailable = totalCards − inUse
reservedRaw         = ceil( #candidates not checked in, due in [now − noShowRelease, now + holdBack] × showUpRate )
reserved            = min(reservedRaw, max(0, physicallyAvailable − minOtherVisitorCards))
freeForOthers       = physicallyAvailable − reserved

Priority: 1 scheduled+verified · 2 walk-in approved by TA · 3 vendor/other · 4 walk-in awaiting approval
Tier 1–2 → card if physicallyAvailable > 0 (they may take held cards)
Tier 3   → card if freeForOthers > 0, otherwise wait with an ETA
Tier 4   → wait in the lobby, TA is pinged

expectedStay   = Σ share leaving after round r × time inside   (≈ 2.975 h with default pass rates)
bookingCap/hr  = floor((totalCards − otherVisitorBuffer) / expectedStay)  (= 8 with defaults)
```

## Request flow (happy path, candidate)

This flow is an automated test: `server/src/modules/visitors/tests/candidate-flow.db.test.ts`.

1. TA uploads the sheet, and `ta-import` creates the candidates and rounds.
2. The invite carries a signed QR code (`verification`).
3. The candidate scans it at the kiosk. `visitors.checkIn` classifies the visitor, verifies the QR, asks `allocation.decide` and creates a WAITING visit.
4. Reception sees the visit at the top of the queue, scans a physical card and `cards.issue` ties the card to the visit.
5. The interviewer records each round's result. On REJECT, reception is told to expect the card back within 15 min.
6. At the exit, reception scans the card. `visitors.checkOut` calls `cards.return`, which closes the visit and pushes the new count over SSE.

## On-prem and privacy constraints

Listed as `NFR-1`…`NFR-7` in [`docs/product/NFR.md`](../product/NFR.md). See [`OPEN-ASSUMPTIONS.md`](../product/OPEN-ASSUMPTIONS.md) for the numbers still waiting on the business.
