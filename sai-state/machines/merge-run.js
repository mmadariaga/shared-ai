'use strict';

// merge-run@1 — the run state of `/sai-merge`: the coordinator's memory outside
// its context window. It survives a context compaction and lets the
// coordinator resume an interrupted run. The generic run core (attempt budget,
// escalation, answers, records, close) lives in `run-core.js`; this machine
// adds the merge vocabulary: the method and branch of the run, the `HEAD`
// recorded before the launch, the dirty git state (`baseline`), the conflict stop now being
// worked, and the reference kinds whose free text lives in files inside the run
// directory (the `shortcut` kind names a stop's `stop-{n}-shortcuts.md`), except the
// `simulation` kind: the pre-launch simulation file sits in its own private directory under the SAI temp root.
//
// Its events, record kinds, and closed choices are the `help` below, which
// `sai-state --help merge-run@1` renders.

const { createRunMachine } = require('./run-core.js');

const machineId = 'merge-run@1';

const METHODS = Object.freeze(['merge', 'rebase', 'rebase-squash']);

const REFS = Object.freeze({
  obstacle: 'obstacles',
  finding: 'findings',
  assumption: 'assumptions',
  'report-dir': 'report_dirs',
  shortcut: 'shortcuts',
  simulation: 'simulations',
});

const COMMIT_ID = /^[0-9a-f]{7,64}$/;

function handleEvent(ctx, current, sig) {
  switch (sig.kind) {
    case 'launch': {
      if (METHODS.indexOf(sig.method) === -1) return ctx.reject('method must be merge, rebase, or rebase-squash');
      const branch = ctx.usablePath(sig.branch);
      if (!branch) return ctx.reject('branch required');
      if (typeof sig.head !== 'string' || !COMMIT_ID.test(sig.head)) return ctx.reject('pre-launch head commit required');
      const baseline = sig.baseline === undefined ? '' : ctx.usablePath(sig.baseline);
      if (baseline === null) return ctx.reject('baseline must be a path');
      if (!ctx.running) return ctx.reject('run is not running');
      current.method = sig.method;
      current.branch = branch;
      current.head = sig.head;
      current.baseline = baseline;
      return ctx.outcome(current);
    }

    case 'stop': {
      const index = Number(sig.stop);
      if (!Number.isInteger(index) || index < 1) return ctx.reject('stop index must be a positive integer');
      if (!ctx.running) return ctx.reject('run is not running');
      current.stop = String(index);
      return ctx.outcome(current);
    }

    case 'full-suite': {
      if (typeof sig.tree !== 'string' || !COMMIT_ID.test(sig.tree)) return ctx.reject('tree hash required');
      if (!ctx.running) return ctx.reject('run is not running');
      current.full_suite_tree = sig.tree;
      return ctx.outcome(current);
    }

    default:
      return null;
  }
}

module.exports = createRunMachine({
  machineId,
  hint: 'merge run state — no fetch',
  refs: REFS,
  extraState: { method: '', branch: '', head: '', baseline: '', stop: '', full_suite_tree: '' },
  handleEvent,
  help: {
    summary: 'run state of /sai-merge: the coordinator\'s memory outside its context window.',
    events: [
      ['launch {method, branch, head, baseline}', 'names the integration: method merge | rebase | rebase-squash, head the pre-launch HEAD (7- to 64-hex), baseline the path of the dirty git state recorded before the launch'],
      ['stop {stop}', 'names the conflict stop now in progress (a positive integer)'],
      ['full-suite {tree}', 'the tree hash (7- to 64-hex) of the last green full suite of the final verification; a later run on the same tree skips it'],
    ],
    notes: ['record ref shortcut names a stop\'s stop-{n}-shortcuts.md; simulation names the pre-launch simulation file, in its own private directory under the SAI temp root.'],
  },
  onClose(current) {
    current.stop = '';
  },
});

module.exports.METHODS = METHODS;
