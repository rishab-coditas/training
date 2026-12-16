---
name: project
description: What this repository is, how to run it, and where things are
---
# Visitor Registry

On-prem web app that hands out 30 visitor cards by priority. npm workspaces: `shared` (types, zod contract), `server` (Express, Prisma, pg-boss), `client` (Next.js).

- Node 22 is required (`nvm use`). Commands: `npm test`, `npm run test:db`, `npm run lint` (includes `check:trace` and `factory:check`), `npm run typecheck`, `npm run build`.
- Map of the repository, personas and the flow from idea to production: `docs/FACTORY.md`. Read it before starting a feature.
- Architecture, data model and error contract: `docs/architecture/ARCHITECTURE.md`. Why choices were made: `docs/adr/`.
- Work in flight lives in `changes/F-<nnn>-<slug>/`. Start one with `npm run new:change -- <slug> --lane <lane>`, then `npm run factory:triage -- F-<nnn>`. `npm run factory:status` shows where each stands.
