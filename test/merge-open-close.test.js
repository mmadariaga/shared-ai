'use strict';

// sai-state merge-open and merge-close: the opening, ownership lookup, and cleanup of a /sai-merge run.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { isolatedProject } = require('./helpers/isolated-project');

const repo = path.resolve(__dirname, '..');
const CLI = path.join(repo, 'bin', 'sai-state.js');
const TOOLS = path.join(repo, 'sai', 'tools');
const WORKTREE = '0123456789abcdef';

function fixture(t) {
  const dir = isolatedProject(t);
  const cwd = path.join(dir, 'project');
  fs.mkdirSync(cwd);
  const git = (...args) => {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
    return { status: result.status, out: result.stdout.trim(), err: result.stderr };
  };
  for (const args of [['init', '-qb', 'main'], ['config', 'user.name', 'Test'], ['config', 'user.email', 'test@example.test'], ['config', 'core.autocrlf', 'false']]) git(...args);
  fs.writeFileSync(path.join(cwd, 'f.txt'), 'base\n');
  git('add', '.'); git('commit', '-qm', 'base');
  git('checkout', '-qb', 'feature'); fs.writeFileSync(path.join(cwd, 'f.txt'), 'source\n'); git('commit', '-qam', 'source');
  git('checkout', '-q', 'main'); fs.writeFileSync(path.join(cwd, 'f.txt'), 'target\n'); git('commit', '-qam', 'target');
  const root = path.join(dir, 'claude', 'sai');
  const preload = path.join(dir, 'preload.js');
  fs.writeFileSync(preload, `
    const temp = require(${JSON.stringify(path.join(TOOLS, 'temp-root.js'))});
    const options = { platform: process.platform === 'win32' ? 'win32' : 'darwin', tmpdir: () => ${JSON.stringify(dir)} };
    for (const [name, first] of [['resolveTempRoot', 1], ['makeTempDir', 2], ['removeInside', 2]]) {
      const original = temp[name];
      temp[name] = (...args) => original(...args.slice(0, first), { ...args[first], ...options });
    }
  `);
  const run = (args, code = 0) => {
    const result = spawnSync(process.execPath, ['-r', preload, CLI, ...args], { cwd, encoding: 'utf8' });
    assert.equal(result.status, code, result.stderr || result.stdout);
    return result.stdout ? JSON.parse(result.stdout) : null;
  };
  const tool = (file, args) => {
    const result = spawnSync(process.execPath, ['-r', preload, path.join(TOOLS, file), ...args], { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return JSON.parse(result.stdout);
  };
  const open = (extra = [], code = 0) => run(['merge-open', '--worktree-id', WORKTREE, '--harness', 'claude', '--cwd', cwd, ...extra], code);
  const emit = (id, fields) => run(['emit', id, 'merge-run@2', ...Object.entries(fields).flatMap(([key, value]) => ['--set-path', `${key}=${value}`])]);
  const simulation = () => {
    const directory = fs.mkdtempSync(path.join(root, 'merge-simulation-'));
    fs.writeFileSync(path.join(directory, 'simulation.json'), '{}');
    return path.join(directory, 'simulation.json');
  };
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  return { dir, cwd, root, git, run, tool, open, emit, simulation };
}

test('E5: probe resumes a finished rebase before staged corrections or ancestry can end the run', t => {
  const { cwd, git, open, tool, emit } = fixture(t);
  const args = ['--branch', 'feature'];
  assert.equal(open([...args, '--probe']).verdict, 'none');
  const opened = open(args);
  const head = git('rev-parse', 'HEAD').out;
  tool('merge.js', ['provenance', '--source-ref', 'refs/heads/feature', '--method', 'rebase', '--squash', 'no',
    '--record', path.join(opened.run_dir, 'provenance.json'), '--cwd', cwd]);
  emit(opened.id, { kind: 'launch', method: 'rebase', branch: 'feature', head, baseline: opened.baseline });
  assert.equal(open([...args, '--probe']).verdict, 'none');
  assert.equal(git('rebase', '-Xtheirs', 'feature').status, 0);
  fs.writeFileSync(path.join(cwd, 'f.txt'), 'correction\n');
  git('add', 'f.txt');
  const resumed = open([...args, '--probe']);
  assert.equal(resumed.verdict, 'resumed');
  assert.equal(resumed.run.head, head);
  assert.equal(open(args).operation, 'rebase-finished');
  assert.equal(git('diff', '--cached', '--name-only').out, 'f.txt');
});

test('E5: a live session alone does not own a manual operation on the same branch', t => {
  const { cwd, open, git, tool } = fixture(t);
  const opened = open(['--branch', 'feature']);
  tool('merge.js', ['provenance', '--source-ref', 'refs/heads/feature', '--method', 'rebase', '--squash', 'no',
    '--record', path.join(opened.run_dir, 'provenance.json'), '--cwd', cwd]);
  assert.equal(git('merge', '--no-ff', '--no-commit', 'feature').status, 1);
  assert.equal(open(['--branch', 'feature', '--probe']).verdict, 'foreign');
  assert.equal(git('rev-parse', '--verify', 'MERGE_HEAD').status, 0);
});

test('a fresh opening creates the run directory, the pre-launch records, and the run; a stale run closes stopped', t => {
  const { cwd, root, git, open, run, simulation } = fixture(t);
  fs.writeFileSync(path.join(cwd, 'f.txt'), 'dirty\n');
  const sim = simulation();
  const opened = open(['--branch', 'feature', '--simulation', sim, '--autostash']);
  assert.equal(opened.verdict, 'fresh');
  assert.equal(path.dirname(opened.run_dir), root);
  assert.match(path.basename(opened.run_dir), /^merge-/);
  assert.equal(fs.readFileSync(opened.baseline, 'utf8'), ' M f.txt\n');
  assert.equal(fs.readFileSync(opened.stash_base, 'utf8'), 'none\n');
  const status = run(['emit', opened.id, 'merge-run@2', '--set', 'kind=status']);
  assert.equal(status.stage, 'running');
  assert.equal(status.run.dir, opened.run_dir);
  assert.deepEqual(status.run.simulations, [sim]);

  // No merge or rebase in progress: the live run ended outside the command.
  const stale = open(['--branch', 'feature', '--simulation', simulation()]);
  assert.equal(stale.verdict, 'stale-closed');
  assert.equal(stale.id, opened.id);
  assert.equal(run(['emit', opened.id, 'merge-run@2', '--set', 'kind=status']).stage, 'stopped');
  assert.ok(fs.existsSync(opened.run_dir), 'a stopped run keeps its directory');
  assert.deepEqual(fs.readdirSync(root).filter(name => name.startsWith('merge-simulation-')), [path.basename(path.dirname(sim))], 'the new simulation directory is removed');
  git('checkout', '--', 'f.txt');
  assert.equal(open(['--branch', 'feature']).verdict, 'fresh', 'a stopped run starts fresh');
  assert.match(open([], 1).detail, /needs --branch when no merge or rebase is in progress/);
});

test('with an operation in progress it creates nothing: resumed, owned, foreign, and a lost store rebuilt from the run directory', t => {
  const { cwd, root, git, open, tool, run } = fixture(t);
  const opened = open(['--branch', 'feature']);
  tool('merge.js', ['provenance', '--source-ref', 'refs/heads/feature', '--method', 'merge', '--squash', 'not-applicable', '--record', path.join(opened.run_dir, 'provenance.json'), '--cwd', cwd]);
  assert.equal(git('merge', '--no-ff', '--no-commit', 'refs/heads/feature').status, 1);
  const before = fs.readdirSync(root).sort();

  const resumed = open(['--branch', 'feature']);
  assert.deepEqual([resumed.verdict, resumed.id, resumed.store, resumed.run_dir, resumed.run_dir_status], ['resumed', opened.id, 'present', opened.run_dir, 'present']);
  git('branch', 'other', 'feature');
  const owned = open(['--branch', 'other']);
  assert.deepEqual([owned.verdict, owned.owner_branch], ['owned', 'feature']);
  assert.equal(open([]).verdict, 'owned', 'an invocation without a branch is told who owns the operation');
  assert.deepEqual(fs.readdirSync(root).sort(), before, 'nothing was created');

  // The store is lost: the newest run directory holding this branch's provenance rebuilds the run.
  fs.rmSync(path.join(root, 'sai-state'), { recursive: true, force: true });
  const rebuilt = open(['--branch', 'feature']);
  assert.deepEqual([rebuilt.verdict, rebuilt.store, rebuilt.run_dir], ['resumed', 'lost', opened.run_dir]);
  fs.rmSync(path.join(opened.run_dir, 'provenance.json'));
  assert.equal(open(['--branch', 'feature']).verdict, 'foreign', 'no recorded run and no run directory: not this command\'s operation');
  assert.equal(run(['merge-open', '--worktree-id', 'nothex', '--harness', 'claude', '--cwd', cwd], 2), null);
});

test('a run that a close ended is never resumed: a stopped run, an old kept directory, or another source commit is foreign', t => {
  const { cwd, git, open, tool, run } = fixture(t);
  const provenance = directory => tool('merge.js', ['provenance', '--source-ref', 'refs/heads/feature', '--method', 'merge', '--squash', 'not-applicable', '--record', path.join(directory, 'provenance.json'), '--cwd', cwd]);

  // The user left the operation in progress and the run closed stopped: a rerun does not resume it.
  const stopped = open(['--branch', 'feature']);
  provenance(stopped.run_dir);
  assert.equal(git('merge', '--no-ff', '--no-commit', 'refs/heads/feature').status, 1);
  run(['merge-close', '--id', stopped.id, '--outcome', 'stopped', '--harness', 'claude', '--cwd', cwd]);
  assert.equal(fs.readFileSync(path.join(stopped.run_dir, 'closed.txt'), 'utf8'), 'stopped\n');
  assert.equal(open(['--branch', 'feature']).verdict, 'foreign', 'a stopped run is not resumed');
  git('merge', '--abort');

  // A manual merge with an old kept directory of the branch is not this command's operation.
  fs.rmSync(path.join(stopped.run_dir, 'closed.txt'));
  git('checkout', '-q', 'feature'); fs.writeFileSync(path.join(cwd, 'f.txt'), 'source 2\n'); git('commit', '-qam', 'source 2'); git('checkout', '-q', 'main');
  assert.equal(git('merge', '--no-ff', '--no-commit', 'feature').status, 1);
  assert.equal(open(['--branch', 'feature']).verdict, 'foreign', 'the kept provenance names another source commit');
  git('merge', '--abort');

  // A lost store whose run directory captured the integrated commit is still resumed.
  const fresh = open(['--branch', 'feature']);
  provenance(fresh.run_dir);
  assert.equal(git('merge', '--no-ff', '--no-commit', 'refs/heads/feature').status, 1);
  run(['reset', fresh.id, 'merge-run@2']);
  const rebuilt = open(['--branch', 'feature']);
  assert.deepEqual([rebuilt.verdict, rebuilt.store, rebuilt.run_dir], ['resumed', 'lost', fresh.run_dir]);
});

test('a stale close removes the simulation directory even when the close emit fails', () => {
  const { openMerge } = require('../sai-state/merge-open.js');
  const removed = [];
  const simulationDir = path.resolve('/tmp/claude-1/sai/merge-simulation-x');
  assert.throws(() => openMerge({
    branch: 'feature', worktreeId: WORKTREE, harness: 'claude', cwd: repo, simulation: path.join(simulationDir, 'simulation.json'),
    tempRoot: { removeInside: (harness, directory) => removed.push(directory) },
    sessionOf: () => ({ id: 'x', run: { status: 'running', dir: null } }),
    emit() { throw new Error('store refused'); },
  }), /store refused/);
  assert.deepEqual(removed, [simulationDir]);
});

test('merge-open refuses a malformed worktree id', t => {
  const { cwd, run } = fixture(t);
  assert.equal(run(['merge-open', '--worktree-id', 'nothex', '--harness', 'claude', '--cwd', cwd], 2), null);
});

test('merge-close removes a completed run\'s own directories only, and a stopped or escalated run keeps them', t => {
  const { root, open, emit, run, tool, simulation } = fixture(t);
  const sim = simulation();
  const opened = open(['--branch', 'feature', '--simulation', sim]);
  const report = tool('subagent-reports.js', ['open', '--harness', 'claude']).dir;
  emit(opened.id, { kind: 'record', ref: 'report-dir', path: report });
  const unrelated = fs.mkdtempSync(path.join(root, 'merge-'));
  const closed = run(['merge-close', '--id', opened.id, '--outcome', 'completed', '--harness', 'claude', '--cwd', '.']);
  assert.equal(closed.ok, true);
  assert.deepEqual(closed.cleanup.removed.sort(), [opened.run_dir, path.dirname(sim), report].sort());
  assert.deepEqual(closed.cleanup.residue, []);
  assert.equal(closed.session_closed, true);
  for (const directory of [opened.run_dir, path.dirname(sim), report]) assert.ok(!fs.existsSync(directory), directory);
  assert.ok(fs.existsSync(unrelated), 'another run directory of the temp root stays');
  assert.equal(run(['merge-close', '--id', opened.id, '--outcome', 'completed', '--harness', 'claude', '--cwd', '.'], 1).error, 'MERGE_CLOSE_FAILED', 'a closed session has nothing to close');

  for (const outcome of ['stopped', 'escalated']) {
    const kept = open(['--branch', 'feature']);
    const closing = run(['merge-close', '--id', kept.id, '--outcome', outcome, '--harness', 'claude', '--cwd', '.']);
    assert.equal(closing.outcome, outcome);
    assert.deepEqual(closing.cleanup.removed, []);
    assert.deepEqual(closing.cleanup.retained, [kept.run_dir]);
    assert.ok(fs.existsSync(kept.run_dir));
  }
});

test('a failed removal is residue of a successful close', () => {
  const { closeMerge } = require('../sai-state/merge-close.js');
  const events = [];
  const result = closeMerge({
    outcome: 'completed', harness: 'claude', run: { dir: __dirname, simulations: [], report_dirs: ['/tmp/claude-1/sai/subagent-reports-x'] },
    tempRoot: { removeInside() { throw new Error('outside the temp root'); } },
    transfer: { close() { throw new Error('not a transfer directory'); }, RETIRED_SUFFIX: '.retired' },
    emit: event => events.push(event), closeSession: () => true,
  });
  assert.deepEqual(events, [{ kind: 'close', outcome: 'completed' }]);
  assert.deepEqual(result.cleanup.residue.map(item => item.error), ['outside the temp root', 'not a transfer directory']);
  assert.equal(result.session_closed, true);
});

test('the help examples of merge-open and merge-close are accepted by the CLI', t => {
  const { dir, cwd } = fixture(t);
  for (const verb of ['merge-open', 'merge-close']) {
    const help = spawnSync(process.execPath, [CLI, verb, '--help'], { encoding: 'utf8' }).stdout;
    const examples = help.split('\n').filter(line => line.startsWith(`  node bin/sai-state.js ${verb}`));
    assert.equal(examples.length, 2, verb);
    for (const line of examples) {
      const args = line.trim().slice('node bin/sai-state.js '.length).match(/"[^"]*"|\S+/g).map(word => word.replace(/^"|"$/g, ''));
      // A usage error exits 2; a well-formed example reaches the verb and answers JSON (exit 0 or 1).
      const result = spawnSync(process.execPath, ['-r', path.join(dir, 'preload.js'), CLI, ...args], { encoding: 'utf8', cwd });
      assert.notEqual(result.status, 2, `${line}: ${result.stderr}`);
      assert.ok(JSON.parse(result.stdout), line);
    }
  }
});

test('E11: a run the previous version started is never resumed: its merge stays in progress and the verdict says why', t => {
  const { cwd, root, git, open, tool } = fixture(t);
  const opened = open(['--branch', 'feature']);
  tool('merge.js', ['provenance', '--source-ref', 'refs/heads/feature', '--method', 'merge', '--squash', 'not-applicable', '--record', path.join(opened.run_dir, 'provenance.json'), '--cwd', cwd]);
  assert.equal(git('merge', '--no-ff', '--no-commit', 'refs/heads/feature').status, 1);
  // The store holds the state of the previous version: the same session under the merge-run@1 machine id.
  const store = path.join(root, 'sai-state');
  for (const name of fs.readdirSync(store, { recursive: true })) {
    const file = path.join(store, name);
    if (!fs.statSync(file).isFile()) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes('merge-run@2')) fs.writeFileSync(file, text.split('merge-run@2').join('merge-run@1'));
  }
  const legacy = open(['--branch', 'feature']);
  assert.equal(legacy.verdict, 'legacy');
  assert.match(legacy.reason, /previous version of \/sai-merge/);
  assert.equal(git('rev-parse', '-q', '--verify', 'MERGE_HEAD').status, 0, 'the operation in progress is untouched');
});
