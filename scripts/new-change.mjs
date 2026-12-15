// Creates changes/F-<nnn>-<slug>/ from .factory/templates/.
// Usage: npm run new:change -- <slug>
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const slug = process.argv[2];
if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  console.error('Usage: npm run new:change -- <slug>   (lowercase words joined by hyphens)');
  process.exit(1);
}

const changes = join(root, 'changes');
const used = [changes, join(changes, 'archive')]
  .filter(existsSync)
  .flatMap((d) => readdirSync(d))
  .map((name) => /^F-(\d{3})-/.exec(name))
  .filter(Boolean)
  .map((m) => Number(m[1]));
const id = String(Math.max(0, ...used) + 1).padStart(3, '0');
const dir = join(changes, `F-${id}-${slug}`);

const templates = join(root, '.factory', 'templates');
const fill = (name) => readFileSync(join(templates, name), 'utf8').replaceAll('<nnn>', id);

mkdirSync(join(dir, 'delta'), { recursive: true });
mkdirSync(join(dir, 'ux'), { recursive: true });
for (const name of ['proposal.md', 'design.md', 'tasks.md', 'test-plan.md', 'release.md']) {
  writeFileSync(join(dir, name), fill(name));
}
writeFileSync(join(dir, 'delta', 'README.md'), 'One file per module touched, from `.factory/templates/delta.md`.\n');
writeFileSync(join(dir, 'ux', 'README.md'), 'Flows, wireframes and copy for new or changed screens.\n');
console.log(`Created changes/F-${id}-${slug}/`);
