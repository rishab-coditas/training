// Creates changes/F-<nnn>-<slug>/ with its ticket. The tier's files are added by factory:triage.
//   npm run new:change -- <slug> --lane <feature|bug|ops|refactor|security-patch|poc> [--title "…"] [--ticket <url>]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { appendEvent, archiveDir, changesDir, factoryDir, fail, loadLayout, parseArgs } from '../lib/factory.mjs';

const { positional, flags } = parseArgs();
const slug = positional[0];
const layout = loadLayout();
const lanes = Object.keys(layout.lanes);
if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  fail(`Usage: npm run new:change -- <slug> --lane <${lanes.join('|')}>   (slug: lowercase words joined by hyphens)`);
}
if (!lanes.includes(flags.lane)) fail(`--lane must be one of: ${lanes.join(', ')}`);

const used = [changesDir, archiveDir]
  .filter(existsSync)
  .flatMap((d) => readdirSync(d))
  .map((name) => /^F-(\d{3})-/.exec(name))
  .filter(Boolean)
  .map((m) => Number(m[1]));
const id = String(Math.max(0, ...used) + 1).padStart(3, '0');
const dir = join(changesDir, `F-${id}-${slug}`);

const ticket = readFileSync(join(factoryDir, 'templates', 'ticket.md'), 'utf8')
  .replaceAll('<nnn>', id)
  .replace('<title>', typeof flags.title === 'string' ? flags.title : slug.replaceAll('-', ' '))
  .replace('<lane>', flags.lane)
  .replace('<link>', typeof flags.ticket === 'string' ? flags.ticket : 'none yet');

mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'ticket.md'), ticket);
appendEvent(dir, 'change.created', { lane: flags.lane, slug });
console.log(
  `Created changes/F-${id}-${slug}/ticket.md. Fill its complexity signals, then: npm run factory:triage -- F-${id}`,
);
