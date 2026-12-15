# kiosk (client): requirements

## Purpose
A self-service check-in screen on a tablet in kiosk mode (a full-screen browser signed in as a `KIOSK` device). It takes load off reception during busy hiring hours. **The kiosk doesn't hand out cards.** It registers the visitor and tells them what happens next.

## Route
`/kiosk`, role `KIOSK` (also usable by RECEPTION for testing).

## Flow
```
Welcome ─ "I'm here for an interview" ─▶ Scan QR ─(scan)──────────────▶ Result
        │                                  └─ "I don't have a QR code" ─▶ Phone + name ─▶ Result
        └ "Delivery / vendor / other" ───▶ Vendor form ──────────────────▶ Result
Result ─(30 s idle or "Done")─▶ Welcome
```

## Functional requirements
- **R1 Welcome:** two large buttons, plus the company name (falls back to "Visitor Registry"). Nothing else.
- **R2 Scan QR:**
  - A hidden auto-focused input receives the scanner's keystrokes. Enter submits.
  - A camera scan is optional and can come later. The USB or Bluetooth scanner is the pilot path.
  - Submits `POST /api/visits/check-in { declaredPurpose: 'INTERVIEW', qrToken }`. The server records the channel from the signed-in role, so a RECEPTION user testing `/kiosk` is recorded as RECEPTION.
- **R3 No QR:** asks for full name and mobile number (10 digits) and submits with `phone`. The server matches it against the sheet.
- **R4 Vendor form:**
  - Name (required).
  - Company (required for DELIVERY and VENDOR_WORK).
  - Purpose: Delivery, Vendor work or Other.
  - Person to meet (optional).
  - Mobile (optional; if given, 10 digits).
- **R5 Result screen:** `resultMessage(decision, waitEstimateMinutes, queuePosition)` chooses the text.

  | action | Title | Detail |
  |---|---|---|
  | ISSUE | "Please collect your card at reception" | "Your token number is #N" |
  | WAIT (estimate) | "All visitor cards are in use" | "Estimated wait: about N minutes. Please take a seat." (N rounded, at least 1; "about 1 minute" in the singular) |
  | WAIT (null) | "All visitor cards are in use" | "Please take a seat. Reception will call you." |
  | VERIFY | "Please see reception" | "Please show a photo ID to confirm your interview." |
  | AWAIT_APPROVAL | "Welcome! Please take a seat" | "We're confirming your interview with the HR team." |
  | `TOO_MANY_ATTEMPTS` error | "Please see reception" | — |

- **R6 Idle reset:**
  - Any screen other than Welcome goes back to Welcome after 30 s with no input. The Result screen uses 20 s.
  - The reset clears every entered value.
- **R7 Errors:** any failed request (network or server error) shows "Something went wrong. Please see reception." and resets after 20 s. A technical message is never shown.
- **R8 Privacy:** nothing is stored in browser storage. The scan input is `type="password"`-like (not echoed on screen).
- **R9 Accessibility:** large touch targets (≥ 64 px), 24 px or larger text, high contrast. English first; i18n keys are ready for Hindi in a later phase. _Untested: touch-target size, text size and contrast have no tests._

## Known gaps (spec not yet met)
- **R5 `TOO_MANY_ATTEMPTS` row:** unreachable. The server treats a failed QR as "no QR" (see verification's known gaps), so a bad, expired or rate-limited QR reaches the generic error screen (R7) instead.
- Device setup notes (task K6) and a test on a real tablet and scanner (task K7) are not done.
