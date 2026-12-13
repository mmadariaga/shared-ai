'use strict';

const machineId = 'explore-slice@1';

const IDLE_STAGE = 'idle';
const WAITING_STAGE = 'waiting';
const DIRECT_BUILD_MODE = 'direct-build';
const DIRECT_BUILD_STEPS = Object.freeze(['build-implement', 'backfill', 'archive']);
const PUBLICATION_ANSWERS = Object.freeze(['yes', 'no']);
// The branch answer of a slice set: one shared branch, one branch per slice, or the current branch.
const BRANCH_STRATEGIES = Object.freeze(['shared', 'per-slice', 'none']);
// The set's Direct Build continuation answer: whether a finished slice starts the next one.
const CONTINUATION_ANSWERS = Object.freeze(['yes', 'no']);
// What the archive `complete` of a slice resolves for the next one, in resolver order.
const SET_COMPLETE = 'set_complete';
const ROUTE_CHOICE = 'route_choice';
const AUTO_CONTINUE = 'auto_continue';

const ROUTE_SELECTOR_STEP = 'sai/commands/explore/steps/route-selector.md';
const DIRECT_BUILD_STEP = 'sai/commands/explore/steps/pipeline-direct-build.md';

const STAGE_FILES = Object.freeze({
  idle: 'none',
  waiting: ROUTE_SELECTOR_STEP,
  'build-implement': DIRECT_BUILD_STEP,
  backfill: DIRECT_BUILD_STEP,
  archive: DIRECT_BUILD_STEP,
});

// Stage-static first vs repeat. Skip-fetch is the chat loaded-set, not this table.
const STAGE_HINTS = Object.freeze({
  idle: 'none',
  waiting: 'load',
  'build-implement': 'load',
  backfill: 'follow',
  archive: 'follow',
});

const MODE_STEPS = Object.freeze({
  [DIRECT_BUILD_MODE]: DIRECT_BUILD_STEPS,
});

const GOTO_REASONS = Object.freeze(['user-request', 'correction']);
// The target that returns a slice to pending: no cursor, the route selector
// presented again. Every other target is a route step.
const PENDING_TARGET = 'pending';
// A route start lies past the route selector, which no forward move crosses.
const ROUTE_START_TARGETS = Object.freeze([DIRECT_BUILD_MODE]);

const initialState = Object.freeze({
  stage: IDLE_STAGE,
  set: [],
  inventoryReady: false,
  inventoryVersion: 0,
  doneEpoch: 0,
  blockEmissionTurnClosed: false,
  autoContinueReady: false,
  active: null,
  done: [],
  mode: null,
  parked: {},
  publication: '',
  publicationWithheld: false,
  branchStrategy: '',
  continuation: '',
  routeRequested: false,
  moves: [],
});

// Accepted moves, oldest first. Identifiers only: the target, its reason, and
// the time the CLI received the event.
function cloneMoves(src) {
  if (!Array.isArray(src)) return [];
  return src
    .filter((move) => move && typeof move === 'object' && typeof move.target === 'string' && GOTO_REASONS.includes(move.reason))
    .map((move) => ({ target: move.target, reason: move.reason, received_at: typeof move.received_at === 'string' ? move.received_at : null }));
}

function safeCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

// A parked slice is pending with a saved cursor: `fail` or `cancel` parked it,
// and Direct Build resumption consumes its saved stage.
function cloneParked(src) {
  const parked = {};
  if (!src || typeof src !== 'object' || Array.isArray(src)) return parked;
  for (const name of Object.keys(src)) {
    const entry = src[name];
    if (!entry || typeof entry !== 'object') continue;
    const steps = MODE_STEPS[entry.mode];
    if (!steps || steps.indexOf(entry.stage) === -1) continue;
    parked[name] = { mode: entry.mode, stage: entry.stage };
  }
  return parked;
}

// The set-wide publication answer: '' until recorded, then 'yes' or 'no'.
function clonePublication(value) {
  return PUBLICATION_ANSWERS.indexOf(value) === -1 ? '' : value;
}

// The set-wide branch strategy: '' until recorded, then one of BRANCH_STRATEGIES.
function cloneBranchStrategy(value) {
  return BRANCH_STRATEGIES.indexOf(value) === -1 ? '' : value;
}

// The set-wide continuation answer: '' until recorded, then 'yes' or 'no'.
function cloneContinuation(value) {
  return CONTINUATION_ANSWERS.indexOf(value) === -1 ? '' : value;
}

function cloneState(state) {
  const src = state && typeof state === 'object' ? state : {};
  const set = Array.isArray(src.set) ? src.set.slice() : [];
  const inventoryReady = src.inventoryReady === true || set.length > 0;
  const inventoryVersion = Number.isSafeInteger(src.inventoryVersion) && src.inventoryVersion >= 0
    ? src.inventoryVersion
    : 0;
  let stage = typeof src.stage === 'string' ? src.stage : IDLE_STAGE;
  // An installed upgrade can read a session left on the retired Plan route.
  // Release its unfinished cursor without completing it or granting Direct Build.
  const retiredPlan = src.mode === 'plan' || ['sai-1', 'sai-2', 'implement'].includes(stage);
  if (retiredPlan) stage = inventoryReady ? WAITING_STAGE : IDLE_STAGE;
  // An older explore-slice@1 session used `idle` for both pre-inventory and
  // waiting states. A non-empty recorded set proves that it is waiting.
  if (stage === IDLE_STAGE && inventoryReady) stage = WAITING_STAGE;
  const active = retiredPlan || src.active == null ? null : src.active;
  // Older explore-slice@1 records do not carry the turn-close flag. Treat an
  // inactive recorded inventory as closed so an upgraded session cannot start
  // a route without a fresh route-choice event after the native picker answer.
  const blockEmissionTurnClosed = retiredPlan ? inventoryReady : typeof src.blockEmissionTurnClosed === 'boolean'
    ? src.blockEmissionTurnClosed
    : inventoryReady && active == null;
  // Set only by a clean Direct Build finish; older records never carry it.
  const autoContinueReady = !retiredPlan && src.autoContinueReady === true;
  const done = Array.isArray(src.done) ? src.done.slice() : [];
  const mode = !retiredPlan && typeof src.mode === 'string' ? src.mode : null;
  const parked = cloneParked(src.parked);
  const publication = clonePublication(src.publication);
  // Older records carry neither the withhold flag, the continuation answer, nor a route request.
  const publicationWithheld = src.publicationWithheld === true;
  const branchStrategy = cloneBranchStrategy(src.branchStrategy);
  const continuation = cloneContinuation(src.continuation);
  const routeRequested = src.routeRequested === true;
  const doneEpoch = safeCount(src.doneEpoch);
  const moves = cloneMoves(src.moves);
  return { stage, set, inventoryReady, inventoryVersion, doneEpoch, blockEmissionTurnClosed, autoContinueReady, active, done, mode, parked, publication, publicationWithheld, branchStrategy, continuation, routeRequested, moves };
}

function snapshotOf(current) {
  return {
    stage: current.stage,
    set: current.set.slice(),
    inventoryReady: current.inventoryReady,
    inventoryVersion: current.inventoryVersion,
    doneEpoch: current.doneEpoch,
    blockEmissionTurnClosed: current.blockEmissionTurnClosed,
    autoContinueReady: current.autoContinueReady,
    active: current.active,
    done: current.done.slice(),
    mode: current.mode,
    parked: cloneParked(current.parked),
    publication: current.publication,
    publicationWithheld: current.publicationWithheld,
    branchStrategy: current.branchStrategy,
    continuation: current.continuation,
    routeRequested: current.routeRequested,
    moves: cloneMoves(current.moves),
  };
}

// Identifiers only: the set-wide answers, the full inventory and the pending
// slice names in order, the running slice, and the accepted moves travel to the
// coordinators as this view.
// `pending_other` counts the pending slices other than the active one, and
// `publish_pr_as_draft` is true when a shared or no-branch strategy leaves such
// a slice still to land on the same branch, whatever route that slice takes.
function viewOf(current) {
  const pending = pendingOf(current);
  const pendingOther = pending.filter((name) => name !== current.active).length;
  const sharedBranch = current.branchStrategy === 'shared' || current.branchStrategy === 'none';
  return {
    publication: current.publication,
    withheld: current.publicationWithheld,
    branch_strategy: current.branchStrategy,
    continuation: current.continuation,
    route_requested: current.routeRequested,
    set: current.set.slice(),
    active: current.active,
    pending,
    pending_other: pendingOther,
    publish_pr_as_draft: sharedBranch && pendingOther > 0,
    moves: cloneMoves(current.moves),
  };
}

function hintFor(stage, follow) {
  if (follow === 'none') return 'no step before crystallization inventory is recorded';
  const kind = STAGE_HINTS[stage] || 'load';
  if (kind === 'follow') return 'follow the instructions of ' + follow;
  return 'load and follow ' + follow;
}

function nextFor(stage) {
  const follow = STAGE_FILES[stage] || ROUTE_SELECTOR_STEP;
  return { follow, hint: hintFor(stage, follow) };
}

// `more` adds the fields of a rejection that names what is missing (`missing`,
// `resume_at`) or the effect an accepted outcome has on the Direct Build run
// state of `direct-build-run@1` (`run_effect`, see `runEffect`).
function outcome(current, rejected, more) {
  const state = snapshotOf(current);
  const result = {
    state,
    snapshot: { state: snapshotOf(state), machineId },
    next: nextForState(state),
    run: viewOf(state),
  };
  if (rejected) result.rejected = rejected;
  return Object.assign(result, more || {});
}

// The run state of `direct-build-run@1` follows the slice cursor, and the CLI
// applies the effect in the same store write as the outcome: `drop` lists the
// slices whose run state is discarded, `rewind` cuts one slice's run state back
// to a route item (the first item discards it).
function runEffect(drop, rewind) {
  const effect = {};
  if (drop && drop.length > 0) effect.drop = drop;
  if (rewind) effect.rewind = rewind;
  return Object.keys(effect).length > 0 ? { run_effect: effect } : {};
}

function nextForState(state) {
  // A complete inventory exposes the route selector so it can present the
  // native picker. `blockEmissionTurnClosed` remains the mutation gate: route
  // intents still reject until the selector receives an explicit answer and
  // emits `route-choice`.
  return nextFor(state.stage);
}

function pendingOf(current) {
  return current.set.filter((name) => current.done.indexOf(name) === -1);
}

function hasIntent(signal) {
  return Boolean(signal && typeof signal === 'object' && typeof signal.intent === 'string' && signal.intent.length > 0);
}

// What a finished slice leads to, in this order: no pending slice ends the set;
// a route request asks for the route picker; a `yes` continuation answer starts
// the next slice; a `no` or no answer asks for the route picker.
function resolveContinuation(current) {
  if (pendingOf(current).length === 0) return SET_COMPLETE;
  if (current.routeRequested) return ROUTE_CHOICE;
  return current.continuation === 'yes' ? AUTO_CONTINUE : ROUTE_CHOICE;
}

// Every slice close re-locks the route gate: the next slice needs a fresh
// picker answer (`route-choice`) or, when the close resolves `auto_continue`,
// the coordinator's `auto-continue`. The resolution consumes a route request
// and travels in the response as `continuation`.
function finishSlice(current) {
  if (current.active != null && current.done.indexOf(current.active) === -1) {
    current.done = current.done.concat([current.active]);
  }
  const continuation = resolveContinuation(current);
  current.routeRequested = false;
  current.blockEmissionTurnClosed = true;
  current.autoContinueReady = continuation === AUTO_CONTINUE;
  current.active = null;
  current.mode = null;
  current.stage = WAITING_STAGE;
  return outcome(current, null, { continuation });
}

// Route order is crystallization order: every route starts the first pending
// slice. A parked slice resumes at its saved stage, and only in its own mode.
function startRoute(current, mode, steps) {
  if (current.active != null) {
    return outcome(current, 'ALREADY_RUNNING');
  }
  if (!current.inventoryReady) {
    return outcome(current, 'INVENTORY_NOT_READY');
  }
  if (current.blockEmissionTurnClosed) {
    const parked = current.parked[pendingOf(current)[0]];
    if (parked && parked.mode === DIRECT_BUILD_MODE) {
      return outcome(current, 'RESUMPTION_REQUIRED');
    }
    return outcome(current, 'ROUTE_CHOICE_REQUIRED');
  }
  return beginSlice(current, mode, steps);
}

// Starts the first pending slice once the route gate is open.
function beginSlice(current, mode, steps) {
  const target = pendingOf(current)[0];
  if (target === undefined) {
    return outcome(current, 'NO_PENDING_SLICE');
  }
  const parked = current.parked[target];
  if (parked && parked.mode !== mode) {
    return outcome(current, 'PARKED_IN_OTHER_MODE');
  }
  current.autoContinueReady = false;
  current.active = target;
  current.mode = mode;
  current.stage = parked ? parked.stage : steps[0];
  delete current.parked[target];
  // A resumed slice keeps its run state. A Direct Build slice that starts fresh starts with
  // none, and the run state holds one slice, so no earlier slice's state survives it.
  return outcome(current, null, parked || mode !== DIRECT_BUILD_MODE ? null : runEffect(current.set.slice()));
}

// The active slice leaves its route without a cursor: pending again, with the
// route gate closed so the selector is presented again.
function releaseActive(current) {
  current.active = null;
  current.mode = null;
  current.stage = WAITING_STAGE;
  current.blockEmissionTurnClosed = true;
  current.autoContinueReady = false;
}

function recordMove(current, target, reason, receivedAt) {
  current.moves = cloneMoves(current.moves).concat([{ target, reason, received_at: typeof receivedAt === 'string' ? receivedAt : null }]);
}

// `goto`: moves a slice backward, never past the route selector. The target is
// `pending` (no cursor, selector presented again) or a route step of the slice's
// own route that lies before its current step. A Direct Build rewind to a step
// after the first needs the run state of that step in the store (`run_state`,
// which the CLI reads from `direct-build-run@1`; none when the store holds
// nothing), and is held while an execute order's effect is uncertain or an
// archive order or commit grant was consumed. A completed slice is rejected
// unless the user explicitly asks to reopen it (`reopen: true`, reason
// `user-request`, target `pending`). A rejection changes nothing and records
// nothing.
function gotoSlice(current, sig) {
  if (GOTO_REASONS.indexOf(sig.reason) === -1) return outcome(current, 'GOTO_REASON_INVALID');
  if (!current.inventoryReady) return outcome(current, 'INVENTORY_NOT_READY');
  const target = sig.target;
  if (typeof target !== 'string') return outcome(current, 'GOTO_UNKNOWN_TARGET');
  if (ROUTE_START_TARGETS.indexOf(target) !== -1) return outcome(current, 'GOTO_PAST_CEILING');
  const name = typeof sig.slice === 'string' ? sig.slice : (current.active != null ? current.active : pendingOf(current)[0]);
  if (name === undefined || current.set.indexOf(name) === -1) return outcome(current, name === undefined ? 'NO_PENDING_SLICE' : 'UNKNOWN_SLICE');

  if (current.done.indexOf(name) !== -1) {
    if ((sig.reopen !== true && sig.reopen !== 'true') || sig.reason !== 'user-request' || target !== PENDING_TARGET) return outcome(current, 'SLICE_COMPLETED');
    if (current.active != null) return outcome(current, 'ALREADY_RUNNING');
    current.done = current.done.filter((entry) => entry !== name);
    current.doneEpoch += 1;
    delete current.parked[name];
    current.blockEmissionTurnClosed = true;
    current.autoContinueReady = false;
    recordMove(current, target, sig.reason, sig.received_at);
    return outcome(current, null, runEffect([name]));
  }

  if (target === PENDING_TARGET) {
    delete current.parked[name];
    if (current.active === name) releaseActive(current);
    else if (pendingOf(current)[0] === name) {
      current.blockEmissionTurnClosed = true;
      current.autoContinueReady = false;
    }
    recordMove(current, target, sig.reason, sig.received_at);
    return outcome(current, null, runEffect([name]));
  }

  const cursor = current.active === name ? { mode: current.mode, stage: current.stage } : current.parked[name];
  const known = Object.keys(MODE_STEPS).some((mode) => MODE_STEPS[mode].indexOf(target) !== -1);
  if (!known) return outcome(current, 'GOTO_UNKNOWN_TARGET');
  // A pending slice with no cursor has no route position: any route step lies past the selector.
  if (!cursor) return outcome(current, 'GOTO_PAST_CEILING');
  const steps = MODE_STEPS[cursor.mode];
  if (steps.indexOf(target) === -1) return outcome(current, 'GOTO_UNKNOWN_TARGET');
  const from = steps.indexOf(cursor.stage);
  const to = steps.indexOf(target);
  if (to === from) return outcome(current, 'GOTO_ALREADY_AT_TARGET');
  if (to > from) return outcome(current, 'GOTO_PAST_CEILING');
  if (cursor.mode === DIRECT_BUILD_MODE) {
    const stored = storedRunState(sig, name);
    if (stored.hold === 'consumed') return outcome(current, 'GOTO_ORDER_CONSUMED');
    if (stored.hold !== '') return outcome(current, 'GOTO_ORDER_UNCERTAIN');
    if (to !== 0 && stored.items.indexOf(target) === -1) {
      return outcome(current, 'MISSING_PRECONDITIONS', { missing: ['run-state'], resume_at: DIRECT_BUILD_STEPS[0] });
    }
  }
  if (current.active === name) current.stage = target;
  else current.parked[name] = { mode: cursor.mode, stage: target };
  recordMove(current, target, sig.reason, sig.received_at);
  return outcome(current, null, cursor.mode === DIRECT_BUILD_MODE ? runEffect(null, { slice: name, item: target }) : null);
}

// The Direct Build run state the store holds for a slice, as the CLI passes it
// in the `goto` event: the route items whose state is stored and the hold on a
// rewind (`consumed`, `uncertain`, or none). No view means the store holds none.
function storedRunState(sig, name) {
  const view = sig.run_state && typeof sig.run_state === 'object' && sig.run_state.change === name ? sig.run_state : {};
  return {
    items: Array.isArray(view.items) ? view.items.filter((item) => typeof item === 'string') : [],
    hold: typeof view.hold === 'string' ? view.hold : '',
  };
}

function parkSlice(current) {
  if (current.active == null) {
    return outcome(current);
  }
  current.parked[current.active] = { mode: current.mode, stage: current.stage };
  current.blockEmissionTurnClosed = true;
  current.autoContinueReady = false;
  current.active = null;
  current.mode = null;
  current.stage = WAITING_STAGE;
  return outcome(current);
}

function project(state) {
  const current = cloneState(state);
  return {
    snapshot: { state: snapshotOf(current), machineId },
    next: nextForState(current),
    run: viewOf(current),
  };
}

function transition(state, signal) {
  const current = cloneState(state);
  const sig = signal && typeof signal === 'object' ? signal : {};

  // Inventory recording: a recordedList replaces `set` without moving the
  // Direct Build cursor of a running slice, and discards every parked cursor,
  // so a re-crystallized slice re-enters at its route's first step.
  // Slice names persist in stage machine state; only the `set`, `active`, and `pending` fields of the run view carry them.
  if (Array.isArray(sig.recordedList)) {
    const previousSet = current.set;
    const previousDone = current.done;
    const previousParked = current.parked;
    const previousPublication = current.publication;
    const previousWithheld = current.publicationWithheld;
    const previousBranchStrategy = current.branchStrategy;
    const previousContinuation = current.continuation;
    const previousRouteRequested = current.routeRequested;
    // A slice whose stored block hash is unchanged (`unchanged`, computed by the
    // CLI from the stored and the new block hashes) keeps its completion and its
    // parked cursor; an event without the list keeps none.
    const keep = Array.isArray(sig.unchanged)
      ? sig.recordedList.filter((name) => sig.unchanged.indexOf(name) !== -1)
      : [];
    current.set = sig.recordedList.slice();
    current.inventoryReady = true;
    current.inventoryVersion += 1;
    current.blockEmissionTurnClosed = true;
    current.autoContinueReady = false;
    // Every other name belongs to this newly emitted inventory, even when the
    // same name appeared in an earlier crystallization.
    current.done = current.set.filter((name) => keep.indexOf(name) !== -1 && previousDone.indexOf(name) !== -1);
    current.parked = {};
    for (const name of keep) {
      if (previousParked[name]) current.parked[name] = previousParked[name];
    }
    // The set-wide answers belong to the set they were asked for: they survive a
    // re-registration of the same change names, and so do the withhold flag and
    // a route request.
    const sameNames = previousSet.length === current.set.length
      && previousSet.every((name) => current.set.indexOf(name) !== -1);
    current.publication = sameNames ? previousPublication : '';
    current.publicationWithheld = sameNames ? previousWithheld : false;
    current.branchStrategy = sameNames ? previousBranchStrategy : '';
    current.continuation = sameNames ? previousContinuation : '';
    current.routeRequested = sameNames ? previousRouteRequested : false;
    // A slice keeps its run state only while it keeps a cursor.
    const dropped = previousSet.concat(current.set)
      .filter((name, i, all) => all.indexOf(name) === i && name !== current.active && !current.parked[name]);
    const effect = runEffect(dropped);
    if (current.active == null) {
      current.stage = WAITING_STAGE;
      current.mode = null;
      // The block-emission turn closes here. The route selector may now
      // present its native picker, but blockEmissionTurnClosed keeps route
      // intents locked until the user answers and route-choice is emitted.
      return outcome(current, null, effect);
    }
    return outcome(current, null, effect);
  }

  // Single-slice amendment: the block emit's `--amend` validates one block and
  // asks the machine whether that slice may be replaced; `amend_kind` is the
  // CLI's field-by-field comparison of the stored and the new block. A
  // completed slice is never amendable. A `metadata` amendment keeps the route
  // authorization: a running slice is amended in place and a parked cursor is
  // kept. A `content` amendment (also any unknown kind) voids it: the slice
  // returns to pending without a cursor and the route gate closes, so the route
  // selector is presented again. Order and the other slices stay as they were.
  if (typeof sig.amend === 'string') {
    if (!current.inventoryReady || current.set.indexOf(sig.amend) === -1) {
      return outcome(current, 'UNKNOWN_SLICE');
    }
    if (current.done.indexOf(sig.amend) !== -1) {
      return outcome(current, 'SLICE_COMPLETED');
    }
    if (sig.amend_kind === 'metadata') {
      return outcome(current);
    }
    const first = pendingOf(current)[0];
    delete current.parked[sig.amend];
    if (current.active === sig.amend) releaseActive(current);
    if (first === sig.amend) {
      current.blockEmissionTurnClosed = true;
      current.autoContinueReady = false;
    }
    return outcome(current, null, runEffect([sig.amend]));
  }

  if (!hasIntent(signal)) {
    return outcome(current, 'READINESS_IS_NOT_INTENT');
  }

  const intent = sig.intent;

  if (intent === 'goto') {
    return gotoSlice(current, sig);
  }

  if (intent === 'resume-direct-build') {
    if (current.active != null) return outcome(current, 'ALREADY_RUNNING');
    const parked = current.parked[pendingOf(current)[0]];
    if (!parked || parked.mode !== DIRECT_BUILD_MODE) {
      return outcome(current, 'NO_PENDING_DIRECT_BUILD');
    }
    // Resumption consumes the saved cursor, not a new route authorization.
    return beginSlice(current, DIRECT_BUILD_MODE, DIRECT_BUILD_STEPS);
  }

  if (intent === 'publication') {
    // One answer per recorded set; a new inventory clears it, so a slice chain
    // reads it back without asking again, also after a context compaction. An
    // event without `value` records nothing and returns the run view: that is
    // how a coordinator reads the answer.
    if (sig.value === undefined) {
      return outcome(current);
    }
    if (!current.inventoryReady) {
      return outcome(current, 'INVENTORY_NOT_READY');
    }
    if (PUBLICATION_ANSWERS.indexOf(sig.value) === -1) {
      return outcome(current, 'INVALID_PUBLICATION');
    }
    if (current.publication !== '') {
      return outcome(current, 'PUBLICATION_ALREADY_RECORDED');
    }
    current.publication = sig.value;
    return outcome(current);
  }

  if (intent === 'publication-withhold') {
    // Lowers the set's publication answer to `no`, never raises it: whether the
    // answer was unrecorded, `yes`, or `no`, the set publishes nothing, and the
    // view says the answer was withheld. A later `publication` answer is refused
    // as already recorded.
    if (!current.inventoryReady) {
      return outcome(current, 'INVENTORY_NOT_READY');
    }
    current.publication = 'no';
    current.publicationWithheld = true;
    return outcome(current);
  }

  if (intent === 'continuation') {
    // The set's Direct Build continuation answer. Unlike publication, the latest
    // explicit answer replaces an earlier one at any time; the archive
    // `complete` of a slice reads it. An event without `value` records nothing
    // and returns the run view.
    if (sig.value === undefined) {
      return outcome(current);
    }
    if (!current.inventoryReady) {
      return outcome(current, 'INVENTORY_NOT_READY');
    }
    if (CONTINUATION_ANSWERS.indexOf(sig.value) === -1) {
      return outcome(current, 'INVALID_CONTINUATION');
    }
    current.continuation = sig.value;
    return outcome(current);
  }

  if (intent === 'route-request') {
    // The user asked to choose another route: the next archive `complete`
    // resolves `route_choice`, whatever the continuation answer. That close or
    // an accepted `route-choice` consumes the request.
    if (!current.inventoryReady) {
      return outcome(current, 'INVENTORY_NOT_READY');
    }
    current.routeRequested = true;
    return outcome(current);
  }

  if (intent === 'branch-strategy') {
    // The branch answer of the recorded set, recorded like the publication
    // answer: once per set, cleared by a new inventory, and read back by an
    // event without `value`.
    if (sig.value === undefined) {
      return outcome(current);
    }
    if (!current.inventoryReady) {
      return outcome(current, 'INVENTORY_NOT_READY');
    }
    if (BRANCH_STRATEGIES.indexOf(sig.value) === -1) {
      return outcome(current, 'INVALID_BRANCH_STRATEGY');
    }
    if (current.branchStrategy !== '') {
      return outcome(current, 'BRANCH_STRATEGY_ALREADY_RECORDED');
    }
    current.branchStrategy = sig.value;
    return outcome(current);
  }

  if (intent === 'route-choice') {
    if (current.active != null) {
      return outcome(current, 'ALREADY_RUNNING');
    }
    if (!current.inventoryReady) {
      return outcome(current, 'INVENTORY_NOT_READY');
    }
    if (current.stage !== WAITING_STAGE) {
      return outcome(current, 'NOT_WAITING_FOR_ROUTE');
    }
    const parked = current.parked[pendingOf(current)[0]];
    if (parked && parked.mode === DIRECT_BUILD_MODE) {
      return outcome(current, 'RESUMPTION_REQUIRED');
    }
    // The coordinator emits this only after one valid native-picker answer.
    // It unlocks the follow-up route intent; it does not itself select a mode
    // or change the ordered inventory. The answer consumes a route request.
    current.blockEmissionTurnClosed = false;
    current.autoContinueReady = false;
    current.routeRequested = false;
    return outcome(current);
  }

  if (intent === 'auto-continue') {
    // Accepted only right after a slice close that resolved `auto_continue`:
    // starts the next first-pending slice as Direct Build.
    if (current.active != null) {
      return outcome(current, 'ALREADY_RUNNING');
    }
    if (!current.autoContinueReady) {
      return outcome(current, 'ROUTE_CHOICE_REQUIRED');
    }
    return beginSlice(current, DIRECT_BUILD_MODE, DIRECT_BUILD_STEPS);
  }

  if (intent === 'fail' || intent === 'cancel') {
    // Fail/cancel parks the active slice at its current step, releases
    // `active`, and returns to waiting without marking the slice done.
    return parkSlice(current);
  }

  if (intent === DIRECT_BUILD_MODE) {
    return startRoute(current, DIRECT_BUILD_MODE, DIRECT_BUILD_STEPS);
  }

  if (intent === 'complete') {
    if (current.mode === DIRECT_BUILD_MODE && DIRECT_BUILD_STEPS.indexOf(current.stage) !== -1) {
      const idx = DIRECT_BUILD_STEPS.indexOf(current.stage);
      if (current.stage === 'archive') {
        // Completing Archive marks the slice done, clears active, and resolves
        // the response's `continuation`.
        return finishSlice(current);
      }
      current.stage = DIRECT_BUILD_STEPS[idx + 1];
      return outcome(current);
    }
    return outcome(current, 'READINESS_IS_NOT_INTENT');
  }

  return outcome(current, 'READINESS_IS_NOT_INTENT');
}

function shouldResetDone(nextState, previousStates) {
  const nextVersion = Number.isSafeInteger(nextState && nextState.inventoryVersion)
    ? nextState.inventoryVersion
    : 0;
  const previousVersion = (Array.isArray(previousStates) ? previousStates : []).reduce((highest, state) => {
    const version = Number.isSafeInteger(state && state.inventoryVersion) ? state.inventoryVersion : 0;
    return Math.max(highest, version);
  }, 0);
  // A reopened slice leaves `done`; the union with the stored list must not bring it back.
  const nextEpoch = safeCount(nextState && nextState.doneEpoch);
  const previousEpoch = (Array.isArray(previousStates) ? previousStates : []).reduce((highest, state) => Math.max(highest, safeCount(state && state.doneEpoch)), 0);
  return nextVersion > previousVersion || nextEpoch > previousEpoch;
}

// `sai-state --help explore-slice@1`.
const HELP = Object.freeze({
  summary: 'the slice inventory of /sai-explore after crystallization: the route gate, the route of each slice, and the set-wide answers.',
  stages: [IDLE_STAGE, WAITING_STAGE].concat(DIRECT_BUILD_STEPS),
  intents: [
    ['route-choice', 'after one valid route-picker answer at waiting: opens the route gate for the follow-up route intent'],
    ['direct-build', 'starts the first pending slice on the Direct Build route once the gate is open'],
    ['auto-continue', 'only right after an archive complete that answered continuation auto_continue: starts the next first-pending slice as Direct Build; otherwise ROUTE_CHOICE_REQUIRED'],
    ['resume-direct-build', 'resumes the parked Direct Build cursor of the first pending slice; grants no new route authorization'],
    ['complete', 'the active route item converged: moves to the next item; completing archive marks the slice done, clears active, and answers continuation: set_complete (no pending slice), else route_choice (a route request, consumed here), else auto_continue (continuation yes), else route_choice (no or unanswered)'],
    ['fail | cancel', 'parks the active slice at its current item, releases active, and returns to waiting; the slice is not done'],
    ['publication   [--set value=<yes|no>]', 'records the set-wide publication answer once per set (a new inventory clears it); without value it records nothing and returns the run view'],
    ['publication-withhold', 'lowers the set-wide publication answer to no whether it was unanswered, yes, or no (never raises it) and sets run.withheld; a later publication answer is PUBLICATION_ALREADY_RECORDED. Kept and cleared like publication'],
    ['branch-strategy   [--set value=<shared|per-slice|none>]', 'records the set-wide branch answer once per set, like publication'],
    ['continuation   [--set value=<yes|no>]', 'records the set-wide Direct Build continuation answer; the latest answer replaces an earlier one at any time. Without value it records nothing and returns the run view. Kept and cleared like publication'],
    ['route-request', 'the user asked to choose another route: the next archive complete answers continuation route_choice; consumed by the next archive complete or an accepted route-choice. Kept and cleared like publication'],
    ['goto   --set target=<pending|build-implement|backfill|archive> --set reason=<user-request|correction> [--set slice=<name>] [--set reopen=true]',
      'moves a slice (default: the active, else the first pending) backward, never past the route selector. pending discards its cursor (releasing it when running) and closes the route gate; a route item rewinds a running or parked slice. A Direct Build rewind past build-implement needs that item checkpointed in direct-build-run@1. A completed slice moves only with reopen=true, reason user-request, target pending. An accepted move is recorded in run.moves'],
  ],
  events: [
    ['--document-file <path> [--verdicts-file <path>] ...', 'registers the change document set (validated by change-document.js) as the ordered inventory, in dependency order; a slice whose document hash is unchanged keeps its completion and parked cursor; the set-wide answers, the withhold flag, and a route request stay while the change names are unchanged. Accepted only while explore-idea@1 is at crystallize (otherwise INVALID_EVENT, reason STAGE_NOT_CRYSTALLIZE). A non-dispatchable set exits 1 with validation and records nothing. Empties the stale-blocks list'],
    ['--amend <change-name> --document-file <path> [--verdicts-file <path>] [--change-verdicts-file <path>]', 'replaces one slice\'s stored document; answers amend_kind: metadata (no content change: only the Backlog origin or Explore origin lines changed, or every changed hunk is judged typographic in the change verdicts file) keeps the route authorization; content (any other change) returns the slice to pending without a cursor and closes the route gate. Removes the slice from the stale-blocks list. INVALID_EVENT reasons: AMEND_CHANGE_VERDICTS_REQUIRED (changed hunks need a change verdicts file; the response carries hunks and comparison_hash, nothing is recorded), AMEND_CHANGE_VERDICTS_INVALID (the change verdicts file does not judge exactly those hunks or names another comparison_hash), AMEND_NAME_MISMATCH (the document names another change), AMEND_DOCUMENT_COUNT (not exactly one document), AMEND_DEPENDENCIES_INVALID (the amended set has a missing dependency or a cycle), AMEND_REQUIRES_SET_REEMISSION (the amendment changes the dependency order: register the whole set again)'],
    ['{"recordedList": [<change-name> ...]}', 'the inventory event the document emit derives; change names, never free text'],
  ],
  rejections: {
    READINESS_IS_NOT_INTENT: 'an event with no recognized intent for the current stage',
    INVENTORY_NOT_READY: 'a route, answer, withhold, route-request, or goto event before a complete inventory',
    NOT_WAITING_FOR_ROUTE: 'route-choice outside the waiting stage',
    ROUTE_CHOICE_REQUIRED: 'a route start before the route-picker answer opened the gate, or auto-continue after a close that did not answer auto_continue: present the route picker again',
    RESUMPTION_REQUIRED: 'the first pending slice holds a parked Direct Build cursor: resume it instead of a new route start',
    ALREADY_RUNNING: 'a slice is already active: acknowledge and dispatch nothing',
    NO_PENDING_SLICE: 'no pending slice is left',
    NO_PENDING_DIRECT_BUILD: 'resume-direct-build with no parked Direct Build cursor',
    PARKED_IN_OTHER_MODE: 'the first pending slice is parked on another route',
    UNKNOWN_SLICE: 'the named slice is not in the recorded inventory',
    SLICE_COMPLETED: 'the slice is completed: amend is refused, and goto needs reopen=true, reason user-request, target pending',
    INVALID_PUBLICATION: 'a publication value other than yes or no',
    INVALID_CONTINUATION: 'a continuation value other than yes or no',
    PUBLICATION_ALREADY_RECORDED: 'the publication answer of this set is already recorded',
    INVALID_BRANCH_STRATEGY: 'a branch-strategy value other than shared, per-slice, or none',
    BRANCH_STRATEGY_ALREADY_RECORDED: 'the branch answer of this set is already recorded',
    GOTO_REASON_INVALID: 'a goto whose reason is not user-request or correction',
    GOTO_UNKNOWN_TARGET: 'a goto to a target outside the slice\'s own route',
    GOTO_ALREADY_AT_TARGET: 'a goto to the slice\'s current item',
    GOTO_PAST_CEILING: 'a goto to a route start or a later item: no forward move',
    MISSING_PRECONDITIONS: 'a Direct Build rewind to an item whose run state is not stored: missing [run-state], resume_at build-implement',
    GOTO_ORDER_UNCERTAIN: 'a Direct Build rewind while an execute order\'s effect is uncertain',
    GOTO_ORDER_CONSUMED: 'a Direct Build rewind that would renew a consumed archive order or commit grant',
    BLOCKS_STALE: 'a route intent while explore-idea@1 went back from crystallize after the documents were registered: amend every stored document or register the set again',
  },
  notes: [
    'Route events carry no slice name: the machine always takes the first pending slice.',
    'Every response carries run: publication (\'\'|yes|no), withheld (true|false), branch_strategy (\'\'|shared|per-slice|none), continuation (\'\'|yes|no), route_requested (true|false), set (every change name in inventory order), active (the running slice name or null), pending (the unfinished names in order, the active one included), pending_other (the count of pending slices other than the active one), publish_pr_as_draft (true|false), and moves (the accepted gotos).',
    'publish_pr_as_draft is true when branch_strategy is shared or none and pending holds a slice other than the active one, whatever route that slice takes; false otherwise (per-slice, no recorded strategy, or no other pending slice). publication without value returns it with the rest of the run view.',
    'Lifetime of publication, withheld, branch_strategy, continuation, and route_requested: kept by a re-registration of the same change names, cleared by any other.',
  ],
});

module.exports = {
  machineId,
  initialState,
  transition,
  project,
  shouldResetDone,
  DIRECT_BUILD_STEPS,
  HELP,
};
