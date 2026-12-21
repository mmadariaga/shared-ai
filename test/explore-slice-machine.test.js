'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const slice = require('../sai-state/machines/explore-slice.js');
const registry = require('../sai-state/registry.js');

const SELECTOR = 'sai/commands/explore/steps/route-selector.md';

test('explore-slice@1 is registered with no explore-stage@1 alias and no Direct Build run machine', () => {
  assert.equal(slice.machineId, 'explore-slice@1');
  assert.ok(registry.has('explore-slice@1'), 'explore-slice@1 must be registered');
  assert.ok(registry.has('explore-idea@1'), 'explore-idea@1 must be registered');
  assert.equal(registry.get('explore-stage@1'), undefined, 'explore-stage@1 must have no alias');
  assert.equal(registry.has('direct-build-run@1'), false, 'the Direct Build run machine is retired');
});

test('the inventory waits at the route selector and every slice stays pending', () => {
  const initial = slice.project(slice.initialState);
  assert.equal(initial.snapshot.state.stage, 'idle');
  assert.equal(initial.next.follow, 'none');
  assert.deepEqual(initial.run, { set: [], pending: [] });

  const recorded = slice.transition(slice.initialState, { recordedList: ['first', 'second'] });
  assert.equal(recorded.rejected, undefined);
  assert.equal(recorded.state.stage, 'waiting');
  assert.equal(recorded.state.inventoryReady, true);
  assert.equal(recorded.state.inventoryVersion, 1);
  assert.equal(recorded.next.follow, SELECTOR);
  assert.deepEqual(recorded.run, { set: ['first', 'second'], pending: ['first', 'second'] });

  const replaced = slice.transition(recorded.state, { recordedList: ['third'] });
  assert.deepEqual(replaced.run, { set: ['third'], pending: ['third'] });
  assert.equal(replaced.state.inventoryVersion, 2);
});

test('route-choice needs a recorded inventory and changes no state', () => {
  const premature = slice.transition(slice.initialState, { intent: 'route-choice' });
  assert.equal(premature.rejected, 'INVENTORY_NOT_READY');
  assert.equal(premature.next.follow, 'none');

  const recorded = slice.transition(slice.initialState, { recordedList: ['first'] });
  const chosen = slice.transition(recorded.state, { intent: 'route-choice' });
  assert.equal(chosen.rejected, undefined);
  assert.deepEqual(chosen.state, recorded.state);
  assert.equal(chosen.next.follow, SELECTOR);
});

test('status returns the run view and records nothing', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['first', 'second'] });
  const status = slice.transition(recorded.state, { intent: 'status' });
  assert.equal(status.rejected, undefined);
  assert.deepEqual(status.state, recorded.state);
  assert.deepEqual(status.run, { set: ['first', 'second'], pending: ['first', 'second'] });
});

test('every retired route intent is rejected without changing the state', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['first'] });
  for (const intent of ['direct-build', 'plan', 'auto-continue', 'resume-direct-build', 'complete', 'fail', 'cancel', 'goto',
    'publication', 'publication-withhold', 'continuation', 'route-request', 'branch-strategy']) {
    const result = slice.transition(recorded.state, { intent });
    assert.equal(result.rejected, 'READINESS_IS_NOT_INTENT', intent);
    assert.deepEqual(result.state, recorded.state, intent);
  }
  assert.equal(slice.transition(recorded.state, {}).rejected, 'READINESS_IS_NOT_INTENT');
  assert.equal(slice.transition(recorded.state, null).rejected, 'READINESS_IS_NOT_INTENT');
});

test('an amendment names a slice of the inventory and keeps the state', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['first', 'second'] });
  for (const amend_kind of ['metadata', 'content', undefined]) {
    const amended = slice.transition(recorded.state, { amend: 'second', amend_kind });
    assert.equal(amended.rejected, undefined, String(amend_kind));
    assert.deepEqual(amended.state, recorded.state);
  }
  assert.equal(slice.transition(recorded.state, { amend: 'other', amend_kind: 'content' }).rejected, 'UNKNOWN_SLICE');
  assert.equal(slice.transition(slice.initialState, { amend: 'first', amend_kind: 'content' }).rejected, 'UNKNOWN_SLICE');
});

test('a session stored with the retired Direct Build cursor fields reads as a waiting inventory', () => {
  const legacy = {
    stage: 'backfill', set: ['finished', 'current', 'later'], inventoryReady: true, inventoryVersion: 3,
    active: 'current', done: ['finished'], mode: 'direct-build', parked: { later: { mode: 'direct-build', stage: 'archive' } },
    publication: 'yes', branchStrategy: 'shared', continuation: 'yes', routeRequested: true, moves: [],
  };
  const projected = slice.project(legacy);
  assert.deepEqual(projected.snapshot.state, { stage: 'waiting', set: ['finished', 'current', 'later'], inventoryReady: true, inventoryVersion: 3 });
  assert.deepEqual(projected.run, { set: ['finished', 'current', 'later'], pending: ['finished', 'current', 'later'] });
  assert.equal(projected.next.follow, SELECTOR);
  assert.match(projected.next.hint, /^load and follow /);

  const idleWithSet = slice.project({ stage: 'idle', set: ['legacy-change'] });
  assert.equal(idleWithSet.snapshot.state.stage, 'waiting');
});

test('the help descriptor lists only the retained intents and rejections', () => {
  const intents = slice.HELP.intents.map(([name]) => name);
  assert.deepEqual(intents, ['route-choice', 'status']);
  assert.deepEqual(Object.keys(slice.HELP.rejections).sort(), ['BLOCKS_STALE', 'INVENTORY_NOT_READY', 'READINESS_IS_NOT_INTENT', 'UNKNOWN_SLICE']);
  assert.deepEqual(slice.HELP.stages, ['idle', 'waiting']);
});
