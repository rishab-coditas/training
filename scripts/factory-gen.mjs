// Generates each AI tool's instruction files, and the files that follow from the setup answers, from .factory/.
//   node scripts/factory-gen.mjs            write the files
//   node scripts/factory-gen.mjs --preview  list what would be written or removed, write nothing
//   node scripts/factory-gen.mjs --check    fail if any generated file is missing, different or stale
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { answer, gitPolicy, loadConfig, loadQuestions, parseFrontmatter, root } from './lib/factory.mjs';

const src = join(root, '.factory');
const check = process.argv.includes('--check');
const preview = process.argv.includes('--preview');
const NOTICE = 'Generated from .factory/ by `npm run factory:gen`. Do not edit.';

// Generated directories are owned entirely by this script; anything else in them is stale.
const OWNED_DIRS = ['.claude/skills', '.claude/agents', '.agents/skills', '.cursor/rules'];
const OWNED_FILES = ['AGENTS.md', 'CLAUDE.md', 'docs/factory/setup-questions.md'];

const mdFiles = (dir) =>
  readdirSync(join(src, dir))
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => parseFrontmatter(join(src, dir, f)));

const config = loadConfig();
const GIT_MARKER = /^<!-- factory:git-strategy[^\n]*-->$/m;
const rules = mdFiles('rules').map((r) => ({ ...r, body: r.body.replace(GIT_MARKER, gitStrategy(gitPolicy(config))) }));

/** The DevOps role's delivery steps. With no DEL or SEC-4 answers, the step this repository has always had. */
function delivery(cfg) {
  const a = (id) => answer(cfg, id);
  const ids = [
    'DEL-1',
    'DEL-3',
    'DEL-4',
    'DEL-7',
    'DEL-8',
    'DEL-9',
    'DEL-10',
    'DEL-11',
    'DEL-12',
    'DEL-13',
    'DEL-14',
    'SEC-4',
  ];
  if (!ids.some((id) => a(id) !== undefined)) {
    return '4. Production runs on one on-prem VM with no cloud dependency (ADR-006). Anything else needs an ADR.';
  }
  const list = (v) => (Array.isArray(v) ? v.join(', ') : v);
  const parts = (pairs) =>
    pairs
      .filter(([, v]) => v !== undefined)
      .map(([label, v]) => `${label} ${list(v)}`)
      .join('; ');
  const steps = [];
  const where = parts([
    ['back end:', a('DEL-3')],
    ['front end:', a('DEL-9')],
    ['cloud:', a('DEL-8')],
    ['managed services:', a('DEL-10')],
    ['packaged with', a('DEL-11')],
    ['images:', a('DEL-13')],
    ['release strategy:', a('DEL-14')],
  ]);
  if (where)
    steps.push(`Production: ${where}. \`devops/release.md\` follows this. Anything not named here needs an ADR.`);
  const iac = a('DEL-4');
  if (iac === 'none') {
    steps.push(
      "Infrastructure is not code (DEL-4): record every manual change in `docs/ops/` and the change's `devops/release.md`.",
    );
  } else if (iac) {
    steps.push(
      `Change infrastructure only through ${iac}: the pull request shows the plan, and applying it to production happens at the production gate. Never change resources by hand.`,
    );
  }
  const ci = parts([
    ['CI:', a('DEL-1')],
    ['runners:', a('DEL-12')],
    ['cloud login:', a('SEC-4')],
    ['secrets in', a('DEL-7')],
  ]);
  if (ci) steps.push(`${ci[0].toUpperCase()}${ci.slice(1)}. Name secrets; never write a value into a file.`);
  return steps.map((s, i) => `${i + 4}. ${s}`).join('\n');
}

/** The git rule's strategy lines. With no GIT answers they are the rule this repository has always had. */
function gitStrategy(p) {
  const code = (s) => `\`${s}\``;
  const named = p.pattern ? ` named ${code(p.pattern)}` : '';
  const lines = [];
  if (p.direct) {
    lines.push(
      `Commit straight to ${code(p.trunk)}; there are no feature branches. Set ${code('FACTORY_CHANGE=F-<nnn>')} so the session hook knows the change.`,
    );
  } else if (p.model === 'short-lived branches with pull requests') {
    lines.push(
      `Work on a short-lived branch from ${code(p.trunk)}${named}. It lives a day or two and merges through a pull request.`,
    );
  } else if (p.model === 'a branch per change with pull requests') {
    lines.push(`Each change gets one branch from ${code(p.trunk)}${named}, merged through a pull request.`);
  } else if (p.model) {
    lines.push(
      `Branch from ${code('develop')}${named}; pull requests go into ${code('develop')}. ${code('release/*')} branches carry releases to ${code(p.trunk)}.`,
    );
  }
  const never = `never push to ${p.protectedBranches.map(code).join(' or ')}`;
  if (p.pushWhen === 'after each commit') lines.push(`Push your own branch after each commit; ${never}.`);
  else if (p.pushWhen === 'when the task is done') lines.push(`Push your own branch when the task is done; ${never}.`);
  else lines.push('Create, switch or delete a branch, and push, only when the person asks.');
  if (p.commitWhen === 'after each passing step')
    lines.push(
      `Commit after each passing step; ${p.merge === 'squash' && !p.direct ? 'the steps are squashed when merged' : 'squash them into one commit before they reach the trunk'}.`,
    );
  if (p.commitWhen === 'once per task, when every check passes')
    lines.push('Commit once per task, when every check passes.');
  if (p.commitWhen === 'once per task, after the reviewer role passes the diff') {
    lines.push(
      'Commit once per task, after every check passes and the reviewer role has passed the working-tree diff.',
    );
  }
  const subject =
    p.convention === 'Conventional Commits'
      ? `Subject in Conventional Commits form, ${code('type(scope): summary')} (feat, fix, docs, refactor, test, build, ci, perf, chore, revert), ${p.maxSubject} characters or fewer.`
      : `Subject in the imperative, capitalised, no full stop, ${p.maxSubject} characters or fewer.`;
  const refs = {
    'Refs: F-<nnn> trailer': ` End with a ${code('Refs: F-<nnn>')} trailer.`,
    'PM ticket key in the subject': ` Put the PM ticket key in the subject (${code('ABC-123')}).`,
  };
  lines.push(`One logical change per commit. ${subject} A body wrapped at 72 says what and why.${refs[p.refs] ?? ''}`);
  if (!p.direct && p.merge === 'squash') {
    lines.push(
      `Pull requests are squash-merged: the pull request title becomes the commit on ${code(p.trunk)}, so it follows the subject rule.`,
    );
  } else if (!p.direct && p.merge) {
    lines.push(
      `Pull requests are ${p.merge === 'rebase' ? 'rebased onto' : 'merged with a merge commit into'} ${code(p.trunk)}: every commit lands, so each one must pass the checks.`,
    );
  }
  if (p.reachTrunk?.startsWith('each task')) {
    lines.push(
      `Each task reaches ${code(p.trunk)} as soon as it passes; behaviour that isn't finished stays behind a flag. Tick a task once it is on ${code(p.trunk)}.`,
    );
  } else if (p.reachTrunk) {
    lines.push(
      `The change reaches ${code(p.trunk)} once every task is done. Tick a task when its work is committed and reviewed.`,
    );
  }
  if (p.answered) lines.push(`Before pushing, run ${code('npm run factory:commit-check')}.`);
  return lines.map((l) => `- ${l}`).join('\n');
}
const DELIVERY_MARKER = /^<!-- factory:delivery[^\n]*-->$/m;
const roles = mdFiles('roles').map((r) => ({ ...r, body: r.body.replace(DELIVERY_MARKER, delivery(config)) }));
const skills = readdirSync(join(src, 'skills'))
  .sort()
  .map((d) => ({ dir: d, ...parseFrontmatter(join(src, 'skills', d, 'SKILL.md')) }));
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

// The setup question list, readable, from its one source.
const bank = loadQuestions();
const cell = (v) => String(v ?? '—').replaceAll('|', '\\|');
const questionDoc = [
  `<!-- ${NOTICE} Source: .factory/setup/questions.json -->`,
  '# Setup questions',
  `${bank.questions.length} questions, asked in seven sessions by \`npm run factory:init\` (or answered with \`npm run factory:config -- set <ID> <value>\`). The journey around them is in [setup journey](setup-journey.md).`,
  ...Object.entries(bank.sessions).flatMap(([n, who]) => [
    `## Session ${n}: ${who}`,
    ...Object.entries(bank.areas)
      .filter(([, a]) => String(a.session) === n)
      .flatMap(([code, a]) => [
        `### ${code}: ${a.title}`,
        [
          '| ID | Question | Answer | Default | Detected from (brownfield) | Drives |',
          '|---|---|---|---|---|---|',
          ...bank.questions
            .filter((q) => q.area === code)
            .map((q) => {
              const ans = q.options ? `${q.options.join(' · ')}${q.type === 'multi' ? ' (several)' : ''}` : q.hint;
              const def = q.required ? '— (required)' : q.default;
              return `| ${q.id} | ${cell(q.ask)} | ${cell(ans)} | ${cell(def)} | ${cell(q.detect)} | ${cell(q.drives)} |`;
            }),
        ].join('\n'),
      ]),
  ]),
].join('\n\n');
out.set('docs/factory/setup-questions.md', questionDoc + '\n');

// Files that follow from setup answers. They exist only once the answer does.
const owners = answer(config, 'TEAM-2');
if (owners && typeof owners === 'object') {
  const path = answer(config, 'ENG-1') === 'GitHub' ? '.github/CODEOWNERS' : 'CODEOWNERS';
  const line = (pattern, gate) => (owners[gate] ? `${pattern} ${owners[gate]}` : null);
  out.set(
    path,
    [
      `# ${NOTICE} Source: setup answer TEAM-2.`,
      '# Later lines win. Merge approver for everything, then the gate owners for their documents.',
      line('*', 'merge'),
      line('/docs/product/', 'prd'),
      line('/changes/*/product/', 'prd'),
      line('/changes/*/ticket.md', 'prd'),
      line('/docs/adr/', 'design'),
      line('/docs/architecture/', 'design'),
      line('/changes/*/architect/', 'design'),
      line('/changes/*/ux/', 'design'),
      line('/.factory/baseline.json', 'design'),
    ]
      .filter(Boolean)
      .join('\n') + '\n',
  );
}

const hooks = answer(config, 'AI-8');
const tools = answer(config, 'AI-1') ?? [];
if (Array.isArray(hooks) && hooks.length && tools.includes('Claude Code')) {
  const settingsPath = '.claude/settings.json';
  const current = existsSync(join(root, settingsPath))
    ? JSON.parse(readFileSync(join(root, settingsPath), 'utf8'))
    : {};
  const gateChecks = [
    hooks.includes('approval gates') && 'approvals',
    hooks.includes('role write scope') && 'roles',
  ].filter(Boolean);
  const settingsHooks = {};
  if (gateChecks.length) {
    settingsHooks.PreToolUse = [
      {
        matcher: 'Write|Edit|MultiEdit|Bash',
        hooks: [
          { type: 'command', command: `node "$CLAUDE_PROJECT_DIR/scripts/factory/gate.mjs" ${gateChecks.join(' ')}` },
        ],
      },
    ];
  }
  if (hooks.includes('sensors')) {
    settingsHooks.PostToolUse = [
      {
        matcher: 'Write|Edit|MultiEdit',
        hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR/scripts/factory/sense.mjs" --hook' }],
      },
    ];
  }
  const settings = { ...current, hooks: settingsHooks };
  if (hooks.includes('context handoff')) {
    // The status line is the only place Claude Code reports context usage. A project status line replaces a
    // person's own; chain to context.mjs from a personal one instead (docs/factory/context.md).
    const context = (flag) => `node "$CLAUDE_PROJECT_DIR/scripts/factory/context.mjs" ${flag}`;
    const own = String(settings.statusLine?.command ?? '');
    if (!own || own.includes('scripts/factory/context.mjs')) {
      settings.statusLine = { type: 'command', command: context('--statusline') };
    } else {
      console.warn(
        `${settingsPath} keeps its own status line; pipe its input to ${context('--statusline')} too (docs/factory/context.md).`,
      );
    }
    settingsHooks.Stop = [{ hooks: [{ type: 'command', command: context('--stop') }] }];
    settingsHooks.SessionStart = [
      { matcher: 'clear', hooks: [{ type: 'command', command: context('--session-start') }] },
    ];
    settingsHooks.PreCompact = [{ matcher: 'auto', hooks: [{ type: 'command', command: context('--pre-compact') }] }];
  } else if (String(settings.statusLine?.command ?? '').includes('scripts/factory/context.mjs')) {
    delete settings.statusLine; // only our own; a person's status line stays
  }
  out.set(settingsPath, JSON.stringify(settings, null, 2) + '\n');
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
} else if (preview) {
  for (const [f] of differ) console.log(`${existsSync(join(root, f)) ? 'update' : 'create'}  ${f}`);
  for (const f of stale) console.log(`remove  ${f}`);
  console.log(
    `\nfactory:gen preview: ${differ.length} to write, ${stale.length} to remove, ${out.size} generated in all. Nothing written.`,
  );
} else {
  for (const f of stale) rmSync(join(root, f));
  for (const [f, text] of differ) {
    mkdirSync(dirname(join(root, f)), { recursive: true });
    writeFileSync(join(root, f), text);
  }
  console.log(`factory:gen: ${differ.length} written, ${stale.length} removed, ${out.size} total.`);
}
