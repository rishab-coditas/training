# kiosk (client): tasks

**Depends on:** `shell`, server `visitors` (`POST /api/visits/check-in`) and `verification`.
**Blocks:** nothing. It's the self-service entry point.

## Tasks
- [ ] K1. `kiosk.messages.ts`: `resultMessage` plus the copy table from the spec (i18n-ready keys).
- [ ] K2. `hooks/useIdleReset.ts`: restarts on any key or pointer event, with a configurable timeout.
- [ ] K3. `WelcomeScreen`, `ScanScreen` (hidden auto-focus input, Enter submits, re-focus on blur), `VendorForm`, phone-entry form, `ResultScreen`.
- [ ] K4. `KioskFlow`: a state machine (`welcome | scan | phone | vendor | submitting | result | error`) with the `api` prop injected for tests.
- [ ] K5. `app/kiosk/page.tsx`: full-screen layout, `RequireRole(['KIOSK','RECEPTION'])`.
- [ ] K6. Device setup notes in `docs/`: Android or iPad kiosk mode, KIOSK account login, scanner pairing.
- [ ] K7. Manual test on a real tablet with a real scanner (Bluetooth HID scanners send Enter).

## Done when
- `npx vitest run src/modules/kiosk` is green.
- A first-time visitor can finish check-in in under 30 seconds without help (pilot observation).
