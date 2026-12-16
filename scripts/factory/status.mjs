// Where each change stands.
//   npm run factory:status                 one line per change in flight
//   npm run factory:status -- F-<nnn>      gates, documents, tasks and recent events for one change
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkFile } from './sense.mjs';
import {
  approvals,
  changeId,
  listChanges,
  loadLayout,
  openBlockers,
  parseArgs,
  parseTasks,
  readEvents,
  readTicket,
  requireChange,
  requiredFiles,
  startedTasks,
  platformText,
} from '../lib/factory.mjs';

const { positional } = parseArgs();
const layout = loadLayout();

function gateStatus(dir, tier) {
  const granted = approvals(dir);
  const recorded = new Set(
    readEvents(dir)
      .filter((e) => e.event === 'platform.recorded')
      .map((e) => e.data.gate),
  );
  return (layout.tiers[tier]?.gates ?? []).map((g) => ({ gate: g, done: granted.has(g) || recorded.has(g) }));
}

if (!positional[0]) {
  const changes = listChanges();
  if (!changes.length) console.log('No changes in flight.');
  for (const dir of changes) {
    const t = readTicket(dir);
    const gates = gateStatus(dir, t.tier);
    const next = gates.find((g) => !g.done)?.gate ?? '—';
    console.log(
      `${dir.split('/').pop().padEnd(36)} ${t.lane.padEnd(14)} ${(t.tier || 'unscored').padEnd(9)} ${t.state.padEnd(13)} next gate: ${next}${openBlockers(dir).length ? `  blockers: ${openBlockers(dir).length}` : ''}`,
    );
  }
} else {
  const dir = requireChange(positional[0]);
  const t = readTicket(dir);
  console.log(`${changeId(dir)}  lane ${t.lane}  tier ${t.tier || 'unscored'}  state ${t.state}\n`);
  console.log('Gates:');
  for (const g of gateStatus(dir, t.tier)) {
    const rule = layout.gates[g.gate];
    console.log(
      `  [${g.done ? 'x' : ' '}] ${g.gate.padEnd(11)} required to enter ${rule.requiredFor}${rule.platform ? ` (${platformText(layout, g.gate)})` : ''}`,
    );
  }
  if (layout.tiers[t.tier]) {
    const yes = (s) => new RegExp(`^\\|\\s*${s}\\s*\\|\\s*(yes|y|true)\\s*\\|`, 'im').test(t.text);
    console.log('\nDocuments:');
    for (const f of requiredFiles(layout, {
      lane: t.lane,
      tier: t.tier,
      ui: yes('UI change'),
      highRisk: yes('High-risk path'),
    })) {
      const abs = join(dir, f);
      const problems = existsSync(abs) ? checkFile(abs).length : null;
      const state = problems === null ? 'missing' : problems ? `${problems} problems` : 'ok';
      console.log(`  ${f.padEnd(30)} due by ${layout.files[f].completeBy.padEnd(13)} ${state}`);
    }
  }
  const tasksPath = join(dir, 'dev/tasks.md');
  if (existsSync(tasksPath)) {
    const tasks = parseTasks(readFileSync(tasksPath, 'utf8'));
    console.log(`\nTasks: ${tasks.filter((x) => x.done).length} of ${tasks.length} done`);
    for (const [task, who] of startedTasks(dir, tasks)) console.log(`  in progress: ${task} (${who.name ?? who.role})`);
  }
  const blockers = openBlockers(dir);
  if (blockers.length) {
    console.log('\nOpen blockers:');
    for (const b of blockers) console.log(`  ${b.id}${b.task ? ` ${b.task}` : ''}: ${b.text}`);
  }
  const events = readEvents(dir).slice(-8);
  if (events.length) {
    console.log('\nRecent events:');
    for (const e of events) {
      const who = e.actor.kind === 'agent' ? `${e.actor.role} (${e.actor.tool})` : e.actor.name;
      console.log(
        `  ${e.ts.slice(0, 16).replace('T', ' ')}  ${e.event.padEnd(18)} ${who}  ${JSON.stringify(e.data).slice(0, 80)}`,
      );
    }
  }
}
