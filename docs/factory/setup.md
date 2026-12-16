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
| `CODEOWNERS`, branch protection and environment reviewers (as a checklist when the host API can't be called) | TEAM-2, ENG-1 |
| CI workflows: checks, e2e, deploy, factory runner | DEL-1, ENG-5, ENG-7, ENG-8, SEC-1, AI-6 |
| Integration endpoint configs (`integrations` section of the config) | INT-* |
| PM bootstrap plan: labels, Factory ID field, stages, sprint convention | INT-1, PROC-1, PROC-4, PROC-6 |
| Scheduler entries: DSR collect and send, sync cadence | PROC-9, INT-1b |
| Capacity settings | TEAM-4, TEAM-5, PROC-2, PROC-4 |
| Module globs for checks; module and spec templates | ENG-4, ENG-9 |
| `e2e/` and `infra/` skeletons | ENG-7, DEL-3, DEL-4 |

## Config example

What this repository's config would hold. `TBD` marks questions not answered yet.

```json
{
  "org": { "name": "Visitor Registry", "delivery": "internal", "regulatedData": ["personal"], "hosting": "on-prem" },
  "team": { "personas": ["pm", "ux", "architect", "dev", "qa", "devops", "security"], "gateOwners": "TBD", "agentPersonas": ["developer", "qa", "reviewer"] },
  "process": { "method": "scrum", "sprintWeeks": 2, "estimate": "points", "wip": { "person": 2, "agent": 1 } },
  "integrations": {
    "pm": {
      "tool": "proofhub",
      "baseUrl": "https://<company>.proofhub.com/api/v3/",
      "auth": { "type": "header", "header": "X-API-KEY", "secretEnv": "PM_API_KEY" },
      "headers": { "User-Agent": "<app name> (<contact>)" },
      "projectId": "TBD",
      "capabilities": { "sprints": false, "webhooks": false, "customFields": true, "timeEntries": true },
      "rateLimit": { "requests": 25, "perSeconds": 10 },
      "stageMap": { "Backlog": "proposed", "Ready": "designed", "In progress": "building", "In review": "in-review", "QA": "verifying", "Done": "closed", "Blocked": "blocked" },
      "fields": { "factoryId": "TBD" }
    },
    "transcripts": { "source": "TBD" },
    "email": { "provider": "TBD", "secretEnv": "MAIL_CREDENTIALS" }
  },
  "engineering": { "host": "github", "layout": "monorepo", "moduleGlobs": ["server/src/modules/*", "client/src/modules/*"], "e2e": "playwright", "coverage": { "server/src/modules/allocation/allocation.engine.ts": 100 } },
  "delivery": { "ci": "github-actions", "environments": ["dev", "preview", "production"], "deploy": "compose-vm", "runner": "self-hosted" },
  "ai": { "tools": ["claude-code", "codex", "cursor"], "branchPolicy": "TBD", "attempts": 3 }
}
```

## How the factory is installed

The factory is a kit, not part of any one product: `.factory/` (rules, roles, skills, templates, setup), the generator and the checks. Installing it into a repository copies the kit, runs setup once, and commits the result. Kit updates arrive as a new kit version; the generator regenerates owned files and leaves the answers alone.
