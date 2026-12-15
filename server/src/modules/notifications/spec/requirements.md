# notifications: requirements

## Purpose

Alerts people and keeps screens live without refreshing:

- reception sees the card counter and queue update
- TA is pinged when a walk-in needs approval
- reception is warned when a card is overdue or a rejected candidate's card is due back

It runs on-prem only: **Server-Sent Events** from Express, no email or SMS.

## Files to create

`notifications.service.ts`, `notifications.repository.ts`, `sse.broadcaster.ts`, `notifications.routes.ts`, `notifications.types.ts`

## Notification types

| Type                      | Audience      | Raised by                                            |
| ------------------------- | ------------- | ---------------------------------------------------- |
| `WALK_IN_APPROVAL_NEEDED` | TA            | interviews                                           |
| `WALK_IN_DECIDED`         | RECEPTION     | interviews                                           |
| `CARD_RETURN_EXPECTED`    | RECEPTION     | interviews (on REJECT or HR PASS)                    |
| `CARD_OVERDUE`            | RECEPTION     | jobs                                                 |
| `CARD_POOL_LOW`           | RECEPTION     | visitors (freeForOthers reaches 0)                   |
| `NO_SHOW_RELEASED`        | RECEPTION, TA | jobs                                                 |
| `IMPORT_FAILED`           | TA            | ta-import / jobs                                     |
| `VERIFICATION_FAILED`     | RECEPTION     | verification (kiosk sends the candidate to the desk) |

There are also **live events**, which are sent but not stored: `POOL_STATE_CHANGED`, `QUEUE_CHANGED`.

## Functional requirements

- **R1 `notify({ type, audienceRoles, entityKey, payload })`:**
  - Stores the notification and publishes it to subscribers whose role is in `audienceRoles`. ADMIN receives everything.
  - Returns the stored notification.
- **R2 Dedupe:** if an **unacknowledged** notification with the same `type + entityKey` was created within the last 10 min, nothing new is stored or published, and the existing one is returned. This stops the overdue job from spamming every 5 min.
- **R3 `acknowledge(id, actor)`:** sets `acknowledgedBy` and `acknowledgedAt`. Acknowledging twice does nothing. Publishes `NOTIFICATION_ACKED` so other reception screens clear it.
- **R4 `listOpen(role)`:** unacknowledged notifications for the role, newest first.
- **R5 `publishLive(event, roles)`:** pushes without storing (pool state, queue).
- **R6 SSE broadcaster:**
  - `subscribe(res, user)` sets the headers `Content-Type: text/event-stream`, `Cache-Control: no-cache`, `Connection: keep-alive`.
  - Sends a `: ping` heartbeat every 25 s.
  - Removes the subscriber on `close`.
  - `publish(event, roles)` writes `event: <type>\ndata: <json>\n\n` to matching subscribers only.
- **R7 Endpoints:**
  - `GET /api/notifications/stream` (any signed-in role)
  - `GET /api/notifications` (open list)
  - `POST /api/notifications/:id/ack`
- **R8** Payloads must not hold full phone or email. Use names and IDs only.
  - `notify` refuses a payload with a `phone`, `email` or `mobile` key, an email-shaped value, or a standalone run of 10–13 digits (spaces, hyphens and a leading `+` allowed between digits).
  - IDs that merely contain digits (UUIDs, `WALKIN-20261215-10`) are allowed.

## Non-functional

- One API process (pilot). A broadcaster interface is defined so a Postgres `LISTEN/NOTIFY` fan-out can be added if the API ever scales out.
