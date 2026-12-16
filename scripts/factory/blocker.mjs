// Blockers on a change, kept in its audit log so status and DSR drafts list them without guessing.
// The pm-raise-blocker skill mirrors them to the PM tool and notifies the owner.
//   npm run factory:blocker -- F-<nnn> "<what is blocked and on what>" [--task F001.2]
//   npm run factory:blocker -- F-<nnn> --resolve B<n> [--note "…"]
//   npm run factory:blocker                                   open blockers on every change
import {
  appendEvent,
  changeId,
  fail,
  listChanges,
  openBlockers,
  parseArgs,
  readEvents,
  requireChange,
} from '../lib/factory.mjs';

const { positional, flags } = parseArgs();
const show = (b) => `${b.id}  ${b.task ? `${b.task}  ` : ''}${b.text}   (raised ${b.ts.slice(0, 10)})`;

if (!positional.length) {
  let count = 0;
  for (const dir of listChanges()) {
    for (const b of openBlockers(dir)) {
      console.log(`${changeId(dir)} ${show(b)}`);
      count++;
    }
  }
  if (!count) console.log('No open blockers.');
  process.exit(0);
}

const dir = requireChange(positional[0]);
if (typeof flags.resolve === 'string') {
  if (!openBlockers(dir).some((b) => b.id === flags.resolve))
    fail(`${flags.resolve} is not an open blocker on ${changeId(dir)}.`);
  appendEvent(dir, 'blocker.resolved', {
    id: flags.resolve,
    ...(typeof flags.note === 'string' ? { note: flags.note } : {}),
  });
  console.log(`${changeId(dir)} ${flags.resolve} resolved.`);
  process.exit(0);
}
const text = positional.slice(1).join(' ').trim();
if (!text) fail('Say what is blocked and on what: npm run factory:blocker -- F-<nnn> "<text>"');
const id = `B${readEvents(dir).filter((e) => e.event === 'blocker.raised').length + 1}`;
appendEvent(dir, 'blocker.raised', { id, text, ...(typeof flags.task === 'string' ? { task: flags.task } : {}) });
console.log(`${changeId(dir)} ${id} raised. Mirror it to the PM tool with the pm-raise-blocker skill.`);
