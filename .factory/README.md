# .factory

The one source for every AI coding tool's instructions. Edit here, then run `npm run factory:gen`. `npm run lint` fails if the generated files differ from what this folder produces.

| Folder | Holds | Generated into |
|---|---|---|
| `rules/*.md` | Always-on rules. Frontmatter: `name`, `description`, optional `globs` | `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/*.mdc` |
| `roles/*.md` | One persona each. Frontmatter: `name`, `description`, optional `tools` (Claude only) | `.claude/agents/*.md`; `.agents/skills/role-*/SKILL.md` for tools without sub-agents |
| `skills/<name>/SKILL.md` | Step-by-step workflows. Frontmatter: `name`, `description` | `.claude/skills/`, `.agents/skills/` (read by Codex and Cursor) |
| `templates/` | Document templates used by `scripts/new-change.mjs` | not generated |

Never edit `AGENTS.md`, `CLAUDE.md`, `.claude/skills`, `.claude/agents`, `.agents/skills` or `.cursor/rules` by hand. Personal Claude settings go in `.claude/settings.local.json` (ignored by git).
