'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { execute, fetchEnvironment } = require('../sai/tools/new-change-branch');
const { expandInstallManifest } = require('../bin/install-manifest');
const manifest = require('../sai/install-manifest.json');

function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}
function fixture(t, initial = true) {
  const temporaryRoot = fs.existsSync('/tmp/opencode') ? '/tmp/opencode' : os.tmpdir();
  const cwd = fs.mkdtempSync(path.join(temporaryRoot, 'new-change-branch-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  if (initial) {
    git(cwd, 'init', '-b', 'main');
    git(cwd, 'config', 'user.name', 'Test');
    git(cwd, 'config', 'user.email', 'test@example.invalid');
    fs.writeFileSync(path.join(cwd, 'file'), 'base');
    git(cwd, 'add', 'file');
    git(cwd, 'commit', '-m', 'base');
  }
  return cwd;
}
function create(cwd, extra = {}) {
  const base = execute('base', { base: 'main' }, cwd);
  return execute('create', { type: 'feat', name: 'New Change', base: 'main', sha: base.sha, ...extra }, cwd);
}
function refs(cwd) { return git(cwd, 'for-each-ref', '--format=%(refname):%(objectname)'); }

test('preview formats a pending <id> placeholder, known ids, and no id without Git validation or lookup', (t) => {
  const cwd = fixture(t);
  git(cwd, 'branch', 'feat/42_new_change');
  const before = refs(cwd);
  assert.deepEqual(execute('preview', { type: 'feat', name: 'New Change', id: '<id>' }, cwd), { status: 'ready', branch: 'feat/<id>_new_change' });
  assert.deepEqual(execute('preview', { type: 'fix', name: 'Fix Bug', id: 'AbC-42' }, cwd), { status: 'ready', branch: 'fix/AbC-42_fix_bug' });
  assert.deepEqual(execute('preview', { type: 'docs', name: '  User GUIDE! ' }, cwd), { status: 'ready', branch: 'docs/user_guide' });
  assert.equal(execute('preview', { type: 'feat', name: 'x', id: 'bad..id' }, cwd).branch, 'feat/bad..id_x');
  assert.equal(refs(cwd), before);
  const plain = fixture(t, false);
  assert.deepEqual(execute('preview', { type: 'feat', name: 'x', id: '<id>' }, plain), { status: 'ready', branch: 'feat/<id>_x' });
  assert.equal(execute('preview', { type: 'feat', name: ' ' }, cwd).status, 'failed');
});

test('name and create reject the <id> placeholder before any Git action', (t) => {
  const cwd = fixture(t);
  const before = refs(cwd);
  const trace = path.join(cwd, 'git-trace');
  for (const operation of ['name', 'create']) {
    for (const cancelled of [false, true]) {
      const run = spawnSync(process.execPath, [require.resolve('../sai/tools/new-change-branch'), operation], {
        cwd, encoding: 'utf8', env: { ...process.env, GIT_TRACE: trace },
        input: JSON.stringify({ type: 'feat', name: 'Change', id: '<id>', cancelled }),
      });
      assert.equal(run.status, 1, run.stderr);
      assert.match(JSON.parse(run.stdout).reason, /placeholder/);
      assert.equal(fs.existsSync(trace), false, 'even failure reporting must not invoke Git');
    }
    const result = execute(operation, { type: 'feat', name: 'New Change', id: '<id>', base: 'main' }, cwd);
    assert.equal(result.status, 'failed');
    assert.equal(result.attempted, false);
    assert.equal(result.created, false);
    assert.match(result.reason, /placeholder/);
  }
  assert.equal(execute('name', { type: 'feat', name: '<id> change' }, cwd).status, 'failed');
  const plain = fixture(t, false);
  const outside = execute('name', { type: 'feat', name: 'x', id: '<id>' }, plain);
  assert.equal(outside.status, 'failed');
  assert.match(outside.reason, /placeholder/);
  assert.equal(refs(cwd), before);
});

test('E1: no repository and unborn HEAD stop without creating a branch', (t) => {
  const cwd = fixture(t, false);
  assert.equal(execute('inspect', {}, cwd).status, 'failed');
  git(cwd, 'init', '-b', 'main');
  const before = refs(cwd);
  assert.equal(execute('inspect', {}, cwd).status, 'failed');
  assert.equal(create(cwd).status, 'failed');
  assert.equal(refs(cwd), before);
});

test('E2/E3: both naming formats, normalization, exact identifiers and invalid input', (t) => {
  const cwd = fixture(t);
  assert.equal(execute('name', { type: 'docs', name: '  User GUIDE! ' }, cwd).branch, 'docs/user_guide');
  assert.equal(execute('name', { type: 'fix', name: 'Fix Bug', id: 'AbC-42' }, cwd).branch, 'fix/AbC-42_fix_bug');
  assert.equal(execute('name', { type: 'feat', name: 'underscore-branches--and_slice' }, cwd).branch, 'feat/underscore_branches_and_slice');
  const before = refs(cwd);
  for (const input of [{ type: 'other', name: 'x' }, { type: 'feat', name: ' ' }, { type: 'feat' },
    { type: 'feat', name: 'x', id: 'bad..id' }, { type: 'feat', name: 'x', id: '' }]) {
    assert.equal(execute('name', input, cwd).status, 'failed');
  }
  assert.equal(refs(cwd), before);
});

test('E4/E6: nearest tip, alphabetical full-ref ties, symbolic exclusion and unique bases', (t) => {
  const cwd = fixture(t);
  git(cwd, 'branch', 'z-parent');
  git(cwd, 'branch', 'a-parent');
  git(cwd, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  git(cwd, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
  git(cwd, 'switch', '-c', 'current');
  const r = execute('inspect', {}, cwd);
  assert.equal(r.parent, 'refs/heads/a-parent');
  assert.deepEqual(r.bases, ['refs/heads/current', 'refs/heads/a-parent', 'refs/heads/main', 'refs/remotes/origin/main']);
  git(cwd, 'commit', '--allow-empty', '-m', 'nearer');
  git(cwd, 'branch', 'nearest');
  assert.equal(execute('inspect', {}, cwd).parent, 'refs/heads/nearest');
});

test('E5/E6: bound counts HEAD as first commit; absent options and detached HEAD', (t) => {
  const cwd = fixture(t);
  git(cwd, 'switch', '-c', 'current');
  for (let i = 0; i < 19; i++) git(cwd, 'commit', '--allow-empty', '-m', `c${i}`);
  assert.equal(execute('inspect', {}, cwd).parent, 'refs/heads/main');
  git(cwd, 'commit', '--allow-empty', '-m', 'outside');
  assert.equal(execute('inspect', {}, cwd).parent, null);
  git(cwd, 'branch', '-m', 'main', 'old');
  assert.deepEqual(execute('inspect', {}, cwd).bases, ['refs/heads/current']);
  git(cwd, 'switch', '--detach', 'HEAD');
  assert.equal(execute('inspect', {}, cwd).current, null);
  assert.deepEqual(execute('inspect', {}, cwd).bases, ['refs/heads/current']);
});

test('first-parent traversal does not match a merged-side tip', (t) => {
  const cwd = fixture(t);
  git(cwd, 'switch', '-c', 'side');
  git(cwd, 'commit', '--allow-empty', '-m', 'side');
  git(cwd, 'switch', 'main');
  git(cwd, 'commit', '--allow-empty', '-m', 'main');
  git(cwd, 'merge', '--no-ff', 'side', '-m', 'merge');
  assert.equal(execute('inspect', {}, cwd).parent, null);
});

test('E7/E9/E10: invalid bases, moved base, occupied names and cancellation leave refs unchanged', (t) => {
  const cwd = fixture(t);
  const before = refs(cwd);
  for (const base of ['missing', '--help', '']) {
    assert.equal(execute('base', { base }, cwd).status, 'failed');
    assert.equal(create(cwd, { base }).status, 'failed');
  }
  assert.equal(create(cwd, { sha: '0'.repeat(40) }).status, 'failed');
  assert.equal(create(cwd, { cancelled: true }).status, 'cancelled');
  assert.equal(refs(cwd), before);
  git(cwd, 'branch', 'feat/new_change');
  const occupied = refs(cwd);
  const r = create(cwd);
  assert.equal(r.status, 'failed');
  assert.equal(r.attempted, false);
  assert.equal(r.created, false);
  assert.equal(refs(cwd), occupied);
});

test('E8: staged, unstaged and untracked work survives successful switch; no tracking', (t) => {
  const cwd = fixture(t);
  fs.writeFileSync(path.join(cwd, 'file'), 'staged');
  git(cwd, 'add', 'file');
  fs.writeFileSync(path.join(cwd, 'file'), 'unstaged');
  fs.writeFileSync(path.join(cwd, 'untracked'), 'keep');
  const status = git(cwd, 'status', '--porcelain');
  const staged = git(cwd, 'show', ':file');
  const r = create(cwd, { id: 'WI-80' });
  assert.equal(r.status, 'completed');
  assert.equal(r.branch, 'feat/WI-80_new_change');
  assert.equal(git(cwd, 'symbolic-ref', '--short', 'HEAD'), r.branch);
  assert.equal(git(cwd, 'rev-parse', 'HEAD'), r.sha);
  assert.equal(git(cwd, 'status', '--porcelain'), status);
  assert.equal(git(cwd, 'show', ':file'), staged);
  assert.equal(fs.readFileSync(path.join(cwd, 'file'), 'utf8'), 'unstaged');
  assert.equal(fs.readFileSync(path.join(cwd, 'untracked'), 'utf8'), 'keep');
  assert.equal(git(cwd, 'for-each-ref', '--format=%(upstream)', `refs/heads/${r.branch}`), '');
});

test('E1: existing hyphenated branches keep their names and do not occupy the underscore name', (t) => {
  const cwd = fixture(t);
  git(cwd, 'branch', 'feat/new-change');
  const r = create(cwd);
  assert.equal(r.status, 'completed');
  assert.equal(r.branch, 'feat/new_change');
  assert.ok(refs(cwd).includes('refs/heads/feat/new-change:'));
});

test('E5: require_clean stops creation on staged, unstaged or untracked changes and creates nothing', (t) => {
  const cwd = fixture(t);
  const before = refs(cwd);
  for (const dirty of [() => { fs.writeFileSync(path.join(cwd, 'file'), 'unstaged'); },
    () => { git(cwd, 'add', 'file'); },
    () => { git(cwd, 'checkout', 'HEAD', '--', 'file'); fs.writeFileSync(path.join(cwd, 'untracked'), 'x'); }]) {
    dirty();
    const r = create(cwd, { require_clean: true });
    assert.equal(r.status, 'failed');
    assert.equal(r.attempted, false);
    assert.equal(r.created, false);
    assert.equal(r.active_branch, 'main');
    assert.match(r.reason, /Uncommitted changes/);
    assert.equal(refs(cwd), before);
  }
});

test('E5/E7: require_clean creates on a clean tree; without it dirty work is kept', (t) => {
  const cwd = fixture(t);
  assert.equal(create(cwd, { require_clean: true }).status, 'completed');
  const dirty = fixture(t);
  fs.writeFileSync(path.join(dirty, 'file'), 'keep');
  assert.equal(create(dirty, { require_clean: false }).status, 'completed');
  assert.equal(fs.readFileSync(path.join(dirty, 'file'), 'utf8'), 'keep');
});

test('E4: a later chained branch starts from the previous branch tip', (t) => {
  const cwd = fixture(t);
  const first = create(cwd, { id: '7', name: 'first slice' });
  git(cwd, 'commit', '--allow-empty', '-m', 'first slice');
  const second = execute('base', { base: first.branch }, cwd);
  const r = execute('create', { type: 'feat', name: 'second slice', id: '8', base: first.branch, sha: second.sha, require_clean: true }, cwd);
  assert.equal(r.status, 'completed');
  assert.equal(r.branch, 'feat/8_second_slice');
  assert.equal(git(cwd, 'rev-parse', 'HEAD'), git(cwd, 'rev-parse', first.branch));
});

test('E8/E10: blocked switching reports state and preserves work without creating a branch', (t) => {
  const cwd = fixture(t);
  git(cwd, 'switch', '-c', 'other');
  fs.writeFileSync(path.join(cwd, 'file'), 'other');
  git(cwd, 'add', 'file');
  git(cwd, 'commit', '-m', 'other');
  git(cwd, 'switch', 'main');
  fs.writeFileSync(path.join(cwd, 'file'), 'keep');
  const before = refs(cwd);
  const { sha } = execute('base', { base: 'other' }, cwd);
  const r = create(cwd, { base: 'other', sha });
  assert.equal(r.status, 'failed');
  assert.equal(r.attempted, true);
  assert.equal(r.created, false);
  assert.equal(r.active_branch, 'main');
  assert.ok(r.incomplete);
  assert.equal(refs(cwd), before);
  assert.equal(fs.readFileSync(path.join(cwd, 'file'), 'utf8'), 'keep');
});

test('E8: creation rechecks merge and both rebase states', (t) => {
  const cwd = fixture(t);
  const before = refs(cwd);
  for (const marker of ['MERGE_HEAD', 'rebase-merge', 'rebase-apply']) {
    const p = path.join(cwd, '.git', marker);
    if (marker === 'MERGE_HEAD') fs.writeFileSync(p, git(cwd, 'rev-parse', 'HEAD'));
    else fs.mkdirSync(p);
    assert.equal(execute('inspect', {}, cwd).status, 'failed');
    const r = create(cwd);
    assert.equal(r.status, 'failed');
    assert.equal(r.attempted, false);
    assert.equal(refs(cwd), before);
    fs.rmSync(p, { recursive: true });
  }
});

test('read-only failures omit creation-specific incomplete reporting; create failures retain it', (t) => {
  const cwd = fixture(t);
  const before = refs(cwd);
  for (const [operation, input, directory] of [
    ['inspect', {}, fixture(t, false)],
    ['name', { type: 'feat', name: '' }, cwd],
    ['base', { base: 'missing' }, cwd],
  ]) {
    const result = execute(operation, input, directory);
    assert.equal(result.status, 'failed');
    assert.equal(Object.hasOwn(result, 'incomplete'), false);
    assert.equal(result.attempted, false);
    assert.equal(result.created, false);
  }
  const result = create(cwd, { name: '' });
  assert.equal(result.status, 'failed');
  assert.equal(result.incomplete, 'creation not executed');
  assert.equal(result.active_branch, 'main');
  assert.equal(result.attempted, false);
  assert.equal(result.created, false);
  assert.equal(refs(cwd), before);
});

test('CLI uses stdin JSON and reports invalid input without creating a branch', (t) => {
  const cwd = fixture(t);
  const tool = path.resolve(__dirname, '../sai/tools/new-change-branch.js');
  const before = refs(cwd);
  const r = spawnSync(process.execPath, [tool, 'create'], { cwd, input: '{', encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout).created, false);
  assert.equal(refs(cwd), before);
});

function remote(t) {
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'new-change-branch-remote-'));
  t.after(() => fs.rmSync(bare, { recursive: true, force: true }));
  git(bare, 'init', '--bare', '-b', 'main');
  return { bare };
}
function connect(cwd, name, bare, branches = ['main']) {
  git(cwd, 'remote', 'add', name, bare);
  for (const branch of branches) git(cwd, 'push', name, `HEAD:refs/heads/${branch}`);
  git(cwd, 'fetch', name);
}
function advance(t, bare, branch = 'main') {
  const clone = fixture(t, false);
  git(clone, 'clone', bare, 'work');
  const work = path.join(clone, 'work');
  git(work, 'config', 'user.name', 'Test');
  git(work, 'config', 'user.email', 'test@example.invalid');
  git(work, 'checkout', branch);
  git(work, 'commit', '--allow-empty', '-m', 'upstream');
  git(work, 'push', 'origin', branch);
  return git(work, 'rev-parse', 'HEAD');
}

test('fetch: a successful refresh updates remote references and reports no failure', (t) => {
  const cwd = fixture(t);
  const { bare } = remote(t);
  connect(cwd, 'origin', bare);
  const upstream = advance(t, bare);
  const r = execute('inspect', {}, cwd);
  assert.equal(r.status, 'ready');
  assert.deepEqual(r.fetch, { status: 'updated', failed: [] });
  assert.equal(git(cwd, 'rev-parse', 'refs/remotes/origin/main'), upstream);
  assert.ok(r.bases.includes('refs/remotes/origin/main'));
});

test('fetch: an unreachable remote never blocks inspect and names the remote and the reason', (t) => {
  const cwd = fixture(t);
  git(cwd, 'remote', 'add', 'origin', path.join(cwd, 'missing-remote'));
  git(cwd, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  const r = execute('inspect', {}, cwd);
  assert.equal(r.status, 'ready');
  assert.equal(r.fetch.status, 'failed');
  assert.equal(r.fetch.failed.length, 1);
  assert.equal(r.fetch.failed[0].remote, 'origin');
  assert.match(r.fetch.failed[0].reason, /\S/);
  assert.equal(r.fetch.failed[0].reason.includes('\n'), false);
  assert.deepEqual(r.bases, ['refs/heads/main', 'refs/remotes/origin/main']);
  assert.equal(create(cwd).status, 'completed');
});

test('fetch: a partial failure lists only the failed remotes', (t) => {
  const cwd = fixture(t);
  const { bare } = remote(t);
  connect(cwd, 'origin', bare);
  git(cwd, 'remote', 'add', 'broken', path.join(cwd, 'missing-remote'));
  const r = execute('inspect', {}, cwd);
  assert.equal(r.fetch.status, 'partial');
  assert.deepEqual(r.fetch.failed.map((f) => f.remote), ['broken']);
});

test('fetch: a repository without remotes runs no fetch and reports none', (t) => {
  const cwd = fixture(t);
  const r = execute('inspect', {}, cwd);
  assert.deepEqual(r.fetch, { status: 'none', failed: [] });
  assert.deepEqual(r.bases, ['refs/heads/main']);
});

test('fetch: prune removes a remote-tracking reference deleted on the server', (t) => {
  const cwd = fixture(t);
  const { bare } = remote(t);
  connect(cwd, 'origin', bare, ['main', 'master']);
  assert.ok(execute('inspect', {}, cwd).bases.includes('refs/remotes/origin/master'));
  git(bare, 'update-ref', '-d', 'refs/heads/master');
  const r = execute('inspect', {}, cwd);
  assert.equal(r.fetch.status, 'updated');
  assert.equal(spawnSync('git', ['show-ref', '--verify', '--quiet', 'refs/remotes/origin/master'], { cwd }).status, 1);
  assert.deepEqual(r.bases, ['refs/heads/main', 'refs/remotes/origin/main']);
  assert.equal(execute('base', { base: 'origin/master' }, cwd).status, 'failed');
});

test('fetch: leaves local branches, the working tree, the index and the stash untouched', (t) => {
  const cwd = fixture(t);
  const { bare } = remote(t);
  connect(cwd, 'origin', bare);
  advance(t, bare);
  fs.writeFileSync(path.join(cwd, 'file'), 'staged');
  git(cwd, 'add', 'file');
  fs.writeFileSync(path.join(cwd, 'file'), 'unstaged');
  fs.writeFileSync(path.join(cwd, 'untracked'), 'keep');
  const status = git(cwd, 'status', '--porcelain');
  const local = git(cwd, 'for-each-ref', '--format=%(refname):%(objectname)', 'refs/heads', 'refs/stash');
  assert.equal(execute('inspect', {}, cwd).fetch.status, 'updated');
  assert.equal(git(cwd, 'status', '--porcelain'), status);
  assert.equal(git(cwd, 'show', ':file'), 'staged');
  assert.equal(git(cwd, 'for-each-ref', '--format=%(refname):%(objectname)', 'refs/heads', 'refs/stash'), local);
  assert.equal(fs.readFileSync(path.join(cwd, 'file'), 'utf8'), 'unstaged');
});

test('fetch: {fetch:false}, base and create run no fetch and keep the unchanged-base check', (t) => {
  const cwd = fixture(t);
  const { bare } = remote(t);
  connect(cwd, 'origin', bare);
  const before = git(cwd, 'rev-parse', 'refs/remotes/origin/main');
  advance(t, bare);
  const skipped = execute('inspect', { fetch: false }, cwd);
  assert.equal(skipped.status, 'ready');
  assert.equal(Object.hasOwn(skipped, 'fetch'), false);
  assert.equal(execute('base', { base: 'refs/remotes/origin/main' }, cwd).sha, before);
  assert.equal(create(cwd).status, 'completed');
  assert.equal(git(cwd, 'rev-parse', 'refs/remotes/origin/main'), before);
  git(cwd, 'remote', 'set-url', 'origin', path.join(cwd, 'missing-remote'));
  assert.equal(execute('inspect', { fetch: false }, cwd).status, 'ready');
  const moved = execute('create', { type: 'feat', name: 'again', base: 'main', sha: '0'.repeat(40) }, cwd);
  assert.equal(moved.status, 'failed');
});

test('fetch: {fetch:false} still stops on a merge or rebase in progress', (t) => {
  const cwd = fixture(t);
  fs.mkdirSync(path.join(cwd, '.git', 'rebase-merge'));
  assert.equal(execute('inspect', { fetch: false }, cwd).status, 'failed');
});

test('fetch: runs with no terminal prompt and no credential manager window (E10)', (t) => {
  const env = fetchEnvironment(fixture(t));
  assert.equal(env.GIT_TERMINAL_PROMPT, '0');
  assert.equal(env.GCM_INTERACTIVE, 'never');
});

test('suggested base labels are short, collision-safe and mapped to exact references', () => {
  const skill = fs.readFileSync(path.resolve(__dirname, '../skills/universal/new-change-branch/SKILL.md'), 'utf8');
  const step = skill.split('## 2. Select and resolve the base')[1].split('## 3. Create once and verify')[0];
  assert.match(step, /strip only the leading `refs\/heads\/` or `refs\/remotes\/` for display/);
  assert.match(step, /`main` or `origin\/main`/);
  assert.match(step, /When short names coincide[\s\S]*localized `local` or `remote` qualifiers/);
  assert.match(step, /check the complete inventory, including other pages/);
  assert.match(step, /Map each option back\s+to its full, exact reference and pass that reference as `\{base\}`/);
  assert.match(step, /presentation exception only for suggested branch-base options/);
  assert.match(step, /general verbatim-identifier rule elsewhere and the helper's returned data/);
  assert.match(step, /Accept a free-text base unchanged by this display rule/);
  assert.match(step, /Present `inspect.bases` in its returned order/);
  assert.doesNotMatch(step, /Display exact reference\s+values/);
});

test('instruction checks cover context questions, native pickers, safety and both harness projections', () => {
  const skill = fs.readFileSync(path.resolve(__dirname, '../skills/universal/new-change-branch/SKILL.md'), 'utf8');
  for (const pattern of [/explicit user request/, /relevant conversation context/,
    /Ask only for missing or ambiguous/, /references describe different/, /Preserve the selected identifier exactly/,
    /AskUserQuestion/, /opencode.*question/, /free-text/, /paginate/, /never automatically choose a base/i,
    /safe-operations/, /tool-resolution.md/, /`git fetch --prune`/, /`\{"fetch": false\}`/, /`inspect\.fetch\.failed`/,
    /`base` and\s+`create` never fetch/, /without calling `create`/,
    /never discard work or automatically stash/, /Do not clean up or retry automatically/]) assert.match(skill, pattern);
  const repoRoot = path.resolve(__dirname, '..');
  for (const harness of ['claude', 'opencode']) {
    const destinationRoot = Object.fromEntries(['agents', 'commands', 'config', 'sai', 'skills', 'root'].map(key => [key, path.join(os.tmpdir(), 'new-change-branch-projection', harness, key)]));
    const entries = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot });
    for (const source of ['skills/universal/new-change-branch/SKILL.md', 'sai/tools/new-change-branch.js']) {
      const entry = entries.find(e => e.sourcePath === path.join(repoRoot, source)
        || (source.endsWith('SKILL.md') && e.destinationPath === path.join(destinationRoot.skills, 'new-change-branch', 'SKILL.md')));
      assert.ok(entry, `${harness}: ${source}`);
    }
    const projected = entries.find(e => e.destinationPath === path.join(destinationRoot.skills, 'new-change-branch', 'SKILL.md')).sourceText;
    if (harness === 'claude') assert.match(projected, /^allowed-tools: .*Bash\(\*\)|^allowed-tools: .*\bBash\b/m, 'the Claude Code skill carries its compiled grants');
    else assert.doesNotMatch(projected, /allowed-tools/, 'opencode takes its rules from the primary agent');
    assert.doesNotMatch(projected, /\{\{capability/);
  }
  assert.equal(manifest.capabilities.assignments.commands['new-change-branch'], 'new-change-branch-command');
  const profile = manifest.capabilities.profiles['new-change-branch-command'];
  assert.equal(profile.question, true);
  assert.ok(profile.skills.includes('safe-operations'));
  assert.deepEqual(profile.shell, ['*']);
});

test('classify: a change branch is one whose name starts with a type prefix, and it reads no repository state', () => {
  const { CHANGE_BRANCH_TYPES } = require('../sai/tools/new-change-branch');
  assert.deepEqual(CHANGE_BRANCH_TYPES, ['feat', 'fix', 'docs', 'chore']);
  const repo = path.join(__dirname, '..');
  for (const branch of ['feat/698_archive', 'fix/x', 'docs/y', 'chore/z']) {
    assert.deepEqual(execute('classify', { branch }, repo), { status: 'ready', branch, change_branch: true }, branch);
  }
  for (const branch of ['main', 'feature/x', 'featx', 'release/feat/1']) {
    assert.equal(execute('classify', { branch }, repo).change_branch, false, branch);
  }
  assert.equal(execute('classify', {}, repo).status, 'failed');
});
