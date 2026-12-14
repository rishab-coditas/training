# reception (client): tasks

**Depends on:** `shell`, server `visitors`, `cards`, `allocation` (state), `notifications`.
**Blocks:** nothing, but this is the screen the pilot depends on most.

## Tasks
- [ ] R1. `PoolCounter` with `data-testid`s and warning states.
- [ ] R2. `QueueList`: a table with position, name, type, tier badge, status label; selectable rows.
- [ ] R3. `ScanBox`: auto-focus (re-focus after dialogs close), Enter submit, normalise, F2 mode toggle.
- [ ] R4. `ReceptionConsole`: loads pool, queue, inside and alerts. Wires the scan to issue or return. Handles override and `CARD_NOT_AVAILABLE` errors. Toasts.
- [ ] R5. `PhotoIdDialog` (input sanitised to `[A-Za-z0-9]{0,4}`, upper-cased).
- [ ] R6. `AlertsPanel` with copy per notification type.
- [ ] R7. `InsideList` with overdue highlight.
- [ ] R8. `RegisterVisitorForm` (reception channel).
- [ ] R9. `BackfillForm` with row-level conflict display.
- [ ] R10. `OfflineBanner` (30 s threshold) and `hooks/useReceptionLive` (SSE plus a 60 s poll).
- [ ] R11. `app/reception/page.tsx` with `RequireRole(['RECEPTION'])`.

## Done when
- `npx vitest run src/modules/reception` is green.
- On a dev stack: a candidate checks in at the kiosk, appears at the top of the queue within 2 s, gets a card in one scan, and the pool counter updates on a second reception screen.
