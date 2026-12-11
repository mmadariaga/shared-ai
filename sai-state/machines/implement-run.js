'use strict';

// implement-run@1 — the run state of the implement segment (`/sai-build`): the coordinator's
// memory outside its context window. It survives a context compaction and lets
// the coordinator resume. The generic run core (attempt budget, escalation,
// answers, records, close) lives in `run-core.js`; this machine adds the
// implement vocabulary: the current step, the committed steps, and the
// reference kinds whose free text lives in files inside the run directory.
//
// Events, all JSON with a `kind`:
//   start      {dir}                     opens the run; `dir` is the run directory;
//                                        a completed or stopped run starts fresh
//   step-start {step}                    names the step now in progress
//   step-done  {step}                    the step is committed
//   attempt    {obstacle}                spends one of the obstacle's attempts
//   escalate   {obstacle}                the run waits for the user's answer
//   answer     {obstacle, choice}        `continue` resets the obstacle, `stop` stops the run
//   record     {ref, path}               ref: deviation | override | report | report-dir | finding | baseline | swap
//                                        (`baseline` points only to the dirty baseline, the uncommitted paths the run
//                                        never owns; `swap` points to the record file of the Close base check,
//                                        which a resumed run reads to bring the change's files back to HEAD)
//   record     {ref: worker, role, handle, reason}
//                                        registers the handle of the worker of a role; reason:
//                                        create | replace | resume. A second distinct handle for a
//                                        role under reason create is recorded and answered with the
//                                        warning WORKER_HANDLE_CHANGED (`warnings` in the response)
//   close      {outcome}                 outcome: completed | escalated | stopped
//   publication {value}                  records the publication answer (yes | no | draft) of `/sai-build`;
//                                        an explicit later value replaces it; no other command emits it
//   expert_review {value}                records the adversarial expert review answer of `/sai-build` or
//                                        `/sai-deep-review` (no | auto | ask); an explicit later value replaces it
//   expert_review_checkpoint {value}     records `done` or `skipped` once the build's expert and review
//                                        stages are handled
//   build_base {commit}                  records the commit the `/sai-build` or `/sai-deep-review` run started from
//   build_head {commit}                  records the last temporary commit of that run
//   build_dir  {dir}                     records that run's own directory (its dirty baseline)
//   build_owner {value}                  records the composing command that owns the build fields
//                                        (build | deep-review), so the other command never takes them up
//   build_reset {}                       drops the five build fields above, for a build that starts over
//                                        (build_base, build_head, build_dir, build_owner, and
//                                        expert_review_checkpoint survive a fresh start of the implement run, so a retried build
//                                        resumes from its last temporary commit; only the composing command
//                                        emits them)
// The composing command owns the build fields, `expert_review`, and `expert_review_checkpoint`, and records
// them outside the implement segment's own run: `/sai-deep-review` records them before its implement segment
// starts, and a rerun records them over a stopped run. So the machine takes them in every stage.
//   status     {}                        changes nothing; returns the run state

const { createRunMachine, workerHandleRecord } = require('./run-core.js');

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
const BUILD_FIELDS = Object.freeze(['build_base', 'build_head', 'build_dir', 'build_owner', 'expert_review_checkpoint']);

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

    default:
      return null;
  }
}

module.exports = createRunMachine({
  machineId,
  hint: 'implement run state — no fetch',
  refs: REFS,
  extraState: { step: '', committed: [], workers: [], build_base: '', build_head: '', build_dir: '' },
  publication: true,
  publicationAnswers: ['yes', 'no', 'draft'],
  choices: { expert_review: ['no', 'auto', 'ask'], expert_review_checkpoint: ['done', 'skipped'], build_owner: ['build', 'deep-review'] },
  keepOnStart: BUILD_FIELDS,
  anyStageChoices: ['expert_review', 'expert_review_checkpoint', 'build_owner'],
  handleEvent,
  handleRecord: workerHandleRecord,
  onClose(current) {
    current.step = '';
  },
});
