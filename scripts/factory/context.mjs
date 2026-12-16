// Context handoff: stop at a set share of the way to auto-compaction, write a handoff, continue in a new session.
// Claude Code hooks can't see context usage; only the status line gets it. So:
//   --statusline     status line command: shows usage; at the AI-9 threshold writes a marker for the session
//   --stop           Stop hook: once the marker exists, blocks the stop until the agent has written the handoff
//   --session-start  SessionStart hook (clear): loads the newest unused handoff after /clear. Not on startup, so an
//                    unrelated session in another terminal doesn't take it; a new terminal names the file instead.
//   --pre-compact    PreCompact hook (auto): steers the summary if compaction comes first
//   --resume         for a person: where the newest handoff is and how to continue from it
// Everything is written under .factory/local/ (git-ignored): handoffs can hold conversation detail.
// Field names follow the Claude Code docs (statusline, hooks); see docs/factory/context.md.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { answer, appendEvent, factoryDir, findChange, git, loadConfig, rel } from '../lib/factory.mjs';

const mode = process.argv[2];
const local = join(factoryDir, 'local');
const markers = join(local, 'context');
const handoffs = join(local, 'handoffs');
const used = join(handoffs, 'used');
const threshold = Number(answer(loadConfig(), 'AI-9')) || 60;
const activeChange = () => process.env.FACTORY_CHANGE ?? /F-\d{3}/.exec(git('branch', '--show-current'))?.[0];

async function stdinJson() {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  return JSON.parse(text || '{}');
}
const markerPath = (session) => join(markers, `${String(session).replace(/[^\w-]/g, '')}.json`);
const unusedHandoffs = () =>
  existsSync(handoffs)
    ? readdirSync(handoffs)
        .filter((f) => f.endsWith('.md'))
        .sort()
        .map((f) => join(handoffs, f))
    : [];

if (mode === '--statusline') {
  const s = await stdinJson();
  const w = s.context_window ?? {};
  // used_percentage is measured against the auto-compact window. Without it, measure tokens against that window
  // too: the override if set, else the model window capped at the 400K default of 1M-token models.
  const compactAt =
    Number(process.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW) || Math.min(w.context_window_size ?? 0, 400_000);
  const pct = Math.round(w.used_percentage ?? (compactAt ? ((w.total_input_tokens ?? 0) * 100) / compactAt : 0));
  const change = activeChange();
  // Back under the threshold (a manual /compact) with no handoff written yet: no handoff is owed any more.
  if (pct < threshold && s.session_id && existsSync(markerPath(s.session_id))) {
    const marker = JSON.parse(readFileSync(markerPath(s.session_id), 'utf8'));
    if (!existsSync(marker.handoff)) rmSync(markerPath(s.session_id));
  }
  if (pct >= threshold && s.session_id && !existsSync(markerPath(s.session_id))) {
    mkdirSync(markers, { recursive: true });
    mkdirSync(handoffs, { recursive: true });
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    const handoff = join(handoffs, `${stamp}-${String(s.session_id).slice(0, 8)}.md`);
    writeFileSync(markerPath(s.session_id), JSON.stringify({ percent: pct, handoff, change }) + '\n');
  }
  const parts = [`context ${pct}%${pct >= threshold ? ' · hand off now' : ` of ${threshold}% hand-off`}`];
  if (change) parts.push(change);
  console.log(parts.join(' · '));
} else if (mode === '--stop') {
  const s = await stdinJson();
  const path = s.session_id && markerPath(s.session_id);
  if (!path || !existsSync(path)) process.exit(0);
  const marker = JSON.parse(readFileSync(path, 'utf8'));
  if (existsSync(marker.handoff)) {
    if (!marker.logged) {
      const dir = marker.change && findChange(marker.change);
      if (dir) appendEvent(dir, 'session.handoff', { percent: marker.percent });
      writeFileSync(path, JSON.stringify({ ...marker, logged: true }) + '\n');
      const say = `Handoff written: ${rel(marker.handoff)}. Continue in a new session: /clear here (it loads automatically) or npm run factory:resume.`;
      console.log(JSON.stringify({ systemMessage: say }));
    }
    process.exit(0);
  }
  if (s.stop_hook_active) {
    // Already asked once this turn; don't loop. The person sees why.
    console.log(
      JSON.stringify({
        systemMessage: `Context is past ${threshold}% and no handoff was written to ${rel(marker.handoff)}.`,
      }),
    );
    process.exit(0);
  }
  console.log(
    JSON.stringify({
      decision: 'block',
      reason:
        `Context is at ${marker.percent}% of the way to auto-compaction (hand-off point ${threshold}%). ` +
        `Start no new work. Write the handoff to ${rel(marker.handoff)} from .factory/templates/handoff.md ` +
        '(the proc-handoff skill says how), then stop.',
    }),
  );
} else if (mode === '--session-start') {
  const [latest] = unusedHandoffs().reverse();
  if (!latest) process.exit(0);
  mkdirSync(used, { recursive: true });
  const text = readFileSync(latest, 'utf8');
  renameSync(latest, join(used, latest.split('/').pop()));
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: `An earlier session handed off this work (${rel(latest)}). Continue from its "Next step"; check "Don't redo" first.\n\n${text}`,
      },
    }),
  );
} else if (mode === '--pre-compact') {
  const change = activeChange();
  console.log(
    [
      'Keep in the summary: the active change' + (change ? ` (${change})` : '') + ' and task ID, the exact next step,',
      'files changed but not committed, failing checks with the command that shows them, decisions waiting on a person,',
      'and approaches that failed. Drop file listings, exploration and errors already fixed.',
    ].join(' '),
  );
} else if (mode === '--resume') {
  const [latest] = unusedHandoffs().reverse();
  if (!latest) {
    console.log('No unused handoff in .factory/local/handoffs/.');
    process.exit(0);
  }
  console.log(`Newest handoff: ${rel(latest)}\n`);
  console.log('Continue from it:');
  console.log('  Claude Code, same terminal:  /clear   (the SessionStart hook loads it)');
  console.log(`  Claude Code, new terminal:   claude "Continue from the handoff ${rel(latest)}"`);
  console.log(`  Codex or Cursor:             open a new chat and say: Continue from the handoff ${rel(latest)}`);
} else {
  console.error('Usage: node scripts/factory/context.mjs --statusline|--stop|--session-start|--pre-compact|--resume');
  process.exit(1);
}
