// Sensors for change documents.
//   npm run factory:sense -- <path>…   single-file sensors on the given files
//   npm run factory:sense -- --all     every sensor on every change and ADR (run by npm run lint)
//   node scripts/factory/sense.mjs --hook   PostToolUse hook: reads the tool call on stdin, exit 2 reports to the agent
// A section must be filled in only once the change has reached the state the file is due by (layout.json `completeBy`).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import {
  factoryDir,
  hasContent,
  listChanges,
  loadLayout,
  parseArgs,
  parseTasks,
  readTicket,
  rel,
  requiredFiles,
  root,
  sections,
  stateIndex,
  taskLayers,
} from '../lib/factory.mjs';

const layout = loadLayout();
const SECRET = [
  /AKIA[0-9A-Z]{16}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bgh[pousr]_[A-Za-z0-9]{36,}/,
  /\bxox[abpr]-[A-Za-z0-9-]{10,}/,
  /\bsk-[A-Za-z0-9_-]{32,}/,
  /\b(api[_-]?key|secret|password|token)\s*[:=]\s*["']?[A-Za-z0-9_\-/+=]{20,}/i,
];
const PLACEHOLDER = /<(?!!--)[a-z][^<>\n]{0,40}>/i;
const ADR_STATUS = /^\*\*Status:\*\*\s*(Proposed|Accepted|Superseded by ADR-\d+|Rejected)\b/m;

function locate(abs) {
  const m = /^(.*\/changes\/(?:archive\/)?F-\d{3}-[^/]+)\/(.+)$/.exec(abs);
  if (!m) return null;
  const spec = m[2].startsWith(`${layout.delta.dir}/`) ? layout.delta : layout.files[m[2]];
  return { dir: m[1], file: m[2], spec };
}

const stripComments = (text) => text.replace(/<!--[\s\S]*?-->/g, '');

/** Problems in one file. */
export function checkFile(abs) {
  const problems = [];
  const say = (msg) => problems.push(`${rel(abs)}: ${msg}`);
  if (!existsSync(abs) || !abs.endsWith('.md')) return problems;
  const text = readFileSync(abs, 'utf8');
  for (const re of SECRET) if (re.test(text)) say('looks like it contains a secret');

  if (/\/docs\/adr\/ADR-\d+/.test(abs) && !ADR_STATUS.test(text)) {
    say('**Status:** must be Proposed, Accepted, Superseded by ADR-<n> or Rejected');
  }
  const where = locate(abs);
  if (!where?.spec) return problems;

  const ticket = readTicket(where.dir);
  if (where.file === 'ticket.md' && !layout.states.includes(ticket.state)) {
    say(`**State:** "${ticket.state}" is not one of ${layout.states.join(', ')}`);
    return problems;
  }
  const due =
    layout.states.includes(ticket.state) &&
    stateIndex(layout, ticket.state) >= stateIndex(layout, where.spec.completeBy);

  const template = readFileSync(join(factoryDir, 'templates', where.spec.template), 'utf8');
  const have = new Map(sections(text).map((s) => [s.heading, s.body]));
  for (const { heading } of sections(template)) {
    const h = heading.replaceAll('<nnn>', '');
    const found = [...have.keys()].find((k) => k === heading || k.replace(/F-\d{3}/, '') === h);
    if (!found) say(`missing section "## ${heading}"`);
    else if (due && !hasContent(have.get(found)))
      say(`section "## ${found}" is empty (due by ${where.spec.completeBy})`);
  }
  if (due && PLACEHOLDER.test(stripComments(text)))
    say(`unfilled placeholder ${PLACEHOLDER.exec(stripComments(text))[0]}`);

  for (const token of stripComments(text).match(/\*\*(?:R(?=[\d<])|PR-|BR-|G(?=[\d<]))[^*\s]*\*\*/g) ?? []) {
    if (!/^\*\*(R\d+|PR-\d+|BR-\d+|G\d+)\*\*$/.test(token) && !PLACEHOLDER.test(token)) say(`malformed ID ${token}`);
  }
  if (where.file === 'product/requirements.md' && due) {
    const blocks = stripComments(text)
      .split(/^- \*\*(?=PR-\d+\*\*)/m)
      .slice(1);
    for (const b of blocks) {
      const id = /^(PR-\d+)/.exec(b)[1];
      const body = b.split(/^- \*\*|^## /m)[0];
      if (!/\bGiven\b[\s\S]*\bwhen\b[\s\S]*\bthen\b/i.test(body))
        say(`${id} has no Given/When/Then acceptance criterion`);
    }
  }
  if (where.file === 'dev/tasks.md') {
    try {
      taskLayers(parseTasks(text));
    } catch (e) {
      say(e.message);
    }
  }
  return problems;
}

/** Cross-file sensors for one change: lane and tier files, and requirement trace from deltas to tasks and tests. */
export function checkChange(dir) {
  const problems = [];
  const name = rel(dir);
  const ticket = readTicket(dir);
  if (!ticket.text) return [`${name}: no ticket.md`];
  if (!layout.lanes[ticket.lane])
    problems.push(`${name}: lane "${ticket.lane}" is not one of ${Object.keys(layout.lanes).join(', ')}`);
  const deltaDir = join(dir, layout.delta.dir);
  const deltas = existsSync(deltaDir) ? readdirSync(deltaDir).filter((f) => f.endsWith('.md')) : [];
  if (layout.lanes[ticket.lane]?.forbidDelta && deltas.length)
    problems.push(`${name}: a ${ticket.lane} change must not have spec deltas`);
  if (layout.tiers[ticket.tier]) {
    const signal = (s) => new RegExp(`^\\|\\s*${s}\\s*\\|\\s*(yes|y|true)\\s*\\|`, 'im').test(ticket.text);
    const need = requiredFiles(layout, {
      lane: ticket.lane,
      tier: ticket.tier,
      ui: signal('UI change'),
      highRisk: signal('High-risk path'),
    });
    for (const f of need)
      if (!existsSync(join(dir, f))) problems.push(`${name}: ${ticket.tier} ${ticket.lane} change needs ${f}`);
  }
  if (
    layout.states.includes(ticket.state) &&
    stateIndex(layout, ticket.state) >= stateIndex(layout, layout.delta.completeBy)
  ) {
    const tasksText = existsSync(join(dir, 'dev/tasks.md')) ? readFileSync(join(dir, 'dev/tasks.md'), 'utf8') : '';
    const testText = existsSync(join(dir, 'qa/test.md')) ? readFileSync(join(dir, 'qa/test.md'), 'utf8') : null;
    for (const d of deltas) {
      const module = d.replace(/\.md$/, '');
      const ids = new Set(
        stripComments(readFileSync(join(deltaDir, d), 'utf8'))
          .match(/\*\*R\d+\*\*/g)
          ?.map((t) => t.slice(2, -2)) ?? [],
      );
      for (const r of ids) {
        if (!new RegExp(`\\b${r}\\b`).test(tasksText))
          problems.push(`${name}: ${module} ${r} has no task in dev/tasks.md`);
        if (testText !== null && !new RegExp(`${module}\\s+${r}\\b`).test(testText)) {
          problems.push(`${name}: ${module} ${r} has no row in qa/test.md`);
        }
      }
    }
  }
  return problems;
}

function walkMd(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walkMd(join(dir, e.name)) : e.name.endsWith('.md') ? [join(dir, e.name)] : [],
  );
}

async function main() {
  const { positional, flags } = parseArgs();
  let problems;
  if (flags.hook) {
    let input = '';
    for await (const chunk of process.stdin) input += chunk;
    const path = JSON.parse(input || '{}').tool_input?.file_path;
    if (!path) return;
    problems = checkFile(resolve(root, path));
    if (problems.length) {
      console.error(`Factory sensors:\n${problems.join('\n')}`);
      process.exit(2);
    }
    return;
  }
  if (flags.all) {
    const changes = listChanges({ archived: true });
    problems = [
      ...changes.flatMap((d) => [...walkMd(d).flatMap(checkFile), ...checkChange(d)]),
      ...walkMd(join(root, 'docs', 'adr')).flatMap(checkFile),
    ];
    if (problems.length) {
      console.error(problems.join('\n'));
      process.exit(1);
    }
    console.log(`factory:sense ok: ${changes.length} changes checked.`);
    return;
  }
  if (!positional.length) {
    console.error('Usage: npm run factory:sense -- <path>… | --all');
    process.exit(1);
  }
  problems = positional.flatMap((p) => checkFile(resolve(process.cwd(), p)));
  console.log(
    problems.length ? problems.join('\n') : `ok: ${positional.map((p) => relative(root, resolve(p))).join(', ')}`,
  );
  process.exit(problems.length ? 1 : 0);
}

if (process.argv[1] === new URL(import.meta.url).pathname) await main();
