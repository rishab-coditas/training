---
name: new-module
description: Add a new server or client module with the standard layout - spec, tests, routes, service, repository, types. Use when a change's design adds a module.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Add a module

A module is added by an approved change; its design names it.

1. Server: create `server/src/modules/<m>/` with `<m>.routes.ts`, `<m>.service.ts` (`create<M>Service(deps)`), `<m>.repository.ts`, `<m>.types.ts`, `spec/requirements.md` (from `.factory/templates/module-spec.md`), `tests/<m>.test.ts`. Copy the shape of an existing small module such as `settings`.
2. Client: create `client/src/modules/<m>/` with its components, `spec/requirements.md` and `tests/<m>.test.tsx`, like `admin`.
3. The change's `delta/<m>.md` becomes the new spec's requirements, numbered from R1.
4. Wire the server module into `server/src/container.ts`: create it in `createContainer` and mount its router in `mount()`.
5. Add the module to the module tables in `docs/architecture/ARCHITECTURE.md` and the README.
6. `npm run lint` checks that every requirement in the new spec is named by a test.
