# verification: requirements

## Purpose
Proves that a person claiming to be a candidate **is** that candidate, without any cloud service. A name match alone isn't enough.

1. **Primary:** a **signed QR code** in the interview invite. The kiosk scans it and the server checks the signature and the date.
2. **Fallback:** reception checks a **photo ID** against the candidate on the sheet. This is a manual step and it is recorded.

## Token format
`base64url(JSON payload) + "." + base64url(HMAC-SHA256(payload, INVITE_SECRET))`
- Payload: `{ v: 1, cid: <candidate externalId>, d: "YYYY-MM-DD" (interview date, local) }`
- No personal data in the token. The QR stays safe if the invite is forwarded.

## Functional requirements
- **R1 `signInviteToken({ candidateExternalId, interviewDate }, secret)`** → token string.
- **R2 `verifyInviteToken(token, secret, today)`** → `{ ok: true, candidateExternalId }` or `{ ok: false, reason }`:
  - `MALFORMED`: not two parts, bad base64 or bad JSON
  - `BAD_SIGNATURE`: HMAC mismatch, compared in constant time
  - `WRONG_DATE`: the payload date ≠ today, in `settings.timezone`
  - `UNSUPPORTED_VERSION`: `v` ≠ 1
- **R3 `verifyQr(token, device)`** (kiosk):
  - The token must be valid, **and** the candidate must exist with status SCHEDULED or WALK_IN_APPROVED for today.
  - Success → `{ ok: true, candidate }`, audit `CANDIDATE_VERIFIED_QR`.
  - Failure → `{ ok: false, reason, nextStep: 'GO_TO_RECEPTION' }`, audit `VERIFICATION_FAILED`, `notify VERIFICATION_FAILED` to RECEPTION.
  - Extra failure reasons: `NOT_FOUND`, `NOT_EXPECTED` (status not valid today), `ALREADY_CHECKED_IN`.
- **R4 Rate limit:** after 5 failed scans from one kiosk account within 1 min, that account is told `TOO_MANY_ATTEMPTS` for 1 min. This stops anyone guessing tokens at the kiosk. The limit is per signed-in account (in memory), so tablets sharing one KIOSK account share it.
- **R5 `verifyPhotoId({ candidateId, idType, idLast4 }, actor)`:**
  - RECEPTION or ADMIN only.
  - `idType ∈ AADHAAR | PAN | PASSPORT | DRIVING_LICENCE | OTHER`. The input may be 4–40 characters; only the **last 4** letters or digits are stored, upper-cased, never the full ID number.
  - Audit `CANDIDATE_VERIFIED_PHOTO_ID`.
  - Returns `{ ok: true, method: 'PHOTO_ID' }`.
- **R6 `generateInviteQr(candidate)`** → `{ token, pngDataUrl }` for TA to put in the invite. `GET /api/verification/invites?date=` (TA; date defaults to today) returns a CSV (`candidate_id, full_name, email, interview_date, qr_token, qr_image`), or with `format=zip` that CSV plus one PNG per candidate, for that day's SCHEDULED and WALK_IN_APPROVED candidates. _Untested: no test in this module calls generateInviteQr or the invites export; only the visitors candidate-flow.db.test.ts fetches the invites CSV._
- **R7 Endpoints:** _Untested: no router test in this module; only the visitors candidate-flow.db.test.ts calls the invites endpoint._
  - `POST /api/verification/qr` (KIOSK, RECEPTION)
  - `POST /api/verification/photo-id` (RECEPTION)
  - `GET /api/verification/invites` (TA)
  - `GET /api/verification/invites/:externalId.png` (TA): one candidate's QR image

## Non-functional
- `INVITE_SECRET` comes from env, at least 32 characters and different from `AUTH_SECRET`; otherwise the server refuses to start. Rotating it invalidates outstanding invites. That's documented for ops.

## Known gaps (spec not yet met)
- **R3/R4 at the kiosk:** `visitors.checkIn` treats a failed QR as "no QR" and falls back to the name/phone lookup, so the kiosk never receives the failure reason or `TOO_MANY_ATTEMPTS`; it shows its generic error. `TOO_MANY_ATTEMPTS` is also neither audited nor notified.
- **R5:** `verifyPhotoId` doesn't check that the candidate exists or is expected today. (`visitors.markPhotoIdVerified` does check the visit.)
