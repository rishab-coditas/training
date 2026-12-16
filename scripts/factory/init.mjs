// The setup interview at a terminal: scans the repository, then asks each open question by session.
//   npm run factory:init [-- --session <n>]
// Enter keeps the detected answer or the default; "-" skips. Without a terminal it lists what is open;
// agents then answer with factory:config.
import { execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { join } from 'node:path';
import {
  loadConfig,
  loadQuestions,
  normaliseAnswer,
  parseAnswerText,
  parseArgs,
  root,
  saveConfig,
} from '../lib/factory.mjs';

const { flags } = parseArgs();
const run = (script, args = []) =>
  execFileSync(process.execPath, [join(root, 'scripts', 'factory', script), ...args], { stdio: 'inherit' });

run('scan.mjs');
if (!process.stdin.isTTY) {
  console.log(
    '\nNo terminal: listing open questions instead. Answer with npm run factory:config -- set <ID> <value>.\n',
  );
  run('config.mjs', ['missing', ...(flags.session ? ['--session', flags.session] : [])]);
  process.exit(0);
}

const bank = loadQuestions();
const config = loadConfig();
const today = new Date().toISOString().slice(0, 10);
const rl = createInterface({ input: process.stdin, terminal: false });
const lines = rl[Symbol.asyncIterator](); // buffers lines typed ahead of a prompt
let ended = false;
async function ask() {
  process.stdout.write('  > ');
  const next = await lines.next();
  if (next.done) ended = true;
  return next.done ? '-' : next.value.trim();
}
const show = (v) => (typeof v === 'string' ? v : JSON.stringify(v));

sessions: for (const [n, who] of Object.entries(bank.sessions)) {
  if (flags.session && String(flags.session) !== n) continue;
  const open = bank.questions.filter((q) => q.session === Number(n) && config.answers[q.id]?.source !== 'answered');
  if (!open.length) continue;
  console.log(`\n=== Session ${n}: ${who} (${open.length} questions) ===`);
  for (const q of open) {
    if (ended) break sessions;
    const detected = config.answers[q.id];
    // A default is offered on Enter only when it is a valid answer; prose defaults are guidance.
    const usable = (v) => {
      try {
        normaliseAnswer(q, v);
        return true;
      } catch {
        return false;
      }
    };
    const fallback = detected ? detected.value : q.default !== undefined && usable(q.default) ? q.default : undefined;
    console.log(`\n${q.id}${q.required ? ' (required)' : ''}: ${q.ask}`);
    if (q.options)
      console.log(`  options: ${q.options.join(' | ')}${q.type === 'multi' ? '   (comma-separated, or "all")' : ''}`);
    else if (q.hint) console.log(`  answer: ${q.hint}`);
    if (detected) console.log(`  detected: ${show(detected.value)} (${detected.evidence})`);
    else if (q.default) console.log(`  default: ${q.default}`);
    for (;;) {
      const text = await ask();
      if (text === '-') break;
      const raw = text || fallback;
      if (raw === undefined) {
        if (!q.required) break;
        console.log('  required: give an answer, or "-" to leave it for later');
        continue;
      }
      try {
        config.answers[q.id] = {
          value: normaliseAnswer(q, typeof raw === 'string' ? parseAnswerText(raw) : raw),
          source: 'answered',
          at: today,
        };
        saveConfig(config);
        break;
      } catch (e) {
        console.log(`  ${e.message}`);
      }
    }
  }
}
rl.close();
console.log(
  '\nSaved to .factory/factory.config.json. Next: npm run factory:validate, then npm run factory:gen -- --preview.',
);
