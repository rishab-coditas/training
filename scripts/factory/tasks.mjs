// A change's task graph: which tasks can start now, and the order they can run in parallel.
//   npm run factory:tasks -- F-<nnn>
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { changeId, fail, parseArgs, parseTasks, requireChange, taskLayers } from '../lib/factory.mjs';

const { positional } = parseArgs();
const dir = requireChange(positional[0] ?? fail('Usage: npm run factory:tasks -- F-<nnn>'));
const path = join(dir, 'dev/tasks.md');
if (!existsSync(path)) fail(`${changeId(dir)} has no dev/tasks.md yet.`);
const tasks = parseTasks(readFileSync(path, 'utf8'));
if (!tasks.length) fail('No tasks found. Lines look like: - [ ] **F001.1** <task>. Covers R<n>. … Depends on: none.');

let layers;
try {
  layers = taskLayers(tasks);
} catch (e) {
  fail(e.message);
}
const done = new Set(tasks.filter((t) => t.done).map((t) => t.id));
const ready = tasks.filter((t) => !t.done && t.deps.every((d) => done.has(d)));

console.log(`${changeId(dir)}: ${done.size} of ${tasks.length} tasks done\n`);
layers.forEach((layer, i) => {
  console.log(`Batch ${i + 1}: ${layer.map((t) => `${t.id}${t.done ? ' (done)' : ''}`).join(', ')}`);
});
console.log(
  `\nReady now: ${ready.length ? ready.map((t) => `${t.id} [${t.requirements.join(', ') || 'no R'}]`).join(', ') : 'none'}`,
);
