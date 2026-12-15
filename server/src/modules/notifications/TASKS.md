# notifications: tasks

**Depends on:** phase 0 (Prisma `Notification` model), `auth` (stream endpoint needs `req.user`).
**Blocks:** `interviews` (walk-in pings), `cards`/`jobs` (overdue), `visitors` (live pool state), `reception` and `ta-portal` UIs.

## Tasks

- [ ] N1. Add the `Notification` model with an index on `(type, entityKey, createdAt)`, plus a migration.
- [ ] N2. `notifications.types.ts`: `NotificationType`, `LiveEventType`, payload types.
- [ ] N3. `sse.broadcaster.ts`: subscribe, publish, heartbeat, cleanup, `subscriberCount`.
- [ ] N4. `notifications.repository.ts`: `insert`, `findRecentOpen`, `findById`, `acknowledge`, `listOpenForRole`.
- [ ] N5. `notifications.service.ts`: `notify` (with dedupe and a personal-data guard), `acknowledge`, `listOpen`, `publishLive`.
- [ ] N6. `notifications.routes.ts`: stream, list, ack.
- [ ] N7. nginx config note: `proxy_buffering off` for `/api/notifications/stream` (goes in phase 0 `proxy/` config).

## Done when

- `npx vitest run src/modules/notifications` is green.
- A manual check with two browser tabs as RECEPTION: acknowledging in one clears it in the other.
