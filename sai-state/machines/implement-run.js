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
const BUILD_FIELDS = Object.freeze(['build_base', 'build_head', 'build_dir', 'build_owner', 'expert_checkpoint', 'review_base']);

function handleEvent(ctx, current, sig) {
  switch (sig.kind) {
    case 'build_base':
    case 'build_head':
    case 'review_base': {
      if (typeof sig.commit !== 'string' || !COMMIT.test(sig.commit)) return ctx.reject('commit must be a full hexadecimal commit id');
      // The review base is immutable until build_reset: a same-value replay succeeds, another value is refused.
      if (sig.kind === 'review_base' && current.review_base && current.review_base !== sig.commit) {
        return ctx.reject('review_base is already recorded with another commit; build_reset clears it');
      }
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
  extraState: { step: '', committed: [], workers: [], handoff: '', build_base: '', build_head: '', build_dir: '', review_base: '' },
  publication: true,
  publicationAnswers: ['yes', 'no', 'draft'],
  choices: { expert_answer: ['no', 'auto', 'ask'], expert_checkpoint: ['expert', 'done', 'skipped'], build_owner: ['build', 'deep-review'] },
  keepOnStart: BUILD_FIELDS,
  anyStageChoices: ['expert_answer', 'expert_checkpoint', 'build_owner'],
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
      ['review_base {commit}', 'the build_head of /sai-build when its expert stage first opened (a full commit id): the base of its review stage, kept until build_reset: a repeat of the same commit succeeds and another commit is rejected'],
      ['build_reset {}', 'drops build_base, build_head, build_dir, build_owner, expert_checkpoint, and review_base, after the final commit or when a build starts over'],
    ].concat(WORKER_HELP.events),
    warnings: WORKER_HELP.warnings,
    notes: [
      'record ref baseline points only to the dirty baseline (paths the run never owns); swap points to the record file of the Close base check.',
      'The build fields, expert_answer, expert_checkpoint, and build_owner belong to the composing command and are taken in every stage. build_base, build_head, build_dir, build_owner, expert_checkpoint, and review_base survive a fresh start; expert_answer is cleared by start. publication (yes | no | draft) is emitted only by /sai-build.',
      'expert_checkpoint: expert (only /sai-build) means the expert stage closed and the review stage is still due; done means the stages are handled; skipped means none ran.',
    ],
  },
  onClose(current) {
    current.step = '';
  },
});
