'use strict';

// The root SAI_LEARNINGS.md in the final commit of the shared Git proof tool (`plan-git.js`):
// Plan's `finalize`, and the Build cases that test/plan-git-build.test.js leaves out.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { spawnSync } = require('child_process');

const REPO_ROOT = path.join(__dirname, '..');
const TOOL = path.join(REPO_ROOT, 'sai', 'tools', 'plan-git.js');
const LEARNINGS = 'SAI_LEARNINGS.md';
const PROPOSAL = 'openspec/changes/demo/proposal.md';
const MESSAGE = 'docs(plan): add the plan for demo';

function tool(root, args) {
  const result = spawnSync(process.execPath, [TOOL, ...args, '--json', '--cwd', root], { cwd: REPO_ROOT, encoding: 'utf8', input: '' });
  assert.notEqual(result.stdout.trim(), '', result.stderr);
  return JSON.parse(result.stdout);
}

function git(cwd, args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout;
}

function write(root, relative, content) {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

const head = (root) => git(root, ['rev-parse', 'HEAD']).trim();
const status = (root) => git(root, ['status', '--porcelain']).trim();
const held = (root) => git(root, ['ls-tree', '--name-only', 'HEAD', '--', LEARNINGS]).trim() !== '';
const committed = (root) => git(root, ['show', `HEAD:${LEARNINGS}`]);

/** A repository (its learnings file tracked when `learnings` is given) and an empty run directory, removed after the test. */
function fixture(t, { learnings } = {}) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'sai-learnings-repo-')));
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'sai-learnings-dir-')));
  t.after(() => { for (const target of [root, dir]) fs.rmSync(target, { recursive: true, force: true }); });
  git(root, ['init', '-q']);
  for (const [key, value] of [['user.email', 'test@example.com'], ['user.name', 'test'], ['commit.gpgsign', 'false']]) git(root, ['config', key, value]);
  write(root, PROPOSAL, 'proposal\n');
  write(root, 'notes.txt', 'notes\n');
  if (learnings !== undefined) write(root, LEARNINGS, learnings);
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'base']);
  return { root, dir, base: head(root) };
}

/** Open a Plan run over the current tree, whose dirty paths become protected; returns its `finalize`. */
function openPlan({ root, dir, base }) {
  fs.writeFileSync(path.join(dir, 'base.txt'), `${base}\n`);
  fs.writeFileSync(path.join(dir, 'worktree.txt'), `${root}\n`);
  assert.equal(tool(root, ['baseline', '--run-dir', dir, '--plan-path', PROPOSAL]).verdict, 'recorded');
  return () => tool(root, ['finalize', '--run-dir', dir, '--plan-path', PROPOSAL, '--message', MESSAGE]);
}

/** Open a Build run the same way; returns its candidate snapshot and its `finalize`. */
function openBuild({ root, dir, base }) {
  fs.writeFileSync(path.join(dir, 'baseline-dirty.txt'), git(root, ['status', '--porcelain']));
  assert.equal(tool(root, ['baseline', '--build-dir', dir, '--base', base]).verdict, 'recorded');
  return {
    candidate: () => tool(root, ['snapshot', '--build-dir', dir, '--candidate']),
    finalize: (token) => tool(root, ['finalize', '--build-dir', dir, '--base', base, '--message', 'feat: demo', ...(token ? ['--snapshot', token] : [])]),
  };
}

test('Plan: the final commit carries a learnings edit made before the run and no other dirty path (E3)', (t) => {
  const run = fixture(t, { learnings: 'old\n' });
  write(run.root, LEARNINGS, 'manual entry\n');
  write(run.root, 'notes.txt', 'mine\n');
  const finalize = openPlan(run);
  write(run.root, PROPOSAL, 'planned\n');
  const final = finalize();
  assert.equal(final.verdict, 'committed');
  assert.deepEqual(final.paths, [LEARNINGS, PROPOSAL]);
  assert.equal(committed(run.root), 'manual entry\n');
  assert.equal(status(run.root), 'M notes.txt');
});

test('Plan: the temporary checkpoint leaves the protected learnings file out and the final commit adds it (E3)', (t) => {
  const run = fixture(t);
  write(run.root, LEARNINGS, 'leftover\n');
  const finalize = openPlan(run);
  write(run.root, PROPOSAL, 'planned\n');
  const temporary = tool(run.root, ['checkpoint', '--run-dir', run.dir, '--plan-path', PROPOSAL, '--plan-path', LEARNINGS]);
  assert.deepEqual([temporary.verdict, temporary.paths, temporary.skipped.protected], ['committed', [PROPOSAL], [LEARNINGS]]);
  const final = finalize();
  assert.deepEqual([final.verdict, final.paths], ['committed', [LEARNINGS, PROPOSAL]]);
  assert.equal(git(run.root, ['rev-parse', 'HEAD^']).trim(), run.base);
});

test('Plan: a new learnings file is the only pending change and makes the final commit (E2, E10)', (t) => {
  const run = fixture(t);
  const finalize = openPlan(run);
  write(run.root, LEARNINGS, 'first entry\n');
  const final = finalize();
  assert.deepEqual([final.verdict, final.paths], ['committed', [LEARNINGS]]);
});

test('Plan: an ignored learnings file stays out and the run ends normally (E4)', (t) => {
  const run = fixture(t);
  fs.appendFileSync(path.join(run.root, '.git', 'info', 'exclude'), `${LEARNINGS}\n`);
  write(run.root, LEARNINGS, 'local only\n');
  const finalize = openPlan(run);
  assert.equal(finalize().verdict, 'empty');
  write(run.root, PROPOSAL, 'planned\n');
  assert.deepEqual(finalize().paths, [PROPOSAL]);
});

test('Plan: a staged learnings version found nowhere else refuses the commit and keeps every version (E6)', (t) => {
  const run = fixture(t, { learnings: 'old\n' });
  write(run.root, LEARNINGS, 'staged\n');
  git(run.root, ['add', LEARNINGS]);
  write(run.root, LEARNINGS, 'working\n');
  const final = openPlan(run)();
  assert.deepEqual([final.reason, final.staged_conflict], ['staged-conflict', [LEARNINGS]]);
  assert.equal(head(run.root), run.base);
  assert.equal(git(run.root, ['show', `:${LEARNINGS}`]), 'staged\n');
});

for (const staged of [false, true]) {
  test(`Plan and Build: a ${staged ? 'staged' : 'working-tree'} deletion of the learnings file is committed (E8)`, (t) => {
    for (const open of [openPlan, (run) => {
      const build = openBuild(run);
      return () => {
        const verified = build.candidate();
        assert.equal(verified.verdict, 'recorded');
        return build.finalize(verified.snapshot);
      };
    }]) {
      const run = fixture(t, { learnings: 'obsolete\n' });
      git(run.root, staged ? ['rm', '-q', LEARNINGS] : ['rm', '-q', '--cached', LEARNINGS]);
      if (!staged) git(run.root, ['reset', '-q', '--', LEARNINGS]);
      fs.rmSync(path.join(run.root, LEARNINGS), { force: true });
      const final = open(run)();
      assert.deepEqual([final.verdict, final.paths], ['committed', [LEARNINGS]]);
      assert.equal(held(run.root), false);
      assert.equal(status(run.root), '');
    }
  });
}

test('Plan and Build: a repeated finalize answers existing after the learnings file is edited, created or deleted (E9)', (t) => {
  for (const learnings of [undefined, 'old\n']) {
    for (const open of [openPlan, (run) => openBuild(run).finalize]) {
      const run = fixture(t, { learnings });
      const finalize = open(run);
      write(run.root, LEARNINGS, 'committed\n');
      const { commit } = finalize();
      write(run.root, LEARNINGS, 'later\n');
      assert.deepEqual([finalize().verdict, finalize().commit], ['existing', commit]);
      fs.rmSync(path.join(run.root, LEARNINGS));
      assert.equal(finalize().verdict, 'existing');
      assert.equal(head(run.root), commit);
      assert.equal(status(run.root), `D ${LEARNINGS}`);
    }
    const run = fixture(t, { learnings });
    const finalize = openPlan(run);
    write(run.root, PROPOSAL, 'planned\n');
    const { commit } = finalize();
    write(run.root, LEARNINGS, 'later\n');
    assert.deepEqual([finalize().verdict, head(run.root)], ['existing', commit]);
  }
});

test('Build: a corrected learnings file dirty before the run passes the candidate and is committed (E1, E3)', (t) => {
  const run = fixture(t, { learnings: 'stale\n' });
  write(run.root, LEARNINGS, 'manual\n');
  const build = openBuild(run);
  write(run.root, LEARNINGS, 'corrected\n');
  const verified = build.candidate();
  assert.equal(verified.verdict, 'recorded');
  assert.equal(build.finalize(verified.snapshot).verdict, 'committed');
  assert.equal(committed(run.root), 'corrected\n');
});

test('Build: a refused final commit leaves the learnings uncommitted and the retry includes them (E5)', (t) => {
  const run = fixture(t, { learnings: 'old\n' });
  const build = openBuild(run);
  write(run.root, LEARNINGS, 'learned\n');
  const verified = build.candidate();
  write(run.root, 'notes.txt', 'changed after the verification\n');
  assert.equal(build.finalize(verified.snapshot).reason, 'verified-tree-changed');
  assert.equal(head(run.root), run.base);
  assert.match(status(run.root), /M SAI_LEARNINGS\.md/);
  git(run.root, ['checkout', '-q', '--', 'notes.txt']);
  assert.deepEqual(build.finalize(build.candidate().snapshot).paths, [LEARNINGS]);
  assert.equal(committed(run.root), 'learned\n');
});

test('Build: an ignored learnings file stays out when it was just untracked or force-added (E4)', (t) => {
  for (const learnings of ['tracked\n', undefined]) {
    const run = fixture(t, { learnings });
    fs.appendFileSync(path.join(run.root, '.git', 'info', 'exclude'), `${LEARNINGS}\n`);
    write(run.root, LEARNINGS, 'local only\n');
    git(run.root, learnings ? ['rm', '-q', '--cached', LEARNINGS] : ['add', '-f', LEARNINGS]);
    const before = status(run.root);
    const build = openBuild(run);
    const verified = build.candidate();
    assert.equal(verified.verdict, 'recorded');
    assert.equal(build.finalize(verified.snapshot).verdict, 'empty');
    assert.equal(status(run.root), before);
    assert.equal(fs.readFileSync(path.join(run.root, LEARNINGS), 'utf8'), 'local only\n');
  }
});
