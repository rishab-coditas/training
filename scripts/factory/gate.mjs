// PreToolUse hook: blocks a tool call that would skip a gate. Reads the call as JSON on stdin;
// exit 2 blocks it and tells the agent why. CODEOWNERS and CI enforce the same rules again.
//   - Write/Edit in a change folder: the acting role must own the folder; the folder's gate must be approved.
//   - Write/Edit to code: the active change (FACTORY_CHANGE, or F-<nnn> in the branch name) must be past its build gate.
//   - Bash: no git push to a protected branch (GIT-1, GIT-2), or at all when GIT-9 says a person pushes; no factory:approve (approvals are a person's); no writing the audit log.
// Every tool call through the hook is an agent's, which is what makes the Bash rules safe to apply.
// Files outside the repository (scratch space, memory) are never blocked.
// Arguments choose the checks (default all): approvals, roles.
import { relative, resolve } from 'node:path';
import {
  approvals,
  findChange,
  git,
  gitPolicy,
  isProtectedBranch,
  loadLayout,
  readTicket,
  root,
} from '../lib/factory.mjs';

let input = '';
for await (const chunk of process.stdin) input += chunk;
const call = JSON.parse(input || '{}');
const enabled = new Set(process.argv.slice(2).length ? process.argv.slice(2) : ['approvals', 'roles']);
const role = enabled.has('roles') ? call.agent_type : undefined;
const layout = loadLayout();
const roles = new Set(
  Object.values(layout.files)
    .flatMap((f) => f.roles)
    .concat(layout.delta.roles, ['developer', 'qa']),
);
const block = (reason) => {
  console.error(`Factory gate: ${reason}`);
  process.exit(2);
};

/** Gates of the change's tier that protect `target` ("<folder>/" or "@code") and aren't approved yet. */
function missing(dir, target) {
  if (!enabled.has('approvals')) return [];
  const { tier } = readTicket(dir);
  const granted = approvals(dir);
  return (layout.tiers[tier]?.gates ?? []).filter((g) => layout.gates[g].protects.includes(target) && !granted.has(g));
}

if (call.tool_name === 'Bash' && enabled.has('approvals')) {
  const cmd = call.tool_input?.command ?? '';
  const push = /\bgit\s+push\b(.*)/.exec(cmd);
  const policy = gitPolicy();
  if (push && policy.pushWhen === 'never: a person pushes')
    block('a person pushes (setup answer GIT-9); stop and ask.');
  if (push) {
    // `git push <remote> <refspec>…` names its target; a bare `git push` pushes the current branch.
    const refs = push[1]
      .split(/[;&|]/)[0]
      .trim()
      .split(/\s+/)
      .filter((a) => a && !a.startsWith('-'))
      .slice(1);
    const target = refs.length ? refs.map((r) => r.split(':').pop()) : [git('branch', '--show-current')];
    const hit = target.map((r) => r.replace(/^refs\/heads\//, '')).find((r) => isProtectedBranch(policy, r));
    if (hit) block(`pushing to ${hit} is a person's decision; open a pull request instead.`);
  }
  if (/factory:approve|approve\.mjs/.test(cmd)) block('approvals are made by a person at a terminal, not by an agent.');
  if (/audit\/events\.jsonl/.test(cmd) && /(>|\btee\b|\bsed\s+-i|\b(rm|mv|cp|truncate)\s)/.test(cmd)) {
    block('the audit log is written by factory commands only.');
  }
  process.exit(0);
}

const path = call.tool_input?.file_path;
if (!path || !['Write', 'Edit', 'MultiEdit'].includes(call.tool_name)) process.exit(0);
const file = relative(root, resolve(root, path));
if (file.startsWith('..')) process.exit(0);
const inChange = /^changes\/(?:archive\/)?(F-\d{3})-[^/]+\/(.+)$/.exec(file);

if (inChange) {
  const [, id, inner] = inChange;
  if (inner.startsWith('audit/')) block('the audit log is written by factory commands only.');
  const spec = inner.startsWith(`${layout.delta.dir}/`) ? layout.delta : layout.files[inner];
  if (role && roles.has(role) && spec && !spec.roles.includes(role)) {
    block(`${inner} belongs to ${spec.roles.join(' or ')}, not ${role}.`);
  }
  const folder = `${inner.split('/')[0]}/`;
  const open = missing(findChange(id), folder);
  if (open.length)
    block(`${id} needs approval of ${open.join(', ')} before ${folder} is written (npm run factory:approve).`);
  process.exit(0);
}

const isCode = !/^(changes|docs|\.factory)\//.test(file) && !/\.md$/.test(file);
if (!isCode) process.exit(0);
if (role && roles.has(role) && !['developer', 'qa'].includes(role))
  block(`${role} does not write code; ${file} is for the developer or qa role.`);
const active = process.env.FACTORY_CHANGE ?? /F-\d{3}/.exec(git('branch', '--show-current'))?.[0];
const dir = active && findChange(active);
if (dir) {
  const open = missing(dir, '@code');
  if (open.length) block(`${active} needs approval of ${open.join(', ')} before code is written.`);
}
