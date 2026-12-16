// The picker: what a role should work on next, from the changes in flight (docs/factory/project-management.md#5-ticket-picker-and-assignment).
//   npm run factory:next -- --role developer            ready tasks no one has started, in dependency order
//   npm run factory:next -- --role <product|ux|architect|qa|security|devops>
//                                                         documents that role owns that are due soonest and not passing the sensors
//   npm run factory:next -- --start F001.2                start a task (logs task.started); refused over the PROC-8 WIP limit
//   npm run factory:next -- --release F001.2              give a started task back
// Tickets in the PM tool are picked through the proc-pick-task skill, which calls this for the repository side.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  actor,
  actorKey,
  answer,
  appendEvent,
  changeId,
  factoryDir,
  fail,
  findChange,
  hasContent,
  listChanges,
  loadConfig,
  loadLayout,
  parseArgs,
  parseTasks,
  readTicket,
  requiredFiles,
  sections,
  startedTasks,
  stateIndex,
  taskLayers,
} from '../lib/factory.mjs';

const { flags } = parseArgs();
const layout = loadLayout();
const me = actor();
const limit = typeof flags.limit === 'string' ? Number(flags.limit) : 3;

/** What is left of a role-owned document: "missing", "N sections to fill", or '' when every section has content. */
function unfinished(abs, template) {
  if (!existsSync(abs)) return 'missing';
  const have = new Map(
    sections(readFileSync(abs, 'utf8').replace(/<!--[\s\S]*?-->/g, '')).map((x) => [x.heading, x.body]),
  );
  const empty = sections(readFileSync(join(factoryDir, 'templates', template), 'utf8')).filter(({ heading }) => {
    const key = [...have.keys()].find(
      (k) => k === heading || k.replace(/F-\d{3}/, '') === heading.replaceAll('<nnn>', ''),
    );
    return !key || !hasContent(have.get(key));
  }).length;
  return empty ? `${empty} sections to fill` : '';
}

function tasksOf(dir) {
  const path = join(dir, 'dev/tasks.md');
  return existsSync(path) ? parseTasks(readFileSync(path, 'utf8')) : [];
}

/** PROC-8 is "<person> / <agent>", e.g. "2 / 1". */
function wipLimit() {
  const [person, agent] = String(answer(loadConfig(), 'PROC-8') ?? '2 / 1')
    .split('/')
    .map((n) => Number(n.trim()));
  return me.kind === 'agent' ? agent || 1 : person || 2;
}

function mine() {
  return listChanges().flatMap((dir) =>
    [...startedTasks(dir, tasksOf(dir))].filter(([, a]) => actorKey(a) === actorKey(me)).map(([task]) => task),
  );
}

const taskId = flags.start ?? flags.release;
if (typeof taskId === 'string') {
  const m = /^F(\d{3})\.\d+$/.exec(taskId) ?? fail('Give a task ID like F001.2');
  const dir = findChange(`F-${m[1]}`) ?? fail(`No change F-${m[1]}.`);
  const tasks = tasksOf(dir);
  const task = tasks.find((t) => t.id === taskId) ?? fail(`${taskId} is not in dev/tasks.md.`);
  const started = startedTasks(dir, tasks);
  if (flags.release) {
    if (actorKey(started.get(taskId) ?? {}) !== actorKey(me)) fail(`${taskId} is not started by you.`);
    appendEvent(dir, 'task.released', { task: taskId });
    console.log(`${taskId} released.`);
    process.exit(0);
  }
  if (readTicket(dir).state !== 'building') fail(`${changeId(dir)} is not in building; its gates are still open.`);
  if (task.done) fail(`${taskId} is already done.`);
  const done = new Set(tasks.filter((t) => t.done).map((t) => t.id));
  const waiting = task.deps.filter((d) => !done.has(d));
  if (waiting.length) fail(`${taskId} waits on ${waiting.join(', ')}.`);
  if (started.has(taskId))
    fail(`${taskId} is already started by ${started.get(taskId).name ?? started.get(taskId).role}.`);
  const wip = mine();
  if (wip.length >= wipLimit())
    fail(`WIP limit ${wipLimit()} reached (${wip.join(', ')}). Finish or release one first.`);
  appendEvent(dir, 'task.started', { task: taskId });
  console.log(`${taskId} started. Build it with the implement-task skill.`);
  process.exit(0);
}

const role = flags.role;
if (typeof role !== 'string') fail('Usage: npm run factory:next -- --role <role> | --start <task> | --release <task>');
const picks = [];

if (role === 'developer') {
  for (const dir of listChanges()) {
    if (readTicket(dir).state !== 'building') continue;
    const tasks = tasksOf(dir);
    const done = new Set(tasks.filter((t) => t.done).map((t) => t.id));
    const started = startedTasks(dir, tasks);
    taskLayers(tasks).forEach((layer, batch) => {
      for (const t of layer) {
        if (t.done || started.has(t.id) || !t.deps.every((d) => done.has(d))) continue;
        const why = `${changeId(dir)} building · batch ${batch + 1}${t.requirements.length ? ` · covers ${t.requirements.join(', ')}` : ''}`;
        picks.push({ what: t.id, why, order: [Number(changeId(dir).slice(2)), batch] });
      }
    });
  }
} else {
  const owned = Object.entries(layout.files).filter(([, f]) => f.roles.includes(role));
  if (!owned.length)
    fail(
      `No change files belong to "${role}". Roles: ${[...new Set(['developer', ...Object.values(layout.files).flatMap((f) => f.roles)])].join(', ')}.`,
    );
  for (const dir of listChanges()) {
    const t = readTicket(dir);
    if (!layout.tiers[t.tier] || !layout.states.includes(t.state)) continue;
    const signal = (s) => new RegExp(`^\\|\\s*${s}\\s*\\|\\s*(yes|y|true)\\s*\\|`, 'im').test(t.text);
    const need = new Set(
      requiredFiles(layout, {
        lane: t.lane,
        tier: t.tier,
        ui: signal('UI change'),
        highRisk: signal('High-risk path'),
      }),
    );
    for (const [file, spec] of owned) {
      if (!need.has(file)) continue;
      const abs = join(dir, file);
      const gap = stateIndex(layout, spec.completeBy) - stateIndex(layout, t.state);
      // Due within the next two states (one may be a review) or overdue, and still unfinished against its template: work for this role.
      if (gap > 2) continue;
      const left = unfinished(abs, spec.template);
      if (!left) continue;
      picks.push({
        what: `${changeId(dir)} ${file}`,
        why: `due by ${spec.completeBy} (change is ${t.state}) · ${left}`,
        order: [gap, Number(changeId(dir).slice(2))],
      });
    }
  }
}

picks.sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1]);
if (!picks.length) console.log(`Nothing ready for ${role}.`);
picks.slice(0, limit).forEach((p, i) => console.log(`${i + 1}. ${p.what}   ${p.why}`));
if (role === 'developer' && picks.length) {
  const wip = mine();
  console.log(
    `\nIn progress: ${wip.length ? wip.join(', ') : 'none'} (limit ${wipLimit()}). Start one: npm run factory:next -- --start <task>`,
  );
}
