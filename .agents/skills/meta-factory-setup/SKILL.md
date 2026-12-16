---
name: meta-factory-setup
description: Run or update the one-time factory setup - detect answers from the repository, ask the open setup questions, validate them and generate the files they drive. Use when setting the factory up, or when a team, tool or integration changes.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Set up the factory

1. `npm run factory:scan`. It records what the repository shows (stack, CI, git host, AI tools) as `detected`, with evidence, and never overwrites an answer a person gave.
2. A person at a terminal runs `npm run factory:init` (or `-- --session <n>` for one session; the sessions and who attends are in `docs/factory/setup-journey.md`). Without a terminal, list what is open with `npm run factory:config -- missing` and ask the person each question. Record each answer with `npm run factory:config -- set <ID> <value>`; confirm a detected one with `factory:config -- confirm <ID>`. Never invent an answer.
3. `npm run factory:validate`. Fix every problem. Secrets are never answers: an answer names the environment variable (`secretEnv`), and the person sets it. `-- --probe` checks each integration's read-only healthcheck.
4. `npm run factory:gen -- --preview`, show the person the list, then `npm run factory:gen`. Answering TEAM-2 generates CODEOWNERS; answering AI-8 installs the Claude Code session hooks.
5. When ENG-11 is `ratchet`, `npm run factory:baseline` records today's untested requirements; `check:trace` then fails on any increase.
6. Commit `.factory/factory.config.json` and the generated files as one change; push as the git rule says.
