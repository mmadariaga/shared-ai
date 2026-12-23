'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');

const machine = require('../sai-state/machines/implement-run.js');
const registry = require('../sai-state/registry.js');

const SAI_STATE_TOOL = path.join(__dirname, '..', 'bin', 'sai-state.js');

function run(...events) {
  let state = machine.initialState;
  let result = null;
  for (const event of events) {
    result = machine.transition(state, event);
    state = result.state;
  }
  return result;
}

const start = { kind: 'start', dir: '/tmp/claude-1000/sai/implement-demo-1a2b' };

test('implement-run@1 is registered and declares the machine contract', () => {
  assert.ok(registry.has('implement-run@1'));
  assert.equal(machine.machineId, 'implement-run@1');
  assert.equal(typeof machine.transition, 'function');
  assert.equal(typeof machine.project, 'function');
  assert.equal(machine.initialState.stage, 'idle');
  assert.equal(machine.project(machine.initialState).next.follow, 'none');
});

test('an unknown or missing event kind is an invalid event', () => {
  assert.equal(machine.transition(machine.initialState, { kind: 'nope' }), null);
  assert.equal(machine.transition(machine.initialState, {}), null);
  assert.equal(machine.transition(machine.initialState, null), null);
});

test('start opens the run once and keeps the run directory', () => {
  const result = run(start);
  assert.equal(result.state.stage, 'running');
  assert.equal(result.run.dir, start.dir);
  assert.equal(machine.transition(result.state, start).rejected, 'ALREADY_RUNNING');
  assert.equal(machine.transition(machine.initialState, { kind: 'start' }).rejected, 'run directory required');
});

test('each obstacle has a budget of three attempts and the fourth is exhaustion', () => {
  let state = run(start).state;
  for (let spent = 1; spent <= 3; spent++) {
    const result = machine.transition(state, { kind: 'attempt', obstacle: 'step-2' });
    assert.equal(result.rejected, undefined);
    assert.deepEqual(result.budgets['step-2'], { spent, limit: 3 });
    state = result.state;
  }
  const exhausted = machine.transition(state, { kind: 'attempt', obstacle: 'step-2' });
  assert.equal(exhausted.rejected, 'exhaustion');
  assert.equal(exhausted.exhausted, 'step-2');
  assert.deepEqual(exhausted.budgets['step-2'], { spent: 3, limit: 3 });
  const other = machine.transition(state, { kind: 'attempt', obstacle: 'final-suite' });
  assert.deepEqual(other.budgets['final-suite'], { spent: 1, limit: 3 });
});

test('an escalation waits for the answer; continue resets only that obstacle, stop stops the run', () => {
  let state = run(start,
    { kind: 'attempt', obstacle: 'step-2' }, { kind: 'attempt', obstacle: 'step-2' }, { kind: 'attempt', obstacle: 'step-2' },
    { kind: 'attempt', obstacle: 'final-suite' }).state;
  state = machine.transition(state, { kind: 'escalate', obstacle: 'step-2' }).state;
  assert.equal(state.stage, 'escalated');
  assert.equal(state.blocker, 'step-2');
  assert.equal(machine.transition(state, { kind: 'attempt', obstacle: 'step-2' }).rejected, 'run is not running');
  assert.equal(machine.transition(state, { kind: 'answer', obstacle: 'final-suite', choice: 'continue' }).rejected,
    'obstacle is not the open escalation');
  assert.equal(machine.transition(state, { kind: 'answer', obstacle: 'step-2', choice: 'maybe' }).rejected,
    'choice must be continue or stop');

  const resumed = machine.transition(state, { kind: 'answer', obstacle: 'step-2', choice: 'continue' });
  assert.equal(resumed.state.stage, 'running');
  assert.equal(resumed.state.blocker, '');
  assert.equal(resumed.budgets['step-2'], undefined);
  assert.deepEqual(resumed.budgets['final-suite'], { spent: 1, limit: 3 });

  const stopped = machine.transition(state, { kind: 'answer', obstacle: 'step-2', choice: 'stop' });
  assert.equal(stopped.state.stage, 'stopped');
});

test('an answer without an open escalation changes nothing', () => {
  const result = machine.transition(run(start).state, { kind: 'answer', obstacle: 'step-2', choice: 'continue' });
  assert.equal(result.rejected, 'no escalation is waiting');
  assert.equal(result.state.stage, 'running');
});

test('steps and references are recorded as identifiers and paths without duplicates', () => {
  const result = run(start,
    { kind: 'step-start', step: 'step-1' },
    { kind: 'record', ref: 'report', path: '/tmp/claude-1000/sai/implement-demo-1a2b/reports/step-1-red.yaml' },
    { kind: 'record', ref: 'report', path: '/tmp/claude-1000/sai/implement-demo-1a2b/reports/step-1-red.yaml' },
    { kind: 'record', ref: 'deviation', path: '/tmp/claude-1000/sai/implement-demo-1a2b/deviations.md' },
    { kind: 'record', ref: 'override', path: '/tmp/claude-1000/sai/implement-demo-1a2b/overrides.md' },
    { kind: 'record', ref: 'finding', path: '/tmp/claude-1000/sai/implement-demo-1a2b/findings.md' },
    { kind: 'record', ref: 'baseline', path: '/tmp/claude-1000/sai/implement-demo-1a2b/baseline-dirty.txt' },
    { kind: 'record', ref: 'swap', path: '/tmp/claude-1000/sai/implement-demo-1a2b/swap.json' },
    { kind: 'record', ref: 'swap', path: '/tmp/claude-1000/sai/implement-demo-1a2b/swap.json' },
    { kind: 'step-done', step: 'step-1' },
    { kind: 'step-done', step: 'step-1' });
  assert.deepEqual(result.run.committed, ['step-1']);
  assert.equal(result.run.step, '');
  assert.equal(result.run.reports.length, 1);
  assert.equal(result.run.deviations.length, 1);
  assert.equal(result.run.overrides.length, 1);
  assert.equal(result.run.findings.length, 1);
  assert.equal(result.run.baselines.length, 1);
  assert.deepEqual(result.run.swaps, ['/tmp/claude-1000/sai/implement-demo-1a2b/swap.json']);
  assert.equal(machine.transition(result.state, { kind: 'record', ref: 'essay', path: '/x' }).rejected, 'unknown reference kind');
  assert.equal(machine.transition(result.state, { kind: 'record', ref: 'report', path: 'a\nb' }).rejected, 'path required');
  assert.equal(machine.transition(result.state, { kind: 'step-start', step: 'free text with spaces' }).rejected, 'step id required');
});

test('close records the outcome and status never changes the state', () => {
  const base = run(start, { kind: 'step-start', step: 'step-1' });
  assert.deepEqual(machine.transition(base.state, { kind: 'status' }).state, base.state);
  assert.equal(machine.transition(base.state, { kind: 'close', outcome: 'completed' }).state.stage, 'completed');
  assert.equal(machine.transition(base.state, { kind: 'close', outcome: 'later' }).rejected,
    'outcome must be completed, escalated, or stopped');
  assert.equal(machine.transition(machine.initialState, { kind: 'close', outcome: 'completed' }).rejected, 'run is not started');
});

test('project re-derives the run view from a persisted state', () => {
  const result = run(start, { kind: 'attempt', obstacle: 'step-1' }, { kind: 'step-start', step: 'step-1' });
  const projected = machine.project(JSON.parse(JSON.stringify(result.state)));
  assert.equal(projected.run.status, 'running');
  assert.equal(projected.run.step, 'step-1');
  assert.deepEqual(projected.budgets['step-1'], { spent: 1, limit: 3 });
});

test('the sai-state store carries the run view and resumes it after the coordinator loses its context', () => {
  const call = (args, input) => {
    const result = spawnSync(process.execPath, [SAI_STATE_TOOL, ...args], { encoding: 'utf8', input: input || '' });
    return { status: result.status, payload: result.stdout.trim() ? JSON.parse(result.stdout) : null };
  };
  const key = `implement-run-test-${process.pid}-${Date.now()}`;
  const id = call(['spawn', '--key', key]).payload.id;
  try {
    const emit = event => call(['emit', id, 'implement-run@1', '-'], JSON.stringify(event));
    assert.equal(emit(start).payload.stage, 'running');
    emit({ kind: 'attempt', obstacle: 'step-1' });
    emit({ kind: 'record', ref: 'deviation', path: '/tmp/claude-1000/sai/implement-demo-1a2b/deviations.md' });
    const reports = ['green', 'review', 'fix'].map(name => `${start.dir}/${name}.json`);
    const baseline = `${start.dir}/baseline-dirty.txt`;
    emit({ kind: 'record', ref: 'report-dir', path: start.dir });
    emit({ kind: 'record', ref: 'baseline', path: baseline });
    for (const path of reports) {
      const { payload } = emit({ kind: 'record', ref: 'report', path });
      assert.equal(Object.hasOwn(payload.run, 'reports'), false);
      assert.equal(Object.hasOwn(payload.run, 'baselines'), false);
      assert.deepEqual(payload.run.report_dirs, [start.dir]);
    }
    const step = call(['emit', id, 'implement-run@1', '--set', 'kind=step-start', '--set', 'step=step-1']).payload;
    const status = emit({ kind: 'status' }).payload;
    assert.deepEqual(status.run.reports, reports);
    assert.deepEqual(status.run.baselines, [baseline]);
    assert.deepEqual({ ...step.run, reports, baselines: [baseline] }, status.run);
    assert.equal(status.stage, 'running');
    assert.equal(status.run.dir, start.dir);
    assert.deepEqual(status.run.deviations, ['/tmp/claude-1000/sai/implement-demo-1a2b/deviations.md']);
    assert.deepEqual(status.budgets['step-1'], { spent: 1, limit: 3 });
    assert.equal(status.next.follow, 'none');
    assert.equal(emit({ kind: 'bogus' }).status, 1);
  } finally {
    call(['close', id]);
  }
});

test('a finished run does not block the next start; an interrupted one still resumes', () => {
  const next = { kind: 'start', dir: '/tmp/claude-1000/sai/implement-demo-3c4d' };
  for (const outcome of ['completed', 'stopped']) {
    const finished = run(start, { kind: 'step-start', step: 'step-1' }, { kind: 'attempt', obstacle: 'step-1' },
      { kind: 'step-done', step: 'step-1' }, { kind: 'close', outcome });
    const fresh = machine.transition(finished.state, next);
    assert.equal(fresh.rejected, undefined, `start after ${outcome} must be accepted`);
    assert.equal(fresh.state.stage, 'running');
    assert.equal(fresh.run.dir, next.dir);
    assert.deepEqual(fresh.run.committed, []);
    assert.deepEqual(fresh.budgets, {});
  }
  const escalated = run(start, { kind: 'escalate', obstacle: 'step-1' });
  assert.equal(machine.transition(escalated.state, next).rejected, 'ALREADY_RUNNING');
  assert.equal(machine.transition(escalated.state, next).state.dir, start.dir);
});

test('worker handles are registered per role and a second handle without a replacement warns', () => {
  const create = (role, handle, reason = 'create') => ({ kind: 'record', ref: 'worker', role, handle, reason });
  const first = run(start, create('red', 'agent-red-1'), create('green', 'agent-green-1'));
  assert.equal(first.warnings, undefined);
  assert.deepEqual(first.run.workers, ['red:agent-red-1', 'green:agent-green-1']);

  const repeated = machine.transition(first.state, create('red', 'agent-red-1'));
  assert.equal(repeated.warnings, undefined, 'the same handle is registered once, without a warning');
  assert.deepEqual(repeated.run.workers, ['red:agent-red-1', 'green:agent-green-1']);

  const drift = machine.transition(first.state, create('red', 'agent-red-2'));
  assert.deepEqual(drift.warnings, ['WORKER_HANDLE_CHANGED']);
  assert.equal(drift.rejected, undefined, 'the warning rejects nothing');
  assert.deepEqual(drift.run.workers, ['red:agent-red-1', 'green:agent-green-1', 'red:agent-red-2']);

  for (const reason of ['replace', 'resume']) {
    const planned = machine.transition(first.state, create('red', 'agent-red-2', reason));
    assert.equal(planned.warnings, undefined, `${reason} is a planned change`);
    assert.deepEqual(planned.run.workers.slice(-1), ['red:agent-red-2']);
  }

  const afterReplace = run(start, create('red', 'a1'), create('red', 'a2', 'replace'));
  assert.deepEqual(machine.transition(afterReplace.state, create('red', 'a2')).warnings, undefined);
  assert.deepEqual(machine.transition(afterReplace.state, create('red', 'a3')).warnings, ['WORKER_HANDLE_CHANGED'], 'only the current handle of the role is compared');
});

test('a worker record needs a run, a role, a handle, and a reason', () => {
  const create = (fields) => ({ kind: 'record', ref: 'worker', ...fields });
  assert.equal(machine.transition(machine.initialState, create({ role: 'red', handle: 'h1', reason: 'create' })).rejected, 'run is not started');
  const running = run(start).state;
  assert.equal(machine.transition(running, create({ handle: 'h1', reason: 'create' })).rejected, 'role required');
  assert.equal(machine.transition(running, create({ role: 'r:ed', handle: 'h1', reason: 'create' })).rejected, 'role required');
  assert.equal(machine.transition(running, create({ role: 'red', reason: 'create' })).rejected, 'handle required');
  assert.equal(machine.transition(running, create({ role: 'red', handle: 'h1', reason: 'again' })).rejected, 'reason must be create, replace, or resume');
  assert.equal(machine.transition(running, create({ role: 'red', handle: 'h1' })).rejected, 'reason must be create, replace, or resume');
  assert.equal(machine.transition(running, { kind: 'record', ref: 'essay', path: '/x' }).rejected, 'unknown reference kind');
  assert.deepEqual(run(start).run.workers, []);
});

test('the emit response carries WORKER_HANDLE_CHANGED and the handles survive a resumed store', () => {
  const call = (args) => {
    const result = spawnSync(process.execPath, [SAI_STATE_TOOL, ...args], { encoding: 'utf8' });
    return { status: result.status, payload: result.stdout.trim() ? JSON.parse(result.stdout) : null };
  };
  const key = `implement-run-workers-test-${process.pid}-${Date.now()}`;
  const id = call(['spawn', '--key', key]).payload.id;
  try {
    call(['emit', id, 'implement-run@1', '--set', 'kind=start', '--set-path', `dir=${start.dir}`]);
    const record = (handle, reason) => call(['emit', id, 'implement-run@1', '--set', 'kind=record', '--set', 'ref=worker', '--set', 'role=red', '--set', `handle=${handle}`, '--set', `reason=${reason}`]);
    const first = record('ses_abc123', 'create');
    assert.equal(first.status, 0);
    assert.equal(first.payload.warnings, undefined);
    const changed = record('ses_def456', 'create');
    assert.equal(changed.status, 0);
    assert.deepEqual(changed.payload.warnings, ['WORKER_HANDLE_CHANGED']);
    assert.deepEqual(changed.payload.run.workers, ['red:ses_abc123', 'red:ses_def456']);
    const planned = record('ses_ghi789', 'replace');
    assert.equal(planned.payload.warnings, undefined);
    const status = call(['emit', id, 'implement-run@1', '--set', 'kind=status']).payload;
    assert.equal(status.warnings, undefined, 'a status read repeats no earlier warning');
    assert.equal(status.run.workers.length, 3);
  } finally {
    call(['close', id]);
  }
});

test('implement-run@1 carries the publication answer of /sai-build: recorded, replaced, resumed, and fresh on a new run', () => {
  assert.equal(machine.initialState.publication, '');
  assert.equal(machine.transition(machine.initialState, { kind: 'publication', value: 'yes' }).rejected, 'run is not running');
  const started = run(start);
  assert.equal(started.run.publication, '', 'a direct /sai-3-implement run carries an unused empty field');
  for (const value of ['maybe', '', undefined, true]) assert.equal(machine.transition(started.state, { kind: 'publication', value }).rejected, 'publication must be yes or no or draft');
  const yes = machine.transition(started.state, { kind: 'publication', value: 'yes' });
  assert.equal(yes.run.publication, 'yes');
  assert.equal(machine.project(yes.state).run.publication, 'yes', 'a resumed run reads the recorded answer');
  assert.equal(machine.transition(yes.state, { kind: 'publication', value: 'no' }).run.publication, 'no');
  assert.equal(machine.transition(yes.state, { kind: 'publication', value: 'draft' }).run.publication, 'draft', 'the build stores draft as it is');
  const withWorker = machine.transition(yes.state, { kind: 'record', ref: 'worker', role: 'red', handle: 'ses_1', reason: 'create' });
  assert.equal(withWorker.run.publication, 'yes', 'the other events leave the answer alone');
  const closed = machine.transition(yes.state, { kind: 'close', outcome: 'completed' });
  assert.equal(closed.run.publication, 'yes');
  const checkpoint = machine.transition(closed.state, { kind: 'expert_checkpoint', value: 'done' });
  assert.equal(checkpoint.rejected, undefined, '/sai-build records its checkpoint after the segment closed its run');
  assert.equal(checkpoint.run.expert_checkpoint, 'done');
  const stopped = machine.transition(yes.state, { kind: 'close', outcome: 'stopped' });
  assert.equal(machine.transition(stopped.state, { kind: 'publication', value: 'no' }).rejected, 'run is not running', 'a stopped run takes no publication answer');
  assert.equal(machine.transition(stopped.state, { kind: 'expert_checkpoint', value: 'done' }).run.expert_checkpoint, 'done', 'the composing command records its checkpoint over a stopped segment');
  const carried = machine.transition(closed.state, { kind: 'start', dir: '/tmp/claude-1000/sai/implement-demo-2c3d' });
  assert.equal(carried.run.status, 'running');
  assert.equal(carried.run.publication, '', 'a completed run starts fresh, so /sai-build records the answer again in segment 3');
  assert.equal(machine.transition(carried.state, { kind: 'publication', value: 'yes' }).run.publication, 'yes');
});

test('the emit of the publication event reaches the store and survives a resumed run', () => {
  const call = (args) => {
    const result = spawnSync(process.execPath, [SAI_STATE_TOOL, ...args], { encoding: 'utf8' });
    return { status: result.status, payload: result.stdout.trim() ? JSON.parse(result.stdout) : null };
  };
  const key = `implement-run-publication-test-${process.pid}-${Date.now()}`;
  const id = call(['spawn', '--key', key]).payload.id;
  try {
    call(['emit', id, 'implement-run@1', '--set', 'kind=start', '--set-path', `dir=${start.dir}`]);
    const recorded = call(['emit', id, 'implement-run@1', '--set', 'kind=publication', '--set', 'value=yes']);
    assert.equal(recorded.status, 0);
    assert.equal(recorded.payload.run.publication, 'yes');
    const status = call(['emit', id, 'implement-run@1', '--set', 'kind=status']).payload;
    assert.equal(status.run.publication, 'yes');
    const replaced = call(['emit', id, 'implement-run@1', '--set', 'kind=publication', '--set', 'value=no']);
    assert.equal(replaced.payload.run.publication, 'no');
  } finally {
    call(['close', id]);
  }
});

test('implement-run@1 keeps the /sai-build run base, last temporary commit, directory, and stage record across a fresh run', () => {
  const base = 'a'.repeat(40);
  const head = 'b'.repeat(40);
  const recorded = run(
    start,
    { kind: 'build_base', commit: base },
    { kind: 'build_dir', dir: '/tmp/claude-1000/sai/build-demo-1a2b' },
    { kind: 'close', outcome: 'completed' },
    { kind: 'build_head', commit: head },
    { kind: 'expert_checkpoint', value: 'done' },
    { kind: 'start', dir: '/tmp/claude-1000/sai/implement-demo-3c4d' },
  );
  assert.equal(recorded.state.stage, 'running');
  assert.equal(recorded.state.dir, '/tmp/claude-1000/sai/implement-demo-3c4d');
  assert.equal(recorded.run.build_base, base);
  assert.equal(recorded.run.build_head, head);
  assert.equal(recorded.run.build_dir, '/tmp/claude-1000/sai/build-demo-1a2b');
  assert.equal(recorded.run.expert_checkpoint, 'done');
  assert.deepEqual(recorded.state.committed, []);

  const reset = machine.transition(recorded.state, { kind: 'build_reset' });
  assert.equal(reset.run.build_base, '');
  assert.equal(reset.run.build_head, '');
  assert.equal(reset.run.build_dir, '');
  assert.equal(reset.run.expert_checkpoint, '');
});

test('implement-run@1 records the composing command that owns the build fields, keeps it across a fresh run, and drops it on build_reset', () => {
  const idle = run({ kind: 'build_owner', value: 'deep-review' }, { kind: 'build_base', commit: 'a'.repeat(40) });
  assert.equal(idle.rejected, undefined, 'the owner is recorded before the implement segment starts');
  assert.equal(idle.run.build_owner, 'deep-review');
  const started = machine.transition(idle.state, { kind: 'start', dir: '/tmp/claude-1000/sai/implement-demo-3c4d' });
  assert.equal(started.run.build_owner, 'deep-review', 'the owner survives the start of the implement segment');
  const stopped = machine.transition(started.state, { kind: 'close', outcome: 'stopped' });
  assert.equal(machine.transition(stopped.state, { kind: 'build_owner', value: 'build' }).run.build_owner, 'build', 'an explicit later value replaces it');
  assert.equal(machine.transition(stopped.state, { kind: 'build_reset' }).run.build_owner, '');
  assert.match(machine.transition(stopped.state, { kind: 'build_owner', value: 'review' }).rejected, /build_owner must be build or deep-review/);
});

test('/sai-build records the review base and the closed expert stage across a fresh run, and build_reset drops the review base', () => {
  const base = 'a'.repeat(40);
  const head = 'b'.repeat(40);
  const recorded = run(
    start,
    { kind: 'build_base', commit: base },
    { kind: 'close', outcome: 'completed' },
    { kind: 'build_head', commit: head },
    { kind: 'review_base', commit: head },
    { kind: 'expert_checkpoint', value: 'expert' },
    { kind: 'start', dir: '/tmp/claude-1000/sai/implement-demo-3c4d' },
  );
  assert.equal(recorded.rejected, undefined);
  assert.equal(recorded.run.review_base, head, 'the review base survives the retried run');
  assert.equal(recorded.run.expert_checkpoint, 'expert');
  const done = machine.transition(recorded.state, { kind: 'expert_checkpoint', value: 'done' });
  assert.equal(done.run.review_base, head, 'the review base is kept until build_reset');
  const reset = machine.transition(done.state, { kind: 'build_reset' });
  assert.equal(reset.run.review_base, '');
  assert.equal(reset.run.expert_checkpoint, '');
  assert.match(run(start, { kind: 'review_base', commit: 'abc123' }).rejected, /full hexadecimal commit id/);
});

test('review_base is immutable until build_reset: a same-value replay succeeds, another value is rejected without mutation', () => {
  const first = 'a'.repeat(40);
  const later = 'b'.repeat(40);
  const recorded = run(start, { kind: 'build_head', commit: first }, { kind: 'review_base', commit: first });
  const advanced = machine.transition(recorded.state, { kind: 'build_head', commit: later });
  assert.equal(advanced.run.build_head, later, 'build_head still advances');
  const conflicting = machine.transition(advanced.state, { kind: 'review_base', commit: later });
  assert.match(conflicting.rejected, /review_base is already recorded/);
  assert.equal(machine.transition(advanced.state, { kind: 'status' }).run.review_base, first, 'the rejected emit leaves the base unchanged');
  const replay = machine.transition(advanced.state, { kind: 'review_base', commit: first });
  assert.equal(replay.rejected, undefined, 'a same-value replay succeeds');
  assert.equal(replay.run.review_base, first);
  const reset = machine.transition(advanced.state, { kind: 'build_reset' });
  const reassigned = machine.transition(reset.state, { kind: 'review_base', commit: later });
  assert.equal(reassigned.rejected, undefined, 'build_reset allows a new assignment');
  assert.equal(reassigned.run.review_base, later);
});

test('the build commit fields take only a full commit id', () => {
  assert.match(run(start, { kind: 'build_base', commit: 'abc123' }).rejected, /full hexadecimal commit id/);
  assert.match(run(start, { kind: 'build_dir' }).rejected, /build directory required/);
});

test('/sai-deep-review records its answer and build state before its implement segment starts, and they reach that segment', () => {
  const base = 'a'.repeat(40);
  const head = 'b'.repeat(40);
  const idle = run(
    { kind: 'expert_answer', value: 'auto' },
    { kind: 'build_base', commit: base },
    { kind: 'build_dir', dir: '/tmp/claude-1000/sai/build-demo-1a2b' },
    { kind: 'build_head', commit: head },
  );
  assert.equal(idle.rejected, undefined);
  assert.equal(idle.state.stage, 'idle', 'recording the composing command state starts no implement run');
  assert.equal(idle.run.expert_answer, 'auto', 'a rerun reads the answer before the implement segment ran');
  assert.equal(idle.run.build_base, base);
  assert.equal(idle.run.build_head, head);

  const started = machine.transition(idle.state, { kind: 'start', dir: '/tmp/claude-1000/sai/implement-demo-3c4d' });
  assert.equal(started.run.status, 'running');
  assert.equal(started.run.build_base, base, 'the squash base survives the start of the implement segment');
  assert.equal(started.run.build_head, head);
  assert.equal(started.run.build_dir, '/tmp/claude-1000/sai/build-demo-1a2b');
  assert.equal(started.run.expert_answer, '', 'a fresh implement run resets the answer, which the composing command records again');

  const stopped = machine.transition(started.state, { kind: 'close', outcome: 'stopped' });
  const rerun = machine.transition(stopped.state, { kind: 'build_head', commit: 'c'.repeat(40) });
  assert.equal(rerun.run.build_head, 'c'.repeat(40), 'a rerun advances build_head over a stopped implement run');
  assert.equal(machine.transition(machine.initialState, { kind: 'build_reset' }).rejected, undefined, 'build_reset is harmless on an idle session');
  assert.equal(machine.transition(machine.initialState, { kind: 'publication', value: 'yes' }).rejected, 'run is not running', 'the publication answer still needs a run');
});
