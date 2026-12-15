# Verification log

What has been checked and how. Automated checks run on every `npm test`, `npm run test:db` and `npm run lint`. Manual checks are recorded here when someone runs them: add the date, who, and the result. **An empty result means it has not been done.**

## Automated runs

| Date | Command | Result |
|---|---|---|
| 2026-12-15 | `npm test` | Pass: shared 8, server 257, client 77. Allocation engine at 100% coverage |
| 2026-12-15 | `npm run test:db` | Pass: 3 (card-issue race ×2, candidate flow) against local Postgres 16 |
| 2026-12-15 | `npm run lint` (with `check:trace`), `npm run typecheck`, `npm run build` | Pass. `check:trace`: 146 requirements, 110 named by tests, 36 marked untested |

## Manual checks

| Check | From | Date | By | Result |
|---|---|---|---|---|
| API and UI smoke test against a local Postgres | root `TASKS.md` | 2026-12-14 | build session | Reported as passing; the steps weren't recorded |
| Two RECEPTION tabs: acknowledging an alert in one clears it in the other | notifications | | | |
| Import last week's real TA sheet (anonymised); summary is correct | ta-import, ta-portal | | | |
| After a REJECT, the reception wait estimate drops | interviews | | | |
| Print a QR from the invite export and scan it at the kiosk | verification | | | |
| Log in as each role and land on its home page; an expired cookie goes to `/login` | shell | | | |
| Kiosk check-in shows at the top of the reception queue within 2 s; one scan issues; a second screen updates | reception | | | |
| TA: see today's candidates, approve a walk-in, planner warns at 25 bookings in one hour | ta-portal | | | |
| Kiosk device setup notes written (task K6) | kiosk | | | |
| Real tablet and scanner (task K7) | kiosk | | | |
| A first-time visitor checks in within 30 s without help | kiosk (pilot) | | | |
| `docker compose up -d --build` on the on-prem VM | root `TASKS.md` P0.7 | | | |
