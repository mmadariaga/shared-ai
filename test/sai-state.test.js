'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync, spawnSync } = require('child_process');
const crypto = require('crypto');

const { resolveTempRoot } = require('../sai/tools/temp-root.js');
const { sessionFile, sessionDir, isUuidv4, STATE_VERSION, persistMachineOutcome, normalizeEventText } = require('../bin/sai-state.js');

function cleanup(ids) {
  for (const id of ids) {
    try {
      fs.rmSync(sessionFile(id), { force: true });
    } catch {
      // best-effort cleanup only
    }
  }
}

const SAI_STATE_TOOL = path.join(__dirname, '..', 'bin', 'sai-state.js');

// Runs the CLI without a shell. A helper call emit(id, machineId, event) is
// rewritten to `emit <id> <machineId> -` with the event on stdin.
function invokeCommand(...args) {
  let input = '';
  let argv = args;
  if (args[0] === 'emit' && args.length === 4) {
    input = args[3];
    argv = [...args.slice(0, 3), '-'];
  }
  return runCli(argv, input);
}

function runCli(argv, input) {
  const result = spawnSync(process.execPath, [SAI_STATE_TOOL, ...argv], { encoding: 'utf8', input: input || '' });
  return { stdout: result.stdout || '', stderr: result.stderr || '', exitCode: result.status };
}

test('CLI: spawn derives deterministic UUIDv4 from key (E3)', () => {
  const key = 'test-key-123';
  const result1 = invokeCommand('spawn', '--key', key);
  assert.equal(result1.exitCode, 0, 'spawn should succeed');

  const json1 = JSON.parse(result1.stdout);
  assert.ok(json1.id, 'spawn should return id');
  assert.ok(isUuidv4(json1.id), 'id should be valid UUIDv4');

  // Same key should derive same id
  const result2 = invokeCommand('spawn', '--key', key);
  assert.equal(result2.exitCode, 0, 'second spawn should succeed');
  const json2 = JSON.parse(result2.stdout);
  assert.equal(json2.id, json1.id, 'same key should derive same id');

  cleanup([json1.id]);
});

test('CLI: spawn --reset puts the named machines back at their initial state in one call', () => {
  const key = `spawn-reset-${process.pid}-${Date.now()}`;
  const ids = [];
  try {
    const opened = JSON.parse(runCli(['spawn', '--key', key]).stdout);
    ids.push(opened.id);
    const moved = JSON.parse(invokeCommand('emit', opened.id, 'explore-idea@1', JSON.stringify({ intent: 'poc-lane' })).stdout);
    assert.equal(moved.stage, 'poc-lane');
    const before = JSON.parse(fs.readFileSync(sessionFile(opened.id), 'utf8')).stateByMachine['explore-idea@1'];

    const result = runCli(['spawn', '--key', key, '--reset', 'explore-idea@1', '--reset', 'explore-slice@1']);
    assert.equal(result.exitCode, 0, result.stderr);
    const { received_at: resetAt, ...resetPayload } = JSON.parse(result.stdout);
    assert.ok(resetAt);
    assert.deepEqual(resetPayload, { id: opened.id, reset: ['explore-idea@1', 'explore-slice@1'] });
    const stored = JSON.parse(fs.readFileSync(sessionFile(opened.id), 'utf8')).stateByMachine;
    assert.equal(stored['explore-idea@1'].rev, before.rev + 1);
    assert.equal(stored['explore-idea@1'].lastEventId, '');
    const status = JSON.parse(invokeCommand('emit', opened.id, 'explore-idea@1', JSON.stringify({ intent: 'status' })).stdout);
    assert.equal(status.stage, 'explore-change');

    const recovery = runCli(['spawn', '--key', key]);
    const { received_at: recoveryAt, ...recoveryPayload } = JSON.parse(recovery.stdout);
    assert.deepEqual(recoveryPayload, { id: opened.id });
  } finally {
    cleanup(ids);
  }
});

test('CLI: spawn --reset keeps the session fields outside the reset machines', () => {
  const key = `spawn-reset-fields-${process.pid}-${Date.now()}`;
  const ids = [];
  try {
    const opened = JSON.parse(runCli(['spawn', '--key', key]).stdout);
    ids.push(opened.id);
    const file = sessionFile(opened.id);
    const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, JSON.stringify({ ...stored, blocks: { demo: { hash: 'h', text: 't' } } }));
    assert.equal(runCli(['spawn', '--key', key, '--reset', 'explore-slice@1']).exitCode, 0);
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).blocks, { demo: { hash: 'h', text: 't' } });
  } finally {
    cleanup(ids);
  }
});

test('CLI: spawn --reset with an unknown machine writes nothing and fails', () => {
  const key = `spawn-reset-unknown-${process.pid}-${Date.now()}`;
  const result = runCli(['spawn', '--key', key, '--reset', 'no-such-machine@1']);
  assert.equal(result.exitCode, 1);
  assert.equal(JSON.parse(result.stdout).error, 'UNKNOWN_MACHINE');
  assert.equal(JSON.parse(result.stdout).id, undefined);
  assert.equal(runCli(['spawn', '--key', key, '--reset']).exitCode, 2);
});

test('CLI: spawn without key returns exit code 2', () => {
  const result = invokeCommand('spawn');
  assert.equal(result.exitCode, 2, 'spawn without key should fail with exit code 2');
});

test('CLI: emit returns minimal wire outcome {stage, next, ...} (E2)', () => {
  const key = 'test-emit-key';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;

  try {
    const event = JSON.stringify({ intent: 'next-step' });
    const result = invokeCommand('emit', id, 'explore-idea@1', event);
    assert.equal(result.exitCode, 0, 'emit should succeed');

    const json = JSON.parse(result.stdout);
    assert.ok(json.stage !== undefined, 'response should have stage');
    assert.ok(json.next, 'response should have next');
    assert.ok(json.next.follow, 'next should have follow');
    assert.ok(json.next.hint, 'next should have hint');
  } finally {
    cleanup([id]);
  }
});

test('CLI: emit with invalid machineId returns error field with closed literals (E2)', () => {
  const key = 'test-invalid-machine';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;

  try {
    // Test INVALID_EVENT
    const event = JSON.stringify({ intent: 'test' });
    const result = invokeCommand('emit', id, 'invalid-machine', event);
    assert.equal(result.exitCode, 1, 'emit with invalid machine should fail with exit code 1');
    const json = JSON.parse(result.stdout);
    assert.ok(json.error, 'response should have error field');
    assert.match(json.error, /INVALID_EVENT|UNKNOWN_MACHINE|VERSION_MISMATCH/,
      'error should be a closed literal');
  } finally {
    cleanup([id]);
  }
});

test('CLI: emit without required arguments returns exit code 2', () => {
  const result = invokeCommand('emit');
  assert.equal(result.exitCode, 2, 'emit without args should fail with exit code 2');
});

test('CLI: emit rejects invalid JSON event', () => {
  const key = 'test-invalid-json';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;

  try {
    const result = invokeCommand('emit', id, 'explore-idea@1', 'not-json');
    assert.equal(result.exitCode, 1, 'emit with invalid JSON should fail with exit code 1');
    const json = JSON.parse(result.stdout);
    assert.ok(json.error, 'response should have error field');
  } finally {
    cleanup([id]);
  }
});

test('CLI: close deletes session file (E5)', () => {
  const key = 'test-close-key';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;
  const file = sessionFile(id);

  try {
    assert.ok(fs.existsSync(file), 'session file should exist after spawn');

    const result = invokeCommand('close', id);
    assert.equal(result.exitCode, 0, 'close should succeed');

    assert.ok(!fs.existsSync(file), 'session file should be deleted after close');
  } finally {
    cleanup([id]);
  }
});

test('CLI: close without id returns exit code 2', () => {
  const result = invokeCommand('close');
  assert.equal(result.exitCode, 2, 'close without id should fail with exit code 2');
});

test('CLI: spawn reuse-or-fresh returns same id for same key', () => {
  const key = 'test-reuse-key';

  const spawn1 = invokeCommand('spawn', '--key', key);
  const id1 = JSON.parse(spawn1.stdout).id;

  // Emit an event
  const event = JSON.stringify({ intent: 'next-step' });
  invokeCommand('emit', id1, 'explore-idea@1', event);

  // Spawn again with same key
  const spawn2 = invokeCommand('spawn', '--key', key);
  const id2 = JSON.parse(spawn2.stdout).id;

  try {
    assert.equal(id2, id1, 'same key should reuse same id');
  } finally {
    cleanup([id1]);
  }
});

test('CLI: version mismatch discards old session files (E4)', () => {
  const key = 'test-version-mismatch';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;
  const file = sessionFile(id);

  try {
    // Write a session file with old version
    const oldSession = {
      createdAt: Date.now(),
      stateVersion: '1.0.0', // old version
      stateByMachine: {},
    };
    fs.writeFileSync(file, JSON.stringify(oldSession));

    // Spawn should discard the old file and create a fresh session
    const spawn2 = invokeCommand('spawn', '--key', key);
    assert.equal(spawn2.exitCode, 0, 'spawn should succeed despite version mismatch');

    const json = JSON.parse(spawn2.stdout);
    // Verify we got a valid response
    assert.ok(json.id, 'should return valid id');

    // Check the stored session has new version
    const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(stored.stateVersion, STATE_VERSION, 'should have updated version');
  } finally {
    cleanup([id]);
  }
});

test('CLI: SESSION_FILE_CORRUPT warning in response (E4)', () => {
  const key = 'test-corrupt-warning';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;
  const file = sessionFile(id);

  try {
    // Write corrupt JSON
    fs.writeFileSync(file, 'not-json');

    // emit should detect corruption
    const event = JSON.stringify({ intent: 'next-step' });
    const result = invokeCommand('emit', id, 'explore-idea@1', event);
    assert.equal(result.exitCode, 0, 'emit should succeed despite corruption');

    const json = JSON.parse(result.stdout);
    assert.ok(json.warnings, 'response should have warnings array');
    assert.ok(json.warnings.includes('SESSION_FILE_CORRUPT'),
      'warnings should include SESSION_FILE_CORRUPT');
  } finally {
    cleanup([id]);
  }
});

test('CLI: idempotency — last eventId per machine (E1)', () => {
  const key = 'test-idempotency';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;

  try {
    // First emit
    const event1 = JSON.stringify({ intent: 'next-step' });
    const result1 = invokeCommand('emit', id, 'explore-idea@1', event1);
    assert.equal(result1.exitCode, 0);
    const json1 = JSON.parse(result1.stdout);
    const stage1 = json1.stage;

    // Emit same event again (idempotent)
    const result2 = invokeCommand('emit', id, 'explore-idea@1', event1);
    assert.equal(result2.exitCode, 0);
    const json2 = JSON.parse(result2.stdout);

    // Second emit should reflect current state (may differ based on machine logic)
    // but the store should handle replayed events correctly
    assert.ok(json2.stage !== undefined, 'idempotent emit should return valid response');
  } finally {
    cleanup([id]);
  }
});

test('CLI: usage message on invalid command', () => {
  const result = invokeCommand('invalid-command');
  assert.equal(result.exitCode, 2, 'invalid command should fail with exit code 2');
});

test('CLI: session file persists state across invocations', () => {
  const key = 'test-persistence';

  // First spawn
  const spawn1 = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn1.stdout).id;

  try {
    // Emit event
    const event = JSON.stringify({ intent: 'next-step' });
    const emit1 = invokeCommand('emit', id, 'explore-idea@1', event);
    assert.equal(emit1.exitCode, 0);

    // Session file should exist and be readable
    const file = sessionFile(id);
    assert.ok(fs.existsSync(file), 'session file should exist');

    const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.ok(stored.stateByMachine, 'session should have stateByMachine');
    assert.equal(stored.stateVersion, STATE_VERSION, 'should have correct version');
  } finally {
    cleanup([id]);
  }
});

test('machines: explore-idea@1 is registered and reachable', () => {
  const key = 'test-explore-idea-machine';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;

  try {
    const event = JSON.stringify({ intent: 'next-step' });
    const result = invokeCommand('emit', id, 'explore-idea@1', event);
    assert.equal(result.exitCode, 0, 'explore-idea@1 should be reachable');

    const json = JSON.parse(result.stdout);
    assert.ok(json.stage !== undefined, 'should return stage from machine');
    assert.ok(json.next, 'should return next pointer from machine');
  } finally {
    cleanup([id]);
  }
});

test('machines: explore-slice@1 is registered and reachable', () => {
  const key = 'test-explore-slice-machine';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;

  try {
    const event = JSON.stringify({ intent: 'direct-build' });
    const result = invokeCommand('emit', id, 'explore-slice@1', event);
    assert.equal(result.exitCode, 0, 'explore-slice@1 should be reachable');

    const json = JSON.parse(result.stdout);
    assert.ok(json.stage !== undefined, 'should return stage from machine');
    assert.ok(json.next, 'should return next pointer from machine');
  } finally {
    cleanup([id]);
  }
});

test('machines: explore-slice@1 persists a parked slice across emits and resumes it on the wire', () => {
  const key = 'test-explore-slice-park-resume';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;
  const emit = (event) => {
    const result = invokeCommand('emit', id, 'explore-slice@1', JSON.stringify(event));
    assert.equal(result.exitCode, 0, `emit ${JSON.stringify(event)} should succeed`);
    return JSON.parse(result.stdout);
  };

  try {
    invokeCommand('reset', id, 'explore-slice@1');
    const recorded = emit({ recordedList: ['a', 'b'] });
    assert.equal(recorded.stage, 'waiting');
    assert.equal(recorded.next.follow, 'sai/commands/explore/steps/route-selector.md',
      'a successful inventory checkpoint exposes the native picker step');
    assert.equal(emit({ intent: 'direct-build' }).rejected, 'ROUTE_CHOICE_REQUIRED',
      'presenting the picker does not unlock a route');
    assert.equal(emit({ intent: 'route-choice' }).next.follow,
      'sai/commands/explore/steps/route-selector.md', 'a valid picker answer unlocks route processing');
    assert.equal(emit({ intent: 'direct-build' }).stage, 'build-implement');
    assert.equal(emit({ intent: 'complete' }).stage, 'backfill');
    const failed = emit({ intent: 'fail' });
    assert.equal(failed.stage, 'waiting');
    assert.ok(!('parked' in failed), 'parked cursors never travel on the wire');
    assert.equal(emit({ intent: 'direct-build' }).rejected, 'RESUMPTION_REQUIRED',
      'a parked slice needs its resume intent');
    const retry = emit({ intent: 'resume-direct-build' });
    assert.ok(!('rejected' in retry));
    assert.equal(retry.stage, 'backfill');
  } finally {
    cleanup([id]);
  }
});

test('machines: re-crystallization replaces persisted Explore completion state', () => {
  const key = 'test-explore-slice-recrystallized-inventory';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;
  const emit = (event) => {
    const result = invokeCommand('emit', id, 'explore-slice@1', JSON.stringify(event));
    assert.equal(result.exitCode, 0, `emit ${JSON.stringify(event)} should succeed`);
    return JSON.parse(result.stdout);
  };

  try {
    invokeCommand('reset', id, 'explore-slice@1');
    emit({ recordedList: ['a', 'b'] });
    emit({ intent: 'route-choice' });
    emit({ intent: 'direct-build' });
    emit({ intent: 'complete' });
    emit({ intent: 'complete' });
    emit({ intent: 'complete' });

    const before = JSON.parse(fs.readFileSync(sessionFile(id), 'utf8'))
      .stateByMachine['explore-slice@1'].state;
    assert.deepEqual(before.done, ['a']);

    const replacement = emit({ recordedList: ['a', 'c'] });
    assert.equal(replacement.next.follow, 'sai/commands/explore/steps/route-selector.md');
    const replaced = JSON.parse(fs.readFileSync(sessionFile(id), 'utf8'))
      .stateByMachine['explore-slice@1'].state;
    assert.deepEqual(replaced.set, ['a', 'c']);
    assert.deepEqual(replaced.done, [], 'persisted completion from the previous set must not skip reused names');

    emit({ intent: 'route-choice' });
    emit({ intent: 'direct-build' });
    const restarted = JSON.parse(fs.readFileSync(sessionFile(id), 'utf8'))
      .stateByMachine['explore-slice@1'].state;
    assert.equal(restarted.active, 'a', 'the newest ordered set starts at its first name');
    assert.equal(restarted.stage, 'build-implement');
  } finally {
    cleanup([id]);
  }
});

test('sessionDir and sessionFile utilities work correctly', () => {
  const dir = sessionDir();
  assert.ok(typeof dir === 'string', 'sessionDir should return string');
  assert.ok(dir.includes('sai-state'), 'sessionDir should contain sai-state');

  const id = crypto.randomUUID();
  const file = sessionFile(id);
  assert.ok(file.includes(id), 'sessionFile should contain id');
  assert.ok(file.includes('.json'), 'sessionFile should end with .json');
  assert.ok(file.startsWith(dir), 'sessionFile should be under sessionDir');
});

test('sessions live in the SAI temp root of the harness', () => {
  assert.equal(sessionDir(), path.join(resolveTempRoot('claude'), 'sai-state'));
});

// Linux ignores the temp environment; Windows and macOS root the SAI temp root in it.
test('on Linux the temp environment receives no session', { skip: process.platform !== 'linux' }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-state-env-'));
  try {
    const env = { ...process.env, TMPDIR: tmp, TEMP: tmp, TMP: tmp };
    const result = spawnSync(process.execPath, [SAI_STATE_TOOL, 'spawn', '--key', 'test-sessions-root'], { encoding: 'utf8', env });
    assert.equal(result.status, 0, result.stderr);
    const id = JSON.parse(result.stdout).id;
    cleanup([id]);
    assert.deepEqual(fs.readdirSync(tmp), [], 'the temp environment receives nothing');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('a copy installed under an opencode root stores its sessions in the opencode SAI temp root', { skip: process.platform === 'linux' && !fs.existsSync('/tmp/opencode') }, () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-state-opencode-'));
  try {
    const sai = path.join(base, 'opencode', 'sai');
    const repo = path.join(__dirname, '..');
    fs.mkdirSync(path.join(sai, 'bin'), { recursive: true });
    fs.copyFileSync(SAI_STATE_TOOL, path.join(sai, 'bin', 'sai-state.js'));
    fs.cpSync(path.join(repo, 'sai-state'), path.join(sai, 'sai-state'), { recursive: true });
    fs.cpSync(path.join(repo, 'sai', 'tools'), path.join(sai, 'tools'), { recursive: true });
    const result = spawnSync(process.execPath, [path.join(sai, 'bin', 'sai-state.js'), 'spawn', '--key', 'test-sessions-opencode'], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const id = JSON.parse(result.stdout).id;
    const file = path.join(resolveTempRoot('opencode'), 'sai-state', id + '.json');
    try {
      assert.ok(fs.existsSync(file), 'the session file sits in the opencode root');
    } finally {
      fs.rmSync(file, { force: true });
    }
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('CLI: reset clears one machine state in a fresh session', () => {
  const key = 'test-reset-fresh';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;

  try {
    // Reset a machine that has no prior state (fresh session)
    const reset = invokeCommand('reset', id, 'security-steps@1');
    assert.equal(reset.exitCode, 0, 'reset on fresh session should succeed');
    const json = JSON.parse(reset.stdout);
    assert.equal(json.reset, 'security-steps@1', 'reset should return the machine id');
  } finally {
    cleanup([id]);
  }
});

test('CLI: reset resets one machine to initial state and preserves others', () => {
  const key = 'test-reset-multiple';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;

  try {
    // Emit to explore-idea to establish state
    const event1 = JSON.stringify({ intent: 'next-step' });
    const emit1 = invokeCommand('emit', id, 'explore-idea@1', event1);
    assert.equal(emit1.exitCode, 0);

    // Emit to security-steps to establish state
    const event2 = JSON.stringify({ step_ids: ['resolve-security-scope'] });
    const emit2 = invokeCommand('emit', id, 'security-steps@1', event2);
    assert.equal(emit2.exitCode, 0);
    const json2 = JSON.parse(emit2.stdout);
    assert.equal(json2.stage, 'discover-module-map', 'security should be past first step');

    // Reset only security-steps
    const reset = invokeCommand('reset', id, 'security-steps@1');
    assert.equal(reset.exitCode, 0);

    // Verify security is back to initial state
    const project = invokeCommand('emit', id, 'security-steps@1', JSON.stringify({}));
    assert.equal(project.exitCode, 0);
    const json3 = JSON.parse(project.stdout);
    assert.equal(json3.stage, 'resolve-security-scope', 'security should be reset to initial step');

    // Verify explore-idea state is preserved
    const exploreCheck = invokeCommand('emit', id, 'explore-idea@1', event1);
    assert.equal(exploreCheck.exitCode, 0);
    const json4 = JSON.parse(exploreCheck.stdout);
    assert.ok(json4.stage !== undefined, 'explore-idea state should be preserved');
  } finally {
    cleanup([id]);
  }
});

test('CLI: reset with unknown machine id returns UNKNOWN_MACHINE', () => {
  const key = 'test-reset-unknown';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;

  try {
    const reset = invokeCommand('reset', id, 'nonexistent@1');
    assert.equal(reset.exitCode, 1, 'reset with unknown machine should fail with exit code 1');
    const json = JSON.parse(reset.stdout);
    assert.equal(json.error, 'UNKNOWN_MACHINE', 'should return UNKNOWN_MACHINE error');
  } finally {
    cleanup([id]);
  }
});

test('CLI: reset with missing args returns exit code 2', () => {
  const key = 'test-reset-missing-args';
  const spawn = invokeCommand('spawn', '--key', key);
  const id = JSON.parse(spawn.stdout).id;

  try {
    // Missing machineId
    const result1 = invokeCommand('reset', id);
    assert.equal(result1.exitCode, 2, 'reset missing machineId should return exit code 2');

    // Missing both id and machineId
    const result2 = invokeCommand('reset');
    assert.equal(result2.exitCode, 2, 'reset missing all args should return exit code 2');
  } finally {
    cleanup([id]);
  }
});

test('isUuidv4 validates UUIDv4 format correctly', () => {
  assert.ok(isUuidv4('550e8400-e29b-41d4-a716-446655440000'), 'valid v4 UUID should pass');
  assert.ok(isUuidv4('12345678-1234-4234-9234-123456789012'), 'valid v4 UUID should pass');
  assert.ok(!isUuidv4('550e8400-e29b-31d4-a716-446655440000'), 'v3 UUID should fail');
  assert.ok(!isUuidv4('550e8400-e29b-51d4-a716-446655440000'), 'v5 UUID should fail');
  assert.ok(!isUuidv4('invalid-uuid'), 'invalid UUID should fail');
  assert.ok(!isUuidv4(''), 'empty string should fail');
});

test('STATE_VERSION is exported correctly', () => {
  assert.ok(typeof STATE_VERSION === 'string', 'STATE_VERSION should be string');
  assert.match(STATE_VERSION, /^\d+\.\d+\.\d+$/, 'STATE_VERSION should be semantic version');
});

test('CLI: a write from a record read before another writer wrote is refused with STORE_CONFLICT and keeps the other writer\'s state', () => {
  const key = 'test-concurrent-' + Date.now() + '-' + Math.floor(Math.random() * 1000000);
  const spawn = invokeCommand('spawn', '--key', key);
  assert.equal(spawn.exitCode, 0, 'spawn should succeed');
  const id = JSON.parse(spawn.stdout).id;
  try {
    // Both writers start from the same snapshot.
    const staleRecord = JSON.parse(fs.readFileSync(sessionFile(id), 'utf8'));
    // First writer: security via CLI.
    const secEvent = JSON.stringify({ step_ids: ['resolve-security-scope'] });
    const secRes = invokeCommand('emit', id, 'security-steps@1', secEvent);
    assert.equal(secRes.exitCode, 0, 'security emit should succeed');
    const before = fs.readFileSync(sessionFile(id), 'utf8');
    // Second writer: performance from the stale snapshot. The revision counter
    // detects the crossed write and nothing is written. A direct call avoids
    // timing flakiness while exercising the same check.
    const perfNext = { stage: 'map-stack-hot-paths', done: ['resolve-performance-scope'] };
    const perfWire = { stage: perfNext.stage, next: { follow: 'sai/commands/performance/steps/map-stack-hot-paths.md', hint: 'fetch the map-stack-hot-paths step' } };
    assert.throws(
      () => persistMachineOutcome(id, staleRecord, 'performance-steps@1', perfNext, '', perfWire),
      (error) => error.code === 'STORE_CONFLICT',
    );
    assert.equal(fs.readFileSync(sessionFile(id), 'utf8'), before, 'the other writer\'s file is untouched');
    const stored = JSON.parse(before);
    assert.deepEqual(stored.stateByMachine['security-steps@1'].state.done, ['resolve-security-scope']);
    assert.equal(stored.stateByMachine['performance-steps@1'], undefined);
  } finally {
    cleanup([id]);
  }
});

function spawnTestSession(prefix) {
  const key = prefix + '-' + Date.now() + '-' + Math.floor(Math.random() * 1000000);
  return JSON.parse(invokeCommand('spawn', '--key', key).stdout).id;
}

test('stdin emit: normalizeEventText strips a leading BOM and surrounding line breaks', () => {
  assert.equal(normalizeEventText('\uFEFF{"intent":"plan"}\r\n'), '{"intent":"plan"}');
  assert.equal(normalizeEventText('  {"a":1}  \n'), '{"a":1}');
  assert.equal(normalizeEventText(''), '');
});

test('stdin emit: BOM plus CRLF payload is accepted and advances the machine', () => {
  const id = spawnTestSession('test-stdin-bom');
  try {
    const result = runCli(['emit', id, 'explore-idea@1', '-'], '\uFEFF{"intent":"next-step"}\r\n');
    assert.equal(result.exitCode, 0, 'BOM+CRLF payload should succeed');
    const json = JSON.parse(result.stdout);
    assert.ok(json.stage !== undefined, 'valid emit returns stage');
    assert.equal(json.reason, undefined, 'success carries no reason');
    assert.equal((result.stderr || '').trim(), '', 'success writes nothing to stderr');
  } finally {
    cleanup([id]);
  }
});

test('stdin emit: payload with spaces and non-ASCII placeholders is accepted as received', () => {
  const id = spawnTestSession('test-stdin-spaces');
  try {
    const result = runCli(['emit', id, 'explore-idea@1', '-'], '{"intent":"goto","target":"a b ?","reason":"user-request"}');
    assert.equal(result.exitCode, 0, 'payload with spaces and ? should succeed');
    assert.equal(JSON.parse(result.stdout).rejected, 'GOTO_UNKNOWN_TARGET', 'the payload reached the machine as received');
  } finally {
    cleanup([id]);
  }
});

test('stdin emit: empty stdin returns INVALID_EVENT with EVENT_UNPARSEABLE and exit 1', () => {
  const id = spawnTestSession('test-stdin-empty');
  try {
    const result = runCli(['emit', id, 'explore-idea@1', '-'], '');
    assert.equal(result.exitCode, 1);
    const json = JSON.parse(result.stdout);
    assert.equal(json.error, 'INVALID_EVENT');
    assert.equal(json.reason, 'EVENT_UNPARSEABLE');
    assert.ok(json.next && typeof json.next.follow === 'string', 'next pointer preserved');
    assert.match(result.stderr, /emit <id> <machineId> -/, 'stderr shows the canonical stdin form');
  } finally {
    cleanup([id]);
  }
});

test('stdin emit: truncated, trailing-text, and escaped-quote payloads return EVENT_UNPARSEABLE', () => {
  const id = spawnTestSession('test-stdin-unparseable');
  try {
    for (const bad of ['{"intent":', '{"intent":"plan"} extra', '{\\"intent\\":\\"plan\\"}', '{intent:plan}', 'not-json']) {
      const result = runCli(['emit', id, 'explore-idea@1', '-'], bad);
      assert.equal(result.exitCode, 1, 'unparseable payload exits 1: ' + bad);
      const json = JSON.parse(result.stdout);
      assert.equal(json.error, 'INVALID_EVENT');
      assert.equal(json.reason, 'EVENT_UNPARSEABLE', 'reason present on every parse failure: ' + bad);
    }
  } finally {
    cleanup([id]);
  }
});

test('stdin emit: JSON passed as an argument is a usage error with exit 2', () => {
  const id = spawnTestSession('test-stdin-argv');
  try {
    const result = runCli(['emit', id, 'explore-idea@1', '{"intent":"next-step"}'], '{"intent":"next-step"}');
    assert.equal(result.exitCode, 2, 'argv JSON should be a usage error');
    assert.equal(result.stdout.trim(), '', 'usage error writes no JSON payload');
    assert.match(result.stderr, /emit <id> <machineId> -/, 'usage error shows the stdin form');
  } finally {
    cleanup([id]);
  }
});

test('stdin emit: a missing - marker or extra arguments is a usage error with exit 2', () => {
  const id = spawnTestSession('test-stdin-missing-dash');
  try {
    assert.equal(runCli(['emit', id, 'explore-idea@1'], '{"intent":"next-step"}').exitCode, 2);
    assert.equal(runCli(['emit', id, 'explore-idea@1', '{"intent":', '"plan"}'], '').exitCode, 2);
    assert.equal(runCli(['emit', id, 'explore-idea@1', '-', 'extra'], '{"intent":"next-step"}').exitCode, 2);
  } finally {
    cleanup([id]);
  }
});

test('stdin emit: non-delivery failures return their error without reason', () => {
  const id = spawnTestSession('test-stdin-logic');
  try {
    const invalid = runCli(['emit', id, 'invalid-machine', '-'], '{"intent":"plan"}');
    assert.equal(invalid.exitCode, 1);
    const invalidJson = JSON.parse(invalid.stdout);
    assert.equal(invalidJson.error, 'INVALID_EVENT');
    assert.equal(invalidJson.reason, undefined, 'a non-delivery INVALID_EVENT carries no reason');
    const unknown = runCli(['emit', id, 'no-such-machine@1', '-'], '{"intent":"plan"}');
    assert.equal(unknown.exitCode, 1);
    const unknownJson = JSON.parse(unknown.stdout);
    assert.equal(unknownJson.error, 'UNKNOWN_MACHINE');
    assert.equal(unknownJson.reason, undefined, 'UNKNOWN_MACHINE carries no reason');
  } finally {
    cleanup([id]);
  }
});

// ─── First filed step pointer on reset (step-pointer-with-task) ─────────────

const FIRST_FILED = [
  ['spec-steps@1', 'spec-intake', 'research', 'proposal', 'sai/commands/spec/steps/research.md'],
  ['design-steps@1', 'design-intake', 'research', 'design', 'sai/commands/design/steps/research.md'],
  ['security-steps@1', 'resolve-security-scope', 'discover-module-map', 'resolve-sast-analysis', 'sai/commands/security/steps/discover-module-map.md'],
  ['performance-steps@1', 'resolve-performance-scope', 'map-stack-hot-paths', 'audit-performance-tiers', 'sai/commands/performance/steps/map-stack-hot-paths.md'],
  ['accessibility-steps@1', 'resolve-accessibility-scope', 'map-ui-framework', 'resolve-static-audit', 'sai/commands/accessibility/steps/map-ui-framework.md'],
];

function progressPayload(stepIds) {
  return JSON.stringify({ event: 'progress', step_ids: stepIds, changed_files: [] });
}

test('CLI: reset returns the first filed step pointer for the spec, design, and audit step machines', () => {
  const id = JSON.parse(invokeCommand('spawn', '--key', 'test-reset-first-filed').stdout).id;
  try {
    for (const [machineId, , second, , follow] of FIRST_FILED) {
      const reset = invokeCommand('reset', id, machineId);
      assert.equal(reset.exitCode, 0, `${machineId} reset should succeed`);
      const json = JSON.parse(reset.stdout);
      assert.equal(json.reset, machineId);
      assert.equal(json.stage, second, `${machineId} reset should name the first filed step`);
      assert.equal(json.next.follow, follow, `${machineId} reset should point at the first filed step file`);
      assert.equal(typeof json.next.hint, 'string');
      assert.notEqual(json.next.follow, 'none', 'the reset pointer is never the fileless first step');
    }
  } finally {
    cleanup([id]);
  }
});

test('CLI: reset on a non-step machine keeps the plain {reset} response', () => {
  const id = JSON.parse(invokeCommand('spawn', '--key', 'test-reset-non-step').stdout).id;
  try {
    for (const machineId of ['explore-idea@1', 'explore-slice@1']) {
      const json = JSON.parse(invokeCommand('reset', id, machineId).stdout);
      assert.deepEqual(Object.keys(json), ['received_at', 'reset'], `${machineId} reset carries only the time and reset`);
      assert.equal(json.reset, machineId);
    }
  } finally {
    cleanup([id]);
  }
});

test('CLI: the first progress emit carrying both ids advances past the first filed step', () => {
  const id = JSON.parse(invokeCommand('spawn', '--key', 'test-first-emit-both-ids').stdout).id;
  try {
    for (const [machineId, first, second, third] of FIRST_FILED) {
      invokeCommand('reset', id, machineId);
      const out = runCli(['emit', id, machineId, '--progress', '-'], progressPayload([first, second]));
      assert.equal(out.exitCode, 0, `${machineId} combined first emit should succeed: ${out.stdout}`);
      const json = JSON.parse(out.stdout);
      assert.equal(json.validation.ok, true);
      assert.equal(json.stage, third, `${machineId} should advance to the third step`);
    }
  } finally {
    cleanup([id]);
  }
});

test('CLI: a first progress emit with only the first id returns the reset pointer again, with no error (E5)', () => {
  const id = JSON.parse(invokeCommand('spawn', '--key', 'test-first-emit-first-only').stdout).id;
  try {
    for (const [machineId, first] of FIRST_FILED) {
      const resetJson = JSON.parse(invokeCommand('reset', id, machineId).stdout);
      const out = runCli(['emit', id, machineId, '--progress', '-'], progressPayload([first]));
      assert.equal(out.exitCode, 0, `${machineId} first-only emit should not error`);
      const json = JSON.parse(out.stdout);
      assert.equal(json.error, undefined);
      assert.equal(json.rejected, undefined);
      assert.equal(json.stage, resetJson.stage, `${machineId} should stay on the first filed step`);
      assert.deepEqual(json.next, resetJson.next, `${machineId} should return the same pointer`);
    }
  } finally {
    cleanup([id]);
  }
});


// ---------------------------------------------------------------------------
// Store failures: write failure, write conflict, undeclared step ids, corrupt
// session files, the validator-free verbs, and the retired recovery ledger
// ---------------------------------------------------------------------------

// A preload that injects store failures by environment variable, so a real CLI
// process meets them: `SAI_TEST_FAIL_SESSION_WRITE` makes the session-file rename
// fail, and `SAI_TEST_CROSS_WRITE` makes another writer raise the file's revision
// between this verb's read and its write.
const STORE_STUB_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-store-stub-'));
const STORE_STUB = path.join(STORE_STUB_DIR, 'store-failures.js');
fs.writeFileSync(STORE_STUB, [
  "const fs = require('fs');",
  'const rename = fs.renameSync;',
  'const chmod = fs.chmodSync;',
  "fs.renameSync = (from, to) => { if (process.env.SAI_TEST_FAIL_SESSION_WRITE && /\\.tmp$/.test(String(from))) throw Object.assign(new Error('EACCES: injected'), { code: 'EACCES' }); return rename(from, to); };",
  'fs.chmodSync = (file, mode) => {',
  "  if (process.env.SAI_TEST_CROSS_WRITE && /\\.tmp$/.test(String(file))) {",
  "    const target = String(file).replace(/\\.[0-9a-f]+\\.tmp$/, '');",
  "    const record = JSON.parse(fs.readFileSync(target, 'utf8'));",
  '    record.revision = (record.revision || 0) + 1;',
  '    record.crossed = true;',
  '    fs.writeFileSync(target, JSON.stringify(record));',
  '  }',
  '  return chmod(file, mode);',
  '};',
  '',
].join('\n'));
test.after(() => fs.rmSync(STORE_STUB_DIR, { recursive: true, force: true }));

function runWithStub(argv, input, env) {
  const result = spawnSync(process.execPath, [SAI_STATE_TOOL, ...argv], {
    encoding: 'utf8',
    input: input || '',
    env: Object.assign({}, process.env, { NODE_OPTIONS: '--require ' + JSON.stringify(STORE_STUB) }, env || {}),
  });
  return { stdout: result.stdout || '', stderr: result.stderr || '', exitCode: result.status };
}

function revisionOnDisk(id) {
  return JSON.parse(fs.readFileSync(sessionFile(id), 'utf8')).revision;
}

test('store (E1): a failed session write exits 1 with STORE_WRITE_FAILED, no stage or next, and the file keeps its state', () => {
  const id = spawnTestSession('test-store-write-failed');
  try {
    const before = fs.readFileSync(sessionFile(id), 'utf8');
    const result = runWithStub(['emit', id, 'explore-idea@1', '-'], '{"intent":"next-step"}', { SAI_TEST_FAIL_SESSION_WRITE: '1' });
    assert.equal(result.exitCode, 1);
    const json = JSON.parse(result.stdout);
    assert.deepEqual(Object.keys(json).slice(0, 2), ['received_at', 'error']);
    assert.equal(json.error, 'STORE_WRITE_FAILED');
    assert.equal(json.stage, undefined);
    assert.equal(json.next, undefined);
    assert.match(json.detail, /injected/);
    assert.equal(fs.readFileSync(sessionFile(id), 'utf8'), before, 'the session file keeps its previous state');
    const base = path.basename(sessionFile(id));
    assert.deepEqual(fs.readdirSync(sessionDir()).filter((name) => name.startsWith(base + '.') && name.endsWith('.tmp')), [], 'no temporary file is left behind');
    // The same emit succeeds once the write works: the failed one advanced nothing.
    const retry = runCli(['emit', id, 'explore-idea@1', '-'], '{"intent":"next-step"}');
    assert.equal(retry.exitCode, 0);
    assert.equal(JSON.parse(retry.stdout).error, undefined);
  } finally {
    cleanup([id]);
  }
});

test('store (E1): spawn and reset report a failed session write as STORE_WRITE_FAILED', () => {
  const key = 'test-store-write-failed-verbs-' + process.pid + '-' + Date.now();
  const spawned = runWithStub(['spawn', '--key', key], '', { SAI_TEST_FAIL_SESSION_WRITE: '1' });
  assert.equal(spawned.exitCode, 1);
  assert.equal(JSON.parse(spawned.stdout).error, 'STORE_WRITE_FAILED');
  const id = JSON.parse(runCli(['spawn', '--key', key]).stdout).id;
  try {
    const reset = runWithStub(['reset', id, 'security-steps@1'], '', { SAI_TEST_FAIL_SESSION_WRITE: '1' });
    assert.equal(reset.exitCode, 1);
    const json = JSON.parse(reset.stdout);
    assert.equal(json.error, 'STORE_WRITE_FAILED');
    assert.equal(json.reset, undefined);
  } finally {
    cleanup([id]);
  }
});

test('store (E2): a revision that changed between the read and the rename exits 1 with STORE_CONFLICT and writes nothing', () => {
  const id = spawnTestSession('test-store-conflict');
  try {
    const startRevision = revisionOnDisk(id);
    const result = runWithStub(['emit', id, 'explore-idea@1', '-'], '{"intent":"next-step"}', { SAI_TEST_CROSS_WRITE: '1' });
    assert.equal(result.exitCode, 1);
    const json = JSON.parse(result.stdout);
    assert.equal(json.error, 'STORE_CONFLICT');
    assert.equal(json.stage, undefined);
    assert.equal(json.next, undefined);
    const stored = JSON.parse(fs.readFileSync(sessionFile(id), 'utf8'));
    assert.equal(stored.crossed, true, 'the other writer\'s file stays');
    assert.equal(stored.revision, startRevision + 1, 'this verb replaced nothing');
    assert.equal(stored.stateByMachine['explore-idea@1'], undefined, 'this verb\'s state was not written');
  } finally {
    cleanup([id]);
  }
});

test('store (E2): the revision counter rises by one with every write and a file without one counts as 0', () => {
  const id = spawnTestSession('test-store-revision');
  try {
    assert.equal(revisionOnDisk(id), 1, 'spawn writes revision 1');
    assert.equal(runCli(['emit', id, 'explore-idea@1', '-'], '{"intent":"next-step"}').exitCode, 0);
    assert.equal(revisionOnDisk(id), 2);
    assert.equal(runCli(['reset', id, 'security-steps@1']).exitCode, 0);
    assert.equal(revisionOnDisk(id), 3);
    const record = JSON.parse(fs.readFileSync(sessionFile(id), 'utf8'));
    delete record.revision;
    fs.writeFileSync(sessionFile(id), JSON.stringify(record));
    assert.equal(runCli(['emit', id, 'explore-idea@1', '-'], '{"intent":"next-step"}').exitCode, 0);
    assert.equal(revisionOnDisk(id), 1, 'a legacy file is read as revision 0 and written as 1');
  } finally {
    cleanup([id]);
  }
});

test('store (E3): a step report with an undeclared id is rejected whole with UNKNOWN_STEP_ID and the unchanged pointer', () => {
  const id = spawnTestSession('test-store-unknown-step');
  try {
    runCli(['reset', id, 'spec-steps@1']);
    const first = JSON.parse(runCli(['emit', id, 'spec-steps@1', '-'], JSON.stringify({ step_ids: ['spec-intake'] })).stdout);
    assert.equal(first.stage, 'research');
    const mixed = runCli(['emit', id, 'spec-steps@1', '-'], JSON.stringify({ step_ids: ['research', 'proposal', 'reserch', 7] }));
    assert.equal(mixed.exitCode, 0);
    const json = JSON.parse(mixed.stdout);
    assert.equal(json.rejected, 'UNKNOWN_STEP_ID');
    assert.deepEqual(json.unknown_ids, ['reserch', 7]);
    assert.equal(json.error, undefined);
    assert.equal(json.stage, 'research', 'the declared ids of the report are not applied');
    assert.deepEqual(json.next, first.next, 'the active pointer is unchanged');
    const stored = JSON.parse(fs.readFileSync(sessionFile(id), 'utf8'));
    assert.deepEqual(stored.stateByMachine['spec-steps@1'].state.done, ['spec-intake']);

    // The whole step reported again advances.
    const again = JSON.parse(runCli(['emit', id, 'spec-steps@1', '-'], JSON.stringify({ step_ids: ['research'] })).stdout);
    assert.equal(again.rejected, undefined);
    assert.equal(again.unknown_ids, undefined);
    assert.equal(again.stage, 'proposal');

    // Declared ids that are already done stay accepted with no change.
    const repeated = runCli(['emit', id, 'spec-steps@1', '-'], JSON.stringify({ step_ids: ['research'] }));
    assert.equal(repeated.exitCode, 0);
    const repeatedJson = JSON.parse(repeated.stdout);
    assert.equal(repeatedJson.rejected, undefined);
    assert.equal(repeatedJson.stage, 'proposal');
  } finally {
    cleanup([id]);
  }
});

function corruptCopies(id) {
  const base = path.basename(sessionFile(id));
  return fs.readdirSync(sessionDir()).filter((name) => name.startsWith(base + '.corrupt')).sort();
}

function removeCorruptCopies(id) {
  for (const name of corruptCopies(id)) fs.rmSync(path.join(sessionDir(), name), { force: true });
}

test('store (E4): every verb that reads an unparseable session file renames it aside, reports it, and continues from the initial state', () => {
  const verbs = [
    ['spawn', (id, key) => runCli(['spawn', '--key', key])],
    ['emit', (id) => runCli(['emit', id, 'explore-idea@1', '-'], '{"intent":"next-step"}')],
    ['progress emit', (id) => runCli(['emit', id, 'spec-steps@1', '--progress', '-'], JSON.stringify({ event: 'progress', step_ids: [], changed_files: [] }))],
    ['reset', (id) => runCli(['reset', id, 'security-steps@1'])],
    ['block', (id) => runCli(['block', id, 'anything'])],
  ];
  for (const [name, run] of verbs) {
    const key = 'test-store-corrupt-' + name.replace(/ /g, '-') + '-' + process.pid + '-' + Date.now();
    const id = JSON.parse(runCli(['spawn', '--key', key]).stdout).id;
    try {
      fs.writeFileSync(sessionFile(id), 'not-json');
      const result = run(id, key);
      const json = JSON.parse(result.stdout);
      assert.ok(json.warnings.includes('SESSION_FILE_CORRUPT'), name + ': warns');
      assert.equal(json.corrupt_file, path.join(sessionDir(), path.basename(sessionFile(id)) + '.corrupt'), name + ': names the renamed file');
      assert.equal(fs.readFileSync(json.corrupt_file, 'utf8'), 'not-json', name + ': the corrupt content is preserved');
      if (name === 'emit') {
        assert.equal(result.exitCode, 0);
        const cleanId = spawnTestSession('test-store-corrupt-reference');
        try {
          const clean = JSON.parse(runCli(['emit', cleanId, 'explore-idea@1', '-'], '{"intent":"next-step"}').stdout);
          assert.equal(json.stage, clean.stage, 'the emit continues from the initial state');
        } finally {
          cleanup([cleanId]);
        }
      }
      if (name === 'block') assert.equal(json.error, 'BLOCK_NOT_FOUND');
    } finally {
      cleanup([id]);
      removeCorruptCopies(id);
    }
  }
});

test('store (E4): a second corrupt file keeps the earlier copy under a numeric suffix', () => {
  const id = spawnTestSession('test-store-corrupt-twice');
  try {
    fs.writeFileSync(sessionFile(id), 'first-corrupt');
    const first = JSON.parse(runCli(['emit', id, 'explore-idea@1', '-'], '{"intent":"next-step"}').stdout);
    fs.writeFileSync(sessionFile(id), 'second-corrupt');
    const second = JSON.parse(runCli(['emit', id, 'explore-idea@1', '-'], '{"intent":"next-step"}').stdout);
    assert.notEqual(second.corrupt_file, first.corrupt_file);
    assert.match(path.basename(second.corrupt_file), /\.corrupt\.\d+$/);
    assert.equal(fs.readFileSync(first.corrupt_file, 'utf8'), 'first-corrupt', 'the earlier copy survives');
    assert.equal(fs.readFileSync(second.corrupt_file, 'utf8'), 'second-corrupt');
  } finally {
    cleanup([id]);
    removeCorruptCopies(id);
  }
});

test('store (E4): a clean session file produces no warning and no corrupt_file', () => {
  const id = spawnTestSession('test-store-clean');
  try {
    const json = JSON.parse(runCli(['emit', id, 'explore-idea@1', '-'], '{"intent":"next-step"}').stdout);
    assert.equal(json.warnings, undefined);
    assert.equal(json.corrupt_file, undefined);
  } finally {
    cleanup([id]);
  }
});

// A copy of the source layout (`bin/`, `sai-state/`, `sai/tools/`) without the
// worker-report validator.
function copyWithoutValidator() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-no-validator-'));
  const repo = path.join(__dirname, '..');
  fs.mkdirSync(path.join(root, 'bin'));
  fs.copyFileSync(path.join(repo, 'bin', 'sai-state.js'), path.join(root, 'bin', 'sai-state.js'));
  fs.cpSync(path.join(repo, 'sai-state'), path.join(root, 'sai-state'), { recursive: true });
  fs.cpSync(path.join(repo, 'sai', 'tools'), path.join(root, 'sai', 'tools'), { recursive: true });
  fs.rmSync(path.join(root, 'sai', 'tools', 'worker-report-validator.js'));
  return root;
}

test('store (E5): without the validator module the common verbs succeed with received_at first and only the progress and block emits exit 2', () => {
  const root = copyWithoutValidator();
  const tool = path.join(root, 'bin', 'sai-state.js');
  const run = (argv, input) => {
    const result = spawnSync(process.execPath, [tool, ...argv], { encoding: 'utf8', input: input || '' });
    return { stdout: result.stdout || '', stderr: result.stderr || '', exitCode: result.status };
  };
  const key = 'test-store-no-validator-' + process.pid + '-' + Date.now();
  let id;
  try {
    const spawned = run(['spawn', '--key', key]);
    assert.equal(spawned.exitCode, 0, spawned.stderr);
    id = JSON.parse(spawned.stdout).id;
    assert.equal(Object.keys(JSON.parse(spawned.stdout))[0], 'received_at');
    const verbs = [
      ['reset', ['reset', id, 'spec-steps@1'], '', 0],
      ['emit', ['emit', id, 'explore-idea@1', '-'], '{"intent":"next-step"}', 0],
      ['block', ['block', id, 'missing'], '', 1],
    ];
    for (const [name, argv, input, code] of verbs) {
      const result = run(argv, input);
      assert.equal(result.exitCode, code, name + ': ' + result.stderr);
      const json = JSON.parse(result.stdout);
      assert.equal(Object.keys(json)[0], 'received_at', name + ' response opens with received_at');
      assert.match(json.received_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
    }

    const progress = run(['emit', id, 'spec-steps@1', '--progress', '-'], JSON.stringify({ event: 'progress', step_ids: [], changed_files: [] }));
    assert.equal(progress.exitCode, 2);
    assert.match(progress.stderr, /worker-report-validator\.js/);
    assert.match(progress.stderr, /tried: /);
    assert.equal(progress.stdout, '');

    const block = run(['emit', id, 'explore-slice@1', '--document-file', 'x.md']);
    assert.equal(block.exitCode, 2);
    assert.match(block.stderr, /worker-report-validator\.js/);
    assert.equal(block.stdout, '');

    const closed = run(['close', id]);
    assert.equal(closed.exitCode, 0);
    assert.equal(Object.keys(JSON.parse(closed.stdout))[0], 'received_at');
  } finally {
    if (id) cleanup([id]);
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('store (E5): the validator re-exports the received_at clock of its own module', () => {
  const clock = require('../sai/tools/received-at.js');
  const validator = require('../sai/tools/worker-report-validator.js');
  assert.equal(validator.generateReceivedAt, clock.generateReceivedAt);
  assert.equal(validator.RECEIVED_AT_PATTERN, clock.RECEIVED_AT_PATTERN);
  assert.match(clock.generateReceivedAt(new Date(2026, 0, 2, 3, 4, 5)), /^2026-01-02T03:04:05[+-]\d{2}:\d{2}$/);
});

test('store (E8): recovery-ledger@1 is no longer registered', () => {
  const id = spawnTestSession('test-store-recovery-ledger');
  try {
    const result = runCli(['emit', id, 'recovery-ledger@1', '-'], '{}');
    assert.equal(result.exitCode, 1);
    assert.equal(JSON.parse(result.stdout).error, 'UNKNOWN_MACHINE');
    assert.equal(fs.existsSync(path.join(__dirname, '..', 'sai-state', 'machines', 'recovery-ledger.js')), false);
    assert.equal(require('../sai-state/registry.js').has('recovery-ledger@1'), false);
  } finally {
    cleanup([id]);
  }
});

test('store (E3): a rejection right after reset returns the stage and pointer reset returned, with the stored state unchanged', () => {
  const id = spawnTestSession('test-store-unknown-after-reset');
  try {
    for (const machineId of ['spec-steps@1', 'design-steps@1', 'red-steps@1', 'green-steps@1', 'review-steps@1', 'security-steps@1', 'performance-steps@1', 'accessibility-steps@1']) {
      const reset = JSON.parse(runCli(['reset', id, machineId]).stdout);
      assert.notEqual(reset.next.follow, 'none', machineId + ' reset names a filed step');
      const before = JSON.parse(fs.readFileSync(sessionFile(id), 'utf8')).stateByMachine[machineId].state;
      const result = runCli(['emit', id, machineId, '-'], JSON.stringify({ step_ids: ['bogus-step'] }));
      assert.equal(result.exitCode, 0, machineId);
      const json = JSON.parse(result.stdout);
      assert.equal(json.rejected, 'UNKNOWN_STEP_ID', machineId);
      assert.deepEqual(json.unknown_ids, ['bogus-step'], machineId);
      assert.equal(json.stage, reset.stage, machineId + ' answers with the stage reset returned');
      assert.deepEqual(json.next, reset.next, machineId + ' answers with the pointer reset returned');
      const after = JSON.parse(fs.readFileSync(sessionFile(id), 'utf8')).stateByMachine[machineId].state;
      assert.deepEqual(after, before, machineId + ' keeps its stored state');
      assert.deepEqual(after.done, []);
    }
  } finally {
    cleanup([id]);
  }
});

// Flag form of identifier events (E6, E7): `--set`, repeatable `--add`, and
// `--set-path` build the event, so no input file is written.
function storedState(id, machineId) {
  return JSON.parse(fs.readFileSync(sessionFile(id), 'utf8')).stateByMachine[machineId].state;
}

test('flags (E6): --set and --set-path drive a run machine and --add records a list', () => {
  const id = spawnTestSession('test-flags-run');
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai flags run-'));
  try {
    const start = runCli(['emit', id, 'merge-run@1', '--set', 'kind=start', '--set-path', 'dir=' + runDir]);
    assert.equal(start.exitCode, 0, start.stderr);
    assert.equal(JSON.parse(start.stdout).run.status, 'running');
    assert.equal(storedState(id, 'merge-run@1').dir, runDir);

    const stop = runCli(['emit', id, 'merge-run@1', '--set', 'kind=stop', '--set', 'stop=2']);
    assert.equal(stop.exitCode, 0, stop.stderr);
    assert.equal(storedState(id, 'merge-run@1').stop, '2');

    const record = runCli(['emit', id, 'merge-run@1', '--set=kind=record', '--set=ref=report-dir', '--set-path', 'path=' + runDir]);
    assert.equal(record.exitCode, 0, record.stderr);
    assert.deepEqual(storedState(id, 'merge-run@1').report_dirs, [runDir]);

    const added = runCli(['emit', id, 'explore-slice@1', '--add', 'recordedList=first', '--add', 'recordedList=second.2']);
    assert.equal(added.exitCode, 0, added.stderr);
    assert.deepEqual(storedState(id, 'explore-slice@1').set, ['first', 'second.2']);

    const emptied = runCli(['emit', id, 'explore-slice@1', '--add', 'recordedList=']);
    assert.equal(emptied.exitCode, 0, emptied.stderr);
    assert.deepEqual(storedState(id, 'explore-slice@1').set, []);
  } finally {
    fs.rmSync(runDir, { recursive: true, force: true });
    cleanup([id]);
  }
});

test('flags (E6): a malformed flag is a usage error that changes nothing and a rejected path names --input-file', () => {
  const id = spawnTestSession('test-flags-invalid');
  try {
    runCli(['emit', id, 'merge-run@1', '--set', 'kind=start', '--set-path', 'dir=' + os.tmpdir()]);
    const before = fs.readFileSync(sessionFile(id), 'utf8');
    const cases = [
      ['--set', 'kind'],
      ['--set', 'kind='],
      ['--set', '1kind=start'],
      ['--set', 'ki-nd=start'],
      ['--set', 'kind=has space'],
      ['--set', 'kind=-start'],
      ['--add', 'recordedList=has space'],
      ['--set'],
      ['--set-path', 'path='],
    ];
    for (const flags of cases) {
      const result = runCli(['emit', id, 'merge-run@1', ...flags]);
      assert.equal(result.exitCode, 2, JSON.stringify(flags));
      assert.equal(result.stdout, '', JSON.stringify(flags));
    }
    for (const bad of ['a"b', 'a$b', 'a`b', 'a\tb', 'a\nb']) {
      const result = runCli(['emit', id, 'merge-run@1', '--set', 'kind=record', '--set-path', 'path=' + bad]);
      assert.equal(result.exitCode, 2, JSON.stringify(bad));
      assert.match(result.stderr, /--input-file/, JSON.stringify(bad));
    }
    assert.equal(fs.readFileSync(sessionFile(id), 'utf8'), before, 'no usage error changed the store');
  } finally {
    cleanup([id]);
  }
});

test('flags: a --set value that is not an identifier points to --set-path for that field and changes nothing', () => {
  const id = spawnTestSession('test-flags-set-hint');
  try {
    runCli(['emit', id, 'merge-run@1', '--set', 'kind=start', '--set-path', 'dir=' + os.tmpdir()]);
    const before = fs.readFileSync(sessionFile(id), 'utf8');
    for (const [machine, field, value] of [['merge-run@1', 'branch', 'feature/x y'], ['merge-run@1', 'dir', os.tmpdir()]]) {
      const result = runCli(['emit', id, machine, '--set', 'kind=launch', '--set', field + '=' + value]);
      assert.equal(result.exitCode, 2, field);
      assert.equal(result.stdout, '', field);
      assert.ok(result.stderr.includes('--set-path ' + field + '="<value>"'), result.stderr);
      assert.match(result.stderr, /no transition occurred/);
    }
    assert.equal(fs.readFileSync(sessionFile(id), 'utf8'), before, 'no transition occurred');
  } finally {
    cleanup([id]);
  }
});

test('flags (E7): the flags refuse every other event source and a field named twice', () => {
  const id = spawnTestSession('test-flags-conflict');
  const eventFile = path.join(os.tmpdir(), 'sai-flags-event-' + Date.now() + '.json');
  fs.writeFileSync(eventFile, JSON.stringify({ kind: 'status' }));
  try {
    const before = fs.readFileSync(sessionFile(id), 'utf8');
    const cases = [
      ['--input-file', eventFile, '--set', 'kind=status'],
      ['-', '--set', 'kind=status'],
      ['--progress', '--set', 'kind=status'],
      ['--document-file', 'document.md', '--set', 'kind=status'],
      ['--set', 'kind=status', '--set', 'kind=start'],
      ['--set', 'recordedList=a', '--add', 'recordedList=b'],
      ['--add', 'recordedList=b', '--set', 'recordedList=a'],
      ['--set', 'kind=status', '--set-path', 'kind=' + os.tmpdir()],
      ['--set', 'kind=status', 'extra'],
    ];
    for (const flags of cases) {
      const result = runCli(['emit', id, 'merge-run@1', ...flags], '{}');
      assert.equal(result.exitCode, 2, JSON.stringify(flags));
      assert.equal(result.stdout, '', JSON.stringify(flags));
    }
    assert.equal(fs.readFileSync(sessionFile(id), 'utf8'), before, 'no usage error changed the store');
  } finally {
    fs.rmSync(eventFile, { force: true });
    cleanup([id]);
  }
});

function shellAvailable(command, args) {
  const probe = spawnSync(command, args, { encoding: 'utf8' });
  return probe.status === 0 ? probe : null;
}

const BASH = shellAvailable('bash', ['-c', 'true']) ? 'bash' : null;
const POWERSHELL = (() => {
  const probe = shellAvailable('pwsh', ['-NoProfile', '-NonInteractive', '-Command', '$PSVersionTable.PSVersion.Major']);
  return probe && Number(probe.stdout.trim()) >= 7 ? 'pwsh' : null;
})();

test('flags (I10): the flag form runs through Bash', { skip: BASH ? false : 'Bash is not installed' }, () => {
  const id = spawnTestSession('test-flags-bash');
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai flags bash-'));
  try {
    const slashes = (value) => value.replace(/\\/g, '/');
    const script = 'node "' + slashes(SAI_STATE_TOOL) + '" emit ' + id + ' merge-run@1 --set kind=start --set-path dir="' + slashes(runDir) + '"';
    const result = spawnSync(BASH, ['-c', script], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).run.status, 'running');
    assert.equal(storedState(id, 'merge-run@1').dir, slashes(runDir));
  } finally {
    fs.rmSync(runDir, { recursive: true, force: true });
    cleanup([id]);
  }
});

test('flags (I10): the flag form runs through PowerShell 7', { skip: POWERSHELL ? false : 'PowerShell 7 is not installed' }, () => {
  const id = spawnTestSession('test-flags-pwsh');
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai flags pwsh-'));
  try {
    const script = '& node "' + SAI_STATE_TOOL + '" emit ' + id + ' merge-run@1 --set kind=start --set-path dir="' + runDir + '"';
    const result = spawnSync(POWERSHELL, ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.equal(JSON.parse(result.stdout).run.status, 'running');
    assert.equal(storedState(id, 'merge-run@1').dir, runDir);
  } finally {
    fs.rmSync(runDir, { recursive: true, force: true });
    cleanup([id]);
  }
});

test('session id (E4): emit, reset, close, and block refuse any id that is not a lowercase UUID before touching a file', () => {
  const outside = path.join(path.dirname(sessionDir()), `sai-state-id-guard-${process.pid}`);
  const outsideFile = `${outside}.json`;
  fs.mkdirSync(sessionDir(), { recursive: true });
  fs.writeFileSync(outsideFile, '{}\n');
  try {
    const ids = [`../${path.basename(outside)}`, 'not-a-uuid', '550E8400-E29B-41D4-A716-446655440000', ''];
    const forms = [
      ['emit', null, 'explore-idea@1', '-'],
      ['reset', null, 'explore-idea@1'],
      ['close', null],
      ['block', null, 'a-change'],
    ];
    for (const id of ids) {
      for (const form of forms) {
        const argv = form.map((part) => (part === null ? id : part));
        const result = runCli(argv, '{}');
        assert.equal(result.exitCode, 2, `${argv.join(' ')} should exit 2`);
        assert.ok(fs.existsSync(outsideFile), `${argv.join(' ')} must leave the file outside the store alone`);
      }
    }
    const spawned = JSON.parse(invokeCommand('spawn', '--key', 'id-guard-key').stdout);
    assert.match(spawned.id, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    assert.equal(invokeCommand('close', spawned.id).exitCode, 0, 'a derived id still closes');
    assert.throws(() => sessionFile('../x'), /lowercase UUID/);
  } finally {
    fs.rmSync(outsideFile, { force: true });
  }
});

test('implement-inspect takes --expert for Deep Review and refuses its publication flag before touching state', () => {
  const usage = require('../bin/sai-state.js').USAGE;
  const usageKit = require('../sai/tools/usage');
  const entry = usage.subcommands['implement-inspect'];
  const deep = entry.examples.find(example => example.includes('--caller deep-review'));
  assert.ok(deep, 'the help carries a Deep Review example');
  assert.equal(usageKit.check(usage, usageKit.exampleArguments(deep)), null);
  assert.ok(entry.notes.some(note => note.includes('expert.deepReview')));
  const refused = spawnSync(process.execPath, [SAI_STATE_TOOL, 'implement-inspect', '--name', 'my-change', '--harness', 'claude',
    '--cwd', '.', '--caller', 'deep-review', '--publication', 'no'], { encoding: 'utf8' });
  assert.equal(refused.status, 2);
  assert.match(refused.stderr + refused.stdout, /Deep Review takes no publication answer/);
});
