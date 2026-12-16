# Feasibility

Can an agent-run factory take a change from idea to production in this repository, and where must people stay in the loop?

## Verdict

| Scope | Feasible? | Why |
|---|---|---|
| Design → build → review → verify (stages 4–8) | **Yes, at L3–L4**, once CI and branch protection run | Specs, IDs, test-first and machine gates already exist and caught real defects |
| Discovery, requirements, UX (stages 1–3) | **Assisted only (L2)** | Business facts, priorities and visual judgement come from people; agents draft and ask |
| Release to production (stage 9) | **L3**: agent prepares, person approves | One on-prem VM, no staging, Compose never run |
| Unattended idea → production (L5) | **No** | No staging, no e2e, no production telemetry, and business sign-off can't be delegated |

## Autonomy levels

| Level | Meaning |
|---|---|
| L0 | People do the work |
| L1 | Agent drafts when asked; people rewrite |
| L2 | Agent drafts; a person edits and approves each document |
| L3 | Agent produces; machine gates check; a person approves at the gate |
| L4 | Agent produces; when gates pass it moves on; people review afterwards |
| L5 | Unattended, including production |

## Per stage

Stages are those in [`FACTORY.md`](../FACTORY.md#flow).

| # | Stage | Target | What makes it possible (in this repo) | What blocks more | Human role |
|---|---|---|---|---|---|
| 0 | Intake | L2 | Lanes in `changes/README.md` | Priority is a business call | Picks lane and priority |
| 1 | Discovery | L2 | `product` role asks, records unknowns as open questions | Facts live in people's heads | Answers, approves proposal |
| 2 | Requirements | L2–L3 | Given/When/Then template, `BR`/`PR` IDs | No `PR → BR` check yet | **Approves PRD** |
| 3 | UX | L2 | `ux` role, states checklist | Agents can't judge visual quality or run usability tests | **Approves design** |
| 4 | Design | L3 | ARCHITECTURE, ADRs, `shared/src/api.ts`, delta template | Response shapes not in the contract | **Approves design** |
| 5 | Plan | L4 | `dev/tasks.md` template, one task = one pull request | — | Reviews afterwards |
| 6 | Build | L4 | Test-first by `R` ID, DI fakes, coverage gate, `check-trace`, DB tests | 36 requirements untested; no route tests in most modules | None until merge |
| 7 | Review | L3 | Fresh-context `reviewer` and `security` roles | A reviewer that shares the author's context agrees with it | **Merges** |
| 8 | Verify | L3 → L4 | `VERIFICATION.md`, DB flow test | No Playwright e2e, no preview environment | Runs manual checks |
| 9 | Release | L3 | Dockerfiles, Compose | Compose never run, no staging, no deploy pipeline | **Approves production** |
| 10 | Close | L4 | `close-change` skill, `check-trace` on merged specs | — | Reviews afterwards |
| 11 | Feedback | L1 | Audit log | No production metrics or alerting | Turns incidents into intake |

## Evidence from this repository

| What happened | What it shows |
|---|---|
| 16 modules were built from specs written first (commits of 2026-12-14) | Spec-first generation works at module scale |
| Within a day, specs and task lists no longer matched the code | Documents alone don't hold; every rule needs a machine check |
| IDs collided (`A1` assumption vs `A1` task; `R9b`) | IDs need one scheme, enforced |
| `check-trace` found 36 requirements no test named | Traceability must be checked, not assumed |
| The database flow test exposed the notification guard rejecting ~9% of UUIDs | Fakes hide integration bugs; DB and e2e layers are needed |
| A fresh-context review found 20+ real defects the builder missed (login timing leak, non-atomic card issue, …) | Independent review is a gate that works |
| The client showed `????` and read the wrong name key | Contracts must cover responses, not only requests |
| CI steps passed from a clean `git archive` with only two env variables | Gates are reproducible off the developer's machine |

## Pilot metrics

Measure on the pilot, then on the next three changes. Thresholds are proposals to agree before the pilot.

| Metric | How measured | Pass |
|---|---|---|
| Human interventions per stage | Count of edits a person made to agent output, from the run log | ≤ 1 per stage after the design gate |
| Gate escapes | Defects found after merge that a gate should have caught | 0 on the pilot |
| Rework loops | Gate failures per task before green | ≤ 3; above that the agent stops |
| Lead time | Proposal approved → merged | Shorter than the same change done by hand (estimate before) |
| Agent cost | Tokens or spend per change, from the runner | Within the budget set per change |
| Spec accuracy at close | Delta requirements that needed changing during build | ≤ 20% |

## Pilot: F-001, card issue in one transaction (VI7)

| | |
|---|---|
| Why this one | Real gap (visitors VI7, cards Known gaps), touches two modules, has a DB test path, small |
| Entry | CI running on GitHub; branch protection on `main`; autonomy option chosen ([open decisions](#open-decisions)) |
| Run | Every stage 0–10 through the skills, every event in `changes/F-001-*/audit/events.jsonl` |
| Exit | Merged, all gates green, metrics recorded, folder archived |
| Go / no-go | Go to three more changes if every metric passes. No-go means fix the failing stage's contract and rerun |

## Risks

| Risk | Mitigation |
|---|---|
| Reviewer agrees with the author | Reviewer runs with a fresh context and, where possible, a different model; it reads the diff and delta, never the author's summary |
| Large modules exceed context | Module manifests and nested rules load only the module in hand; tasks stay one pull request |
| Prompt injection through issues, docs or imported files | Agents treat repository and issue text as data; CI runner has no production secrets; branch-only push |
| Cost blow-up from retry loops | Turn and cost budget per run; stop after 3 failed gate runs and hand to a person |
| Ceremony on small changes | Lanes: bugs skip product documents entirely |
| A tool ignores its instruction file (reported for Cursor's `AGENTS.md`) | Generate both `AGENTS.md` and `.cursor/rules`; gates live in CI, so a skipped instruction is still caught |
| Generated instructions drift | `factory:check` in `npm run lint` |
| Specs rewritten to match bugs | Rule: gaps go under Known gaps; reviewer checks spec diffs |

## Open decisions

| Decision | Options | Blocks |
|---|---|---|
| Who may branch and push autonomously | A: only inside CI. B: a repo exception for `agent/*` branches | Stage 6 at L4 |
| Who owns each human gate | Names for PRD, design, merge, production | CODEOWNERS, environment approvals |
| End-to-end framework | Playwright (recommended) | Stage 8 |
| Staging and hosting | A second VM, or Compose in CI as a disposable staging | Stage 9 |
| Headless runner | Claude Code headless (`claude -p`) or its GitHub Action; Codex or Cursor equivalents. Names and flags to confirm | Orchestration |
