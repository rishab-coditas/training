# notifications: tasks

**Depends on:** phase 0 (Prisma `Notification` model), `auth` (stream endpoint needs `req.user`).
**Blocks:** `interviews` (walk-in pings), `cards`/`jobs` (overdue), `visitors` (live pool state), `reception` and `ta-portal` UIs.

## Tasks

- [x] N1. Add the `Notification` model with an index on `(type, entityKey, createdAt)`, plus a migration.
  - Done in the phase 0 `init` migration, which created every model.
- [ ] N2. `notifications.types.ts`: `NotificationType`, `LiveEventType`, payload types.
  - Partial: no per-type payload types.
- [x] N3. `sse.broadcaster.ts`: subscribe, publish, heartbeat, cleanup, `subscriberCount`.
- [x] N4. `notifications.repository.ts`: `insert`, `findRecentOpen`, `findById`, `acknowledge`, `listOpenForRole`.
- [x] N5. `notifications.service.ts`: `notify` (with dedupe and a personal-data guard), `acknowledge`, `listOpen`, `publishLive`.
- [x] N6. `notifications.routes.ts`: stream, list, ack.
- [x] N7. nginx config note: `proxy_buffering off` for `/api/notifications/stream` (goes in phase 0 `proxy/` config).

## Done when
- `npx vitest run src/modules/notifications` is green. **Automated** (`npm test`).
- Two browser tabs as RECEPTION: acknowledging in one clears it in the other. **Manual, not yet recorded.**

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
