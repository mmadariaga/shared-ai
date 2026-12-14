'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const machine = require('../sai-state/machines/plan-run.js');

function run(...events) {
  let state = machine.initialState;
  let result = null;
  for (const event of events) {
    result = machine.transition(state, event);
    assert.equal(result.rejected, undefined, JSON.stringify(event));
    state = result.state;
  }
  return result;
}

const start = { kind: 'start', dir: '/tmp/claude-1000/sai/plan-demo-1a2b' };
const done = segment => ({ kind: 'segment-done', segment });
const begin = segment => ({ kind: 'segment-start', segment });

test('a new spec segment revises the whole plan: both completions and the expert checkpoint clear, answers and records stay', () => {
  const result = run(
    start,
    { kind: 'publication', value: 'yes' },
    { kind: 'expert_answer', value: 'auto' },
    { kind: 'record', ref: 'baseline', path: '/tmp/claude-1000/sai/plan-demo-1a2b/baseline-dirty.txt' },
    begin('spec'), done('spec'), begin('design'), done('design'),
    { kind: 'expert_checkpoint', value: 'done' },
    begin('spec'),
  );
  assert.deepEqual(result.state.completed, []);
  assert.equal(result.state.expert_checkpoint, '');
  assert.equal(result.state.segment, 'spec');
  assert.equal(result.state.publication, 'yes');
  assert.equal(result.state.expert_answer, 'auto');
  assert.deepEqual(result.state.baselines, ['/tmp/claude-1000/sai/plan-demo-1a2b/baseline-dirty.txt']);
});

test('a new design segment keeps a completed spec and clears the design completion and the expert checkpoint', () => {
  const result = run(start, begin('spec'), done('spec'), begin('design'), done('design'), { kind: 'expert_checkpoint', value: 'skipped' }, begin('design'));
  assert.deepEqual(result.state.completed, ['spec']);
  assert.equal(result.state.expert_checkpoint, '');
});

test('the help names the reset of segment-start', () => {
  const help = machine.help || machine.HELP || {};
  assert.match(JSON.stringify(help), /no longer completed, and expert_checkpoint is cleared/);
});

test('only completed Spec unlocks Design, and an unstarted segment cannot complete', () => {
  const { state } = run(start, begin('spec'));
  assert.equal(machine.transition(state, begin('design')).rejected, 'spec must complete before design starts');
  assert.equal(machine.transition(state, done('design')).rejected, 'segment was not started');
  const design = run(start, begin('spec'), done('spec'), begin('design'), done('spec'), done('design'));
  assert.deepEqual(design.state.completed, ['spec', 'design']);
});

test('closing on an unanswered escalation preserves the active segment for the answer', () => {
  const { state } = run(start, begin('spec'), done('spec'), begin('design'),
    { kind: 'escalate', obstacle: 'plan-tests' }, { kind: 'close', outcome: 'escalated' },
    { kind: 'answer', obstacle: 'plan-tests', choice: 'continue' }, done('design'));
  assert.deepEqual(state.completed, ['spec', 'design']);
});
