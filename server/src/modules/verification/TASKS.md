# verification: tasks

**Depends on:** `interviews` (`findByExternalId`), `settings` (timezone), `audit`, `notifications`, `auth`.
**Blocks:** `visitors` (check-in needs `verified`), `kiosk` UI scan flow, `ta-portal` invite export.

## Tasks
- [x] V1. `verification.token.ts`: `signInviteToken` and `verifyInviteToken` with node `crypto` HMAC-SHA256, `timingSafeEqual`, base64url. Pure functions.
- [x] V2. Local "today" helper in `settings.timezone` (`date-fns-tz`), shared in `server/src/lib/time.ts`.
  - Done differently: `localDate` in `lib/time.ts` uses `Intl`.
- [x] V3. `verification.service.ts`: `verifyQr` (status checks, audit, notify), an in-memory per-device rate limiter (sliding 1-min window), `verifyPhotoId`.
- [x] V4. `verification.qr.ts`: `generateInviteQr` using the `qrcode` package → PNG data URL.
- [x] V5. Invite export endpoint: CSV (name, candidate ID, token) or ZIP of PNGs (`archiver`) for a date.
  - Done differently: ZIP built by `lib/zip.ts` (no `archiver`).
- [x] V6. `verification.routes.ts` with role checks.
- [x] V7. Env validation at boot: `INVITE_SECRET` at least 32 bytes, otherwise refuse to start.

## Done when
- `npx vitest run src/modules/verification` is green. **Automated** (`npm test`).
- A QR from the export verifies at check-in. **Automated** (`candidate-flow.db.test.ts`). Printing and scanning a real QR: **manual, not yet done.**
- A QR from yesterday is rejected. **Automated** (unit test).

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
