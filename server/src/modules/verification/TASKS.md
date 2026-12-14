# verification: tasks

**Depends on:** `interviews` (`findByExternalId`), `settings` (timezone), `audit`, `notifications`, `auth`.
**Blocks:** `visitors` (check-in needs `verified`), `kiosk` UI scan flow, `ta-portal` invite export.

## Tasks
- [ ] V1. `verification.token.ts`: `signInviteToken` and `verifyInviteToken` with node `crypto` HMAC-SHA256, `timingSafeEqual`, base64url. Pure functions.
- [ ] V2. Local "today" helper in `settings.timezone` (`date-fns-tz`), shared in `server/src/lib/time.ts`.
- [ ] V3. `verification.service.ts`: `verifyQr` (status checks, audit, notify), an in-memory per-device rate limiter (sliding 1-min window), `verifyPhotoId`.
- [ ] V4. `verification.qr.ts`: `generateInviteQr` using the `qrcode` package → PNG data URL.
- [ ] V5. Invite export endpoint: CSV (name, candidate ID, token) or ZIP of PNGs (`archiver`) for a date.
- [ ] V6. `verification.routes.ts` with role checks.
- [ ] V7. Env validation at boot: `INVITE_SECRET` at least 32 bytes, otherwise refuse to start.

## Done when
- `npx vitest run src/modules/verification` is green.
- A QR printed from the export scans at the kiosk and verifies. A QR from yesterday is rejected.
