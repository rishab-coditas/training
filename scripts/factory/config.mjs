// Reads and writes setup answers in .factory/factory.config.json, checked against the question bank.
//   npm run factory:config -- get <ID>
//   npm run factory:config -- set <ID> <value>        (a JSON object or array is stored as JSON)
//   npm run factory:config -- confirm <ID>             (a detected answer becomes answered)
//   npm run factory:config -- missing [--session <n>] [--required]
//   npm run factory:config -- show [--session <n>]
import {
  fail,
  loadConfig,
  loadQuestions,
  normaliseAnswer,
  parseAnswerText,
  parseArgs,
  saveConfig,
} from '../lib/factory.mjs';

const { positional, flags } = parseArgs();
const [cmd, id, ...rest] = positional;
const bank = loadQuestions();
const byId = new Map(bank.questions.map((q) => [q.id, q]));
const config = loadConfig();
const today = new Date().toISOString().slice(0, 10);
const show = (v) => (typeof v === 'string' ? v : JSON.stringify(v));
const question = () => byId.get(id) ?? fail(`Unknown question "${id}".`);
const inSession = (q) => !flags.session || String(q.session) === String(flags.session);

switch (cmd) {
  case 'get': {
    const a = config.answers[question().id];
    console.log(a ? `${show(a.value)}   (${a.source}${a.evidence ? `: ${a.evidence}` : ''})` : 'unanswered');
    break;
  }
  case 'set': {
    const q = question();
    const raw = rest.join(' ');
    if (!raw) fail(`Usage: factory:config -- set ${q.id} <value>`);
    let value;
    try {
      value = normaliseAnswer(q, parseAnswerText(raw));
    } catch (e) {
      fail(e.message);
    }
    config.answers[q.id] = { value, source: 'answered', at: today };
    saveConfig(config);
    console.log(`${q.id} = ${show(value)}`);
    break;
  }
  case 'confirm': {
    const q = question();
    const a = config.answers[q.id];
    if (!a) fail(`${q.id} has no answer to confirm.`);
    config.answers[q.id] = { value: a.value, source: 'answered', at: today };
    saveConfig(config);
    console.log(`${q.id} confirmed: ${show(a.value)}`);
    break;
  }
  case 'missing': {
    const open = bank.questions.filter(
      (q) =>
        inSession(q) &&
        (!flags.required || q.required) &&
        (!config.answers[q.id] || config.answers[q.id].source === 'detected'),
    );
    for (const q of open) {
      const a = config.answers[q.id];
      const state = a ? `detected: ${show(a.value)}` : q.required ? 'required' : 'open';
      console.log(`${q.id.padEnd(8)} [${state}] ${q.ask}`);
    }
    console.log(`\n${open.length} to answer or confirm.`);
    break;
  }
  case 'show': {
    for (const q of bank.questions.filter(inSession)) {
      const a = config.answers[q.id];
      console.log(`${q.id.padEnd(8)} ${a ? `${show(a.value)}  (${a.source})` : '-'}`);
    }
    break;
  }
  default:
    fail('Usage: factory:config -- get|set|confirm|missing|show …');
}
