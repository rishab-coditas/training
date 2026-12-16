// Checks the setup answers: required ones present, values valid, named secrets set.
// With --probe, makes the one read-only GET an integration declares as `healthcheck`.
//   npm run factory:validate [-- --probe]
import { gitPolicy, loadConfig, loadQuestions, normaliseAnswer, parseArgs } from '../lib/factory.mjs';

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
