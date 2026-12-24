'use strict';

// merge-open — opens, resumes, or refuses a `/sai-merge` run in one call: the
// `merge-run@2` session keyed `merge-{worktree_id}-{branch}`, the run directory,
// and the pre-launch records. With a merge or rebase in progress it creates
// nothing and names the run that owns the operation, if any.

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).replace(/\r?\n$/, '');
}

function gitOptional(cwd, ...args) {
  try { return git(cwd, ...args); } catch { return null; }
}

const LIVE = ['running', 'escalated'];
// The marker merge-close writes into a run directory it keeps.
const CLOSED_MARKER = 'closed.txt';

// The commit the operation in progress integrates: MERGE_HEAD, or the rebase's `onto`.
function operationInProgress(cwd) {
  const merging = gitOptional(cwd, 'rev-parse', '-q', '--verify', 'MERGE_HEAD^{commit}');
  if (merging) return { operation: 'merge', commit: merging };
  for (const name of ['rebase-merge', 'rebase-apply']) {
    const directory = path.resolve(cwd, git(cwd, 'rev-parse', '--git-path', name));
    if (!fs.existsSync(directory)) continue;
    const onto = path.join(directory, 'onto');
    return { operation: 'rebase', commit: fs.existsSync(onto) ? fs.readFileSync(onto, 'utf8').trim() : null };
  }
  return null;
}

// Local and remote-tracking branches that point at a commit, by the names the invocation uses.
function branchesAt(cwd, commit) {
  if (!commit) return [];
  return (gitOptional(cwd, 'for-each-ref', '--points-at', commit, '--format=%(refname)', 'refs/heads/', 'refs/remotes/') ?? '')
    .split('\n').filter(Boolean).filter(ref => !/^refs\/remotes\/[^/]+\/HEAD$/.test(ref))
    .map(ref => ref.replace(/^refs\/(heads|remotes)\//, ''));
}

// The run directory of a run whose store was lost: the newest `merge-*` child of the
// SAI temp root whose provenance.json names this branch in this worktree and the commit
// the operation in progress integrates. A directory that merge-close kept (closed.txt)
// belongs to a run that ended, never to the operation in progress.
function lostRunDirectory(cwd, harness, tempRoot, branch, commit, operation) {
  if (!commit) return null;
  let root;
  try { root = tempRoot.resolveTempRoot(harness, { create: false }); } catch { return null; }
  if (!root || !fs.existsSync(root)) return null;
  const worktree = fs.realpathSync(git(cwd, 'rev-parse', '--show-toplevel'));
  const refs = [`refs/heads/${branch}`, `refs/remotes/${branch}`];
  let found = null;
  for (const name of fs.readdirSync(root)) {
    if (!name.startsWith('merge-') || name.startsWith('merge-simulation-')) continue;
    const directory = path.join(root, name);
    const stat = fs.lstatSync(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) continue;
    if (fs.existsSync(path.join(directory, CLOSED_MARKER))) continue;
    const record = path.join(directory, 'provenance.json');
    let provenance;
    try { provenance = JSON.parse(fs.readFileSync(record, 'utf8')); } catch { continue; }
    let repository;
    try { repository = fs.realpathSync(provenance?.state?.repository ?? ''); } catch { continue; }
    if (repository !== worktree || !refs.includes(provenance?.data?.source_ref) || provenance?.data?.source_sha !== commit) continue;
    if (!provenance.data.target_branch || (operation && provenance.data.method !== operation)) continue;
    const mtime = fs.statSync(record).mtimeMs;
    if (!found || mtime > found.mtime) found = { directory, mtime };
  }
  return found ? found.directory : null;
}

function removeQuietly(tempRoot, harness, directory, residue) {
  if (!directory) return;
  try { tempRoot.removeInside(harness, directory); } catch (error) { residue.push({ path: directory, error: error.message }); }
}

function pendingRebase(cwd, run) {
  if (!['rebase', 'rebase-squash'].includes(run.method) || !run.dir || fs.existsSync(path.join(run.dir, CLOSED_MARKER))) return false;
  let data;
  try { ({ data } = JSON.parse(fs.readFileSync(path.join(run.dir, 'provenance.json'), 'utf8'))); } catch { return false; }
  return data?.method === 'rebase' && data.target_sha === run.head
    && data.target_branch === git(cwd, 'rev-parse', '--abbrev-ref', 'HEAD')
    && /^[a-f0-9]{40,64}$/.test(data.source_sha)
    && gitOptional(cwd, 'merge-base', '--is-ancestor', data.source_sha, 'HEAD') !== null;
}

function openMerge({ branch, worktreeId, harness, cwd, simulation, autostash, probe, tempRoot, sessionOf, emit }) {
  const simulationDir = simulation ? path.dirname(path.resolve(simulation)) : null;
  const residue = [];
  const progress = operationInProgress(cwd);
  if (progress) {
    // An operation in progress: create nothing, and find the run that owns it.
    const candidates = branchesAt(cwd, progress.commit);
    if (branch && !candidates.includes(branch)) candidates.push(branch);
    const owners = candidates.map(name => ({ branch: name, ...sessionOf(name) }));
    // E11: a run the previous version started is not resumed; its operation stays untouched.
    const legacy = owners.find(owner => owner.legacy && owner.branch === branch) || owners.find(owner => owner.legacy);
    if (legacy) return { verdict: 'legacy', operation: progress.operation, id: legacy.id, branch: legacy.branch,
      reason: 'the run was started by the previous version of /sai-merge and is not resumed; its merge or rebase stays in progress' };
    const live = owners.filter(({ run }) => {
      if (!LIVE.includes(run.status) || !run.dir || fs.existsSync(path.join(run.dir, CLOSED_MARKER))) return false;
      try {
        const { data } = JSON.parse(fs.readFileSync(path.join(run.dir, 'provenance.json'), 'utf8'));
        return data.method === progress.operation && data.source_sha === progress.commit && !!data.target_branch;
      } catch { return false; }
    });
    const same = branch ? live.find(owner => owner.branch === branch) : null;
    if (same) {
      const present = same.run.dir && fs.existsSync(same.run.dir);
      return { verdict: 'resumed', operation: progress.operation, id: same.id, branch, store: 'present', run: same.run,
        run_dir: present ? same.run.dir : null, run_dir_status: present ? 'present' : 'gone' };
    }
    if (live.length) return { verdict: 'owned', operation: progress.operation, owner_branch: live[0].branch, id: live[0].id };
    if (branch && owners.some(owner => owner.branch === branch)) {
      const rebuilt = lostRunDirectory(cwd, harness, tempRoot, branch, progress.commit, progress.operation);
      if (rebuilt) {
        return { verdict: 'resumed', operation: progress.operation, id: owners.find(owner => owner.branch === branch).id, branch, store: 'lost', run: null,
          run_dir: rebuilt, run_dir_status: 'present' };
      }
    }
    return { verdict: 'foreign', operation: progress.operation, branches: owners.map(owner => owner.branch) };
  }

  if (!branch) throw new Error('merge-open needs --branch when no merge or rebase is in progress');
  let session;
  try { session = sessionOf(branch); } catch (error) {
    removeQuietly(tempRoot, harness, simulationDir, residue);
    throw error;
  }
  if (LIVE.includes(session.run.status) && pendingRebase(cwd, session.run)) {
    if (!probe) removeQuietly(tempRoot, harness, simulationDir, residue);
    return { verdict: 'resumed', operation: 'rebase-finished', id: session.id, branch, store: 'present', run: session.run,
      run_dir: session.run.dir, run_dir_status: 'present', residue };
  }
  if (probe) return { verdict: 'none' };
  if (LIVE.includes(session.run.status)) {
    // A live run with no operation in progress ended outside this command.
    try { emit(session, { kind: 'close', outcome: 'stopped' }); } finally { removeQuietly(tempRoot, harness, simulationDir, residue); }
    if (session.run.dir && fs.existsSync(session.run.dir)) {
      try { fs.writeFileSync(path.join(session.run.dir, CLOSED_MARKER), 'stopped\n', { mode: 0o600 }); } catch (error) { residue.push({ path: path.join(session.run.dir, CLOSED_MARKER), error: error.message }); }
    }
    return { verdict: 'stale-closed', id: session.id, branch, run_dir: session.run.dir || null, residue };
  }

  let runDir = null;
  let started = false;
  try {
    runDir = tempRoot.makeTempDir(harness, 'merge-');
    emit(session, { kind: 'start', dir: runDir });
    started = true;
    if (simulation) emit(session, { kind: 'record', ref: 'simulation', path: path.resolve(simulation) });
    let stashBase = null;
    if (autostash) {
      stashBase = path.join(runDir, 'stash-base.txt');
      const stash = gitOptional(cwd, 'rev-parse', '-q', '--verify', 'refs/stash');
      fs.writeFileSync(stashBase, `${stash || 'none'}\n`, { flag: 'wx', mode: 0o600 });
    }
    const baseline = path.join(runDir, 'baseline-dirty.txt');
    fs.writeFileSync(baseline, execFileSync('git', ['status', '--porcelain'], { cwd, encoding: 'utf8' }), { flag: 'wx', mode: 0o600 });
    return { verdict: 'fresh', id: session.id, branch, worktree_id: worktreeId, run_dir: runDir, baseline, stash_base: stashBase,
      simulation: simulation ? path.resolve(simulation) : null };
  } catch (error) {
    if (started) {
      try { emit(session, { kind: 'close', outcome: 'stopped' }); } catch (closeError) { error.message += `; could not stop the merge run: ${closeError.message}`; }
    }
    for (const directory of [runDir, simulationDir]) {
      if (!directory) continue;
      try { tempRoot.removeInside(harness, directory); } catch (cleanupError) { error.message += `; could not remove ${directory}: ${cleanupError.message}`; }
    }
    throw error;
  }
}

module.exports = { openMerge, operationInProgress, branchesAt, lostRunDirectory, CLOSED_MARKER };
