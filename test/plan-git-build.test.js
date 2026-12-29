'use strict';

// The Implement and Build mode of the shared Git proof tool (`plan-git.js --build-dir`):
// step and stage commits chained on the branch, per-intervention attribution, and
// the final squash bound to the verified tree. Plan's own mode is covered by
// test/plan-git.test.js.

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

function tool(args) {
  const result = spawnSync(process.execPath, [TOOL, ...args], { cwd: REPO_ROOT, encoding: 'utf8', input: '' });
  let payload = null;
  if (result.stdout.trim() && args.includes('--json')) payload = JSON.parse(result.stdout);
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

// The native real path expands Windows 8.3 short names, so the path matches what Git reports.
function makeDir(prefix) {
  return fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

function head(root) {
  return git(root, ['rev-parse', 'HEAD']).trim();
}

function commitCount(root) {
  return Number(git(root, ['rev-list', '--count', 'HEAD']).trim());
}

/** A repository with production code, a committed test and an unrelated file, and its Git identity. */
function makeRepo() {
  const root = makeDir('sai-build-git-repo-');
  git(root, ['init', '-q']);
  git(root, ['config', 'user.email', 'test@example.com']);
  git(root, ['config', 'user.name', 'test']);
  git(root, ['config', 'commit.gpgsign', 'false']);
  write(root, 'src/cart.js', 'module.exports = {};\n');
  write(root, 'test/cart.test.js', 'test("cart");\n');
  write(root, 'openspec/changes/demo/tasks.md', '- [ ] 1.1 cart\n');
  write(root, 'notes.txt', 'notes\n');
  write(root, '.gitignore', '*.log\n');
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'base']);
  return root;
}

/** The build directory of an opened run, with the dirty baseline `build-open` writes. */
function makeBuild(root) {
  const dir = makeDir('sai-build-git-dir-');
  fs.writeFileSync(path.join(dir, 'baseline-dirty.txt'), git(root, ['status', '--porcelain']), { mode: 0o600 });
  return dir;
}

function lines(dir, name, paths) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, paths.length ? `${paths.join('\n')}\n` : '', { mode: 0o600 });
  return file;
}

function baseline(root, dir, base = head(root)) {
  const result = tool(['baseline', '--build-dir', dir, '--base', base, '--json', '--cwd', root]);
  assert.equal(result.status, 0, result.stderr);
  return result.payload;
}

function checkpoint(root, dir, paths, message) {
  return tool(['checkpoint', '--build-dir', dir, '--paths-file', lines(dir, 'step-paths.txt', paths), '--message', message, '--json', '--cwd', root]);
}

function cleanup(...dirs) {
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
}

test('every help example of every caller parses and runs through the tool on a fixture', () => {
  assert.deepEqual(usage.lint(planGit.USAGE), []);
  const root = makeRepo();
  const plan = makeDir('sai-build-git-plan-');
  const build = makeBuild(root);
  const implement = makeDir('sai-build-git-implement-');
  try {
    const base = head(root);
    fs.writeFileSync(path.join(plan, 'base.txt'), `${base}\n`);
    fs.writeFileSync(path.join(plan, 'worktree.txt'), `${fs.realpathSync(root)}\n`);
    lines(plan, 'plan-paths.txt', ['openspec/changes/demo']);
    lines(plan, 'plan-tests.txt', []);
    lines(plan, 'expert-changed.txt', []);
    fs.writeFileSync(path.join(implement, 'baseline-dirty.txt'), '');
    lines(implement, 'step-paths.txt', ['src/cart.js']);
    lines(implement, 'green-surface.txt', ['src/cart.js']);
    lines(implement, 'green-changed.txt', ['src/cart.js']);
    lines(implement, 'step-tests.txt', ['test/cart.test.js']);
    lines(implement, 'restore-paths.txt', ['test/cart.test.js']);
    lines(build, 'stage-paths.txt', ['src/cart.js']);
    lines(build, 'product.txt', ['src/cart.js']);
    lines(build, 'expert-changed.txt', []);
    lines(build, 'correction-paths.txt', []);

    const substitutions = [
      ['/tmp/opencode/sai/plan-demo-AbC123', plan],
      ['/tmp/claude/sai/build-demo-Q1w2E3', build],
      ['/tmp/claude/sai/implement-demo-R4t5Y6', implement],
      ['/path/to/project', root],
      ['0123456789abcdef0123456789abcdef01234567', base],
    ];
    const order = ['baseline', 'snapshot', 'scope', 'restore', 'checkpoint', 'finalize'];
    let token = null;
    for (const name of order) {
      for (const example of planGit.USAGE.subcommands[name].examples) {
        const argv = usage.exampleArguments(example);
        assert.equal(usage.check(planGit.USAGE, argv), null, example);
        const isBuild = argv.includes('--build-dir');
        let args = argv.map((value) => substitutions.reduce((text, [from, to]) => text.split(from).join(to), value));
        if (token && name !== 'snapshot') args = args.map((value) => (value === '0f1e2d3c4b5a6978' ? token : value));
        if (name === 'checkpoint' && isBuild) write(root, 'src/cart.js', `module.exports = { step: ${Math.random()} };\n`);
        const result = tool(args);
        assert.notEqual(result.status, 2, `${example}\n${result.stderr}`);
        assert.ok(result.payload && result.payload.verdict, example);
        if (name === 'snapshot' && isBuild) token = result.payload.snapshot;
        if (name === 'finalize' && isBuild) assert.equal(result.payload.verdict, 'refused', 'the example snapshot predates the example commits');
      }
    }
  } finally {
    cleanup(root, plan, build, implement);
  }
});

test('step commits chain on the branch with their own messages, and user-staged work survives them and the squash', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    const base = head(root);
    assert.equal(baseline(root, dir).verdict, 'recorded');
    write(root, 'notes.txt', 'notes, staged by the user\n');
    git(root, ['add', 'notes.txt']);

    write(root, 'src/cart.js', 'module.exports = { total() { return 1; } };\n');
    write(root, 'openspec/changes/demo/tasks.md', '- [x] 1.1 cart\n');
    const first = checkpoint(root, dir, ['src/cart.js', 'openspec/changes/demo/tasks.md'], 'feat(cart): add the total');
    assert.equal(first.status, 0, first.stderr);
    assert.equal(first.payload.verdict, 'committed');
    write(root, 'src/discount.js', 'module.exports = 0.1;\n');
    const second = checkpoint(root, dir, ['src/discount.js'], 'feat(cart): add the discount');
    assert.equal(second.payload.verdict, 'committed');
    assert.equal(second.payload.parent, first.payload.checkpoint);
    assert.deepEqual(git(root, ['log', '--format=%s', `${base}..HEAD`]).trim().split('\n'), ['feat(cart): add the discount', 'feat(cart): add the total']);
    assert.equal(git(root, ['diff', '--cached', '--name-only']).trim(), 'notes.txt', 'the user-staged path stays staged');

    const snapshot = tool(['snapshot', '--build-dir', dir, '--json', '--cwd', root]).payload.snapshot;
    const final = tool(['finalize', '--build-dir', dir, '--base', base, '--snapshot', snapshot, '--message', 'feat(cart): add totals', '--json', '--cwd', root]);
    assert.equal(final.status, 0, final.stderr);
    assert.equal(final.payload.verdict, 'committed');
    assert.equal(final.payload.squashed.length, 2);
    assert.equal(git(root, ['rev-parse', 'HEAD^']).trim(), base, 'one commit on the base');
    assert.deepEqual(git(root, ['show', '--name-only', '--format=', 'HEAD']).trim().split('\n').sort(), ['openspec/changes/demo/tasks.md', 'src/cart.js', 'src/discount.js']);
    assert.equal(git(root, ['diff', '--cached', '--name-only']).trim(), 'notes.txt', 'the user-staged path survives the squash');
    assert.equal(git(root, ['show', ':notes.txt']), 'notes, staged by the user\n');
  } finally {
    cleanup(root, dir);
  }
});

test('the squash keeps the committed content of the step commits and adds only the given correction paths', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    const base = head(root);
    baseline(root, dir);
    write(root, 'src/cart.js', 'module.exports = { step: 1 };\n');
    assert.equal(checkpoint(root, dir, ['src/cart.js'], 'feat(cart): step one').payload.verdict, 'committed');
    // A later edit nobody attributed to the run, and a correction the run owns.
    write(root, 'src/cart.js', 'module.exports = { step: 1, foreign: true };\n');
    write(root, 'src/fix.js', 'module.exports = "corrected";\n');
    const corrections = lines(dir, 'correction-paths.txt', ['src/fix.js']);

    const final = tool(['finalize', '--build-dir', dir, '--message', 'feat(cart): step one', '--paths-file', corrections, '--json', '--cwd', root]);
    assert.equal(final.payload.verdict, 'committed', final.stdout);
    assert.equal(git(root, ['show', 'HEAD:src/cart.js']), 'module.exports = { step: 1 };\n', 'the foreign edit is not committed');
    assert.equal(git(root, ['show', 'HEAD:src/fix.js']), 'module.exports = "corrected";\n');
    assert.equal(fs.readFileSync(path.join(root, 'src/cart.js'), 'utf8'), 'module.exports = { step: 1, foreign: true };\n', 'the foreign edit is not undone');
    assert.equal(git(root, ['rev-parse', 'HEAD^']).trim(), base);

    const again = tool(['finalize', '--build-dir', dir, '--message', 'feat(cart): step one', '--paths-file', corrections, '--json', '--cwd', root]);
    assert.equal(again.payload.verdict, 'existing', 'a repeated squash makes no second commit');
    assert.equal(commitCount(root), 2);
  } finally {
    cleanup(root, dir);
  }
});

// A name that Git quotes in its plain output; Windows refuses `"` in a file name, so it uses a non-ASCII one there.
const QUOTED_NAME = process.platform === 'win32' ? 'weird ñame.txt' : 'weird "name".txt';

test('a dirty-baseline path, an untracked directory of the baseline and an ignored path are never committed', () => {
  const root = makeRepo();
  write(root, 'notes.txt', 'notes, dirty before the run\n');
  write(root, 'scratch/a.txt', 'user scratch\n');
  write(root, QUOTED_NAME, 'user file\n');
  const dir = makeBuild(root);
  try {
    const recorded = baseline(root, dir);
    assert.deepEqual(recorded.protected, ['notes.txt', 'scratch', QUOTED_NAME]);
    write(root, 'scratch/b.txt', 'still user scratch\n');
    write(root, 'run.log', 'ignored\n');
    write(root, 'src/cart.js', 'module.exports = { step: 1 };\n');
    const result = checkpoint(root, dir, ['src/cart.js', 'notes.txt', 'scratch', 'run.log', QUOTED_NAME], 'feat(cart): step one');
    assert.equal(result.payload.verdict, 'committed');
    assert.deepEqual(result.payload.paths, ['src/cart.js']);
    assert.deepEqual(result.payload.skipped.protected, ['notes.txt', 'scratch/a.txt', 'scratch/b.txt', QUOTED_NAME]);
    assert.deepEqual(result.payload.skipped.ignored, ['run.log']);
  } finally {
    cleanup(root, dir);
  }
});

test('scope adopts an unreported change inside the write surface, guards the tests, and leaves an unclaimed outside path unknown', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    baseline(root, dir);
    const token = tool(['snapshot', '--build-dir', dir, '--json', '--cwd', root]).payload.snapshot;
    write(root, 'src/cart.js', 'module.exports = { total() {} };\n');
    write(root, 'src/helper.js', 'module.exports = {};\n');
    const surface = lines(dir, 'green-surface.txt', ['src']);
    const claims = lines(dir, 'green-changed.txt', ['src/cart.js']);
    const tests = lines(dir, 'step-tests.txt', ['test/cart.test.js']);
    const args = ['scope', '--build-dir', dir, '--snapshot', token, '--paths-file', surface, '--changes-file', claims, '--adopt-unreported', '--guards-file', tests, '--json', '--cwd', root];

    const adopted = tool(args);
    assert.equal(adopted.status, 0, adopted.stdout);
    assert.equal(adopted.payload.verdict, 'clean');
    assert.deepEqual(adopted.payload.adopted, ['src/helper.js']);
    assert.deepEqual(adopted.payload.unreported, []);

    write(root, 'test/cart.test.js', 'test("cart, weakened");\n');
    const guarded = tool(args);
    assert.equal(guarded.payload.verdict, 'mismatch');
    assert.deepEqual(guarded.payload.guarded, ['test/cart.test.js']);

    git(root, ['checkout', '--', 'test/cart.test.js']);
    write(root, 'docs/foreign.md', 'someone else\n');
    const unknown = tool(args);
    assert.equal(unknown.status, 1);
    assert.equal(unknown.payload.verdict, 'unknown');
    assert.deepEqual(unknown.payload.unknown, ['docs/foreign.md']);
    assert.equal(fs.readFileSync(path.join(root, 'docs/foreign.md'), 'utf8'), 'someone else\n', 'nothing is undone');

    const plan = tool(['scope', '--build-dir', dir, '--snapshot', token, '--paths-file', surface, '--changes-file', claims, '--json', '--cwd', root]);
    assert.deepEqual(plan.payload.adopted, [], 'without --adopt-unreported an unreported change stays unreported');
    assert.ok(plan.payload.unreported.includes('src/helper.js'));
  } finally {
    cleanup(root, dir);
  }
});

test('a stage product fixed at opening leaves a foreign untracked file out of the stage commit', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    const base = head(root);
    baseline(root, dir);
    write(root, 'src/cart.js', 'module.exports = { step: 1 };\n');
    checkpoint(root, dir, ['src/cart.js'], 'feat(cart): step one');
    // The product is the build's committed change at stage opening.
    const product = git(root, ['diff', '--name-only', base, 'HEAD']).trim().split('\n');
    const productFile = lines(dir, 'product.txt', product);
    write(root, 'foreign.txt', 'created by someone else\n');
    const token = tool(['snapshot', '--build-dir', dir, '--json', '--cwd', root]).payload.snapshot;
    write(root, 'src/cart.js', 'module.exports = { step: 1, expert: true };\n');
    write(root, 'stray.txt', 'unreported, outside the product\n');
    const claims = lines(dir, 'expert-changed.txt', ['src/cart.js']);

    const scoped = tool(['scope', '--build-dir', dir, '--snapshot', token, '--paths-file', productFile, '--changes-file', claims, '--adopt-unreported', '--json', '--cwd', root]);
    assert.equal(scoped.payload.verdict, 'unknown');
    assert.deepEqual(scoped.payload.in_scope, ['src/cart.js']);
    assert.deepEqual(scoped.payload.unknown, ['stray.txt']);

    const stage = checkpoint(root, dir, scoped.payload.in_scope, 'chore(build): temporary commit of expert stage');
    assert.equal(stage.payload.verdict, 'committed');
    assert.deepEqual(git(root, ['show', '--name-only', '--format=', 'HEAD']).trim().split('\n'), ['src/cart.js']);
    assert.ok(fs.existsSync(path.join(root, 'foreign.txt')) && fs.existsSync(path.join(root, 'stray.txt')), 'foreign files are not undone');
  } finally {
    cleanup(root, dir);
  }
});

test('an interrupted step commit completes from its pending record without a second commit', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  const indexDir = makeDir('sai-build-git-index-');
  try {
    const base = head(root);
    baseline(root, dir);
    write(root, 'src/cart.js', 'module.exports = { step: 1 };\n');
    const env = { GIT_INDEX_FILE: path.join(indexDir, 'index') };
    git(root, ['read-tree', base], env);
    git(root, ['add', '-A', '--', 'src/cart.js'], env);
    const tree = git(root, ['write-tree'], env).trim();
    const message = 'feat(cart): step one';
    const commit = git(root, ['commit-tree', tree, '-p', base, '-m', message]).trim();
    const [mode, blob] = git(root, ['ls-files', '--stage', '--', 'src/cart.js']).split(' ');
    fs.writeFileSync(
      path.join(dir, planGit.PENDING_FILE),
      `${JSON.stringify({ version: 1, action: 'checkpoint', commit, parent: base, tree, message, paths: ['src/cart.js'], index_before: { 'src/cart.js': `${mode} ${blob}` } })}\n`,
      { mode: 0o600 },
    );
    git(root, ['update-ref', 'HEAD', commit, base]);

    const result = checkpoint(root, dir, ['src/cart.js'], message);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.payload.verdict, 'committed');
    assert.equal(result.payload.recovered, true);
    assert.equal(result.payload.checkpoint, commit);
    assert.equal(commitCount(root), 2, 'the step commit is completed, not repeated');
    assert.equal(fs.existsSync(path.join(dir, planGit.PENDING_FILE)), false);
    const next = checkpoint(root, dir, ['src/cart.js'], message);
    assert.equal(next.payload.verdict, 'empty', 'the recovered commit is owned and nothing is left to commit');
  } finally {
    cleanup(root, dir, indexDir);
  }
});

test('an interrupted squash completes from its pending record without a second commit', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  const indexDir = makeDir('sai-build-git-index-');
  try {
    const base = head(root);
    baseline(root, dir);
    write(root, 'src/cart.js', 'module.exports = { step: 1 };\n');
    const step = checkpoint(root, dir, ['src/cart.js'], 'feat(cart): step one').payload.checkpoint;
    const tree = git(root, ['rev-parse', `${step}^{tree}`]).trim();
    const message = 'feat(cart): add the cart';
    const commit = git(root, ['commit-tree', tree, '-p', base, '-m', message]).trim();
    const [mode, blob] = git(root, ['ls-files', '--stage', '--', 'src/cart.js']).split(' ');
    fs.writeFileSync(
      path.join(dir, planGit.PENDING_FILE),
      `${JSON.stringify({ version: 1, action: 'finalize', commit, parent: base, tree, message, paths: ['src/cart.js'], index_paths: ['src/cart.js'], index_before: { 'src/cart.js': `${mode} ${blob}` }, squashed: [step] })}\n`,
      { mode: 0o600 },
    );
    git(root, ['update-ref', 'HEAD', commit, step]);

    const result = tool(['finalize', '--build-dir', dir, '--base', base, '--message', message, '--json', '--cwd', root]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.payload.verdict, 'committed');
    assert.equal(result.payload.recovered, true);
    assert.equal(result.payload.commit, commit);
    assert.equal(commitCount(root), 2, 'the squash is completed, not repeated');
    const again = tool(['finalize', '--build-dir', dir, '--base', base, '--message', message, '--json', '--cwd', root]);
    assert.equal(again.payload.verdict, 'existing');
  } finally {
    cleanup(root, dir, indexDir);
  }
});

test('the build mode refuses a different base, an unowned commit and a missing message, and records its base once', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    const base = head(root);
    baseline(root, dir);
    write(root, 'notes.txt', 'notes, committed by hand\n');
    git(root, ['commit', '-q', '-am', 'manual']);
    const manual = head(root);
    const retried = tool(['baseline', '--build-dir', dir, '--base', manual, '--json', '--cwd', root]);
    assert.equal(retried.payload.verdict, 'existing');
    assert.equal(retried.payload.base, base, 'a later baseline keeps the recorded base');

    write(root, 'src/cart.js', 'module.exports = { step: 1 };\n');
    const refused = checkpoint(root, dir, ['src/cart.js'], 'feat(cart): step one');
    assert.equal(refused.payload.verdict, 'refused');
    assert.equal(refused.payload.reason, 'head-moved');
    const mismatch = tool(['finalize', '--build-dir', dir, '--base', manual, '--message', 'feat: x', '--json', '--cwd', root]);
    assert.equal(mismatch.payload.reason, 'base-mismatch');
    const noMessage = tool(['checkpoint', '--build-dir', dir, '--paths-file', lines(dir, 'p.txt', ['src/cart.js']), '--json', '--cwd', root]);
    assert.equal(noMessage.status, 2);
    assert.match(noMessage.stderr, /--message/);
    const planOnly = tool(['scope', '--run-dir', dir, '--snapshot', '0f1e2d3c4b5a6978', '--adopt-unreported', '--json', '--cwd', root]);
    assert.equal(planOnly.status, 2);
  } finally {
    cleanup(root, dir);
  }
});

test('a squash with nothing left to commit answers empty and makes no commit', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    const base = head(root);
    baseline(root, dir);
    const result = tool(['finalize', '--build-dir', dir, '--base', base, '--message', 'feat(cart): nothing', '--json', '--cwd', root]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.payload.verdict, 'empty');
    assert.equal(head(root), base);
  } finally {
    cleanup(root, dir);
  }
});

test('scope admits a declared out-of-scope fix outside the surface, but never a test it declares', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    baseline(root, dir);
    const token = tool(['snapshot', '--build-dir', dir, '--json', '--cwd', root]).payload.snapshot;
    write(root, 'src/cart.js', 'module.exports = { total() { return 0; } };\n');
    write(root, 'docs/cart.md', 'Cart notes, typo fixed.\n');
    write(root, 'test/cart.test.js', 'test("cart, weakened");\n');
    const surface = lines(dir, 'green-surface.txt', ['src']);
    const report = path.join(dir, 'green-report.json');
    const fixes = [{ path: 'docs/cart.md', change: 'Fixed a typo.', reason: 'Follows from the approved proposal.' }];
    fs.writeFileSync(report, JSON.stringify({
      status: 'completed',
      summary: 'The step is complete.',
      changed_files: ['src/cart.js', 'docs/cart.md', 'test/cart.test.js'],
      test_command: 'node --test test/cart.test.js',
      notes: 'None.',
      out_of_scope_fixes: [...fixes, { path: 'test/cart.test.js', change: 'Weakened a test.', reason: 'Looks right.' }],
    }));
    const result = tool(['scope', '--build-dir', dir, '--snapshot', token, '--paths-file', surface, '--changes-report', report, '--report-command', 'implement', '--json', '--cwd', root]);
    assert.deepEqual(result.payload.fixed, ['docs/cart.md']);
    assert.ok(result.payload.in_scope.includes('docs/cart.md'));
    assert.deepEqual(result.payload.out_of_scope, ['test/cart.test.js']);
    assert.equal(result.payload.verdict, 'mismatch');
  } finally {
    cleanup(root, dir);
  }
});

/** Scope of one declared intervention that writes `files`, in build mode, with src/cart.js as the surface. */
function scopeDeclared(root, dir, files, flags = []) {
  const token = tool(['snapshot', '--build-dir', dir, '--json', '--cwd', root]).payload.snapshot;
  for (const file of files) write(root, file, 'fixed\n');
  const report = path.join(dir, 'declared-report.json');
  fs.writeFileSync(report, JSON.stringify({
    status: 'completed', summary: 'Done.', changed_files: files, test_command: 'node --test', notes: '',
    out_of_scope_fixes: files.map((file) => ({ path: file, change: 'Fixed it.', reason: 'Approved.' })),
  }));
  return tool(['scope', '--build-dir', dir, '--snapshot', token, '--paths-file', lines(dir, 'surface.txt', ['src/cart.js']),
    '--changes-report', report, '--report-command', 'implement', ...flags, '--json', '--cwd', root]).payload;
}

test('scope blocks declared tests, fixtures and audit reports, and --test-fixes opens the tests and fixtures alone', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    baseline(root, dir);
    const tests = ['pkg/cart_test.go', 'spec/cart_spec.rb', 'test/fixtures/package.json', 'src/__snapshots__/cart.snap'];
    const audit = 'openspec/changes/demo/review.md';
    const guide = 'docs/security.md';
    const files = [...tests, audit, guide];
    const green = scopeDeclared(root, dir, files);
    assert.deepEqual(green.fixed, [guide]);
    assert.deepEqual(green.out_of_scope, [...tests, audit].sort());
    for (const file of files) fs.rmSync(path.join(root, file));
    const red = scopeDeclared(root, dir, files, ['--test-fixes']);
    assert.deepEqual(red.fixed, [...tests, guide].sort());
    assert.deepEqual(red.out_of_scope, [audit]);
  } finally {
    cleanup(root, dir);
  }
});

test('a declared fix of tasks.md does not stop the coordinator from checking its boxes before the commit', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    baseline(root, dir);
    const tasks = 'openspec/changes/demo/tasks.md';
    assert.deepEqual(scopeDeclared(root, dir, [tasks]).fixed, [tasks]);
    write(root, tasks, '- [x] 1.1 cart\n');
    assert.equal(checkpoint(root, dir, [tasks], 'feat(cart): step one').payload.verdict, 'committed');
  } finally {
    cleanup(root, dir);
  }
});

test('scope reports a dirty-baseline path a worker changed as protected, and needs a write surface', () => {
  const root = makeRepo();
  write(root, 'notes.txt', 'notes, dirty before the run\n');
  const dir = makeBuild(root);
  try {
    baseline(root, dir);
    const token = tool(['snapshot', '--build-dir', dir, '--json', '--cwd', root]).payload.snapshot;
    write(root, 'notes.txt', 'notes, changed during the turn\n');
    const surface = lines(dir, 'surface.txt', ['src']);
    const result = tool(['scope', '--build-dir', dir, '--snapshot', token, '--paths-file', surface, '--changed-file', 'notes.txt', '--adopt-unreported', '--json', '--cwd', root]);
    assert.deepEqual(result.payload.protected, ['notes.txt']);
    assert.deepEqual(result.payload.out_of_scope, []);
    const missing = tool(['scope', '--build-dir', dir, '--snapshot', token, '--json', '--cwd', root]);
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /--paths-file/);
  } finally {
    cleanup(root, dir);
  }
});

test('a recreated build directory adopts the run history its commit ledger proves, so the squash still covers it', () => {
  const root = makeRepo();
  const lost = makeBuild(root);
  const owner = `${'c'.repeat(64)}\n`;
  try {
    const base = head(root);
    fs.writeFileSync(path.join(lost, planGit.OWNER_FILE), owner);
    baseline(root, lost);
    write(root, 'src/cart.js', 'module.exports = { step: 1 };\n');
    checkpoint(root, lost, ['src/cart.js'], 'feat(cart): step one');
    const recreated = makeBuild(root);
    fs.writeFileSync(path.join(recreated, planGit.OWNER_FILE), owner);
    try {
      const plain = tool(['baseline', '--build-dir', recreated, '--base', base, '--json', '--cwd', root]);
      assert.deepEqual(plain.payload.adopted, []);
      fs.rmSync(path.join(recreated, planGit.BASELINE_FILE));
      const adopted = tool(['baseline', '--build-dir', recreated, '--base', base, '--adopt-head', '--json', '--cwd', root]);
      assert.equal(adopted.payload.verdict, 'recorded');
      assert.equal(adopted.payload.adopted.length, 1);
      const final = tool(['finalize', '--build-dir', recreated, '--base', base, '--message', 'feat(cart): add the cart', '--json', '--cwd', root]);
      assert.equal(final.payload.verdict, 'committed', final.stdout);
      assert.equal(git(root, ['rev-parse', 'HEAD^']).trim(), base);
      assert.equal(commitCount(root), 2);
    } finally {
      cleanup(recreated);
    }
  } finally {
    cleanup(root, lost);
  }
});

test('--adopt-head refuses a commit the run ledger does not prove and rewrites nothing', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    const base = head(root);
    fs.writeFileSync(path.join(dir, planGit.OWNER_FILE), `${'d'.repeat(64)}\n`);
    write(root, 'user.txt', 'user work\n');
    git(root, ['add', 'user.txt']);
    git(root, ['commit', '-q', '-m', 'user work']);
    const userHead = head(root);
    const refused = tool(['baseline', '--build-dir', dir, '--base', base, '--adopt-head', '--json', '--cwd', root]);
    assert.equal(refused.status, 1);
    assert.equal(refused.payload.reason, 'provenance');
    assert.equal(fs.existsSync(path.join(dir, planGit.BASELINE_FILE)), false, 'no baseline is recorded');
    assert.equal(head(root), userHead, 'history is not rewritten');

    // A ledger of this run that holds its own commit still refuses a foreign one on top.
    const owned = makeBuild(root);
    try {
      fs.writeFileSync(path.join(owned, planGit.OWNER_FILE), `${'e'.repeat(64)}\n`);
      baseline(root, owned, userHead);
      write(root, 'src/cart.js', 'module.exports = { step: 1 };\n');
      assert.equal(checkpoint(root, owned, ['src/cart.js'], 'feat(cart): step one').payload.verdict, 'committed');
      write(root, 'notes.txt', 'foreign\n');
      git(root, ['commit', '-q', '-am', 'foreign']);
      const recreated = makeBuild(root);
      try {
        fs.writeFileSync(path.join(recreated, planGit.OWNER_FILE), `${'e'.repeat(64)}\n`);
        const foreign = tool(['baseline', '--build-dir', recreated, '--base', userHead, '--adopt-head', '--json', '--cwd', root]);
        assert.equal(foreign.payload.verdict, 'refused');
        assert.equal(foreign.payload.reason, 'provenance');
      } finally {
        cleanup(recreated);
      }
    } finally {
      cleanup(owned);
    }
  } finally {
    cleanup(root, dir);
  }
});

test('GREEN restore brings back the pre-GREEN RED edit of a guarded test, not HEAD, and refuses when attribution is uncertain', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    baseline(root, dir);
    write(root, 'test/cart.test.js', 'test("cart, corrected by fix RED");\n');
    const tests = lines(dir, 'step-tests.txt', ['test/cart.test.js']);
    const token = tool(['snapshot', '--build-dir', dir, '--preserve-file', tests, '--json', '--cwd', root]).payload.snapshot;
    write(root, 'src/cart.js', 'module.exports = { total() {} };\n');
    write(root, 'test/cart.test.js', 'test("weakened by GREEN");\n');
    const surface = lines(dir, 'green-surface.txt', ['src/cart.js']);
    const claims = lines(dir, 'green-changed.txt', ['src/cart.js', 'test/cart.test.js']);
    const scoped = tool(['scope', '--build-dir', dir, '--snapshot', token, '--paths-file', surface, '--changes-file', claims, '--adopt-unreported', '--guards-file', tests, '--json', '--cwd', root]);
    assert.deepEqual(scoped.payload.guarded, ['test/cart.test.js']);

    fs.writeFileSync(path.join(dir, 'restore-paths.txt'), 'src/cart.js\n');
    const unpreserved = tool(['restore', '--build-dir', dir, '--snapshot', token, '--paths-file', path.join(dir, 'restore-paths.txt'), '--json', '--cwd', root]);
    assert.equal(unpreserved.payload.reason, 'restore-uncertain', 'a path the snapshot did not preserve is never restored');

    write(root, 'test/cart.test.js', 'test("edited again after the scope");\n');
    const later = tool(['restore', '--build-dir', dir, '--snapshot', token, '--paths-file', tests, '--json', '--cwd', root]);
    assert.equal(later.payload.reason, 'restore-uncertain', 'a change after the scope is not overwritten');
    assert.equal(fs.readFileSync(path.join(root, 'test/cart.test.js'), 'utf8'), 'test("edited again after the scope");\n');

    write(root, 'test/cart.test.js', 'test("weakened by GREEN");\n');
    const restored = tool(['restore', '--build-dir', dir, '--snapshot', token, '--paths-file', tests, '--json', '--cwd', root]);
    assert.equal(restored.status, 0, restored.stdout);
    assert.deepEqual(restored.payload.restored, ['test/cart.test.js']);
    assert.equal(fs.readFileSync(path.join(root, 'test/cart.test.js'), 'utf8'), 'test("cart, corrected by fix RED");\n', 'the RED edit survives');
    assert.equal(git(root, ['show', ':test/cart.test.js']), 'test("cart");\n', 'the index is untouched');
  } finally {
    cleanup(root, dir);
  }
});

test('a failed expert stage restores only its own edits over a pre-stage staged user edit', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    baseline(root, dir);
    write(root, 'src/cart.js', 'build\n');
    checkpoint(root, dir, ['src/cart.js'], 'feat(cart): build');
    write(root, 'src/cart.js', 'build + user\n');
    git(root, ['add', 'src/cart.js']);
    const product = lines(dir, 'product.txt', ['src/cart.js']);
    const token = tool(['snapshot', '--build-dir', dir, '--preserve-file', product, '--json', '--cwd', root]).payload.snapshot;
    write(root, 'src/cart.js', 'build + user + expert\n');
    const scoped = tool(['scope', '--build-dir', dir, '--snapshot', token, '--paths-file', product, '--adopt-unreported', '--json', '--cwd', root]);
    assert.deepEqual(scoped.payload.in_scope, ['src/cart.js']);
    const restored = tool(['restore', '--build-dir', dir, '--snapshot', token, '--paths-file', product, '--json', '--cwd', root]);
    assert.equal(restored.payload.verdict, 'restored', restored.stdout);
    assert.equal(fs.readFileSync(path.join(root, 'src/cart.js'), 'utf8'), 'build + user\n');
    assert.equal(git(root, ['show', ':src/cart.js']), 'build + user\n', 'the staged user edit stays staged');
  } finally {
    cleanup(root, dir);
  }
});

test('a checkpoint refuses an accepted path whose content changed after its scope', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    baseline(root, dir);
    const token = tool(['snapshot', '--build-dir', dir, '--json', '--cwd', root]).payload.snapshot;
    write(root, 'src/cart.js', 'module.exports = { green: true };\n');
    const surface = lines(dir, 'green-surface.txt', ['src/cart.js']);
    const scoped = tool(['scope', '--build-dir', dir, '--snapshot', token, '--paths-file', surface, '--changes-file', lines(dir, 'claims.txt', ['src/cart.js']), '--adopt-unreported', '--json', '--cwd', root]);
    assert.equal(scoped.payload.verdict, 'clean');
    write(root, 'src/cart.js', 'module.exports = { green: true, independent: true };\n');
    const refused = checkpoint(root, dir, ['src/cart.js'], 'feat(cart): step one');
    assert.equal(refused.payload.reason, 'unaccepted-content');
    assert.deepEqual(refused.payload.changed, ['src/cart.js']);
    assert.equal(commitCount(root), 1);
    write(root, 'src/cart.js', 'module.exports = { green: true };\n');
    assert.equal(checkpoint(root, dir, ['src/cart.js'], 'feat(cart): step one').payload.verdict, 'committed');
  } finally {
    cleanup(root, dir);
  }
});

test('scope admits a declared new expert file beside a product file and binds it for the stage commit', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    baseline(root, dir);
    const product = lines(dir, 'product.txt', ['src/cart.js']);
    const token = tool(['snapshot', '--build-dir', dir, '--preserve-file', product, '--json', '--cwd', root]).payload.snapshot;
    write(root, 'src/price.js', 'module.exports = 1;\n');
    write(root, 'lib/other.js', 'module.exports = 2;\n');
    const claims = lines(dir, 'expert-changed.txt', ['src/price.js', 'lib/other.js']);
    const scoped = tool(['scope', '--build-dir', dir, '--snapshot', token, '--paths-file', product, '--changes-file', claims, '--adopt-unreported', '--admit-new', '--json', '--cwd', root]);
    assert.deepEqual(scoped.payload.admitted, ['src/price.js']);
    assert.deepEqual(scoped.payload.in_scope, ['src/price.js']);
    assert.deepEqual(scoped.payload.out_of_scope, ['lib/other.js'], 'a directory with no product file stays outside');
    assert.equal(fs.readFileSync(product, 'utf8'), 'src/cart.js\nsrc/price.js\n');
    const restored = tool(['restore', '--build-dir', dir, '--snapshot', token, '--paths-file', lines(dir, 'undo.txt', ['src/price.js']), '--json', '--cwd', root]);
    assert.deepEqual(restored.payload.restored, ['src/price.js'], 'an admitted file a failed stage created is removed');
    assert.equal(fs.existsSync(path.join(root, 'src/price.js')), false);
  } finally {
    cleanup(root, dir);
  }
});

test('a candidate snapshot refuses a foreign edit that would make the verified worktree differ from the commit', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    const base = head(root);
    baseline(root, dir);
    write(root, 'src/cart.js', 'module.exports = 2;\n');
    checkpoint(root, dir, ['src/cart.js'], 'feat(cart): two');
    write(root, 'src/cart.js', 'module.exports = 1;\n');
    const refused = tool(['snapshot', '--build-dir', dir, '--candidate', '--json', '--cwd', root]);
    assert.equal(refused.payload.reason, 'candidate-mismatch');
    assert.deepEqual(refused.payload.changed, ['src/cart.js']);
    write(root, 'src/cart.js', 'module.exports = 2;\n');
    write(root, 'src/fix.js', 'module.exports = "fix";\n');
    const corrections = lines(dir, 'correction-paths.txt', ['src/fix.js']);
    const verified = tool(['snapshot', '--build-dir', dir, '--candidate', '--paths-file', corrections, '--json', '--cwd', root]);
    assert.equal(verified.payload.verdict, 'recorded', verified.stdout);
    const final = tool(['finalize', '--build-dir', dir, '--base', base, '--snapshot', verified.payload.snapshot, '--paths-file', corrections, '--message', 'feat(cart): two', '--json', '--cwd', root]);
    assert.equal(final.payload.verdict, 'committed', final.stdout);
  } finally {
    cleanup(root, dir);
  }
});

test('equal snapshot tokens bind equal dirty contents: a changed pre-existing dirty file changes the token', () => {
  const root = makeRepo();
  write(root, 'notes.txt', 'dirty before the run\n');
  const dir = makeBuild(root);
  try {
    baseline(root, dir);
    const first = tool(['snapshot', '--build-dir', dir, '--json', '--cwd', root]).payload.snapshot;
    assert.equal(tool(['snapshot', '--build-dir', dir, '--json', '--cwd', root]).payload.snapshot, first);
    const status = git(root, ['status', '--porcelain']);
    write(root, 'notes.txt', 'dirty, other content\n');
    assert.equal(git(root, ['status', '--porcelain']), status, 'HEAD and status are unchanged');
    assert.notEqual(tool(['snapshot', '--build-dir', dir, '--json', '--cwd', root]).payload.snapshot, first);
  } finally {
    cleanup(root, dir);
  }
});

test('restore refuses a non-regular preserved path, completes an interrupted call, and the candidate ignores untracked byproducts', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    fs.symlinkSync('cart.test.js', path.join(root, 'test/link.test.js'));
    git(root, ['add', 'test/link.test.js']);
    git(root, ['commit', '-q', '-m', 'link']);
    baseline(root, dir);
    const tests = lines(dir, 'step-tests.txt', ['test/cart.test.js', 'test/link.test.js']);
    const token = tool(['snapshot', '--build-dir', dir, '--preserve-file', tests, '--json', '--cwd', root]).payload.snapshot;
    write(root, 'test/cart.test.js', 'test("weakened");\n');
    fs.rmSync(path.join(root, 'test/link.test.js'));
    write(root, 'test/link.test.js', 'replaced\n');
    tool(['scope', '--build-dir', dir, '--snapshot', token, '--paths-file', lines(dir, 'surface.txt', ['src']), '--adopt-unreported', '--guards-file', tests, '--json', '--cwd', root]);
    const link = tool(['restore', '--build-dir', dir, '--snapshot', token, '--paths-file', tests, '--json', '--cwd', root]);
    assert.equal(link.payload.reason, 'restore-uncertain');
    assert.ok(link.payload.uncertain.some((line) => line.startsWith('test/link.test.js (not-a-regular-file)')));
    assert.equal(fs.readFileSync(path.join(root, 'test/link.test.js'), 'utf8'), 'replaced\n', 'nothing is written');

    const only = lines(dir, 'only.txt', ['test/cart.test.js']);
    assert.deepEqual(tool(['restore', '--build-dir', dir, '--snapshot', token, '--paths-file', only, '--json', '--cwd', root]).payload.restored, ['test/cart.test.js']);
    // A repeat after an interruption finds the bytes already in place and succeeds.
    const again = tool(['restore', '--build-dir', dir, '--snapshot', token, '--paths-file', only, '--json', '--cwd', root]);
    assert.equal(again.payload.verdict, 'restored', again.stdout);
    assert.deepEqual(again.payload.restored, []);

    git(root, ['checkout', '--', 'test/link.test.js']);
    write(root, 'coverage/out.json', '{}\n');
    const candidate = tool(['snapshot', '--build-dir', dir, '--candidate', '--json', '--cwd', root]);
    assert.equal(candidate.payload.verdict, 'recorded', candidate.stdout);
  } finally {
    cleanup(root, dir);
  }
});

test('Deep Review: report, assessment and decision-record commits chain from the run base and the final squash holds the reports', () => {
  const root = makeRepo();
  write(root, '.gitignore', '*.log\naccessibility.md\n');
  git(root, ['add', '.gitignore']);
  git(root, ['commit', '-q', '-m', 'ignore the accessibility report']);
  write(root, 'notes.txt', 'notes, staged by the user\n');
  git(root, ['add', 'notes.txt']);
  const dir = makeBuild(root);
  try {
    const base = head(root);
    // Start: the baseline is recorded right after build-open prepare, before any report commit.
    const recorded = tool(['baseline', '--build-dir', dir, '--base', base, '--adopt-head', '--json', '--cwd', root]);
    assert.equal(recorded.payload.verdict, 'recorded', recorded.stderr);
    const review = 'openspec/changes/demo/review.md';
    write(root, review, '#### C1 — Bug\n\nSummary: Critical=1 High=0 Medium=0 Low=0 Questions=0\n');
    const first = checkpoint(root, dir, [review], 'chore(deep-review): temporary commit of review');
    assert.equal(first.payload.verdict, 'committed', first.stderr);
    const regenerated = checkpoint(root, dir, [review], 'chore(deep-review): temporary commit of review');
    assert.equal(regenerated.payload.verdict, 'empty', 'an identical regenerated report leaves nothing to commit');
    const ignored = 'openspec/changes/demo/accessibility.md';
    write(root, ignored, 'Summary: Critical=0 High=0 Medium=0 Low=0 Informational=0\n');
    const audit = checkpoint(root, dir, [ignored], 'chore(deep-review): temporary commit of accessibility');
    assert.equal(audit.payload.verdict, 'empty');
    assert.deepEqual(audit.payload.skipped.ignored, [ignored]);
    write(root, review, '#### C1 — Bug (EXCLUDED: not reachable)\n\nSummary: Critical=1 High=0 Medium=0 Low=0 Questions=0\n');
    const assessment = checkpoint(root, dir, [review], 'chore(deep-review): temporary commit of assessment');
    assert.equal(assessment.payload.verdict, 'committed');
    assert.equal(assessment.payload.parent, first.payload.checkpoint);
    // Implement inside the run: its own baseline call keeps the base recorded at Start.
    const implement = tool(['baseline', '--build-dir', dir, '--base', head(root), '--dirty-baseline', path.join(dir, 'baseline-dirty.txt'), '--json', '--cwd', root]);
    assert.equal(implement.payload.verdict, 'existing');
    assert.equal(implement.payload.base, base);
    write(root, 'src/cart.js', 'module.exports = { fixed: true };\n');
    assert.equal(checkpoint(root, dir, ['src/cart.js'], 'fix(cart): handle the bug').payload.verdict, 'committed');
    write(root, 'docs/adr/0001-demo.md', '# ADR\n');
    assert.equal(checkpoint(root, dir, ['docs/adr/0001-demo.md'], 'docs(adr): record the demo').payload.verdict, 'committed');
    // The ratings block lands in review.md after the last temporary commit.
    write(root, review, '#### C1 — Bug (EXCLUDED: not reachable)\n\nRatings.\n\nSummary: Critical=1 High=0 Medium=0 Low=0 Questions=0\n');
    const finalPaths = lines(dir, 'final-paths.txt', [review, ignored]);
    const snapshot = tool(['snapshot', '--build-dir', dir, '--candidate', '--paths-file', finalPaths, '--json', '--cwd', root]);
    assert.equal(snapshot.payload.verdict, 'recorded', snapshot.stderr);
    const final = tool(['finalize', '--build-dir', dir, '--base', base, '--snapshot', snapshot.payload.snapshot, '--paths-file', finalPaths,
      '--message', 'fix(demo): apply the deep review', '--json', '--cwd', root]);
    assert.equal(final.payload.verdict, 'committed', final.stderr);
    assert.equal(git(root, ['rev-parse', 'HEAD^']).trim(), base, 'one commit on the run base');
    assert.deepEqual(git(root, ['show', '--name-only', '--format=', 'HEAD']).trim().split('\n').sort(),
      ['docs/adr/0001-demo.md', review, 'src/cart.js'].sort());
    assert.match(git(root, ['show', `HEAD:${review}`]), /Ratings\./);
    assert.equal(git(root, ['diff', '--cached', '--name-only']).trim(), 'notes.txt', 'unrelated staged work stays staged');
    assert.ok(fs.existsSync(path.join(root, ignored)), 'the ignored report stays on disk, uncommitted');
  } finally {
    cleanup(root, dir);
  }
});

test('Deep Review with no fix: the final squash of the reports alone needs no snapshot', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    const base = head(root);
    tool(['baseline', '--build-dir', dir, '--base', base, '--adopt-head', '--json', '--cwd', root]);
    const review = 'openspec/changes/demo/review.md';
    write(root, review, 'Summary: Critical=0 High=0 Medium=0 Low=0 Questions=0\n');
    checkpoint(root, dir, [review], 'chore(deep-review): temporary commit of review');
    const final = tool(['finalize', '--build-dir', dir, '--base', base, '--paths-file', lines(dir, 'final-paths.txt', [review]),
      '--message', 'docs(review): add the deep review', '--json', '--cwd', root]);
    assert.equal(final.payload.verdict, 'committed', final.stderr);
    assert.equal(git(root, ['rev-parse', 'HEAD^']).trim(), base);
    const again = tool(['finalize', '--build-dir', dir, '--base', base, '--paths-file', path.join(dir, 'final-paths.txt'),
      '--message', 'docs(review): add the deep review', '--json', '--cwd', root]);
    assert.equal(again.payload.verdict, 'existing', 'an interrupted run never squashes twice');
  } finally {
    cleanup(root, dir);
  }
});

test('the final build commit carries a learnings file the build creates, and its verified candidate passes (E1, E2)', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    const base = head(root);
    baseline(root, dir);
    write(root, 'src/cart.js', 'module.exports = 2;\n');
    checkpoint(root, dir, ['src/cart.js'], 'feat(cart): two');
    write(root, 'SAI_LEARNINGS.md', '## Test Command\n- npm test\n');
    const verified = tool(['snapshot', '--build-dir', dir, '--candidate', '--json', '--cwd', root]);
    assert.equal(verified.payload.verdict, 'recorded', verified.stdout);
    const final = tool(['finalize', '--build-dir', dir, '--base', base, '--snapshot', verified.payload.snapshot,
      '--message', 'feat(cart): two', '--json', '--cwd', root]);
    assert.equal(final.payload.verdict, 'committed', final.stdout);
    assert.equal(git(root, ['show', 'HEAD:SAI_LEARNINGS.md']), '## Test Command\n- npm test\n');
    assert.equal(git(root, ['status', '--porcelain']).trim(), '');
  } finally {
    cleanup(root, dir);
  }
});

test('a learnings edit made before the run is committed, and a later edit leaves the recorded commit existing (E3, E9)', () => {
  const root = makeRepo();
  write(root, 'SAI_LEARNINGS.md', 'manual entry\n');
  const dir = makeBuild(root);
  try {
    const base = head(root);
    baseline(root, dir);
    write(root, 'src/cart.js', 'module.exports = 3;\n');
    checkpoint(root, dir, ['src/cart.js'], 'feat(cart): three');
    const committed = tool(['finalize', '--build-dir', dir, '--base', base, '--message', 'feat(cart): three', '--json', '--cwd', root]);
    assert.equal(committed.payload.verdict, 'committed', committed.stdout);
    assert.equal(git(root, ['show', 'HEAD:SAI_LEARNINGS.md']), 'manual entry\n');
    write(root, 'SAI_LEARNINGS.md', 'edited after the commit\n');
    const again = tool(['finalize', '--build-dir', dir, '--base', base, '--message', 'feat(cart): three', '--json', '--cwd', root]);
    assert.equal(again.payload.verdict, 'existing', again.stdout);
    assert.equal(git(root, ['show', 'HEAD:SAI_LEARNINGS.md']), 'manual entry\n');
    assert.equal(git(root, ['status', '--porcelain', '--', 'SAI_LEARNINGS.md']).trim(), 'M SAI_LEARNINGS.md');
  } finally {
    cleanup(root, dir);
  }
});

test('a learnings file the project ignores stays out of the final commit (E4)', () => {
  const root = makeRepo();
  write(root, '.gitignore', '*.log\nSAI_LEARNINGS.md\n');
  git(root, ['commit', '-q', '-am', 'ignore learnings']);
  write(root, 'SAI_LEARNINGS.md', 'local only\n');
  const dir = makeBuild(root);
  try {
    const base = head(root);
    baseline(root, dir);
    write(root, 'src/cart.js', 'module.exports = 4;\n');
    checkpoint(root, dir, ['src/cart.js'], 'feat(cart): four');
    const final = tool(['finalize', '--build-dir', dir, '--base', base, '--message', 'feat(cart): four', '--json', '--cwd', root]);
    assert.equal(final.payload.verdict, 'committed', final.stdout);
    assert.equal(git(root, ['ls-tree', 'HEAD', '--', 'SAI_LEARNINGS.md']).trim(), '');
  } finally {
    cleanup(root, dir);
  }
});

test('a learnings file deleted before the final commit is deleted by it (E8)', () => {
  const root = makeRepo();
  write(root, 'SAI_LEARNINGS.md', 'obsolete\n');
  git(root, ['add', 'SAI_LEARNINGS.md']);
  git(root, ['commit', '-q', '-m', 'learnings']);
  const dir = makeBuild(root);
  try {
    const base = head(root);
    baseline(root, dir);
    write(root, 'src/cart.js', 'module.exports = 5;\n');
    checkpoint(root, dir, ['src/cart.js'], 'feat(cart): five');
    git(root, ['rm', '-q', 'SAI_LEARNINGS.md']);
    const verified = tool(['snapshot', '--build-dir', dir, '--candidate', '--json', '--cwd', root]);
    assert.equal(verified.payload.verdict, 'recorded', verified.stdout);
    const final = tool(['finalize', '--build-dir', dir, '--base', base, '--snapshot', verified.payload.snapshot,
      '--message', 'feat(cart): five', '--json', '--cwd', root]);
    assert.equal(final.payload.verdict, 'committed', final.stdout);
    assert.equal(git(root, ['ls-tree', 'HEAD', '--', 'SAI_LEARNINGS.md']).trim(), '');
  } finally {
    cleanup(root, dir);
  }
});

test('a learnings file that is the only pending change makes its own final commit (E10)', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    const base = head(root);
    baseline(root, dir);
    write(root, 'SAI_LEARNINGS.md', '## Stack\n- node 22\n');
    const final = tool(['finalize', '--build-dir', dir, '--base', base, '--message', 'docs(learnings): add facts', '--json', '--cwd', root]);
    assert.equal(final.payload.verdict, 'committed', final.stdout);
    assert.deepEqual(final.payload.paths, ['SAI_LEARNINGS.md']);
  } finally {
    cleanup(root, dir);
  }
});

test('a staged learnings version that differs from both HEAD and the working tree still refuses (E6)', () => {
  const root = makeRepo();
  write(root, 'SAI_LEARNINGS.md', 'staged version\n');
  git(root, ['add', 'SAI_LEARNINGS.md']);
  write(root, 'SAI_LEARNINGS.md', 'working version\n');
  const dir = makeBuild(root);
  try {
    const base = head(root);
    baseline(root, dir);
    const refused = tool(['finalize', '--build-dir', dir, '--base', base, '--message', 'docs(learnings): x', '--json', '--cwd', root]);
    assert.equal(refused.payload.reason, 'staged-conflict', refused.stdout);
    assert.equal(head(root), base);
  } finally {
    cleanup(root, dir);
  }
});

test('the Deep Review report commit also carries a learnings edit (E7)', () => {
  const root = makeRepo();
  const dir = makeBuild(root);
  try {
    const base = head(root);
    baseline(root, dir);
    const review = 'openspec/changes/demo/review.md';
    write(root, review, 'Summary: Critical=0 High=0 Medium=0 Low=0 Questions=0\n');
    checkpoint(root, dir, [review], 'chore(deep-review): temporary commit of review');
    write(root, 'SAI_LEARNINGS.md', '## Stack\n- node 22\n');
    const final = tool(['finalize', '--build-dir', dir, '--base', base, '--paths-file', lines(dir, 'final-paths.txt', [review]),
      '--message', 'docs(review): add the deep review', '--json', '--cwd', root]);
    assert.equal(final.payload.verdict, 'committed', final.stdout);
    assert.equal(git(root, ['show', 'HEAD:SAI_LEARNINGS.md']), '## Stack\n- node 22\n');
    assert.equal(git(root, ['rev-parse', 'HEAD^']).trim(), base);
  } finally {
    cleanup(root, dir);
  }
});
