'use strict';

// The Direct Build implementer-start facade (`sai/tools/direct-build.js`): `prepare` and `launch` around the steps that need
// model judgment. Each case runs the real tool against a real git fixture and the real `sai-state` store; only the
// no-commit guard order and the route/warming probes use the tool's injectable seams.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const tool = require('../sai/tools/direct-build');
const transfer = require('../sai/tools/subagent-reports');
const tempRoot = require('../sai/tools/temp-root');
const { hashDocument } = require('../sai/tools/change-document');
const { sessionFile } = require('../bin/sai-state');

const STATE_TOOL = path.join(__dirname, '..', 'bin', 'sai-state.js');
const MACHINE = 'direct-build-run@1';
const WARMING_ON = { warming: { claude: { defaults: { subagent: { interval: 4, max: 30 } } } } };
const created = [];

function cli(argv, input = '') {
  const result = spawnSync(process.execPath, [STATE_TOOL, ...argv], { encoding: 'utf8', input });
  return { status: result.status, payload: result.stdout ? JSON.parse(result.stdout) : null, stderr: result.stderr };
}

function sh(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

/** A one-commit git repository, with project settings and an installed agent file when asked for. */
function fixtureRepo({ settings, agent = true } = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'direct-build-tool-')));
  created.push(dir);
  sh(dir, 'init', '-q');
  sh(dir, 'config', 'user.email', 'test@example.com');
  sh(dir, 'config', 'user.name', 'Test');
  sh(dir, 'config', 'commit.gpgsign', 'false');
  fs.writeFileSync(path.join(dir, 'seed.txt'), 'seed\n');
  if (settings) {
    fs.mkdirSync(path.join(dir, '.sai'));
    fs.writeFileSync(path.join(dir, '.sai', 'settings.jsonc'), JSON.stringify(settings));
  }
  if (agent) {
    fs.mkdirSync(path.join(dir, '.claude', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.claude', 'agents', 'sai-direct-build-worker.md'), '---\nname: sai-direct-build-worker\nmodel: sonnet\n---\nbody\n');
  }
  sh(dir, 'add', 'seed.txt');
  sh(dir, 'commit', '-q', '-m', 'seed');
  return dir;
}

function documentText(name, { specsNone = false } = {}) {
  return `${['# Add a thing', '', '## Problem', 'Because it is needed.', '', '## Goal', 'Adds a thing.', '', '## Scope', '- The thing works.', '', '## Non-goals', 'None.',
    '', '## Edge cases', '- E1: empty input fails.', '', '## Implementation notes', '- I1: add the module.', '', '## Open questions', 'None.', '', '## Maturity',
    'Ready to propose', '', '## Change', `- Change name: ${name}`, '- Depends on: None', ...(specsNone ? ['- Specs: none — tooling only'] : [])].join('\n')}\n`;
}

/** An explore session whose store holds the change document of `name`. */
function exploreSession(name, options) {
  const id = cli(['spawn', '--key', `direct-build-tool-${process.pid}-${Date.now()}-${name}`]).payload.id;
  created.push({ session: id });
  for (let i = 0; i < 3; i += 1) assert.equal(cli(['emit', id, 'explore-idea@1', '-'], '{"intent":"next-step"}').status, 0);
  const { dir } = transfer.open('claude');
  created.push(dir);
  const file = transfer.put(dir, 'document.md', Buffer.from(documentText(name, options))).path;
  assert.equal(cli(['emit', id, 'explore-slice@1', '--document-file', file]).status, 0);
  return id;
}

/** A document file of the storeless caller, with its hash. */
function documentFile(name, options) {
  const { dir } = transfer.open('claude');
  created.push(dir);
  const text = documentText(name, options);
  return { document_file: transfer.put(dir, 'document.md', Buffer.from(text)).path, document_hash: hashDocument(text) };
}

const view = (session) => cli(['emit', session, MACHINE, '--set', 'kind=status']).payload.run;
const record = (session, event) => cli(['emit', session, MACHINE, '-'], JSON.stringify(event)).payload;
const uniqueName = (label) => `facade-${label}-${process.pid}-${Date.now().toString(36)}`.toLowerCase();

test.after(() => {
  for (const entry of created) {
    try {
      if (typeof entry === 'string') fs.rmSync(entry, { recursive: true, force: true });
      else fs.rmSync(sessionFile(entry.session), { force: true });
    } catch { /* best effort */ }
  }
});

function refusal(fn) {
  try {
    fn();
  } catch (error) {
    assert.ok(error.reason, `expected a refusal, got ${error.message}`);
    return error;
  }
  return assert.fail('expected a refusal');
}

function track(result) {
  for (const key of ['run_dir', 'report_dir', 'transfer_dir']) if (result[key]) created.push(result[key]);
  return result;
}

test('prepare (explore) exports and verifies the document, opens the run, records start, and reads expert.build', () => {
  const name = uniqueName('prepare');
  const repo = fixtureRepo({ settings: { expert: { build: 'auto' } } });
  const session = exploreSession(name);
  const result = track(tool.prepare({ harness: 'claude', cwd: repo, session, change: name }));
  assert.equal(result.ok, true);
  assert.equal(result.mode, 'explore');
  assert.equal(result.change_name, name);
  assert.equal(result.expert, 'auto');
  assert.equal(result.expert_source, 'setting');
  assert.equal(result.needs, undefined);
  assert.equal(result.run_reused, false);
  assert.match(path.basename(result.run_dir), new RegExp(`^direct-build-${name}-`));
  assert.ok(fs.statSync(result.run_dir).isDirectory());
  assert.match(result.document_hash, /^[0-9a-f]{64}$/);
  const run = view(session);
  assert.equal(run.status, 'running');
  assert.equal(run.change, name);
  assert.equal(run.dir, result.run_dir);
});

test('E4: prepare asks for the expert question when the setting is absent, and an answer already resolved is reused without asking', () => {
  const name = uniqueName('expert');
  const repo = fixtureRepo();
  const session = exploreSession(name);
  const asked = track(tool.prepare({ harness: 'claude', cwd: repo, session, change: name }));
  assert.equal(asked.expert, null);
  assert.equal(asked.needs, 'expert-question');
  const given = tool.prepare({ harness: 'claude', cwd: repo, session, change: name, expert: 'no' });
  assert.equal(given.expert, 'no');
  assert.equal(given.expert_source, 'input');
  assert.equal(given.needs, undefined);

  const invalid = fixtureRepo({ settings: { expert: { build: 'sometimes' } } });
  const document = documentFile(uniqueName('invalid'));
  const fallback = tool.prepare({ harness: 'claude', cwd: invalid, ...document });
  track(fallback);
  assert.equal(fallback.needs, 'expert-question', 'an invalid value is no answer');
  assert.ok(fallback.warnings.length > 0, 'the settings warnings come back verbatim');
});

test('E1: a missing block or an unverifiable document is force majeure with its failed step, emits no start, and creates no run directory', () => {
  const name = uniqueName('missing');
  const repo = fixtureRepo();
  const session = exploreSession(name);
  const lost = refusal(() => tool.prepare({ harness: 'claude', cwd: repo, session, change: `${name}-absent` }));
  assert.equal(lost.reason, 'BLOCK_NOT_FOUND');
  assert.equal(lost.step, 'export');
  assert.equal(lost.details.force_majeure, true);
  assert.equal(view(session).status, 'idle', 'no start was recorded');

  const unverifiable = uniqueName('unverifiable');
  const document = documentFile(unverifiable);
  const root = tempRoot.resolveTempRoot('claude');
  const before = fs.readdirSync(root).filter((entry) => entry.startsWith(`direct-build-${unverifiable}-`));
  const bad = refusal(() => tool.prepare({ harness: 'claude', cwd: repo, document_file: document.document_file, document_hash: '0'.repeat(64) }));
  assert.equal(bad.reason, 'DOCUMENT_VERIFICATION_FAILED');
  assert.equal(bad.step, 'verify-file');
  assert.equal(bad.details.force_majeure, true);
  assert.deepEqual(fs.readdirSync(root).filter((entry) => entry.startsWith(`direct-build-${unverifiable}-`)), before, 'no run directory was created');
});

test('E2/E7: a second prepare of a running slice keeps its run directory and start; a finished run starts afresh', () => {
  const name = uniqueName('retry');
  const repo = fixtureRepo({ settings: { expert: { build: 'no' } } });
  const session = exploreSession(name);
  const first = track(tool.prepare({ harness: 'claude', cwd: repo, session, change: name }));
  const assignment = cli(['emit', '--note', 'record the backlog assignment', session, MACHINE, '--set', 'kind=assignment', '--set-path', 'value=n/a']);
  assert.equal(assignment.payload?.run?.assignment, 'n/a', assignment.stderr);
  const again = tool.prepare({ harness: 'claude', cwd: repo, session, change: name });
  assert.equal(again.assignment, 'n/a');
  assert.equal(again.run_reused, true);
  assert.equal(again.run_dir, first.run_dir);
  assert.equal(view(session).dir, first.run_dir);

  assert.equal(record(session, { kind: 'close', outcome: 'stopped' }).run.status, 'stopped');
  const restarted = track(tool.prepare({ harness: 'claude', cwd: repo, session, change: name }));
  assert.equal(restarted.run_reused, false);
  assert.equal(restarted.assignment, null);
  assert.notEqual(restarted.run_dir, first.run_dir);
  assert.equal(view(session).dir, restarted.run_dir);
});

test('E5: launch refuses an explore slice until its assignment is recorded, before any side effect, and an unanswered assignment differs from n/a', () => {
  const name = uniqueName('assignment');
  const repo = fixtureRepo({ settings: { expert: { build: 'no' } } });
  const session = exploreSession(name);
  const prepared = track(tool.prepare({ harness: 'claude', cwd: repo, session, change: name }));
  const input = { harness: 'claude', cwd: repo, session, change: name, document_file: prepared.document_file, document_hash: prepared.document_hash, expert: 'no' };
  const refused = refusal(() => tool.launch(input));
  assert.equal(refused.reason, 'assignment-pending');
  assert.equal(refused.step, 'assignment');
  const run = view(session);
  assert.deepEqual(run.report_dirs, []);
  assert.equal(run.slice_snapshot, '');
  assert.deepEqual(run.items, []);
  assert.equal(fs.existsSync(path.join(prepared.run_dir, 'baseline-dirty.txt')), false);

  // The store enforces it too: a checkpoint cannot advance without the answer.
  const direct = record(session, { kind: 'checkpoint', item: 'build-implement' });
  assert.equal(direct.rejected, 'run state incomplete');
  assert.ok(direct.missing.includes('assignment'));

  for (const answer of ['skipped', 'done', 'n/a']) {
    assert.equal(record(session, { kind: 'assignment', value: answer }).run.assignment, answer);
    const wrong = refusal(() => tool.launch({ ...input, ...documentFile(uniqueName('other')) }));
    assert.equal(wrong.reason, 'wrong-slice', 'the assignment cannot authorize another slice');
    const launched = track(tool.launch(input));
    assert.equal(launched.ok, true, `launch is accepted after ${answer}`);
  }
  assert.deepEqual(view(session).items, ['build-implement']);
});

test('launch records the run state and the checkpoint, and returns the creation message that message-1.txt holds', () => {
  const name = uniqueName('launch');
  const repo = fixtureRepo({ settings: { expert: { build: 'no' } } });
  const session = exploreSession(name);
  const prepared = track(tool.prepare({ harness: 'claude', cwd: repo, session, change: name }));
  record(session, { kind: 'assignment', value: 'done' });
  const result = track(tool.launch({
    harness: 'claude', cwd: repo, session, change: name, document_file: prepared.document_file, document_hash: prepared.document_hash, expert: 'ask', chat_language: 'Spanish',
  }, { warmingOn: () => false }));
  assert.equal(result.report_file, 'direct-build-1.json');
  assert.equal(result.route, 'claude');
  assert.equal(result.base_sha, sh(repo, 'rev-parse', 'HEAD'));
  assert.equal(result.guard_base, result.base_sha);
  assert.equal(fs.readFileSync(result.message_file, 'utf8'), result.message);
  assert.equal(path.dirname(result.message_file), result.report_dir);
  assert.equal(result.message, [
    `--report-dir ${result.report_dir}`,
    '--report-file direct-build-1.json',
    'Chat language: Spanish',
    'Write the user-facing question, message, and summary fields in this language.',
    '--direct-build',
    `--document-file ${prepared.document_file}`,
    `--document-hash ${prepared.document_hash}`,
    '',
  ].join('\n'));
  const run = view(session);
  assert.deepEqual(run.items, ['build-implement']);
  assert.equal(run.step, 'step-1');
  assert.equal(run.expert_answer, 'ask');
  assert.equal(run.base_sha, result.base_sha);
  assert.equal(run.slice_snapshot, result.slice_snapshot);
  assert.deepEqual(run.report_dirs, [result.report_dir]);
  assert.deepEqual(run.baselines, [result.baseline_file]);
  assert.equal(fs.readFileSync(result.baseline_file, 'utf8'), `${sh(repo, 'status', '--porcelain')}\n`, 'the baseline is the dirty git state before the run');
});

test('E3: the no-commit-guard snapshot is the last action of launch, after the creation message is written', () => {
  const name = uniqueName('order');
  const repo = fixtureRepo({ settings: { expert: { build: 'no' } } });
  const session = exploreSession(name);
  const prepared = track(tool.prepare({ harness: 'claude', cwd: repo, session, change: name }));
  record(session, { kind: 'assignment', value: 'skipped' });
  const events = [];
  const base = require('../sai/tools/no-commit-guard');
  const result = track(tool.launch({ harness: 'claude', cwd: repo, session, change: name, document_file: prepared.document_file, document_hash: prepared.document_hash, expert: 'no' }, {
    store: {
      exportBlock: () => assert.fail('launch exports nothing'),
      emit: (event) => { events.push(event.kind); return cli(['emit', session, MACHINE, '-'], JSON.stringify(event)); },
    },
    guardSnapshot: (cwd) => { events.push('guard'); return base.snapshot(cwd); },
    warmingOn: () => false,
  }));
  assert.equal(events.at(-1), 'guard', events.join(','));
  assert.ok(fs.existsSync(result.message_file));
  assert.equal(events.indexOf('checkpoint') < events.lastIndexOf('guard'), true);
});

test('E2: launch again keeps base_sha, slice_snapshot, the report directory, and the baseline, and retakes only the guard snapshot', () => {
  const name = uniqueName('relaunch');
  const repo = fixtureRepo({ settings: { expert: { build: 'no' } } });
  const session = exploreSession(name);
  const prepared = track(tool.prepare({ harness: 'claude', cwd: repo, session, change: name }));
  record(session, { kind: 'assignment', value: 'n/a' });
  const input = { harness: 'claude', cwd: repo, session, change: name, document_file: prepared.document_file, document_hash: prepared.document_hash, expert: 'no' };
  const first = track(tool.launch(input, { warmingOn: () => false }));
  fs.writeFileSync(first.baseline_file, 'sentinel\n');
  fs.writeFileSync(path.join(repo, 'moved.txt'), 'x\n');
  sh(repo, 'add', 'moved.txt');
  sh(repo, 'commit', '-q', '-m', 'moved');
  const events = [];
  let guards = 0;
  const second = track(tool.launch(input, {
    warmingOn: () => false,
    store: { emit(event) { events.push(event.kind); return cli(['emit', session, MACHINE, '-'], JSON.stringify(event)); } },
    guardSnapshot(cwd) { guards++; return require('../sai/tools/no-commit-guard').snapshot(cwd); },
  }));
  assert.deepEqual(events, ['status'], 'no replay of expert_answer or checkpoint');
  assert.equal(guards, 1);
  assert.equal(second.base_sha, first.base_sha);
  assert.equal(second.slice_snapshot, first.slice_snapshot);
  assert.equal(second.report_dir, first.report_dir);
  assert.equal(second.guard_base, sh(repo, 'rev-parse', 'HEAD'));
  assert.notEqual(second.guard_base, second.base_sha);
  assert.equal(fs.readFileSync(second.baseline_file, 'utf8'), 'sentinel\n');
  const run = view(session);
  assert.deepEqual(run.report_dirs, [first.report_dir]);
  assert.deepEqual(run.baselines, [first.baseline_file]);
  assert.equal(run.base_sha, first.base_sha);
});

test('E9: the creation message carries the warming switch only for a native route with warming on', () => {
  const repo = fixtureRepo({ settings: WARMING_ON });
  const off = fixtureRepo();
  const name = uniqueName('switch');
  const run = (cwd, deps, extra = {}) => {
    const document = documentFile(name);
    const prepared = track(tool.prepare({ harness: 'claude', cwd, ...document }));
    return track(tool.launch({ harness: 'claude', cwd, ...document, run_dir: prepared.run_dir, expert: 'no', ...extra }, deps));
  };

  const native = run(repo, {});
  assert.equal(native.route, 'claude');
  assert.ok(native.message.endsWith(`${tool.SWITCH_LINE}\n`), 'native route, warming on: the switch ends the message');
  assert.equal(native.message.split('\n').filter((line) => line.startsWith('Warming:')).length, 1);

  const disabled = run(off, {});
  assert.ok(!disabled.message.includes('Warming:'), 'warming off: no switch line');

  const cross = run(repo, { open: (options) => ({ dir: transfer.open('claude').dir, route: 'opencode', cause: options.agent }), warmingOn: () => true });
  assert.equal(cross.route, 'opencode');
  assert.ok(!cross.message.includes('Warming:'), 'a cross route: no switch line');
});

test('E6: /sai-direct-build runs the same subcommands without a session: no store, no event, no assignment, the same JSON', () => {
  const name = uniqueName('storeless');
  const repo = fixtureRepo({ settings: { expert: { build: 'auto' } } });
  const document = documentFile(name);
  const store = { exportBlock: () => assert.fail('no export without a session'), emit: () => assert.fail('no event without a session') };
  const prepared = track(tool.prepare({ harness: 'claude', cwd: repo, ...document }, { store }));
  assert.equal(prepared.mode, 'document');
  assert.equal(prepared.change_name, name);
  assert.equal(prepared.document_file, document.document_file);
  assert.equal(prepared.expert, 'auto');
  const input = { harness: 'claude', cwd: repo, ...document, run_dir: prepared.run_dir, expert: 'auto' };
  const first = track(tool.launch(input, { store, warmingOn: () => false }));
  assert.deepEqual(Object.keys(first).sort(), ['base_sha', 'baseline_file', 'guard_base', 'message', 'message_file', 'mode', 'ok', 'report_dir', 'report_file', 'route', 'run_dir', 'slice_snapshot'].sort());

  // A retry carries the completed-step references of the first call and never reuses them for another slice.
  fs.writeFileSync(first.baseline_file, 'sentinel\n');
  const second = track(tool.launch({ ...input, report_dir: first.report_dir, slice_snapshot: first.slice_snapshot, base_sha: first.base_sha }, { store, warmingOn: () => false }));
  assert.equal(second.report_dir, first.report_dir);
  assert.equal(second.slice_snapshot, first.slice_snapshot);
  assert.equal(second.base_sha, first.base_sha);
  assert.equal(fs.readFileSync(second.baseline_file, 'utf8'), 'sentinel\n');
  const another = track(tool.launch(input, { store, warmingOn: () => false }));
  assert.equal(another.report_dir, first.report_dir, 'the run directory carries references across retries');
  assert.throws(() => tool.launch({ ...input, ...documentFile(uniqueName('other')) }), /another document/);
  const restart = track(tool.prepare({ harness: 'claude', cwd: repo, ...document }));
  assert.notEqual(restart.run_dir, first.run_dir);
  assert.throws(() => tool.launch({ ...input, run_dir: restart.run_dir, report_dir: first.report_dir }), /does not belong/);
});

test('E2: a standalone failure before the final guard returns no result but retains completed references', () => {
  const cwd = fixtureRepo();
  const source = { harness: 'claude', cwd, ...documentFile(uniqueName('partial')) };
  const prepared = track(tool.prepare(source));
  const input = { ...source, run_dir: prepared.run_dir, expert: 'no' };
  const before = sh(cwd, 'rev-parse', 'HEAD');
  assert.throws(() => tool.launch(input, { warmingOn() { throw new Error('interrupted'); } }), /interrupted/);
  sh(cwd, 'commit', '--allow-empty', '-qm', 'moved');
  const retry = track(tool.launch(input, {
    sliceSnapshot: () => assert.fail('slice snapshot repeated'),
    open: () => assert.fail('report directory reopened'),
  }));
  assert.equal(retry.base_sha, before);
  assert.notEqual(retry.guard_base, before);
});

test('the input names one caller: a change without a session, or neither pair, is a usage error', () => {
  assert.throws(() => tool.prepare({ harness: 'claude', change: 'x' }), /needs `session`/);
  assert.throws(() => tool.prepare({ harness: 'claude' }), /session. and .change./);
  assert.throws(() => tool.prepare({ harness: 'claude', document_file: '/x' }), /come together/);
  assert.throws(() => tool.prepare({ harness: 'nope', document_file: '/x', document_hash: '0'.repeat(64) }), /harness must be/);
  assert.throws(() => tool.launch({ harness: 'claude', ...documentFile(uniqueName('noexpert')), run_dir: os.tmpdir() }), /launch needs `expert`/);
});

test('the CLI reads flags and an input file, prints JSON, and exits 1 on a refusal and 2 on a usage error', () => {
  const name = uniqueName('cli');
  const repo = fixtureRepo({ settings: { expert: { build: 'no' } } });
  const document = documentFile(name);
  const run = (...argv) => spawnSync(process.execPath, [path.join(__dirname, '..', 'sai', 'tools', 'direct-build.js'), ...argv], { encoding: 'utf8' });
  const ok = run('prepare', '--harness', 'claude', '--cwd', repo, '--document-file', document.document_file, '--document-hash', document.document_hash);
  assert.equal(ok.status, 0, ok.stderr);
  const prepared = track(JSON.parse(ok.stdout));
  assert.equal(prepared.expert, 'no');

  const inputFile = path.join(prepared.run_dir, 'launch.json');
  fs.writeFileSync(inputFile, JSON.stringify({ harness: 'claude', cwd: repo, ...document, run_dir: prepared.run_dir, expert: 'no' }));
  const launched = run('launch', '--input-file', inputFile);
  assert.equal(launched.status, 0, launched.stderr);
  track(JSON.parse(launched.stdout));

  const refused = run('prepare', '--harness', 'claude', '--cwd', repo, '--document-file', document.document_file, '--document-hash', '1'.repeat(64));
  assert.equal(refused.status, 1);
  assert.equal(JSON.parse(refused.stdout).reason, 'DOCUMENT_VERIFICATION_FAILED');
  assert.equal(run('prepare', '--harness', 'claude').status, 2);
});

// ---------------------------------------------------------------------------
// backfill-prepare and backfill-launch
// ---------------------------------------------------------------------------

/** A launched run whose implementer wrote `owned.txt`; `dirty.txt` was already dirty when the run started. */
function launchedRun(label, { specsNone = false, store = true } = {}) {
  const name = uniqueName(label);
  const repo = fixtureRepo({ settings: { expert: { build: 'no' } } });
  fs.writeFileSync(path.join(repo, 'dirty.txt'), 'before the run\n');
  const run = { name, repo };
  if (store) {
    run.session = exploreSession(name, { specsNone });
    const prepared = track(tool.prepare({ harness: 'claude', cwd: repo, session: run.session, change: name }));
    record(run.session, { kind: 'assignment', value: 'n/a' });
    run.launched = track(tool.launch({ harness: 'claude', cwd: repo, session: run.session, change: name, document_file: prepared.document_file, document_hash: prepared.document_hash, expert: 'no' }, { warmingOn: () => false }));
    run.source = { session: run.session, change: name };
  } else {
    run.document = documentFile(name, { specsNone });
    const prepared = track(tool.prepare({ harness: 'claude', cwd: repo, ...run.document }));
    run.launched = track(tool.launch({ harness: 'claude', cwd: repo, ...run.document, run_dir: prepared.run_dir, expert: 'no' }, { warmingOn: () => false }));
    run.source = { ...run.document, run_dir: prepared.run_dir };
  }
  fs.writeFileSync(path.join(repo, 'owned.txt'), 'written by the implementer\n');
  fs.writeFileSync(path.join(repo, 'seed.txt'), 'seed changed\n');
  run.pathsFile = path.join(run.launched.run_dir, 'owned-paths.txt');
  fs.writeFileSync(run.pathsFile, 'owned.txt\nseed.txt\n');
  run.input = { harness: 'claude', cwd: repo, ...run.source, paths_file: run.pathsFile };
  run.launchInput = (prepared) => ({ harness: 'claude', cwd: repo, ...run.source, document_file: prepared.document_file, document_hash: prepared.document_hash });
  return run;
}

const staged = (repo) => sh(repo, 'diff', '--cached', '--name-only').split('\n').filter(Boolean).sort();

test('backfill-prepare stages exactly the owned paths, opens the transfer directory, and records the route and the directory', () => {
  const run = launchedRun('bfprepare');
  const result = track(tool.backfillPrepare(run.input));
  assert.equal(result.ok, true);
  assert.equal(result.mode, 'explore');
  assert.equal(result.backfill_route, 'worker');
  assert.equal(result.change_name, run.name);
  assert.deepEqual(result.staged_paths.sort(), ['owned.txt', 'seed.txt']);
  assert.deepEqual(staged(run.repo), ['owned.txt', 'seed.txt'], 'dirty.txt, dirty before the run, stays out');
  assert.equal(result.draft_references, undefined);
  assert.match(result.document_hash, /^[0-9a-f]{64}$/);
  transfer.checkTransferDir(result.transfer_dir);
  const state = view(run.session);
  assert.equal(state.route, 'worker');
  assert.deepEqual(state.transfer_dirs, [result.transfer_dir]);
});

test('E1: an eligible document returns backfill_route no-specs with the drafts, records route no-specs, and backfill-launch refuses', () => {
  const run = launchedRun('nospecs', { specsNone: true });
  const result = track(tool.backfillPrepare(run.input));
  assert.equal(result.backfill_route, 'no-specs');
  assert.deepEqual(result.draft_references.map((entry) => entry.destination).sort(), [`openspec/changes/${run.name}/.openspec.yaml`, `openspec/changes/${run.name}/proposal.md`]);
  for (const entry of result.draft_references) assert.ok(fs.existsSync(entry.path));
  assert.ok(Array.isArray(result.warnings));
  assert.equal(view(run.session).route, 'no-specs');

  const before = view(run.session).report_dirs;
  const refused = refusal(() => tool.backfillLaunch({ ...run.launchInput(result), chat_language: 'Spanish' }));
  assert.equal(refused.reason, 'no-specs-route');
  assert.deepEqual(view(run.session).report_dirs, before, 'no report directory was opened');

  const again = tool.backfillPrepare(run.input);
  assert.equal(again.transfer_dir, result.transfer_dir, 'a retry reuses the transfer directory');
  assert.equal(again.backfill_route, 'no-specs');
});

test('E1/I3: --backlog-origin reaches compose only when it is given', () => {
  const origin = 'https://github.com/example/project/issues/12';
  const withOrigin = launchedRun('origin', { specsNone: true });
  const given = track(tool.backfillPrepare({ ...withOrigin.input, backlog_origin: origin }));
  assert.match(fs.readFileSync(given.draft_references.find((entry) => entry.destination.endsWith('.openspec.yaml')).path, 'utf8'), new RegExp(`backlog_origin: ${origin}`));
  const without = launchedRun('noorigin', { specsNone: true });
  const plain = track(tool.backfillPrepare(without.input));
  assert.doesNotMatch(fs.readFileSync(plain.draft_references.find((entry) => entry.destination.endsWith('.openspec.yaml')).path, 'utf8'), /backlog_origin/);
});

test('E2: one dirty or unchanged path refuses the whole list before any git add', () => {
  const run = launchedRun('bfpaths');
  fs.writeFileSync(run.pathsFile, 'owned.txt\ndirty.txt\n');
  const dirty = refusal(() => tool.backfillPrepare(run.input));
  assert.equal(dirty.reason, 'dirty-baseline');
  assert.equal(dirty.step, 'paths');
  assert.deepEqual(dirty.details.paths, ['dirty.txt']);

  fs.writeFileSync(run.pathsFile, 'owned.txt\nnever-touched.txt\n');
  const unchanged = refusal(() => tool.backfillPrepare(run.input));
  assert.equal(unchanged.reason, 'unchanged-paths');
  assert.deepEqual(unchanged.details.paths, ['never-touched.txt']);

  fs.writeFileSync(run.pathsFile, '\n');
  assert.equal(refusal(() => tool.backfillPrepare(run.input)).reason, 'paths-invalid');
  fs.writeFileSync(run.pathsFile, '../outside.txt\n');
  assert.equal(refusal(() => tool.backfillPrepare(run.input)).reason, 'paths-invalid');

  assert.deepEqual(staged(run.repo), [], 'nothing was staged');
  assert.deepEqual(view(run.session).transfer_dirs, [], 'no transfer directory was opened');
  assert.equal(view(run.session).route, '');
  assert.throws(() => tool.backfillPrepare({ ...run.input, paths_file: undefined }), /needs `paths_file`/);
});

test('E2: neither a parent directory nor an unavailable snapshot authorizes staging', () => {
  const run = launchedRun('bfparent', { store: false });
  fs.mkdirSync(path.join(run.repo, 'folder'));
  fs.writeFileSync(path.join(run.repo, 'folder', 'foreign.txt'), 'foreign');
  fs.writeFileSync(run.pathsFile, 'owned.txt\nfolder\n');
  assert.equal(refusal(() => tool.backfillPrepare(run.input)).reason, 'unchanged-paths');
  fs.unlinkSync(path.join(run.repo, 'seed.txt'));
  fs.mkdirSync(path.join(run.repo, 'seed.txt'));
  fs.writeFileSync(path.join(run.repo, 'seed.txt', 'foreign.txt'), 'foreign');
  fs.writeFileSync(run.pathsFile, 'owned.txt\nseed.txt\n');
  assert.equal(refusal(() => tool.backfillPrepare(run.input)).reason, 'paths-invalid');
  const file = path.join(run.source.run_dir, 'attempt.json');
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), slice_snapshot: 'n/a' }));
  fs.writeFileSync(run.pathsFile, 'owned.txt\n');
  assert.equal(refusal(() => tool.backfillPrepare(run.input)).reason, 'snapshot-unavailable');
  assert.deepEqual(staged(run.repo), []);
});

test('E2: a prepare before launch, and a slice that is not running, are refused without side effects', () => {
  const name = uniqueName('bfearly');
  const repo = fixtureRepo({ settings: { expert: { build: 'no' } } });
  const session = exploreSession(name);
  const idle = refusal(() => tool.backfillPrepare({ harness: 'claude', cwd: repo, session, change: name, paths_file: '/nope' }));
  assert.equal(idle.reason, 'run-not-started');
  track(tool.prepare({ harness: 'claude', cwd: repo, session, change: name }));
  const early = refusal(() => tool.backfillPrepare({ harness: 'claude', cwd: repo, session, change: name, paths_file: '/nope' }));
  assert.equal(early.reason, 'launch-pending');
  assert.deepEqual(view(session).transfer_dirs, []);
});

test('E3: a retry reuses the transfer directory and the route; backfill-launch refuses until prepare succeeded', () => {
  const run = launchedRun('bfretry');
  const early = refusal(() => tool.backfillLaunch({ harness: 'claude', cwd: run.repo, ...run.source, document_file: run.launched.message_file, document_hash: '0'.repeat(64) }));
  assert.equal(early.reason, 'backfill-not-prepared');
  assert.deepEqual(view(run.session).report_dirs, [run.launched.report_dir], 'no backfill directory was opened');

  const first = track(tool.backfillPrepare(run.input));
  const events = [];
  const second = tool.backfillPrepare(run.input, {
    store: { exportBlock: (change, harness) => cli(['block', run.session, change, '--export', '--harness', harness]), emit(event) { events.push(event.kind); return cli(['emit', run.session, MACHINE, '-'], JSON.stringify(event)); } },
    openTransfer: () => assert.fail('the transfer directory was opened again'),
  });
  assert.equal(second.transfer_dir, first.transfer_dir);
  assert.equal(second.backfill_route, 'worker');
  assert.deepEqual(events, ['status'], 'nothing is recorded twice');
  assert.deepEqual(view(run.session).transfer_dirs, [first.transfer_dir]);
});

test('E3: a missing prepared directory blocks retry and launch instead of splitting the transfer', () => {
  const run = launchedRun('bfmissing');
  const prepared = track(tool.backfillPrepare(run.input));
  fs.rmSync(prepared.transfer_dir, { recursive: true });
  const fail = () => assert.fail('opened a directory');
  assert.equal(refusal(() => tool.backfillPrepare(run.input, { openTransfer: fail })).reason, 'transfer-unavailable');
  assert.equal(refusal(() => tool.backfillLaunch(run.launchInput(prepared), { open: fail })).reason, 'transfer-unavailable');
});

test('backfill-launch opens the backfill report directory, writes the creation message, and takes the guard snapshot last', () => {
  const run = launchedRun('bflaunch');
  const prepared = track(tool.backfillPrepare(run.input));
  const events = [];
  const base = require('../sai/tools/no-commit-guard');
  const result = track(tool.backfillLaunch({ ...run.launchInput(prepared), chat_language: 'Spanish' }, {
    store: { emit(event) { events.push(event.kind); return cli(['emit', run.session, MACHINE, '-'], JSON.stringify(event)); } },
    guardSnapshot: (cwd) => { events.push('guard'); return base.snapshot(cwd); },
    warmingOn: () => false,
  }));
  assert.equal(events.at(-1), 'guard', events.join(','));
  assert.equal(result.report_file, 'backfill-1.json');
  assert.equal(result.route, 'claude');
  assert.equal(result.transfer_dir, prepared.transfer_dir);
  assert.equal(result.guard_base, sh(run.repo, 'rev-parse', 'HEAD'));
  assert.equal(fs.readFileSync(result.message_file, 'utf8'), result.message);
  assert.equal(path.dirname(result.message_file), result.report_dir);
  assert.notEqual(result.report_dir, run.launched.report_dir);
  assert.equal(result.message, [
    `--report-dir ${result.report_dir}`,
    '--report-file backfill-1.json',
    'Chat language: Spanish',
    'Write the user-facing question, message, and summary fields in this language.',
    `--transfer-dir ${prepared.transfer_dir}`,
    '--direct-build-prepare',
    `--document-file ${prepared.document_file}`,
    `--document-hash ${prepared.document_hash}`,
    '--fast-track --staged',
    '',
  ].join('\n'));
  assert.deepEqual(view(run.session).report_dirs, [run.launched.report_dir, result.report_dir]);

  // A retry keeps the report directory and retakes only the guard snapshot.
  const retry = tool.backfillLaunch(run.launchInput(prepared), { warmingOn: () => false, open: () => assert.fail('the report directory was opened again') });
  assert.equal(retry.report_dir, result.report_dir);
  assert.deepEqual(view(run.session).report_dirs, [run.launched.report_dir, result.report_dir]);
});

test('the backfill creation message carries the warming switch only for a native route with warming on', () => {
  const run = launchedRun('bfswitch');
  const prepared = track(tool.backfillPrepare(run.input));
  const input = run.launchInput(prepared);
  const native = track(tool.backfillLaunch(input, { warmingOn: () => true }));
  assert.ok(native.message.endsWith(`${tool.BACKFILL_SWITCH_LINE}\n`));
  assert.match(tool.BACKFILL_SWITCH_LINE, /^Warming: on, agent sai-backfill-worker\./);
  assert.ok(!tool.backfillLaunch(input, { warmingOn: () => false }).message.includes('Warming:'));
  const cross = launchedRun('bfcross');
  const crossPrepared = track(tool.backfillPrepare(cross.input));
  const sent = track(tool.backfillLaunch(cross.launchInput(crossPrepared), { warmingOn: () => true, open: (options) => ({ dir: transfer.open('claude').dir, route: 'opencode', cause: options.agent }) }));
  assert.equal(sent.route, 'opencode');
  assert.ok(!sent.message.includes('Warming:'));
});

test('/sai-direct-build runs the backfill start without a session, keeps its state in --run-dir, and emits nothing', () => {
  const run = launchedRun('bfdoc', { store: false });
  const store = { exportBlock: () => assert.fail('no export without a session'), emit: () => assert.fail('no event without a session') };
  const prepared = track(tool.backfillPrepare(run.input, { store }));
  assert.equal(prepared.mode, 'document');
  assert.equal(prepared.backfill_route, 'worker');
  assert.equal(prepared.document_file, run.document.document_file);
  const attempt = JSON.parse(fs.readFileSync(path.join(run.source.run_dir, 'attempt.json'), 'utf8'));
  assert.equal(attempt.backfill_route, 'worker');
  assert.equal(attempt.transfer_dir, prepared.transfer_dir);

  const again = tool.backfillPrepare(run.input, { store, openTransfer: () => assert.fail('opened again') });
  assert.equal(again.transfer_dir, prepared.transfer_dir);
  const launched = track(tool.backfillLaunch(run.launchInput(prepared), { store, warmingOn: () => false }));
  assert.deepEqual(Object.keys(launched).sort(), ['guard_base', 'message', 'message_file', 'mode', 'ok', 'report_dir', 'report_file', 'route', 'run_dir', 'transfer_dir'].sort());
  const retry = tool.backfillLaunch(run.launchInput(prepared), { store, warmingOn: () => false, open: () => assert.fail('opened again') });
  assert.equal(retry.report_dir, launched.report_dir);
  assert.throws(() => tool.backfillPrepare({ ...run.input, run_dir: undefined }, { store }), /needs the `run_dir`/);

  const noSpecs = launchedRun('bfdocnospecs', { store: false, specsNone: true });
  const drafts = track(tool.backfillPrepare(noSpecs.input, { store }));
  assert.equal(drafts.backfill_route, 'no-specs');
  assert.equal(refusal(() => tool.backfillLaunch(noSpecs.launchInput(drafts), { store })).reason, 'no-specs-route');
});

test('the CLI runs backfill-prepare and backfill-launch from an input file and exits 1 on a refusal', () => {
  const run = launchedRun('bfcli', { store: false });
  const call = (name, input) => {
    const file = path.join(run.launched.run_dir, `${name}.json`);
    fs.writeFileSync(file, JSON.stringify(input));
    return spawnSync(process.execPath, [path.join(__dirname, '..', 'sai', 'tools', 'direct-build.js'), name, '--input-file', file], { encoding: 'utf8' });
  };
  const prepared = call('backfill-prepare', run.input);
  assert.equal(prepared.status, 0, prepared.stderr);
  const payload = track(JSON.parse(prepared.stdout));
  assert.equal(payload.backfill_route, 'worker');
  const launched = call('backfill-launch', run.launchInput(payload));
  assert.equal(launched.status, 0, launched.stderr);
  track(JSON.parse(launched.stdout));
  fs.writeFileSync(run.pathsFile, 'dirty.txt\n');
  const refused = call('backfill-prepare', run.input);
  assert.equal(refused.status, 1);
  assert.equal(JSON.parse(refused.stdout).reason, 'dirty-baseline');
});
