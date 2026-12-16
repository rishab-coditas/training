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
else if (has('bitbucket-pipelines.yml')) detect('DEL-1', 'Bitbucket Pipelines', 'bitbucket-pipelines.yml');
else if (has('azure-pipelines.yml')) detect('DEL-1', 'Azure Pipelines', 'azure-pipelines.yml');
else if (has('Jenkinsfile')) detect('DEL-1', 'Jenkins', 'Jenkinsfile');
const compose = files.find((f) => /(^|\/)(docker-)?compose\.ya?ml$/.test(f));
const composeText = compose ? read(compose) : '';
const yamlFiles = files.filter((f) => /\.ya?ml$/.test(f));
const workflows = files
  .filter((f) => f.startsWith('.github/workflows/'))
  .map(read)
  .join('\n');
const tf = files
  .filter((f) => f.endsWith('.tf'))
  .map(read)
  .join('\n');
const cfn = yamlFiles.find((f) => /AWSTemplateFormatVersion|AWS::Serverless/.test(read(f)));

// Cloud providers: only from positive evidence. No cloud files is not proof of on-prem.
const providers = [
  [
    'AWS',
    /provider\s+"aws"/.test(tf) ||
      has('cdk.json') ||
      Boolean(cfn) ||
      any('aws-sdk').length ||
      [...deps].some((d) => d.startsWith('@aws-sdk/')),
  ],
  [
    'Azure',
    /provider\s+"azurerm"/.test(tf) ||
      files.some((f) => f.endsWith('.bicep')) ||
      [...deps].some((d) => d.startsWith('@azure/')),
  ],
  [
    'GCP',
    /provider\s+"google"/.test(tf) || has('cloudbuild.yaml') || [...deps].some((d) => d.startsWith('@google-cloud/')),
  ],
]
  .filter(([, hit]) => hit)
  .map(([name]) => name);
if (providers.length) detect('DEL-8', providers, 'Terraform providers, cloud IaC files or cloud SDK dependencies');

if (has('serverless.yml') || /AWS::Serverless/.test(cfn ? read(cfn) : '')) {
  detect(
    'DEL-3',
    'serverless functions (Lambda, Azure Functions, Cloud Functions)',
    'serverless.yml or a SAM template',
  );
} else if (yamlFiles.some((f) => /^kind:\s*Deployment\b/m.test(read(f)))) {
  detect('DEL-3', 'Kubernetes (EKS, AKS, GKE or on-prem)', 'Kubernetes Deployment manifests');
} else if (has('apprunner.yaml') || /^runtime:/m.test(read('app.yaml'))) {
  detect(
    'DEL-3',
    'PaaS (App Runner, App Service, App Engine, Elastic Beanstalk)',
    'apprunner.yaml or App Engine app.yaml',
  );
}

if (tf) detect('DEL-4', 'Terraform or OpenTofu', '*.tf files');
else if (has('cdk.json') || cfn) detect('DEL-4', 'CloudFormation or AWS CDK', has('cdk.json') ? 'cdk.json' : cfn);
else if (files.some((f) => f.endsWith('.bicep'))) detect('DEL-4', 'Bicep', '*.bicep files');
else if (has('Pulumi.yaml')) detect('DEL-4', 'Pulumi', 'Pulumi.yaml');

if (files.some((f) => f.endsWith('Chart.yaml'))) detect('DEL-11', 'Helm', 'Chart.yaml');
else if (files.some((f) => f.endsWith('kustomization.yaml'))) detect('DEL-11', 'Kustomize', 'kustomization.yaml');
else if (compose) detect('DEL-11', 'Compose', compose);

const frontPaas = ['vercel.json', 'netlify.toml', 'amplify.yml', 'staticwebapp.config.json'].find(has);
if (frontPaas) detect('DEL-9', 'front-end PaaS (Vercel, Netlify, Amplify, Static Web Apps)', frontPaas);
else if (/^\s{2}(client|web|frontend):/m.test(composeText) && /nginx|traefik|caddy|haproxy/.test(composeText)) {
  detect('DEL-9', 'behind the same proxy as the API', `front-end service and a proxy in ${compose}`);
}

const managedSdk = [
  ['object storage', ['@aws-sdk/client-s3', '@azure/storage-blob', '@google-cloud/storage']],
  ['queue', ['@aws-sdk/client-sqs', '@aws-sdk/client-sns', '@azure/service-bus', '@google-cloud/pubsub']],
  ['email', ['@aws-sdk/client-ses', '@aws-sdk/client-sesv2', '@azure/communication-email']],
]
  .filter(([, names]) => any(...names).length)
  .map(([service]) => service);
if (managedSdk.length) detect('DEL-10', managedSdk, 'cloud SDK dependencies');

const runsOn = [...workflows.matchAll(/runs-on:\s*\[?\s*([\w-]+)/g)].map((m) => m[1]);
if (runsOn.length && runsOn.every((r) => /^(ubuntu|windows|macos)-/.test(r))) {
  detect('DEL-12', 'hosted runners', `runs-on: ${[...new Set(runsOn)].join(', ')}`);
}

const images = `${composeText}\n${workflows}`;
const registries = [
  ['GitHub Container Registry', /ghcr\.io\//],
  ['AWS ECR', /\.dkr\.ecr\./],
  ['Azure ACR', /\.azurecr\.io/],
  ['GCP Artifact Registry', /-docker\.pkg\.dev|gcr\.io\//],
].find(([, re]) => re.test(images));
if (registries) detect('DEL-13', registries[0], 'image names in Compose or workflows');
else if (/^\s+build:/m.test(composeText) && !/docker\s+push|push:\s*true/.test(workflows)) {
  detect('DEL-13', 'none: images built on the host', `${compose} builds images; no workflow pushes one`);
}

if (/role-to-assume|workload_identity_provider/.test(workflows)) {
  detect('SEC-4', 'OIDC federation', 'cloud login step without a stored key');
} else if (/aws-access-key-id|credentials_json|creds:/.test(workflows)) {
  detect('SEC-4', 'long-lived keys in the CI secret store', 'cloud login step with a stored key');
}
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

// GIT: what the trunk's history shows
const originHead = git('symbolic-ref', '--short', 'refs/remotes/origin/HEAD').replace(/^origin\//, '');
const trunk = originHead || (git('rev-parse', '--verify', '--quiet', 'origin/main') ? 'main' : '');
if (trunk) detect('GIT-2', trunk, originHead ? 'origin/HEAD' : 'origin/main exists');
const trunkRef = trunk ? `origin/${trunk}` : 'HEAD';
const history = git('log', '--first-parent', '-n', '100', '--format=%P%x1f%s', trunkRef)
  .split('\n')
  .filter(Boolean)
  .map((l) => l.split('\x1f'))
  .map(([parents, subject]) => ({ merge: parents.split(' ').length > 1, subject }));
const prMerges = history.filter((c) => c.merge && /^Merge (pull request|branch)/.test(c.subject)).length;
const squashed = history.filter((c) => !c.merge && /\(#\d+\)$/.test(c.subject)).length;
if (git('rev-parse', '--verify', '--quiet', 'origin/develop'))
  detect('GIT-1', 'GitFlow: develop and release branches', 'origin/develop exists');
else if (history.length >= 10 && !prMerges && !squashed) {
  detect(
    'GIT-1',
    'trunk: commit straight to the trunk',
    `no merge commits or (#n) suffixes in the last ${history.length} trunk commits`,
  );
}
if (prMerges > squashed)
  detect('GIT-7', 'merge commit', `${prMerges} merge commits in the last ${history.length} trunk commits`);
else if (squashed) detect('GIT-7', 'squash', `${squashed} of the last ${history.length} trunk subjects end in (#n)`);

const recent = git('log', '--no-merges', '-n', '50', '--format=%s%x1f%b%x1e', trunkRef)
  .split('\x1e')
  .map((e) => e.trim())
  .filter(Boolean)
  .map((e) => e.split('\x1f'));
const share = (test) => recent.filter(test).length / (recent.length || 1);
const commitlint = files.find((f) => /^(commitlint\.config\.|\.commitlintrc)/.test(f.split('/').pop()));
const conventional = share(([s]) =>
  /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]+\))?!?: /.test(s),
);
if (recent.length >= 10) {
  if (commitlint || conventional >= 0.8) {
    detect(
      'GIT-4',
      'Conventional Commits',
      commitlint ?? `${Math.round(conventional * 100)}% of the last ${recent.length} subjects`,
    );
  } else if (share(([s]) => /^[A-Z]/.test(s) && !/\.$/.test(s)) >= 0.8) {
    detect('GIT-4', 'imperative', `capitalised, no full stop in at least 80% of the last ${recent.length} subjects`);
  }
  const longest = Math.max(...recent.map(([s]) => s.length));
  if (longest <= 72)
    detect('GIT-5', longest <= 50 ? '50' : '72', `longest of the last ${recent.length} subjects is ${longest}`);
  const trailers = share(([, b]) => /^Refs: F-\d{3}\b/m.test(b ?? ''));
  const keys = share(([s]) => /\b[A-Z][A-Z0-9]+-\d+\b/.test(s));
  if (trailers >= 0.8)
    detect('GIT-6', 'Refs: F-<nnn> trailer', `${Math.round(trailers * 100)}% of the last ${recent.length} commits`);
  else if (keys >= 0.8)
    detect('GIT-6', 'PM ticket key in the subject', `${Math.round(keys * 100)}% of the last ${recent.length} subjects`);
  else if (!trailers && !keys) detect('GIT-6', 'none', `no references in the last ${recent.length} commits`);
}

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
