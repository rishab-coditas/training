# ADR-008: Where agents create branches and push

**Status:** Proposed

## Context
The headless runner and parallel worktrees (roadmap step 8) run agents without a person at the keyboard. They need a rule for where an agent may create branches and push. Setup question AI-4 asks it; it is unanswered. Until it is decided, agents push only when a person asks, and the session hook blocks pushes to `main`.

## Decision
To be decided by the tech lead with the sponsor. Proposed: **A, agents push only inside CI.** The runner works in a CI job with a scoped token; developer machines keep the "push only when asked" rule.

## Alternatives considered
- **A: only inside CI.** One place holds the push credential and the logs. Agents can't run in parallel on a laptop; every autonomous run costs a CI job.
- **B: `agent/*` branches from anywhere.** Parallel worktrees work on any machine, which is faster to try. Every developer machine then holds a token that can push, and branch protection on `main` is the only guard.

## Consequences
- A: the runner (`factory.yml`) is built as a CI workflow; worktrees live in the job's workspace.
- B: branch protection must forbid agents on `main`, and the session hook's push rule becomes the per-machine guard.
- Either answer unblocks roadmap step 8.
