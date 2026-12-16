# Project management

The PM layer of the factory: meetings become tickets, tickets are groomed, planned into sprints within capacity, picked by the right persona (human or agent), and reported on daily. The team's **PM tool** (chosen at [setup](setup.md): ProofHub, Jira, Linear, Azure Boards, …) is the system of record for tickets; the repository is the system of record for specs and code. ProofHub is used below as the worked example.

## What is built

On demand, through the connectors a person has connected (the `connectors` rule sets the guardrails: read before writing, show recipients and text before sending, names and emails never in git):

| Ask for | Skill | Repository command it uses |
|---|---|---|
| The next ticket or task (the picker below) | `proc-pick-task` | `npm run factory:next -- --role <role>`, `--start`, `--release` (WIP limit PROC-8) |
| Update a ticket from the repository | `pm-update-ticket` | `npm run factory:status -- F-<n>` |
| Raise or clear a blocker | `pm-raise-blocker` | `npm run factory:blocker -- F-<n> "<text>"`, `--resolve B<n>` |
| Request a resource (person, access, licence, capacity, budget) | `pm-resource-request` | — |
| Send my DSR | `pm-send-dsr` | `npm run factory:dsr` (draft from commits, audit events, started tasks, blockers; never sends) |
| Collect the team's DSRs and send the roll-up | `pm-collect-dsr` | — |
| Leave and out-of-office notice | `pm-leave` | `npm run factory:next -- --release <task>` |
| Tickets from a meeting | `pm-meeting-to-tickets` | — |

Not built: anything that runs on a schedule without a person (DSR collection at 09:30, the roll-up at 10:30, ticket sync) and the PM-tool bootstrap. They need the adapter and a service credential ([ADR-009](../adr/ADR-009-pm-tool-integration.md)) and a scheduler. Sprint planning, grooming and capacity are still blueprint. A Claude Code plugin is only another way to ship these skills; `factory:gen` can produce one later.

## Split of responsibility

| Lives in | Holds | Never holds |
|---|---|---|
| **PM tool** | Tickets, sprints, assignment, workflow stage, estimates, time logged, comments | Requirements text (links to the spec instead) |
| **Repository** | BR/PR/R requirements, `changes/F-nnn/`, tests, code | Who works on what, status, time |
| **Factory PM service** | Sync state (ticket ↔ factory ID), drafts awaiting approval, run log | Anything that is the source of truth elsewhere |
| **Team roster** (outside git) | People, personas, skills, hours, email, leave | — It is personal data, so not in the repository |

The link is one custom field on every PM-tool ticket: **Factory ID** (`F-012`, `F-012.3`, `visitors R11`, `G4`).

## PM tool adapter

Every PM tool is reached through one adapter (an MCP server) with the same operations, so skills never name a vendor:

| Operation | Used by |
|---|---|
| `listTickets(filter)`, `getTicket(id)` | Dedupe, picker, grooming, sync |
| `createTicket`, `updateTicket`, `comment` | Meeting → tickets, grooming, DSR blockers |
| `moveToStage(id, stage)` | Sync, picker |
| `listSprints`, `createSprint`, `addToSprint` | Planning |
| `listPeople` | Roster, assignment |
| `listTimeEntries(range)` | Capacity, estimates, DSR drafts |
| `subscribe(events)` | Sync, when the tool has webhooks; otherwise polling |

Setup records each tool's capabilities, and the adapter fills gaps by convention. Worked example, ProofHub API v3: projects, task lists, tasks (subtasks, labels, assignees, estimates, custom fields, workflow stages), people, timesheets and time entries. It has **no sprint object and no webhooks** in its published API, so sprints are task lists and sync polls.

| Agile concept | Generic | ProofHub example | Factory ID |
|---|---|---|---|
| Product | Project / board | Project | — |
| Backlog | Backlog | Task list `Backlog` | — |
| Sprint | Native sprint, or a convention | Task list `Sprint <n> · <start>–<end>` | `S<n>` |
| Epic | Epic, or label | Label `epic:F-nnn` | `F-nnn` |
| Story | Story / issue type | Task, label `story` | `PR-n` |
| Task | Task / sub-task | Task or subtask, label `task` | `F-nnn.k` from `dev/tasks.md` |
| Bug | Bug type | Task, label `bug` | `<module> R<n>` it breaks |
| Persona | Label or component | Label `persona:dev`, `persona:qa`, … | — |
| Agent-eligible | Label | Label `agent-ok` | — |
| Estimate | Points or hours | `estimated_hours` / `estimated_mins`, or a custom field | — |
| Status | Workflow status | Workflow stage | Change state |

Workflow stages, mapped to the [change state machine](architecture.md#change-state):

| PM-tool stage (names set at setup) | Change state | Who moves it |
|---|---|---|
| Backlog | draft, proposed | PM |
| Ready | designed and passes Definition of Ready | Grooming |
| In progress | building | Picker, on assignment |
| In review | in-review | Pull request opened (sync) |
| QA | verifying | Merge (sync) |
| Done | released / closed | Definition of Done met (sync) |
| Blocked | blocked | Anyone; agents after 3 gate failures |

## Capabilities

### 1. Meeting → tickets

```
transcript ──► extract ──► classify ──► dedupe ──► draft tickets ──► PM review ──► PM tool
 (source)     actions,     story/bug/   against      with quote +     approve /     create, label,
              decisions,   task/        open         timestamp as     edit /        link back to
              risks, asks  question     tickets      evidence         reject        meeting
```

| Step | Rule |
|---|---|
| Sources | One adapter per source: a meeting-notes connector, Google Meet or Teams transcripts, an uploaded `.vtt`/`.txt`. Decision open |
| Extract | Every item carries the **verbatim quote and timestamp** it came from. No quote, no ticket |
| Classify | Story, bug, task, decision (to an ADR or proposal), question (to its owner), risk |
| Dedupe | Match against open PM-tool tickets by title and Factory ID; propose a comment on the existing ticket instead of a duplicate |
| Draft | Title, description, acceptance criteria if stated, suggested persona, suggested assignee (never auto-set), due date only if said |
| Review | The PM approves, edits or rejects each draft in one batch. Nothing reaches the PM tool without approval |
| Feedback | PM edits are logged; edit rate per item is a quality metric |

### 2. Team and capacity

Roster per person: personas (dev, QA, UX, DevOps, PM), skills, modules owned (`module.json` `owner`), hours per day, working days, focus factor, email, PM-tool person ID.

```
available hours = working days in sprint × hours per day × focus factor
                  − leave − holidays − ceremonies
capacity by persona = Σ available hours of people holding that persona
```

| Input | Source |
|---|---|
| Leave, holidays | HR system (for example a Zoho People connector) or a shared calendar. Decision open |
| Focus factor | Starts at 0.7; recalibrated each sprint from logged time vs available |
| Velocity | Done estimate per sprint, mean of the last 3 |
| Actuals | PM-tool time entries linked to tickets (or a separate time tracker, set at setup) |

### 3. Grooming (backlog refinement)

Before the meeting, the `scrum-master` agent prepares the top of the backlog:

| Check (Definition of Ready) | Agent action when it fails |
|---|---|
| Acceptance criteria in Given/When/Then | Drafts them from the proposal or asks the PM |
| Linked Factory ID (`PR-n`, `F-nnn.k` or `R<n>`) | Flags; links if obvious |
| Estimated | Suggests from similar done tickets (actual time), with the 3 nearest as evidence |
| Fits in one sprint and one pull request | Proposes a split |
| Dependencies known and not blocked | Lists them |
| Persona label set | Suggests one |

In the meeting, people decide; the agent records decisions from the transcript (capability 1) and updates tickets after approval.

### 4. Sprint planning

| Step | Who |
|---|---|
| Compute capacity per persona for the sprint | Agent |
| Propose scope: Ready tickets by priority until **each persona's** capacity is full (a QA-heavy sprint is limited by QA, not dev), dependencies first, 15% buffer | Agent |
| Show the plan: per-person load, per-persona load, what didn't fit and why | Agent |
| Commit | **Team, in planning** |
| Create the sprint list and move tasks into it | Agent, after commit |

### 5. Ticket picker and assignment

One rule set for people and agents.

```
eligible = in current sprint ∧ stage Ready ∧ persona matches ∧ dependencies done ∧ under the picker's WIP limit
order    = priority ▸ blocks others ▸ module the picker owns ▸ oldest
```

| Picker | Behaviour |
|---|---|
| Human (dev, QA, UX, DevOps) | Asks "what next?" in their tool; gets the top 3 with reasons; picking assigns and moves to In progress |
| Agent persona | Only tickets labelled `agent-ok` (small, Ready, specs complete); runs the matching skill (`implement-task`, `fix-bug`); stops per the escalation rule |
| PM assignment | Agent suggests by skills, remaining capacity and module ownership; **PM confirms** |

WIP limit default: 2 per person, 1 per agent run.

### 6. Daily status reports (DSR)

```
 09:30 getter ──► draft per person from yesterday's activity ──► person confirms or edits by reply
 10:30 sender ──► consolidated report per audience role ──► email
```

| Part | Rule |
|---|---|
| Draft | Built from PM-tool stage changes, time entries, pull requests and commits for that person. Yesterday / today / blockers |
| Confirmation | The person replies to confirm or correct. **Without a reply the report says "no update", never an invented one** |
| Blockers | Each blocker becomes a comment on its ticket and a line in the PM's report; repeated blockers become a ticket |
| Audiences | Developer, QA → team lead. Team lead, PM → delivery manager (rolled up per sprint: burn-down, risks). Client report → only after PM approval |
| Email | One service mailbox, through Gmail API or Microsoft Graph. Decision open |
| Opt-in | Activity-based drafts are shown to the person first; reports never rank individuals |

### 7. Sprint review and retro

| Output | Built from |
|---|---|
| Review: done vs committed, carry-over, demo list | PM-tool sprint, change states |
| Metrics: velocity, commitment reliability, cycle time, blocked time | PM-tool history, time entries |
| Retro actions | Retro transcript through capability 1; each action becomes a ticket with an owner |

## Personas added

| Role | Owns | Skills (to write in `.factory/`) |
|---|---|---|
| `scrum-master` | Ceremonies, backlog health, capacity, DSR | `pm-meeting-to-tickets`, `groom-backlog`, `plan-sprint`, `pm-collect-dsr`, `pm-send-dsr`, `sprint-report` |
| `pm` (extends `product`) | Priorities, approvals, stakeholder reports | Reviews drafts; approves tickets, scope, client reports |
| All delivery personas | Their tickets | `proc-pick-task`, `pm-update-ticket`, `pm-raise-blocker`, `pm-resource-request`, `pm-leave` |

## Integration architecture

```
            ┌────────────── Factory PM service (separate from the product code) ──────────────┐
meetings ──►│ transcript adapters                                                             │
            │ agents: scrum-master skills  ◄──► MCP tools: pm-tool · email · calendar · HR    │──► PM tool
roster  ───►│ capacity engine (pure functions, tested like allocation.engine)                 │──► email
git/CI  ───►│ sync worker: webhooks or polling, reads PRs and CI, updates stages and IDs      │
            │ store: sync map, drafts, run log                                                │
            └─────────────────────────────────────────────────────────────────────────────────┘
```

| Component | Blueprint |
|---|---|
| PM-tool adapter | An MCP server per tool, implementing the operations above. Use the vendor's MCP server where one exists; otherwise build it (for ProofHub: API v3, `X-API-KEY` and a required `User-Agent`; none published was found) |
| Rate limit | Per tool, recorded at setup (ProofHub: 25 requests per 10 s per account and IP); queue with `Retry-After` handling |
| Identity | A dedicated bot user or app credential, so automated changes are attributable and revocable |
| Sync | Webhooks where offered; otherwise poll every few minutes. Idempotent by Factory ID |
| Scheduling | DSR and sync jobs on a scheduler (CI cron or a small worker) |
| Where it lives | Its own package or repository, reused across projects; this repository only carries the `changes/` and IDs it reads |
| Capacity engine | Pure functions with their own spec and tests, the same pattern as `allocation.engine` |

## Human gates in PM

| Action | Autonomy | Gate |
|---|---|---|
| Create tickets from a meeting | L3 | PM approves the batch |
| Edit an existing ticket's scope | L3 | PM approves |
| Sync stage from PR/CI events | L4 | — |
| Grooming prep | L4 | Decisions made by people in the meeting |
| Sprint scope | L3 | Team commits |
| Assignment | L3 (L4 for `agent-ok`) | PM confirms or the person picks |
| Individual DSR | L3 | The person confirms |
| Team DSR to internal roles | L4 | — |
| Client-facing report | L3 | PM approves |

## Feasibility

| Capability | Feasible now? | Depends on |
|---|---|---|
| Meeting → ticket drafts | Yes | A transcript source; quote-evidence rule keeps hallucinations reviewable |
| Create and update tickets | Yes, for any tool with an API | Bot credential; a custom field for Factory ID; the plan includes API, workflows and custom fields |
| Sprints | Yes | Native where the tool has sprints; by convention otherwise (ProofHub) |
| Real-time sync | Depends on the tool | Webhooks give seconds; polling (ProofHub) gives minutes of lag |
| Capacity planning | Yes | Roster and leave source; focus factor calibrates after 2–3 sprints |
| Ticket picker | Yes | Labels and Definition of Ready kept up by grooming |
| DSR collection and sending | Yes | Mail API and a service mailbox; people's replies |
| Estimation suggestions | After ~3 sprints | Enough done tickets with logged time |

## Metrics

| Metric | Target to agree |
|---|---|
| Meeting items approved without edit | ≥ 70% |
| Duplicate tickets created | 0 |
| Tickets meeting Definition of Ready at planning | ≥ 90% |
| Commitment reliability (done ÷ committed) | ≥ 80% |
| DSR reply rate | ≥ 90% |
| PM hours per sprint on admin | Lower than before the pilot (measure a baseline first) |

## Risks

| Risk | Mitigation |
|---|---|
| Invented action items or wrong speaker | Quote and timestamp on every item; PM approval before creation |
| Transcripts and emails hold personal and client data | Process only approved sources; keep drafts short-lived; no transcript text in tickets beyond the quote |
| Activity-based DSR feels like surveillance | Person confirms their own; no individual ranking; opt-in |
| Two systems drift | The PM tool owns status, repo owns requirements; Factory ID is the only shared key; sync is one-way per field |
| PM-tool rate limit or outage | Queue and retry; sync is idempotent |
| Estimates from too little history | Show evidence tickets; people decide |

## Open decisions

| Decision | Options |
|---|---|
| PM tool | Answered at setup, question INT-1 ([setup journey](setup-journey.md)) |
| Transcript source | Meeting-notes connector, Meet/Teams export, manual upload |
| Email provider | Gmail API or Microsoft Graph; service mailbox name |
| Leave source | HR system connector, shared calendar, or a roster field |
| Estimation unit | Hours or story points, depending on the tool and team |
| Sprint length and ceremonies | 2 weeks is the default assumption |
| DSR times and audiences | Per team |
| Where the PM service runs | Alongside the factory runner, or its own small service |

Worked-example source: [ProofHub API v3](https://github.com/ProofHub/api_v3) (README: base URL, headers, rate limit; `sections/tasks.md`, `tododlists.md`, `people.md`, `time.md`).
