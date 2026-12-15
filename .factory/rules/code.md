---
name: code
description: How server and client modules are built
globs: server/src/**,client/src/**,shared/src/**
---
# Code

- A server module is `<m>.routes.ts` (HTTP, zod, `requireRole`), `<m>.service.ts` (rules, `createXService(deps)`), `<m>.repository.ts` (Prisma only), `<m>.types.ts`. Wire it in `server/src/container.ts`.
- Services receive their collaborators, including `clock`. Use `clock.now()`, never `Date.now()`, in business code.
- `allocation.engine.ts` is pure functions: no I/O, no imports from repositories. ESLint enforces this, and `npm test` requires 100% coverage of it.
- Domain errors map to the HTTP error contract in `docs/architecture/ARCHITECTURE.md`. Add a row there when you add an error.
- Unit tests use fake repositories. Rules only Postgres can enforce get a `*.db.test.ts`.
