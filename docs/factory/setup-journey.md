# Factory setup journey

How a team installs the factory in a repository, from the decision to adopt it to its first change running through it. The questions are below; what the answers produce and the config format are in [setup reference](setup.md).

## Who takes part

| Role | Part in setup |
|---|---|
| Factory owner (usually the tech lead) | Runs setup, owns `.factory/`, approves generated output |
| Sponsor / delivery manager | Organisation answers; signs off go-live |
| PM / scrum master | Team, process and PM-tool answers; approves the PM-tool bootstrap |
| Tech lead / architect | Engineering, skills and autonomy answers |
| DevOps | Delivery answers; creates credentials and runners |
| Security | Security answers; approves agent and integration credentials |
| One developer | Runs the pilot change |

## Greenfield and brownfield

| | Greenfield (new product) | Brownfield (existing code) |
|---|---|---|
| Scan | — | The repository is scanned and most engineering and delivery answers are prefilled |
| Specs | Written from the first change | Drafted from code and existing docs (L2), reviewed by the tech lead |
| Module manifests | Created with each module | Generated from the import graph |
| Gates | Strict from day one | Ratchet: today's gaps are the baseline, numbers may only improve |
| First change | A small feature | A real Known gap (here: VI7) |

## Phases

| # | Phase | Who | Output | Approval |
|---|---|---|---|---|
| 0 | **Prepare**: accounts and credentials ([checklist](#prerequisites)) | DevOps, PM | Bot users, API keys in the secret store, runner access | Security approves credentials |
| 1 | **Install the kit**: copy `.factory/`, generator, checks | Factory owner | Kit in a branch | — |
| 2 | **Scan** (brownfield): detect stack, layout, CI, tests, existing agent files, module graph | `meta-factory-setup` | Prefilled answers marked *detected* | — |
| 3 | **Interviews**: seven short sessions, one per answerer ([questions](setup-questions.md)) | Each owner with `meta-factory-setup` | Answers; detected ones confirmed or corrected | Each answerer confirms their session |
| 4 | **Review config**: the whole `factory.config.json` in one pull request | Factory owner | Reviewed config | **Tech lead and sponsor** |
| 5 | **Validate**: required answers present, named secrets set, one read-only call per integration, capabilities probed | `meta-factory-setup` | Validation report | — |
| 6 | **Generate**: preview of every file to be written, then write | Generator | Rules, roles, skills, tool files, docs skeleton, CODEOWNERS, CI, gates, schedules | Factory owner approves the preview |
| 7 | **Bootstrap tools**: labels, Factory ID field, stages, sprint convention in the PM tool; branch protection; environments | Generator, DevOps | Tools ready | **PM approves the PM-tool plan**; repo admin applies protection |
| 8 | **Baseline** (brownfield): draft missing specs and manifests, record existing gaps and untested requirements | Agents (L2), tech lead | Baseline committed | Tech lead |
| 9 | **Gates on**: strict, or ratchet from the baseline (ENG-11) | Factory owner | CI enforcing | — |
| 10 | **Pilot**: one change end to end ([journey](journey.md)) | One developer, the PM | A released change, its audit log, metrics | Go / no-go by the sponsor |
| 11 | **Calibrate**: after 2–3 sprints, tune score weights, capacity focus factor, skill thresholds | PM, tech lead | Setup re-run with new answers | — |

Re-running setup changes answers, never hand-written files: the generator compares the new config with the old and regenerates only what it owns.

## Prerequisites

| Item | Owner | Needed for |
|---|---|---|
| Admin rights on the repository host | DevOps | Branch protection, CODEOWNERS, environments |
| Group handles for each gate owner | PM | CODEOWNERS |
| PM-tool bot user and API credential | PM, DevOps | Ticket sync, bootstrap |
| Service mailbox and mail API credential | DevOps | DSRs |
| Transcript source access | PM | Meeting → tickets |
| Model and coding-tool licences; data policy agreed | Sponsor, security | Agents |
| CI runner (self-hosted for on-prem deploys) | DevOps | Pipelines |
| Secret store entries, named as the config will name them | DevOps | Everything above |

## Questions

88 questions in seven sessions. Each session takes one person; detected answers are shown for confirmation instead of being asked. `Default` is used when the answerer has no preference.

| Session | Answered by | Areas | Questions |
|---|---|---|---|
| 1 | Sponsor | ORG | 7 |
| 2 | PM / scrum master | TEAM, PROC | 18 |
| 3 | PM and DevOps | INT | 11 |
| 4 | Tech lead / architect | ENG, SKILL, GIT | 25 |
| 5 | DevOps | DEL | 14 |
| 6 | Security | SEC | 4 |
| 7 | Tech lead with the sponsor | AI | 9 |

The questions live in `.factory/setup/questions.json`, with each one's options, default, what the scan detects and what it drives. The readable list is generated from it: [setup questions](setup-questions.md).

## Commands

| Phase | Command |
|---|---|
| 2 Scan | `npm run factory:scan` |
| 3 Interviews | `npm run factory:init -- --session <n>` at a terminal; `npm run factory:config -- missing`, `set <ID> <value>`, `confirm <ID>` without one |
| 5 Validate | `npm run factory:validate` (`-- --probe` for the read-only calls) |
| 6 Generate | `npm run factory:gen -- --preview`, then `npm run factory:gen` |
| 8 Baseline | `npm run factory:baseline` |

Phase 7, the PM-tool bootstrap, has no command yet: it needs the PM-tool adapter (roadmap step 10).

## Setup is done when

- Every required answer is confirmed and the config is merged.
- Every integration passed its read-only call.
- `npm run lint` passes with the generated files, and CI runs on the host.
- Branch protection, CODEOWNERS and the production environment approvers are in place.
- The PM tool has the agreed labels, Factory ID field and stages.
- The pilot change is released and its metrics are recorded.

## Worked example: this repository

| Area | Detected by the scan | Still to ask |
|---|---|---|
| ORG | Name and purpose (README), on-prem (Compose, ADR-006), personal data (candidate fields) | Delivery model, report audiences |
| TEAM, PROC | — | All: no PM tool or roster in the repository |
| INT | Docs live in the repository | PM tool, transcripts, email, chat, calendar, HR |
| ENG | GitHub; npm workspaces; Node 22 (`.nvmrc`); Express, Prisma, Next.js; module globs; zod contract; Vitest; allocation coverage 100%; `R<n>` IDs | Playwright confirmation; traceability mode; strict or ratchet |
| DEL | GitHub Actions; Compose packaging; front end behind the same proxy as the API; hosted runners (`ubuntu-latest`); images built on the host; pino logs | Back end on-prem VM and no cloud (from ADR-006, to confirm); release strategy and approver. Finding: hosted runners can't reach the LAN-only VM, so deploys need a self-hosted runner ([DevOps](devops.md#this-repository)) |
| GIT | Trunk `main`; commits straight to it (no merge commits in the last 46); imperative subjects of 49 characters at most; no references | Branch pattern, merge method, when agents commit and push, when work reaches `main` ([git strategy](git.md)) |
| AI | `CLAUDE.md`, `AGENTS.md`, `.cursor/` present | Models and data policy, autonomy per stage, branch policy, budgets |
| SEC | — | Required scans, retention, credential approver |
