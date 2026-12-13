'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const slice = require('../sai-state/machines/explore-slice.js');
const registry = require('../sai-state/registry.js');

function selectRoute(state, intent, extra = {}) {
  const selector = slice.transition(state, { intent: 'route-choice' });
  if (selector.rejected) return selector;
  return slice.transition(selector.state, Object.assign({}, extra, { intent }));
}

test('explore-slice@1 is registered with no explore-stage@1 alias', () => {
  assert.equal(slice.machineId, 'explore-slice@1');
  assert.ok(registry.has('explore-slice@1'), 'explore-slice@1 must be registered');
  assert.ok(registry.has('explore-idea@1'), 'explore-idea@1 must be registered');
  assert.equal(registry.get('explore-stage@1'), undefined, 'explore-stage@1 must have no alias');
});

test('Direct Build exposes the picker after inventory recording but waits for its answer', () => {
  let state = slice.initialState;
  assert.equal(state.stage, 'idle');
  const premature = slice.transition(state, { intent: 'direct-build' });
  assert.equal(premature.rejected, 'INVENTORY_NOT_READY');
  assert.equal(premature.state.active, null);
  const recorded = slice.transition(state, { recordedList: ['a'] });
  assert.equal(recorded.state.stage, 'waiting');
  assert.equal(recorded.state.inventoryReady, true);
  assert.equal(recorded.next.follow, 'sai/commands/explore/steps/route-selector.md',
    'successful inventory recording exposes the route picker step');
  assert.equal(recorded.state.blockEmissionTurnClosed, true,
    'the route gate stays closed while the picker is only being presented');
  assert.equal(slice.transition(recorded.state, { intent: 'direct-build' }).rejected, 'ROUTE_CHOICE_REQUIRED');
  const choiceTurn = slice.transition(recorded.state, { intent: 'route-choice' });
  assert.equal(choiceTurn.state.stage, 'waiting');
  assert.equal(choiceTurn.next.follow, 'sai/commands/explore/steps/route-selector.md');
  state = choiceTurn.state;
  const start = slice.transition(state, { intent: 'direct-build' });
  assert.equal(start.state.stage, 'build-implement');
  assert.equal(start.state.active, 'a');
  assert.match(start.next.hint, /^load and follow /);
  const mid = slice.transition(start.state, { intent: 'complete' });
  assert.equal(mid.state.stage, 'backfill');
  assert.match(mid.next.hint, /^follow the instructions of /);
  const arch = slice.transition(mid.state, { intent: 'complete' });
  assert.equal(arch.state.stage, 'archive');
  const done = slice.transition(arch.state, { intent: 'complete' });
  assert.equal(done.state.stage, 'waiting');
  assert.equal(done.state.active, null);
  assert.deepEqual(done.state.done, ['a']);
  assert.ok(!('set' in done.next) && done.next.follow && done.next.hint, 'next stays pointer-only');
});

test('route-choice activation rejects a premature reply and does not select a mode before the picker answer', () => {
  const premature = slice.transition(slice.initialState, { intent: 'route-choice' });
  assert.equal(premature.rejected, 'INVENTORY_NOT_READY');
  assert.equal(premature.state.active, null);
  assert.equal(premature.next.follow, 'none');

  const recorded = slice.transition(slice.initialState, { recordedList: ['first', 'second'] });
  assert.equal(recorded.next.follow, 'sai/commands/explore/steps/route-selector.md');
  assert.equal(recorded.state.blockEmissionTurnClosed, true);
  assert.equal(slice.transition(recorded.state, { intent: 'direct-build' }).rejected, 'ROUTE_CHOICE_REQUIRED');

  // This event represents a valid answer returned by the native picker.
  const exposed = slice.transition(recorded.state, { intent: 'route-choice' });
  assert.equal(exposed.next.follow, 'sai/commands/explore/steps/route-selector.md');
  assert.equal(exposed.state.stage, 'waiting');
  assert.equal(exposed.state.mode, null, 'the event exposes instructions but does not choose Direct Build');
  assert.equal(exposed.state.active, null);
  assert.equal(exposed.state.blockEmissionTurnClosed, false);
  assert.deepEqual(exposed.state.set, ['first', 'second']);
});

test('legacy inactive inventory state fails closed until an answered route-choice event', () => {
  const legacy = {
    stage: 'idle',
    set: ['legacy-change'],
    done: [],
    active: null,
    mode: null,
    parked: {},
  };
  const projected = slice.project(legacy);
  assert.equal(projected.snapshot.state.stage, 'waiting');
  assert.equal(projected.snapshot.state.blockEmissionTurnClosed, true);
  assert.equal(projected.next.follow, 'sai/commands/explore/steps/route-selector.md');

  const premature = slice.transition(legacy, { intent: 'direct-build' });
  assert.equal(premature.rejected, 'ROUTE_CHOICE_REQUIRED');
  const exposed = slice.transition(legacy, { intent: 'route-choice' });
  assert.equal(exposed.next.follow, 'sai/commands/explore/steps/route-selector.md');
  const selected = slice.transition(exposed.state, { intent: 'direct-build' });
  assert.equal(selected.state.active, 'legacy-change');
  assert.equal(selected.state.stage, 'build-implement');
});

test('upgrading an active retired Plan session returns to a locked picker without losing inventory', () => {
  for (const stage of ['sai-1', 'sai-2', 'implement']) {
    const legacy = {
      ...slice.initialState,
      stage, set: ['finished', 'current', 'later'], inventoryReady: true,
      active: 'current', done: ['finished'], mode: 'plan',
      parked: { later: { mode: 'plan', stage: 'sai-2' } },
      publication: 'no', branchStrategy: 'shared',
    };
    const projected = slice.project(legacy);
    const state = projected.snapshot.state;
    assert.equal(state.stage, 'waiting');
    assert.equal(state.active, null);
    assert.equal(state.mode, null);
    assert.deepEqual(state.done, ['finished']);
    assert.deepEqual(state.parked, {});
    assert.deepEqual(projected.run.pending, ['current', 'later']);
    assert.equal(projected.run.publication, 'no');
    assert.equal(projected.run.branch_strategy, 'shared');
    assert.equal(projected.next.follow, 'sai/commands/explore/steps/route-selector.md');
    assert.equal(slice.transition(legacy, { intent: 'direct-build' }).rejected, 'ROUTE_CHOICE_REQUIRED');
    assert.ok(slice.transition(legacy, { intent: 'auto-continue' }).rejected);
    const started = selectRoute(legacy, 'direct-build');
    assert.equal(started.state.active, 'current');
    assert.equal(started.state.stage, 'build-implement');
  }
});

test('re-crystallizing during an active route preserves its pointer and defers the new inventory choice', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['old-first', 'old-second'] });
  const exposed = slice.transition(recorded.state, { intent: 'route-choice' });
  const started = slice.transition(exposed.state, { intent: 'direct-build' });
  const midRun = slice.transition(started.state, { intent: 'complete' });
  assert.equal(midRun.state.stage, 'backfill');

  const replaced = slice.transition(midRun.state, { recordedList: ['new-first', 'new-second'] });
  assert.deepEqual(replaced.state.set, ['new-first', 'new-second']);
  assert.equal(replaced.state.active, 'old-first');
  assert.equal(replaced.state.stage, 'backfill');
  assert.equal(replaced.state.blockEmissionTurnClosed, true);
  assert.equal(replaced.next.follow, 'sai/commands/explore/steps/pipeline-direct-build.md');

  const premature = slice.transition(replaced.state, { intent: 'route-choice' });
  assert.equal(premature.rejected, 'ALREADY_RUNNING');
  assert.equal(premature.state.active, 'old-first');
  assert.equal(premature.next.follow, 'sai/commands/explore/steps/pipeline-direct-build.md');

  const completed = finishDirectBuild(replaced.state);
  assert.equal(completed.stage, 'waiting');
  assert.equal(completed.active, null);
  assert.equal(slice.project(completed).next.follow, 'sai/commands/explore/steps/route-selector.md',
    'the replacement set exposes its picker after the old active route closes');

  const laterReply = slice.transition(completed, { intent: 'route-choice' });
  assert.equal(laterReply.next.follow, 'sai/commands/explore/steps/route-selector.md');
  const selected = slice.transition(laterReply.state, { intent: 'direct-build' });
  assert.equal(selected.state.active, 'new-first', 'the picker answer applies to the replacement inventory');
  assert.equal(selected.state.stage, 'build-implement');
});

test('repeated route-choice events cannot disturb or replace an active route', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['active-change'] });
  const exposed = slice.transition(recorded.state, { intent: 'route-choice' });
  const repeatedExposure = slice.transition(exposed.state, { intent: 'route-choice' });
  assert.equal(repeatedExposure.rejected, undefined, 'duplicate exposure is harmless and still does not select a route');
  assert.equal(repeatedExposure.state.active, null);
  assert.equal(repeatedExposure.state.stage, 'waiting');
  assert.deepEqual(repeatedExposure.state.set, ['active-change']);
  assert.equal(repeatedExposure.next.follow, 'sai/commands/explore/steps/route-selector.md');

  const started = slice.transition(repeatedExposure.state, { intent: 'direct-build' });
  const competingChoice = slice.transition(started.state, { intent: 'direct-build' });
  assert.equal(competingChoice.rejected, 'ALREADY_RUNNING');
  const repeatedChoice = slice.transition(competingChoice.state, { intent: 'route-choice' });
  assert.equal(repeatedChoice.rejected, 'ALREADY_RUNNING');
  assert.equal(repeatedChoice.state.active, 'active-change');
  assert.equal(repeatedChoice.state.mode, 'direct-build');
  assert.equal(repeatedChoice.state.stage, 'build-implement');
  assert.equal(repeatedChoice.next.follow, 'sai/commands/explore/steps/pipeline-direct-build.md');
});

test('E8 fail/cancel and E9 already-running do not mark done', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a'] });
  const started = selectRoute(recorded.state, 'direct-build');
  const again = slice.transition(started.state, { intent: 'direct-build' });
  assert.equal(again.rejected, 'ALREADY_RUNNING');
  assert.equal(again.state.stage, 'build-implement');
  const failed = slice.transition(started.state, { intent: 'fail' });
  assert.equal(failed.state.stage, 'waiting');
  assert.equal(failed.state.active, null);
  assert.deepEqual(failed.state.parked, { a: { mode: 'direct-build', stage: 'build-implement' } });
  assert.deepEqual(failed.state.done, []);
  const cancelled = slice.transition(started.state, { intent: 'cancel' });
  assert.equal(cancelled.state.stage, 'waiting');
  assert.deepEqual(cancelled.state.parked, { a: { mode: 'direct-build', stage: 'build-implement' } });
  assert.deepEqual(cancelled.state.done, []);
  const onArchive = slice.transition(
    slice.transition(slice.transition(started.state, { intent: 'complete' }).state, { intent: 'complete' }).state,
    { intent: 'complete' },
  );
  assert.equal(onArchive.state.stage, 'waiting');
  assert.equal(onArchive.state.active, null);
  assert.deepEqual(onArchive.state.done, ['a']);
});

test('the explore instructions carry no next-slice or Plan route', () => {
  const instructions = fs.readFileSync(path.join(__dirname, '..', 'sai', 'commands', 'explore', 'instructions.md'), 'utf8');
  assert.doesNotMatch(instructions, /next-slice/);
  assert.doesNotMatch(instructions, /pipeline-plan-unattended/);
});

test('the fallback pointer of an unknown stage is the route selector, never the retired slice step', () => {
  const projected = slice.project({ stage: 'unknown-stage', set: ['a'], inventoryReady: true });
  assert.equal(projected.next.follow, 'sai/commands/explore/steps/route-selector.md');
  assert.match(projected.next.hint, /^load and follow /);
  const source = fs.readFileSync(path.join(__dirname, '..', 'sai-state', 'machines', 'explore-slice.js'), 'utf8');
  assert.doesNotMatch(source, /steps\/slice\.md/);
});

test('a parked Direct Build slice rejects Plan and initial Direct Build selection', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a'] });
  const started = selectRoute(recorded.state, 'direct-build');
  const backfill = slice.transition(started.state, { intent: 'complete' });
  const failed = slice.transition(backfill.state, { intent: 'fail' });
  assert.equal(failed.state.stage, 'waiting');
  assert.deepEqual(failed.state.parked, { a: { mode: 'direct-build', stage: 'backfill' } });
  assert.deepEqual(failed.state.done, []);
  assert.equal(slice.transition(failed.state, { intent: 'plan' }).rejected, 'READINESS_IS_NOT_INTENT');
  assert.equal(slice.transition(failed.state, { intent: 'direct-build' }).rejected, 'RESUMPTION_REQUIRED');
  assert.equal(slice.transition(failed.state, { intent: 'route-choice' }).rejected, 'RESUMPTION_REQUIRED');
});
test('idea stages route to their own step files and hint load and follow', () => {
  const idea = require('../sai-state/machines/explore-idea.js');
  const first = idea.project(idea.initialState);
  assert.match(first.next.hint, /^load and follow /);
  assert.equal(first.next.follow, 'sai/commands/explore/steps/common.md');
  const stage2 = idea.transition(idea.initialState, { intent: 'next-step' });
  assert.equal(stage2.state.stage, 'review-edge-cases');
  assert.equal(stage2.next.follow, 'sai/commands/explore/steps/review-edge-cases.md');
  assert.match(stage2.next.hint, /^load and follow /);
  const stage3 = idea.transition(stage2.state, { intent: 'next-step' });
  assert.equal(stage3.state.stage, 'implementation-details');
  assert.equal(stage3.next.follow, 'sai/commands/explore/steps/implementation-details.md');
  assert.match(stage3.next.hint, /^load and follow /);
  const cryst = idea.transition(stage3.state, { intent: 'next-step' });
  assert.equal(cryst.state.stage, 'crystallize');
  assert.match(cryst.next.hint, /^load and follow /);
  assert.equal(cryst.next.follow, 'sai/commands/explore/steps/crystallization-protocol.md');
});

test('empty pending rejects NO_PENDING_SLICE with unchanged state; non-empty starts pending[0]', () => {
  const emptyBuild = slice.transition(slice.initialState, { intent: 'direct-build' });
  assert.equal(emptyBuild.rejected, 'INVENTORY_NOT_READY');
  assert.equal(emptyBuild.state.stage, 'idle');
  assert.equal(emptyBuild.state.active, null);
  assert.equal(emptyBuild.state.mode, null);

  const recordedEmpty = slice.transition(slice.initialState, { recordedList: [] });
  assert.equal(recordedEmpty.state.inventoryReady, true);
  assert.equal(recordedEmpty.state.stage, 'waiting');
  assert.equal(recordedEmpty.next.follow, 'sai/commands/explore/steps/route-selector.md',
    'the selector checks the recorded empty inventory and dispatches nothing');
  const noPending = selectRoute(recordedEmpty.state, 'direct-build');
  assert.equal(noPending.rejected, 'NO_PENDING_SLICE');
  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b'] });
  const buildStart = selectRoute(recorded.state, 'direct-build');
  assert.equal(buildStart.state.active, 'a');
  assert.equal(buildStart.state.stage, 'build-implement');
  assert.ok(!('rejected' in buildStart));
});

test('ALREADY_RUNNING keeps precedence over NO_PENDING_SLICE; exhausted set rejects like empty', () => {
  const runningEmptyPending = slice.transition(
    { stage: 'build-implement', set: ['a'], active: 'a', done: ['a'], mode: 'direct-build' },
    { intent: 'direct-build' },
  );
  assert.equal(runningEmptyPending.rejected, 'ALREADY_RUNNING');
  assert.equal(runningEmptyPending.state.active, 'a');
  const recorded = slice.transition(slice.initialState, { recordedList: ['a'] });
  const start = selectRoute(recorded.state, 'direct-build');
  const mid = slice.transition(start.state, { intent: 'complete' });
  const arch = slice.transition(mid.state, { intent: 'complete' });
  const done = slice.transition(arch.state, { intent: 'complete' });
  assert.equal(done.state.stage, 'waiting');
  assert.equal(done.state.active, null);
  assert.deepEqual(done.state.done, ['a']);
  assert.equal(slice.transition(done.state, { intent: 'direct-build' }).rejected, 'ROUTE_CHOICE_REQUIRED',
    'a finished slice re-locks the route gate');
  const againBuild = selectRoute(done.state, 'direct-build');
  assert.equal(againBuild.rejected, 'NO_PENDING_SLICE');
  assert.equal(againBuild.state.stage, 'waiting');
  assert.equal(againBuild.state.active, null);
});

test('a failed Direct Build slice resumes at its saved stage', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a'] });
  const started = selectRoute(recorded.state, 'direct-build');
  const backfill = slice.transition(started.state, { intent: 'complete' });
  const cancelled = slice.transition(backfill.state, { intent: 'cancel' });
  const retry = slice.transition(cancelled.state, { intent: 'resume-direct-build' });
  assert.ok(!('rejected' in retry));
  assert.equal(retry.state.stage, 'backfill');
  assert.equal(retry.state.active, 'a');
});

test('Direct Build resumption consumes each parked stage without a new route gate', () => {
  for (const intent of ['fail', 'cancel']) {
    for (let index = 0; index < slice.DIRECT_BUILD_STEPS.length; index++) {
      const inventory = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
      let current = selectRoute(inventory, 'direct-build').state;
      for (let i = 0; i < index; i++) current = slice.transition(current, { intent: 'complete' }).state;
      const parked = slice.transition(current, { intent }).state;
      for (const selection of ['route-choice', 'direct-build']) {
        const rejected = slice.transition(parked, { intent: selection });
        assert.equal(rejected.rejected, 'RESUMPTION_REQUIRED');
        assert.deepEqual(rejected.state, parked);
      }
      const resumed = slice.transition(parked, { intent: 'resume-direct-build', pick: 'b' });
      assert.equal(resumed.rejected, undefined);
      assert.equal(resumed.state.active, 'a');
      assert.equal(resumed.state.stage, slice.DIRECT_BUILD_STEPS[index]);
      assert.deepEqual(resumed.state.done, parked.done);
      assert.deepEqual(resumed.state.parked, {});
      assert.equal(resumed.next.follow, 'sai/commands/explore/steps/pipeline-direct-build.md');
      assert.equal(slice.transition(resumed.state, { intent: 'resume-direct-build' }).rejected, 'ALREADY_RUNNING');
      // Multiple stops consume the same cursor; none advance or finish work.
      const stoppedAgain = slice.transition(resumed.state, { intent: 'fail' });
      assert.deepEqual(stoppedAgain.state.parked, parked.parked);
    }
  }
});

test('resumption cannot create an execution or replay a completed commit stage', () => {
  const inventory = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
  const completed = finishDirectBuild(selectRoute(inventory, 'direct-build').state);
  const parkedBuild = slice.transition(selectRoute(inventory, 'direct-build').state, { intent: 'fail' }).state;
  const replaced = slice.transition(parkedBuild, { recordedList: ['a', 'b'] }).state;
  for (const state of [slice.initialState, inventory, completed, replaced]) {
    const result = slice.transition(state, { intent: 'resume-direct-build' });
    assert.equal(result.rejected, 'NO_PENDING_DIRECT_BUILD');
    assert.deepEqual(result.state, slice.project(state).snapshot.state);
  }
  assert.deepEqual(completed.done, ['a']);
  assert.equal(selectRoute(completed, 'direct-build').state.active, 'b', 'later slices retain their route choices');
});

test('a parked first slice blocks later slices until it resumes', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b'] });
  const started = selectRoute(recorded.state, 'direct-build');
  const failed = slice.transition(started.state, { intent: 'fail' });
  const blocked = selectRoute(failed.state, 'direct-build');
  assert.equal(blocked.rejected, 'RESUMPTION_REQUIRED');
  assert.equal(blocked.state.active, null);
  assert.equal(blocked.state.stage, 'waiting');
  assert.deepEqual(blocked.state.parked, { a: { mode: 'direct-build', stage: 'build-implement' } });
});

test('every route starts the first pending slice, even when a legacy pick names a later slice', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b'] });
  const directBuildWithLegacyPick = selectRoute(recorded.state, 'direct-build', { pick: 'b' });
  assert.equal(directBuildWithLegacyPick.state.active, 'a');
  assert.equal(directBuildWithLegacyPick.state.stage, 'build-implement');
  const closed = finishDirectBuild(directBuildWithLegacyPick.state);
  assert.deepEqual(closed.done, ['a']);
  const next = selectRoute(closed, 'direct-build');
  assert.equal(next.state.active, 'b');
  assert.equal(next.state.stage, 'build-implement');
});

test('a re-crystallized inventory replaces old names and reopens matching completed names', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a'] });
  const started = selectRoute(recorded.state, 'direct-build');
  const failed = slice.transition(slice.transition(started.state, { intent: 'complete' }).state, { intent: 'fail' });
  const completedPrior = Object.assign({}, failed.state, { done: ['a', 'old-change'], set: ['a', 'old-change'] });
  const recrystallized = slice.transition(completedPrior, { recordedList: ['a', 'new-change'] });
  assert.deepEqual(recrystallized.state.set, ['a', 'new-change']);
  assert.deepEqual(recrystallized.state.done, [], 'every name in the new set is pending again');
  assert.equal(recrystallized.state.stage, 'waiting');
  assert.equal(recrystallized.next.follow, 'sai/commands/explore/steps/route-selector.md');
  assert.equal(slice.shouldResetDone(recrystallized.state, [completedPrior]), true);
  assert.equal(slice.shouldResetDone(recrystallized.state, [recrystallized.state]), false);
  assert.deepEqual(recrystallized.state.parked, {});
  const restart = selectRoute(recrystallized.state, 'direct-build');
  assert.equal(restart.state.stage, 'build-implement');
  assert.equal(restart.state.active, 'a', 'route uses only the newest set in emitted order');
});

test('fail or cancel with no active slice changes nothing', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a'] });
  const failed = slice.transition(recorded.state, { intent: 'fail' });
  assert.ok(!('rejected' in failed));
  assert.equal(failed.state.stage, 'waiting');
  assert.deepEqual(failed.state.parked, {});
});

test('route-selector reads the machine rejections from --help and leaves an unmapped route answer unresolved', () => {
  const selector = fs.readFileSync(path.join(__dirname, '..', 'sai', 'commands', 'explore', 'steps', 'route-selector.md'), 'utf8');
  assert.match(selector, /read its rejections and their meaning in `node <sai-state-path> --help explore-slice@1`/);
  assert.ok(slice.HELP.rejections.NO_PENDING_SLICE, 'the machine help names NO_PENDING_SLICE');
  assert.match(selector, /an answer that maps to no single option leaves the question unresolved/i);
  assert.doesNotMatch(selector, /maps to neither route option is treated as \*\*Manual\*\*/i);
});

// The run view with its defaults: no answers, no withhold, no route request, no
// running slice. `pending_other` defaults to the pending names other than the
// active one, and `publish_pr_as_draft` to false.
function runView(fields) {
  const view = Object.assign({
    publication: '', withheld: false, branch_strategy: '', continuation: '', route_requested: false,
    set: [], active: null, pending: [], pending_other: 0, publish_pr_as_draft: false, moves: [],
  }, fields);
  if (!('pending_other' in fields)) view.pending_other = view.pending.filter((name) => name !== view.active).length;
  return view;
}

function finishDirectBuild(state) {
  let current = state;
  for (let i = 0; i < 3; i++) current = slice.transition(current, { intent: 'complete' }).state;
  return current;
}

test('auto-continue starts the next slice as Direct Build only after a clean Direct Build finish', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b', 'c'] });
  const answered = slice.transition(recorded.state, { intent: 'continuation', value: 'yes' }).state;
  const finished = finishDirectBuild(selectRoute(answered, 'direct-build').state);
  assert.equal(finished.autoContinueReady, true);
  assert.equal(slice.transition(finished, { intent: 'direct-build' }).rejected, 'ROUTE_CHOICE_REQUIRED',
    'a route intent still needs a fresh picker answer');
  const next = slice.transition(finished, { intent: 'auto-continue' });
  assert.ok(!('rejected' in next));
  assert.equal(next.state.active, 'b');
  assert.equal(next.state.mode, 'direct-build');
  assert.equal(next.state.stage, 'build-implement');
  assert.equal(next.state.autoContinueReady, false);
  assert.equal(slice.transition(next.state, { intent: 'auto-continue' }).rejected, 'ALREADY_RUNNING');
});

test('auto-continue is refused before any slice, after a park, and after re-crystallization', () => {
  const inventory = slice.transition(slice.initialState, { recordedList: ['a', 'b'] });
  const recorded = slice.transition(inventory.state, { intent: 'continuation', value: 'yes' });
  assert.equal(slice.transition(recorded.state, { intent: 'auto-continue' }).rejected, 'ROUTE_CHOICE_REQUIRED');

  const started = selectRoute(recorded.state, 'direct-build');
  const parked = slice.transition(started.state, { intent: 'fail' }).state;
  assert.equal(slice.transition(parked, { intent: 'auto-continue' }).rejected, 'ROUTE_CHOICE_REQUIRED');

  const finished = finishDirectBuild(selectRoute(recorded.state, 'direct-build').state);
  const replaced = slice.transition(finished, { recordedList: ['x', 'y'] }).state;
  assert.equal(slice.transition(replaced, { intent: 'auto-continue' }).rejected, 'ROUTE_CHOICE_REQUIRED');
});

test('auto-continue on an exhausted set rejects: the close answered set_complete', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a'] });
  const answered = slice.transition(recorded.state, { intent: 'continuation', value: 'yes' }).state;
  const finished = finishDirectBuild(selectRoute(answered, 'direct-build').state);
  assert.equal(finished.autoContinueReady, false);
  assert.equal(slice.transition(finished, { intent: 'auto-continue' }).rejected, 'ROUTE_CHOICE_REQUIRED');
});

test('the set-wide publication answer is recorded once, read back, and cleared with the inventory', () => {
  assert.equal(slice.initialState.publication, '');
  assert.deepEqual(slice.project(slice.initialState).run, runView({ set: [], pending: [] }));

  const premature = slice.transition(slice.initialState, { intent: 'publication', value: 'yes' });
  assert.equal(premature.rejected, 'INVENTORY_NOT_READY');
  assert.equal(premature.state.publication, '');

  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b'] });
  assert.deepEqual(recorded.run, runView({ set: ['a', 'b'], pending: ['a', 'b'] }));
  assert.equal(slice.transition(recorded.state, { intent: 'publication', value: 'maybe' }).rejected, 'INVALID_PUBLICATION');
  assert.equal(slice.transition(recorded.state, { intent: 'publication', value: '' }).rejected, 'INVALID_PUBLICATION');

  const answered = slice.transition(recorded.state, { intent: 'publication', value: 'yes' });
  assert.equal(answered.rejected, undefined);
  assert.equal(answered.state.publication, 'yes');
  assert.deepEqual(answered.run, runView({ publication: 'yes', set: ['a', 'b'], pending: ['a', 'b'] }));
  assert.equal(answered.state.blockEmissionTurnClosed, true, 'the answer opens no route gate');
  assert.equal(answered.state.stage, 'waiting');

  const second = slice.transition(answered.state, { intent: 'publication', value: 'no' });
  assert.equal(second.rejected, 'PUBLICATION_ALREADY_RECORDED');
  assert.equal(second.state.publication, 'yes');

  const read = slice.transition(answered.state, { intent: 'publication' });
  assert.equal(read.rejected, undefined);
  assert.deepEqual(read.run, runView({ publication: 'yes', set: ['a', 'b'], pending: ['a', 'b'] }));
  assert.deepEqual(read.state, answered.state);

  // The answer outlives route choices, a running slice, and a finished slice.
  let state = slice.transition(answered.state, { intent: 'route-choice' }).state;
  state = slice.transition(state, { intent: 'direct-build' }).state;
  assert.equal(state.publication, 'yes');
  state = slice.transition(state, { intent: 'fail' }).state;
  assert.equal(slice.project(state).run.publication, 'yes');
  assert.equal(slice.transition(state, { amend: 'a' }).state.publication, 'yes');

  // A new inventory replaces the set, and its answer with it.
  const replaced = slice.transition(state, { recordedList: ['c'] });
  assert.equal(replaced.state.publication, '');
  assert.deepEqual(replaced.run, runView({ set: ['c'], pending: ['c'] }));
});

test('the set-wide branch strategy is recorded once, read back, and cleared with the inventory, and the view lists the pending slices', () => {
  const premature = slice.transition(slice.initialState, { intent: 'branch-strategy', value: 'shared' });
  assert.equal(premature.rejected, 'INVENTORY_NOT_READY');

  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b', 'c'] });
  assert.equal(slice.transition(recorded.state, { intent: 'branch-strategy', value: 'maybe' }).rejected, 'INVALID_BRANCH_STRATEGY');
  assert.equal(slice.transition(recorded.state, { intent: 'branch-strategy', value: '' }).rejected, 'INVALID_BRANCH_STRATEGY');

  for (const value of ['shared', 'per-slice', 'none']) {
    const answered = slice.transition(recorded.state, { intent: 'branch-strategy', value });
    assert.equal(answered.rejected, undefined);
    assert.equal(answered.state.branchStrategy, value);
    assert.equal(answered.run.branch_strategy, value);
    assert.equal(answered.state.blockEmissionTurnClosed, true, 'the answer opens no route gate');
  }

  const answered = slice.transition(recorded.state, { intent: 'branch-strategy', value: 'shared' });
  const second = slice.transition(answered.state, { intent: 'branch-strategy', value: 'none' });
  assert.equal(second.rejected, 'BRANCH_STRATEGY_ALREADY_RECORDED');
  assert.equal(second.state.branchStrategy, 'shared');
  const read = slice.transition(answered.state, { intent: 'branch-strategy' });
  assert.equal(read.rejected, undefined);
  assert.equal(read.run.branch_strategy, 'shared');
  assert.deepEqual(read.state, answered.state);

  // The pending names follow the inventory order and drop a slice when it finishes.
  assert.deepEqual(answered.run.pending, ['a', 'b', 'c']);
  let state = slice.transition(answered.state, { intent: 'route-choice' }).state;
  state = slice.transition(state, { intent: 'direct-build' }).state;
  assert.deepEqual(slice.project(state).run.pending, ['a', 'b', 'c'], 'the running slice is still pending');
  state = slice.transition(state, { intent: 'fail' }).state;
  assert.equal(slice.project(state).run.branch_strategy, 'shared');

  // The same names keep the answer; a different set clears it.
  assert.equal(slice.transition(state, { recordedList: ['c', 'b', 'a'] }).state.branchStrategy, 'shared');
  const replaced = slice.transition(state, { recordedList: ['d'] });
  assert.equal(replaced.state.branchStrategy, '');
  assert.deepEqual(replaced.run.pending, ['d']);
});

test('the run view derives publish_pr_as_draft and pending_other from the branch strategy and the other pending slices', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b', 'c'] }).state;
  const running = (strategy) => {
    let state = strategy ? slice.transition(recorded, { intent: 'branch-strategy', value: strategy }).state : recorded;
    state = slice.transition(state, { intent: 'route-choice' }).state;
    return slice.transition(state, { intent: 'direct-build' }).state;
  };

  // No recorded strategy: never draft, whatever is pending.
  const unanswered = slice.transition(recorded, { intent: 'publication' });
  assert.equal(unanswered.run.pending_other, 3, 'no active slice: every pending slice counts');
  assert.equal(unanswered.run.publish_pr_as_draft, false);
  assert.equal(slice.project(running('')).run.publish_pr_as_draft, false);

  for (const strategy of ['shared', 'none']) {
    const read = slice.transition(running(strategy), { intent: 'publication' });
    assert.equal(read.rejected, undefined);
    assert.equal(read.run.active, 'a');
    assert.equal(read.run.pending_other, 2);
    assert.equal(read.run.publish_pr_as_draft, true, strategy + ' with other pending slices drafts');
    assert.deepEqual(read.state, running(strategy), 'the publication read records nothing');
  }

  const perSlice = slice.transition(running('per-slice'), { intent: 'publication' }).run;
  assert.equal(perSlice.pending_other, 2);
  assert.equal(perSlice.publish_pr_as_draft, false, 'per-slice never drafts');

  // The last slice of a shared set: only the active one is pending.
  let state = running('shared');
  for (let i = 0; i < 2; i++) {
    state = finishDirectBuild(state);
    state = slice.transition(state, { intent: 'route-choice' }).state;
    state = slice.transition(state, { intent: 'direct-build' }).state;
  }
  const last = slice.transition(state, { intent: 'publication' }).run;
  assert.equal(last.active, 'c');
  assert.deepEqual(last.pending, ['c']);
  assert.equal(last.pending_other, 0);
  assert.equal(last.publish_pr_as_draft, false, 'only the active slice is pending');

  // A single-slice set never drafts, even with a none strategy.
  let single = slice.transition(slice.initialState, { recordedList: ['solo'] }).state;
  single = slice.transition(single, { intent: 'branch-strategy', value: 'none' }).state;
  single = slice.transition(single, { intent: 'route-choice' }).state;
  single = slice.transition(single, { intent: 'direct-build' }).state;
  const solo = slice.project(single).run;
  assert.equal(solo.pending_other, 0);
  assert.equal(solo.publish_pr_as_draft, false);

  // A parked slice leaves no active one: every pending slice counts as other.
  const parked = slice.transition(running('shared'), { intent: 'fail' });
  assert.equal(parked.run.active, null);
  assert.equal(parked.run.pending_other, 3);
  assert.equal(parked.run.publish_pr_as_draft, true);
});

test('a stored state that predates the publication field reads as unanswered', () => {
  const legacy = { stage: 'waiting', set: ['a'], inventoryReady: true, active: null, done: [], mode: null, parked: {} };
  const projected = slice.project(legacy).snapshot.state;
  assert.equal(projected.publicationWithheld, false);
  assert.equal(projected.continuation, '');
  assert.equal(projected.routeRequested, false);
  assert.deepEqual(slice.project(legacy).run, runView({ set: ['a'], pending: ['a'] }));
  assert.equal(slice.transition(legacy, { intent: 'publication', value: 'no' }).state.publication, 'no');
  assert.equal(slice.project({ stage: 'waiting', set: ['a'], publication: 'bogus' }).run.publication, '');
  const bogus = slice.project({ stage: 'waiting', set: ['a'], continuation: 'maybe', routeRequested: 'yes', publicationWithheld: 1 }).run;
  assert.equal(bogus.continuation, '');
  assert.equal(bogus.route_requested, false);
  assert.equal(bogus.withheld, false);
});

// ---------------------------------------------------------------------------
// goto, amendment kinds, and re-registration
// ---------------------------------------------------------------------------

function parkedDirectBuild(names = ['a', 'b'], step = 0) {
  const inventory = slice.transition(slice.initialState, { recordedList: names }).state;
  let state = selectRoute(inventory, 'direct-build').state;
  for (let i = 0; i < step; i++) state = slice.transition(state, { intent: 'complete' }).state;
  return slice.transition(state, { intent: 'fail' }).state;
}

test('E13: a parked Direct Build cursor moves to pending and the inventory, completed slices, and publication stay', () => {
  const inventory = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
  const answered = slice.transition(inventory, { intent: 'publication', value: 'yes' }).state;
  const done = finishDirectBuild(selectRoute(answered, 'direct-build').state);
  const parked = slice.transition(selectRoute(done, 'direct-build').state, { intent: 'fail' }).state;
  assert.equal(parked.parked.b.stage, 'build-implement');

  const stuck = slice.transition(parked, { intent: 'route-choice' });
  assert.equal(stuck.rejected, 'RESUMPTION_REQUIRED', 'the dead end this change removes');

  const moved = slice.transition(parked, { intent: 'goto', target: 'pending', reason: 'correction', received_at: '2026-11-20T10:00:00+01:00' });
  assert.ok(!('rejected' in moved));
  assert.deepEqual(moved.state.parked, {});
  assert.deepEqual(moved.state.done, ['a']);
  assert.equal(moved.state.publication, 'yes');
  assert.deepEqual(moved.state.set, ['a', 'b']);
  assert.equal(moved.state.blockEmissionTurnClosed, true, 'the route selector is presented again');
  assert.deepEqual(moved.run.moves, [{ target: 'pending', reason: 'correction', received_at: '2026-11-20T10:00:00+01:00' }]);

  const reselected = selectRoute(moved.state, 'direct-build');
  assert.equal(reselected.state.active, 'b');
  assert.equal(reselected.state.stage, 'build-implement');
});

test('a parked Direct Build cursor moves to the first step and resumes there', () => {
  const parked = parkedDirectBuild(['a'], 1);
  assert.equal(parked.parked.a.stage, 'backfill');

  const moved = slice.transition(parked, { intent: 'goto', target: 'build-implement', reason: 'user-request' });
  assert.ok(!('rejected' in moved));
  assert.deepEqual(moved.state.parked.a, { mode: 'direct-build', stage: 'build-implement' });
  assert.equal(slice.transition(moved.state, { intent: 'resume-direct-build' }).state.stage, 'build-implement');
});

test('E1: a running Direct Build slice rewinds to its first step, and to a later step only when its run state is stored', () => {
  const inventory = slice.transition(slice.initialState, { recordedList: ['a'] }).state;
  const atArchive = slice.transition(slice.transition(selectRoute(inventory, 'direct-build').state, { intent: 'complete' }).state, { intent: 'complete' }).state;
  assert.equal(atArchive.stage, 'archive');

  const later = slice.transition(atArchive, { intent: 'goto', target: 'backfill', reason: 'correction' });
  assert.equal(later.rejected, 'MISSING_PRECONDITIONS');
  assert.deepEqual(later.missing, ['run-state']);
  assert.equal(later.resume_at, 'build-implement', 'the first step stays available');
  assert.equal(later.state.stage, 'archive');
  assert.deepEqual(later.run.moves, []);
  assert.equal(later.run_effect, undefined);

  const otherSlice = { change: 'b', items: ['build-implement', 'backfill'], hold: '' };
  assert.equal(slice.transition(atArchive, { intent: 'goto', target: 'backfill', reason: 'correction', run_state: otherSlice }).rejected, 'MISSING_PRECONDITIONS', 'another slice state offers nothing');
  const unsaved = { change: 'a', items: ['build-implement'], hold: '' };
  assert.equal(slice.transition(atArchive, { intent: 'goto', target: 'backfill', reason: 'correction', run_state: unsaved }).rejected, 'MISSING_PRECONDITIONS');

  const stored = { change: 'a', items: ['build-implement', 'backfill'], hold: '' };
  const rewound = slice.transition(atArchive, { intent: 'goto', target: 'backfill', reason: 'correction', run_state: stored });
  assert.ok(!('rejected' in rewound));
  assert.equal(rewound.state.stage, 'backfill');
  assert.deepEqual(rewound.run_effect, { rewind: { slice: 'a', item: 'backfill' } });
  assert.equal(rewound.run.moves.length, 1);

  const first = slice.transition(atArchive, { intent: 'goto', target: 'build-implement', reason: 'correction' });
  assert.ok(!('rejected' in first));
  assert.equal(first.state.stage, 'build-implement');
  assert.equal(first.state.active, 'a');
  assert.equal(first.run.moves.length, 1);
});

test('E1: a goto toward a route start or a later step is past the ceiling and changes nothing', () => {
  const inventory = slice.transition(slice.initialState, { recordedList: ['a'] }).state;
  for (const target of ['direct-build']) {
    assert.equal(slice.transition(inventory, { intent: 'goto', target, reason: 'user-request' }).rejected, 'GOTO_PAST_CEILING', target);
  }
  // A pending slice has no route position: any step lies past the selector.
  assert.equal(slice.transition(inventory, { intent: 'goto', target: 'build-implement', reason: 'user-request' }).rejected, 'GOTO_PAST_CEILING');
  const running = selectRoute(inventory, 'direct-build').state;
  assert.equal(slice.transition(running, { intent: 'goto', target: 'archive', reason: 'user-request' }).rejected, 'GOTO_PAST_CEILING');
  assert.equal(slice.transition(running, { intent: 'goto', target: 'build-implement', reason: 'user-request' }).rejected, 'GOTO_ALREADY_AT_TARGET');
  assert.equal(slice.transition(running, { intent: 'goto', target: 'sai-1', reason: 'user-request' }).rejected, 'GOTO_UNKNOWN_TARGET');
  assert.equal(slice.transition(running, { intent: 'goto', target: 'crystallize', reason: 'user-request' }).rejected, 'GOTO_UNKNOWN_TARGET');
  assert.equal(slice.transition(running, { intent: 'goto', target: 'pending', reason: 'because' }).rejected, 'GOTO_REASON_INVALID');
  assert.equal(slice.transition(slice.initialState, { intent: 'goto', target: 'pending', reason: 'correction' }).rejected, 'INVENTORY_NOT_READY');
});

test('a running slice goes back to pending with the route gate closed', () => {
  const inventory = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
  const running = selectRoute(inventory, 'direct-build').state;
  const moved = slice.transition(running, { intent: 'goto', target: 'pending', reason: 'user-request' });

  assert.ok(!('rejected' in moved));
  assert.equal(moved.state.active, null);
  assert.equal(moved.state.mode, null);
  assert.equal(moved.state.stage, 'waiting');
  assert.equal(moved.state.blockEmissionTurnClosed, true);
  assert.equal(slice.transition(moved.state, { intent: 'direct-build' }).rejected, 'ROUTE_CHOICE_REQUIRED');
});

test('E16: a goto into a completed slice is rejected unless the user explicitly asks to reopen it', () => {
  const inventory = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
  const done = finishDirectBuild(selectRoute(inventory, 'direct-build').state);
  assert.deepEqual(done.done, ['a']);

  assert.equal(slice.transition(done, { intent: 'goto', target: 'pending', reason: 'user-request', slice: 'a' }).rejected, 'SLICE_COMPLETED');
  assert.equal(slice.transition(done, { intent: 'goto', target: 'pending', reason: 'correction', slice: 'a', reopen: true }).rejected, 'SLICE_COMPLETED');

  const reopened = slice.transition(done, { intent: 'goto', target: 'pending', reason: 'user-request', slice: 'a', reopen: true });
  assert.ok(!('rejected' in reopened));
  assert.deepEqual(reopened.state.done, []);
  assert.equal(reopened.state.blockEmissionTurnClosed, true);
  assert.equal(reopened.run.moves[0].target, 'pending');
  // The store keeps the reopened slice out of done when the stored list is merged in.
  assert.equal(slice.shouldResetDone(reopened.state, [done]), true);
  assert.equal(slice.shouldResetDone(done, [done]), false);
});

test('E3: a rewind is held while an execute order is uncertain or an archive order or commit grant was consumed', () => {
  const inventory = slice.transition(slice.initialState, { recordedList: ['a'] }).state;
  const atArchive = slice.transition(slice.transition(selectRoute(inventory, 'direct-build').state, { intent: 'complete' }).state, { intent: 'complete' }).state;
  const view = (hold) => ({ change: 'a', items: ['build-implement', 'backfill'], hold });

  for (const target of ['backfill', 'build-implement']) {
    const uncertain = slice.transition(atArchive, { intent: 'goto', target, reason: 'correction', run_state: view('uncertain') });
    assert.equal(uncertain.rejected, 'GOTO_ORDER_UNCERTAIN', target);
    assert.equal(uncertain.state.stage, 'archive');
    assert.deepEqual(uncertain.run.moves, []);
    assert.equal(slice.transition(atArchive, { intent: 'goto', target, reason: 'correction', run_state: view('consumed') }).rejected, 'GOTO_ORDER_CONSUMED', target);
  }
  // Going back to pending is an exit, not a rewind: it discards the run state instead of replaying it.
  const exit = slice.transition(atArchive, { intent: 'goto', target: 'pending', reason: 'user-request', run_state: view('uncertain') });
  assert.ok(!('rejected' in exit));
  assert.deepEqual(exit.run_effect, { drop: ['a'] });
});

test('E1: a rewind to the first step needs no stored run state and discards it', () => {
  const parked = parkedDirectBuild(['a'], 1);
  const moved = slice.transition(parked, { intent: 'goto', target: 'build-implement', reason: 'user-request' });
  assert.ok(!('rejected' in moved));
  assert.deepEqual(moved.run_effect, { rewind: { slice: 'a', item: 'build-implement' } });
});

test('E6: pending, a content amendment, and a reopened slice discard the run state; a metadata amendment keeps it', () => {
  const parked = parkedDirectBuild(['a', 'b'], 1);
  assert.deepEqual(slice.transition(parked, { intent: 'goto', target: 'pending', reason: 'correction' }).run_effect, { drop: ['a'] });
  assert.deepEqual(slice.transition(parked, { amend: 'a', amend_kind: 'content' }).run_effect, { drop: ['a'] });
  assert.equal(slice.transition(parked, { amend: 'a', amend_kind: 'metadata' }).run_effect, undefined);
  assert.equal(slice.transition(parked, { intent: 'fail' }).run_effect, undefined);

  const inventory = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
  const done = finishDirectBuild(selectRoute(inventory, 'direct-build').state);
  assert.deepEqual(slice.transition(done, { intent: 'goto', target: 'pending', reason: 'user-request', slice: 'a', reopen: true }).run_effect, { drop: ['a'] });
});

test('E2/E8: a resumed slice keeps its run state, and a slice that starts fresh starts with none', () => {
  const parked = parkedDirectBuild(['a', 'b'], 1);
  assert.equal(slice.transition(parked, { intent: 'resume-direct-build' }).run_effect, undefined, 'resumption reads the stored state');

  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
  const inventory = slice.transition(recorded, { intent: 'continuation', value: 'yes' }).state;
  assert.deepEqual(selectRoute(inventory, 'direct-build').run_effect, { drop: ['a', 'b'] });
  const next = slice.transition(finishDirectBuild(selectRoute(inventory, 'direct-build').state), { intent: 'auto-continue' });
  assert.deepEqual(next.run_effect, { drop: ['a', 'b'] }, 'a later slice never reads an earlier slice state');
});

test('a re-registration keeps the run state of a slice that keeps a cursor and drops the others', () => {
  const parked = parkedDirectBuild(['a', 'b'], 1);
  const keep = slice.transition(parked, { recordedList: ['a', 'b'], unchanged: ['a'] });
  assert.deepEqual(keep.run_effect, { drop: ['b'] });
  const dropAll = slice.transition(parked, { recordedList: ['a', 'b'] });
  assert.deepEqual(dropAll.run_effect, { drop: ['a', 'b'] });
});

test('E11: a content amendment returns a running slice to pending and closes the route gate; E12: metadata keeps it', () => {
  const inventory = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
  const running = selectRoute(inventory, 'direct-build').state;

  const metadata = slice.transition(running, { amend: 'a', amend_kind: 'metadata' });
  assert.ok(!('rejected' in metadata));
  assert.equal(metadata.state.active, 'a');
  assert.equal(metadata.state.stage, 'build-implement');
  assert.equal(metadata.state.blockEmissionTurnClosed, false);

  const content = slice.transition(running, { amend: 'a', amend_kind: 'content' });
  assert.ok(!('rejected' in content));
  assert.equal(content.state.active, null);
  assert.equal(content.state.stage, 'waiting');
  assert.equal(content.state.blockEmissionTurnClosed, true);
  assert.deepEqual(content.state.set, ['a', 'b']);

  // Another slice amended while a slice runs leaves the running slice alone.
  const other = slice.transition(running, { amend: 'b', amend_kind: 'content' });
  assert.equal(other.state.active, 'a');
  assert.equal(other.state.blockEmissionTurnClosed, false);
});

test('a parked cursor survives a metadata amendment and is dropped by a content amendment', () => {
  const parked = parkedDirectBuild(['a'], 1);
  const kept = slice.transition(parked, { amend: 'a', amend_kind: 'metadata' });
  assert.deepEqual(kept.state.parked, parked.parked);

  const dropped = slice.transition(parked, { amend: 'a', amend_kind: 'content' });
  assert.deepEqual(dropped.state.parked, {});
  assert.equal(dropped.state.blockEmissionTurnClosed, true);
  assert.equal(slice.transition(dropped.state, { intent: 'route-choice' }).rejected, undefined);
});

test('a completed slice is never amendable', () => {
  const inventory = slice.transition(slice.initialState, { recordedList: ['a'] }).state;
  const done = finishDirectBuild(selectRoute(inventory, 'direct-build').state);
  for (const amend_kind of ['metadata', 'content']) {
    assert.equal(slice.transition(done, { amend: 'a', amend_kind }).rejected, 'SLICE_COMPLETED');
  }
});

test('I6: a re-registration keeps done and parked cursors of unchanged slices and the publication of an unchanged set', () => {
  const inventory = slice.transition(slice.initialState, { recordedList: ['a', 'b', 'c'] }).state;
  const answered = slice.transition(inventory, { intent: 'publication', value: 'yes' }).state;
  const afterA = finishDirectBuild(selectRoute(answered, 'direct-build').state);
  const parked = slice.transition(selectRoute(afterA, 'direct-build').state, { intent: 'fail' }).state;
  assert.deepEqual(parked.done, ['a']);
  assert.ok(parked.parked.b);

  const same = slice.transition(parked, { recordedList: ['a', 'b', 'c'], unchanged: ['a', 'b', 'c'] });
  assert.deepEqual(same.state.done, ['a']);
  assert.deepEqual(same.state.parked, parked.parked);
  assert.equal(same.state.publication, 'yes');
  assert.equal(same.state.blockEmissionTurnClosed, true);
  assert.equal(same.state.inventoryVersion, parked.inventoryVersion + 1);

  const changedB = slice.transition(parked, { recordedList: ['a', 'b', 'c'], unchanged: ['a', 'c'] });
  assert.deepEqual(changedB.state.done, ['a']);
  assert.deepEqual(changedB.state.parked, {});
  assert.equal(changedB.state.publication, 'yes');

  const changedA = slice.transition(parked, { recordedList: ['a', 'b', 'c'], unchanged: ['b', 'c'] });
  assert.deepEqual(changedA.state.done, []);
  assert.deepEqual(changedA.state.parked, parked.parked);

  const otherSet = slice.transition(parked, { recordedList: ['a', 'd'], unchanged: ['a'] });
  assert.deepEqual(otherSet.state.done, ['a']);
  assert.equal(otherSet.state.publication, '', 'the answer belongs to the set it was asked for');

  const noList = slice.transition(parked, { recordedList: ['a', 'b', 'c'] });
  assert.deepEqual(noList.state.done, []);
  assert.deepEqual(noList.state.parked, {});
});

// ---------------------------------------------------------------------------
// run view inventory, publication withhold, continuation, and route request
// ---------------------------------------------------------------------------

test('the run view carries the full inventory in order and the running slice', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b', 'c'] });
  assert.deepEqual(recorded.run.set, ['a', 'b', 'c']);
  assert.equal(recorded.run.active, null);

  const started = selectRoute(recorded.state, 'direct-build');
  assert.deepEqual(started.run.set, ['a', 'b', 'c']);
  assert.equal(started.run.active, 'a');
  assert.deepEqual(started.run.pending, ['a', 'b', 'c']);

  const finished = slice.transition(slice.transition(started.state, { intent: 'complete' }).state, { intent: 'complete' });
  const closed = slice.transition(finished.state, { intent: 'complete' });
  assert.deepEqual(closed.run.set, ['a', 'b', 'c'], 'a finished slice stays in the set');
  assert.deepEqual(closed.run.pending, ['b', 'c']);
  assert.equal(closed.run.active, null);

  const parked = slice.transition(selectRoute(closed.state, 'direct-build').state, { intent: 'fail' });
  assert.equal(parked.run.active, null, 'a parked slice is not running');
  assert.deepEqual(slice.transition(parked.state, { recordedList: ['d', 'e'] }).run.set, ['d', 'e']);
});

test('publication-withhold lowers the publication answer to no and never raises it', () => {
  const premature = slice.transition(slice.initialState, { intent: 'publication-withhold' });
  assert.equal(premature.rejected, 'INVENTORY_NOT_READY');
  assert.equal(premature.state.publicationWithheld, false);

  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
  const unanswered = slice.transition(recorded, { intent: 'publication-withhold' });
  assert.equal(unanswered.rejected, undefined);
  assert.equal(unanswered.run.publication, 'no');
  assert.equal(unanswered.run.withheld, true);
  assert.equal(unanswered.state.blockEmissionTurnClosed, true, 'the withhold opens no route gate');

  for (const answer of ['yes', 'no']) {
    const answered = slice.transition(recorded, { intent: 'publication', value: answer }).state;
    const withheld = slice.transition(answered, { intent: 'publication-withhold' });
    assert.equal(withheld.rejected, undefined);
    assert.equal(withheld.run.publication, 'no', `a ${answer} answer is lowered to no`);
    assert.equal(withheld.run.withheld, true);
  }

  const later = slice.transition(unanswered.state, { intent: 'publication', value: 'yes' });
  assert.equal(later.rejected, 'PUBLICATION_ALREADY_RECORDED');
  assert.equal(later.state.publication, 'no');
  const again = slice.transition(unanswered.state, { intent: 'publication-withhold' });
  assert.equal(again.rejected, undefined);
  assert.equal(again.run.publication, 'no');
});

test('publication-withhold is kept by a same-names re-registration and cleared by another set', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
  const answered = slice.transition(recorded, { intent: 'publication', value: 'yes' }).state;
  const withheld = slice.transition(answered, { intent: 'publication-withhold' }).state;

  const same = slice.transition(withheld, { recordedList: ['b', 'a'], unchanged: ['a', 'b'] });
  assert.equal(same.run.publication, 'no');
  assert.equal(same.run.withheld, true);

  const other = slice.transition(withheld, { recordedList: ['a', 'c'] });
  assert.equal(other.run.publication, '');
  assert.equal(other.run.withheld, false);
  assert.equal(slice.transition(other.state, { intent: 'publication', value: 'yes' }).state.publication, 'yes');
});

test('the continuation answer is recorded, updated, read back, and validated', () => {
  const read0 = slice.transition(slice.initialState, { intent: 'continuation' });
  assert.equal(read0.rejected, undefined);
  assert.equal(read0.run.continuation, '');
  assert.equal(slice.transition(slice.initialState, { intent: 'continuation', value: 'yes' }).rejected, 'INVENTORY_NOT_READY');

  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
  assert.equal(slice.transition(recorded, { intent: 'continuation', value: 'maybe' }).rejected, 'INVALID_CONTINUATION');
  assert.equal(slice.transition(recorded, { intent: 'continuation', value: '' }).rejected, 'INVALID_CONTINUATION');

  const yes = slice.transition(recorded, { intent: 'continuation', value: 'yes' });
  assert.equal(yes.rejected, undefined);
  assert.equal(yes.run.continuation, 'yes');
  assert.equal(yes.state.blockEmissionTurnClosed, true, 'the answer opens no route gate');

  const updated = slice.transition(yes.state, { intent: 'continuation', value: 'no' });
  assert.equal(updated.rejected, undefined, 'the latest explicit answer wins');
  assert.equal(updated.run.continuation, 'no');

  const running = selectRoute(updated.state, 'direct-build').state;
  const midSlice = slice.transition(running, { intent: 'continuation', value: 'yes' });
  assert.equal(midSlice.rejected, undefined, 'a running slice still takes an update');
  assert.equal(midSlice.run.continuation, 'yes');
  assert.equal(midSlice.run.active, 'a');

  const read = slice.transition(midSlice.state, { intent: 'continuation' });
  assert.equal(read.rejected, undefined);
  assert.equal(read.run.continuation, 'yes');
  assert.deepEqual(read.state, midSlice.state);
});

test('the continuation answer and a route request are kept by a same-names re-registration and cleared by another set', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
  const answered = slice.transition(recorded, { intent: 'continuation', value: 'yes' }).state;
  const requested = slice.transition(answered, { intent: 'route-request' }).state;

  const same = slice.transition(requested, { recordedList: ['a', 'b'] });
  assert.equal(same.run.continuation, 'yes');
  assert.equal(same.run.route_requested, true);

  const other = slice.transition(requested, { recordedList: ['a', 'b', 'c'] });
  assert.equal(other.run.continuation, '');
  assert.equal(other.run.route_requested, false);
});

test('route-request records the request and needs a complete inventory', () => {
  const premature = slice.transition(slice.initialState, { intent: 'route-request' });
  assert.equal(premature.rejected, 'INVENTORY_NOT_READY');
  assert.equal(premature.state.routeRequested, false);

  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
  const requested = slice.transition(recorded, { intent: 'route-request' });
  assert.equal(requested.rejected, undefined);
  assert.equal(requested.run.route_requested, true);
  assert.equal(requested.state.blockEmissionTurnClosed, true, 'the request opens no route gate');

  const running = slice.transition(selectRoute(recorded, 'direct-build').state, { intent: 'route-request' });
  assert.equal(running.rejected, undefined, 'a running slice takes the request');
  assert.equal(running.run.route_requested, true);
  assert.equal(running.run.active, 'a');
});

test('an accepted route-choice consumes a route request; a rejected one keeps it', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
  const answered = slice.transition(recorded, { intent: 'continuation', value: 'yes' }).state;
  const requested = slice.transition(answered, { intent: 'route-request' }).state;

  const chosen = slice.transition(requested, { intent: 'route-choice' });
  assert.equal(chosen.rejected, undefined);
  assert.equal(chosen.run.route_requested, false, 'the picker answer consumes the request');

  // With the request consumed, the `yes` answer continues after the slice closes.
  let state = slice.transition(chosen.state, { intent: 'direct-build' }).state;
  for (let i = 0; i < 2; i++) state = slice.transition(state, { intent: 'complete' }).state;
  assert.equal(slice.transition(state, { intent: 'complete' }).continuation, 'auto_continue');

  // A route-choice refused while a slice runs keeps the request.
  const running = slice.transition(selectRoute(answered, 'direct-build').state, { intent: 'route-request' }).state;
  const refused = slice.transition(running, { intent: 'route-choice' });
  assert.equal(refused.rejected, 'ALREADY_RUNNING');
  assert.equal(refused.run.route_requested, true);
});

test('the archive complete answers continuation in each resolution and consumes a route request', () => {
  const recorded = slice.transition(slice.initialState, { recordedList: ['a', 'b'] }).state;
  const closeFirst = (state) => {
    let current = selectRoute(state, 'direct-build').state;
    current = slice.transition(current, { intent: 'complete' }).state;
    current = slice.transition(current, { intent: 'complete' }).state;
    return slice.transition(current, { intent: 'complete' });
  };

  // Only the archive complete answers continuation.
  const midRoute = slice.transition(selectRoute(recorded, 'direct-build').state, { intent: 'complete' });
  assert.equal(midRoute.continuation, undefined);

  // Unanswered and `no` ask for the route picker.
  const unanswered = closeFirst(recorded);
  assert.equal(unanswered.continuation, 'route_choice');
  assert.equal(unanswered.state.autoContinueReady, false);
  assert.equal(slice.transition(unanswered.state, { intent: 'auto-continue' }).rejected, 'ROUTE_CHOICE_REQUIRED');
  const no = closeFirst(slice.transition(recorded, { intent: 'continuation', value: 'no' }).state);
  assert.equal(no.continuation, 'route_choice');
  assert.equal(slice.transition(no.state, { intent: 'auto-continue' }).rejected, 'ROUTE_CHOICE_REQUIRED');

  // `yes` continues, and only then is auto-continue accepted.
  const yesState = slice.transition(recorded, { intent: 'continuation', value: 'yes' }).state;
  const yes = closeFirst(yesState);
  assert.equal(yes.continuation, 'auto_continue');
  assert.equal(yes.state.autoContinueReady, true);
  const next = slice.transition(yes.state, { intent: 'auto-continue' });
  assert.equal(next.rejected, undefined);
  assert.equal(next.run.active, 'b');

  // A route request made while the slice runs beats a `yes` answer and is consumed by the close.
  let running = selectRoute(yesState, 'direct-build').state;
  running = slice.transition(running, { intent: 'route-request' }).state;
  running = slice.transition(slice.transition(running, { intent: 'complete' }).state, { intent: 'complete' }).state;
  const requested = slice.transition(running, { intent: 'complete' });
  assert.equal(requested.continuation, 'route_choice');
  assert.equal(requested.run.route_requested, false, 'the close consumes the request');
  assert.equal(requested.run.continuation, 'yes', 'the answer itself stays');
  assert.equal(slice.transition(requested.state, { intent: 'auto-continue' }).rejected, 'ROUTE_CHOICE_REQUIRED');

  // The last slice ends the set, whatever the answer or a request.
  const finalState = slice.transition(yes.state, { intent: 'route-request' }).state;
  let current = slice.transition(finalState, { intent: 'auto-continue' }).state;
  current = slice.transition(current, { intent: 'complete' }).state;
  current = slice.transition(current, { intent: 'complete' }).state;
  const done = slice.transition(current, { intent: 'complete' });
  assert.equal(done.continuation, 'set_complete');
  assert.equal(done.run.route_requested, false);
  assert.deepEqual(done.run.pending, []);
  assert.equal(slice.transition(done.state, { intent: 'auto-continue' }).rejected, 'ROUTE_CHOICE_REQUIRED');
});
