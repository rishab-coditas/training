// Shared helpers for the factory commands. Node built-ins only.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

export const root = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
export const factoryDir = join(root, '.factory');
export const changesDir = join(root, 'changes');
export const archiveDir = join(changesDir, 'archive');
export const configPath = join(factoryDir, 'factory.config.json');

export const rel = (abs) => relative(root, abs);
export const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

export function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
}

export function fail(message) {
  console.error(message);
  process.exit(1);
}

/** Positional arguments and `--flag value` / `--flag` options. */
export function parseArgs(argv = process.argv.slice(2)) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) positional.push(a);
    else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) flags[a.slice(2)] = argv[++i];
    else flags[a.slice(2)] = true;
  }
  return { positional, flags };
}

export function git(...args) {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

/** YAML-ish frontmatter used by .factory rules, roles and skills: flat `key: value` lines. */
export function parseFrontmatter(path) {
  const text = readFileSync(path, 'utf8');
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!m) throw new Error(`${rel(path)}: missing frontmatter`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const kv = /^(\w[\w-]*):\s*(.*)$/.exec(line);
    if (!kv) throw new Error(`${rel(path)}: bad frontmatter line "${line}"`);
    meta[kv[1]] = kv[2].trim();
  }
  for (const key of ['name', 'description']) {
    if (!meta[key]) throw new Error(`${rel(path)}: frontmatter needs "${key}"`);
  }
  for (const [key, value] of Object.entries(meta)) {
    // Values are written unquoted into YAML frontmatter, so keep them plain.
    if (/: |\s#|^[\s'"&*!|>%@`[{]/.test(value)) {
      throw new Error(`${rel(path)}: "${key}" must not contain ": " or " #" or start with a YAML symbol`);
    }
  }
  return { meta, body: m[2].trim() };
}

// ---------- setup questions and config ----------

export const loadQuestions = () => readJson(join(factoryDir, 'setup', 'questions.json'));
export const loadLayout = () => readJson(join(factoryDir, 'layout.json'));

export function loadConfig() {
  return existsSync(configPath) ? readJson(configPath) : { answers: {} };
}

export const saveConfig = (config) => writeJson(configPath, config);

/** The answer's value, or undefined when the question is unanswered. */
export function answer(config, id) {
  return config.answers[id]?.value;
}

/** Throws when `value` is not a valid answer to question `q`. Returns the normalised value. */
export function normaliseAnswer(q, value) {
  const match = (v) => q.options.find((o) => o.toLowerCase() === String(v).trim().toLowerCase());
  if (q.type === 'choice') {
    const hit = match(value);
    if (!hit) throw new Error(`${q.id}: "${value}" is not one of: ${q.options.join(' | ')}`);
    return hit;
  }
  if (q.type === 'multi') {
    const list = Array.isArray(value) ? value : String(value).split(',');
    if (list.length === 1 && String(list[0]).trim().toLowerCase() === 'all') return [...q.options];
    return list.map((v) => {
      const hit = match(v);
      if (!hit) throw new Error(`${q.id}: "${v}" is not one of: ${q.options.join(' | ')}`);
      return hit;
    });
  }
  if (typeof value === 'string' && !value.trim()) throw new Error(`${q.id}: empty answer`);
  return value;
}

/** Parses a command-line answer: JSON when it parses as an object or array, otherwise the string. */
export function parseAnswerText(text) {
  const t = text.trim();
  if (t.startsWith('{') || t.startsWith('[')) {
    try {
      return JSON.parse(t);
    } catch {
      /* not JSON: keep the text */
    }
  }
  return t;
}

// ---------- changes ----------

/** Absolute path of change F-<nnn> (in flight or archived), or null. */
export function findChange(id) {
  const m = /^F-?(\d{1,3})$/i.exec(id);
  if (!m) fail(`"${id}" is not a change ID (F-001)`);
  const prefix = `F-${m[1].padStart(3, '0')}-`;
  for (const dir of [changesDir, archiveDir]) {
    if (!existsSync(dir)) continue;
    const hit = readdirSync(dir).find((d) => d.startsWith(prefix));
    if (hit) return join(dir, hit);
  }
  return null;
}

export function requireChange(id) {
  const dir = findChange(id);
  if (!dir) fail(`No change folder for ${id} in changes/ or changes/archive/`);
  return dir;
}

export const changeId = (dir) => /F-\d{3}/.exec(dir.split('/').pop())[0];

export function listChanges({ archived = false } = {}) {
  const dirs = [changesDir, ...(archived ? [archiveDir] : [])];
  return dirs
    .filter(existsSync)
    .flatMap((d) =>
      readdirSync(d)
        .filter((n) => /^F-\d{3}-/.test(n))
        .map((n) => join(d, n)),
    )
    .sort();
}

/** `**Field:** value` lines in ticket.md. */
export function readTicket(dir) {
  const path = join(dir, 'ticket.md');
  const text = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const field = (name) => new RegExp(`^\\*\\*${name}:\\*\\*\\s*(.*)$`, 'm').exec(text)?.[1].trim() ?? '';
  return { path, text, lane: field('Lane'), tier: field('Tier').split(' ')[0], state: field('State') };
}

export function setTicketField(dir, name, value) {
  const path = join(dir, 'ticket.md');
  const text = readFileSync(path, 'utf8');
  const re = new RegExp(`^\\*\\*${name}:\\*\\*.*$`, 'm');
  if (!re.test(text)) fail(`${rel(path)} has no **${name}:** line`);
  writeFileSync(path, text.replace(re, `**${name}:** ${value}`));
}

// ---------- audit log ----------

export function actor() {
  if (process.env.FACTORY_ROLE) {
    return { kind: 'agent', role: process.env.FACTORY_ROLE, tool: process.env.FACTORY_TOOL ?? 'unknown' };
  }
  // The author name git would use, with the email cut off: the log never holds an email.
  const name = git('var', 'GIT_AUTHOR_IDENT').replace(/\s*<.*$/, '');
  return { kind: 'human', name: name || 'unknown' };
}

export function appendEvent(dir, event, data = {}) {
  const path = join(dir, 'audit', 'events.jsonl');
  mkdirSync(dirname(path), { recursive: true });
  const line = { ts: new Date().toISOString(), change: changeId(dir), event, actor: actor(), data };
  appendFileSync(path, JSON.stringify(line) + '\n');
  return line;
}

export function readEvents(dir) {
  const path = join(dir, 'audit', 'events.jsonl');
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

/** Gates approved for a change, from approval events (a later rejection cancels). */
export function approvals(dir) {
  const granted = new Map();
  for (const e of readEvents(dir)) {
    if (e.event === 'approval.granted') granted.set(e.data.gate, e);
    if (e.event === 'approval.rejected') granted.delete(e.data.gate);
  }
  return granted;
}

// ---------- markdown ----------

/** `## Heading` sections of a markdown text: [{ heading, body }]. */
export function sections(text) {
  const out = [];
  for (const part of text.split(/^## /m).slice(1)) {
    const nl = part.indexOf('\n');
    out.push({ heading: (nl === -1 ? part : part.slice(0, nl)).trim(), body: nl === -1 ? '' : part.slice(nl + 1) });
  }
  return out;
}

/** True when a section body has content beyond comments, blank lines and an empty table header. */
export function hasContent(body) {
  const lines = body
    .replace(/<!--[\s\S]*?-->/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => !/^\|[\s|:-]*\|$/.test(l));
  const tableHeader = lines.length === 1 && lines[0].startsWith('|');
  return lines.length > 0 && !tableHeader;
}

/** Tasks in dev/tasks.md: `- [x] **F001.2** … Depends on: F001.1, F001.3.` */
export function parseTasks(text) {
  const tasks = [];
  for (const line of text.split('\n')) {
    const m = /^- \[( |x)\] \*\*(F\d{3}\.\d+)\*\*(.*)$/.exec(line);
    if (!m) continue;
    const deps = /Depends on:(.*)$/.exec(m[3])?.[1].match(/F\d{3}\.\d+/g) ?? [];
    tasks.push({ id: m[2], done: m[1] === 'x', text: m[3].trim(), deps, requirements: m[3].match(/\bR\d+\b/g) ?? [] });
  }
  return tasks;
}

/** Topological layers of tasks; throws on unknown dependencies or cycles. */
export function taskLayers(tasks) {
  const ids = new Set(tasks.map((t) => t.id));
  for (const t of tasks) {
    for (const d of t.deps) if (!ids.has(d)) throw new Error(`${t.id} depends on unknown task ${d}`);
  }
  const layers = [];
  const placed = new Set();
  while (placed.size < tasks.length) {
    const layer = tasks.filter((t) => !placed.has(t.id) && t.deps.every((d) => placed.has(d)));
    if (!layer.length) {
      throw new Error(
        `dependency cycle among ${tasks
          .filter((t) => !placed.has(t.id))
          .map((t) => t.id)
          .join(', ')}`,
      );
    }
    layer.forEach((t) => placed.add(t.id));
    layers.push(layer);
  }
  return layers;
}

export function stateIndex(layout, state) {
  const i = layout.states.indexOf(state);
  if (i === -1) fail(`Unknown state "${state}". States: ${layout.states.join(', ')}`);
  return i;
}

/** Files a change must have for its lane and tier, from .factory/layout.json. */
export function requiredFiles(layout, { lane, tier, ui = false, highRisk = false }) {
  const laneRule = layout.lanes[lane] ?? {};
  if (laneRule.only) return [...laneRule.only];
  const t = layout.tiers[tier];
  if (!t) return ['ticket.md'];
  const files = new Set(t.files);
  if (ui) (t.ifUi ?? []).forEach((f) => files.add(f));
  if (highRisk || lane === 'security-patch') (t.ifHighRisk ?? []).forEach((f) => files.add(f));
  (laneRule.add ?? []).forEach((f) => files.add(f));
  (laneRule.drop ?? []).forEach((f) => files.delete(f));
  return [...files];
}

// ---- Git strategy (setup answers GIT-1 to GIT-10) ----

/** The git strategy the setup answers chose. Unanswered questions keep today's behaviour. */
export function gitPolicy(config = loadConfig()) {
  const a = (id) => answer(config, id);
  const model = a('GIT-1') ?? null;
  const trunk = a('GIT-2') ?? 'main';
  let protectedBranches = a('GIT-2') ? [trunk] : ['main', 'master'];
  if (model?.startsWith('GitFlow')) protectedBranches = [...protectedBranches, 'develop', 'release/*'];
  return {
    answered: Object.keys(config.answers).some((id) => id.startsWith('GIT-')),
    model,
    direct: Boolean(model?.startsWith('trunk:')),
    trunk,
    protectedBranches,
    pattern: a('GIT-3') ?? null,
    convention: a('GIT-4') ?? 'imperative',
    maxSubject: /^\d+$/.test(String(a('GIT-5'))) ? Number(a('GIT-5')) : 50,
    refs: a('GIT-6') ?? 'none',
    merge: a('GIT-7') ?? null,
    commitWhen: a('GIT-8') ?? null,
    pushWhen: a('GIT-9') ?? null,
    reachTrunk: a('GIT-10') ?? null,
  };
}

export function isProtectedBranch(policy, branch) {
  return policy.protectedBranches.some((p) => (p.endsWith('/*') ? branch.startsWith(p.slice(0, -1)) : p === branch));
}

/** GIT-3 pattern to a regular expression: `<type>/F-<nnn>-<slug>` matches `feat/F-012-kiosk-retry`. */
export function branchRegex(pattern) {
  const parts = pattern.split(/(<[a-z]+>)/);
  const holes = { '<type>': '[a-z]+', '<nnn>': '\\d{3}', '<slug>': '[a-z0-9]+(?:-[a-z0-9]+)*', '<k>': '\\d+' };
  const body = parts
    .map((p) => holes[p] ?? (/^<[a-z]+>$/.test(p) ? '[^/]+' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('');
  return new RegExp(`^${body}$`);
}

const CONVENTIONAL = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]+\))?!?: \S/;

/** Problems with one commit message, or a pull request title (`isTitle`: no body, so no trailer to check). */
export function commitProblems(policy, subject, body = '', isTitle = false) {
  const problems = [];
  if (!subject.trim()) return ['empty subject'];
  if (subject.length > policy.maxSubject)
    problems.push(`subject is ${subject.length} characters; the limit is ${policy.maxSubject}`);
  if (/^(fixup|squash|amend)! /.test(subject) && policy.merge !== 'squash')
    problems.push('fixup commit: squash it before merging');
  else if (policy.convention === 'Conventional Commits') {
    if (!CONVENTIONAL.test(subject)) problems.push('subject is not `type(scope): summary`');
  } else {
    if (!/^[A-Z]/.test(subject)) problems.push('subject does not start with a capital letter');
    if (/\.$/.test(subject)) problems.push('subject ends with a full stop');
  }
  const long = body
    .split('\n')
    .findIndex((l) => l.length > 72 && /\s/.test(l) && !/https?:\/\//.test(l) && !/^[\w-]+: /.test(l));
  if (long >= 0) problems.push(`body line ${long + 1} is over 72 characters`);
  if (policy.refs === 'Refs: F-<nnn> trailer' && !isTitle && !/^Refs: F-\d{3}\b/m.test(body))
    problems.push('no `Refs: F-<nnn>` trailer');
  if (policy.refs === 'PM ticket key in the subject' && !/\b[A-Z][A-Z0-9]+-\d+\b/.test(subject)) {
    problems.push('no PM ticket key in the subject');
  }
  return problems;
}

/** What a platform gate needs as evidence; committing straight to the trunk changes what `merge` means. */
export function platformText(layout, gate, policy = gitPolicy()) {
  const rule = layout.gates[gate];
  return policy.direct && rule.platformTrunk ? rule.platformTrunk : rule.platform;
}

// ---- Work in progress: started tasks and blockers, from the audit log ----

/** One string per actor, so "who started this" compares people with people and agents with agents. */
export const actorKey = (a) => (a.kind === 'agent' ? `agent:${a.role}` : `human:${a.name}`);

/** Tasks started and not yet ticked: task ID → the actor who started it. */
export function startedTasks(dir, tasks) {
  const done = new Set(tasks.filter((t) => t.done).map((t) => t.id));
  const started = new Map();
  for (const e of readEvents(dir)) {
    if (e.event === 'task.started' && !done.has(e.data.task)) started.set(e.data.task, e.actor);
    if (e.event === 'task.released') started.delete(e.data.task);
  }
  return started;
}

/** Blockers raised and not resolved, oldest first. */
export function openBlockers(dir) {
  const open = new Map();
  for (const e of readEvents(dir)) {
    if (e.event === 'blocker.raised') open.set(e.data.id, { ...e.data, ts: e.ts, actor: e.actor });
    if (e.event === 'blocker.resolved') open.delete(e.data.id);
  }
  return [...open.values()];
}
