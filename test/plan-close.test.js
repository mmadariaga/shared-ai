'use strict';

// plan-close — the deterministic close of a /sai-plan run: the close event, the
// outcome matrix of directory cleanup, the step-machine reset, and the session
// close. Every case runs disposable repositories and a prefixed temp root; no test
// touches the network or a real remote.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { isolatedProject } = require('./helpers/isolated-project');
const usage = require('../sai/tools/usage');
const manifest = require('../sai/install-manifest.json');

const repo = path.resolve(__dirname, '..');
const machine = 'plan-run@1';

function fixture(t, harness = 'claude', installed = false) {
  const dir = isolatedProject(t);
  const cwd = path.join(dir, 'project');
  fs.mkdirSync(cwd);
  const git = (...args) => {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  git('init', '-q');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '--allow-empty', '-qm', 'base');
  const root = path.join(dir, harness, 'sai');
  const store = path.join(dir, installed ? harness : 'claude', 'sai', 'sai-state');
  let cli = path.join(repo, 'bin', 'sai-state.js');
  let tools = path.join(repo, 'sai', 'tools');
  if (installed) {
    const sai = path.join(dir, `.${harness}`, 'sai');
    for (const id of ['sai-state-bin', 'sai-state', 'sai-tools', 'sai-policies']) {
      const entry = manifest.projections.find(item => item.id === id);
      assert.ok(entry.harnesses.includes(harness));
      const dest = path.join(sai, entry.destination.path);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.cpSync(path.join(repo, entry.source), dest, { recursive: entry.recursive });
    }
    cli = path.join(sai, 'bin', 'sai-state.js');
    tools = path.join(sai, 'tools');
  }
  const preload = path.join(dir, 'preload.js');
  fs.writeFileSync(preload, `
    const temp = require(${JSON.stringify(path.join(tools, 'temp-root.js'))});
    const options = { platform: process.platform === 'win32' ? 'win32' : 'darwin', tmpdir: () => ${JSON.stringify(dir)} };
    for (const [name, first] of [['resolveTempRoot', 1], ['makeTempDir', 2], ['removeInside', 2]]) {
      const original = temp[name];
      temp[name] = (...args) => original(...args.slice(0, first), { ...args[first], ...options });
    }
  `);
  const run = (args, { code = 0 } = {}) => {
    const result = spawnSync(process.execPath, ['-r', preload, cli, ...args], { cwd, encoding: 'utf8' });
    assert.equal(result.status, code, result.stderr || result.stdout);
    return result.stdout;
  };
  const open = (name = 'demo') => JSON.parse(run(['plan-open', '--name', name, '--harness', harness, '--cwd', cwd]));
  const emit = (id, kind, fields = {}, pathFields = {}) => {
    const result = JSON.parse(run([
      'emit', id, machine, '--set', `kind=${kind}`,
      ...Object.entries(fields).flatMap(([key, value]) => ['--set', `${key}=${value}`]),
      ...Object.entries(pathFields).flatMap(([key, value]) => ['--set-path', `${key}=${value}`]),
    ]));
    assert.equal(result.rejected, undefined);
    return result;
  };
  const close = (opened, outcome, overrides = {}, code = 0) => JSON.parse(run([
    'plan-close', '--name', overrides.name || 'demo', '--harness', harness, '--cwd', cwd,
    '--run-dir', overrides.runDir || opened.run.dir, '--outcome', outcome,
  ], { code }));
  const complete = ({ id }) => {
    for (const segment of ['spec', 'design']) {
      emit(id, 'segment-start', { segment });
      emit(id, 'segment-done', { segment });
    }
    emit(id, 'expert_checkpoint', { value: 'skipped' });
  };
  return { dir, root, store, cwd, preload, cli, run, git, open, emit, close, complete };
}

const noDir = dir => !fs.existsSync(dir);

test('the declaration lints and both examples from real help close disposable sessions', t => {
  const { run } = fixture(t);
  assert.deepEqual(usage.lint(require('../bin/sai-state.js').USAGE), []);
  const help = run(['plan-close', '--help']);
  assert.match(help, /--outcome <completed\|stopped\|escalated\|document-rejected>/);
  assert.match(help, /removes the run-owned run, report, and research directories/);
  assert.match(help, /only when this invocation opened fresh and nothing was dispatched/);
  assert.match(help, /issue-import\.js release/);
  const examples = help.split('\n').filter(line => line.startsWith('  node bin/sai-state.js plan-close'));
  assert.equal(examples.length, 2);
  for (const example of examples) {
    const args = example.trim().slice('node bin/sai-state.js '.length)
      .match(/"[^"]*"|\S+/g).map(word => word.replace(/^"|"$/g, ''));
    const harness = args[args.indexOf('--harness') + 1];
    const outcome = args[args.indexOf('--outcome') + 1];
    const { open, emit, complete, run: invoke } = fixture(t, harness);
    const opened = open('my-change');
    if (outcome === 'escalated') emit(opened.id, 'escalate', { obstacle: 'test' });
    else complete(opened);
    args[args.indexOf('--run-dir') + 1] = opened.run.dir;
    assert.equal(JSON.parse(invoke(args)).state_outcome, outcome);
  }
});

test('completed removes the run-owned directories, resets the step machines, and closes the session on both installed harnesses', t => {
  for (const harness of ['claude', 'opencode']) {
    const { open, close, complete, run } = fixture(t, harness, true);
    const opened = open();
    assert.equal(opened.mode, 'fresh');
    const reset = JSON.parse(run(['reset', opened.id, 'spec-steps@1']));
    assert.ok(reset.stage);
    assert.match(close(opened, 'completed', {}, 1).detail, /must complete before successful cleanup/);
    complete(opened);
    const closed = close(opened, 'completed');
    assert.equal(closed.ok, true, harness);
    assert.equal(closed.state_outcome, 'completed');
    assert.deepEqual(closed.cleanup.residue, []);
    assert.deepEqual(closed.cleanup.retained, []);
    assert.deepEqual(closed.cleanup.removed.slice().sort(), [opened.report_dir, opened.research_dir, opened.run.dir].sort());
    assert.deepEqual(closed.machines_reset, ['spec-steps@1']);
    assert.equal(closed.session_closed, true);
    for (const dir of [opened.report_dir, opened.research_dir, opened.run.dir]) assert.equal(noDir(dir), true, dir);
    assert.ok(fs.existsSync(path.join(path.dirname(opened.run.dir), 'sai-state')));
    // The same change name now opens a fresh run: the closed session was removed.
    assert.equal(open().mode, 'fresh');
  }
});

test('stopped keeps every directory and still resets the step machines and closes the session, even from an escalation', t => {
  const { open, close, emit, run } = fixture(t);
  const opened = open();
  JSON.parse(run(['reset', opened.id, 'design-steps@1']));
  emit(opened.id, 'escalate', { obstacle: 'scope' });
  const stopped = close(opened, 'stopped');
  assert.equal(stopped.state_outcome, 'stopped');
  assert.deepEqual(stopped.cleanup.removed, []);
  assert.deepEqual(stopped.cleanup.residue, []);
  assert.deepEqual(stopped.cleanup.retained.map(entry => entry.path).sort(), [opened.report_dir, opened.research_dir, opened.run.dir].sort());
  assert.deepEqual(stopped.machines_reset, ['design-steps@1']);
  assert.equal(stopped.session_closed, true);
  for (const dir of [opened.report_dir, opened.research_dir, opened.run.dir]) assert.ok(fs.statSync(dir).isDirectory(), dir);
});

test('escalated keeps the session and the directories, so the pending question can be asked again', t => {
  const { open, close, emit } = fixture(t);
  const opened = open();
  emit(opened.id, 'escalate', { obstacle: 'scope' });
  const escalated = close(opened, 'escalated');
  assert.equal(escalated.state_outcome, 'escalated');
  assert.deepEqual(escalated.cleanup.removed, []);
  assert.deepEqual(escalated.machines_reset, []);
  assert.equal(escalated.session_closed, false);
  for (const dir of [opened.report_dir, opened.research_dir, opened.run.dir]) assert.ok(fs.statSync(dir).isDirectory(), dir);
  // The retained session still holds the pending escalation.
  assert.equal(close(opened, 'escalated').ok, true);
  const recovered = open();
  assert.equal(recovered.mode, 'recovered');
  assert.equal(recovered.stage, 'escalated');
  assert.equal(recovered.run.blocker, 'scope');
  // A user stop then closes it and keeps the directories.
  const stopped = close(opened, 'stopped');
  assert.equal(stopped.session_closed, true);
  assert.deepEqual(stopped.cleanup.removed, []);
});

test('document-rejected cleans a fresh pre-dispatch run, and keeps a recovered run or one with recorded evidence', t => {
  const fresh = fixture(t);
  const first = fresh.open();
  // Spec Start emits segment-start before it validates the document: that alone is not dispatch.
  fresh.emit(first.id, 'segment-start', { segment: 'spec' });
  const rejected = fresh.close(first, 'document-rejected');
  assert.equal(rejected.state_outcome, 'stopped');
  assert.deepEqual(rejected.cleanup.residue, []);
  assert.deepEqual(rejected.cleanup.removed.slice().sort(), [first.report_dir, first.research_dir, first.run.dir].sort());
  assert.equal(rejected.session_closed, true);

  // A recovered opening is not fresh, so its directories are kept.
  const recovered = fixture(t);
  const opened = recovered.open();
  assert.equal(recovered.open().mode, 'recovered');
  const kept = recovered.close(opened, 'document-rejected');
  assert.deepEqual(kept.cleanup.removed, []);
  assert.match(kept.cleanup.retained[0].reason, /not opened fresh/);
  assert.equal(kept.session_closed, true);

  // A fresh run that recorded a report dispatched work before the rejection: keep it.
  const dispatched = fixture(t);
  const started = dispatched.open();
  const report = path.join(started.run.dir, 'report.md');
  fs.writeFileSync(report, 'evidence\n');
  dispatched.emit(started.id, 'record', { ref: 'report' }, { path: report });
  const evidence = dispatched.close(started, 'document-rejected');
  assert.deepEqual(evidence.cleanup.removed, []);
  assert.match(evidence.cleanup.retained[0].reason, /dispatched work or recorded evidence/);
  assert.ok(fs.statSync(started.run.dir).isDirectory());
});

test('a pending escalation cannot close as completed, and a missing run directory proves no ownership', t => {
  const { open, close, emit } = fixture(t);
  const opened = open();
  assert.match(close(opened, 'escalated', {}, 1).detail, /no pending Plan escalation/);
  emit(opened.id, 'escalate', { obstacle: 'scope' });
  assert.match(close(opened, 'completed', {}, 1).detail, /Resolve the pending Plan escalation/);
  fs.renameSync(opened.run.dir, `${opened.run.dir}-moved`);
  assert.match(close(opened, 'stopped', {}, 1).detail, /ownership cannot be confirmed/);
  assert.ok(fs.existsSync(opened.report_dir));
  assert.ok(fs.existsSync(opened.research_dir));
});

test('a recorded issue-import directory remains owned by issue import', t => {
  const { open, emit, close, complete } = fixture(t);
  const opened = open();
  const imported = opened.research_dir;
  const { PROVENANCE } = require('../sai/tools/issue-import.js');
  fs.writeFileSync(path.join(imported, PROVENANCE), 'import ownership\n');
  emit(opened.id, 'record', { ref: 'report-dir' }, { path: imported });
  complete(opened);
  const completed = close(opened, 'completed');
  assert.equal(completed.ok, true);
  assert.deepEqual(completed.cleanup.residue, [{ path: imported, error: 'An issue import must be released separately.' }]);
  assert.ok(fs.existsSync(imported));
});

test('a valid transfer owned by another Plan run is reported as residue and is never removed', t => {
  const { open, emit, close, complete } = fixture(t);
  const owned = open();
  const foreign = open('other-change');
  emit(owned.id, 'record', { ref: 'report-dir' }, { path: foreign.report_dir });
  complete(owned);
  const result = close(owned, 'completed');
  assert.equal(result.ok, true);
  assert.match(result.cleanup.residue.find(row => row.path === foreign.report_dir).error, /does not prove ownership/);
  assert.ok(fs.existsSync(foreign.report_dir));
  assert.ok(fs.existsSync(foreign.run.dir));
});

test('a foreign run directory, a foreign worktree, a missing session, and an idle session are refused without removing anything', t => {
  const { dir, cwd, root, git, open, close, run } = fixture(t);
  const opened = open();
  const before = fs.readdirSync(root).sort();

  // A different recorded run directory (another invocation's run).
  const foreignRun = close(opened, 'completed', { runDir: path.join(root, 'plan-other-abcdef') }, 1);
  assert.equal(foreignRun.ok, false);
  assert.equal(foreignRun.error, 'PLAN_CLOSE_REFUSED');
  assert.match(foreignRun.detail, /does not own that run/);

  // Another worktree at the same commit.
  const worktree = path.join(dir, 'second-worktree');
  git('worktree', 'add', '-qb', 'second', worktree, 'HEAD');
  const otherWorktree = JSON.parse(run(['plan-close', '--name', 'demo', '--harness', 'claude', '--cwd', worktree,
    '--run-dir', opened.run.dir, '--outcome', 'completed'], { code: 1 }));
  assert.match(otherWorktree.detail, /different worktree/);

  // A change name whose session was never opened.
  const absent = close(opened, 'completed', { name: 'other-change' }, 1);
  assert.match(absent.detail, /No plan session exists/);

  // An idle session opened by spawn holds no run to close.
  const idle = JSON.parse(run(['spawn', '--key', 'plan-idle']));
  const noRun = JSON.parse(run(['plan-close', '--name', 'idle', '--harness', 'claude', '--cwd', cwd,
    '--run-dir', path.join(root, 'plan-idle-abcdef'), '--outcome', 'completed'], { code: 1 }));
  assert.match(noRun.detail, /no started run/);
  void idle;

  assert.deepEqual(fs.readdirSync(root).sort(), before);
  assert.ok(fs.statSync(opened.run.dir).isDirectory());
  // The session still holds its running run.
  const recovered = open();
  assert.equal(recovered.mode, 'recovered');
  assert.equal(recovered.run.status, 'running');
});

test('a cleanup failure is residue in a successful close, never a failed plan', t => {
  const { dir, root, open, close, complete } = fixture(t);
  const opened = open();
  const foreign = path.join(dir, 'foreign');
  fs.mkdirSync(foreign);
  fs.writeFileSync(path.join(foreign, 'keep.txt'), 'keep\n');
  fs.rmSync(opened.research_dir, { recursive: true });
  fs.symlinkSync(foreign, opened.research_dir, 'dir');

  complete(opened);
  const closed = close(opened, 'completed');
  assert.equal(closed.ok, true);
  assert.equal(closed.state_outcome, 'completed');
  assert.equal(closed.cleanup.residue.length, 1);
  assert.equal(closed.cleanup.residue[0].path, opened.research_dir);
  assert.match(closed.cleanup.residue[0].error, /not a private/);
  assert.deepEqual(closed.cleanup.removed.slice().sort(), [opened.report_dir, opened.run.dir].sort());
  assert.equal(closed.session_closed, true);
  assert.equal(fs.readFileSync(path.join(foreign, 'keep.txt'), 'utf8'), 'keep\n');
  for (const dir of [opened.report_dir, opened.run.dir]) assert.equal(noDir(dir), true, dir);
  assert.ok(fs.lstatSync(opened.research_dir).isSymbolicLink());
});

test('invalid arguments exit 2 and change nothing; a crossed session write refuses the close before cleanup', t => {
  const { store, run, cwd } = fixture(t);
  run(['plan-close', '--name', 'demo', '--harness', 'claude', '--cwd', cwd, '--run-dir', '/tmp/sai/plan-demo', '--outcome', 'unknown'], { code: 2 });
  run(['plan-close', '--name', '../foreign', '--harness', 'claude', '--cwd', cwd, '--run-dir', '/tmp/sai/plan-demo', '--outcome', 'completed'], { code: 2 });
  run(['plan-close', '--name', 'demo', '--harness', 'other', '--cwd', cwd, '--run-dir', '/tmp/sai/plan-demo', '--outcome', 'completed'], { code: 2 });
  run(['plan-close', '--name', 'demo', '--harness', 'claude', '--cwd', cwd, '--outcome', 'completed'], { code: 2 });
  run(['plan-close', '--name', 'demo', '--harness', 'claude', '--cwd', cwd, '--run-dir', 'relative/run', '--outcome', 'completed'], { code: 1 });
  assert.equal(fs.existsSync(store) ? fs.readdirSync(store).length : 0, 0);
});

// The pure closePlan matrix: no store, no git, no filesystem beyond the injected stubs.
test('closePlan follows the exact matrix and removes nothing when the close is crossed', t => {
  const { OUTCOMES, closePlan, preDispatch, freshOpening, PlanCloseError } = require('../sai-state/plan-close.js');
  assert.deepEqual(Object.keys(OUTCOMES), ['completed', 'stopped', 'escalated', 'document-rejected']);
  assert.deepEqual(Object.fromEntries(Object.entries(OUTCOMES).map(([key, value]) => [key, value.state])),
    { completed: 'completed', stopped: 'stopped', escalated: 'escalated', 'document-rejected': 'stopped' });

  const dir = isolatedProject(t);
  const gitRun = spawnSync('git', ['init', '-q'], { cwd: dir, encoding: 'utf8' });
  assert.equal(gitRun.status, 0, gitRun.stderr);
  const root = path.join(dir, 'root');
  fs.mkdirSync(root, { mode: 0o700 });
  const runDir = path.join(root, 'plan-demo-8iHpAG');
  const report = path.join(root, 'sai-transfer-AbC123');
  fs.mkdirSync(runDir, { mode: 0o700 });
  fs.mkdirSync(report, { mode: 0o700 });
  fs.writeFileSync(path.join(report, '.sai-transfer'), '');
  fs.writeFileSync(path.join(runDir, 'opening.txt'), 'fresh\n');
  fs.writeFileSync(path.join(runDir, 'worktree.txt'), `${fs.realpathSync(dir)}\n`);

  assert.equal(freshOpening(runDir), true);
  fs.writeFileSync(path.join(runDir, 'opening.txt'), 'recovered\n');
  assert.equal(freshOpening(runDir), false);

  const run = {
    status: 'running', dir: runDir, blocker: '', segment: '', completed: [],
    report_dirs: [report], research_dirs: [], reports: [], baselines: [], assumptions: [], findings: [],
    publication: '', expert_answer: '', expert_checkpoint: '',
  };
  assert.equal(preDispatch(run, {}), true);
  assert.equal(preDispatch({ ...run, segment: 'spec' }, {}), true);
  assert.equal(preDispatch({ ...run, reports: ['/tmp/x.yaml'] }, {}), false);
  assert.equal(preDispatch(run, { checks: { spent: 1, limit: 3 } }), false);

  const tempRoot = { resolveTempRoot: () => root, removeInside: () => true };
  const transfer = require('../sai/tools/subagent-reports.js');
  const calls = [];
  let failure = null;
  try {
    closePlan({
      run: { ...run, completed: ['spec', 'design'], expert_checkpoint: 'skipped' },
      budgets: {}, harness: 'claude', cwd: dir, runDir, outcome: 'completed', tempRoot, transfer,
      assertCurrent() { throw Object.assign(new Error('crossed'), { code: 'STORE_CONFLICT' }); },
      emit(event) { calls.push(event); return {}; },
      resetStepMachines() { throw new Error('a crossed close must not reset the machines'); },
      closeSession() { throw new Error('a crossed close must not close the session'); },
    });
  } catch (error) { failure = error; }
  assert.equal(failure.code, 'STORE_CONFLICT');
  assert.deepEqual(calls, [{ kind: 'close', outcome: 'completed' }]);
  assert.ok(fs.statSync(runDir).isDirectory());
  assert.ok(fs.statSync(report).isDirectory());

  // A refused outcome never emits a close event or removes anything.
  let refused = null;
  try {
    closePlan({
      run: { ...run, dir: '' }, budgets: {}, harness: 'claude', cwd: dir, runDir, outcome: 'completed', tempRoot, transfer,
      assertCurrent() {}, emit() { calls.push('emit'); return {}; }, resetStepMachines() { return []; }, closeSession() { return true; },
    });
  } catch (error) { refused = error; }
  assert.ok(refused instanceof PlanCloseError);
  assert.equal(refused.code, 'PLAN_CLOSE_REFUSED');
  assert.deepEqual(calls, [{ kind: 'close', outcome: 'completed' }]);
});
