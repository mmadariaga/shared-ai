'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const idea = require('../sai-state/machines/explore-idea.js');

test('idea intent allowlist: banana and missing intent do not advance', () => {
  const banana = idea.transition(idea.initialState, { intent: 'banana' });
  assert.equal(banana.state.stage, 'explore-change');
  assert.equal(banana.rejected, 'READINESS_IS_NOT_INTENT');

  const missing = idea.transition(idea.initialState, {});
  assert.equal(missing.state.stage, 'explore-change');
  assert.equal(missing.rejected, 'READINESS_IS_NOT_INTENT');

  const emptyIntent = idea.transition(idea.initialState, { intent: '' });
  assert.equal(emptyIntent.state.stage, 'explore-change');
  assert.equal(emptyIntent.rejected, 'READINESS_IS_NOT_INTENT');
});

test('idea intent allowlist: next-step advances exactly one stage per emit', () => {
  const s2 = idea.transition(idea.initialState, { intent: 'next-step' });
  assert.equal(s2.state.stage, 'review-edge-cases');
  assert.ok(!('rejected' in s2));

  const s3 = idea.transition(s2.state, { intent: 'next-step' });
  assert.equal(s3.state.stage, 'implementation-details');
  assert.ok(!('rejected' in s3));

  const s4 = idea.transition(s3.state, { intent: 'next-step' });
  assert.equal(s4.state.stage, 'crystallize');
  assert.ok(!('rejected' in s4));
});

test('a recordedList is no longer an event: it is rejected at every stage and records nothing', () => {
  for (const stage of ['explore-change', 'poc-lane', 'review-edge-cases', 'implementation-details', 'crystallize']) {
    for (const recordedList of [['a'], []]) {
      const emitted = idea.transition({ stage }, { recordedList });
      assert.equal(emitted.rejected, 'READINESS_IS_NOT_INTENT', stage);
      assert.equal(emitted.state.stage, stage);
      assert.deepEqual(emitted.state, idea.project({ stage }).snapshot.state);
    }
  }
});

test('an intent-less emit at review-edge-cases no longer advances, whatever was stored before', () => {
  const legacy = { stage: 'review-edge-cases', edgeCaseList: [] };
  for (const signal of [{}, { intent: '' }, { intent: null }]) {
    const emitted = idea.transition(legacy, signal);
    assert.equal(emitted.state.stage, 'review-edge-cases');
    assert.equal(emitted.rejected, 'READINESS_IS_NOT_INTENT');
  }
});

test('old stored state with the retired fields loads and drops them', () => {
  const legacy = {
    exploration: 'active',
    stage: 'implementation-details',
    ideaList: ['a'],
    candidateList: ['C1'],
    edgeCaseList: ['E1'],
    implementationDetailsList: [],
    pocLane: true,
    sections: {
      'explore-change': { state: 'agreed', source: 'issue' },
      'review-edge-cases': { state: 'agreed', source: 'conversation' },
      'implementation-details': { state: 'open', source: null },
    },
    moves: [],
  };
  const projected = idea.project(legacy).snapshot.state;
  assert.deepEqual(projected, {
    exploration: 'active',
    stage: 'implementation-details',
    sections: {
      'explore-change': { state: 'agreed' },
      'review-edge-cases': { state: 'agreed' },
      'implementation-details': { state: 'open' },
    },
    moves: [],
  });
  const advanced = idea.transition(legacy, { intent: 'next-step' });
  assert.equal(advanced.state.stage, 'crystallize');
  assert.deepEqual(Object.keys(advanced.state).sort(), ['exploration', 'moves', 'sections', 'stage']);
});

test('poc-lane enters the conditional stage from explore-change and agrees the explore-change section', () => {
  const lane = idea.transition(idea.initialState, { intent: 'poc-lane' });

  assert.equal(lane.state.stage, 'poc-lane');
  assert.equal(lane.next.follow, 'sai/commands/explore/steps/poc-lane.md');
  assert.match(lane.next.hint, /^load and follow /);
  assert.ok(!('rejected' in lane));
  assert.deepEqual(lane.state.sections['explore-change'], { state: 'agreed' });
  assert.equal(lane.state.sections['review-edge-cases'].state, 'open');
  assert.equal(lane.state.sections['implementation-details'].state, 'open');
});

test('the lane is left by ordinary next-step advancement into review-edge-cases', () => {
  const lane = idea.transition(idea.initialState, { intent: 'poc-lane' });
  const back = idea.transition(lane.state, { intent: 'next-step' });

  assert.equal(back.state.stage, 'review-edge-cases');
  assert.equal(back.next.follow, 'sai/commands/explore/steps/review-edge-cases.md');
  assert.ok(!('rejected' in back));
});

test('ordinary advancement from explore-change skips the conditional POC stage', () => {
  const skipped = idea.transition(idea.initialState, { intent: 'next-step' });
  assert.equal(skipped.state.stage, 'review-edge-cases');
});

test('the lane pointer is re-derived from persisted state, not only from the entry emit', () => {
  // bin/sai-state.js overwrites the wire pointer with project(persistedState),
  // so a stage that lives only in the transition result would be lost on write.
  const lane = idea.transition(idea.initialState, { intent: 'poc-lane' });

  const projected = idea.project(lane.state);
  assert.equal(projected.next.follow, 'sai/commands/explore/steps/poc-lane.md');
  assert.equal(projected.snapshot.state.stage, 'poc-lane');

  // An interrupting non-advancing emit keeps the lane pointer.
  const parked = idea.transition(lane.state, {});
  assert.equal(parked.rejected, 'READINESS_IS_NOT_INTENT');
  assert.equal(parked.next.follow, 'sai/commands/explore/steps/poc-lane.md');
});

test('the lane entry intent is rejected outside the explore-change stage', () => {
  for (const stage of ['review-edge-cases', 'implementation-details', 'crystallize']) {
    const late = idea.transition({ stage }, { intent: 'poc-lane' });
    assert.equal(late.state.stage, stage);
    assert.equal(late.rejected, 'READINESS_IS_NOT_INTENT');
  }

  // The retired routing intent is just an unknown intent now.
  const retired = idea.transition({ stage: 'crystallize' }, { intent: 'crystallize-resume' });
  assert.equal(retired.state.stage, 'crystallize');
  assert.equal(retired.rejected, 'READINESS_IS_NOT_INTENT');
  assert.equal(retired.next.follow, 'sai/commands/explore/steps/crystallization-protocol.md');
});

test('the late entry intent enters the same lane from stages 2 through 4 without touching agreed sections', () => {
  const agreed = {
    'explore-change': { state: 'agreed' },
    'review-edge-cases': { state: 'agreed' },
    'implementation-details': { state: 'agreed' },
  };
  for (const stage of ['review-edge-cases', 'implementation-details', 'crystallize']) {
    const late = idea.transition({ stage, sections: agreed }, { intent: 'poc-lane-late' });

    assert.equal(late.state.stage, 'poc-lane');
    assert.equal(late.next.follow, 'sai/commands/explore/steps/poc-lane.md');
    assert.ok(!('rejected' in late));
    assert.deepEqual(late.state.sections, agreed);

    // The lane closes back into stage 2 whichever stage it was entered from.
    const back = idea.transition(late.state, { intent: 'next-step' });
    assert.equal(back.state.stage, 'review-edge-cases');
    assert.deepEqual(back.state.sections, agreed);
  }
});

test('the late entry intent is rejected at stage 1 and inside the lane itself', () => {
  const atStage1 = idea.transition(idea.initialState, { intent: 'poc-lane-late' });
  assert.equal(atStage1.state.stage, 'explore-change');
  assert.equal(atStage1.rejected, 'READINESS_IS_NOT_INTENT');

  const lane = idea.transition(idea.initialState, { intent: 'poc-lane' });
  const reEntry = idea.transition(lane.state, { intent: 'poc-lane-late' });
  assert.equal(reEntry.state.stage, 'poc-lane');
  assert.equal(reEntry.rejected, 'READINESS_IS_NOT_INTENT');
});

test('an unrecognized or missing intent never advances from stages 2 and 3', () => {
  for (const stage of ['review-edge-cases', 'implementation-details']) {
    const start = { stage };

    for (const signal of [{ intent: 'banana' }, { intent: 'crystallize-resume' }, { intent: 'poc-lane' }, {}, { intent: '' }]) {
      const emitted = idea.transition(start, signal);
      assert.equal(emitted.state.stage, stage);
      assert.equal(emitted.rejected, 'READINESS_IS_NOT_INTENT');
    }

    const explicit = idea.transition(start, { intent: 'next-step' });
    assert.ok(!('rejected' in explicit));
    assert.notEqual(explicit.state.stage, stage);

    const late = idea.transition(start, { intent: 'poc-lane-late' });
    assert.equal(late.state.stage, 'poc-lane');
    assert.ok(!('rejected' in late));
  }
});

const SEED = {
  sections: {
    'explore-change': { state: 'agreed' },
    'review-edge-cases': { state: 'agreed' },
    'implementation-details': { state: 'agreed' },
  },
};

test('section seeding records only the state without moving the stage', () => {
  const seeded = idea.transition(idea.initialState, SEED);

  assert.ok(!('rejected' in seeded));
  assert.equal(seeded.state.stage, 'explore-change');
  assert.deepEqual(seeded.state.sections, SEED.sections);
  assert.deepEqual(Object.keys(seeded.state).sort(), ['exploration', 'moves', 'sections', 'stage']);
});

test('malformed section events, including a source or a list, are rejected and change nothing', () => {
  for (const bad of [
    { sections: { crystallize: { state: 'agreed' } } },
    { sections: { 'review-edge-cases': { state: 'done' } } },
    { sections: { 'review-edge-cases': {} } },
    { sections: { 'review-edge-cases': { state: 'agreed', source: 'issue' } } },
    { sections: { 'review-edge-cases': { state: 'open', source: 'conversation' } } },
    { sections: { 'review-edge-cases': { state: 'open', list: ['E1'] } } },
    { sections: { 'implementation-details': { state: 'agreed', list: [] } } },
    { sections: { 'explore-change': { state: 'agreed' }, 'review-edge-cases': { state: 'agreed', source: 'issue' } } },
    { sections: { 'review-edge-cases': [] } },
    { sections: [] },
  ]) {
    const rejected = idea.transition(idea.initialState, bad);
    assert.equal(rejected.rejected, 'SECTIONS_INVALID', JSON.stringify(bad));
    assert.deepEqual(rejected.state, idea.project(idea.initialState).snapshot.state);
  }
});

test('goto moves forward to crystallize once every section is agreed, and records the move', () => {
  const seeded = idea.transition(idea.initialState, SEED).state;
  const moved = idea.transition(seeded, { intent: 'goto', target: 'crystallize', reason: 'user-request', received_at: '2026-11-20T10:00:00+01:00' });

  assert.ok(!('rejected' in moved));
  assert.equal(moved.state.stage, 'crystallize');
  assert.equal(moved.next.follow, 'sai/commands/explore/steps/crystallization-protocol.md');
  assert.deepEqual(moved.run.moves, [{ target: 'crystallize', reason: 'user-request', received_at: '2026-11-20T10:00:00+01:00' }]);
  assert.deepEqual(idea.project(moved.state).run, moved.run);
});

test('E2: a forward goto whose preconditions fail names every absent section and changes nothing', () => {
  const seeded = idea.transition(idea.initialState, { sections: { 'explore-change': { state: 'agreed' } } }).state;
  const rejected = idea.transition(seeded, { intent: 'goto', target: 'crystallize', reason: 'user-request' });

  assert.equal(rejected.rejected, 'MISSING_PRECONDITIONS');
  assert.deepEqual(rejected.missing, ['review-edge-cases', 'implementation-details']);
  assert.equal(rejected.resume_at, 'review-edge-cases');
  assert.equal(rejected.state.stage, 'explore-change');
  assert.deepEqual(rejected.run.moves, [], 'a rejected goto records nothing');
  assert.deepEqual(rejected.state.sections, seeded.sections);

  const fresh = idea.transition(idea.initialState, { intent: 'goto', target: 'implementation-details', reason: 'correction' });
  assert.deepEqual(fresh.missing, ['explore-change', 'review-edge-cases']);
});

test('E1: a goto toward a route start or route step is past the ceiling; unknown targets and reasons are rejected', () => {
  for (const target of ['direct-build', 'build-implement', 'archive', 'pending']) {
    const past = idea.transition(idea.initialState, { intent: 'goto', target, reason: 'user-request' });
    assert.equal(past.rejected, 'GOTO_PAST_CEILING', target);
  }
  assert.equal(idea.transition(idea.initialState, { intent: 'goto', target: 'nowhere', reason: 'user-request' }).rejected, 'GOTO_UNKNOWN_TARGET');
  for (const target of ['plan', 'sai-1', 'sai-2', 'implement']) assert.equal(idea.transition(idea.initialState, { intent: 'goto', target, reason: 'user-request' }).rejected, 'GOTO_UNKNOWN_TARGET', target);
  assert.equal(idea.transition(idea.initialState, { intent: 'goto', target: 'poc-lane', reason: 'user-request' }).rejected, 'GOTO_UNKNOWN_TARGET');
  for (const reason of [undefined, 'because', '']) {
    assert.equal(idea.transition(idea.initialState, { intent: 'goto', target: 'crystallize', reason }).rejected, 'GOTO_REASON_INVALID');
  }
  const here = idea.transition(idea.initialState, { intent: 'goto', target: 'explore-change', reason: 'correction' });
  assert.equal(here.rejected, 'GOTO_ALREADY_AT_TARGET');
});

test('E3: a backward goto is always accepted and later sections keep their agreed state', () => {
  const seeded = idea.transition(idea.initialState, SEED).state;
  const atCrystallize = idea.transition(seeded, { intent: 'goto', target: 'crystallize', reason: 'user-request' }).state;
  const back = idea.transition(atCrystallize, { intent: 'goto', target: 'explore-change', reason: 'correction' });

  assert.ok(!('rejected' in back));
  assert.equal(back.state.stage, 'explore-change');
  assert.deepEqual(back.state.sections, seeded.sections);
  assert.equal(back.run.moves.length, 2);

  // The next forward move skips every stage whose section is still agreed.
  const forward = idea.transition(back.state, { intent: 'next-step' });
  assert.equal(forward.state.stage, 'crystallize');
});

test('E4: after a backward goto, reopening sections is the sections event, and next-step re-agrees the stage it closes', () => {
  const seeded = idea.transition(idea.initialState, SEED).state;
  const atCrystallize = idea.transition(seeded, { intent: 'goto', target: 'crystallize', reason: 'user-request' }).state;
  const back = idea.transition(atCrystallize, { intent: 'goto', target: 'explore-change', reason: 'correction' }).state;

  const reopened = idea.transition(back, {
    sections: {
      'explore-change': { state: 'open' },
      'review-edge-cases': { state: 'open' },
      'implementation-details': { state: 'open' },
    },
  });
  assert.ok(!('rejected' in reopened));

  const next = idea.transition(reopened.state, { intent: 'next-step' });
  assert.equal(next.state.stage, 'review-edge-cases', 'the reopened stage is discussed again');
  assert.deepEqual(next.state.sections['explore-change'], { state: 'agreed' });
});

test('E8: marking one section open reopens only that stage on the next forward move', () => {
  const seeded = idea.transition(idea.initialState, SEED).state;
  const marked = idea.transition(seeded, { sections: { 'implementation-details': { state: 'open' } } }).state;
  const forward = idea.transition(marked, { intent: 'next-step' });

  assert.equal(forward.state.stage, 'implementation-details');
  assert.equal(marked.sections['review-edge-cases'].state, 'agreed');
});

test('E5: a section agrees through the user confirmation of next-step', () => {
  const start = idea.project(idea.initialState).snapshot.state;
  assert.equal(start.sections['explore-change'].state, 'open');
  assert.equal(idea.transition(start, { intent: 'goto', target: 'review-edge-cases', reason: 'user-request' }).rejected, 'MISSING_PRECONDITIONS');

  const confirmed = idea.transition(start, { intent: 'next-step' }).state;
  assert.deepEqual(confirmed.sections['explore-change'], { state: 'agreed' });
});

test('the retired issue-shortcut intent is an unknown intent', () => {
  const retired = idea.transition(idea.initialState, { intent: 'issue-shortcut' });

  assert.equal(retired.rejected, 'READINESS_IS_NOT_INTENT');
  assert.equal(retired.state.stage, 'explore-change');
});
