# Non-functional requirements

Constraints every module must meet. Limits that belong to one module (for example the allocation engine's 5 ms per call) stay in that module's spec.

## Hosting and privacy
- **NFR-1** No cloud dependencies at runtime. Google Sheets sync is optional and off by default, because it needs outbound internet. ([ADR-006](../adr/ADR-006-compose-on-prem-vm.md))
- **NFR-2** No SMS. Identity comes from the signed QR, with photo ID at the desk as the fallback. ([ADR-007](../adr/ADR-007-signed-qr-identity.md))
- **NFR-3** Disk encryption on the VM (an ops task, outside this code).
- **NFR-4** Roles separate TA, reception and admin data access.
- **NFR-5** Every card issue/return and every settings change is in the audit log.
- **NFR-6** Personal data is anonymised after `retentionDays` (default 90).
- **NFR-7** When the server is down, reception keeps a paper register and backfills it afterwards, so the card count re-syncs. ([runbook](../ops/runbooks/server-down.md))

## Not set yet
Availability target, response-time target for the API, accessibility level for the kiosk and staff screens. Each needs a number agreed with the business before it can be tested.
