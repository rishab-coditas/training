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

## Session approval gates

| Part | Blueprint |
|---|---|
| Approval record | `changes/F-<n>/approvals.md`: one row per gate (PRD, design, merge, production) with who, when, and the commit approved |
| How a person approves | `npm run approve -- F-<n> <gate>`: asks for confirmation at an interactive terminal, records the git user, appends an audit event |
| Agents can't approve themselves | Generated deny rule for agents on `npm run approve*` (Claude Code permission settings; the equivalent elsewhere); the command refuses to run without a TTY; CI accepts an approval only if the commit adding it is approved by the gate's CODEOWNER |
| What the hook blocks | Writing `design.md`, `delta/`, `ux/` before the PRD gate · writing `tasks.md` or code for the change before the design gate · `git push` to `main` always |
| Hook implementation | `PreToolUse` hook (Claude Code) calls `node scripts/gate.mjs <tool> <path>`; exit code 2 blocks with a message naming the missing approval |
| Other tools | Where a tool supports hooks, the generator emits the same call; otherwise only CI and CODEOWNERS enforce it |
| Generated from | `.factory/gates.json` (gate → paths it protects → approver group), produced from setup answers TEAM-2 and AI-3 |

The approval in the session is a convenience; the CODEOWNERS review on the pull request stays the authority.

## Sensors

Small checks run on one file, as a command: `npm run sense -- <path>`. Fast (under a second), no network.

| Sensor | File | Checks |
|---|---|---|
| `sections` | any document made from a template | Every `##` heading in the template is present and not empty. **The template is the definition of required sections**, so there is no second list to keep in step |
| `ids` | `proposal.md`, `delta/*.md`, specs | IDs well-formed; new `R<n>` is the next free number in that module; no reused IDs |
| `trace` | `tasks.md`, `test-plan.md` | Every delta `R<n>` has a task and a test layer; every task names an `R<n>` |
| `acceptance` | `proposal.md`, `PRD.md` | Every `PR-n` has at least one Given/When/Then |
| `deps` | `tasks.md` | `Depends on` names existing tasks; no cycles |
| `status` | `proposal.md`, ADRs | Status is one of the allowed values |
| `lane` | change folder | Files required by the lane exist; files forbidden by the lane don't (a refactor has no `delta/`) |
| `secrets` | any written file | No tokens or keys in plain text |

| Runs | How |
|---|---|
| As the agent writes | `PostToolUse` hook on Write/Edit calls `npm run sense -- <path>`; failures are fed back to the agent |
| In CI | `npm run sense -- --all` over `changes/` and `docs/`, inside `npm run lint` |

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
| `pr.opened`, `pr.merged` | Repository host event | number, reviewer |
| `deploy.started`, `deploy.finished`, `rollback` | Release pipeline | environment, image tag, result |
| `change.closed` | `close-change` | specs updated, folder archived |

| Rule | Enforced by |
|---|---|
| Append-only | CI fails if a pull request removes or edits an existing line in any `events.jsonl` |
| Written by tools, not by hand | Events come from hooks, scripts, the runner and CI; a sensor rejects malformed lines |
| No personal data beyond actor IDs | `secrets` sensor; schema has no free-text fields except error messages |
| Feeds the metrics | [Pilot metrics](feasibility.md#pilot-metrics) and PM reports are computed from these events |
