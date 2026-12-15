# reception (client): tasks

**Depends on:** `shell`, server `visitors`, `cards`, `allocation` (state), `notifications`.
**Blocks:** nothing, but this is the screen the pilot depends on most.

## Tasks
- [x] RC1. `PoolCounter` with `data-testid`s and warning states.
- [x] RC2. `QueueList`: a table with position, name, type, tier badge, status label; selectable rows.
- [x] RC3. `ScanBox`: auto-focus (re-focus after dialogs close), Enter submit, normalise, F2 mode toggle.
- [x] RC4. `ReceptionConsole`: loads pool, queue, inside and alerts. Wires the scan to issue or return. Handles override and `CARD_NOT_AVAILABLE` errors. Toasts.
- [x] RC5. `PhotoIdDialog` (input sanitised to `[A-Za-z0-9]{0,4}`, upper-cased).
- [x] RC6. `AlertsPanel` with copy per notification type.
- [x] RC7. `InsideList` with overdue highlight.
- [x] RC8. `RegisterVisitorForm` (reception channel).
- [x] RC9. `BackfillForm` with row-level conflict display.
- [x] RC10. `OfflineBanner` (30 s threshold) and `hooks/useReceptionLive` (SSE plus a 60 s poll).
- [x] RC11. `app/reception/page.tsx` with `RequireRole(['RECEPTION'])`.

## Done when
- `npx vitest run src/modules/reception` is green. **Automated** (`npm test`).
- Kiosk check-in appears at the top of the queue within 2 s, one scan issues the card, a second screen's counter updates. **Manual, not yet recorded.**

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
