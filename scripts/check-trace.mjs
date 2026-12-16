#!/usr/bin/env node
// Spec ↔ test traceability check (`npm run check:trace`, also part of `npm run lint`).
//
// For every module with a spec/requirements.md, each requirement (`- **R<n>` or `### R<n>`) must
// either be named in a test title in that module's tests/ folder (describe/it/test, e.g.
// `describe('R4 decideCardRequest', …)`), or say on its own line why it has no test:
// `_Untested: <reason>._`. Fails when a requirement has neither, or a test names one that doesn't exist.
// When setup answer ENG-11 is `ratchet`, a module may not gain `_Untested_` notes beyond .factory/baseline.json.
// Setup answer ENG-10 = advisory reports problems without failing.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const moduleRoots = ['server/src/modules', 'client/src/modules'];
const readJson = (p) => (existsSync(join(root, p)) ? JSON.parse(readFileSync(join(root, p), 'utf8')) : null);
const answers = readJson('.factory/factory.config.json')?.answers ?? {};
const advisory = answers['ENG-10']?.value === 'advisory';
const baseline = answers['ENG-11']?.value === 'ratchet' ? readJson('.factory/baseline.json')?.untested : undefined;

const REQ_RE = /^(?:- \*\*|#{2,4} )R(\d+)\b(.*)$/;
const UNTESTED_RE = /_Untested: [^_]+\._/;
// The title string of a describe/it/test call (also .each, .skip, .only).
const TITLE_RE = /\b(?:describe|it|test)(?:\.\w+)*(?:\([^)]*\))?\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;

let problems = 0;
let total = 0;
let untested = 0;

for (const base of moduleRoots) {
  for (const mod of readdirSync(join(root, base))) {
    const dir = join(root, base, mod);
    const specPath = join(dir, 'spec', 'requirements.md');
    if (!existsSync(specPath)) continue;

    const reqs = new Map(); // id → { untested }
    for (const line of readFileSync(specPath, 'utf8').split('\n')) {
      if (/^## Known gaps/.test(line)) break; // bullets there refer back to requirements, they aren't new ones
      const m = REQ_RE.exec(line);
      if (m && !reqs.has(`R${m[1]}`)) reqs.set(`R${m[1]}`, { untested: UNTESTED_RE.test(m[2]) });
    }

    const named = new Set();
    const testsDir = join(dir, 'tests');
    if (existsSync(testsDir)) {
      for (const f of readdirSync(testsDir).filter((f) => /\.test\.tsx?$/.test(f))) {
        const src = readFileSync(join(testsDir, f), 'utf8');
        for (const t of src.matchAll(TITLE_RE)) for (const id of t[2].matchAll(/\bR(\d+)\b/g)) named.add(`R${id[1]}`);
      }
    }

    const where = relative(root, dir);
    for (const [id, { untested: u }] of reqs) {
      total++;
      if (u) untested++;
      if (!named.has(id) && !u) {
        console.error(`${where}: ${id} has no test naming it and no "_Untested: …._" note`);
        problems++;
      }
      if (named.has(id) && u) {
        console.error(`${where}: ${id} is marked untested but a test names it; drop the note`);
        problems++;
      }
    }
    const moduleUntested = [...reqs.values()].filter((r) => r.untested).length;
    const key = `${base.split('/')[0]}/${mod}`;
    if (baseline && moduleUntested > (baseline[key] ?? 0)) {
      console.error(
        `${where}: ${moduleUntested} untested requirements, baseline allows ${baseline[key] ?? 0}; add tests, or raise it in a reviewed change (npm run factory:baseline)`,
      );
      problems++;
    }
    for (const id of named) {
      if (!reqs.has(id)) {
        console.error(`${where}: a test names ${id}, which is not in the spec`);
        problems++;
      }
    }
  }
}

if (problems) {
  console.error(
    `\ncheck:trace ${advisory ? 'found' : 'failed'}: ${problems} problem(s)${advisory ? ' (advisory: ENG-10)' : ''}.`,
  );
  if (!advisory) process.exit(1);
}
console.log(`check:trace ok: ${total} requirements, ${total - untested} named by tests, ${untested} marked untested.`);
