'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { privateChild } = require('./private-child.js');

// The one outcome matrix of `sai-state plan-close` (decision 3.3.3). Plan supplies
// the outcome; the tool owns the close event, the cleanup, and the session.
//
//   outcome              close event   run/report/research   step machines   session
//   completed            completed     remove                reset           close
//   stopped              stopped       keep                  reset           close
//   escalated            escalated     keep                  keep            keep (pending question)
//   document-rejected    stopped       remove only when      reset           close
//                                      fresh and nothing
//                                      was dispatched
//
// Only resources a Plan run recorded are removed: its run directory and the
// transfer directories `plan-open` opened for it. An issue-import directory and a
// caller-provided document reference are never part of this ownership, so they are
// never touched here (`issue-import.js release` handles the first).
const OUTCOMES = Object.freeze({
  completed: Object.freeze({ state: 'completed', cleanup: 'always', reset: true, session: 'close' }),
  stopped: Object.freeze({ state: 'stopped', cleanup: 'never', reset: true, session: 'close' }),
  escalated: Object.freeze({ state: 'escalated', cleanup: 'never', reset: false, session: 'keep' }),
  'document-rejected': Object.freeze({ state: 'stopped', cleanup: 'fresh', reset: true, session: 'close' }),
});

class PlanCloseError extends Error {
  constructor(message, code = 'PLAN_CLOSE_REFUSED') {
    super(message);
    this.code = code;
  }
}

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).replace(/\r?\n$/, '');
}

// The opening that led to this close. A missing, unreadable, or unexpected marker
// is never taken as a fresh opening: the directories are kept.
function freshOpening(runDir) {
  try {
    const marker = path.join(runDir, 'opening.txt');
    return fs.lstatSync(marker).isFile() && fs.readFileSync(marker, 'utf8') === 'fresh\n';
  } catch (error) {
    return false;
  }
}

// Nothing was dispatched or recorded before the rejection: no worker report
// accepted, no obstacle attempt, no checkpoint, no baseline, assumption, or
// finding. The spec segment has started by then (Spec Start emits `segment-start`
// before it validates the document), so that alone is not dispatch.
function preDispatch(run, budgets) {
  return Array.isArray(run.reports) && run.reports.length === 0 &&
    Array.isArray(run.baselines) && run.baselines.length === 0 &&
    Array.isArray(run.assumptions) && run.assumptions.length === 0 &&
    Array.isArray(run.findings) && run.findings.length === 0 &&
    Array.isArray(run.completed) && run.completed.length === 0 &&
    run.expert_checkpoint === '' &&
    Object.keys(budgets || {}).length === 0;
}

function targetsOf(run) {
  const seen = new Set();
  const targets = [];
  for (const dir of [...run.report_dirs, ...run.research_dirs, run.dir]) {
    if (typeof dir !== 'string' || dir === '' || seen.has(dir)) continue;
    seen.add(dir);
    targets.push(dir);
  }
  return targets;
}

/**
 * Close one `plan-{name}` run. Dependencies are injected, exactly as `plan-open`
 * does, so the store, the run state, and the filesystem stay testable.
 *
 * Returns the success shape of the CLI; every cleanup failure is residue in it,
 * never a throw, because a failed cleanup fails nothing.
 */
function closePlan({ run, budgets, harness, cwd, runDir, outcome, tempRoot, transfer,
  assertCurrent, emit, resetStepMachines, closeSession, importMarker, sessionPath = null }) {
  const plan = OUTCOMES[outcome];
  if (!plan) throw new PlanCloseError(`Unknown outcome: ${outcome}`);
  if (run.status === 'idle' || !run.dir) {
    throw new PlanCloseError('The saved plan session has no started run to close; nothing was opened, so nothing is closed.');
  }
  if (outcome === 'escalated' && (run.status !== 'escalated' || !run.blocker)) {
    throw new PlanCloseError('There is no pending Plan escalation to preserve.');
  }
  if (run.status === 'escalated' && !['escalated', 'stopped'].includes(outcome)) {
    throw new PlanCloseError('Resolve the pending Plan escalation before completing the run.');
  }
  if (typeof runDir !== 'string' || !path.isAbsolute(runDir) || path.resolve(runDir) !== runDir) {
    throw new PlanCloseError('plan-close --run-dir must be one absolute recorded run directory');
  }
  // The session, the change name, and --run-dir must name the same run: a run
  // directory that does not match the record belongs to another invocation.
  if (path.resolve(run.dir) !== path.resolve(runDir)) {
    throw new PlanCloseError(`The session records run directory ${run.dir}, not ${runDir}; this invocation does not own that run.`);
  }

  const root = tempRoot.resolveTempRoot(harness, { create: false });
  if (!root) throw new PlanCloseError('The SAI temp root is unavailable, so run ownership cannot be confirmed.');
  if (fs.realpathSync(root) !== root) throw new PlanCloseError(`SAI temp root uses a symbolic link: ${root}`);

  const here = privateChild(root, run.dir);
  if (!here) throw new PlanCloseError('The recorded Plan run directory is missing; ownership cannot be confirmed.');
  const owner = path.join(here, 'worktree.txt');
  if (!fs.lstatSync(owner, { throwIfNoEntry: false })?.isFile()) {
    throw new PlanCloseError('The recorded plan run has no verifiable worktree; it is left as found.');
  }
  const worktree = fs.realpathSync(git(cwd, 'rev-parse', '--show-toplevel'));
  if (fs.readFileSync(owner, 'utf8') !== `${worktree}\n`) {
    throw new PlanCloseError('The recorded plan run belongs to a different worktree; it is left as found.');
  }
  if (outcome === 'completed' && (!['spec', 'design'].every(segment => run.completed?.includes(segment)) ||
      !['done', 'skipped'].includes(run.expert_checkpoint))) {
    throw new PlanCloseError('Spec, Design, and the Plan stage must complete before successful cleanup.');
  }

  // Confirm the close (the machine write) before any removal.
  emit({ kind: 'close', outcome: plan.state });
  assertCurrent();

  const reason = plan.cleanup === 'fresh'
    ? (!freshOpening(run.dir) ? 'the run was not opened fresh in this invocation'
      : (!preDispatch(run, budgets) ? 'the run dispatched work or recorded evidence before the document was rejected' : ''))
    : '';
  const clean = plan.cleanup === 'always' || (plan.cleanup === 'fresh' && reason === '');

  const removed = [];
  const retained = [];
  const residue = [];
  const targets = targetsOf(run);
  const exists = target => {
    try { return Boolean(fs.lstatSync(target, { throwIfNoEntry: false })); } catch (error) { return false; }
  };
  // Transfer directories first, the run directory last, so a residue keeps base.txt.
  for (const target of [...targets.filter(dir => dir !== run.dir), ...targets.filter(dir => dir === run.dir)]) {
    if (!clean) {
      if (exists(target)) retained.push({ path: target, reason: reason || 'the outcome keeps the run directories' });
      continue;
    }
    let existing;
    try { existing = privateChild(root, target); } catch (error) {
      residue.push({ path: target, error: error.message });
      continue;
    }
    if (!existing) {
      // A disposed worker's directory survives only as its `.retired` copy, which `close` removes.
      if (target !== run.dir && exists(`${target}.retired`)) {
        try { transfer.close(target); removed.push(`${target}.retired`); } catch (error) { residue.push({ path: `${target}.retired`, error: error.message }); }
      }
      continue;
    }
    try {
      if (target === run.dir) tempRoot.removeInside(harness, target);
      else {
        if (importMarker && fs.lstatSync(path.join(target, importMarker), { throwIfNoEntry: false })) {
          throw new PlanCloseError('An issue import must be released separately.');
        }
        transfer.assertPlanOwner(target, run.dir);
        transfer.close(target);
      }
      removed.push(target);
    } catch (error) {
      residue.push({ path: target, error: error.message });
    }
  }

  let machinesReset = [];
  if (plan.reset) {
    try { machinesReset = resetStepMachines(); } catch (error) {
      residue.push({ path: sessionPath || 'step machines', error: error.message });
    }
  }
  let sessionClosed = false;
  if (plan.session === 'close') {
    try { sessionClosed = closeSession(); } catch (error) {
      residue.push({ path: sessionPath || 'session', error: error.message });
    }
  }

  return {
    outcome,
    state_outcome: plan.state,
    cleanup: { removed, retained, residue },
    machines_reset: machinesReset,
    session_closed: sessionClosed,
  };
}

module.exports = { OUTCOMES, PlanCloseError, closePlan, freshOpening, preDispatch };
