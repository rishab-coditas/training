---
name: proc-handoff
description: Write a handoff so a new session can continue the work, or continue from one. Use when the Stop hook or the status line says to hand off, when a long session reaches a task boundary, or when a session starts from a handoff.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Hand off to a new session

## Write one

1. Start no new work. Finish the step in progress only if it takes one more tool call.
2. Copy `.factory/templates/handoff.md` to the path the hook named, or to `.factory/local/handoffs/<yyyymmddhhmm>-<topic>.md`.
3. Fill it from facts, not memory: `git status`, `git log -3 --oneline`, `npm run factory:status -- F-<n>`, the last check's output. "Next step" is one concrete action. No secrets, personal data or pasted logs.
4. Stop, and tell the person: `npm run factory:resume` shows how to continue.

## Continue from one

1. Read the handoff (after `/clear` in Claude Code the SessionStart hook has already loaded it). Read "Don't redo" first. Then move it to `.factory/local/handoffs/used/` so the next session doesn't take it again.
2. Run "Verify with" before changing anything. If the results differ from the handoff, trust the repository and say so.
3. Carry on from "Next step".
