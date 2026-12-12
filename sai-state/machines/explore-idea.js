'use strict';

const machineId = 'explore-idea@1';

// `poc-lane` is a CONDITIONAL stage. It sits between `explore-change` and
// `review-edge-cases` and belongs to an idea's progression only when the
// uncertainty axis fired at the close of stage 1 and the user took the POC,
// or when the user asked for the lane explicitly from a later stage.
// Ordinary advancement never enters it: it is entered exclusively by one of
// its entry intents, and `next-step` from `explore-change` skips straight to
// `review-edge-cases`.
const STAGES = Object.freeze(['explore-change', 'poc-lane', 'review-edge-cases', 'implementation-details', 'crystallize']);

const CONDITIONAL_STAGES = Object.freeze(['poc-lane']);

const COMMON_STEP = 'sai/commands/explore/steps/common.md';

const CRYSTALLIZATION_STEP = 'sai/commands/explore/steps/crystallization-protocol.md';
const POC_LANE_STEP = 'sai/commands/explore/steps/poc-lane.md';

const STAGE_FILES = Object.freeze({
  'explore-change': 'sai/commands/explore/steps/common.md',
  'poc-lane': POC_LANE_STEP,
  'review-edge-cases': 'sai/commands/explore/steps/review-edge-cases.md',
  'implementation-details': 'sai/commands/explore/steps/implementation-details.md',
  crystallize: CRYSTALLIZATION_STEP,
});

// intent -> { the stages the intent is valid at, the conditional stage it enters }
// `poc-lane` is the stage-1 close entry, taken from the automatic go/no-go.
// `poc-lane-late` is the explicit user-invoked entry available from stages 2
// through 4; it enters the same conditional stage from wherever the
// progression currently sits, and leaving the lane returns to
// `review-edge-cases` through ordinary advancement like any other lane run.
const CONDITIONAL_ENTRIES = Object.freeze({
  'poc-lane': { from: Object.freeze(['explore-change']), stage: 'poc-lane' },
  'poc-lane-late': {
    from: Object.freeze(['review-edge-cases', 'implementation-details', 'crystallize']),
    stage: 'poc-lane',
  },
});

// The stage order is a default path, not a gate: the machine guards what each
// stage requires. A section is the data a stage produces; the store keeps only
// its state (`agreed` or `open`). Free text never enters the store.
const SECTION_STAGES = Object.freeze(['explore-change', 'review-edge-cases', 'implementation-details']);
const SECTION_STATES = Object.freeze(['agreed', 'open']);

// The per-stage preconditions, as data: the sections that must be `agreed` to
// be at a stage. `goto` checks them on a forward move; a backward move needs
// none.
const PRECONDITIONS = Object.freeze({
  'explore-change': Object.freeze([]),
  'review-edge-cases': Object.freeze(['explore-change']),
  'implementation-details': Object.freeze(['explore-change', 'review-edge-cases']),
  crystallize: Object.freeze(['explore-change', 'review-edge-cases', 'implementation-details']),
});

const GOTO_INTENT = 'goto';
const GOTO_REASONS = Object.freeze(['user-request', 'correction']);

// Targets that belong to `explore-slice@1`: a route start or a route step lies
// past the route selector, which no forward move crosses.
const PAST_CEILING_TARGETS = Object.freeze(['direct-build', 'build-implement', 'backfill', 'archive', 'pending', 'waiting']);

// The exploration's own life, apart from its stage: `active` is the exploration
// the explore contract governs, `paused` keeps every stage, section, and move
// while the contract is suspended, and `closed` is the mark an ended
// exploration leaves so a context compaction or the load receipt left in the
// chat never reopens it. Only a new invocation (`sai-state reset`) leaves
// `closed`; only the `resume` intent leaves `paused`.
const EXPLORATIONS = Object.freeze(['active', 'paused', 'closed']);
const PAUSE_INTENT = 'pause';
const RESUME_INTENT = 'resume';
const CLOSE_INTENT = 'close-explore';
const STATUS_INTENT = 'status';

const initialState = Object.freeze({
  exploration: 'active',
  stage: 'explore-change',
  sections: Object.freeze({
    'explore-change': Object.freeze({ state: 'open' }),
    'review-edge-cases': Object.freeze({ state: 'open' }),
    'implementation-details': Object.freeze({ state: 'open' }),
  }),
  moves: Object.freeze([]),
});

function cloneSections(src) {
  const sections = {};
  const raw = src && typeof src === 'object' && !Array.isArray(src) ? src : {};
  for (const stage of SECTION_STAGES) {
    const entry = raw[stage] && typeof raw[stage] === 'object' ? raw[stage] : {};
    sections[stage] = { state: SECTION_STATES.includes(entry.state) ? entry.state : 'open' };
  }
  return sections;
}

// Accepted moves, oldest first. Identifiers only: the target, its reason, and
// the time the CLI received the event.
function cloneMoves(src) {
  if (!Array.isArray(src)) return [];
  return src
    .filter((move) => move && typeof move === 'object' && typeof move.target === 'string' && GOTO_REASONS.includes(move.reason))
    .map((move) => ({ target: move.target, reason: move.reason, received_at: typeof move.received_at === 'string' ? move.received_at : null }));
}

// Only the known fields survive: a stored session written before the lists and
// section sources were retired loads with those fields dropped.
function cloneState(state) {
  const src = state && typeof state === 'object' ? state : {};
  const exploration = EXPLORATIONS.includes(src.exploration) ? src.exploration : 'active';
  const stage = typeof src.stage === 'string' ? src.stage : STAGES[0];
  const sections = cloneSections(src.sections);
  const moves = cloneMoves(src.moves);
  return { exploration, stage, sections, moves };
}

// Identifiers only: the accepted moves travel to the closing report as this view,
// and `exploration` is the one value a turn reads to know whether the explore
// contract governs it.
function viewOf(current) {
  return { exploration: current.exploration, moves: current.moves.map((move) => Object.assign({}, move)) };
}

function agreeSection(state, stage) {
  state.sections[stage] = { state: 'agreed' };
}

// Stage-static first vs repeat. Skip-fetch is the chat loaded-set, not this table.
const STAGE_HINTS = Object.freeze({
  'explore-change': 'load',
  'poc-lane': 'load',
  'review-edge-cases': 'load',
  'implementation-details': 'load',
  crystallize: 'load',
});

function hintText(kind, follow) {
  if (kind === 'follow') return 'follow the instructions of ' + follow;
  return 'load and follow ' + follow;
}

function hintFor(stage, follow) {
  return hintText(STAGE_HINTS[stage] || 'load', follow);
}

function nextFor(stage) {
  const follow = STAGE_FILES[stage] || COMMON_STEP;
  return { follow, hint: hintFor(stage, follow) };
}

// A paused or closed exploration has no step to follow: the pointer names the
// common step only so the response keeps its shape, and the hint says the
// explore contract is not in force.
function pointerFor(current) {
  if (current.exploration === 'paused') {
    return { follow: COMMON_STEP, hint: 'the exploration is paused: follow no explore step until the user resumes it' };
  }
  if (current.exploration === 'closed') {
    return { follow: COMMON_STEP, hint: 'the exploration is closed: follow no explore step; a new /sai-explore invocation starts a new one' };
  }
  return nextFor(current.stage);
}

function advanceState(current) {
  const idx = STAGES.indexOf(current.stage);
  const next = cloneState(current);
  let stage = current.stage;
  if (idx !== -1) {
    // Ordinary advancement steps over every conditional stage; a conditional
    // stage is reached only through its own entry intent.
    let i = idx + 1;
    while (i < STAGES.length && CONDITIONAL_STAGES.includes(STAGES[i])) i += 1;
    // The user's confirmation that closes a stage agrees its section.
    if (next.sections[current.stage]) agreeSection(next, current.stage);
    // A stage whose section is still agreed is skipped (E3), except when the
    // progression leaves the POC lane: that always returns to the edge cases.
    if (current.stage !== 'poc-lane') {
      while (i < STAGES.length - 1 && next.sections[STAGES[i]] && next.sections[STAGES[i]].state === 'agreed') {
        i += 1;
        while (i < STAGES.length && CONDITIONAL_STAGES.includes(STAGES[i])) i += 1;
      }
    }
    stage = i >= STAGES.length ? STAGES[STAGES.length - 1] : STAGES[i];
  }
  return Object.assign(next, { stage });
}

const ADVANCE_INTENT = 'next-step';

function isAdvanceIntent(signal) {
  return Boolean(signal && typeof signal === 'object' && signal.intent === ADVANCE_INTENT);
}

function project(state) {
  const current = cloneState(state);
  return {
    snapshot: { state: cloneState(current), machineId },
    next: pointerFor(current),
    run: viewOf(current),
  };
}

function result(state, extra) {
  const next = {
    state,
    snapshot: { state: cloneState(state), machineId },
    next: pointerFor(state),
    run: viewOf(state),
  };
  return extra ? Object.assign(next, extra) : next;
}

// Section recording: `{ sections: { <stage>: { state } } }`. It records the
// state of each named section without moving the stage. Any other key in an
// entry, an unknown stage, or an unknown state makes the event invalid, and an
// invalid event changes nothing.
function recordSections(current, recorded) {
  if (!recorded || typeof recorded !== 'object' || Array.isArray(recorded)) return null;
  const next = cloneState(current);
  for (const stage of Object.keys(recorded)) {
    const entry = recorded[stage];
    if (!SECTION_STAGES.includes(stage) || !entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
    if (Object.keys(entry).some((key) => key !== 'state')) return null;
    if (!SECTION_STATES.includes(entry.state)) return null;
    next.sections[stage] = { state: entry.state };
  }
  return next;
}

// `goto`: moves to any stage whose preconditions hold. A backward move is
// always accepted and keeps every section as it is (E3); a forward move needs
// the target's preconditions and stops at `crystallize`, the ceiling of this
// machine (E1); a failed check names each absent section and the earliest
// stage that owns one (E2) and leaves the state unchanged.
function goto(current, sig) {
  const unchanged = (rejected, extra) => result(cloneState(current), Object.assign({ rejected }, extra));
  if (!GOTO_REASONS.includes(sig.reason)) return unchanged('GOTO_REASON_INVALID');
  const target = sig.target;
  if (typeof target !== 'string' || !Object.prototype.hasOwnProperty.call(PRECONDITIONS, target)) {
    return unchanged(PAST_CEILING_TARGETS.includes(target) ? 'GOTO_PAST_CEILING' : 'GOTO_UNKNOWN_TARGET');
  }
  const from = STAGES.indexOf(current.stage);
  const to = STAGES.indexOf(target);
  if (from === to) return unchanged('GOTO_ALREADY_AT_TARGET');
  if (to > from) {
    const missing = PRECONDITIONS[target].filter((stage) => current.sections[stage].state !== 'agreed');
    if (missing.length > 0) return unchanged('MISSING_PRECONDITIONS', { missing, resume_at: missing[0] });
  }
  const moved = cloneState(current);
  moved.stage = target;
  moved.moves = moved.moves.concat([{ target, reason: sig.reason, received_at: typeof sig.received_at === 'string' ? sig.received_at : null }]);
  return result(moved);
}

// Pause, resume, and close act on the exploration, not on its stage. `status`
// reads the exploration and changes nothing, so a turn that must know whether
// the explore contract governs it can ask in any exploration. A paused
// exploration keeps every section and move and accepts only `resume`;
// a closed one keeps no explore state and accepts nothing, so a late event can
// neither revive it nor record into it. An exploration that is not paused has
// nothing to resume. Returns null for every other event: the stage machine
// below handles it.
function explorationTransition(current, sig) {
  if (sig.intent === STATUS_INTENT) return result(cloneState(current));
  if (current.exploration === 'closed') return result(cloneState(current), { rejected: 'EXPLORATION_CLOSED' });
  if (current.exploration === 'paused') {
    if (sig.intent !== RESUME_INTENT) return result(cloneState(current), { rejected: 'EXPLORATION_PAUSED' });
    return result(Object.assign(cloneState(current), { exploration: 'active' }));
  }
  if (sig.intent === RESUME_INTENT) return result(cloneState(current), { rejected: 'NOT_PAUSED' });
  if (sig.intent === PAUSE_INTENT) return result(Object.assign(cloneState(current), { exploration: 'paused' }));
  if (sig.intent === CLOSE_INTENT) return result(Object.assign(cloneState(initialState), { exploration: 'closed' }));
  return null;
}

function transition(state, signal) {
  const current = cloneState(state);
  const sig = signal && typeof signal === 'object' ? signal : {};

  const lifecycle = explorationTransition(current, sig);
  if (lifecycle) return lifecycle;

  // Section recording (issue seeding and deviation marking): records the state
  // of each named section without moving the stage.
  if (sig.sections !== undefined) {
    const recorded = recordSections(current, sig.sections);
    if (recorded === null) return result(cloneState(current), { rejected: 'SECTIONS_INVALID' });
    return result(recorded);
  }

  if (sig.intent === GOTO_INTENT) return goto(current, sig);

  // Conditional-stage entry: a declared entry intent emitted at one of its own
  // originating stages moves the progression into the conditional stage, leaving
  // every later section as it is. Emitted at any other stage it is not a valid
  // advance intent and falls through to the rejection below.
  const entry = typeof sig.intent === 'string' ? CONDITIONAL_ENTRIES[sig.intent] : undefined;
  if (entry && entry.from.includes(current.stage)) {
    const entered = Object.assign(cloneState(current), { stage: entry.stage });
    // Taking the lane at the close of stage 1 confirms the stage-1 section.
    if (current.stage === 'explore-change') agreeSection(entered, 'explore-change');
    return result(entered);
  }

  // Intent allowlist: only the exact `next-step` intent advances. Any other
  // event (a stray intent, a missing or empty one, or a retired recordedList)
  // stays put with the in-band rejection, mirroring explore-slice.js.
  if (!isAdvanceIntent(sig)) {
    return result(cloneState(current), { rejected: 'READINESS_IS_NOT_INTENT' });
  }

  return result(advanceState(current));
}

// `sai-state --help explore-idea@1`.
const HELP = Object.freeze({
  summary: 'the pre-crystallization stages of /sai-explore and the life of the exploration.',
  stages: STAGES.slice(),
  intents: [
    ['next-step', 'the only advance: agrees the section of the stage it closes and moves to the next stage, skipping every stage whose section is still agreed (leaving poc-lane always returns to review-edge-cases); ordinary advancement never enters poc-lane'],
    ['poc-lane', 'at explore-change: enters the conditional poc-lane stage and agrees the explore-change section'],
    ['poc-lane-late', 'at review-edge-cases, implementation-details, or crystallize: enters poc-lane; every section stays'],
    ['goto   --set target=<explore-change|review-edge-cases|implementation-details|crystallize> --set reason=<user-request|correction>',
      'moves to the target: backward always, keeping every section; forward only when every earlier section is agreed, and never past crystallize. An accepted move is recorded in run.moves as {target, reason, received_at}'],
    ['pause', 'the exploration becomes paused; every stage, section, and move stays'],
    ['resume', 'a paused exploration becomes active at the stage it was paused in'],
    ['close-explore', 'the exploration becomes closed and the stage, sections, and moves return to their initial values; only a reset leaves closed'],
    ['status', 'reads the exploration (run.exploration) and changes nothing, in any exploration'],
  ],
  events: [
    ['{"sections": {"<stage>": {"state": "agreed|open"}}}   (input file)',
      'records only the state of each named section (explore-change, review-edge-cases, implementation-details) without moving the stage'],
  ],
  rejections: {
    READINESS_IS_NOT_INTENT: 'an event that carries no valid intent for the stage, an intent-less one included: nothing advances',
    SECTIONS_INVALID: 'a sections event with an unknown stage, an unknown state, or any key other than state',
    MISSING_PRECONDITIONS: 'a forward goto whose earlier sections are not all agreed; missing lists each absent section and resume_at the earliest stage that owns one',
    GOTO_PAST_CEILING: 'a goto to a route start or a route step: no goto crosses the route selector',
    GOTO_UNKNOWN_TARGET: 'a goto to a target the machine does not know',
    GOTO_ALREADY_AT_TARGET: 'a goto to the current stage',
    GOTO_REASON_INVALID: 'a goto whose reason is not user-request or correction',
    EXPLORATION_PAUSED: 'while paused, every event but resume and status',
    EXPLORATION_CLOSED: 'while closed, every event but status',
    NOT_PAUSED: 'resume while the exploration is active',
  },
  notes: [
    'Every response carries run: {exploration, moves}. A rejected event records nothing.',
    'An accepted backward goto from crystallize after blocks were registered locks the route intents of explore-slice@1 (BLOCKS_STALE).',
  ],
});

module.exports = { machineId, initialState, transition, project, STAGES, PRECONDITIONS, SECTION_STAGES, EXPLORATIONS, HELP };
