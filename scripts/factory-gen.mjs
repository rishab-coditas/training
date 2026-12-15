// Generates each AI tool's instruction files from .factory/.
//   node scripts/factory-gen.mjs          write the files
//   node scripts/factory-gen.mjs --check  fail if any generated file is missing, different or stale
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const src = join(root, '.factory');
const check = process.argv.includes('--check');
const NOTICE = 'Generated from .factory/ by `npm run factory:gen`. Do not edit.';

// Generated directories are owned entirely by this script; anything else in them is stale.
const OWNED_DIRS = ['.claude/skills', '.claude/agents', '.agents/skills', '.cursor/rules'];
const OWNED_FILES = ['AGENTS.md', 'CLAUDE.md'];

function parse(path) {
  const text = readFileSync(path, 'utf8');
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!m) throw new Error(`${relative(root, path)}: missing frontmatter`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const kv = /^(\w[\w-]*):\s*(.*)$/.exec(line);
    if (!kv) throw new Error(`${relative(root, path)}: bad frontmatter line "${line}"`);
    meta[kv[1]] = kv[2].trim();
  }
  for (const key of ['name', 'description']) {
    if (!meta[key]) throw new Error(`${relative(root, path)}: frontmatter needs "${key}"`);
  }
  for (const [key, value] of Object.entries(meta)) {
    // Values are written unquoted into YAML frontmatter, so keep them plain.
    if (/: |\s#|^[\s'"&*!|>%@`[{]/.test(value)) {
      throw new Error(`${relative(root, path)}: "${key}" must not contain ": " or " #" or start with a YAML symbol`);
    }
  }
  return { meta, body: m[2].trim() };
}

const mdFiles = (dir) =>
  readdirSync(join(src, dir))
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => parse(join(src, dir, f)));

const rules = mdFiles('rules');
const roles = mdFiles('roles');
const skills = readdirSync(join(src, 'skills'))
  .sort()
  .map((d) => ({ dir: d, ...parse(join(src, 'skills', d, 'SKILL.md')) }));
for (const s of skills) {
  if (s.meta.name !== s.dir) throw new Error(`.factory/skills/${s.dir}: name must equal the folder name`);
}

const frontmatter = (meta) =>
  `---\n${Object.entries(meta)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')}\n---\n`;

const out = new Map();

// AGENTS.md (Codex, Cursor) and CLAUDE.md (Claude Code) carry the same instructions.
const index = [
  `<!-- ${NOTICE} -->`,
  ...rules.map((r) => r.body),
  '# Roles',
  'Personas for each stage of `docs/FACTORY.md`. Claude Code: sub-agents in `.claude/agents/`. Other tools: skills named `role-<name>`.',
  ...roles.map((r) => `- **${r.meta.name}**: ${r.meta.description}`),
  '# Skills',
  'Workflows in `.claude/skills/` and `.agents/skills/`.',
  ...skills.map((s) => `- **${s.meta.name}**: ${s.meta.description}`),
].join('\n\n');
out.set('AGENTS.md', index + '\n');
out.set('CLAUDE.md', index + '\n');

for (const s of skills) {
  const file = `${frontmatter({ name: s.meta.name, description: s.meta.description })}\n<!-- ${NOTICE} -->\n\n${s.body}\n`;
  out.set(`.claude/skills/${s.dir}/SKILL.md`, file);
  out.set(`.agents/skills/${s.dir}/SKILL.md`, file);
}

for (const r of roles) {
  const meta = { name: r.meta.name, description: r.meta.description };
  if (r.meta.tools) meta.tools = r.meta.tools;
  out.set(`.claude/agents/${r.meta.name}.md`, `${frontmatter(meta)}\n<!-- ${NOTICE} -->\n\n${r.body}\n`);
  const skillMeta = { name: `role-${r.meta.name}`, description: r.meta.description };
  out.set(
    `.agents/skills/role-${r.meta.name}/SKILL.md`,
    `${frontmatter(skillMeta)}\n<!-- ${NOTICE} -->\n\n${r.body}\n`,
  );
}

for (const r of rules) {
  const meta = { description: r.meta.description };
  if (r.meta.globs) meta.globs = r.meta.globs;
  meta.alwaysApply = r.meta.globs ? 'false' : 'true';
  out.set(`.cursor/rules/${r.meta.name}.mdc`, `${frontmatter(meta)}\n<!-- ${NOTICE} -->\n\n${r.body}\n`);
}

function existing() {
  const found = [];
  const walk = (rel) => {
    const abs = join(root, rel);
    if (!existsSync(abs)) return;
    for (const f of readdirSync(abs)) {
      const child = `${rel}/${f}`;
      if (statSync(join(root, child)).isDirectory()) walk(child);
      else found.push(child);
    }
  };
  OWNED_DIRS.forEach(walk);
  return found.concat(OWNED_FILES.filter((f) => existsSync(join(root, f))));
}

const stale = existing().filter((f) => !out.has(f));
const differ = [...out].filter(
  ([f, text]) => !existsSync(join(root, f)) || readFileSync(join(root, f), 'utf8') !== text,
);

if (check) {
  if (stale.length || differ.length) {
    for (const [f] of differ) console.error(`factory:check: ${f} is missing or edited by hand`);
    for (const f of stale) console.error(`factory:check: ${f} is not generated from .factory/`);
    console.error('Run `npm run factory:gen` and commit the result.');
    process.exit(1);
  }
  console.log(`factory:check ok: ${out.size} files match .factory/.`);
} else {
  for (const f of stale) rmSync(join(root, f));
  for (const [f, text] of differ) {
    mkdirSync(dirname(join(root, f)), { recursive: true });
    writeFileSync(join(root, f), text);
  }
  console.log(`factory:gen: ${differ.length} written, ${stale.length} removed, ${out.size} total.`);
}
