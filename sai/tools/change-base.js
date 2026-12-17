'use strict';

/**
 * change-base — the one computation of the change base, shared by
 * `scenario-coverage.js` and `test-select.js`, and the one resolution of the
 * parent branch, shared with `invocation.js deep-review`.
 *
 * Terms.
 * - change base: the merge-base of HEAD with the parent branch, the
 *   `--parent-branch` value when given, else the first of the default branch of
 *   origin/HEAD (without its `origin/` prefix), `master`, and `main` that
 *   `git rev-parse --verify` accepts, the order the review segment follows.
 *
 * A failure is a `UsageError`: callers report it as a usage or I/O error and
 * never as a finding.
 */

const { spawnSync } = require('child_process');

class UsageError extends Error {}

function git(args, cwd) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.error) throw new UsageError(`cannot run git: ${result.error.message}`);
  return result;
}

function verifies(branch, cwd) {
  return git(['rev-parse', '--verify', '--quiet', `${branch}^{commit}`], cwd).status === 0;
}

/**
 * The parent branch: the given branch when it verifies, else the first default
 * candidate that verifies. Returns `{ parent_branch, candidates }`, where
 * `parent_branch` is null when nothing verifies and `candidates` lists what was tried.
 */
function resolveParentBranch(cwd, parentBranch) {
  if (parentBranch) return { parent_branch: verifies(parentBranch, cwd) ? parentBranch : null, candidates: [parentBranch] };
  const origin = git(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], cwd);
  const defaultBranch = origin.status === 0 ? origin.stdout.trim().replace(/^origin\//, '') : '';
  const candidates = [defaultBranch, 'master', 'main'].filter(Boolean);
  return { parent_branch: candidates.find((candidate) => verifies(candidate, cwd)) ?? null, candidates };
}

function resolveChangeBase(cwd, parentBranch) {
  const { parent_branch: parent, candidates } = resolveParentBranch(cwd, parentBranch);
  if (!parent) {
    throw new UsageError(parentBranch
      ? `--parent-branch ${parentBranch} does not resolve to a commit`
      : `no parent branch verifies; tried ${candidates.join(', ')}`);
  }
  const base = git(['merge-base', 'HEAD', parent], cwd);
  if (base.status !== 0) throw new UsageError(`git merge-base HEAD ${parent} failed: ${base.stderr.trim()}`);
  return { parent_branch: parent, change_base: base.stdout.trim() };
}

module.exports = { UsageError, git, verifies, resolveParentBranch, resolveChangeBase };
