'use strict';

// The base of a pull request against real Git repositories: which commits enter the description inputs and the closing block.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const tool = require('../sai/tools/to-pr');
const backlog = require('../sai/tools/to-backlog');
const registry = require('../skills/universal/to-pr/providers/registry.json');

const URL = 'https://github.com/team/repo.git';
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
function commit(cwd, file, message) {
  fs.writeFileSync(path.join(cwd, file), `${file}\n`);
  git(cwd, 'add', file);
  git(cwd, 'commit', '-q', '-m', message);
}
function identity(cwd) {
  for (const [key, value] of [['user.name', 'Test'], ['user.email', 'test@example.com'], ['commit.gpgsign', 'false'], ['core.hooksPath', '/dev/null']]) git(cwd, 'config', key, value);
}
// A destination whose `main` moved after the clone: `Closes #5` is already in the remote base, `Closes #7` is the branch's own work.
function repositories(t, { singleBranch = false } = {}) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'to-pr-base-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const remote = path.join(root, 'remote.git'), other = path.join(root, 'other'), work = path.join(root, 'work');
  git(root, 'init', '-q', '--bare', '--initial-branch=main', remote);
  git(root, 'init', '-q', '--initial-branch=main', other);
  identity(other);
  commit(other, 'first.txt', 'feat: first');
  git(other, 'remote', 'add', 'origin', remote);
  git(other, 'push', '-q', 'origin', 'main', 'main:side');
  git(root, 'clone', '-q', ...(singleBranch ? ['--single-branch', '--branch', 'side'] : []), remote, work);
  identity(work);
  commit(other, 'merged.txt', 'fix: merged work\n\nCloses #5');
  git(other, 'push', '-q', 'origin', 'main');
  // The branch starts from the current remote base, fetched by hand without moving any other ref.
  git(work, 'fetch', '-q', '--no-tags', '--refmap=', 'origin', 'refs/heads/main');
  git(work, 'switch', '-q', '--no-track', '-c', 'feature', 'FETCH_HEAD');
  commit(work, 'own.txt', 'feat: own work\n\nCloses #7');
  return { root, remote, other, work };
}
function ioFor(cwd) {
  return { registry, cwd, async run(command, args, input, options) {
    if (command === 'git') {
      if (args[0] === 'remote' && args[1] === 'get-url') return `${URL}\n`;
      return await backlog.run(command, args, cwd, input, options);
    }
    const endpoint = args[1];
    if (endpoint === 'repos/team/repo') return JSON.stringify({ id: 9, html_url: 'https://github.com/team/repo', default_branch: 'main', private: false, archived: false });
    if (endpoint === 'user') return JSON.stringify({ login: 'octo' });
    return '[]';
  } };
}
const request = { provider: 'github', repository: 'team/repo', base: 'main', remote: 'origin', title: 'feat: own work', description: 'Outcome' };
const closes = result => result.proposal.description.match(/Closes #\d+/g) || [];

test('E1: with a stale local base, the inputs and the closing block hold only the branch commits', async t => {
  const { work } = repositories(t);
  const io = ioFor(work);
  const state = await tool.collect({ base: 'main', remote: 'origin', diff: true }, io);
  assert.match(state.commits, /Closes #7/);
  assert.doesNotMatch(state.commits, /Closes #5/);
  assert.match(state.diff, /own\.txt/);
  assert.doesNotMatch(state.diff, /merged\.txt/);
  assert.doesNotMatch(state.diffStats, /merged\.txt/);
  assert.equal(state.warnings, undefined);
  const ready = await tool.query(request, io);
  assert.deepEqual(closes(ready), ['Closes #7']);
  assert.equal(ready.proposal.base, 'main', 'I5: the provider receives the short name');
  assert.equal(ready.warnings, undefined);
});

test('E2 E6: a single-branch clone without a local base uses the newly fetched commit without a warning', async t => {
  const { work, other } = repositories(t, { singleBranch: true });
  assert.throws(() => git(work, 'rev-parse', '--verify', 'refs/heads/main'), 'there is no local base');
  const state = await tool.collect({ base: 'main' }, ioFor(work));
  assert.equal(state.base_ref, 'refs/remotes/origin/main');
  assert.equal(git(work, 'rev-parse', 'refs/remotes/origin/main'), git(other, 'rev-parse', 'main'));
  assert.doesNotMatch(state.commits, /Closes #5/);
  assert.equal(state.warnings, undefined);
  assert.deepEqual(closes(await tool.query(request, ioFor(work))), ['Closes #7']);
});

test('E3: a failed fetch uses the remote-tracking ref and warns in one line', async t => {
  const { work, root } = repositories(t);
  git(work, 'fetch', '-q', 'origin');
  git(work, 'remote', 'set-url', 'origin', path.join(root, 'missing.git'));
  const io = ioFor(work);
  for (const result of [await tool.collect({ base: 'main' }, io), await tool.query(request, io)]) {
    assert.equal(result.warnings.length, 1);
    assert.match(result.warnings[0], /^Fetching main from origin failed \(.*\), so the remote-tracking ref origin\/main is used and may be stale\.$/);
  }
  assert.deepEqual(closes(await tool.query(request, io)), ['Closes #7']);
});

test('E7: the base comes from the destination remote, not from the remote of the fork', async t => {
  const { work, root, remote } = repositories(t);
  const fork = path.join(root, 'fork.git');
  git(root, 'clone', '-q', '--bare', remote, fork);
  git(fork, 'update-ref', 'refs/heads/main', git(work, 'rev-parse', 'main'));
  git(work, 'remote', 'rename', 'origin', 'upstream');
  git(work, 'remote', 'add', 'origin', fork);
  const io = ioFor(work);
  assert.equal((await tool.collect({ base: 'main', remote: 'upstream' }, io)).base_ref, 'refs/remotes/upstream/main');
  assert.deepEqual(closes(await tool.query({ ...request, remote: 'upstream' }, io)), ['Closes #7']);
});

test('E8: an unpushed commit of the local base that the branch includes stays in the closing block', async t => {
  const { work } = repositories(t);
  git(work, 'switch', '-q', 'main');
  git(work, 'merge', '-q', '--ff-only', 'feature');
  commit(work, 'unpushed.txt', 'fix: unpushed\n\nCloses #8');
  git(work, 'switch', '-q', 'feature');
  git(work, 'merge', '-q', '--ff-only', 'main');
  assert.deepEqual(closes(await tool.query(request, ioFor(work))).sort(), ['Closes #7', 'Closes #8']);
});

test('E9: with no ref for the base, collect names it and query warns without commit references', async t => {
  const { work } = repositories(t);
  const io = ioFor(work);
  // A tag with the name of the base is not the base branch.
  git(work, 'tag', 'release/9', 'feature~1');
  await assert.rejects(() => tool.collect({ base: 'release/9' }, io), /No ref resolves for base release\/9.*fetching it from origin failed/);
  const ready = await tool.query({ ...request, base: 'release/9' }, io);
  assert.deepEqual(closes(ready), []);
  assert.equal(ready.warnings.length, 1);
  assert.match(ready.warnings[0], /no closing references were computed: no ref resolves for base release\/9/);
});

test('a tag or a local branch named like the base ref never replaces it', async t => {
  const { work } = repositories(t);
  git(work, 'tag', 'origin/main', 'main');
  git(work, 'branch', '-q', 'origin/main', 'main');
  const io = ioFor(work);
  assert.doesNotMatch((await tool.collect({ base: 'main' }, io)).commits, /Closes #5/);
  assert.deepEqual(closes(await tool.query(request, io)), ['Closes #7']);
});

test('E4: a fetch that a credential helper keeps open ends at its time limit and counts as a failure', async t => {
  const { work } = repositories(t);
  const io = ioFor(work);
  const run = io.run;
  io.run = async (command, args, input, options) => {
    if (args[0] !== 'fetch') return await run(command, args, input, options);
    assert.equal(options.timeout, 30000);
    // The real process runner, with a process that never answers and a short limit.
    return await backlog.run(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], work, input, { ...options, timeout: 200 });
  };
  const state = await tool.collect({ base: 'main' }, io);
  assert.equal(state.base_ref, 'refs/remotes/origin/main');
  assert.match(state.warnings.join('\n'), /did not finish within 200 ms.*may be stale/);
});
