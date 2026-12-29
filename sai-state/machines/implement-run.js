'use strict';

// implement-run@1 — the run state of the implement segment (`/sai-build`): the coordinator's
// memory outside its context window. It survives a context compaction and lets
// the coordinator resume. The generic run core (attempt budget, escalation,
// answers, records, close) lives in `run-core.js`; this machine adds the
// implement vocabulary: the current step, the committed steps, and the
// reference kinds whose free text lives in files inside the run directory.
//
// Its events, record kinds, and closed choices are the `help` below, which
// `sai-state --help implement-run@1` renders.

const { createRunMachine, workerHandleRecord, WORKER_HELP } = require('./run-core.js');

const machineId = 'implement-run@1';

const REFS = Object.freeze({
  deviation: 'deviations',
  override: 'overrides',
  report: 'reports',
  'report-dir': 'report_dirs',
  finding: 'findings',
  baseline: 'baselines',
  swap: 'swaps',
});

const COMMIT = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const BUILD_FIELDS = Object.freeze(['build_base', 'build_head', 'build_dir', 'build_owner', 'expert_checkpoint', 'code_owner']);

function handleEvent(ctx, current, sig) {
  switch (sig.kind) {
    case 'build_base':
    case 'build_head': {
      if (typeof sig.commit !== 'string' || !COMMIT.test(sig.commit)) return ctx.reject('commit must be a full hexadecimal commit id');
      current[sig.kind] = sig.commit;
      return ctx.outcome(current);
    }

    case 'build_dir': {
      const dir = ctx.usablePath(sig.dir);
      if (!dir) return ctx.reject('build directory required');
      current.build_dir = dir;
      return ctx.outcome(current);
    }

    case 'build_reset': {
      for (const name of BUILD_FIELDS) current[name] = '';
      return ctx.outcome(current);
    }

    case 'step-start': {
      const step = ctx.usableId(sig.step);
      if (!step) return ctx.reject('step id required');
      if (!ctx.running) return ctx.reject('run is not running');
      current.step = step;
      return ctx.outcome(current);
    }

    case 'step-done': {
      const step = ctx.usableId(sig.step);
      if (!step) return ctx.reject('step id required');
      if (!ctx.running) return ctx.reject('run is not running');
      if (current.committed.indexOf(step) === -1) current.committed.push(step);
      if (current.step === step) current.step = '';
      return ctx.outcome(current);
    }

    case 'handoff': {
      const path = ctx.usablePath(sig.path);
      if (!path) return ctx.reject('hand-off path required');
      if (!ctx.running) return ctx.reject('run is not running');
      current.handoff = path;
      return ctx.outcome(current);
    }

    case 'handoff-received': {
      if (!ctx.running) return ctx.reject('run is not running');
      current.handoff = '';
      return ctx.outcome(current);
    }

    default:
      return null;
  }
}

module.exports = createRunMachine({
  machineId,
  hint: 'implement run state — no fetch',
  refs: REFS,
  extraState: { step: '', committed: [], workers: [], handoff: '', build_base: '', build_head: '', build_dir: '' },
  publication: true,
  publicationAnswers: ['yes', 'no', 'draft'],
  choices: {
    archive: ['yes', 'no'],
    expert_answer: ['no', 'auto', 'ask'],
    expert_checkpoint: ['expert', 'review', 'done', 'skipped'],
    build_owner: ['build', 'deep-review'],
    code_owner: ['expert', 'implementer'],
  },
  keepOnStart: BUILD_FIELDS,
  anyStageChoices: ['expert_answer', 'archive', 'expert_checkpoint', 'build_owner', 'code_owner'],
  handleEvent,
  handleRecord: workerHandleRecord,
  help: {
    summary: 'run state of the implement segment (/sai-build, /sai-deep-review): the coordinator\'s memory outside its context window.',
    events: [
      ['step-start {step}', 'names the step now in progress'],
      ['step-done {step}', 'the step is committed'],
      ['handoff {path}', 'the hand-off file of a rotated GREEN worker that no worker has received yet'],
      ['handoff-received {}', 'the successor worker received the pending hand-off'],
      ['build_base {commit}', 'the commit the /sai-build or /sai-deep-review run started from (a full 40- or 64-hex commit id)'],
      ['build_head {commit}', 'the last temporary commit of that run (a full commit id)'],
      ['build_dir {dir}', 'that run\'s own directory (its dirty baseline)'],
      ['archive {value}', 'the archive answer of /sai-build (yes | no): archive the change when the build ends'],
      ['build_reset {}', 'drops build_base, build_head, build_dir, build_owner, expert_checkpoint, and code_owner, after the final commit or when a build starts over'],
    ].concat(WORKER_HELP.events),
    warnings: WORKER_HELP.warnings,
    notes: [
      'record ref baseline points only to the dirty baseline (paths the run never owns); swap points to the record file of the Close base check.',
      'The build fields, expert_answer, archive, expert_checkpoint, build_owner, and code_owner belong to the composing command and are taken in every stage. build_base, build_head, build_dir, build_owner, expert_checkpoint, and code_owner survive a fresh start; expert_answer and archive are cleared by start. publication (yes | no | draft) is emitted only by /sai-build.',
      'expert_checkpoint: expert (only /sai-build) means the expert stage closed and the review stage is still due; review means the review stage closed and the expert stage never ran; done means the stages are handled; skipped means none ran.',
      'code_owner: implementer (only /sai-build) means the expert failed for good, so the implementer owns the review and the final corrections from then on; an empty value leaves the owner to expert_answer: the implementer under no, the expert under auto or ask.',
    ],
  },
  onClose(current) {
    current.step = '';
  },
});
