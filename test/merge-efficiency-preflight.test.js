'use strict';

// Merge tool: preflight, repository root and worktree identity. Split from one suite so the files run in parallel.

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

test('preflight offers the upstream and the remote default branch when HEAD does not hold them, and raises no error without a remote', t => {
  const { cwd } = fixture(t);
  assert.deepEqual(merge.preflight(cwd).data.candidates.map(item => item.name), ['feature']);
  git(cwd, ['update-ref', 'refs/remotes/origin/main', 'feature']);
  git(cwd, ['update-ref', 'refs/remotes/origin/release', 'feature']);
  git(cwd, ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main']);
  git(cwd, ['config', 'remote.origin.url', cwd]);
  git(cwd, ['config', 'remote.origin.fetch', '+refs/heads/*:refs/remotes/origin/*']);
  git(cwd, ['config', 'branch.main.remote', 'origin']);
  git(cwd, ['config', 'branch.main.merge', 'refs/heads/release']);
  const found = merge.preflight(cwd).data.candidates;
  assert.deepEqual(found.map(item => item.name).sort(), ['feature', 'origin/main', 'origin/release']);
  assert.ok(found.every(item => item.ref.startsWith('refs/')), 'each candidate carries its full ref');
  assert.equal(found.find(item => item.name === 'origin/main').ref, 'refs/remotes/origin/main');
  assert.doesNotThrow(() => merge.provenance(cwd, 'refs/remotes/origin/main', 'merge', 'not-applicable'));
  git(cwd, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  assert.deepEqual(merge.preflight(cwd).data.candidates.map(item => item.name).sort(), ['feature', 'origin/release'], 'a ref HEAD already holds is not offered');
});

test('preflight produces complete candidates and guards without moving HEAD', t => {
  const { cwd } = fixture(t);
  const head = git(cwd, ['rev-parse', 'HEAD']).stdout;
  const receipt = merge.preflight(cwd);
  assert.equal(receipt.data.current_branch, 'main');
  assert.deepEqual(receipt.data.candidates.map(item => item.name), ['feature']);
  assert.equal(receipt.data.merge_in_progress, false);
  assert.equal(merge.valid(cwd, receipt).outcome, 'success');
  assert.equal(git(cwd, ['rev-parse', 'HEAD']).stdout, head);
  const untracked = process.platform === 'win32' ? 'untracked name with spaces' : 'untracked name\nwith newline';
  fs.writeFileSync(path.join(cwd, untracked), 'new');
  const dirty = merge.preflight(cwd).data.dirty;
  assert.ok(dirty.some(item => item.path === untracked));
  assert.ok(merge.valid(cwd, receipt).changed_dependencies.includes('tree'));
});

test('repository root checks accept equivalent native paths but reject subdirectories', t => {
  const { cwd } = fixture(t);
  const repository = git(cwd, ['rev-parse', '--show-toplevel']).stdout.trim();
  for (const root of [cwd, repository, cwd + path.sep, ...(process.platform === 'win32' ? [cwd.toUpperCase()] : [])]) {
    const receipt = merge.state(root, []);
    assert.equal(path.relative(fs.realpathSync.native(cwd), fs.realpathSync.native(receipt.repository)), '');
  }
  const nested = path.join(cwd, 'nested');
  fs.mkdirSync(nested);
  assert.throws(() => merge.preflight(nested), /--cwd must be the repository root/);
  const refused = cli(nested, ['preflight']);
  assert.equal(refused.status, 2);
  assert.match(refused.payload.error, /--cwd must be the repository root/);
});

test('preflight returns a worktree_id that is stable across path spellings and differs between worktrees', t => {
  const { cwd, parent } = fixture(t);
  const id = merge.preflight(cwd).data.worktree_id;
  assert.match(id, /^[0-9a-f]{16}$/);
  assert.equal(merge.preflight(cwd).data.worktree_id, id, 'stable across invocations');
  assert.equal(cli(cwd, ['preflight']).payload.data.worktree_id, id, 'same value through the CLI');
  if (process.platform === 'win32') {
    for (const spelling of [cwd.toUpperCase(), cwd.toLowerCase()]) {
      assert.equal(merge.preflight(spelling).data.worktree_id, id, spelling);
    }
    // The CLI normalizes --cwd, so it is the entry that takes separator spellings.
    for (const spelling of [cwd.replace(/\\/g, '/'), cwd.replace(/\//g, '\\'), cwd.replace(/\\/g, '/').toUpperCase()]) {
      const run = cli(spelling, ['preflight']);
      assert.equal(run.status, 0, run.stderr || run.payload.error);
      assert.equal(run.payload.data.worktree_id, id, spelling);
    }
  }
  const linked = path.join(parent, 'linked');
  git(cwd, ['worktree', 'add', '--detach', linked, 'HEAD']);
  const other = merge.preflight(linked).data.worktree_id;
  assert.match(other, /^[0-9a-f]{16}$/);
  assert.notEqual(other, id, 'two worktrees of one repository get different ids');
});

test('repository root checks use native realpaths when legacy resolution retains a short-name alias', t => {
  const { cwd, parent } = fixture(t);
  const aliased = cwd + path.sep;
  const legacy = fs.realpathSync;
  t.mock.method(fs, 'realpathSync', filename => filename === aliased ? path.join(parent, 'REPO~1') : legacy(filename));
  const repository = git(cwd, ['rev-parse', '--show-toplevel']).stdout.trim();
  assert.notEqual(path.relative(fs.realpathSync(aliased), fs.realpathSync(repository)), '');
  assert.equal(path.relative(fs.realpathSync.native(aliased), fs.realpathSync.native(repository)), '');
  const receipt = merge.state(aliased, []);
  assert.equal(path.relative(fs.realpathSync.native(cwd), fs.realpathSync.native(receipt.repository)), '');
});

test('Windows 8.3 paths work through the API and CLI without weakening snapshot containment', { skip: process.platform !== 'win32' }, t => {
  const { cwd, parent } = fixture(t);
  const run = spawnSync('cmd.exe', ['/d', '/c', `for %I in ("${cwd}") do @echo %~sI`], {
    encoding: 'utf8', windowsVerbatimArguments: true,
  });
  assert.equal(run.status, 0, run.stderr);
  const short = run.stdout.trim();
  assert.ok(fs.existsSync(short), short);
  if (!/~\d/.test(short)) { t.skip('8.3 short names are disabled on this volume'); return; }
  assert.equal(merge.preflight(short).outcome, 'success');
  assert.equal(cli(short, ['preflight']).status, 0);
  launch(short);
  const external = cli(short, ['conflicts', '--record', path.join(parent, 'snapshot.json')]);
  assert.equal(external.status, 0, external.payload.error);
  const internal = cli(short, ['conflicts', '--record', path.join(short, 'forbidden.json')]);
  assert.equal(internal.status, 2);
  assert.match(internal.payload.error, /snapshot must be outside repository/);
  assert.equal(fs.existsSync(path.join(cwd, 'forbidden.json')), false);
});

test('dependency validity invalidates changed paths, not unrelated settled metadata', t => {
  const { cwd } = fixture(t);
  const dependencies = ['path:package.json'];
  const receipt = { version: 1, action: 'status', outcome: 'success', dependencies, state: merge.state(cwd, dependencies), data: {} };
  fs.writeFileSync(path.join(cwd, 'unrelated.txt'), 'changed');
  assert.equal(merge.valid(cwd, receipt).outcome, 'success');
  fs.writeFileSync(path.join(cwd, 'package.json'), JSON.stringify({ scripts: { test: 'node --test' } }));
  assert.deepEqual(merge.valid(cwd, receipt).changed_dependencies, ['path:package.json']);
});

test('preflight --arguments parses the invocation: refusals, --squash precedence, origin refs, open questions, autostash, and staged paths', t => {
  const { cwd } = fixture(t);
  const args = value => merge.preflight(cwd, value).data.arguments;
  const usage = 'Usage: /sai-merge [<branch>] [--rebase|--squash]';
  assert.deepEqual(args('a b'), { verdict: 'refused', message: `Cannot start /sai-merge: more than one branch (a, b). ${usage}` });
  assert.deepEqual(args('feature --ff'), { verdict: 'refused', message: `Cannot start /sai-merge: unknown option --ff. ${usage}` });
  const plain = args('');
  assert.equal(plain.verdict, 'ok');
  assert.equal(plain.branch, null);
  assert.equal(plain.source_ref, null);
  assert.equal(plain.method, null);
  assert.deepEqual(plain.open_questions.map(item => item.id), ['branch', 'method']);
  assert.deepEqual(plain.open_questions[0].candidates.map(item => [item.name, item.ref]), [['feature', 'refs/heads/feature']]);
  assert.deepEqual(plain.open_questions[1].options, ['merge', 'rebase', 'squash']);
  assert.deepEqual(plain.staged, []);
  const both = args('--rebase feature --squash');
  assert.equal(both.method, 'squash', '--squash wins over --rebase');
  assert.equal(both.source_ref, 'refs/heads/feature');
  assert.deepEqual(both.open_questions, []);
  assert.equal(args('origin/release --rebase').source_ref, 'refs/remotes/origin/release');

  // A tracked unstaged change opens the autostash question; an untracked file does not; rebase.autoStash closes it.
  fs.writeFileSync(path.join(cwd, 'new.txt'), 'untracked\n');
  assert.deepEqual(args('feature').open_questions.map(item => item.id), ['method']);
  fs.writeFileSync(path.join(cwd, 'unrelated.txt'), 'edited\n');
  assert.deepEqual(args('feature').open_questions.map(item => item.id), ['method', 'autostash']);
  git(cwd, ['config', 'rebase.autoStash', 'true']);
  assert.deepEqual(args('feature').open_questions.map(item => item.id), ['method']);
  git(cwd, ['config', '--unset', 'rebase.autoStash']);
  git(cwd, ['add', 'unrelated.txt']);
  assert.deepEqual(args('feature --rebase').staged, ['unrelated.txt']);

  // The CLI takes an invocation that starts with an option, and the default is the empty invocation.
  const cliArgs = cli(cwd, ['preflight', '--arguments', '--squash feature']);
  assert.equal(cliArgs.status, 0, cliArgs.stdout);
  assert.equal(cliArgs.payload.data.arguments.method, 'squash');
  assert.deepEqual(cli(cwd, ['preflight']).payload.data.arguments.open_questions.map(item => item.id), ['branch', 'method'], 'a staged change opens no autostash question');
});
