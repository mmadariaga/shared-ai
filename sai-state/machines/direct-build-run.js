'use strict';

// direct-build-run@1 — the run state of the Direct Build - Unattended route of
// `/sai-explore`: the coordinator card's memory outside its context window. It
// lives in the explore session next to `explore-slice@1`, holds the state of ONE
// slice at a time (`change`), survives a context compaction, and lets a parked
// slice resume and rewind to any route item whose state it stores. The generic
// run core (attempt budget, escalation, answers, records, close) lives in
// `run-core.js`; this machine adds the Direct Build vocabulary. It holds
// identifiers and paths only: reports and free text stay in the run directory,
// and `/sai-direct-build` never writes to it.
//
// Its events, record kinds, closed choices, and the life of its state are the
// `help` below, which `sai-state --help direct-build-run@1` renders.

const { createRunMachine, workerHandleRecord, WORKER_HELP } = require('./run-core.js');
const { DIRECT_BUILD_STEPS: ITEMS } = require('./explore-slice.js');

const machineId = 'direct-build-run@1';

const STEPS = Object.freeze(['step-1', 'step-2b', 'step-3', 'step-4', 'step-5', 'step-6', 'step-6c', 'step-6d', 'step-7', 'step-8']);
const ITEM_FIRST_STEP = Object.freeze({ 'build-implement': 'step-1', backfill: 'step-3', archive: 'step-7' });
const ORDERS = Object.freeze(['backfill-execute', 'archive-execute']);
const ORDER_RESULTS = Object.freeze(['done', 'no-effect', 'uncertain']);
const GRANTS = Object.freeze(['stage-one-commit', 'stage-two-commit', 'final-commit']);
const ROUTES = Object.freeze(['no-specs', 'worker']);
const COUNTERS = Object.freeze(['fix_rounds', 'verify_rounds', 'gate_rounds']);
const COMMIT_FIELDS = Object.freeze(['base_sha', 'temp_head', 'squash_from', 'full_suite_tree']);
const FIELDS = Object.freeze(['base_sha', 'slice_snapshot', 'route', 'temp_head', 'squash_from', 'full_suite_tree'].concat(COUNTERS));
const COMMIT_ID = /^[0-9a-f]{7,64}$/;
const NOT_APPLICABLE = 'n/a';

// What a route item needs in the store before its checkpoint is accepted.
const BASE_STATE = Object.freeze(['base_sha', 'slice_snapshot', 'report_dirs']);
const REQUIRED = Object.freeze({
  'build-implement': BASE_STATE.concat(['assignment']),
  backfill: BASE_STATE.concat(['evidence']),
  archive: BASE_STATE.concat(['evidence', 'route', 'transfer_dirs', 'expert_checkpoint']),
});

const REFS = Object.freeze({
  'report-dir': 'report_dirs',
  'transfer-dir': 'transfer_dirs',
  evidence: 'evidence',
  'project-dir': 'project_dirs',
  commit: 'commits',
  baseline: 'baselines',
  swap: 'swaps',
});

// A snapshot reference is the name of a record directory, or the literal `n/a`
// recorded when no snapshot could be taken.
function snapshotRef(ctx, raw) {
  return raw === NOT_APPLICABLE ? raw : ctx.usableId(raw);
}

function fieldValue(ctx, field, raw) {
  if (COMMIT_FIELDS.indexOf(field) !== -1) return typeof raw === 'string' && COMMIT_ID.test(raw) ? raw : null;
  if (field === 'slice_snapshot') return snapshotRef(ctx, raw);
  if (field === 'route') return ROUTES.indexOf(raw) === -1 ? null : raw;
  const count = Number(raw);
  return raw !== '' && Number.isInteger(count) && count >= 0 && count <= 99 ? String(count) : null;
}

function isEmpty(value) {
  return Array.isArray(value) ? value.length === 0 : value == null || value === '';
}

// Returns a state to its initial values, keeping nothing of the slice.
function reset(current) {
  const initial = machine.initialState;
  for (const name of Object.keys(initial)) {
    const value = initial[name];
    current[name] = Array.isArray(value) ? value.slice() : (value && typeof value === 'object' ? {} : value);
  }
  return current;
}

function onStart(fresh, sig, ctx) {
  const change = ctx.usableId(sig.change);
  if (!change) return 'change name required';
  fresh.change = change;
  fresh.fix_rounds = '0';
  fresh.verify_rounds = '0';
  fresh.gate_rounds = '0';
  return null;
}

function handleEvent(ctx, current, sig) {
  switch (sig.kind) {
    case 'resume': {
      if (ctx.usableId(sig.change) !== current.change || current.change === '') return ctx.reject('no run state for that change');
      if (current.stage === 'idle') return ctx.reject('run is not started');
      if (current.stage === 'completed') return ctx.reject('run is completed');
      current.stage = 'running';
      current.blocker = '';
      return ctx.outcome(current);
    }

    case 'step': {
      if (STEPS.indexOf(sig.step) === -1) return ctx.reject('step must be step-1 … step-8');
      if (!ctx.running) return ctx.reject('run is not running');
      current.step = sig.step;
      return ctx.outcome(current);
    }

    case 'field': {
      if (FIELDS.indexOf(sig.field) === -1) return ctx.reject('field must be ' + FIELDS.join(', '));
      if (!ctx.running) return ctx.reject('run is not running');
      const value = fieldValue(ctx, sig.field, sig.value);
      if (value === null) return ctx.reject('value is not valid for ' + sig.field);
      current[sig.field] = value;
      return ctx.outcome(current);
    }

    case 'checkpoint': {
      const index = ITEMS.indexOf(sig.item);
      if (index === -1) return ctx.reject('item must be ' + ITEMS.join(', '));
      if (!ctx.running) return ctx.reject('run is not running');
      const missing = REQUIRED[sig.item].filter((name) => isEmpty(current[name]));
      if (missing.length > 0) return ctx.reject('run state incomplete', { missing });
      current.items = ITEMS.slice(0, index + 1);
      current.step = ITEM_FIRST_STEP[sig.item];
      return ctx.outcome(current);
    }

    case 'order': {
      if (ORDERS.indexOf(sig.order) === -1) return ctx.reject('order must be ' + ORDERS.join(' or '));
      const snapshot = snapshotRef(ctx, sig.snapshot);
      if (!snapshot) return ctx.reject('order snapshot required');
      if (!ctx.running) return ctx.reject('run is not running');
      if (current.consumed.indexOf(sig.order) !== -1) return ctx.reject('order already consumed');
      current.order = sig.order;
      current.order_snapshot = snapshot;
      current.order_state = 'sent';
      return ctx.outcome(current);
    }

    case 'order-result': {
      if (ORDER_RESULTS.indexOf(sig.result) === -1) return ctx.reject('result must be ' + ORDER_RESULTS.join(', '));
      if (current.order === '') return ctx.reject('no order is in flight');
      if (sig.result === 'uncertain') {
        current.order_state = 'uncertain';
        return ctx.outcome(current);
      }
      if (sig.result === 'done' && current.order === 'archive-execute') current.consumed.push(current.order);
      current.order = '';
      current.order_state = '';
      return ctx.outcome(current);
    }

    case 'consume': {
      if (GRANTS.indexOf(sig.grant) === -1) return ctx.reject('grant must be ' + GRANTS.join(', '));
      if (!ctx.running) return ctx.reject('run is not running');
      if (current.consumed.indexOf(sig.grant) === -1) current.consumed.push(sig.grant);
      return ctx.outcome(current);
    }

    case 'discard': {
      if (ctx.usableId(sig.change) === current.change) reset(current);
      return ctx.outcome(current);
    }

    case 'rewind': {
      const index = ITEMS.indexOf(sig.item);
      if (index === -1) return ctx.reject('item must be ' + ITEMS.join(', '));
      if (ctx.usableId(sig.change) !== current.change) return ctx.outcome(current);
      if (index === 0) return ctx.outcome(reset(current));
      current.items = current.items.filter((item) => ITEMS.indexOf(item) <= index);
      current.step = ITEM_FIRST_STEP[sig.item];
      // A rewind to `backfill` or earlier regenerates the change artifacts, so
      // the handled expert agent no longer covers them and runs again.
      if (index <= ITEMS.indexOf('backfill')) current.expert_checkpoint = '';
      return ctx.outcome(current);
    }

    default:
      return null;
  }
}

const machine = createRunMachine({
  machineId,
  hint: 'direct build run state — no fetch',
  refs: REFS,
  extraState: {
    change: '',
    step: '',
    base_sha: '',
    slice_snapshot: '',
    route: '',
    temp_head: '',
    squash_from: '',
    full_suite_tree: '',
    fix_rounds: '0',
    verify_rounds: '0',
    gate_rounds: '0',
    order: '',
    order_snapshot: '',
    order_state: '',
    items: [],
    consumed: [],
    workers: [],
  },
  choices: { expert_answer: ['no', 'auto', 'ask'], expert_checkpoint: ['done', 'skipped'], assignment: ['done', 'skipped', NOT_APPLICABLE] },
  handleEvent,
  handleRecord: workerHandleRecord,
  onStart,
  help: {
    summary: 'run state of one slice\'s Direct Build route of /sai-explore, beside explore-slice@1 in the explore session: identifiers and paths only.',
    events: [
      ['start {dir, change}', 'opens the run of one slice; dir is the run directory'],
      ['resume {change}', 'reopens the parked run of that slice (stopped, escalated, or running)'],
      ['step {step}', 'the pending step: step-1, step-2b, step-3 … step-6, step-6c, step-6d, step-7, step-8'],
      ['field {field, value}', 'field: base_sha | slice_snapshot | route (no-specs | worker) | temp_head | squash_from | full_suite_tree | fix_rounds | verify_rounds | gate_rounds'],
      ['checkpoint {item}', 'the state a route item needs on entry is stored; item: build-implement | backfill | archive; later items lose their checkpoint. Refused with `missing` while that state is incomplete'],
      ['order {order, snapshot}', 'an execute order (backfill-execute | archive-execute) is about to be sent, with its No-effect check reference; its effect is uncertain until order-result'],
      ['order-result {result}', 'done (the order took effect; an archive order is consumed) | no-effect | uncertain'],
      ['consume {grant}', 'a commit grant is consumed: stage-one-commit | stage-two-commit | final-commit'],
      ['discard {change}', 'returns that slice\'s run state to the initial state; the CLI applies it with an explore-slice@1 outcome, no card emits it'],
      ['rewind {change, item}', 'drops the checkpoints after item (the first item discards everything); the CLI applies it with an explore-slice@1 goto, no card emits it'],
    ].concat(WORKER_HELP.events),
    warnings: WORKER_HELP.warnings,
    notes: [
      'assignment records the backlog assignment of the slice (done: confirmed fulfillment | skipped: an explicit decision to skip a requested assignment | n/a: no backlog item, or the answer not to assign); a start clears it and the build-implement checkpoint is refused with `missing` while it is empty.',
      'attempt and escalate take obstacle step-1 … step-8 (step-6c and step-6d included). A rewind to backfill or earlier clears expert_checkpoint.',
      'The run state follows the slice cursor of explore-slice@1, whose outcome the CLI applies through discard and rewind in the same store write: goto pending, a content amendment, a reopened slice, and a re-registration that drops the cursor discard it; a metadata amendment, fail, cancel, and resume-direct-build keep it; a Direct Build slice that starts fresh clears every earlier one; reset clears it all.',
      'An explore-slice@1 goto to a later route item is accepted only for a checkpointed item, and is held while an order is uncertain or the archive order or final commit was consumed.',
    ],
  },
});

// What `explore-slice@1` needs to judge a rewind, passed in its `goto` event:
// the slice the stored state belongs to, the route items whose state is stored,
// and whether a rewind is held (`consumed`: the archive order or the final
// commit was consumed, which a rewind would renew; `uncertain`: an execute
// order's effect is not settled, which a rewind would replay). A temporary
// commit holds nothing: the final squash rewrites it, so a rewind may pass it.
const FINAL = Object.freeze(['archive-execute', 'final-commit']);
function rewindView(state) {
  const current = machine.project(state).run;
  let hold = '';
  if (current.consumed.some((entry) => FINAL.indexOf(entry) !== -1)) hold = 'consumed';
  else if (current.order_state !== '') hold = 'uncertain';
  return { change: current.change, items: current.items, hold };
}

module.exports = Object.assign({}, machine, { ITEMS, STEPS, rewindView });
