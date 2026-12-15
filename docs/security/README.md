# Security

Threats, data handling and the checks that enforce them. Owner: security.

| File | Holds |
|---|---|
| `threat-model.md` | Assets, entry points, threats and their mitigations (not written yet) |
| `data-classification.md` | Which fields are personal data and how each is protected (not written yet) |

Controls already in the code, each with a test:
- Roles on every route (`auth` `requireRole`), login lockout.
- Signed QR invites ([ADR-007](../adr/ADR-007-signed-qr-identity.md)).
- Audit log with PII redaction (`audit`); anonymisation after `retentionDays`.
- Notifications refuse payloads that contain an email or phone number (`notifications` R8).

Known weaknesses are listed under **Known gaps** in the `auth`, `verification` and `audit` specs.
