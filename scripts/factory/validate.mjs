// Checks the setup answers: required ones present, values valid, named secrets set.
// With --probe, makes the one read-only GET an integration declares as `healthcheck`.
//   npm run factory:validate [-- --probe]
import { loadConfig, loadQuestions, normaliseAnswer, parseArgs } from '../lib/factory.mjs';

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
