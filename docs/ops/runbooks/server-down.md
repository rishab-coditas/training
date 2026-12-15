# Runbook: server down

**Symptom:** reception or kiosk screens cannot reach the API.

**Impact:** no card issue or return is recorded; the card count drifts from reality.

## Steps
1. Reception switches to the paper register: name, visitor type, card number, time in, time out.
2. Restart the stack on the VM: `docker compose up -d`. Check `docker compose ps` and the server logs.
3. When the API is back, reception enters the paper rows through **Backfill** (`POST /api/visits/backfill`).
4. A backfill conflict (`BACKFILL_CONFLICT`) names the rows that clash with recorded visits; fix those by hand.

## Recovered when
The reception card counter matches the cards physically in the drawer.

Not yet rehearsed.
