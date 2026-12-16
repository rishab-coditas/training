// Scores a change's complexity signals (ticket.md), sets its tier, and adds the files that tier needs.
// A tier may rise at any rescore; it drops only after a `tier-down` approval.
//   npm run factory:triage -- F-<nnn>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  appendEvent,
  approvals,
  changeId,
  factoryDir,
  fail,
  loadLayout,
  parseArgs,
  readTicket,
  requireChange,
  requiredFiles,
  setTicketField,
} from '../lib/factory.mjs';

const { positional } = parseArgs();
const dir = requireChange(positional[0] ?? fail('Usage: npm run factory:triage -- F-<nnn>'));
const id = changeId(dir);
const layout = loadLayout();
const ticket = readTicket(dir);
const title = /^# F-\d{3}: (.+)$/m.exec(ticket.text)?.[1] ?? '<title>';

const values = new Map();
for (const line of ticket.text.split('\n')) {
  const m = /^\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|$/.exec(line);
  if (m && layout.score.signals[m[1]]) values.set(m[1], m[2]);
}
const missing = Object.keys(layout.score.signals).filter((s) => !values.has(s));
if (missing.length) fail(`ticket.md is missing signal rows: ${missing.join(', ')}`);

const yes = (v) => /^(yes|y|true)$/i.test(v);
let score = 0;
let minimumTier = null;
const breakdown = [];
for (const [name, rule] of Object.entries(layout.score.signals)) {
  const raw = values.get(name);
  if (/^<.*>$/.test(raw)) fail(`Fill the "${name}" signal in ticket.md first.`);
  let points = 0;
  if (rule.kind === 'count') {
    const n = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean).length;
    points = rule.points.find(([max]) => n <= max)[1];
  } else if (rule.kind === 'number') {
    if (!/^\d+$/.test(raw)) fail(`"${name}" must be a number, got "${raw}"`);
    points = Number(raw) > 0 ? rule.points : 0;
  } else if (yes(raw)) {
    points = rule.points ?? 0;
    if (rule.minimumTier) minimumTier = rule.minimumTier;
  } else if (!/^(no|n|false)$/i.test(raw)) {
    fail(`"${name}" must be yes or no, got "${raw}"`);
  }
  score += points;
  breakdown.push(`${name}=${raw} (+${points})`);
}

const order = layout.score.tiers.map(([, t]) => t);
let tier = layout.score.tiers.find(([max]) => score <= max)[1];
if (minimumTier && order.indexOf(tier) < order.indexOf(minimumTier)) tier = minimumTier;
const previous = ticket.tier;
if (order.includes(previous) && order.indexOf(tier) < order.indexOf(previous) && !approvals(dir).has('tier-down')) {
  fail(
    `Score ${score} gives ${tier}, below the current ${previous}. Lowering needs: npm run factory:approve -- ${id} tier-down`,
  );
}

setTicketField(dir, 'Tier', `${tier} (score ${score})`);
const ui = yes(values.get('UI change'));
const highRisk = yes(values.get('High-risk path'));
const created = [];
for (const file of requiredFiles(layout, { lane: ticket.lane, tier, ui, highRisk })) {
  const target = join(dir, file);
  if (existsSync(target)) continue;
  const template = readFileSync(join(factoryDir, 'templates', layout.files[file].template), 'utf8');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, template.replaceAll('<nnn>', id.slice(2)).replace('<title>', title));
  created.push(file);
}
appendEvent(dir, 'change.scored', { score, tier, previous, signals: breakdown, filesCreated: created });

console.log(`${id}: score ${score} -> ${tier}${previous !== tier ? ` (was ${previous})` : ''}`);
for (const b of breakdown) console.log(`  ${b}`);
if (created.length) console.log(`Added: ${created.join(', ')}`);
const gates = layout.tiers[tier].gates;
console.log(
  `Gates for ${tier}: ${gates.join(', ')}. The PM confirms the tier with: npm run factory:approve -- ${id} tier`,
);
