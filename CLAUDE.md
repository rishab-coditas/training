<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Code

- A server module is `<m>.routes.ts` (HTTP, zod, `requireRole`), `<m>.service.ts` (rules, `createXService(deps)`), `<m>.repository.ts` (Prisma only), `<m>.types.ts`. Wire it in `server/src/container.ts`.
- Services receive their collaborators, including `clock`. Use `clock.now()`, never `Date.now()`, in business code.
- `allocation.engine.ts` is pure functions: no I/O, no imports from repositories. ESLint enforces this, and `npm test` requires 100% coverage of it.
- Domain errors map to the HTTP error contract in `docs/architecture/ARCHITECTURE.md`. Add a row there when you add an error.
- Unit tests use fake repositories. Rules only Postgres can enforce get a `*.db.test.ts`.

# Connectors

- The PM tool (ProofHub, Jira, Linear, …), email, drive and chat are reached through connectors (MCP servers) the person has connected. Setup says which tool is which: `npm run factory:config -- get <ID>` for INT-1 (PM tool), INT-2 (transcripts), INT-3 (email), INT-4 (chat), INT-8 (documents), TEAM-3 (roster), TEAM-7 (leave register).
- If the setup answer is missing, stop and name the setup session that asks it. If the connector isn't connected, name the one to connect and stop. Never invent a result.
- Read before you write. Add rows, tickets and comments; never overwrite or delete existing ones.
- Show the recipients and the exact text before anything is sent or posted, and wait for a yes. Without a send tool, create a draft and say so.
- Email only people the person confirmed. Names, emails and leave reasons stay in the external tools: never write them into the repository, logs or audit events.
- Report in two or three lines: what changed where, with links, and what waits on the person.

# Context

- Work one task from `dev/tasks.md` per session where you can; start a new session for the next task.
- Send wide searches and file reading to a sub-agent and keep its conclusion, not the file dumps.
- `/compact <focus>` when the same task continues but the history is noise; `/clear` before unrelated work.
- At the hand-off point (setup answer AI-9, default 60% of the way to auto-compaction), start no new work: write a handoff with the `proc-handoff` skill and continue in a new session. In Claude Code the status line and hooks do this when AI-8 includes "context handoff". Other tools can't see their usage, so hand off at each task boundary or as soon as earlier decisions start slipping.
- Handoffs live in `.factory/local/handoffs/` (git-ignored). Never put secrets or personal data in one.

# Git

- Create, switch or delete a branch, and push, only when the person asks.
- One logical change per commit. Subject in the imperative, capitalised, no full stop, 50 characters or fewer. A body wrapped at 72 says what and why.
- Never commit `.env` files or `conversation-*.txt` (planning transcripts with personal data).

# Visitor Registry

On-prem web app that hands out 30 visitor cards by priority. npm workspaces: `shared` (types, zod contract), `server` (Express, Prisma, pg-boss), `client` (Next.js).

- Node 22 is required (`nvm use`). Commands: `npm test`, `npm run test:db`, `npm run lint` (includes `check:trace` and `factory:check`), `npm run typecheck`, `npm run build`.
- Map of the repository, personas and the flow from idea to production: `docs/FACTORY.md`. Read it before starting a feature.
- Architecture, data model and error contract: `docs/architecture/ARCHITECTURE.md`. Why choices were made: `docs/adr/`.
- Work in flight lives in `changes/F-<nnn>-<slug>/`. Start one with `npm run new:change -- <slug> --lane <lane>`, then `npm run factory:triage -- F-<nnn>`. `npm run factory:status` shows where each stands.

# Personal data and secrets

- Candidates' names, phones and emails are personal data. Never put them in notifications, logs, test fixtures copied from real data, or docs.
- Secrets come from environment variables listed in `server/.env.example`. Never hard-code or log them.
- A new dependency or external service needs an ADR (`docs/adr/`): the system must run on-prem with no cloud dependency at runtime (`docs/product/NFR.md`).

# Specs and tests

Follow the **Spec rules** in `README.md`. In short:

- Behaviour changes update the module's `spec/requirements.md` in the same commit. A change still being built writes its spec changes to `changes/F-<n>/architect/delta/<module>.md` instead.
- Write the test first, titled with the requirement ID (`R4 …`). A requirement with no test says why: `_Untested: <reason>._`.
- Something the spec asks for that the code doesn't do goes under **Known gaps**. Never rewrite a spec to match a bug.
- Request bodies are defined once, in `shared/src/api.ts`.
- IDs are never reused or lettered. Business `BR-n`, product `PR-n`, non-functional `NFR-n`, decisions `ADR-nnn`, changes `F-nnn`, module requirements `R<n>`.

# Roles

Personas for each stage of `docs/FACTORY.md`. Claude Code: sub-agents in `.claude/agents/`. Other tools: skills named `role-<name>`.

- **architect**: Architect. Turns an approved proposal into a design, spec deltas, contract changes and ordered tasks. Use before any code is written.

- **developer**: Developer. Implements one task from a change's dev/tasks.md, test first, until every check passes. Use for each build task or bug fix.

- **devops**: DevOps / SRE. Plans the release, migrations, configuration and rollback for a change, and keeps environments and runbooks current. Use before a release.

- **product**: Product / BA. Turns a request into a proposal with BR and PR IDs and testable acceptance criteria. Use at the start of a feature.

- **qa**: QA / automation. Writes the test plan, end-to-end journeys and manual check list for a change, and records results. Use after design approval and again before release.

- **reviewer**: Code reviewer with a fresh context. Reviews one unit (a task) against its design and plan. Use for each task before its work reaches the trunk.

- **security**: Security engineer. Writes security test instructions into a change's test plan at planning, and reviews code only for changes on high-risk paths (auth, verification, audit, notifications, personal data).

- **ux**: UX designer. Writes flows, screen specs and copy for new or changed screens, with every state listed. Use after the proposal is approved.

# Skills

Workflows in `.claude/skills/` and `.agents/skills/`.

- **close-change**: Close a released change - copy its spec deltas into module specs, update the PRD, ADRs and verification, and archive its folder. Use when a change is released and every task in dev/tasks.md is merged.

- **fix-bug**: Fix a bug through the bug lane, with no change folder - a failing test named after the broken requirement, then the fix. Use when behaviour does not match a spec.

- **implement-task**: Implement one task from changes/F-<n>/dev/tasks.md test first, until every check passes. Use for each build task of an approved change.

- **meta-factory-setup**: Run or update the one-time factory setup - detect answers from the repository, ask the open setup questions, validate them and generate the files they drive. Use when setting the factory up, or when a team, tool or integration changes.

- **new-module**: Add a new server or client module with the standard layout - spec, tests, routes, service, repository, types. Use when a change's design adds a module.

- **pm-collect-dsr**: Collect the team's daily status reports and send a roll-up to each audience. Use when the PM or scrum master asks for the team's DSRs, a stand-up summary, or who hasn't reported.

- **pm-leave**: Record leave and send the out-of-office notice - log it in the team's leave register, email the people who need to know, and hand back started tasks. Use when someone says they will be away, or asks to add leave, PTO, a sick day, WFH or a half day.

- **pm-meeting-to-tickets**: Turn a meeting transcript or notes into PM-tool tickets - action items, decisions and blockers with owners - after the PM confirms. Use when someone shares a transcript or meeting notes and wants tickets from it.

- **pm-raise-blocker**: Raise a blocker so it reaches whoever can clear it - logged on the change, flagged on the PM ticket and sent to the owner. Use when work can't go on because of another person, team, decision, access or dependency.

- **pm-resource-request**: Request a resource the work needs - a person or skill, access, a licence, hardware, cloud capacity or budget - as a tracked request with an approver. Use when someone needs something they can't get themselves.

- **pm-send-dsr**: Send a person's daily status report - drafted from repository records, confirmed by the person, emailed to their audience. Use when someone asks to send their DSR or stand-up update.

- **pm-update-ticket**: Bring a change's PM-tool ticket up to date with the repository - stage, progress, blockers and links. Use after a change advances or a task is ticked, or when someone asks to update a ticket.

- **proc-handoff**: Write a handoff so a new session can continue the work, or continue from one. Use when the Stop hook or the status line says to hand off, when a long session reaches a task boundary, or when a session starts from a handoff.

- **proc-pick-task**: Find the next piece of work for a role and start it - ready tasks and due documents in the repository, and Ready tickets in the PM tool. Use when someone asks what to do next or for a new ticket, or an agent has finished a task.

- **proc-triage-change**: Score a change's complexity, set its tier and create the role files that tier needs. Use after a ticket is written, and again whenever the design changes a complexity signal.

- **start-change**: Start a new feature or change in this repository, from request to approved design. Use when someone asks to build a feature, add a module or change behaviour.
