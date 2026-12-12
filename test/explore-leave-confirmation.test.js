'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');

const idea = require('../sai-state/machines/explore-idea.js');

const ROOT = path.join(__dirname, '..');
const SAI_STATE_TOOL = path.join(ROOT, 'bin', 'sai-state.js');

function cli(argv) {
  const result = spawnSync(process.execPath, [SAI_STATE_TOOL, ...argv], { encoding: 'utf8' });
  return { code: result.status, json: result.stdout ? JSON.parse(result.stdout) : null };
}

function atStage(stage) {
  let current = idea.initialState;
  while (current.stage !== stage) current = idea.transition(current, { intent: 'next-step' }).state;
  return current;
}

test('I1: pause keeps the stage, sections, and moves, and only resume leaves it', () => {
  const recorded = idea.transition(atStage('review-edge-cases'), { sections: { 'implementation-details': { state: 'agreed' } } }).state;
  const paused = idea.transition(recorded, { intent: 'pause' });
  assert.equal(paused.state.exploration, 'paused');
  assert.equal(paused.run.exploration, 'paused');
  assert.equal(paused.state.stage, 'review-edge-cases');
  assert.deepEqual(paused.state.sections, recorded.sections);
  assert.ok(!('rejected' in paused));

  for (const event of [{ intent: 'next-step' }, { intent: 'goto', target: 'explore-change', reason: 'user-request' }, { intent: 'poc-lane-late' }, { sections: { 'explore-change': { state: 'open' } } }, { intent: 'pause' }, { intent: 'close-explore' }, {}]) {
    const answer = idea.transition(paused.state, event);
    assert.equal(answer.rejected, 'EXPLORATION_PAUSED', JSON.stringify(event));
    assert.deepEqual(answer.state, paused.state, 'a paused exploration never changes');
  }

  const resumed = idea.transition(paused.state, { intent: 'resume' });
  assert.equal(resumed.state.exploration, 'active');
  assert.equal(resumed.state.stage, 'review-edge-cases');
  assert.deepEqual(resumed.state.sections, recorded.sections);
  assert.ok(!('rejected' in resumed));
  // The agreed implementation-details section survives the pause and is skipped.
  assert.equal(idea.transition(resumed.state, { intent: 'next-step' }).state.stage, 'crystallize');
});

test('E9: a paused exploration at crystallize resumes at crystallize', () => {
  const paused = idea.transition(atStage('crystallize'), { intent: 'pause' }).state;
  assert.equal(idea.transition(paused, { intent: 'resume' }).state.stage, 'crystallize');
});

test('E7 and I1: close discards the explore state and leaves the closed mark', () => {
  const recorded = idea.transition(atStage('review-edge-cases'), { sections: { 'review-edge-cases': { state: 'agreed' } } }).state;
  const closed = idea.transition(recorded, { intent: 'close-explore' });
  assert.equal(closed.state.exploration, 'closed');
  assert.equal(closed.state.stage, 'explore-change');
  assert.deepEqual(closed.state.sections, idea.initialState.sections);
  assert.deepEqual(closed.state.moves, []);

  for (const event of [{ intent: 'next-step' }, { intent: 'resume' }, { intent: 'pause' }, { sections: { 'explore-change': { state: 'open' } } }, {}]) {
    const answer = idea.transition(closed.state, event);
    assert.equal(answer.rejected, 'EXPLORATION_CLOSED', JSON.stringify(event));
    assert.equal(answer.state.exploration, 'closed');
  }
});

test('E10: resume without a paused exploration changes nothing', () => {
  const start = atStage('implementation-details');
  const answer = idea.transition(start, { intent: 'resume' });
  assert.equal(answer.rejected, 'NOT_PAUSED');
  assert.deepEqual(answer.state, start);
});

test('status reads the exploration in every state and changes nothing', () => {
  const paused = idea.transition(idea.initialState, { intent: 'pause' }).state;
  const closed = idea.transition(idea.initialState, { intent: 'close-explore' }).state;
  for (const [state, expected] of [[idea.initialState, 'active'], [paused, 'paused'], [closed, 'closed']]) {
    const answer = idea.transition(state, { intent: 'status' });
    assert.equal(answer.run.exploration, expected);
    assert.ok(!('rejected' in answer));
    assert.deepEqual(answer.state, state);
  }
});

test('a state stored before the field existed is an active exploration', () => {
  const legacy = { stage: 'review-edge-cases', ideaList: [], edgeCaseList: null };
  assert.equal(idea.project(legacy).run.exploration, 'active');
  assert.equal(idea.transition(legacy, { intent: 'next-step' }).state.stage, 'implementation-details');
});

test('E11: the paused and closed marks survive in the store, and a new invocation reset reopens them', () => {
  const key = 'explore-leave-confirmation-' + process.pid;
  const id = cli(['spawn', '--key', key]).json.id;
  try {
    cli(['emit', id, 'explore-idea@1', '--set', 'intent=next-step']);
    const paused = cli(['emit', id, 'explore-idea@1', '--set', 'intent=pause']);
    assert.equal(paused.json.run.exploration, 'paused');
    assert.equal(paused.json.stage, 'review-edge-cases');

    const spawned = cli(['spawn', '--key', key]);
    assert.equal(spawned.json.id, id);
    const status = cli(['emit', id, 'explore-idea@1', '--set', 'intent=status']);
    assert.equal(status.json.run.exploration, 'paused');
    assert.equal(status.json.stage, 'review-edge-cases');

    const refused = cli(['emit', id, 'explore-idea@1', '--set', 'intent=next-step']);
    assert.equal(refused.json.rejected, 'EXPLORATION_PAUSED');
    assert.equal(refused.json.stage, 'review-edge-cases');

    assert.equal(cli(['emit', id, 'explore-idea@1', '--set', 'intent=resume']).json.run.exploration, 'active');

    const closed = cli(['emit', id, 'explore-idea@1', '--set', 'intent=close-explore']);
    assert.equal(closed.json.run.exploration, 'closed');
    assert.equal(cli(['emit', id, 'explore-idea@1', '--set', 'intent=status']).json.run.exploration, 'closed');

    cli(['reset', id, 'explore-idea@1']);
    const fresh = cli(['emit', id, 'explore-idea@1', '--set', 'intent=status']);
    assert.equal(fresh.json.run.exploration, 'active');
    assert.equal(fresh.json.stage, 'explore-change');
  } finally {
    cli(['close', id]);
  }
});
