# Controls: approvals, sensors, audit

What stops an agent at the right moment inside a session, checks each document as it is written, and records everything that happened to a change.

## Principle: layered enforcement

| Layer | When it acts | Authority | Example |
|---|---|---|---|
| **Sensor** | As a file is written | Advisory: the agent sees the failure at once | `proposal.md` is missing "Out of scope" |
| **Session gate** (hook) | Before a tool call | Blocks the agent in that session | No writing `design.md` before the PRD is approved |
| **CI gate** | On every push and pull request | Blocks the merge | `npm run lint`, `npm test`, `npm run sense` |
| **Platform gate** | At merge and deploy | Final: a named person | CODEOWNERS review, environment reviewers |

This **changes the earlier "no hooks" rule** to: hooks are allowed for early enforcement, but every hook only calls a command (`scripts/…`), and CI or the platform enforces the same rule again. A tool without hooks loses the early warning, never the gate.

## What is built

| Part | Command | Where it differs from the blueprint below |
|---|---|---|
| Gates, tiers, role files | `.factory/layout.json` | Replaces `.factory/gates.json`. The ux, design and plan gates protect code only: the architect writes `dev/tasks.md` before the plan gate |
| Approvals | `npm run factory:approve -- F-<n> <gate>` | Stored as `approval.granted` and `approval.rejected` events in `audit/events.jsonl`, not in `approvals.md`. Refuses without a terminal or with `FACTORY_ROLE` set, and the session hook blocks agents from running it. An agent that works around both (a fake terminal, a direct write to the log) is caught only by the pull request review: the session approval is a speed bump, not the control |
| State changes | `npm run factory:advance -- F-<n> <state>` | Checks the gates due by that state and runs the sensors on the documents due by it. Platform gates (merge, production) need `--evidence <url>` |
| Session gate | `scripts/factory/gate.mjs` | Installed as a Claude Code `PreToolUse` hook by `factory:gen` only when AI-8 is answered; the active change comes from `FACTORY_CHANGE` or `F-<nnn>` in the branch name |
| Sensors | `npm run factory:sense -- <path>` · `--all` (in `npm run lint`) · `--hook` | `ids` checks form only (next free number is not built). `untested` is a ratchet in `check:trace` against `.factory/baseline.json` (`npm run factory:baseline`), on only when ENG-11 is `ratchet`. `lane` does not recheck the score: `factory:triage` owns it |
| Git strategy | `npm run factory:commit-check` (in CI) · the session hook's push rules | Commit messages and branch names are checked against GIT-*; protected branches come from GIT-1 and GIT-2 ([git strategy](git.md)) |
| Context handoff | `scripts/factory/context.mjs` (status line, Stop, SessionStart, PreCompact) · `npm run factory:resume` | At the AI-9 share of the way to compaction the agent writes a handoff and the work continues in a new session; on only when AI-8 includes it ([context strategy](context.md)) |
| Audit log | written by every command; `npm run factory:audit-check` (in `npm run lint`) | Actor is `FACTORY_ROLE`/`FACTORY_TOOL` for agents, git `user.name` for people, never an email |
| Not built | — | Reviewer read-scope hook; a CODEOWNERS line for `changes/*/audit/` |

## Session approval gates

| Part | Blueprint |
|---|---|
| Approval record | `changes/F-<n>/approvals.md`: one row per gate (PRD, design, merge, production) with who, when, and the commit approved |
| How a person approves | `npm run approve -- F-<n> <gate>`: asks for confirmation at an interactive terminal, records the git user, appends an audit event |
| Agents can't approve themselves | Generated deny rule for agents on `npm run approve*` (Claude Code permission settings; the equivalent elsewhere); the command refuses to run without a TTY; CI accepts an approval only if the commit adding it is approved by the gate's CODEOWNER |
| What the hook blocks | Writing `design.md`, `delta/`, `ux/` before the PRD gate · writing `tasks.md` or code for the change before the design gate · `git push` to `main` always |
| Hook implementation | `PreToolUse` hook (Claude Code) calls `node scripts/gate.mjs <tool> <path>`; exit code 2 blocks with a message naming the missing approval |
| Other tools | Where a tool supports hooks, the generator emits the same call; otherwise only CI and CODEOWNERS enforce it |
| Role write scope | Each role writes only its own folder in a change (`product/`, `ux/`, `architect/`, `dev/`, `qa/`, `security/`, `devops/`); `audit/` is written only by tools. The CI counterpart: CODEOWNERS per subfolder |
| Reviewer scope | While the reviewer reviews one unit (a task), a `PreToolUse` hook allows reads of only: the diff, the change folder (design, delta, the task, test plan), the unit's module and the public files of the modules it depends on. Keeps the review on the unit's design and plan and stops it anchoring on unrelated code. Cross-module breakage is left to CI (typecheck, tests). This hook has no CI counterpart: it shapes the review, it isn't a gate |
| Generated from | `.factory/gates.json` (gate → tiers it applies to → paths it protects → approver group), produced from setup answers TEAM-2, AI-3 and PROC-11 |

The approval in the session is a convenience; the CODEOWNERS review on the pull request stays the authority.

## Sensors

Small checks run on one file, as a command: `npm run sense -- <path>`. Fast (under a second), no network.

Sensors split by what they need to read. Only sensors that match the file just written **and** need nothing but that file run after a write; everything that reads across files runs at the gate.

| Sensor | File | Checks | After write | At gate |
|---|---|---|---|---|
| `sections` | any document made from a template | Every `##` heading in the template is present and not empty. **The template is the definition of required sections**, so there is no second list to keep in step | ✓ | ✓ |
| `ids` | `proposal.md`, `delta/*.md`, specs | IDs well-formed (after write); new `R<n>` is the next free number in its module and no ID is reused (gate: reads the module spec) | form only | ✓ |
| `acceptance` | `proposal.md`, `PRD.md` | Every `PR-n` has at least one Given/When/Then | ✓ | ✓ |
| `status` | `proposal.md`, ADRs | Status is one of the allowed values | ✓ | ✓ |
| `secrets` | any written file | No tokens or keys in plain text | ✓ | ✓ |
| `deps` | `tasks.md` | `Depends on` names tasks in the same file; no cycles | ✓ | ✓ |
| `trace` | `tasks.md`, `test-plan.md`, `delta/` | Every delta `R<n>` has a task and a test layer | — | ✓ |
| `lane` | change folder | Files required by the lane and tier exist; files forbidden by the lane don't (a refactor has no delta); `ticket.md` score matches its signals | — | ✓ |
| `untested` | specs, deltas | New `_Untested_` notes in this change have an approval ([traceability](#traceability)) | — | ✓ |

| Runs | How |
|---|---|
| After a write | `PostToolUse` hook on Write/Edit calls `npm run sense -- <path>`, which runs only the single-file sensors matching that path; failures go back to the agent |
| At the gate | `npm run sense -- --all` over `changes/` and `docs/`, inside `npm run lint`, in CI |

## Traceability

Two links, with different strength.

| Link | How it is recorded | Strength | Why |
|---|---|---|---|
| Requirement → test | `R<n>` in a test title (`check-trace`) | **Hard gate** by default: lint fails | It is the only check that found the 36 untested requirements; advisory rules in this repo drifted within a day |
| Requirement → files | Generated map: the files each task changed (from `artifact.written` events), keyed by the task's `R<n>` | Advisory: shown to agents, reviewers and `qa-spec-drift` | Tells where a requirement lives; a link to a file doesn't prove behaviour |

| Gap | Handling |
|---|---|
| A requirement no test names | An `_Untested: <reason>._` note is a **waiver**, not a fix. A note added in a change is raised as a gap and needs approval at the design or merge gate (`untested` sensor; CODEOWNER on the spec) |
| Existing notes (36 today) | Accepted as a baseline; each removal by a new test is reported as progress |
| Strictness | A setup answer (ENG-10): `strict` (lint fails) or `advisory` (report and approve gaps). Default `strict` |

## Per-change audit log

`changes/F-<n>/audit/events.jsonl`: append-only, one JSON object per line. `runs.md` becomes a summary generated from it.

```json
{"ts":"2026-12-16T10:02:11Z","change":"F-001","event":"gate.result","actor":{"kind":"agent","role":"developer","tool":"claude-code","model":"<id>"},"stage":"build","task":"F001.2","data":{"command":"npm test","exit":1,"durationMs":41210}}
```

| Event | Recorded when | Data |
|---|---|---|
| `change.created` | `new:change` runs | lane, slug |
| `stage.entered`, `stage.exited` | State changes | from, to, reason |
| `artifact.written` | A change document or file is written | path, content hash, role |
| `sensor.result` | A sensor runs | sensor, path, pass/fail, messages |
| `gate.result` | A CI or local gate command runs | command, exit code, duration |
| `approval.requested`, `approval.granted`, `approval.rejected` | Session or platform gate | gate, approver, commit |
| `agent.run.started`, `agent.run.finished` | Runner starts or ends a run | tool, model, role or skill, turns, tokens, cost, outcome |
| `escalation` | Attempts exhausted or a question for a person | what was tried, last error |
| `human.edit` | A person changes agent output | path, size of the edit |
| `ticket.linked`, `ticket.moved` | PM-tool sync | ticket ID, stage |
| `task.started`, `task.released` | `factory:next -- --start`, `--release` | task |
| `blocker.raised`, `blocker.resolved` | `factory:blocker` | ID, text, task; note |
| `session.handoff` | An agent hands off at the context threshold | percent (no content) |
| `pr.opened`, `pr.merged` | Repository host event | number, reviewer |
| `deploy.started`, `deploy.finished`, `rollback` | Release pipeline | environment, image tag, result |
| `change.closed` | `close-change` | specs updated, folder archived |

| Rule | Enforced by |
|---|---|
| Append-only | CI fails if a pull request removes or edits an existing line in any `events.jsonl` |
| Written by tools, not by hand | Events come from hooks, scripts, the runner and CI; a sensor rejects malformed lines |
| No personal data beyond actor IDs | `secrets` sensor; schema has no free-text fields except error messages |
| Feeds the metrics | [Pilot metrics](feasibility.md#pilot-metrics) and PM reports are computed from these events |
