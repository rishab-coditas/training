// Moves a change to a later state once that state's exit conditions hold: every gate the tier
// requires by then is approved (platform gates need --evidence), and every file due by then passes the sensors.
//   npm run factory:advance -- F-<nnn> <state> [--evidence <url>]
import { checkChange, checkFile } from './sense.mjs';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  appendEvent,
  approvals,
  changeId,
  fail,
  loadLayout,
  parseArgs,
  parseTasks,
  readEvents,
  readTicket,
  requireChange,
  setTicketField,
  stateIndex,
  platformText,
} from '../lib/factory.mjs';

const { positional, flags } = parseArgs();
const [id, target] = positional;
if (!id || !target) fail('Usage: npm run factory:advance -- F-<nnn> <state> [--evidence <url>]');
const dir = requireChange(id);
const layout = loadLayout();
const ticket = readTicket(dir);
if (!layout.tiers[ticket.tier]) fail(`${changeId(dir)} has no tier yet: npm run factory:triage -- ${changeId(dir)}`);
const from = stateIndex(layout, ticket.state);
const to = stateIndex(layout, target);
if (to <= from) fail(`${changeId(dir)} is already at "${ticket.state}"; states only move forward.`);
if (target === 'closed') fail('Use npm run factory:close to close a change.');

const problems = [];
const granted = approvals(dir);
const recorded = new Set(
  readEvents(dir)
    .filter((e) => e.event === 'platform.recorded')
    .map((e) => e.data.gate),
);
const platformNow = [];
for (const gate of layout.tiers[ticket.tier].gates) {
  const rule = layout.gates[gate];
  if (stateIndex(layout, rule.requiredFor) > to) continue;
  if (rule.platform) {
    if (recorded.has(gate)) continue;
    if (typeof flags.evidence === 'string') platformNow.push(gate);
    else problems.push(`gate "${gate}" (${platformText(layout, gate)}) needs --evidence <url>`);
  } else if (!granted.has(gate)) {
    problems.push(`gate "${gate}" is not approved: npm run factory:approve -- ${changeId(dir)} ${gate}`);
  }
}

if (platformNow.length > 1) {
  problems.push(`one --evidence can't cover ${platformNow.join(' and ')}: advance to each gate's state in turn`);
}

function files(d) {
  return readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(d, e.name)) : e.name.endsWith('.md') ? [join(d, e.name)] : [],
  );
}
// Check the documents as they will be in the target state, and put the state back if anything fails.
setTicketField(dir, 'State', target);
problems.push(...files(dir).flatMap(checkFile), ...checkChange(dir));
if (target === 'released' || target === 'releasing') {
  const tasksPath = join(dir, 'dev/tasks.md');
  if (existsSync(tasksPath)) {
    const open = parseTasks(readFileSync(tasksPath, 'utf8')).filter((t) => !t.done);
    if (open.length) problems.push(`open tasks: ${open.map((t) => t.id).join(', ')}`);
  }
}
if (problems.length) {
  setTicketField(dir, 'State', ticket.state);
  console.error(`${changeId(dir)} can't move to "${target}":\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
for (const gate of platformNow) appendEvent(dir, 'platform.recorded', { gate, evidence: flags.evidence });
appendEvent(dir, 'stage.entered', { from: ticket.state, to: target });
console.log(`${changeId(dir)}: ${ticket.state} -> ${target}`);
