# kiosk (client): tasks

**Depends on:** `shell`, server `visitors` (`POST /api/visits/check-in`) and `verification`.
**Blocks:** nothing. It's the self-service entry point.

## Tasks
- [x] K1. `kiosk.messages.ts`: `resultMessage` plus the copy table from the spec (i18n-ready keys).
- [x] K2. `hooks/useIdleReset.ts`: restarts on any key or pointer event, with a configurable timeout.
- [x] K3. `WelcomeScreen`, `ScanScreen` (hidden auto-focus input, Enter submits, re-focus on blur), `VendorForm`, phone-entry form, `ResultScreen`.
- [x] K4. `KioskFlow`: a state machine (`welcome | scan | phone | vendor | submitting | result | error`) with the `api` prop injected for tests.
- [x] K5. `app/kiosk/page.tsx`: full-screen layout, `RequireRole(['KIOSK','RECEPTION'])`.
- [ ] K6. Device setup notes in `docs/`: Android or iPad kiosk mode, KIOSK account login, scanner pairing.
  - Not done.
- [ ] K7. Manual test on a real tablet with a real scanner (Bluetooth HID scanners send Enter).
  - Not done (manual).

## Done when
- `npx vitest run src/modules/kiosk` is green. **Automated** (`npm test`).
- A first-time visitor finishes check-in in under 30 s without help. **Pilot observation.**

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
