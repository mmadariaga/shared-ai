'use strict';

// plan-run@1 — the run state of the spec and design segments and of `/sai-plan`:
// the coordinator's memory outside its context window. It survives a context
// compaction and lets the coordinator resume. The generic run core (attempt
// budget, escalation, answers, records, close) lives in `run-core.js`; this
// machine adds the plan vocabulary: the segment now running (`spec` or
// `design`), the segments already completed, and the reference kinds whose free
// text lives in files inside the run directory.
//
// Its events, record kinds, and closed choices are the `help` below, which
// `sai-state --help plan-run@1` renders.

const { createRunMachine, workerHandleRecord, WORKER_HELP } = require('./run-core.js');

const machineId = 'plan-run@1';

const SEGMENTS = Object.freeze(['spec', 'design']);

// Every invocation of /sai-plan runs both segments in this order, so starting a segment revises everything after it:
// the segment and the segments after it are no longer completed, and the expert checkpoint, which reads the whole
// plan, is unhandled again. The run's answers, records, baseline, and attempts stay.
function reopen(current, segment) {
  current.completed = current.completed.filter(done => SEGMENTS.indexOf(done) < SEGMENTS.indexOf(segment));
  current.expert_checkpoint = '';
}

const REFS = Object.freeze({
  assumption: 'assumptions',
  report: 'reports',
  'report-dir': 'report_dirs',
  'research-dir': 'research_dirs',
  finding: 'findings',
  baseline: 'baselines',
});

function usableSegment(value) {
  return SEGMENTS.indexOf(value) === -1 ? null : value;
}

function handleEvent(ctx, current, sig) {
  switch (sig.kind) {
    case 'segment-start': {
      const segment = usableSegment(sig.segment);
      if (!segment) return ctx.reject('segment must be spec or design');
      if (!ctx.running) return ctx.reject('run is not running');
      if (segment === 'design' && !current.completed.includes('spec')) return ctx.reject('spec must complete before design starts');
      current.segment = segment;
      reopen(current, segment);
      return ctx.outcome(current);
    }

    case 'segment-done': {
      const segment = usableSegment(sig.segment);
      if (!segment) return ctx.reject('segment must be spec or design');
      if (!ctx.running) return ctx.reject('run is not running');
      if (current.segment !== segment && !current.completed.includes(segment)) return ctx.reject('segment was not started');
      if (current.completed.indexOf(segment) === -1) current.completed.push(segment);
      if (current.segment === segment) current.segment = '';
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
  hint: 'plan run state — no fetch',
  refs: REFS,
  extraState: { segment: '', completed: [], workers: [], handoff: '' },
  publication: true,
  publicationAnswers: ['yes', 'no'],
  choices: { expert_answer: ['no', 'auto', 'ask'], expert_checkpoint: ['done', 'skipped'] },
  handleEvent,
  handleRecord: workerHandleRecord,
  help: {
    summary: 'run state of the spec and design segments and of /sai-plan: the coordinator\'s memory outside its context window.',
    events: [
      ['segment-start {segment}', 'names the segment now running: spec | design; that segment and every later one are no longer completed, and expert_checkpoint is cleared'],
      ['segment-done {segment}', 'the segment closed'],
      ['handoff {path}', 'the hand-off file of a rotated Plan RED worker that no worker has received yet'],
      ['handoff-received {}', 'the successor worker received the pending hand-off'],
    ].concat(WORKER_HELP.events),
    warnings: WORKER_HELP.warnings,
  },
  onClose(current) {
    if (current.stage !== 'escalated') current.segment = '';
  },
});

module.exports.SEGMENTS = SEGMENTS;
