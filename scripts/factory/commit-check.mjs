// Checks the commits that are new since the base, and the branch name, against the git strategy
// (setup answers GIT-*; with none, the repository's standing rule). Only new commits: history made
// under an older convention is never re-judged.
//   npm run factory:commit-check [-- --base <ref>] [--title "<pull request title>"] [--branch <name>]
// CI passes the pull request's base and title. With squash merges the title, not each commit,
// becomes the commit on the trunk, so a given title is checked instead of the commits.
import { branchRegex, commitProblems, git, gitPolicy, isProtectedBranch, parseArgs } from '../lib/factory.mjs';

const { flags } = parseArgs();
const policy = gitPolicy();
// A new branch's push event has an all-zero `before`; it names no commit.
const resolves = (ref) => !/^0+$/.test(ref) && Boolean(git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`));
const asked = typeof flags.base === 'string' ? flags.base : '';
const base = [asked, `origin/${policy.trunk}`].find((r) => r && resolves(r));
const title = typeof flags.title === 'string' ? flags.title : process.env.PR_TITLE || '';
const branch =
  (typeof flags.branch === 'string' ? flags.branch : '') ||
  process.env.GITHUB_HEAD_REF ||
  git('branch', '--show-current');
const problems = [];

if (policy.pattern && branch && !isProtectedBranch(policy, branch) && !branchRegex(policy.pattern).test(branch)) {
  problems.push(`branch "${branch}" does not match ${policy.pattern}`);
}

let checked = 0;
if (policy.merge === 'squash' && title) {
  checked = 1;
  for (const p of commitProblems(policy, title, '', true)) problems.push(`pull request title: ${p}`);
} else if (base) {
  const log = git('log', '--no-merges', '--format=%h%x1f%s%x1f%b%x1e', `${base}..HEAD`);
  for (const entry of log.split('\x1e').filter((e) => e.trim())) {
    const [hash, subject, body] = entry.replace(/^\n/, '').split('\x1f');
    checked++;
    for (const p of commitProblems(policy, subject, body.trim())) problems.push(`${hash} "${subject}": ${p}`);
  }
} else {
  console.log(`note: no base to compare with (tried ${[asked, `origin/${policy.trunk}`].filter(Boolean).join(', ')}).`);
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(
  `factory:commit-check ok: ${checked} ${policy.merge === 'squash' && title ? 'title' : 'commits'}${branch ? `, branch ${branch}` : ''}.`,
);
