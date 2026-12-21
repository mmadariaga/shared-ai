'use strict';

const machineId = 'explore-slice@1';

const IDLE_STAGE = 'idle';
const WAITING_STAGE = 'waiting';

const ROUTE_SELECTOR_STEP = 'sai/commands/explore/steps/route-selector.md';

const STAGE_FILES = Object.freeze({
  idle: 'none',
  waiting: ROUTE_SELECTOR_STEP,
});

const initialState = Object.freeze({
  stage: IDLE_STAGE,
  set: [],
  inventoryReady: false,
  inventoryVersion: 0,
});

// Older records also carry the retired Direct Build cursor fields (`active`, `done`, `parked`, the set-wide answers); the
// clone drops them, so an upgraded session reads as a recorded inventory that waits for the route question.
function cloneState(state) {
  const src = state && typeof state === 'object' ? state : {};
  const set = Array.isArray(src.set) ? src.set.slice() : [];
  const inventoryReady = src.inventoryReady === true || set.length > 0;
  const inventoryVersion = Number.isSafeInteger(src.inventoryVersion) && src.inventoryVersion >= 0 ? src.inventoryVersion : 0;
  return { stage: inventoryReady ? WAITING_STAGE : IDLE_STAGE, set, inventoryReady, inventoryVersion };
}

// Identifiers only: the full inventory in crystallization order. Every slice is pending: no route runs inside Explore.
function viewOf(current) {
  return { set: current.set.slice(), pending: current.set.slice() };
}

function nextFor(stage) {
  const follow = STAGE_FILES[stage] || ROUTE_SELECTOR_STEP;
  const hint = follow === 'none' ? 'no step before crystallization inventory is recorded' : 'load and follow ' + follow;
  return { follow, hint };
}

function outcome(current, rejected) {
  const state = cloneState(current);
  const result = {
    state,
    snapshot: { state: cloneState(state), machineId },
    next: nextFor(state.stage),
    run: viewOf(state),
  };
  if (rejected) result.rejected = rejected;
  return result;
}

function hasIntent(signal) {
  return Boolean(signal && typeof signal === 'object' && typeof signal.intent === 'string' && signal.intent.length > 0);
}

function project(state) {
  const current = cloneState(state);
  return {
    snapshot: { state: cloneState(current), machineId },
    next: nextFor(current.stage),
    run: viewOf(current),
  };
}

function transition(state, signal) {
  const current = cloneState(state);
  const sig = signal && typeof signal === 'object' ? signal : {};

  // Inventory recording: a recordedList replaces `set`. Slice names persist in stage machine state; only the `set` and
  // `pending` fields of the run view carry them.
  if (Array.isArray(sig.recordedList)) {
    current.set = sig.recordedList.slice();
    current.inventoryReady = true;
    current.inventoryVersion += 1;
    current.stage = WAITING_STAGE;
    return outcome(current);
  }

  // Single-slice amendment: the block emit's `--amend` validates one block and asks whether the named slice is in the
  // inventory. Nothing else changes: no route state depends on a slice's content.
  if (typeof sig.amend === 'string') {
    if (!current.inventoryReady || current.set.indexOf(sig.amend) === -1) return outcome(current, 'UNKNOWN_SLICE');
    return outcome(current);
  }

  if (!hasIntent(signal)) return outcome(current, 'READINESS_IS_NOT_INTENT');

  // The coordinator emits this after one valid native-picker answer, right before it prints a hand-off; the CLI rejects
  // it while a stored block may be stale. It changes no state.
  if (sig.intent === 'route-choice') {
    if (!current.inventoryReady) return outcome(current, 'INVENTORY_NOT_READY');
    return outcome(current);
  }

  // Reads the run view after a compaction and records nothing.
  if (sig.intent === 'status') return outcome(current);

  return outcome(current, 'READINESS_IS_NOT_INTENT');
}

// `sai-state --help explore-slice@1`.
const HELP = Object.freeze({
  summary: 'the slice inventory of /sai-explore after crystallization: the ordered change names the route question hands off.',
  stages: [IDLE_STAGE, WAITING_STAGE],
  intents: [
    ['route-choice', 'after one valid route-picker answer at waiting: accepted while the inventory is recorded and no stored block is stale; it changes no state and precedes the hand-off'],
    ['status', 'records nothing and returns the run view'],
  ],
  events: [
    ['--document-file <path> [--verdicts-file <path>] ...', 'registers the change document set (validated by change-document.js) as the ordered inventory, in dependency order. Accepted only while explore-idea@1 is at crystallize (otherwise INVALID_EVENT, reason STAGE_NOT_CRYSTALLIZE). A non-dispatchable set exits 1 with validation and records nothing. Empties the stale-blocks list'],
    ['--amend <change-name> --document-file <path> [--verdicts-file <path>] [--change-verdicts-file <path>]', 'replaces one slice\'s stored document; answers amend_kind: metadata (no content change: only the Backlog origin or Explore origin lines changed, or every changed hunk is judged typographic in the change verdicts file) or content (any other change). Removes the slice from the stale-blocks list. INVALID_EVENT reasons: AMEND_CHANGE_VERDICTS_REQUIRED (changed hunks need a change verdicts file; the response carries hunks and comparison_hash, nothing is recorded), AMEND_CHANGE_VERDICTS_INVALID (the change verdicts file does not judge exactly those hunks or names another comparison_hash), AMEND_NAME_MISMATCH (the document names another change), AMEND_DOCUMENT_COUNT (not exactly one document), AMEND_DEPENDENCIES_INVALID (the amended set has a missing dependency or a cycle), AMEND_REQUIRES_SET_REEMISSION (the amendment changes the dependency order: register the whole set again)'],
    ['{"recordedList": [<change-name> ...]}', 'the inventory event the document emit derives; change names, never free text'],
  ],
  rejections: {
    READINESS_IS_NOT_INTENT: 'an event with no recognized intent',
    INVENTORY_NOT_READY: 'a route-choice before a complete inventory',
    UNKNOWN_SLICE: 'the named slice is not in the recorded inventory',
    BLOCKS_STALE: 'a route-choice while explore-idea@1 went back from crystallize after the documents were registered: amend every stored document or register the set again',
  },
  notes: [
    'Every response carries run: set (every change name in inventory order) and pending (the same names: every slice is pending, because no route runs inside Explore).',
  ],
});

module.exports = {
  machineId,
  initialState,
  transition,
  project,
  HELP,
};
