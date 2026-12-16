// Closes a released change: checks its tasks are done, records the close, and moves the folder to changes/archive/.
// Copying the spec deltas into module specs is the close-change skill's job and is checked by check:trace.
//   npm run factory:close -- F-<nnn>
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import {
  appendEvent,
  archiveDir,
  changeId,
  fail,
  parseArgs,
  parseTasks,
  readTicket,
  rel,
  requireChange,
  root,
  setTicketField,
} from '../lib/factory.mjs';

const { positional } = parseArgs();
const dir = requireChange(positional[0] ?? fail('Usage: npm run factory:close -- F-<nnn>'));
const id = changeId(dir);
if (dir.startsWith(archiveDir)) fail(`${id} is already archived.`);
const ticket = readTicket(dir);
if (ticket.state !== 'released')
  fail(`${id} is "${ticket.state}"; only a released change can close (npm run factory:advance -- ${id} released).`);
const tasksPath = join(dir, 'dev/tasks.md');
if (existsSync(tasksPath)) {
  const open = parseTasks(readFileSync(tasksPath, 'utf8')).filter((t) => !t.done);
  if (open.length) fail(`Open tasks: ${open.map((t) => t.id).join(', ')}`);
}

setTicketField(dir, 'State', 'closed');
appendEvent(dir, 'change.closed', {});
mkdirSync(archiveDir, { recursive: true });
const target = join(archiveDir, dir.split('/').pop());
try {
  execFileSync('git', ['mv', rel(dir), rel(target)], { cwd: root, stdio: 'ignore' });
} catch {
  renameSync(dir, target); // not tracked by git yet
}
console.log(`${id} closed and moved to ${rel(target)}.`);
