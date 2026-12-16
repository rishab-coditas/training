// Detects setup answers from the repository and records them as `detected`.
// Answers a person already gave are never overwritten.
//   npm run factory:scan [-- --dry-run]
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { git, loadConfig, loadQuestions, normaliseAnswer, parseArgs, root, saveConfig } from '../lib/factory.mjs';

const { flags } = parseArgs();
const has = (p) => existsSync(join(root, p));
const read = (p) => (has(p) ? readFileSync(join(root, p), 'utf8') : '');
const IGNORE = new Set(['node_modules', '.git', '.next', 'dist', 'coverage', 'generated']);

function walk(dir = '', depth = 4, out = []) {
  if (depth < 0) return out;
  for (const name of readdirSync(join(root, dir))) {
    if (IGNORE.has(name)) continue;
    const p = dir ? `${dir}/${name}` : name;
    if (statSync(join(root, p)).isDirectory()) walk(p, depth - 1, out);
    else out.push(p);
  }
  return out;
}

const files = walk();
const pkg = has('package.json') ? JSON.parse(read('package.json')) : {};
const workspaces = Array.isArray(pkg.workspaces) ? pkg.workspaces : (pkg.workspaces?.packages ?? []);
const pkgFiles = ['package.json', ...workspaces.map((w) => `${w}/package.json`)].filter(has);
const deps = new Set(
  pkgFiles.flatMap((f) => {
    const p = JSON.parse(read(f));
    return Object.keys({ ...p.dependencies, ...p.devDependencies });
  }),
);
const any = (...names) => names.filter((n) => deps.has(n));

const found = {};
const detect = (id, value, evidence) => {
  if (value !== undefined && value !== '' && !(Array.isArray(value) && !value.length)) found[id] = { value, evidence };
};

// ORG
const heading = /^# (.+)$/m.exec(read('README.md'))?.[1];
if (heading)
  detect('ORG-1', [heading, pkg.description].filter(Boolean).join(': '), 'README heading, package.json description');
const sourceFiles = files.filter((f) => /\.(ts|tsx|js|mjs|py|go|java|cs|rb)$/.test(f) && !f.startsWith('scripts/'));
detect('ORG-6', sourceFiles.length ? 'brownfield' : 'greenfield', `${sourceFiles.length} source files`);

// ENG
const remote = git('remote', 'get-url', 'origin');
const host = [
  ['github.com', 'GitHub'],
  ['gitlab', 'GitLab'],
  ['bitbucket', 'Bitbucket'],
  ['dev.azure.com', 'Azure Repos'],
].find(([needle]) => remote.includes(needle));
if (host) detect('ENG-1', host[1], `git remote host ${host[0]}`);
if (workspaces.length || has('pnpm-workspace.yaml')) {
  detect('ENG-2', 'monorepo with workspaces', `workspaces: ${workspaces.join(', ') || 'pnpm-workspace.yaml'}`);
}
const stack = [
  ['front end', any('next', 'react', 'vue', 'svelte', '@angular/core')],
  ['API', any('express', 'fastify', '@nestjs/core', 'koa', 'hono')],
  ['database', any('prisma', '@prisma/client', 'typeorm', 'drizzle-orm', 'pg', 'mongoose')],
  ['jobs', any('pg-boss', 'bullmq', 'agenda')],
  ['validation', any('zod', 'yup', 'joi')],
].filter(([, list]) => list.length);
const runtime = read('.nvmrc').trim() || read('.node-version').trim();
if (stack.length) {
  const text = stack.map(([tier, list]) => `${tier}: ${list.join(', ')}`).join('; ');
  detect('ENG-3', runtime ? `${text}; Node ${runtime}` : text, 'dependencies in workspace package.json files');
}
const moduleDirs = [...new Set(files.map((f) => /^(.+\/src\/modules)\/[^/]+\//.exec(f)?.[1]).filter(Boolean))];
if (moduleDirs.length) detect('ENG-4', moduleDirs.map((d) => `${d}/*`).join(', '), 'folders under src/modules');
const manager = [
  ['package-lock.json', 'npm'],
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
].find(([f]) => has(f));
if (manager) {
  const versionFile = ['.nvmrc', '.node-version', '.tool-versions'].find(has);
  detect(
    'ENG-5',
    versionFile ? `${manager[1]}; ${versionFile}` : manager[1],
    `${manager[0]}${versionFile ? `, ${versionFile}` : ''}`,
  );
}
const contract = files.find((f) => /(^|\/)api\.ts$/.test(f) && read(f).includes('z.object'));
const openapi = files.find((f) => /openapi\.(ya?ml|json)$/.test(f));
if (contract) detect('ENG-6', `REST + zod; ${contract}`, 'zod schemas in an api.ts');
else if (openapi) detect('ENG-6', `OpenAPI; ${openapi}`, openapi);
const testTools = [
  ['Vitest', 'vitest'],
  ['Jest', 'jest'],
  ['Playwright', '@playwright/test'],
  ['Cypress', 'cypress'],
  ['supertest', 'supertest'],
  ['React Testing Library', '@testing-library/react'],
].filter(([, d]) => deps.has(d));
if (testTools.length) detect('ENG-7', testTools.map(([n]) => n).join(', '), 'test dependencies');
const thresholds = files
  .filter((f) => /vitest\.config\.|jest\.config\./.test(f))
  .flatMap((f) =>
    /thresholds\s*:\s*\{([^}]*)\}/.exec(read(f))
      ? [`${f}: ${/thresholds\s*:\s*\{([^}]*)\}/.exec(read(f))[1].replace(/\s+/g, ' ').trim()}`]
      : [],
  );
if (thresholds.length) detect('ENG-8', thresholds.join('; '), 'coverage thresholds in test config');

// DEL
if (has('.github/workflows')) detect('DEL-1', 'GitHub Actions', '.github/workflows');
else if (has('.gitlab-ci.yml')) detect('DEL-1', 'GitLab CI', '.gitlab-ci.yml');
else if (has('azure-pipelines.yml')) detect('DEL-1', 'Azure Pipelines', 'azure-pipelines.yml');
else if (has('Jenkinsfile')) detect('DEL-1', 'Jenkins', 'Jenkinsfile');
const compose = files.find((f) => /(^|\/)(docker-)?compose\.ya?ml$/.test(f));
if (files.some((f) => f.endsWith('.tf'))) detect('DEL-4', 'Terraform', '*.tf files');
else if (files.some((f) => f.endsWith('Chart.yaml'))) detect('DEL-4', 'Helm', 'Chart.yaml');
else if (compose) detect('DEL-4', 'Compose', compose);
if (compose) detect('DEL-3', 'Compose', compose);
const logging = any('pino', 'winston', 'bunyan', '@opentelemetry/api', 'prom-client');
if (logging.length) detect('DEL-6', logging.join(', '), 'logging and metrics dependencies');

// INT, AI, SEC
if (has('docs')) detect('INT-8', 'repository', 'docs/ folder');
const tools = [
  ['Claude Code', ['CLAUDE.md', '.claude']],
  ['Codex', ['AGENTS.md', '.agents']],
  ['Cursor', ['.cursor', '.cursorrules']],
]
  .filter(([, paths]) => paths.some(has))
  .map(([n]) => n);
if (tools.length) detect('AI-1', tools, 'agent instruction files');
const ci = files
  .filter((f) => f.startsWith('.github/workflows/') || f === '.gitlab-ci.yml')
  .map(read)
  .join('\n');
const scans = [
  ['SAST', /codeql|semgrep|sonar/i],
  ['dependencies', /npm audit|dependabot|snyk|osv-scanner/i],
  ['secrets', /gitleaks|trufflehog|secret-scan/i],
  ['containers', /trivy|grype/i],
]
  .filter(([, re]) => re.test(ci))
  .map(([n]) => n);
if (scans.length) detect('SEC-1', scans, 'scan steps in CI files');

const questions = new Map(loadQuestions().questions.map((q) => [q.id, q]));
const config = loadConfig();
const today = new Date().toISOString().slice(0, 10);
let added = 0;
for (const [id, { value, evidence }] of Object.entries(found)) {
  const q = questions.get(id);
  let v;
  try {
    v = normaliseAnswer(q, value);
  } catch {
    continue; // detected something the question's options don't cover; leave it to the interview
  }
  const current = config.answers[id];
  const line = `${id.padEnd(7)} ${Array.isArray(v) ? v.join(', ') : v}   (${evidence})`;
  if (current && current.source !== 'detected') {
    console.log(`kept     ${line}`);
    continue;
  }
  console.log(`detected ${line}`);
  config.answers[id] = { value: v, source: 'detected', evidence, at: today };
  added++;
}
if (flags['dry-run']) console.log(`\n${added} answers detected (dry run: nothing written).`);
else {
  saveConfig(config);
  console.log(
    `\n${added} answers detected and written to .factory/factory.config.json. Confirm them with npm run factory:init.`,
  );
}
