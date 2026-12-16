# Feature journey

How one feature goes from a conversation to production, and how its complexity decides where people step in.

## Two axes: lane and tier

| Axis | Decides | Values | Set by |
|---|---|---|---|
| **Lane** | *Which kind* of work, so which stages exist | feature · bug · ops · refactor · security patch · PoC ([lanes](../../changes/README.md#lanes)) | PM at intake |
| **Tier** | *How big and risky*, so which files are written and where people approve | small · medium · large | Scored by the factory, confirmed by the PM |

## Complexity score

Scored at intake from the ticket and the module map, and **scored again after design**, when migrations and contract changes are known.

| Signal | Points |
|---|---|
| Modules touched: 1 / 2–3 / 4+ | 0 / 1 / 2 |
| API contract change (`shared/src/api.ts`) | 1 |
| Database migration | 2 |
| New dependency or infrastructure (needs an ADR) | 2 |
| UI change | 1 |
| Open questions left in the requirements | 1 |
| High-risk path: auth, verification, audit, personal data | **Override:** at least medium, and security review is required |

| Score | Tier |
|---|---|
| 0–2 | small |
| 3–5 | medium |
| 6+ | large |

| Rule | Why |
|---|---|
| A tier can rise automatically at any rescore; it drops only with the PM's approval | Surprises found in design must add gates, never remove them |
| A rise re-opens the gates the new tier adds | A medium change that turns out to need a migration gets the large approvals |
| Weights and thresholds are setup answers (PROC-10) | Teams calibrate from their own escaped defects |
| The score and its signals are written to `ticket.md` and the audit log | Anyone can see why a gate was or wasn't required |

## Role-owned change folder

Each role owns one folder: it is the only writer (a session hook enforces this), and CODEOWNERS on the folder makes that role's lead the approver.

```
changes/F-<nnn>-<slug>/
├─ ticket.md                   PM-tool link, lane, tier, score and signals, state
├─ product/requirements.md     BR served, PR-n with Given/When/Then, open questions
├─ ux/ux-spec.md               flows, screens, states, copy
├─ ux/ux-review.md             the built UI against the spec, with e2e screenshots
├─ architect/design.md         modules, contract, data, risks; ADR links
├─ architect/delta/<module>.md spec delta per module (existing) or spec seed (new module)
├─ dev/tasks.md                tasks with Depends on, each naming its R<n>
├─ qa/test.md                  the test layer for each R<n>, e2e per PR-n, manual checks
├─ qa/test-report.md           results of the runs and manual checks
├─ security/security-tests.md  threats, the test for each, layer, expected result
├─ devops/release.md           migrations, config, smoke checks, rollback
└─ audit/events.jsonl          every event, append-only
```

| Rule | Why |
|---|---|
| Requirements are written once, in `product/requirements.md` and the deltas | Other roles' files reference `R<n>` and `PR-n`; they never restate them, so nothing drifts |
| Existing module: the delta changes its living spec. New module: the delta seeds the spec from `module-spec.md` | One shape for both cases |
| `ux-review.md` is separate from `ux-spec.md` | Spec says what to build; review says whether the build matches |

## Files and gates per tier

| | Small | Medium | Large |
|---|---|---|---|
| **Files** | `ticket.md`, `dev/tasks.md`, a delta if behaviour changes | + `product/requirements.md`, `architect/design.md`, `qa/test.md`, `qa/test-report.md`; `ux/` when the UI changes; `security/` on a high-risk path | All files, plus an ADR when a decision is costly to reverse |
| **Human gates** | Merge; production (can be batched) | **One plan review** (requirements, UX spec and design together); merge; production | PRD approval; UX approval; design and ADR approval; security review; merge; QA sign-off; production with a staged rollout |
| **Agent autonomy** | L4 up to merge | L4 through build and verify | L3: approval at each stage |
| **Reviewer** | Unit review | Unit review | Unit review + security review + architect review of the design delta |

Defaults; teams change them at setup (PROC-11).

## Worked journey: a medium feature

"TA can reschedule a candidate's interview round."

| # | Stage | What happens | Files | Human |
|---|---|---|---|---|
| 0 | Intake | In the weekly sync TA says the panel is often busy and rounds need moving. `pm-meeting-to-tickets` drafts a ticket with that quote and timestamp | PM-tool ticket | **PM approves the ticket** |
| 1 | Triage | `proc-triage-change`: lane feature. Signals: interviews, ta-portal, allocation, notifications (2), contract change (1), UI (1), open questions (1). **Score 5: medium** | `ticket.md` | PM confirms the tier |
| 2 | Requirements | `role-product` writes PR-14 with Given/When/Then and asks the PM what it can't know ("Can a checked-in candidate be rescheduled?"). Deltas name interviews R14 | `product/requirements.md` | Answers the questions |
| 3 | UX | `role-ux` specs the reschedule dialog and its empty, conflict, denied and saving states | `ux/ux-spec.md` | — |
| 4 | Design | `role-architect`: a new request schema in `shared/src/api.ts`, allocation re-reads the schedule unchanged, a new notification tells reception. No migration: rescore stays 5 | `architect/design.md`, `architect/delta/{interviews,ta-portal,notifications}.md` | **Plan review** of steps 2–4 together |
| 5 | Plan | T1 server endpoint; T2 notification type; T3 TA dialog, depends on T1. QA maps each `R<n>` to a layer; security adds "an INTERVIEWER gets 403" | `dev/tasks.md`, `qa/test.md`, `security/security-tests.md` | — |
| 6 | Build | T1 and T2 run in parallel worktrees, then T3. Skills: `domain-candidate-pipeline` with `recipe-add-endpoint`, `recipe-add-notification-type`, `recipe-add-screen`. Sensors after each write; gates in CI | Code and tests | — (stops after 3 failed gate runs) |
| 7 | Review | `role-reviewer` checks each unit against its design and plan, reads scoped to the unit. No security review: not a high-risk path | Pull request comments | **Dev lead merges** |
| 8 | Verify | `role-qa` writes and runs the e2e journey `@PR-14` on a preview stack; `role-ux` compares screenshots with the spec | `qa/test-report.md`, `ux/ux-review.md` | UX designer reads the review |
| 9 | Release | `role-devops` writes release notes; smoke checks after deploy | `devops/release.md` | **Approves production** |
| 10 | Close | `proc-close-change`: deltas merge into the three specs; ticket to Done; folder archived | Specs | — |

Throughout: the PM-tool ticket follows the stages, daily status reports pick up progress, and every step is an event in `audit/events.jsonl`.

## The same journey at other tiers

| Tier | Example | Stages that run | Where a person steps in |
|---|---|---|---|
| Small | New wording for one error message | 0, 1, 6, 7, 10 | Merge |
| Medium | Reschedule a round (above) | All | Ticket, plan review, merge, production |
| Large | Email reminders to candidates: a new external service on a personal-data path | All, each with its own approval | Ticket, PRD, UX, design + ADR, security review, merge, QA sign-off, staged production |
