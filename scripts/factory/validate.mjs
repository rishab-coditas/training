// Checks the setup answers: required ones present, values valid, named secrets set.
// With --probe, makes the one read-only GET an integration declares as `healthcheck`.
//   npm run factory:validate [-- --probe]
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gitPolicy, loadConfig, loadQuestions, normaliseAnswer, parseArgs, rel, root } from '../lib/factory.mjs';

const { flags } = parseArgs();
const bank = loadQuestions();
const config = loadConfig();
const problems = [];
const notes = [];

for (const q of bank.questions) {
  const a = config.answers[q.id];
  if (!a) {
    if (q.required) problems.push(`${q.id} is required and unanswered: ${q.ask}`);
    continue;
  }
  if (a.source === 'detected') notes.push(`${q.id} is detected but not confirmed`);
  try {
    normaliseAnswer(q, a.value);
  } catch (e) {
    problems.push(e.message);
  }
}
for (const id of Object.keys(config.answers)) {
  if (!bank.questions.some((q) => q.id === id))
    problems.push(`${id} is not a question in .factory/setup/questions.json`);
}

/** Every `secretEnv` named anywhere inside an answer. */
function secrets(value, out = []) {
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k === 'secretEnv' && typeof v === 'string') out.push(v);
      else secrets(v, out);
    }
  }
  return out;
}
for (const [id, a] of Object.entries(config.answers)) {
  for (const name of secrets(a.value)) {
    if (!process.env[name]) problems.push(`${id} names secret ${name}, which is not set in the environment`);
  }
}

// Answers that are valid alone but contradict each other.
const git = gitPolicy(config);
const value = (id) => config.answers[id]?.value;
if (value('GIT-5') !== undefined && !/^\d+$/.test(String(value('GIT-5'))))
  problems.push('GIT-5 must be a number of characters');
if (git.pattern && !git.pattern.includes('F-<nnn>')) {
  problems.push('GIT-3 must contain F-<nnn>: the session hook finds the active change from the branch name');
}
if (git.direct) {
  if (value('TEAM-2')?.merge)
    problems.push('GIT-1 commits straight to the trunk, so the TEAM-2 merge owner never reviews anything');
  if (String(value('AI-4') ?? '').startsWith('B'))
    problems.push('GIT-1 has no branches, but AI-4 B lets agents push `agent/*` branches');
  if (git.pushWhen && git.pushWhen !== 'never: a person pushes')
    problems.push('GIT-1 and GIT-9 together let agents push straight to the trunk');
  if (git.commitWhen === 'after each passing step')
    problems.push('GIT-1 puts every commit on the trunk, so GIT-8 step commits land there');
  if (git.reachTrunk?.startsWith('the whole change'))
    problems.push('GIT-1 puts every commit on the trunk, so GIT-10 cannot hold work back');
}
if (git.commitWhen === 'after each passing step' && ['merge commit', 'rebase'].includes(git.merge)) {
  problems.push('GIT-8 makes a commit per step and GIT-7 keeps every commit: the steps land on the trunk');
}

// DevOps answers that contradict each other or the repository.
const clouds = (value('DEL-8') ?? []).filter((c) => c !== 'none: on-prem only');
const onPremOnly =
  (value('DEL-8') ?? []).includes('none: on-prem only') ||
  (/on-prem/i.test(String(value('ORG-5') ?? '')) && !/hybrid|cloud/i.test(String(value('ORG-5') ?? '')));
const managed = (value('DEL-10') ?? []).filter((m) => m !== 'none');
if (onPremOnly && clouds.length) problems.push(`on-prem only (DEL-8 or ORG-5), yet DEL-8 names ${clouds.join(', ')}`);
if (onPremOnly && managed.length) problems.push(`on-prem only, yet DEL-10 uses managed ${managed.join(', ')}`);
const needsCloud = {
  'CloudFormation or AWS CDK': 'AWS',
  Bicep: 'Azure',
  'AWS ECR': 'AWS',
  'Azure ACR': 'Azure',
  'GCP Artifact Registry': 'GCP',
};
for (const id of ['DEL-4', 'DEL-13']) {
  const cloud = needsCloud[value(id)];
  if (cloud && !clouds.includes(cloud)) problems.push(`${id} ${value(id)} needs ${cloud} in DEL-8`);
}
const ciNeedsHost = { 'GitHub Actions': 'GitHub', 'GitLab CI': 'GitLab', 'Bitbucket Pipelines': 'Bitbucket' };
if (ciNeedsHost[value('DEL-1')] && value('ENG-1') && ciNeedsHost[value('DEL-1')] !== value('ENG-1')) {
  problems.push(`DEL-1 ${value('DEL-1')} runs only on ${ciNeedsHost[value('DEL-1')]}, but ENG-1 is ${value('ENG-1')}`);
}
if (value('DEL-12') === 'hosted runners' && (value('DEL-3') === 'on-prem VM' || onPremOnly)) {
  problems.push(
    'DEL-12 hosted runners cannot reach an on-prem target on a private network: deploy jobs need a self-hosted runner',
  );
}
if (value('SEC-4') === 'not needed: no cloud' && clouds.length)
  problems.push(`SEC-4 says no cloud, but DEL-8 names ${clouds.join(', ')}`);
if (String(value('DEL-9') ?? '').startsWith('static files')) {
  const standalone = ['client', 'web', 'frontend', '.']
    .flatMap((d) => ['js', 'mjs', 'ts'].map((ext) => join(root, d, `next.config.${ext}`)))
    .find((f) => existsSync(f) && /output:\s*['"]standalone['"]/.test(readFileSync(f, 'utf8')));
  if (standalone)
    problems.push(`DEL-9 serves static files, but ${rel(standalone)} builds a server (output: 'standalone')`);
}
if (clouds.length && (value('DEL-2') ?? []).length > 1 && value('DEL-4') === 'none') {
  notes.push('DEL-4: several cloud environments without infrastructure as code drift apart');
}
if (value('SEC-4') === 'long-lived keys in the CI secret store')
  notes.push('SEC-4: OIDC federation avoids storing cloud keys in CI');
if (
  ['blue-green', 'canary'].includes(value('DEL-14')) &&
  value('DEL-3') === 'on-prem VM' &&
  value('DEL-11') === 'Compose'
) {
  notes.push(`DEL-14 ${value('DEL-14')} on one Compose VM needs two copies of the stack and a proxy switch`);
}

if (flags.probe) {
  for (const [id, a] of Object.entries(config.answers)) {
    const v = a.value;
    if (!v || typeof v !== 'object' || !v.healthcheck || !v.baseUrl) continue;
    const url = new URL(v.healthcheck, v.baseUrl);
    const headers = { ...(v.headers ?? {}) };
    if (v.auth?.header && v.auth?.secretEnv) headers[v.auth.header] = process.env[v.auth.secretEnv] ?? '';
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
      if (res.ok) notes.push(`${id} healthcheck ${url.pathname}: ${res.status}`);
      else problems.push(`${id} healthcheck ${url.pathname} returned ${res.status}`);
    } catch (e) {
      problems.push(`${id} healthcheck ${url.pathname} failed: ${e.message}`);
    }
  }
}

const answered = Object.keys(config.answers).length;
for (const n of notes) console.log(`note: ${n}`);
for (const p of problems) console.error(`problem: ${p}`);
console.log(`\n${answered} of ${bank.questions.length} questions answered; ${problems.length} problems.`);
process.exit(problems.length ? 1 : 0);
