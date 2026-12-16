# Factory setup reference

Setup is a one-time interview, run when the factory is installed in a repository ([setup journey](setup-journey.md)). The answers go into one file, `.factory/factory.config.json`. The generator reads that file to lay out the folders, rules, roles, CI, integration endpoints and PM conventions. This page says what the answers produce and what the config looks like. After setup, work follows the structure in [`FACTORY.md`](../FACTORY.md).

## Interview and journey

The phases, who answers what, and the full question list (with IDs used throughout the blueprint) are in [setup journey](setup-journey.md).

## What the answers generate

| Output | From |
|---|---|
| `.factory/factory.config.json` | All answers (no secrets) |
| `.env.example` entries, one per named secret | INT-*, DEL-7 |
| `.factory/rules/project.md`, `code.md` filled in | ORG-1, ENG-3, ENG-6 |
| Enabled roles and skills; harness files per tool | TEAM-1, TEAM-6, AI-1 |
| `docs/` folders per persona; NFR and ADR seeds | TEAM-1, ORG-4, ORG-5, ENG-3, DEL-3 |
| Git rule: branching, commit and push timing, message form ([git strategy](git.md)) | GIT-1 to GIT-10 |
| `CODEOWNERS`, branch protection and environment reviewers (as a checklist when the host API can't be called) | TEAM-2, ENG-1 |
| CI workflows: checks, e2e, deploy, factory runner | DEL-1, ENG-5, ENG-7, ENG-8, SEC-1, AI-6 |
| Integration endpoint configs (`integrations` section of the config) | INT-* |
| PM bootstrap plan: labels, Factory ID field, stages, sprint convention | INT-1, PROC-1, PROC-4, PROC-6 |
| Scheduler entries: DSR collect and send, sync cadence | PROC-9, INT-1b |
| Capacity settings | TEAM-4, TEAM-5, PROC-2, PROC-4 |
| Module globs for checks; module and spec templates | ENG-4, ENG-9 |
| DevOps role steps: hosting, IaC, CI, registry, release strategy ([DevOps setup](devops.md)) | DEL-1, DEL-3, DEL-4, DEL-7 to DEL-14, SEC-4 |
| `e2e/` and `infra/` skeletons | ENG-7, DEL-3, DEL-4 |

`npm run factory:gen` generates five of these today: `docs/factory/setup-questions.md` (from the question bank), the git rule (GIT-*), the DevOps role's steps (DEL-*, SEC-4), `CODEOWNERS` (TEAM-2) and the Claude Code session hooks and context status line in `.claude/settings.json` (AI-8, AI-9). `check:trace` reads ENG-10 and ENG-11; `factory:commit-check` and the session hook read GIT-*. The rest is blueprint.

## Config example

Answers are stored by question ID. `source` is `detected` (by `factory:scan`, with its evidence) until a person confirms it, then `answered`. Secrets never appear: an answer names the environment variable that holds one (`secretEnv`), and `factory:validate` checks it is set. Part of this repository's config after a scan and two answers:

```json
{
  "answers": {
    "ENG-1": { "value": "GitHub", "source": "detected", "evidence": "git remote host github.com", "at": "2026-12-16" },
    "ENG-4": { "value": "client/src/modules/*, server/src/modules/*", "source": "detected", "evidence": "folders under src/modules", "at": "2026-12-16" },
    "INT-1": { "value": "ProofHub", "source": "answered", "at": "2026-12-16" },
    "INT-1a": {
      "value": {
        "baseUrl": "https://<company>.proofhub.com/api/v3/",
        "projectId": "<id>",
        "auth": { "header": "X-API-KEY", "secretEnv": "PM_API_KEY" },
        "headers": { "User-Agent": "<app name> (<contact>)" },
        "healthcheck": "me"
      },
      "source": "answered",
      "at": "2026-12-16"
    }
  }
}
```

## How the factory is installed

The factory is a kit, not part of any one product: `.factory/` (rules, roles, skills, templates, setup), the generator and the checks. Installing it into a repository copies the kit, runs setup once, and commits the result. Kit updates arrive as a new kit version; the generator regenerates owned files and leaves the answers alone.
