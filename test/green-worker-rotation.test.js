'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const machine = require('../sai-state/machines/implement-run.js');
const settings = require('../sai/tools/project-settings.js');

const ID = 'implement.greenHandoffTokens';
const step = (state, event) => machine.transition(state, event);
const running = () => step(machine.initialState, { kind: 'start', dir: '/tmp/run' }).state;
const worker = (handle, reason) => ({ kind: 'record', ref: 'worker', role: 'green', handle, reason });

test('a rotated GREEN worker is recorded with no warning and no attempt spent', () => {
  const first = step(running(), worker('g1', 'create'));
  const rotated = step(first.state, worker('g2', 'rotate'));
  assert.equal(rotated.rejected, undefined);
  assert.equal(rotated.warnings, undefined);
  assert.deepEqual(rotated.budgets, {});
  assert.deepEqual(rotated.run.workers, ['green:g1', 'green:g2']);
});

test('a pending hand-off stays in the run state until its successor receives it', () => {
  const pending = step(running(), { kind: 'handoff', path: '/tmp/run/handoff-green-1.md' });
  assert.equal(pending.run.handoff, '/tmp/run/handoff-green-1.md');
  const later = step(pending.state, { kind: 'step-start', step: 'step-2' });
  assert.equal(machine.project(later.state).run.handoff, '/tmp/run/handoff-green-1.md');
  const received = step(later.state, { kind: 'handoff-received' });
  assert.equal(received.run.handoff, '');
  const closed = step(pending.state, { kind: 'close', outcome: 'completed' });
  assert.equal(step(closed.state, { kind: 'start', dir: '/tmp/run-2' }).run.handoff, '', 'a fresh run starts with no hand-off');
});

test('a hand-off needs a path and a running run', () => {
  assert.equal(step(running(), { kind: 'handoff' }).rejected, 'hand-off path required');
  assert.equal(step(machine.initialState, { kind: 'handoff', path: '/tmp/h.md' }).rejected, 'run is not running');
  assert.equal(step(machine.initialState, { kind: 'handoff-received' }).rejected, 'run is not running');
});

test('the threshold setting takes a positive integer and warns on any other value, ask included', () => {
  const read = value => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'green-handoff-'));
    try {
      if (value !== undefined) {
        fs.mkdirSync(path.join(cwd, '.sai'));
        fs.writeFileSync(path.join(cwd, '.sai', 'settings.jsonc'), JSON.stringify({ implement: { greenHandoffTokens: value } }));
      }
      return settings.get(ID, { cwd });
    } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
  };
  assert.deepEqual([read(undefined).value, read(undefined).warnings], [null, []]);
  assert.deepEqual([read(120000).value, read(120000).warnings], [120000, []]);
  for (const value of ['ask', 0, -1, 1.5, '300000', true]) {
    const { value: used, warnings } = read(value);
    assert.equal(used, null, String(value));
    assert.equal(warnings.length, 1, String(value));
    assert.match(warnings[0], /implement\.greenHandoffTokens .*positive integer; the threshold stays at 200000 tokens/);
  }
});
