# Context strategy

How agents keep their context useful: when to compact, when to clear, and when to stop and continue in a new session. The rule every tool reads is `.factory/rules/context.md`; the steps are the `proc-handoff` skill.

## When to do what

| Situation | Do |
|---|---|
| Next task in `dev/tasks.md` | New session. One task per session is the cheapest way to keep context clean |
| Same task, the history is mostly exploration or fixed errors | `/compact <what to keep>` |
| Unrelated work next | `/clear` |
| A wide search or a lot of file reading | A sub-agent; keep its conclusion |
| Usage reaches the hand-off point (AI-9, default 60%) | Stop, write a handoff, continue in a new session |
| Auto-compaction comes first anyway | The PreCompact hook tells the summary what to keep |

**The percentage is of the auto-compact window, not of the model's window.** Claude Code's status line reports `used_percentage` against the point where auto-compaction starts. On models with a 1M-token window that point is about 400K tokens, so "60% of the model window" (600K) would never be reached: compaction would fire first. 60% here means 60% of the way to compaction.

## How it works in Claude Code

Turned on by setup answer AI-8 "context handoff"; `npm run factory:gen` then writes these into `.claude/settings.json`.

| Part | Event | What it does |
|---|---|---|
| Status line | every update | Shows `context 42% of 60% hand-off · F-012`. At the threshold it writes a marker for the session. It is the only place usage is reported: no hook receives it |
| `--stop` | Stop | Once the marker exists, blocks the stop and asks for the handoff at a named path. Allows the stop once the file exists, logs a `session.handoff` event (no content) on the active change, and never asks twice in one turn |
| `--session-start` | SessionStart (`clear`) | After `/clear`, loads the newest unused handoff and moves it to `used/`. Not on startup, so an unrelated session in another terminal doesn't take it; there you name the file (`factory:resume` prints the command) |
| `--pre-compact` | PreCompact (`auto`) | Tells the compaction summary to keep the change, task, next step, uncommitted files and failing checks |
| `npm run factory:resume` | run by a person | Prints the newest handoff and how to continue from it |

Nothing inside a session can start a new one. After a handoff the person runs `/clear` in the same terminal, or `claude "Read <handoff> and continue"` in a new one. A headless runner can do the same with `claude -p` (pending [ADR-008](../adr/ADR-008-agent-branch-and-push-policy.md)).

Things to know:

- The project status line takes precedence over a person's own. If `.claude/settings.json` already has one that isn't the factory's, `factory:gen` keeps it and warns: pipe the same input from that script into `node scripts/factory/context.mjs --statusline` and print both, or the hand-off never triggers.
- **Check `used_percentage` once in a live session.** Whether the hand-off fires at the right point depends on it being measured against the auto-compact window. Point a status line at a script that saves its input, compare `used_percentage` with `/context`, and lower AI-9 if they differ. Without the field, the script measures tokens against `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, or the model window capped at 400K.
- The other field names (`context_window.used_percentage`, `total_input_tokens`, `context_window_size`, `stop_hook_active`, `hookSpecificOutput.additionalContext`) come from the Claude Code docs; the scripts were tested with sample input, not yet in a live session.
- The compaction point itself can be moved (`CLAUDE_CODE_AUTO_COMPACT_WINDOW`, `autoCompactWindow`). Keep the hand-off point below it, or the handoff never triggers.

## Other tools

Codex and Cursor can't report their own context usage, so they get the rule and the skill only: hand off at task boundaries, or as soon as replies start losing earlier decisions.

## What a handoff holds

`.factory/templates/handoff.md`: goal, what was done (with commits), working-tree state, the exact next step, open problems with the command that shows each, what not to retry, and how to verify. Handoffs are written to `.factory/local/handoffs/` (git-ignored), because they can hold conversation detail.
