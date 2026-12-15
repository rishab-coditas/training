# Changes in flight

One folder per feature or change that is being built. Module specs describe what is **live**; a change describes what is **coming**, so the two never mix.

## Lifecycle
1. `npm run new:change -- <slug>` creates `changes/F-<nnn>-<slug>/` from `.factory/templates/`.
2. Fill `proposal.md` (product), then `design.md` and `delta/<module>.md` (architect, UX), then `tasks.md`, `test-plan.md`.
3. Build task by task. Each task is one pull request; its tests name the `R<n>` from the delta.
4. When the last task merges: copy each delta into its module's `spec/requirements.md`, move the folder to `changes/archive/`, and update any ADR status.

## Files
| File | Owner | Holds |
|---|---|---|
| `proposal.md` | Product | Problem, `BR-<n>` served, `PR-<n>` added or changed, lane, out of scope |
| `design.md` | Architect | Modules touched, contract changes in `shared/src/api.ts`, data migration, ADRs needed, risks |
| `delta/<module>.md` | Architect | Requirements added, changed or removed in that module, with the IDs they will have |
| `ux/` | UX | Flows, wireframes, copy for new or changed screens |
| `tasks.md` | Architect | Ordered tasks, each one pull request, each naming its `R<n>` |
| `test-plan.md` | QA | Which layer tests each requirement; e2e journeys; manual checks |
| `release.md` | DevOps | Migration steps, config changes, rollback, smoke checks |

## Lanes
| Lane | Needs |
|---|---|
| Feature | Every file |
| Small change | `proposal.md` (short), `delta/`, `tasks.md` |
| Bug | No change folder: a failing test named after the broken `R<n>`, then the fix |
| Ops / infra | An ADR, `tasks.md`, `release.md` |
| Refactor | `proposal.md` (short: why, which modules), `tasks.md`. **No `delta/`**: behaviour must not change. Gates: existing tests pass unchanged, no test title removed, coverage not lower; the reviewer checks for behaviour change |
| Security patch | `proposal.md` kept private until released (advisory or CVE reference), `tasks.md`, `release.md`. Security role leads; skips sprint planning; production approval still required |
| PoC (spike) | `proposal.md` with a question and a timebox, then `findings.md`. Code lives on its branch or under `poc/F-<nnn>/` and is **never merged** into product code; a "go" becomes a new feature change, often with an ADR |

IDs: `F-<nnn>`, three digits, in order, never reused. See [`docs/FACTORY.md`](../docs/FACTORY.md) for the whole flow.
