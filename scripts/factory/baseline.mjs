// Records today's untested requirements per module as the ratchet baseline (.factory/baseline.json).
// When setup answer ENG-11 is `ratchet`, check:trace then fails if any module gains an `_Untested_` note.
//   npm run factory:baseline
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { factoryDir, root, writeJson } from '../lib/factory.mjs';

const untested = {};
for (const base of ['server/src/modules', 'client/src/modules']) {
  for (const mod of readdirSync(join(root, base))) {
    const spec = join(root, base, mod, 'spec', 'requirements.md');
    if (!existsSync(spec)) continue;
    const text = readFileSync(spec, 'utf8').split(/^## Known gaps/m)[0];
    untested[`${base.split('/')[0]}/${mod}`] = (text.match(/_Untested:/g) ?? []).length;
  }
}
const total = Object.values(untested).reduce((a, b) => a + b, 0);
writeJson(join(factoryDir, 'baseline.json'), { untested });
console.log(`Baseline: ${total} untested requirements across ${Object.keys(untested).length} modules.`);
