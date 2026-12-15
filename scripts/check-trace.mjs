#!/usr/bin/env node
// Spec ↔ test traceability check (`npm run check:trace`, also part of `npm run lint`).
//
// For every module with a spec/requirements.md, each requirement (`- **R<n>` or `### R<n>`) must
// either be named in a test title in that module's tests/ folder (describe/it/test, e.g.
// `describe('R4 decideCardRequest', …)`), or say on its own line why it has no test:
// `_Untested: <reason>._`. Fails when a requirement has neither, or a test names one that doesn't exist.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const moduleRoots = ['server/src/modules', 'client/src/modules'];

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
    for (const id of named) {
      if (!reqs.has(id)) {
        console.error(`${where}: a test names ${id}, which is not in the spec`);
        problems++;
      }
    }
  }
}

if (problems) {
  console.error(`\ncheck:trace failed: ${problems} problem(s).`);
  process.exit(1);
}
console.log(`check:trace ok: ${total} requirements, ${total - untested} named by tests, ${untested} marked untested.`);
