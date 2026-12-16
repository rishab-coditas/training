// The per-change audit logs are append-only: every line must be valid, and a log that exists on the
// base branch must still start with exactly the lines it had there.
//   npm run factory:audit-check [-- --base <ref>]     (default base: origin/<trunk>, setup answer GIT-2)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { git, gitPolicy, listChanges, parseArgs, rel } from '../lib/factory.mjs';

const { flags } = parseArgs();
const base = typeof flags.base === 'string' ? flags.base : `origin/${gitPolicy().trunk}`;
const haveBase = Boolean(git('rev-parse', '--verify', '--quiet', `${base}^{commit}`));
const problems = [];
let logs = 0;

for (const dir of listChanges({ archived: true })) {
  const path = join(dir, 'audit', 'events.jsonl');
  if (!existsSync(path)) continue;
  logs++;
  const now = readFileSync(path, 'utf8');
  now
    .split('\n')
    .filter(Boolean)
    .forEach((line, i) => {
      try {
        const e = JSON.parse(line);
        if (!e.ts || !e.event || !e.change || !e.actor) throw new Error('missing ts, event, change or actor');
      } catch (err) {
        problems.push(`${rel(path)}:${i + 1}: ${err.message}`);
      }
    });
  if (!haveBase) continue;
  // The folder may have moved to archive/ since the base, so look the log up by its change ID.
  const id = dir.split('/').pop();
  const candidates = [`changes/${id}/audit/events.jsonl`, `changes/archive/${id}/audit/events.jsonl`];
  const before = candidates.map((p) => git('show', `${base}:${p}`)).find(Boolean);
  if (before && !now.startsWith(before.endsWith('\n') ? before : `${before}\n`)) {
    problems.push(`${rel(path)}: lines that exist on ${base} were changed or removed`);
  }
}
if (!haveBase) console.log(`note: ${base} not found; only line format was checked.`);

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`factory:audit-check ok: ${logs} audit logs${haveBase ? ` checked against ${base}` : ''}.`);
