# Delivery: test automation, pipelines, environments

From merge to production, and the QA and DevOps parts of the blueprint.

## End-to-end tests (QA)

Playwright, in its own workspace.

```
e2e/
├─ playwright.config.ts        projects: chromium (staff screens), tablet viewport (kiosk)
├─ journeys/
│  ├─ kiosk-check-in.spec.ts   @PR-n tags in test titles
│  ├─ card-issue-return.spec.ts
│  └─ interview-result.spec.ts
├─ pages/                      page objects: LoginPage, KioskPage, ReceptionPage, …
├─ fixtures/                   seed through the API (users, cards, a TA sheet), never real data
└─ support/                    axe accessibility check, auth state per role
```

| Rule | Why |
|---|---|
| One journey per `PR-n`, tagged `@PR-n` | `check-trace` can require an e2e test per product requirement |
| Data is created through the API in each test | Tests stay independent; no shared fixtures to corrupt |
| Selectors by role and label, not CSS | Survive restyling; double as an accessibility check |
| Runs against the built stack, not dev servers | Proves what ships |
| Failures keep trace, video and screenshot as CI artifacts | An agent can read a trace to fix a failure |

Selenium only if a client contract demands it; never both.

## Pipelines (DevOps)

| Workflow | Trigger | Steps | State |
|---|---|---|---|
| `ci.yml` | Push to `main`, every pull request | Lint (with `check:trace`, `factory:check`), Prettier, build, typecheck, unit with coverage gate, DB tests | Written; passed in a clean local copy; not run on GitHub yet |
| `e2e.yml` | Pull request, after `ci.yml` | Compose up the built images in the runner, seed, Playwright, upload artifacts | To build |
| `deploy.yml` | Merge to `main`, then manual approval | Build and tag images once; run migrations; deploy; smoke journeys; keep the previous tag for rollback | To build |
| `factory.yml` | Issue label `stage:*` | Run the stage's role/skill headless, open or update the pull request | Waits on the autonomy decision |

**Build once, promote:** the image tested in `e2e.yml` is the image deployed. Tags are the commit SHA.

## Environments

| Environment | Purpose | Target |
|---|---|---|
| Local | Development, DB tests | Exists |
| CI | Every gate, disposable Postgres | Written |
| Preview | e2e per pull request | Compose inside the CI runner, torn down after |
| Staging | Release rehearsal, migrations on a copy of production schema | A second on-prem VM, or skip and rely on preview + smoke. **Decision open** |
| Production | One on-prem VM, office LAN ([ADR-006](../adr/ADR-006-compose-on-prem-vm.md)) | Not deployed yet |

On-prem matters here: GitHub-hosted runners cannot reach the office LAN, so `deploy.yml` needs a **self-hosted runner on the LAN** or a pull-based deploy on the VM. That is an ADR to write before the first release.

## Infrastructure as code

```
infra/
├─ compose/        docker-compose.yml, per-environment overrides
├─ docker/         server.Dockerfile, client.Dockerfile
├─ proxy/          nginx.conf
└─ vm/             VM provisioning (disk encryption NFR-3, backups, runner)
```

Today these files sit at the root and in each workspace. They move here in one change, after Compose has been run once to prove the move.

## Release, rollback, operate

| Concern | Blueprint |
|---|---|
| Migrations | Backward-compatible only (expand, then contract in a later release), so rollback is redeploying the previous tag |
| Smoke | Health endpoint, login, pool state, one check-in journey |
| Rollback | Redeploy previous SHA tag; the server-down runbook covers the gap |
| Backups | Nightly Postgres dump on the VM, restore rehearsed quarterly (to write as a runbook) |
| Logs | pino JSON to the VM's log driver; no personal data (NFR) |
| Metrics and alerts | Pool exhausted, cards overdue at close, API errors. Feeds stage 11 |
| Incidents | One file per incident in `docs/ops/incidents/`; each ends with the gate or test that would have caught it |
