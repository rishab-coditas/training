# ADR-007: Identity by signed QR invite, photo ID fallback, no SMS

**Status:** Accepted (2026-12-14)

## Context
Reception must confirm a candidate is the person TA scheduled. SMS would need an outbound provider, which the on-prem setup avoids (ADR-006).

## Decision
Each invite carries an HMAC-signed QR token (`verification`). The kiosk verifies it. If the QR fails, reception checks a photo ID at the desk.

## Consequences
- `INVITE_SECRET` must be kept secret and rotated by redeploying.
- Invites are exported by TA (CSV or ZIP) and sent outside the system.
