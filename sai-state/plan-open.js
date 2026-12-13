'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).replace(/\r?\n$/, '');
}

// All directories opened by Plan are direct children of its harness root.
// Check the boundary before statting the child or passing it to transfer.
function privateChild(root, dir) {
  if (!root || !path.isAbsolute(dir) || path.resolve(dir) !== dir || path.dirname(dir) !== root) {
    throw new Error(`Recorded directory is outside the authorized SAI temp root: ${dir || '(missing path)'}`);
  }
  let stat;
  try { stat = fs.lstatSync(dir); } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  if (!stat.isDirectory() || stat.isSymbolicLink() ||
      (process.getuid && (stat.uid !== process.getuid() || (stat.mode & 0o077)))) {
    throw new Error(`Recorded directory is not a private SAI directory: ${dir}`);
  }
  return dir;
}

function openPlan({ name, harness, cwd, tempRoot, transfer, state, assertCurrent, emit }) {
  let { run, budgets } = state;
  const recovered = run.status === 'running' || run.status === 'escalated';
  const mode = recovered ? 'recovered' : 'fresh';
  let runDir;
  let started = false;
  let researchWarning = null;
  const opened = [];

  function send(event) {
    ({ run, budgets } = emit(event));
  }

  function openTransfer() {
    const { dir } = transfer.open(harness);
    opened.push(dir);
    return dir;
  }

  try {
    let reportDir;
    let researchDir;
    if (recovered) {
      const root = tempRoot.resolveTempRoot(harness, { create: false });
      if (root && fs.realpathSync(root) !== root) throw new Error(`SAI temp root uses a symbolic link: ${root}`);
      runDir = privateChild(root, run.dir);
      if (!runDir) throw new Error(`Recorded Plan run directory is missing: ${run.dir}`);
      const owner = path.join(runDir, 'worktree.txt');
      if (!fs.lstatSync(owner, { throwIfNoEntry: false })?.isFile()) {
        throw new Error(`Recorded Plan run has no verifiable worktree: ${runDir}`);
      }
      const worktree = fs.realpathSync(git(cwd, 'rev-parse', '--show-toplevel'));
      if (fs.readFileSync(owner, 'utf8') !== `${worktree}\n`) {
        throw new Error(`Recorded Plan run belongs to a different worktree: ${runDir}`);
      }
      const base = path.join(runDir, 'base.txt');
      if (!fs.lstatSync(base, { throwIfNoEntry: false })?.isFile() || !SHA.test(fs.readFileSync(base, 'utf8').trim())) {
        throw new Error(`Recorded Plan base is missing or invalid: ${base}`);
      }

      const report = run.report_dirs.at(-1);
      reportDir = report ? privateChild(root, report) : null;
      if (reportDir) transfer.checkTransferDir(reportDir);
      if (!reportDir) {
        reportDir = openTransfer();
        send({ kind: 'record', ref: 'report-dir', path: reportDir });
      }

      const research = run.research_dirs.at(-1);
      try {
        researchDir = research ? privateChild(root, research) : null;
        if (researchDir === reportDir) throw new Error('the recorded research and report directories are the same');
        if (researchDir) transfer.checkTransferDir(researchDir);
        else researchWarning = 'Research hand-over: the saved research directory is unavailable.';
      } catch (error) {
        researchDir = null;
        researchWarning = `Research hand-over: ${error.message}`;
      }
    } else {
      const worktree = fs.realpathSync(git(cwd, 'rev-parse', '--show-toplevel'));
      runDir = tempRoot.makeTempDir(harness, `plan-${name.slice(0, 58)}-`);
      send({ kind: 'start', dir: runDir });
      started = true;
      try { reportDir = openTransfer(); } catch (error) {
        throw new Error(`Could not open the Plan report directory: ${error.message}`);
      }
      send({ kind: 'record', ref: 'report-dir', path: reportDir });

      researchDir = null;
      try {
        researchDir = openTransfer();
        send({ kind: 'record', ref: 'research-dir', path: researchDir });
      } catch (error) {
        // Continue only if this run is still ours to open.
        assertCurrent();
        if (researchDir) {
          try { tempRoot.removeInside(harness, researchDir); } catch (cleanupError) {
            error.message += `; could not remove ${researchDir}: ${cleanupError.message}`;
          }
        }
        researchDir = null;
        researchWarning = `Research hand-over: could not prepare the research directory: ${error.message}`;
      }

      const sha = git(worktree, 'rev-parse', 'HEAD');
      if (!SHA.test(sha)) throw new Error('Git did not return a valid Plan base');
      fs.writeFileSync(path.join(runDir, 'base.txt'), `${sha}\n`, { flag: 'wx', mode: 0o600 });
      fs.writeFileSync(path.join(runDir, 'worktree.txt'), `${worktree}\n`, { flag: 'wx', mode: 0o600 });
    }

    assertCurrent();
    return { mode, stage: run.status, run, budgets, report_dir: reportDir, research_dir: researchDir, research_warning: researchWarning };
  } catch (error) {
    let keepRecordedDirectories = recovered;
    if (started) {
      try { send({ kind: 'close', outcome: 'stopped' }); } catch (closeError) {
        keepRecordedDirectories = true;
        error.message += `; could not stop the Plan run: ${closeError.message}`;
      }
    }
    // Keep an active run's referenced directories on recovery or a crossed
    // close. Unregistered transfers created by this call are still ours.
    const recorded = new Set([...run.report_dirs, ...run.research_dirs]);
    const cleanup = opened.filter(dir => !keepRecordedDirectories || !recorded.has(dir));
    if (runDir && !keepRecordedDirectories) cleanup.push(runDir);
    for (const dir of cleanup) {
      try { tempRoot.removeInside(harness, dir); } catch (cleanupError) {
        error.message += `; could not remove ${dir}: ${cleanupError.message}`;
      }
    }
    throw error;
  }
}

module.exports = { openPlan };
