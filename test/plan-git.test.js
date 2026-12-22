'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { spawnSync } = require('child_process');

const usage = require('../sai/tools/usage');
const planGit = require('../sai/tools/plan-git.js');

const REPO_ROOT = path.join(__dirname, '..');
const TOOL = path.join(REPO_ROOT, 'sai', 'tools', 'plan-git.js');
const BASE_MESSAGE = 'docs(plan): add the plan for demo';
const TEMPORARY_MESSAGE = 'docs(plan): temporary commit of the plan';

function tool(args, cwd) {
  const result = spawnSync(process.execPath, [TOOL, ...args], { cwd, encoding: 'utf8', input: '' });
  let payload = null;
  if (result.stdout.trim() && args.includes('--json')) {
    try {
      payload = JSON.parse(result.stdout);
    } catch (err) {
      assert.fail(`tool stdout was not JSON: ${result.stdout}`);
    }
  }
  return { status: result.status, payload, stdout: result.stdout, stderr: result.stderr };
}

function git(cwd, args, env = {}) {
  const result = spawnSync(
    'git',
    ['-c', 'user.email=test@example.com', '-c', 'user.name=test', '-c', 'commit.gpgsign=false', ...args],
    { cwd, encoding: 'utf8', env: { ...process.env, ...env } },
  );
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout;
}

function write(root, relative, content) {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

function makeDir(prefix) {
  return fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix));
}

/** A repository with one committed plan path, one unrelated file and a plan test path. */
function makeRepo() {
  const root = makeDir('sai-plan-git-repo-');
  git(root, ['init', '-q']);
  // plan-git.js commits with the repository's own identity; a runner has no global one.
  git(root, ['config', 'user.email', 'test@example.com']);
  git(root, ['config', 'user.name', 'test']);
  git(root, ['config', 'commit.gpgsign', 'false']);
  write(root, 'openspec/changes/demo/proposal.md', 'proposal\n');
  write(root, 'openspec/changes/demo/tasks.md', 'tasks\n');
  write(root, 'GLOSSARY.md', 'glossary\n');
  write(root, 'notes.txt', 'notes\n');
  write(root, '.gitignore', '*.log\n');
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'base']);
  return root;
}

/** The Plan run directory of the fixture: base, worktree and the path files. */
function makeRun(root, planPaths, tests = []) {
  const dir = makeDir('sai-plan-git-run-');
  fs.writeFileSync(path.join(dir, 'base.txt'), `${git(root, ['rev-parse', 'HEAD']).trim()}\n`, { mode: 0o600 });
  fs.writeFileSync(path.join(dir, 'worktree.txt'), `${git(root, ['rev-parse', '--show-toplevel']).trim()}\n`, { mode: 0o600 });
  fs.writeFileSync(path.join(dir, 'plan-paths.txt'), `${planPaths.join('\n')}\n`, { mode: 0o600 });
  fs.writeFileSync(path.join(dir, 'plan-tests.txt'), `${tests.join('\n')}\n`, { mode: 0o600 });
  return dir;
}

/** The claim file a worker report yields, in the run directory. */
function claimsFile(run, paths = []) {
  const file = path.join(run, 'expert-changed.txt');
  fs.writeFileSync(file, paths.length > 0 ? `${paths.join('\n')}\n` : '', { mode: 0o600 });
  return file;
}

/** baseline for the fixture run, asserted to be recorded. */
function recordBaseline(t, root, run, planPaths) {
  const result = tool(['baseline', '--run-dir', run, '--paths-file', path.join(run, 'plan-paths.txt'), '--json', '--cwd', root], REPO_ROOT);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.payload.verdict, 'recorded');
  return result.payload;
}

function commitCount(root) {
  return Number(git(root, ['rev-list', '--count', 'HEAD']).trim());
}

function status(root) {
  return git(root, ['status', '--porcelain=v1', '--untracked-files=all']);
}

function cleanup(...roots) {
  for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
}

test('the usage declaration lints clean and every help example is accepted by the parser', () => {
  assert.deepEqual(usage.lint(planGit.USAGE), []);
  const entries = Object.entries(planGit.USAGE.subcommands);
  assert.deepEqual(entries.map(([name]) => name), ['baseline', 'checkpoint', 'snapshot', 'restore', 'scope', 'finalize']);
  for (const [name, entry] of entries) {
    for (const example of entry.examples) {
      const argv = usage.exampleArguments(example);
      assert.equal(usage.check(planGit.USAGE, argv), null, `${name}: ${example}`);
      assert.equal(usage.recognized(planGit.USAGE, argv), name, `${name}: the example calls its own subcommand`);
    }
  }
  const help = tool(['--help'], REPO_ROOT);
  assert.equal(help.status, 0);
  for (const name of Object.keys(planGit.USAGE.subcommands)) assert.match(help.stdout, new RegExp(`plan-git\\.js ${name}`));
});

/** The verdict table of the general help: verdict -> exit code. */
function helpVerdicts() {
  const help = tool(['--help'], REPO_ROOT);
  assert.equal(help.status, 0);
  const table = {};
  for (const match of help.stdout.matchAll(/^ {2}([a-z/]+) +([0-9]) {2}\S/gm)) table[match[1]] = Number(match[2]);
  const exitLine = help.stdout.match(/^Exit codes: 0 = (.+); 1 = (.+); 2 = usage or IO error\.$/m);
  assert.ok(exitLine, 'the help states the exit codes');
  const listed = (text) => text.split(/, | or /).map((word) => word.trim()).sort();
  return { table, zero: listed(exitLine[1]), one: listed(exitLine[2]) };
}

test('the help names every verdict the tool can emit, with exit codes that match the implementation', () => {
  const { table, zero, one } = helpVerdicts();
  const source = fs.readFileSync(TOOL, 'utf8');
  const emitted = new Set([...source.matchAll(/verdict(?:: | = )'([a-z/]+)'/g)].map((match) => match[1]));
  assert.deepEqual(Object.keys(table).sort(), [...emitted].sort(), 'the help table lists exactly the emitted verdicts');
  assert.deepEqual(Object.keys(table).filter((verdict) => table[verdict] === 0).sort(), zero);
  assert.deepEqual(Object.keys(table).filter((verdict) => table[verdict] === 1).sort(), one);
  // run() exits 0 only on these verdicts of scope and finalize; every other subcommand success exits 0 and a refusal 1.
  assert.match(source, /payload\.verdict === 'clean' \? 0 : 1/);
  assert.match(source, /payload\.verdict === 'committed' \|\| payload\.verdict === 'empty' \|\| payload\.verdict === 'existing' \? 0 : 1/);
  for (const verdict of ['clean', 'committed', 'empty', 'existing', 'recorded', 'n/a']) assert.equal(table[verdict], 0, verdict);
  for (const verdict of ['mismatch', 'unknown', 'uncertain', 'refused']) assert.equal(table[verdict], 1, verdict);
});

test('snapshot --json reports the counts of its modified and preserved paths, and the record on disk keeps the lists', () => {
  const root = makeRepo();
  write(root, 'src/demo.js', 'module.exports = {};\n');
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'existing code']);
  const planPaths = ['openspec/changes/demo'];
  const run = makeRun(root, planPaths);
  try {
    recordBaseline(null, root, run, planPaths);
    write(root, 'src/demo.js', 'module.exports = { changed: true };\n');
    write(root, 'src/new.js', 'module.exports = 1;\n');
    const json = tool(['snapshot', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(json.payload.verdict, 'recorded');
    assert.equal(json.payload.modified, undefined, 'the list is not in the reply');
    assert.equal(json.payload.modified_count, 2);
    assert.equal(json.payload.preserved, undefined);
    assert.equal(json.payload.preserved_count, 0);
    assert.match(json.payload.snapshot, /^[0-9a-f]{16}$/);
    const record = JSON.parse(fs.readFileSync(path.join(run, 'plan-git-snapshot.json'), 'utf8'));
    assert.deepEqual(Object.keys(record.entries).sort(), ['src/demo.js', 'src/new.js']);
    const text = tool(['snapshot', '--run-dir', run, '--cwd', root], REPO_ROOT);
    assert.equal(text.payload, null, 'the text reply is not JSON');
    assert.match(text.stdout, /2 modified path\(s\)/);
  } finally {
    fs.rmSync(run, { recursive: true, force: true });
  }
});

test('snapshot then scope around a plan RED intervention attributes listed edits and returns an unlisted existing-test edit', () => {
  const root = makeRepo();
  write(root, 'test/existing.test.js', 'test("old");\n');
  write(root, 'test/other.test.js', 'test("other");\n');
  write(root, 'src/demo.js', 'module.exports = {};\n');
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'existing code and tests']);
  const planPaths = ['openspec/changes/demo'];
  const run = makeRun(root, planPaths);
  try {
    const { table } = helpVerdicts();
    recordBaseline(null, root, run, planPaths);
    const snapshot = tool(['snapshot', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(snapshot.status, table.recorded);
    assert.equal(snapshot.payload.verdict, 'recorded');

    // The RED edits an existing test it lists in modified_tests, adds a test and a stub,
    // and also edits an existing test it does not list.
    write(root, 'test/existing.test.js', 'test("old, changed signature");\n');
    write(root, 'test/new.test.js', 'test("new scenario");\n');
    write(root, 'src/demo.js', 'module.exports = { stub() { throw new Error("not implemented"); } };\n');
    write(root, 'test/other.test.js', 'test("other, unlisted edit");\n');
    const changed = ['src/demo.js', 'test/existing.test.js', 'test/new.test.js', 'test/other.test.js'];
    const claims = claimsFile(run, changed);
    const allowed = ['--test', 'src/demo.js', '--test', 'test/new.test.js', '--test', 'test/existing.test.js'];
    const base = ['scope', '--run-dir', run, '--snapshot', snapshot.payload.snapshot, '--paths-file', path.join(run, 'plan-paths.txt'), ...allowed, '--changes-file', claims, '--json', '--cwd', root];

    const result = tool(base, REPO_ROOT);
    assert.equal(result.payload.verdict, 'mismatch');
    assert.equal(result.status, table.mismatch);
    assert.equal(result.payload.attribution, 'reported');
    assert.deepEqual(result.payload.in_scope, ['src/demo.js', 'test/existing.test.js', 'test/new.test.js']);
    assert.deepEqual(result.payload.out_of_scope, ['test/other.test.js']);
    assert.deepEqual(result.payload.unknown, []);
    assert.deepEqual(result.payload.protected, []);

    // Once the RED undoes the unlisted edit, the same call is clean.
    write(root, 'test/other.test.js', 'test("other");\n');
    const undone = claimsFile(run, changed.filter((file) => file !== 'test/other.test.js'));
    const clean = tool([...base.slice(0, base.indexOf('--changes-file')), '--changes-file', undone, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(clean.payload.verdict, 'clean');
    assert.equal(clean.status, table.clean);
  } finally {
    cleanup(root, run);
  }
});

test('scope takes the claims from an accepted report with --changes-report and refuses an invalid or wrong-command report', () => {
  const root = makeRepo();
  write(root, 'test/existing.test.js', 'test("old");\n');
  write(root, 'src/demo.js', 'module.exports = {};\n');
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'existing code and tests']);
  const planPaths = ['openspec/changes/demo'];
  const run = makeRun(root, planPaths);
  try {
    recordBaseline(null, root, run, planPaths);
    const snapshot = tool(['snapshot', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    write(root, 'test/existing.test.js', 'test("old, changed");\n');
    write(root, 'src/demo.js', 'module.exports = { stub() {} };\n');
    const allowed = ['--test', 'src/demo.js', '--test', 'test/existing.test.js'];
    const base = ['scope', '--run-dir', run, '--snapshot', snapshot.payload.snapshot, '--paths-file', path.join(run, 'plan-paths.txt'), ...allowed, '--json', '--cwd', root];

    const report = path.join(run, 'implement-1.json');
    fs.writeFileSync(report, JSON.stringify({ status: 'completed', summary: 'Stub and test edit.', changed_files: ['src/demo.js', 'test/existing.test.js'], test_command: 'node --test', notes: 'None.' }));
    const fromReport = tool([...base, '--changes-report', report, '--report-command', 'implement'], REPO_ROOT);
    assert.equal(fromReport.payload.verdict, 'clean');
    assert.deepEqual(fromReport.payload.in_scope, ['src/demo.js', 'test/existing.test.js']);

    const missingCommand = tool([...base, '--changes-report', report], REPO_ROOT);
    assert.notEqual(missingCommand.status, 0);

    const wrongCommand = tool([...base, '--changes-report', report, '--report-command', 'review'], REPO_ROOT);
    assert.notEqual(wrongCommand.status, 0);

    const broken = path.join(run, 'implement-2.json');
    const check = () => tool([...base, '--changes-report', broken, '--report-command', 'implement'], REPO_ROOT);
    assert.notEqual(check().status, 0);
    fs.writeFileSync(broken, JSON.stringify({ event: 'progress', step_ids: ['first'], changed_files: [] }));
    assert.notEqual(check().status, 0);
    for (const entry of ['', '/', './']) {
      fs.writeFileSync(broken, JSON.stringify({ status: 'failed', summary: 'Stopped.', changed_files: [entry] }));
      assert.match(check().stderr, /empty path/);
    }
    fs.writeFileSync(broken, JSON.stringify({ status: 'failed', summary: 'Stopped.', changed_files: [] }));
    assert.deepEqual(check().payload.unreported, ['src/demo.js', 'test/existing.test.js']);
    fs.writeFileSync(broken, JSON.stringify({ status: 'completed', summary: 'x', changed_files: [], bogus: 1 }));
    const invalid = tool([...base, '--changes-report', broken, '--report-command', 'implement'], REPO_ROOT);
    assert.notEqual(invalid.status, 0);
  } finally {
    cleanup(root, run);
  }
});

test('a wrong invocation exits 2 with the usage block, and an example without its run directory is refused', () => {
  const missing = tool(['baseline', '--paths-file', '/tmp/plan-paths.txt'], REPO_ROOT);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /--run-dir/);
  const unknown = tool(['baseline', '--run-dir', '/tmp/x', '--nope', '1'], REPO_ROOT);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /unknown flag: --nope/);
});

test('baseline records and protects every dirty path of the worktree, not only the plan paths', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    write(root, 'GLOSSARY.md', 'edited before the run\n');
    write(root, 'notes.txt', 'notes, edited before the run\n');
    const first = recordBaseline(null, root, run, ['openspec/changes/demo']);
    assert.deepEqual(first.plan_paths, ['openspec/changes/demo']);
    assert.deepEqual(first.dirty, ['GLOSSARY.md', 'notes.txt']);
    assert.deepEqual(first.protected, ['GLOSSARY.md', 'notes.txt'], 'a dirty path outside the plan paths is protected too');

    const record = JSON.parse(fs.readFileSync(path.join(run, planGit.BASELINE_FILE), 'utf8'));
    assert.equal(record.base, git(root, ['rev-parse', 'HEAD']).trim());
    assert.equal(record.entries['GLOSSARY.md'].hash.length, 64);
    assert.match(record.staged['GLOSSARY.md'], /^[0-9a-f]{40}$|^[0-9a-f]{64}$/, 'the staged blob of a dirty path is recorded');

    const bytes = fs.readFileSync(path.join(run, planGit.BASELINE_FILE));
    const second = tool(['baseline', '--run-dir', run, '--paths-file', path.join(run, 'plan-paths.txt'), '--json', '--cwd', root], REPO_ROOT);
    assert.equal(second.status, 0);
    assert.equal(second.payload.verdict, 'existing');
    assert.deepEqual(second.payload.protected, ['GLOSSARY.md', 'notes.txt']);
    assert.deepEqual(fs.readFileSync(path.join(run, planGit.BASELINE_FILE)), bytes, 'a second call rewrites nothing');
  } finally {
    cleanup(root, run);
  }
});

test('baseline needs a plan path and keeps a legacy baseline-dirty.txt protected', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    const none = tool(['baseline', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(none.status, 2);
    assert.match(none.stderr, /at least one plan path/);

    fs.writeFileSync(path.join(run, planGit.LEGACY_DIRTY_FILE), ' M notes.txt\n', { mode: 0o600 });
    const payload = recordBaseline(null, root, run, ['openspec/changes/demo']);
    assert.ok(payload.protected.includes('notes.txt'), 'the legacy baseline stays protected on a recovered run');
  } finally {
    cleanup(root, run);
  }
});

test('baseline protects a path that becomes a candidate only later, when RED names a new test', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    write(root, 'test/late.test.js', 'test("the user already had this file");\n');
    recordBaseline(null, root, run, ['openspec/changes/demo']);

    write(root, 'openspec/changes/demo/proposal.md', 'proposal, revised\n');
    const result = tool(['checkpoint', '--run-dir', run, '--test', 'test/late.test.js', '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.payload.verdict, 'committed');
    assert.deepEqual(result.payload.skipped.protected, ['test/late.test.js'], 'a path dirty before the run stays protected when it becomes a candidate');
    assert.deepEqual(result.payload.paths, ['openspec/changes/demo/proposal.md']);
  } finally {
    cleanup(root, run);
  }
});

test('checkpoint commits the eligible plan paths and an untracked eligible test, skipping protected and ignored paths', () => {
  const root = makeRepo();
  const planPaths = ['openspec/changes/demo', 'GLOSSARY.md'];
  const tests = ['test/demo.test.js'];
  const run = makeRun(root, planPaths, tests);
  try {
    write(root, 'GLOSSARY.md', 'user edit before the run\n');
    recordBaseline(null, root, run, planPaths);

    const base = git(root, ['rev-parse', 'HEAD']).trim();
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, revised\n');
    write(root, 'openspec/changes/demo/ignored.log', 'not eligible\n');
    write(root, 'test/demo.test.js', 'test("demo");\n');
    write(root, 'GLOSSARY.md', 'user edit before the run\nexpert edit\n');

    const result = tool(['checkpoint', '--run-dir', run, '--paths-file', path.join(run, 'plan-paths.txt'), '--tests-file', path.join(run, 'plan-tests.txt'), '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.payload.verdict, 'committed');
    assert.equal(result.payload.message, TEMPORARY_MESSAGE);
    assert.equal(result.payload.parent, base);
    assert.deepEqual(result.payload.paths, ['openspec/changes/demo/proposal.md', 'test/demo.test.js']);
    assert.deepEqual(result.payload.skipped.protected, ['GLOSSARY.md']);
    assert.deepEqual(result.payload.skipped.ignored, ['openspec/changes/demo/ignored.log']);
    assert.equal(result.payload.index_synced, true);

    const committed = git(root, ['show', '--name-only', '--format=', 'HEAD']).trim().split('\n').sort();
    assert.deepEqual(committed, ['openspec/changes/demo/proposal.md', 'test/demo.test.js'], 'the commit carries exactly the reported paths');
    assert.equal(result.payload.checkpoint, git(root, ['rev-parse', 'HEAD']).trim());
    assert.equal(git(root, ['rev-parse', 'HEAD^']).trim(), base);
    const provenance = JSON.parse(fs.readFileSync(path.join(run, planGit.CHECKPOINTS_FILE), 'utf8'));
    assert.deepEqual(provenance.checkpoints.map((entry) => entry.commit), [result.payload.checkpoint]);
    assert.deepEqual(provenance.checkpoints[0].paths, result.payload.paths);
    assert.match(provenance.checkpoints[0].tree, /^[0-9a-f]{40}$|^[0-9a-f]{64}$/);
    assert.equal(status(root), ' M GLOSSARY.md\n', 'only the protected path is still reported');

    const again = tool(['checkpoint', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(again.status, 0);
    assert.equal(again.payload.verdict, 'empty');
    assert.equal(again.payload.checkpoint, result.payload.checkpoint);
    assert.equal(git(root, ['rev-parse', 'HEAD']).trim(), result.payload.checkpoint);
  } finally {
    cleanup(root, run);
  }
});

test('checkpoint makes no commit when nothing eligible is staged and keeps the base as T1', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    recordBaseline(null, root, run, ['openspec/changes/demo']);
    const head = git(root, ['rev-parse', 'HEAD']).trim();
    const result = tool(['checkpoint', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 0);
    assert.equal(result.payload.verdict, 'empty');
    assert.equal(result.payload.checkpoint, head);
    assert.equal(commitCount(root), 1);
    assert.equal(fs.existsSync(path.join(run, planGit.CHECKPOINTS_FILE)), false);
  } finally {
    cleanup(root, run);
  }
});

test('checkpoint refuses to run atop a HEAD the run does not own', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    recordBaseline(null, root, run, ['openspec/changes/demo']);
    const base = git(root, ['rev-parse', 'HEAD']).trim();
    write(root, 'notes.txt', 'notes, unowned commit\n');
    git(root, ['add', 'notes.txt']);
    git(root, ['commit', '-q', '-m', 'chore: unrelated']);
    const foreign = git(root, ['rev-parse', 'HEAD']).trim();
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, revised\n');

    const result = tool(['checkpoint', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 1);
    assert.equal(result.payload.verdict, 'refused');
    assert.equal(result.payload.reason, 'head-moved');
    assert.equal(result.payload.head, foreign);
    assert.equal(result.payload.expected, base);
    assert.deepEqual(result.payload.unproven.map((item) => item.subject), ['chore: unrelated']);
    assert.equal(git(root, ['rev-parse', 'HEAD']).trim(), foreign, 'nothing was committed');
    assert.equal(commitCount(root), 2);
    assert.equal(fs.existsSync(path.join(run, planGit.CHECKPOINTS_FILE)), false);
  } finally {
    cleanup(root, run);
  }
});

test('checkpoint refuses a candidate whose staged bytes a commit would drop, and keeps them staged', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo', 'GLOSSARY.md']);
  try {
    recordBaseline(null, root, run, ['openspec/changes/demo', 'GLOSSARY.md']);
    const base = git(root, ['rev-parse', 'HEAD']).trim();
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, revised\n');
    write(root, 'GLOSSARY.md', 'staged bytes\n');
    git(root, ['add', 'GLOSSARY.md']);
    write(root, 'GLOSSARY.md', 'worktree bytes\n');

    const result = tool(['checkpoint', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 1);
    assert.equal(result.payload.verdict, 'refused');
    assert.equal(result.payload.reason, 'staged-conflict');
    assert.deepEqual(result.payload.staged_conflict, ['GLOSSARY.md']);
    assert.equal(git(root, ['rev-parse', 'HEAD']).trim(), base);
    assert.equal(git(root, ['show', ':GLOSSARY.md']), 'staged bytes\n', 'the staged bytes are untouched');
    assert.equal(fs.readFileSync(path.join(root, 'GLOSSARY.md'), 'utf8'), 'worktree bytes\n');
  } finally {
    cleanup(root, run);
  }
});

test('a rejected hook leaves HEAD and the index unchanged on the checkpoint and the direct finalize path', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    recordBaseline(null, root, run, ['openspec/changes/demo']);
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, a hook rejects it\n');
    const head = git(root, ['rev-parse', 'HEAD']).trim();
    const index = git(root, ['ls-files', '--stage', '-z']);
    const tree = status(root);
    fs.writeFileSync(path.join(root, '.git', 'hooks', 'pre-commit'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });

    const checkpoint = tool(['checkpoint', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(checkpoint.status, 1);
    assert.equal(checkpoint.payload.verdict, 'refused');
    assert.equal(checkpoint.payload.reason, 'commit-failed');
    assert.equal(git(root, ['rev-parse', 'HEAD']).trim(), head);
    assert.equal(git(root, ['ls-files', '--stage', '-z']), index, 'the real index is untouched');
    assert.equal(status(root), tree);
    assert.equal(fs.existsSync(path.join(run, planGit.CHECKPOINTS_FILE)), false);
    assert.equal(fs.existsSync(path.join(run, planGit.PENDING_FILE)), false);

    const final = tool(['finalize', '--run-dir', run, '--message', BASE_MESSAGE, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(final.status, 1);
    assert.equal(final.payload.reason, 'commit-failed');
    assert.equal(git(root, ['rev-parse', 'HEAD']).trim(), head);
    assert.equal(git(root, ['ls-files', '--stage', '-z']), index);
    assert.equal(status(root), tree);
    assert.equal(fs.existsSync(path.join(run, planGit.FINAL_FILE)), false);
    assert.equal(fs.existsSync(path.join(run, planGit.PENDING_FILE)), false);
    assert.equal(commitCount(root), 1);
  } finally {
    cleanup(root, run);
  }
});

test('scope separates the attributable delta from a claimed out-of-scope change and a protected path', () => {
  const root = makeRepo();
  const planPaths = ['openspec/changes/demo'];
  const run = makeRun(root, planPaths, ['test/demo.test.js']);
  try {
    fs.writeFileSync(path.join(run, planGit.LEGACY_DIRTY_FILE), ' M notes.txt\n', { mode: 0o600 });
    recordBaseline(null, root, run, planPaths);
    write(root, 'notes.txt', 'notes, user edit before the run\n');

    const snapshot = tool(['snapshot', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(snapshot.status, 0, snapshot.stderr);
    assert.equal(snapshot.payload.verdict, 'recorded');
    assert.match(snapshot.payload.snapshot, planGit.TOKEN_RE);

    write(root, 'openspec/changes/demo/proposal.md', 'proposal, expert edit\n');
    write(root, 'test/demo.test.js', 'test("new");\n');
    write(root, 'stray.txt', 'foreign\n');
    write(root, 'notes.txt', 'notes, user edit before the run\nedited again\n');

    const claims = claimsFile(run, ['openspec/changes/demo/proposal.md', 'test/demo.test.js', 'stray.txt']);
    const result = tool(['scope', '--run-dir', run, '--snapshot', snapshot.payload.snapshot, '--paths-file', path.join(run, 'plan-paths.txt'), '--tests-file', path.join(run, 'plan-tests.txt'), '--changes-file', claims, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 1);
    assert.equal(result.payload.verdict, 'mismatch');
    assert.equal(result.payload.attribution, 'reported');
    assert.deepEqual(result.payload.changed, ['notes.txt', 'openspec/changes/demo/proposal.md', 'stray.txt', 'test/demo.test.js']);
    assert.deepEqual(result.payload.in_scope, ['openspec/changes/demo/proposal.md', 'test/demo.test.js']);
    assert.deepEqual(result.payload.out_of_scope, ['stray.txt']);
    assert.deepEqual(result.payload.protected, ['notes.txt']);
    assert.deepEqual(result.payload.unknown, []);
    assert.deepEqual(result.payload.unreported, []);
    assert.deepEqual(result.payload.unverified, []);

    const text = tool(['scope', '--run-dir', run, '--snapshot', snapshot.payload.snapshot, '--paths-file', path.join(run, 'plan-paths.txt'), '--tests-file', path.join(run, 'plan-tests.txt'), '--changes-file', claims, '--cwd', root], REPO_ROOT);
    assert.equal(text.status, 1);
    assert.match(text.stdout, /mismatch: 2 in scope, 1 out of scope, 0 unknown, 1 protected\./);
    assert.match(text.stdout, /out-of-scope stray\.txt/);
    assert.match(text.stdout, /protected notes\.txt/);
  } finally {
    cleanup(root, run);
  }
});

test('scope stops on a change no claim and no eligible path explains, and orders no undo', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    recordBaseline(null, root, run, ['openspec/changes/demo']);
    const snapshot = tool(['snapshot', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT).payload;
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, expert edit\n');
    write(root, 'stray.txt', 'concurrent work\n');

    const claims = claimsFile(run, ['openspec/changes/demo/proposal.md']);
    const result = tool(['scope', '--run-dir', run, '--snapshot', snapshot.snapshot, '--changes-file', claims, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 1);
    assert.equal(result.payload.verdict, 'unknown');
    assert.deepEqual(result.payload.in_scope, ['openspec/changes/demo/proposal.md']);
    assert.deepEqual(result.payload.out_of_scope, [], 'an unclaimed change is never routed back as the expert\'s to undo');
    assert.deepEqual(result.payload.unknown, ['stray.txt']);
    assert.deepEqual(result.payload.unreported, ['stray.txt']);

    const text = tool(['scope', '--run-dir', run, '--snapshot', snapshot.snapshot, '--changes-file', claims, '--cwd', root], REPO_ROOT);
    assert.match(text.stdout, /unknown: 1 in scope, 0 out of scope, 1 unknown, 0 protected\./);
    assert.match(text.stdout, /unknown stray\.txt/);
    assert.match(text.stdout, /unreported stray\.txt/);
  } finally {
    cleanup(root, run);
  }
});

test('scope without a worker claim classifies the delta and asserts nothing about a report', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    recordBaseline(null, root, run, ['openspec/changes/demo']);
    const snapshot = tool(['snapshot', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT).payload;
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, expert edit\n');
    write(root, 'stray.txt', 'concurrent work\n');

    const result = tool(['scope', '--run-dir', run, '--snapshot', snapshot.snapshot, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 1);
    assert.equal(result.payload.attribution, 'absent');
    assert.equal(result.payload.verdict, 'unknown');
    assert.deepEqual(result.payload.claimed, []);
    assert.deepEqual(result.payload.unknown, ['stray.txt']);
    assert.deepEqual(result.payload.unreported, [], 'no report was given, so no claim is checked');
    assert.deepEqual(result.payload.unverified, []);
  } finally {
    cleanup(root, run);
  }
});

test('scope checks a missing report: an empty claim makes every in-scope change unreported and an unmatched claim unverified', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    recordBaseline(null, root, run, ['openspec/changes/demo']);
    const snapshot = tool(['snapshot', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT).payload;
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, expert edit\n');

    const empty = claimsFile(run, []);
    const missing = tool(['scope', '--run-dir', run, '--snapshot', snapshot.snapshot, '--changes-file', empty, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(missing.status, 1);
    assert.equal(missing.payload.verdict, 'mismatch');
    assert.equal(missing.payload.attribution, 'reported');
    assert.deepEqual(missing.payload.unreported, ['openspec/changes/demo/proposal.md']);
    assert.deepEqual(missing.payload.in_scope, ['openspec/changes/demo/proposal.md']);

    const wrong = claimsFile(run, ['openspec/changes/demo/tasks.md']);
    const claimed = tool(['scope', '--run-dir', run, '--snapshot', snapshot.snapshot, '--changes-file', wrong, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(claimed.status, 1);
    assert.deepEqual(claimed.payload.claimed, ['openspec/changes/demo/tasks.md']);
    assert.deepEqual(claimed.payload.unverified, ['openspec/changes/demo/tasks.md']);
    assert.deepEqual(claimed.payload.unreported, ['openspec/changes/demo/proposal.md']);

    const absent = tool(['scope', '--run-dir', run, '--snapshot', snapshot.snapshot, '--changes-file', path.join(run, 'no-such-report.txt'), '--json', '--cwd', root], REPO_ROOT);
    assert.equal(absent.status, 2, 'a named claim file that cannot be read is an error, not an absent claim');
    assert.match(absent.stderr, /--changes-file not found/);
  } finally {
    cleanup(root, run);
  }
});

test('scope reports clean when the intervention changed nothing, and refuses a stale or missing snapshot', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    recordBaseline(null, root, run, ['openspec/changes/demo']);
    const first = tool(['snapshot', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT).payload;
    const clean = tool(['scope', '--run-dir', run, '--snapshot', first.snapshot, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(clean.status, 0);
    assert.equal(clean.payload.verdict, 'clean');
    assert.deepEqual(clean.payload.out_of_scope, []);

    write(root, 'openspec/changes/demo/proposal.md', 'changed between snapshots\n');
    const second = tool(['snapshot', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT).payload;
    assert.notEqual(second.snapshot, first.snapshot);
    const stale = tool(['scope', '--run-dir', run, '--snapshot', first.snapshot, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(stale.status, 1);
    assert.equal(stale.payload.verdict, 'refused');
    assert.equal(stale.payload.reason, 'snapshot-stale');

    fs.rmSync(path.join(run, planGit.SNAPSHOT_FILE));
    const missing = tool(['scope', '--run-dir', run, '--snapshot', second.snapshot, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(missing.status, 1);
    assert.equal(missing.payload.reason, 'snapshot-missing');
  } finally {
    cleanup(root, run);
  }
});

test('scope protects a plan path that was dirty before the run and never attributes it to the expert', () => {
  const root = makeRepo();
  const planPaths = ['openspec/changes/demo', 'GLOSSARY.md'];
  const run = makeRun(root, planPaths);
  try {
    write(root, 'GLOSSARY.md', 'user edit before the run\n');
    recordBaseline(null, root, run, planPaths);
    const snapshot = tool(['snapshot', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT).payload;
    write(root, 'GLOSSARY.md', 'user edit before the run\nedited during the pass\n');
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, expert edit\n');

    const claims = claimsFile(run, ['openspec/changes/demo/proposal.md']);
    const result = tool(['scope', '--run-dir', run, '--snapshot', snapshot.snapshot, '--paths-file', path.join(run, 'plan-paths.txt'), '--changes-file', claims, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 0);
    assert.equal(result.payload.verdict, 'clean');
    assert.deepEqual(result.payload.in_scope, ['openspec/changes/demo/proposal.md']);
    assert.deepEqual(result.payload.protected, ['GLOSSARY.md']);
    assert.deepEqual(result.payload.out_of_scope, []);
  } finally {
    cleanup(root, run);
  }
});

test('finalize commits directly with no temporary commit and no reset, preserving foreign work', () => {
  const root = makeRepo();
  const planPaths = ['openspec/changes/demo', 'GLOSSARY.md'];
  const run = makeRun(root, planPaths, ['test/demo.test.js']);
  try {
    write(root, 'GLOSSARY.md', 'user edit before the run\n');
    recordBaseline(null, root, run, planPaths);
    const base = git(root, ['rev-parse', 'HEAD']).trim();

    write(root, 'openspec/changes/demo/proposal.md', 'proposal, revised\n');
    write(root, 'test/demo.test.js', 'test("new");\n');
    write(root, 'notes.txt', 'notes, user staged\n');
    git(root, ['add', 'notes.txt']);
    write(root, 'GLOSSARY.md', 'user edit before the run\nexpert edit\n');
    write(root, 'stray.txt', 'unrelated untracked\n');

    const args = ['finalize', '--run-dir', run, '--message', BASE_MESSAGE, '--paths-file', path.join(run, 'plan-paths.txt'), '--tests-file', path.join(run, 'plan-tests.txt'), '--json', '--cwd', root];
    const result = tool(args, REPO_ROOT);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.payload.verdict, 'committed');
    assert.deepEqual(result.payload.squashed, []);
    assert.equal(result.payload.parent, base);
    assert.deepEqual(result.payload.skipped.protected, ['GLOSSARY.md']);
    assert.equal(result.payload.staged_outside.join(' '), 'notes.txt');

    const committed = git(root, ['show', '--name-only', '--format=', result.payload.commit]).trim().split('\n').sort();
    assert.deepEqual(committed, ['openspec/changes/demo/proposal.md', 'test/demo.test.js']);
    assert.equal(result.payload.commit, git(root, ['rev-parse', 'HEAD']).trim());
    assert.equal(git(root, ['rev-parse', 'HEAD^']).trim(), base, 'the final commit sits on the recorded base');
    assert.equal(git(root, ['diff', '--cached', '--name-only']).trim(), 'notes.txt', 'unrelated staged work stays staged');
    assert.equal(fs.readFileSync(path.join(root, 'stray.txt'), 'utf8'), 'unrelated untracked\n');
    assert.equal(fs.readFileSync(path.join(root, 'GLOSSARY.md'), 'utf8'), 'user edit before the run\nexpert edit\n');

    const again = tool(args, REPO_ROOT);
    assert.equal(again.status, 0, again.stderr);
    assert.equal(again.payload.verdict, 'existing');
    assert.equal(again.payload.commit, result.payload.commit);
    assert.equal(commitCount(root), 2, 'a repeated call makes no second commit');

    const record = JSON.parse(fs.readFileSync(path.join(run, planGit.FINAL_FILE), 'utf8'));
    assert.equal(record.commit, result.payload.commit);
    assert.equal(record.index_synced, true);
    assert.deepEqual(record.paths, result.payload.paths);
    assert.equal(fs.existsSync(path.join(run, planGit.PENDING_FILE)), false);
  } finally {
    cleanup(root, run);
  }
});

test('finalize consolidates proven temporary commits onto the base and keeps new eligible tests', () => {
  const root = makeRepo();
  const planPaths = ['openspec/changes/demo'];
  const run = makeRun(root, planPaths, ['test/expert.test.js']);
  try {
    recordBaseline(null, root, run, planPaths);
    const base = git(root, ['rev-parse', 'HEAD']).trim();
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, revised\n');
    write(root, 'test/red.test.js', 'test("red");\n');
    fs.appendFileSync(path.join(run, 'plan-tests.txt'), 'test/red.test.js\n');
    const checkpoint = tool(['checkpoint', '--run-dir', run, '--paths-file', path.join(run, 'plan-paths.txt'), '--tests-file', path.join(run, 'plan-tests.txt'), '--json', '--cwd', root], REPO_ROOT);
    assert.equal(checkpoint.payload.verdict, 'committed');
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, expert corrected\n');
    write(root, 'test/expert.test.js', 'test("expert");\n');

    const result = tool(['finalize', '--run-dir', run, '--message', BASE_MESSAGE, '--paths-file', path.join(run, 'plan-paths.txt'), '--tests-file', path.join(run, 'plan-tests.txt'), '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.payload.verdict, 'committed');
    assert.deepEqual(result.payload.squashed, [checkpoint.payload.checkpoint]);
    assert.equal(result.payload.parent, base);

    assert.equal(commitCount(root), 2, 'one base commit and one final commit');
    assert.equal(git(root, ['rev-parse', 'HEAD^']).trim(), base);
    assert.equal(git(root, ['rev-parse', 'HEAD']).trim(), result.payload.commit);
    const committed = git(root, ['show', '--name-only', '--format=', 'HEAD']).trim().split('\n').sort();
    assert.deepEqual(committed, ['openspec/changes/demo/proposal.md', 'test/expert.test.js', 'test/red.test.js']);
    assert.equal(git(root, ['remote']).trim(), '', 'no remote is used');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(run, planGit.CHECKPOINTS_FILE), 'utf8')).checkpoints, []);
  } finally {
    cleanup(root, run);
  }
});

test('a hook rejection during consolidation leaves the owned checkpoint, working tree and index intact', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    recordBaseline(null, root, run, ['openspec/changes/demo']);
    const file = 'openspec/changes/demo/proposal.md';
    write(root, file, 'temporary proposal\n');
    const args = ['--run-dir', run, '--json', '--cwd', root];
    const checkpoint = tool(['checkpoint', ...args], REPO_ROOT);
    assert.equal(checkpoint.payload.verdict, 'committed');
    write(root, file, 'final proposal\n');
    const index = fs.readFileSync(path.join(root, '.git', 'index'));
    fs.writeFileSync(path.join(root, '.git', 'hooks', 'pre-commit'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    const result = tool(['finalize', '--message', BASE_MESSAGE, ...args], REPO_ROOT);
    assert.equal(result.payload.reason, 'commit-failed');
    assert.equal(git(root, ['rev-parse', 'HEAD']).trim(), checkpoint.payload.checkpoint);
    assert.deepEqual(fs.readFileSync(path.join(root, '.git', 'index')), index);
    assert.equal(fs.readFileSync(path.join(root, file), 'utf8'), 'final proposal\n');
  } finally { cleanup(root, run); }
});

test('finalize squashes temporary commits from an interrupted run onto one final commit', () => {
  const root = makeRepo();
  const planPaths = ['openspec/changes/demo'];
  const run = makeRun(root, planPaths);
  try {
    recordBaseline(null, root, run, planPaths);
    const base = git(root, ['rev-parse', 'HEAD']).trim();
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, first invocation\n');
    const first = tool(['checkpoint', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(first.payload.verdict, 'committed');
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, resumed invocation\n');
    write(root, 'openspec/changes/demo/tasks.md', 'tasks, resumed\n');
    const second = tool(['checkpoint', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(second.payload.verdict, 'committed');
    assert.equal(second.payload.parent, first.payload.checkpoint);

    const result = tool(['finalize', '--run-dir', run, '--message', BASE_MESSAGE, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.payload.verdict, 'committed');
    assert.deepEqual(result.payload.squashed, [first.payload.checkpoint, second.payload.checkpoint]);
    assert.equal(commitCount(root), 2);
    assert.equal(git(root, ['rev-parse', 'HEAD^']).trim(), base);
    const committed = git(root, ['show', '--name-only', '--format=', 'HEAD']).trim().split('\n').sort();
    assert.deepEqual(committed, ['openspec/changes/demo/proposal.md', 'openspec/changes/demo/tasks.md']);
  } finally {
    cleanup(root, run);
  }
});

test('finalize cannot commit a working edit made after the verification snapshot', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  const args = ['--run-dir', run, '--json', '--cwd', root];
  try {
    recordBaseline(null, root, run, ['openspec/changes/demo']);
    const file = 'openspec/changes/demo/proposal.md';
    write(root, file, 'verified proposal\n');
    const { snapshot } = tool(['snapshot', ...args], REPO_ROOT).payload;
    write(root, file, 'changed after verification\n');
    const result = tool(['finalize', '--message', BASE_MESSAGE, '--snapshot', snapshot, ...args], REPO_ROOT);
    assert.equal(result.status, 1);
    assert.equal(result.payload.reason, 'verified-tree-changed');
    assert.deepEqual(result.payload.changed, [file]);
    assert.equal(commitCount(root), 1);
    assert.equal(fs.readFileSync(path.join(root, file), 'utf8'), 'changed after verification\n');
  } finally { cleanup(root, run); }
});

test('finalize keeps unrelated staged work instead of resetting it away', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    recordBaseline(null, root, run, ['openspec/changes/demo']);
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, revised\n');
    const checkpoint = tool(['checkpoint', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(checkpoint.payload.verdict, 'committed');
    write(root, 'notes.txt', 'notes, user staged\n');
    git(root, ['add', 'notes.txt']);

    const result = tool(['finalize', '--run-dir', run, '--message', BASE_MESSAGE, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.payload.verdict, 'committed');
    assert.deepEqual(result.payload.staged_outside, ['notes.txt']);
    const committed = git(root, ['show', '--name-only', '--format=', 'HEAD']).trim().split('\n').sort();
    assert.deepEqual(committed, ['openspec/changes/demo/proposal.md'], 'the final commit carries no foreign path');
    assert.equal(git(root, ['diff', '--cached', '--name-only']).trim(), 'notes.txt', 'the unrelated staged bytes stay staged');
  } finally {
    cleanup(root, run);
  }
});

test('finalize refuses an unowned commit above the base and a tampered provenance record', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    recordBaseline(null, root, run, ['openspec/changes/demo']);
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, revised\n');
    const checkpoint = tool(['checkpoint', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(checkpoint.payload.verdict, 'committed');

    write(root, 'notes.txt', 'notes, unowned commit\n');
    git(root, ['add', 'notes.txt']);
    git(root, ['commit', '-q', '-m', 'chore: unrelated']);
    const moved = tool(['finalize', '--run-dir', run, '--message', BASE_MESSAGE, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(moved.status, 1);
    assert.equal(moved.payload.reason, 'head-moved');
    assert.equal(moved.payload.expected, checkpoint.payload.checkpoint);
    assert.ok(moved.payload.unproven.some((item) => item.subject === 'chore: unrelated'));
    assert.equal(commitCount(root), 3);

    git(root, ['reset', '--soft', 'HEAD^']);
    const recordPath = path.join(run, planGit.CHECKPOINTS_FILE);
    const record = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    record.checkpoints[0].paths = ['openspec/changes/demo/tasks.md'];
    fs.writeFileSync(recordPath, `${JSON.stringify(record)}\n`);
    const tampered = tool(['finalize', '--run-dir', run, '--message', BASE_MESSAGE, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(tampered.status, 1);
    assert.equal(tampered.payload.reason, 'provenance');
    assert.equal(tampered.payload.detail, 'commit paths differ from the recorded paths');
    assert.deepEqual(tampered.payload.actual, ['openspec/changes/demo/proposal.md']);
    assert.equal(git(root, ['rev-parse', 'HEAD']).trim(), checkpoint.payload.checkpoint);
  } finally {
    cleanup(root, run);
  }
});

test('finalize never adopts a legacy temporary commit by its message', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    recordBaseline(null, root, run, ['openspec/changes/demo']);
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, made before this tool\n');
    git(root, ['add', 'openspec/changes/demo/proposal.md']);
    git(root, ['commit', '-q', '-m', TEMPORARY_MESSAGE]);

    const result = tool(['finalize', '--run-dir', run, '--message', BASE_MESSAGE, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 1);
    assert.equal(result.payload.reason, 'head-moved');
    assert.deepEqual(result.payload.unproven.map((item) => item.subject), [TEMPORARY_MESSAGE]);
    assert.equal(commitCount(root), 2);
  } finally {
    cleanup(root, run);
  }
});

test('finalize refuses when a proven temporary commit holds a path the call no longer includes', () => {
  const root = makeRepo();
  const planPaths = ['openspec/changes/demo'];
  const run = makeRun(root, planPaths, ['test/red.test.js']);
  try {
    recordBaseline(null, root, run, planPaths);
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, revised\n');
    write(root, 'test/red.test.js', 'test("red");\n');
    const checkpoint = tool(['checkpoint', '--run-dir', run, '--paths-file', path.join(run, 'plan-paths.txt'), '--tests-file', path.join(run, 'plan-tests.txt'), '--json', '--cwd', root], REPO_ROOT);
    assert.equal(checkpoint.payload.verdict, 'committed');
    assert.ok(checkpoint.payload.paths.includes('test/red.test.js'));

    const result = tool(['finalize', '--run-dir', run, '--message', BASE_MESSAGE, '--paths-file', path.join(run, 'plan-paths.txt'), '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 1);
    assert.equal(result.payload.reason, 'provenance');
    assert.deepEqual(result.payload.path, ['test/red.test.js']);
    assert.equal(git(root, ['rev-parse', 'HEAD']).trim(), checkpoint.payload.checkpoint, 'nothing was squashed');
  } finally {
    cleanup(root, run);
  }
});

test('finalize makes no empty commit, retires an empty owned temporary chain, and refuses without a baseline', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    const noBaseline = tool(['finalize', '--run-dir', run, '--message', BASE_MESSAGE, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(noBaseline.status, 1);
    assert.equal(noBaseline.payload.reason, 'baseline-missing');

    recordBaseline(null, root, run, ['openspec/changes/demo']);
    const head = git(root, ['rev-parse', 'HEAD']).trim();
    const result = tool(['finalize', '--run-dir', run, '--message', BASE_MESSAGE, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 0);
    assert.equal(result.payload.verdict, 'empty');
    assert.equal(result.payload.reason, 'nothing to commit');
    assert.equal(git(root, ['rev-parse', 'HEAD']).trim(), head);
    assert.equal(commitCount(root), 1);

    write(root, 'openspec/changes/demo/proposal.md', 'proposal, expert edit\n');
    const checkpoint = tool(['checkpoint', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(checkpoint.payload.verdict, 'committed');
    write(root, 'openspec/changes/demo/proposal.md', 'proposal\n');
    const reverted = tool(['finalize', '--run-dir', run, '--message', BASE_MESSAGE, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(reverted.status, 0);
    assert.equal(reverted.payload.verdict, 'empty');
    assert.deepEqual(reverted.payload.squashed, [checkpoint.payload.checkpoint]);
    assert.equal(git(root, ['rev-parse', 'HEAD']).trim(), head);
    assert.equal(commitCount(root), 1);
    assert.equal(status(root), '');
  } finally {
    cleanup(root, run);
  }
});

test('finalize completes an interrupted ref move from its pending record instead of committing again', () => {
  const root = makeRepo();
  const planPaths = ['openspec/changes/demo'];
  const run = makeRun(root, planPaths);
  const indexDir = makeDir('sai-plan-git-index-');
  try {
    recordBaseline(null, root, run, planPaths);
    const base = git(root, ['rev-parse', 'HEAD']).trim();
    write(root, 'openspec/changes/demo/proposal.md', 'proposal, interrupted\n');

    const env = { GIT_INDEX_FILE: path.join(indexDir, 'index') };
    git(root, ['read-tree', base], env);
    git(root, ['add', '-A', '--', 'openspec/changes/demo/proposal.md'], env);
    const tree = git(root, ['write-tree'], env).trim();
    const commit = git(root, ['commit-tree', tree, '-p', base, '-m', BASE_MESSAGE]).trim();
    const file = 'openspec/changes/demo/proposal.md';
    const [mode, blob] = git(root, ['ls-files', '--stage', '--', file]).split(' ');
    git(root, ['update-ref', 'HEAD', commit, base]);
    fs.writeFileSync(
      path.join(run, planGit.PENDING_FILE),
      `${JSON.stringify({ version: 1, action: 'finalize', commit, parent: base, tree, message: BASE_MESSAGE, paths: [file], index_before: { [file]: `${mode} ${blob}` }, squashed: [] })}\n`,
      { mode: 0o600 },
    );

    const result = tool(['finalize', '--run-dir', run, '--message', BASE_MESSAGE, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.payload.verdict, 'committed');
    assert.equal(result.payload.recovered, true);
    assert.equal(result.payload.commit, commit);
    assert.equal(commitCount(root), 2, 'the interrupted commit is completed, not repeated');
    const record = JSON.parse(fs.readFileSync(path.join(run, planGit.FINAL_FILE), 'utf8'));
    assert.equal(record.commit, commit);
    assert.equal(record.index_synced, true);
    assert.equal(fs.existsSync(path.join(run, planGit.PENDING_FILE)), false);
    assert.equal(status(root), '', 'the committed path is synchronized in the real index');
  } finally {
    cleanup(root, run, indexDir);
  }
});

test('every sub-command reports n/a without touching a directory that is not a Git repository', () => {
  const plain = makeDir('sai-plan-git-plain-');
  const run = makeDir('sai-plan-git-run-');
  try {
    fs.writeFileSync(path.join(run, 'base.txt'), `${'0'.repeat(40)}\n`, { mode: 0o600 });
    fs.writeFileSync(path.join(run, 'worktree.txt'), `${plain}\n`, { mode: 0o600 });
    for (const args of [
      ['baseline', '--plan-path', 'openspec/changes/demo', '--json'],
      ['checkpoint', '--json'],
      ['snapshot', '--json'],
      ['scope', '--snapshot', '0f1e2d3c4b5a6978', '--json'],
      ['finalize', '--message', BASE_MESSAGE, '--json'],
    ]) {
      const result = tool([args[0], '--run-dir', run, ...args.slice(1)], REPO_ROOT);
      assert.equal(result.status, 0, `${args[0]}: ${result.stderr}`);
      assert.equal(result.payload.verdict, 'n/a');
      assert.equal(result.payload.reason, 'not-a-git-repository');
    }
    assert.deepEqual(fs.readdirSync(run).sort(), ['base.txt', 'worktree.txt']);
  } finally {
    cleanup(plain, run);
  }
});

test('scope and finalize require the run directory to belong to the given worktree', () => {
  const root = makeRepo();
  const other = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    recordBaseline(null, root, run, ['openspec/changes/demo']);
    const snapshot = tool(['snapshot', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT).payload;
    const wrong = tool(['scope', '--run-dir', run, '--snapshot', snapshot.snapshot, '--json', '--cwd', other], REPO_ROOT);
    assert.equal(wrong.status, 2);
    assert.match(wrong.stderr, /not the worktree of this Plan run/);
  } finally {
    cleanup(root, other, run);
  }
});

test('the repository is left untouched by the read-only sub-commands', () => {
  const root = makeRepo();
  const run = makeRun(root, ['openspec/changes/demo']);
  try {
    write(root, 'notes.txt', 'notes, user edit\n');
    const before = status(root);
    const head = git(root, ['rev-parse', 'HEAD']).trim();
    recordBaseline(null, root, run, ['openspec/changes/demo']);
    const snapshot = tool(['snapshot', '--run-dir', run, '--json', '--cwd', root], REPO_ROOT).payload;
    tool(['scope', '--run-dir', run, '--snapshot', snapshot.snapshot, '--json', '--cwd', root], REPO_ROOT);
    assert.equal(status(root), before);
    assert.equal(git(root, ['rev-parse', 'HEAD']).trim(), head);
  } finally {
    cleanup(root, run);
  }
});
