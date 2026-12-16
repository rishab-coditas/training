---
name: context
description: When to compact, clear or hand off to a new session
---
# Context

- Work one task from `dev/tasks.md` per session where you can; start a new session for the next task.
- Send wide searches and file reading to a sub-agent and keep its conclusion, not the file dumps.
- `/compact <focus>` when the same task continues but the history is noise; `/clear` before unrelated work.
- At the hand-off point (setup answer AI-9, default 60% of the way to auto-compaction), start no new work: write a handoff with the `proc-handoff` skill and continue in a new session. In Claude Code the status line and hooks do this when AI-8 includes "context handoff". Other tools can't see their usage, so hand off at each task boundary or as soon as earlier decisions start slipping.
- Handoffs live in `.factory/local/handoffs/` (git-ignored). Never put secrets or personal data in one.
