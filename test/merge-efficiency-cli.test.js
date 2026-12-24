'use strict';

// Merge tool: markers, verification, CLI sequences and projections. Split from one suite so the files run in parallel.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { performance } = require('node:perf_hooks');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const merge = require('../sai/tools/merge');
const { expandInstallManifest, loadInstallManifest } = require('../bin/install-manifest');
const ROOT = path.join(__dirname, '..');
const TOOL = path.join(ROOT, 'sai/tools/merge.js');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');

const { git, fixture, launch, resolution, writeAuthored, cli } = require('./helpers/merge-efficiency');

test('suffixed source-introduced records retain collision applicability and get a repair plan', t => {
  for (const [family, suffix] of [['adr', 'a'], ['ddr', 'aa']]) {
    const { cwd } = fixture(t);
    const directory = `docs/${family}`;
    fs.mkdirSync(path.join(cwd, directory), { recursive: true });
    const targetPath = `${directory}/0011-target.md`;
    const sourcePath = `${directory}/0011${suffix}-new.md`;
    fs.writeFileSync(path.join(cwd, targetPath), `# Existing ${family} decision\n`);
    git(cwd, ['add', 'docs']); git(cwd, ['commit', '-m', 'target decision']);
    git(cwd, ['checkout', 'feature']);
    fs.mkdirSync(path.join(cwd, directory), { recursive: true });
    fs.writeFileSync(path.join(cwd, sourcePath), `# Newly introduced suffixed ${family} decision\n`);
    git(cwd, ['add', 'docs']); git(cwd, ['commit', '-m', 'suffixed source decision']);
    git(cwd, ['checkout', 'main']);
    const { provenance, snapshot } = launch(cwd);
    assert.deepEqual(provenance.data.source_introduced_records, [sourcePath]);
    writeAuthored(cwd, snapshot); git(cwd, ['add', 'f.txt']);
    const result = merge.collision(cwd, provenance);
    assert.equal(result.data.applicability, 'repair-required');
    assert.notEqual(result.data.reason, 'no-source-introduced-records');
    assert.ok(result.data.renames.some(item => item.old_path === targetPath), 'the unsuffixed record takes a suffix');
    assert.deepEqual(result.data.groups, [{ key: `${family}:0011`, paths: [targetPath, sourcePath] }]);
  }
});

test('markers support diff3, wider labels, CRLF and malformed marker rejection', () => {
  const text = Buffer.from('keep\r\n<<<<<<<< ours\r\nleft\r\n|||||||| base\r\nbase\r\n========\r\nright\r\n>>>>>>>> theirs\r\nend\r\n');
  const ranges = merge.regions(text);
  assert.equal(ranges.length, 1);
  assert.equal(ranges[0].start, 6);
  assert.equal(text.subarray(ranges[0].end).toString(), 'end\r\n');
  for (const malformed of ['<<<<<<< a\nx\n>>>>>>> b\n', '=======\n', '<<<<<<< a\nx\n=======\ny\n']) {
    assert.throws(() => merge.regions(Buffer.from(malformed)), /separator|malformed|unterminated/);
  }
});

test('verification runs the exact command line through the shell on every platform', t => {
  const { cwd } = fixture(t);
  const source = fs.readFileSync(TOOL, 'utf8');
  const toolRequire = createRequire(TOOL);
  for (const platform of ['win32', 'linux']) {
    const calls = [];
    const loaded = { exports: {} };
    const spawn = (command, args, options) => {
      if (command === 'git') return spawnSync(command, args, options);
      const opts = Array.isArray(args) ? options : args;
      calls.push({ command, args: Array.isArray(args) ? args : [], options: opts });
      return { status: 3, signal: null, stdout: '', stderr: 'failure evidence\n' };
    };
    vm.runInNewContext(source, {
      module: loaded, __dirname: path.dirname(TOOL), process: { platform, env: process.env },
      require: name => name === 'node:child_process' ? { spawnSync: spawn } : toolRequire(name),
    }, { filename: TOOL });
    const line = 'npm test -- test/a.test.js test/b.test.js';
    const result = loaded.exports.verify(cwd, line);
    assert.equal(result.data.error, null, result.data.error);
    assert.equal(result.data.exit_code, 3);
    assert.equal(result.data.verification_result, 'failed');
    assert.match(result.data.stderr, /failure evidence/);
    const call = calls.at(-1);
    assert.equal(call.command, line, 'the command line is passed whole, never split or rebuilt from a list');
    assert.equal(call.options.shell, true);
    assert.equal(call.options.env.NODE_TEST_CONTEXT, undefined);
  }
});

test('verification distinguishes passed, failed and unavailable and retains failure evidence', t => {
  const { cwd, parent } = fixture(t);
  assert.throws(() => merge.verify(cwd), /verify requires --command/);
  const failing = 'node -e "console.error(\'failure evidence\'); process.exit(3)"';
  const failed = merge.verify(cwd, failing);
  assert.equal(failed.data.error, null, failed.data.error);
  assert.equal(failed.data.verification_result, 'failed'); assert.equal(failed.data.exit_code, 3);
  assert.match(failed.data.stderr, /failure evidence/); assert.ok(failed.data.test_ms > 0);
  const stored = cli(cwd, ['verify', '--command', failing, '--record', path.join(parent, 'verification.json')]);
  assert.equal(stored.status, 1);
  assert.equal(stored.payload.data.stderr, undefined);
  const full = fs.readFileSync(stored.payload.record);
  assert.equal(hash(full), stored.payload.record_hash);
  assert.match(JSON.parse(full).data.stderr, /failure evidence/);
  assert.equal(stored.payload.data.stderr_hash, hash(JSON.parse(full).data.stderr));
  assert.equal(merge.verify(cwd, 'node -e "console.log(\'pass\')"').data.verification_result, 'passed');
  const changed = merge.verify(cwd, 'node -e "require(\'fs\').writeFileSync(\'unrelated.txt\', \'test side effect\')"');
  assert.equal(changed.data.state_changed_during_run, true); assert.equal(changed.data.verification_result, 'failed');
});

test('a command line runs as given, on every entry path', t => {
  const { cwd, parent } = fixture(t);
  fs.writeFileSync(path.join(cwd, 'package.json'), JSON.stringify({ scripts: { test: 'node -e "process.exit(3)"' } }));
  const documented = 'node -e "console.log(\'documented ran\')"';
  const passed = merge.verify(cwd, documented);
  assert.equal(passed.data.verification_result, 'passed', passed.data.stderr);
  assert.equal(passed.data.command, documented);
  assert.match(passed.data.stdout, /documented ran/);
  const failing = merge.verify(cwd, 'node -e "process.exit(4)"');
  assert.equal(failing.data.verification_result, 'failed'); assert.equal(failing.data.exit_code, 4);
  const stored = cli(cwd, ['verify', '--command', 'node --version', '--record', path.join(parent, 'documented.json')]);
  assert.equal(stored.status, 0, stored.stdout);
  assert.equal(stored.payload.data.verification_result, 'passed');
  assert.equal(stored.payload.data.command, 'node --version');
});

test('a command that fails to start is unavailable with its reason, apart from failing tests', t => {
  const { cwd, parent } = fixture(t);
  const missing = merge.verify(cwd, 'sai-merge-no-such-tool --run');
  assert.equal(missing.outcome, 'not-applicable');
  assert.equal(missing.data.verification_result, 'unavailable');
  assert.equal(missing.data.unavailable_reason, 'not-runnable');
  assert.ok(missing.data.detail);
  assert.equal(missing.data.command, 'sai-merge-no-such-tool --run');
  const stored = cli(cwd, ['verify', '--command', 'sai-merge-no-such-tool', '--record', path.join(parent, 'not-runnable.json')]);
  assert.equal(stored.status, 0, 'not runnable is not a failed test run');
  assert.equal(stored.payload.data.unavailable_reason, 'not-runnable');
  // A command that started and exited 1 stays a test failure.
  assert.equal(merge.verify(cwd, 'node -e "process.exit(1)"').data.verification_result, 'failed');
});

test('the coordinator resolves the test command through the shared resolver and keeps no detection in merge.js', () => {
  const coordinator = fs.readFileSync(path.join(ROOT, 'sai/commands/merge/coordinator.md'), 'utf8');
  const worker = fs.readFileSync(path.join(ROOT, 'sai/commands/merge/worker.md'), 'utf8');
  assert.match(coordinator, /`test-select\.js command --cwd <project-root>`/);
  assert.match(worker, /Fetch\? `@sai\/policies\/test-execution\.md`/);
  assert.doesNotMatch(coordinator + worker, /merge\.js suite|verify --baseline/);
  const help = merge.USAGE.subcommands.verify.notes.join(' ');
  assert.match(help, /unavailable_reason when a command cannot start: not a failing test and not a pass/);
  assert.doesNotMatch(help, /suite --record|baseline-record/);
});

test('the tool has no stage entry points: instructions travel by pointer and the hand-over by file', () => {
  for (const retired of ['instructions', 'enter', 'STAGES']) assert.equal(merge[retired], undefined, retired);
  for (const args of [['enter', '--stage', 'preflight'], ['instructions', '--stage', 'strategy']]) {
    const run = spawnSync(process.execPath, [TOOL, ...args, '--json', '--cwd', ROOT], { encoding: 'utf8' });
    assert.equal(run.status, 2, `${args[0]} is retired`);
  }
  const help = spawnSync(process.execPath, [TOOL, '--help'], { encoding: 'utf8' }).stdout;
  assert.doesNotMatch(help, /enter|--reconstruct|--stage/);
  for (const action of ['preflight', 'provenance', 'conflicts', 'bundle', 'verify', 'collision', 'status']) {
    assert.match(help, new RegExp(action), `${action} stays`);
  }
  assert.ok(!fs.existsSync(path.join(ROOT, 'sai/commands/merge/mechanics.md')), 'the contracts live in the tool help');
  for (const action of ['preflight', 'provenance', 'conflicts', 'bundle', 'verify', 'collision', 'status']) {
    assert.ok(merge.USAGE.subcommands[action].notes.length, `${action} --help documents its output`);
  }
});

test('conflicts reports a signature of path, category, and region shape that survives changed region text', t => {
  const first = fixture(t);
  const stop = cli(first.cwd, ['provenance', '--source-ref', 'refs/heads/feature', '--method', 'merge', '--squash', 'not-applicable']);
  assert.equal(stop.status, 0, stop.payload.error);
  assert.equal(git(first.cwd, ['merge', '--no-ff', '--no-commit', 'refs/heads/feature'], true).status, 1);
  const captured = cli(first.cwd, ['conflicts', '--record', path.join(first.parent, 'stop-1.json')]);
  const signature = captured.payload.data.files[0].signature;
  const body = { path: 'f.txt', category: 'code', regions: 1, region_lines: [[1, 1]] };
  assert.deepEqual(signature, { ...body, id: hash(JSON.stringify([body.path, body.category, body.region_lines])) });
  assert.deepEqual(JSON.parse(fs.readFileSync(captured.payload.record)).data.files[0].signature, signature, 'the record holds it too');

  // The same file and shape with other text on both sides keeps the id.
  const other = fixture(t, true);
  launch(other.cwd);
  const again = merge.conflicts(other.cwd).data.files[0].signature;
  assert.equal(again.id, signature.id);

  // A different number of lines on one side is a different shape.
  const parent = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sai-merge-signature-'));
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  const cwd = path.join(parent, 'repo');
  fs.mkdirSync(cwd);
  git(cwd, ['init', '-b', 'main']); git(cwd, ['config', 'user.name', 'Test']); git(cwd, ['config', 'user.email', 'test@example.com']);
  git(cwd, ['config', 'core.autocrlf', 'false']);
  fs.writeFileSync(path.join(cwd, 'f.txt'), 'one\ntwo\nthree\n'); git(cwd, ['add', '.']); git(cwd, ['commit', '-m', 'base']);
  git(cwd, ['checkout', '-b', 'feature']); fs.writeFileSync(path.join(cwd, 'f.txt'), 'one\nA1\nA2\nthree\n'); git(cwd, ['commit', '-am', 'source']);
  git(cwd, ['checkout', 'main']); fs.writeFileSync(path.join(cwd, 'f.txt'), 'one\nB1\nthree\n'); git(cwd, ['commit', '-am', 'target']);
  git(cwd, ['merge', '--no-ff', '--no-commit', 'refs/heads/feature'], true);
  const shaped = merge.conflicts(cwd).data.files[0].signature;
  assert.deepEqual(shaped.region_lines, [[1, 2]]);
  assert.notEqual(shaped.id, signature.id);
});

test('one preflight, provenance, conflicts, resolution, collision and status sequence works through the CLI alone', t => {
  const { cwd, parent } = fixture(t);
  const start = cli(cwd, ['preflight']);
  assert.equal(start.status, 0, start.stdout);
  assert.deepEqual(start.payload.data.candidates.map(item => item.name), ['feature']);

  // Branch validation and provenance are one call: format, existence, commit, capture.
  const missing = cli(cwd, ['provenance', '--source-ref', 'refs/heads/absent', '--method', 'merge', '--squash', 'not-applicable']);
  assert.equal(missing.status, 2);
  assert.match(missing.payload.error, /show-ref|rev-parse/);
  const captured = cli(cwd, ['provenance', '--source-ref', 'refs/heads/feature', '--method', 'merge', '--squash', 'not-applicable']);
  assert.equal(captured.status, 0, captured.payload.error);
  assert.equal(git(cwd, ['merge', '--no-ff', '--no-commit', 'refs/heads/feature'], true).status, 1);

  const stop = cli(cwd, ['conflicts', '--record', path.join(parent, 'stop-1.json')]);
  assert.equal(stop.status, 0, stop.stdout);
  assert.deepEqual(stop.payload.data.categories, { specs: 0, 'adr-ddr': 0, code: 1 });
  assert.deepEqual(stop.payload.data.operation, { merge_in_progress: true, rebase_in_progress: false });
  assert.equal(stop.payload.data.files[0].before, undefined);
  assert.equal(stop.payload.record_hash, hash(fs.readFileSync(stop.payload.record)));

  const snapshot = JSON.parse(fs.readFileSync(stop.payload.record));
  writeAuthored(cwd, snapshot); git(cwd, ['add', 'f.txt']);
  const verified = cli(cwd, ['verify', '--command', 'sai-merge-no-such-tool', '--record', path.join(parent, 'verify-1.json')]);
  assert.equal(verified.status, 0, verified.stdout);
  assert.equal(verified.payload.data.verification_result, 'unavailable');
  const failed = cli(cwd, ['verify', '--command', 'node -e "process.exit(3)"', '--record', path.join(parent, 'verify-2.json')]);
  assert.equal(failed.status, 1, 'a failed test run exits 1');
  assert.equal(failed.payload.data.verification_result, 'failed');
  assert.equal(failed.payload.data.stdout, undefined);

  const collided = cli(cwd, ['collision', '--record', path.join(parent, 'collision.json')], JSON.stringify(captured.payload));
  assert.equal(collided.status, 0, collided.stdout);
  assert.equal(collided.payload.data.applicability, 'not-applicable');

  const closing = cli(cwd, ['status']);
  assert.equal(closing.status, 0, closing.stdout);
  assert.deepEqual(closing.payload.data.staged, ['f.txt']);
  assert.deepEqual(closing.payload.data.unmerged, []);
  assert.equal(closing.payload.data.merge_in_progress, true);
  assert.equal(closing.payload.data.head, captured.payload.data.target_sha);
});

test('a clean integration reaches closure through the tool alone, with no conflict snapshot', t => {
  const { cwd, parent } = fixture(t);
  git(cwd, ['checkout', '-b', 'side', 'HEAD~1']);
  fs.writeFileSync(path.join(cwd, 'side.txt'), 'side\n');
  git(cwd, ['add', 'side.txt']); git(cwd, ['commit', '-m', 'side']); git(cwd, ['checkout', 'main']);
  assert.equal(cli(cwd, ['preflight']).status, 0);
  const captured = cli(cwd, ['provenance', '--source-ref', 'refs/heads/side', '--method', 'merge', '--squash', 'not-applicable']);
  assert.equal(git(cwd, ['merge', '--no-ff', '--no-commit', 'refs/heads/side']).status, 0);
  const collided = cli(cwd, ['collision', '--record', path.join(parent, 'collision.json')], JSON.stringify(captured.payload));
  assert.equal(collided.payload.data.applicability, 'not-applicable');
  assert.deepEqual(cli(cwd, ['status']).payload.data.staged, ['side.txt']);
});

test('existing projections install the tool and every merge card for both harnesses', () => {
  for (const harness of ['claude', 'opencode']) {
    const root = path.join(os.tmpdir(), `sai-merge-parity-${harness}`);
    const destinationRoot = Object.fromEntries(['commands', 'sai', 'skills', 'agents', 'config', 'root'].map(name => [name, path.join(root, name)]));
    const expanded = expandInstallManifest(loadInstallManifest(ROOT), { harness, repoRoot: ROOT, destinationRoot });
    for (const name of ['tools/merge.js', 'commands/merge/coordinator.md', 'commands/merge/worker.md',
      'sai-state/merge-open.js', 'sai-state/merge-close.js']) {
      assert.ok(expanded.some(item => item.harness === harness && item.destinationPath === path.join(destinationRoot.sai, name)), `${harness}: ${name}`);
    }
    for (const retired of ['instructions', 'coordinator-stages', 'presentation', 'lifecycle', 'command-bootstrap', 'mechanics', 'steps/strategy', 'steps/renumbering-plan', 'steps/common', 'steps/resolve', 'steps/reuse', 'steps/final-correction', 'steps/test-correction']) {
      assert.ok(!expanded.some(item => item.destinationPath === path.join(destinationRoot.sai, 'commands/merge', `${retired}.md`)), `${harness}: ${retired} retired`);
    }
  }
});

test('equivalent preflight measurement separates tool execution from instruction volume', t => {
  const { cwd } = fixture(t);
  const legacyCommands = [['status', '--porcelain'], ['rev-parse', '--verify', '-q', 'MERGE_HEAD'],
    ['rev-parse', '--verify', '-q', 'REBASE_HEAD'], ['branch', '--no-merged', 'HEAD', '--format=%(refname:short) %(committerdate:iso8601)'],
    ['rev-parse', '--abbrev-ref', 'HEAD']];
  const start = performance.now();
  const legacy = legacyCommands.map(args => git(cwd, args, true));
  const legacyMs = performance.now() - start;
  const afterStart = performance.now();
  const after = cli(cwd, ['preflight']);
  const afterMs = performance.now() - afterStart;
  assert.equal(after.status, 0);
  assert.equal(after.payload.data.current_branch, legacy[4].stdout.trim());
  assert.equal(after.payload.data.dirty.length, 0);
  assert.equal(after.payload.data.candidates[0].name, legacy[3].stdout.split(' ')[0]);
  const baseline = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/merge-efficiency-baseline.json'), 'utf8'));
  assert.equal(baseline.version, 1);
  assert.equal(baseline.instruction_bytes, 30208);
  assert.match(baseline.source_revision, /^[0-9a-f]{40}$/);
  assert.match(baseline.source_sha256, /^[0-9a-f]{64}$/);
  // The merge cards the worker and the coordinator read in full: the instruction volume the baseline measured.
  const disclosed = ['coordinator.md', 'worker.md'].reduce((sum, name) => sum + Buffer.byteLength(fs.readFileSync(path.join(ROOT, 'sai/commands/merge', name), 'utf8')), 0);
  assert.ok(disclosed < baseline.instruction_bytes);
  t.diagnostic(JSON.stringify({ case: 'same-clean-preflight', node: process.version,
    baseline_revision: baseline.source_revision, baseline_source_sha256: baseline.source_sha256,
    before_tool_ms: legacyMs, after_tool_ms: afterMs, before_boundary_calls: legacyCommands.length, after_boundary_calls: 1,
    before_instruction_bytes: baseline.instruction_bytes, after_instruction_bytes: disclosed,
    human_wait_ms: 0, test_ms: 0, corrections: 0, model: 'not-involved', end_to_end_overhead: 'not-measured' }));
});

test('I8: the coordinator and worker cards together stay under 22,000 bytes, below the 44,884 bytes the former card, steps, and contract added up to', () => {
  const cards = ['coordinator.md', 'worker.md'].reduce((sum, name) => sum + Buffer.byteLength(fs.readFileSync(path.join(ROOT, 'sai/commands/merge', name), 'utf8')), 0);
  assert.ok(cards < 22000, `merge cards are ${cards} bytes`);
  assert.ok(cards < 44884);
  assert.equal(fs.existsSync(path.join(ROOT, 'sai/commands/merge/steps')), false, 'the steps folder is gone');
});
