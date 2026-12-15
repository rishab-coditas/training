# Environments

| Environment | Where | Deployed by | Database | State |
|---|---|---|---|---|
| Development | Developer machine | `npm run dev:server`, `npm run dev:client` | Local Postgres 16, `visitor_registry` | In use |
| Database tests | Developer machine | `npm run test:db` | Local Postgres 16, a database ending in `_test` | In use |
| Production | One on-prem VM, office LAN only ([ADR-006](../adr/ADR-006-compose-on-prem-vm.md)) | `docker compose up -d --build` | Postgres container | Not deployed yet |

No staging environment exists. Configuration names are in `.env.example` and `server/.env.example`; values are never committed.
