// Drafts one person's daily status report from what the repository records: their commits, their audit
// events, the tasks they have started and the blockers they raised. It never sends: the pm-send-dsr skill
// shows the draft to the person, who edits and confirms it, and sends it through the email connector.
//   npm run factory:dsr [-- --author "<git name>"] [--since <YYYY-MM-DD>]
// Default author: your git name. Default since: the previous working day.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  actor,
  actorKey,
  changeId,
  factoryDir,
  git,
  listChanges,
  openBlockers,
  parseArgs,
  parseTasks,
  readEvents,
  rel,
  startedTasks,
} from '../lib/factory.mjs';

const { flags } = parseArgs();
const author = typeof flags.author === 'string' ? flags.author : actor().name;
if (!author || author === 'unknown') {
  console.error('No author: pass --author "<git name>".');
  process.exit(1);
}
const day = new Date();
day.setDate(day.getDate() - (day.getDay() === 1 ? 3 : day.getDay() === 0 ? 2 : 1));
const since = typeof flags.since === 'string' ? flags.since : day.toISOString().slice(0, 10);
const isMe = (a) => actorKey(a) === `human:${author}`;
const EVENTS = {
  'approval.granted': (d) => `approved ${d.gate}`,
  'approval.rejected': (d) => `rejected ${d.gate}`,
  'stage.entered': (d) => `moved to ${d.to}`,
  'change.created': () => 'opened the change',
  'change.scored': (d) => `scored it ${d.tier}`,
  'change.closed': () => 'closed it',
  'blocker.resolved': (d) => `resolved ${d.id}`,
};

const yesterday = git('log', `--since=${since}`, `--author=${author}`, '--no-merges', '--format=%h %s')
  .split('\n')
  .filter(Boolean)
  .map((l) => `- ${l}`);
const today = [];
const blockers = [];
for (const dir of listChanges()) {
  const id = changeId(dir);
  for (const e of readEvents(dir)) {
    if (e.ts.slice(0, 10) >= since && isMe(e.actor) && EVENTS[e.event])
      yesterday.push(`- ${id}: ${EVENTS[e.event](e.data)}`);
  }
  const tasksPath = join(dir, 'dev/tasks.md');
  const tasks = existsSync(tasksPath) ? parseTasks(readFileSync(tasksPath, 'utf8')) : [];
  for (const [task, who] of startedTasks(dir, tasks)) {
    if (isMe(who))
      today.push(`- ${task}: ${tasks.find((t) => t.id === task)?.text.replace(/\s*Depends on:.*$/, '') ?? ''}`);
  }
  for (const b of openBlockers(dir)) if (isMe(b.actor)) blockers.push(`- ${id} ${b.id}: ${b.text}`);
}

const draft = [
  `# DSR: ${author}, ${new Date().toISOString().slice(0, 10)}`,
  '',
  `## Since ${since}`,
  ...(yesterday.length ? yesterday : ['- nothing recorded in the repository (add work done elsewhere)']),
  '',
  '## Today',
  ...(today.length ? today : ['- no task started (npm run factory:next -- --role <role>)']),
  '',
  '## Blockers',
  ...(blockers.length ? blockers : ['- none raised']),
  '',
  '_Draft from repository records. The person confirms or corrects it before it is sent._',
].join('\n');

const dir = join(factoryDir, 'local', 'dsr');
mkdirSync(dir, { recursive: true });
const path = join(
  dir,
  `${new Date().toISOString().slice(0, 10)}-${author.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
);
writeFileSync(path, draft + '\n');
console.log(`${draft}\n\nSaved to ${rel(path)} (git-ignored).`);
