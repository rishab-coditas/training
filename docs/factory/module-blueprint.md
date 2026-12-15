# Module blueprint

What every module looks like so an agent can build or change one without reading the whole codebase, and how the 16 existing modules get there.

## Target anatomy

```
<server|client>/src/modules/<m>/
├─ module.json              manifest: identity, dependencies, public files, owner, rules
├─ AGENTS.md  CLAUDE.md     GENERATED from module.json "rules" (only when it has rules)
├─ spec/
│  └─ requirements.md       Purpose · Requirements (R<n>, Implements PR-n) · Non-functional
│                           · Known gaps (G<n>) · Changelog (F-nnn)
├─ tests/
│  ├─ <m>.test.ts           rules, with fake repositories and an injected clock
│  ├─ <m>.routes.test.ts    server: roles, validation, error codes, response shape
│  ├─ <m>.db.test.ts        only what Postgres enforces (indexes, transactions)
│  └─ builders.ts           test-data builders shared by the module's tests
├─ <m>.routes.ts  <m>.service.ts  <m>.repository.ts  <m>.types.ts      (server)
└─ components/  hooks/  <m>.types.ts                                    (client)
```

No `TASKS.md`. Planned work lives in `changes/F-<n>/tasks.md`; known unfinished work is a numbered gap (`G<n>`) in the spec. One list, not two.

## What changes, and why

| Change | Why an agent needs it | Enforced by (to build) |
|---|---|---|
| `module.json` manifest | Boundaries and dependencies an agent can read; today they are a table in ARCHITECTURE that nothing checks | `check-modules`: valid manifest, `dependsOn` matches ARCHITECTURE |
| Declared public files | An agent changing one module can't break another through its internals | `check-modules`: a cross-module import must target a file in that module's `public` |
| `Implements PR-n` on each requirement | Completes BR → PR → R → test | `check-trace` |
| Response shapes in `shared/src/api.ts` | Client stops guessing payloads (the `????` and wrong-name bugs) | Typecheck on both sides |
| A route test per server module | Most of the 36 untested requirements are routes | `check-trace` count |
| `tests/builders.ts` | Consistent, short tests; less for an agent to invent | Review |
| Gaps numbered `G<n>`, `TASKS.md` removed | "Open work" and "Known gaps" say the same thing twice today | `check-modules`: no `TASKS.md`; gap IDs unique |
| Nested rules from `module.json` | Module-specific rules load only when working in that folder | `factory:check` |
| Client screens list empty, loading, error, denied states | UX and Dev share one definition of done | Component tests named by `R` |
| Conformance check | A new module can't skip the structure | `npm run lint` |

## Manifest

Template: [`.factory/templates/module.json`](../../.factory/templates/module.json).

| Field | Meaning |
|---|---|
| `name` | Folder name |
| `side` | `server` or `client` |
| `summary` | One line; becomes the ARCHITECTURE module table |
| `owner` | Person or team who approves changes (feeds CODEOWNERS) |
| `route` | Server only: the `/api` prefix it mounts |
| `dependsOn` | Modules whose services it receives or whose files it imports |
| `public` | Files other modules may import; everything else is private |
| `rules` | Module-only rules, generated into nested `AGENTS.md` / `CLAUDE.md` |

Worked example from today's code (`cards` imports only `audit.types` and `notifications.types`):

```json
{
  "name": "cards",
  "side": "server",
  "summary": "The 30-card inventory: register, issue, return, lost, found, retire, overdue",
  "owner": "TBD",
  "route": "/api/cards",
  "dependsOn": ["audit", "notifications"],
  "public": ["cards.types.ts"],
  "rules": [
    "Issue and return run in one transaction with their audit row.",
    "The card-issue race is decided by the partial unique indexes; keep cards.db.test.ts passing."
  ]
}
```

`allocation` would declare `"public": ["allocation.engine.ts", "allocation.types.ts"]` and the rule "allocation.engine.ts is pure: no I/O, no `Date.now`, 100% coverage".

## Boundaries today

Cross-module imports in non-test code. Composition roots (`server/src/container.ts`, `client/src/app/**`) are exempt.

| From | Imports | Status under the blueprint |
|---|---|---|
| auth, cards, interviews, jobs, settings, ta-import, verification, visitors | `audit.types`, `notifications.types` | Clean: declare both `public` |
| settings, visitors | `allocation.types`, `allocation.engine` | Clean: the engine is allocation's public surface |
| visitors | `cards.types` | Clean |
| jobs | `ta-import.types`, **`ta-import/sources/google-sheets.source`** | Violation: expose the source through `ta-import.types` or declare it public |
| reception | **`kiosk/validation`**, `kiosk.types` | Violation: shared validation belongs in `shell` or `shared` |
| reception | `shell/components/AppLayout`, `shell/hooks/useEventStream` | Clean once `shell` declares them public (shell is the client's shared layer) |

## Spec anatomy

Template: [`.factory/templates/module-spec.md`](../../.factory/templates/module-spec.md). Requirement lines name the `PR-n` they implement; gaps carry `G<n>`; a changelog lists the `F-nnn` that changed the spec. `check-trace` already stops reading at `## Known gaps`.

## Migration of the 16 modules

Counts from the specs on 2026-12-15. Every module also needs: `module.json`, gaps renumbered `G<n>` with its open tasks folded in, `TASKS.md` removed.

| Module | Req | Untested | Gaps | Open tasks | Specific work | Effort |
|---|---|---|---|---|---|---|
| allocation | 15 | 1 | 0 | 0 | Rules into manifest; response shape for `/pool`, `/booking-check` | S |
| audit | 7 | 1 | 2 | 1 (AD7) | Response shape for the log query | S |
| auth | 8 | 2 | 4 | 1 (AU10) | Route tests; response shapes | M |
| cards | 12 | 1 | 1 | 0 | Response shapes | S |
| interviews | 13 | 5 | 3 | 0 | Route tests; response shapes (`today`, walk-ins) | M |
| jobs | 6 | 2 | 2 | 1 (J8) | Fix the ta-import deep import | S |
| notifications | 8 | 2 | 2 | 1 (N2) | Response shapes for alerts | S |
| settings | 7 | 3 | 2 | 1 (ST1) | Route tests | S |
| ta-import | 7 | 1 | 3 | 2 (TI5, TI9) | Expose the Sheets source; history response shape | M |
| verification | 7 | 2 | 2 | 0 | Route tests; rules on `INVITE_SECRET` | S |
| visitors | 13 | 5 | 4 | 1 (VI7) | Route tests (4 of 8 endpoints); response shapes (queue, inside) | L |
| admin | 6 | 1 | 4 | 0 | Screen states | S |
| kiosk | 9 | 1 | 2 | 2 (K6, K7) | Move `validation` out; screen states | M |
| reception | 12 | 4 | 5 | 0 | Use `shell`/`shared` validation; screen states | M |
| shell | 7 | 2 | 1 | 0 | Declare public components and hooks | S |
| ta-portal | 9 | 3 | 5 | 0 | Screen states; consume response shapes | M |

**Order:** manifests and `check-modules` → fix the two boundary violations → `G<n>` gaps and remove `TASKS.md` → response shapes, module by module → route tests → builders → `PR-n` links once `PRD.md` exists (an agent can draft the PRD from the specs at L2).
