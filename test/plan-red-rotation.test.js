'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const machine = require('../sai-state/machines/plan-run.js');
const fileManifest = require('../sai/tools/file-manifest.js');
const settings = require('../sai/tools/project-settings.js');

const MARKER = '<!-- sai-plan: incomplete -->';
const step = (state, event) => machine.transition(state, event);
const running = () => step(machine.initialState, { kind: 'start', dir: '/tmp/plan-run' }).state;
const worker = (handle, reason) => ({ kind: 'record', ref: 'worker', role: 'red', handle, reason });

function provisional(...steps) {
  const body = steps.map(([n, title, scenarios]) => [
    `## Step ${n}: ${title}`,
    '',
    `- [ ] Step ${n}: ${title}`,
    '',
    '**Tests**:',
    '',
    '**Scenarios**:',
    ...scenarios.map((s) => `- ${s}`),
    '',
  ].join('\n'));
  return [MARKER, '# Tasks', '', ...body].join('\n');
}

function report(plan_tests) {
  return {
    status: 'completed',
    summary: 'ok',
    changed_files: [],
    test_command: 'node --test',
    notes: '',
    plan_tests,
    modified_tests: [],
  };
}

test('the plan run registers the Plan RED worker and rotates it with a hand-off', () => {
  const first = step(running(), worker('r1', 'create'));
  const rotated = step(first.state, worker('r2', 'rotate'));
  assert.equal(rotated.warnings, undefined);
  assert.deepEqual(rotated.run.workers, ['red:r1', 'red:r2']);
  const pending = step(rotated.state, { kind: 'handoff', path: '/tmp/plan-run/handoff-red-1.md' });
  assert.equal(pending.run.handoff, '/tmp/plan-run/handoff-red-1.md');
  assert.equal(step(pending.state, { kind: 'handoff-received' }).run.handoff, '');
  assert.equal(step(running(), { kind: 'handoff' }).rejected, 'hand-off path required');
  assert.equal(step(machine.initialState, { kind: 'handoff-received' }).rejected, 'run is not running');
});

test('a provisional plan takes one step per turn and keeps the marker until the plan is complete', () => {
  const text = provisional(
    [1, 'Greeting', ['shows the greeting']],
    [2, 'Farewell', ['shows the farewell']],
  );
  const first = fileManifest.planWriteback(text, report([
    { step: 1, test_command: 'node --test a', tests: [{ path: 'a.test.js', name: 'shows the greeting' }] },
  ]), []);
  assert.deepEqual(first.errors, []);
  assert.equal(first.plan, 'incomplete');
  assert.match(first.text, /^<!-- sai-plan: incomplete -->/);
  assert.match(first.text, /\*\*Test Command\*\*: node --test a/);
  assert.match(first.text, /\*\*Scenarios\*\*:\n- shows the farewell/, 'the pending step keeps its scenarios');

  const last = fileManifest.planWriteback(first.text, report([
    { step: 2, test_command: 'node --test b', tests: [{ path: 'b.test.js', name: 'shows the farewell' }] },
  ]), []);
  assert.deepEqual(last.errors, []);
  assert.equal(last.plan, 'complete');
  assert.doesNotMatch(last.text, /sai-plan: incomplete/);
  assert.doesNotMatch(last.text, /\*\*Scenarios\*\*/);
  assert.match(last.text, /a\.test\.js :: shows the greeting/);
  assert.match(last.text, /b\.test\.js :: shows the farewell/);
});

test('a provisional plan refuses a report that names no test for a scenario step, and a closure with scenarios left', () => {
  const text = provisional([1, 'Greeting', ['shows the greeting']]);
  const empty = fileManifest.planWriteback(text, report([]), []);
  assert.notEqual(empty.errors.length, 0);
  const noTests = fileManifest.planWriteback(text, report([{ step: 1, test_command: 'x', tests: [] }]), []);
  assert.notEqual(noTests.errors.length, 0);
});

test('resume requires both citations and command, then closes without replaying accepted tests', () => {
  const text = provisional([1, 'Greeting', ['shows the greeting']]) + '\n**Test Command**: node --test a\n';
  assert.ok(fileManifest.planWriteback(text, report([]), []).errors.length);
  const accepted = text.replace('**Tests**:', '**Tests**:\n- a.test.js :: shows the greeting');
  const result = fileManifest.planWriteback(accepted, report([]), []);
  assert.equal(result.plan, 'complete');
  assert.match(result.text, /a.test.js :: shows the greeting/);
  assert.doesNotMatch(result.text, /Scenarios|sai-plan: incomplete/);
  const unfinished = [MARKER, '## Step 1: Docs', '- [ ] Step 1: Docs', '**Tests**:'].join('\n');
  assert.ok(fileManifest.planWriteback(unfinished, report([]), []).errors.length);
});

test('a provisional plan without scenarios closes on an empty report and loses the marker', () => {
  const text = [MARKER, '# Tasks', '', '## Step 1: Docs', '', '- [ ] Step 1: Docs', '', '**Files Affected**:', '- M README.md', '', '**What Changes**: text', '', '**Closure criterion**: the file holds the section.', ''].join('\n');
  const closed = fileManifest.planWriteback(text, report([]), []);
  assert.deepEqual(closed.errors, []);
  assert.equal(closed.plan, 'complete');
  assert.doesNotMatch(closed.text, /sai-plan: incomplete/);
});

test('startable refuses a provisional plan until the plan RED completes it', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'provisional-plan-'));
  try {
    const dir = path.join(root, 'openspec', 'changes', 'greeting');
    fs.mkdirSync(path.join(dir, 'specs', 'greeting'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'proposal.md'), '# Proposal\n');
    fs.writeFileSync(path.join(dir, 'specs', 'greeting', 'spec.md'), '# Spec\n');
    fs.writeFileSync(path.join(dir, 'tasks.md'), provisional([1, 'Greeting', ['shows the greeting']]));
    const refused = fileManifest.checkStartable('greeting', root);
    assert.equal(refused.ok, false);
    assert.match(refused.detail, /incomplete/);
    fs.writeFileSync(path.join(dir, 'tasks.md'), '# Tasks\n\n## Step 1: Greeting\n\n- [ ] Step 1: Greeting\n\n**Tests**:\n- a.test.js :: shows the greeting\n\n**Test Command**: node --test a\n');
    assert.equal(fileManifest.checkStartable('greeting', root).ok, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('the plan RED rotation threshold defaults to 200000 tokens and rejects other values', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'red-handoff-'));
  try {
    const read = settings.get('plan.redHandoffTokens', { cwd });
    assert.deepEqual([read.value, read.warnings], [null, []]);
    fs.mkdirSync(path.join(cwd, '.sai'));
    fs.writeFileSync(path.join(cwd, '.sai', 'settings.jsonc'), JSON.stringify({ plan: { redHandoffTokens: 'ask' } }));
    const warned = settings.get('plan.redHandoffTokens', { cwd });
    assert.equal(warned.value, null);
    assert.match(warned.warnings[0], /plan\.redHandoffTokens .*positive integer; the threshold stays at 200000 tokens/);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});
