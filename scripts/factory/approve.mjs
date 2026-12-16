// Records a person's approval (or rejection) of a gate for a change. Refuses without an interactive
// terminal or with FACTORY_ROLE set, and the session hook blocks agents from calling it. These slow an
// agent down; they don't stop a determined one. The CODEOWNERS review of the pull request is the control.
//   npm run factory:approve -- F-<nnn> <gate> [--reject] [--note "…"]
import { createInterface } from 'node:readline/promises';
import {
  appendEvent,
  changeId,
  fail,
  git,
  loadLayout,
  parseArgs,
  readTicket,
  requireChange,
  platformText,
} from '../lib/factory.mjs';

const { positional, flags } = parseArgs();
const [id, gate] = positional;
if (!id || !gate) fail('Usage: npm run factory:approve -- F-<nnn> <gate> [--reject] [--note "…"]');
if (process.env.FACTORY_ROLE)
  fail('Approvals are made by people. FACTORY_ROLE is set, so this looks like an agent run.');
if (!process.stdin.isTTY) fail('Approvals need an interactive terminal.');

const dir = requireChange(id);
const layout = loadLayout();
const { tier } = readTicket(dir);
const allowed = [...(layout.tiers[tier]?.gates ?? ['tier']), 'tier-down'];
if (!allowed.includes(gate))
  fail(`"${gate}" is not a gate for a ${tier || 'unscored'} change. Gates: ${allowed.join(', ')}`);
if (layout.gates[gate]?.platform) {
  fail(
    `"${gate}" is approved on the platform (${platformText(layout, gate)}); record it with factory:advance -- ${id} <state> --evidence <url>.`,
  );
}

const commit = git('rev-parse', '--short', 'HEAD');
const verb = flags.reject ? 'Reject' : 'Approve';
const rl = createInterface({ input: process.stdin, output: process.stdout });
const reply = await rl.question(`${verb} "${gate}" for ${changeId(dir)} at commit ${commit}? [y/N] `).catch(() => '');
const ok = /^y(es)?$/i.test(reply.trim());
rl.close();
if (!ok) fail('Nothing recorded.');

appendEvent(dir, flags.reject ? 'approval.rejected' : 'approval.granted', {
  gate,
  commit,
  ...(typeof flags.note === 'string' ? { note: flags.note } : {}),
});
console.log(`${flags.reject ? 'Rejected' : 'Approved'}: ${gate} for ${changeId(dir)}.`);
