# Git strategy

Ten setup questions, GIT-1 to GIT-10 ([list](setup-questions.md#git-git-strategy)), choose how work moves through git. `npm run factory:gen` writes the answers into the git rule every agent reads (`CLAUDE.md`, `AGENTS.md`, `.cursor/rules/git.mdc`). Commands enforce the parts a machine can check. Unanswered questions keep the rule this repository has always had: imperative subjects of 50 characters or fewer, and branch or push only when a person asks.

## The choices

| Decision | Options | Pick when | For an agent factory |
|---|---|---|---|
| **Branching** (GIT-1) | Commit straight to the trunk | One or two people, fast CI, no review step wanted | No merge gate left: its evidence becomes the CI run on the pushed commit |
| | Short-lived branches with pull requests | Work splits into tasks of a day or two | **Recommended.** One task is one small pull request: reviews stay small and a person still merges |
| | A branch per change with pull requests | A change must ship all at once | Branches live for weeks and drift; more conflicts between parallel agents |
| | GitFlow: develop and release branches | Scheduled releases with older versions to maintain | Heaviest; `develop` and `release/*` become protected too |
| **Merge** (GIT-7) | Squash | Commits on a branch are working steps | **Recommended.** The pull request title becomes the commit, so the title is what gets checked |
| | Merge commit | Branch history matters | Every commit lands, so every commit must be clean |
| | Rebase | A linear history with every commit kept | Same: every commit lands and must pass the checks |
| **When an agent commits** (GIT-8) | After each passing step | Squash merges only | Many small commits, an easy undo for the agent |
| | Once per task, when every check passes | Most teams | **Recommended.** One commit per task, matching `dev/tasks.md` |
| | Once per task, after the reviewer role passes the diff | The commit must already be reviewed | The reviewer reads the working tree; slower, cleanest history |
| **When an agent pushes** (GIT-9) | Never: a person pushes | Until autonomy is decided ([ADR-008](../adr/ADR-008-agent-branch-and-push-policy.md)) | The session hook blocks every agent push |
| | After each commit | CI should see work early | Needs AI-4 to allow agent branches |
| | When the task is done | The usual choice once agents push | One push per task, then a pull request |
| **When work reaches the trunk** (GIT-10) | Each task as it passes, unfinished behaviour behind a flag | Short-lived branches or the trunk | **Recommended.** Small merges, few conflicts |
| | The whole change once every task is done | A branch per change | One large merge at the end |
| **Commit messages** (GIT-4 to GIT-6) | Imperative or Conventional Commits; a subject limit; no reference, a `Refs: F-<nnn>` trailer, or a PM ticket key | Conventional Commits when a changelog or version number is generated from history | A `Refs` trailer ties each commit to its change folder and audit log |

## Combinations `factory:validate` rejects

- Committing straight to the trunk with a TEAM-2 merge owner, with AI-4 B (agent branches), with agents pushing, with step commits, or with holding a whole change back. Each contradicts having no branches.
- Step commits with merge commits or rebase: the steps would land on the trunk.
- A branch pattern without `F-<nnn>`: the session hook finds the active change from the branch name.

## What enforces what

| Rule | Enforced by | When |
|---|---|---|
| Message form, subject length, reference | `npm run factory:commit-check`: commits new since the base, or the pull request title when merges squash | Before a push, and in CI on every pull request and push |
| Branch name | `factory:commit-check` | Same |
| No push to a protected branch; no push at all when a person pushes | Session hook (`scripts/factory/gate.mjs`) | Before an agent's `git push`, once hooks are on (AI-8) |
| When to commit, push and tick a task | The git rule, which `implement-task` and the developer role follow | While the agent works; not machine-checked |
| Merge method, required reviews, protected branches | The repository host's settings | At merge; set by a repository admin |

Only commits new since the base are checked, so history made under an older convention never fails a new one.

## This repository

`npm run factory:scan` detects: commits straight to `main` (no merge commits in the last 46), imperative subjects, longest 49 characters, no references. These stay *detected* until the tech lead confirms them. If the trunk model is confirmed, agents may never push (validate rejects it), so the headless runner of [ADR-008](../adr/ADR-008-agent-branch-and-push-policy.md) would need a branch model: decide GIT-1 and AI-4 together.

Signed commits and release tags are left out: nothing in the factory reads them yet, and release cadence is DEL-5.
