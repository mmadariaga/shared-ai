'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { spawnSync } = require('child_process');

const { loadInstallManifest, expandInstallManifest } = require('../bin/install-manifest.js');
const { parsePorcelain, deriveBranch } = require('../sai/tools/worktree.js');

const REPO_ROOT = path.join(__dirname, '..');
const TOOL = path.join(REPO_ROOT, 'sai', 'tools', 'worktree.js');

function git(args, cwd) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout;
}

function tool(args, cwd) {
  const result = spawnSync(process.execPath, [TOOL, ...args, '--json', '--cwd', cwd], { cwd, encoding: 'utf8' });
  let payload = null;
  if (result.stdout.trim()) {
    try {
      payload = JSON.parse(result.stdout);
    } catch (err) {
      assert.fail(`tool stdout was not JSON: ${result.stdout}`);
    }
  }
  return { status: result.status, payload, stderr: result.stderr };
}

function makeRepo() {
  const parent = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sai-worktree-'));
  const repo = path.join(parent, 'demo');
  fs.mkdirSync(repo);
  git(['init', '-b', 'main'], repo);
  git(['config', 'user.email', 'test@example.com'], repo);
  git(['config', 'user.name', 'Test'], repo);
  fs.writeFileSync(path.join(repo, 'README.md'), 'demo\n');
  git(['add', '.'], repo);
  git(['commit', '-m', 'init'], repo);
  return { parent, repo };
}

function cleanup(parent) {
  fs.rmSync(parent, { recursive: true, force: true });
}

test('the manifest projects sai tools to both harnesses', () => {
  const manifest = loadInstallManifest(REPO_ROOT);
  const rule = manifest.projections.find(projection => projection.id === 'sai-tools');
  assert.deepEqual(rule, {
    id: 'sai-tools',
    source: 'sai/tools',
    destination: { class: 'sai', path: 'tools' },
    harnesses: ['claude', 'opencode'],
    strategy: 'copy',
    recursive: true,
    include: ['**/*.js'],
    ownership: 'managed',
    drift: 'content',
  });
  assert.equal(manifest.projections.filter(projection => projection.source === 'sai/tools').length, 1);
});

test('both harnesses receive every tool as a managed content-tracked file', () => {
  const manifest = loadInstallManifest(REPO_ROOT);
  const sources = fs.readdirSync(path.join(REPO_ROOT, 'sai', 'tools')).filter(name => name.endsWith('.js'));
  assert.ok(sources.includes('worktree.js'));
  assert.ok(sources.includes('check-delta-headers.js'), 'the pre-existing tool is projected too');

  for (const harness of ['claude', 'opencode']) {
    const destinationRoot = {
      sai: path.join('/root', harness, 'sai'),
      commands: path.join('/root', harness, 'commands'),
      agents: path.join('/root', harness, 'agents'),
      skills: path.join('/root', harness, 'skills'),
      config: path.join('/root', harness, 'config'),
      root: path.join('/root', harness),
    };
    const projected = expandInstallManifest(manifest, { harness, repoRoot: REPO_ROOT, destinationRoot })
      .filter(item => item.id === 'sai-tools');
    assert.deepEqual(
      projected.map(item => path.basename(item.destinationPath)).sort(),
      [...sources].sort(),
    );
    for (const item of projected) {
      assert.equal(item.ownership, 'managed');
      assert.equal(item.drift, 'content');
      assert.equal(path.basename(path.dirname(item.destinationPath)), 'tools');
    }
  }
});

test('porcelain parsing keeps a detached entry branchless instead of inventing one', () => {
  const entries = parsePorcelain([
    'worktree /a/demo',
    'HEAD 1111111111111111111111111111111111111111',
    'branch refs/heads/main',
    '',
    'worktree /a/demo.worktree-1',
    'HEAD 2222222222222222222222222222222222222222',
    'detached',
    '',
  ].join('\n'));
  assert.equal(entries.length, 2);
  assert.equal(entries[0].branch, 'main');
  assert.equal(entries[1].branch, null);
  assert.equal(entries[1].path, '/a/demo.worktree-1');
});

test('branch derivation strips only a leading main-repo-name prefix', () => {
  assert.equal(deriveBranch('demo.worktree-3', 'demo'), 'worktree-3');
  assert.equal(deriveBranch('feature-x', 'demo'), 'feature-x');
  assert.equal(deriveBranch('demo.', 'demo'), 'demo.');
});

test('inventory marks main and current, and create takes the free slot beside the main worktree', () => {
  const { parent, repo } = makeRepo();
  try {
    const first = tool(['inventory'], repo);
    assert.equal(first.status, 0);
    assert.equal(first.payload.worktrees.length, 1);
    assert.equal(first.payload.worktrees[0].isMain, true);
    assert.equal(first.payload.worktrees[0].isCurrent, true);
    assert.equal(first.payload.worktrees[0].deletable, false);
    assert.equal(first.payload.mainBranch, 'main');
    assert.equal(first.payload.mainRepoName, 'demo');
    assert.equal(first.payload.proposedName, 'demo.worktree-1');
    assert.equal(first.payload.proposedBranch, 'worktree-1');

    const created = tool(['create'], repo);
    assert.equal(created.status, 0);
    assert.equal(created.payload.branch, 'worktree-1');
    assert.equal(created.payload.indexing, undefined, 'create never runs the indexing pass itself');
    assert.match(created.payload.indexAnnouncement, /^codegraph init is about to run in /);
    assert.ok(created.payload.indexAnnouncement.includes(created.payload.path));
    assert.equal(fs.realpathSync.native(path.dirname(created.payload.path)), fs.realpathSync.native(parent));

    const second = tool(['inventory'], repo);
    assert.equal(second.payload.proposedName, 'demo.worktree-2');
    const linked = second.payload.worktrees.find(entry => entry.name === 'demo.worktree-1');
    assert.equal(linked.deletable, true);
    assert.equal(linked.branch, 'worktree-1');

    // A dirty target is refused without --force, and the refusal mutates nothing.
    fs.writeFileSync(path.join(created.payload.path, 'scratch.txt'), 'unsaved\n');
    const refused = tool(['remove', created.payload.path], repo);
    assert.equal(refused.status, 1);
    assert.equal(refused.payload.reason, 'dirty');
    assert.ok(refused.payload.statusLines.some(line => line.includes('scratch.txt')));
    assert.ok(fs.existsSync(created.payload.path));

    const removed = tool(['remove', created.payload.path, '--force'], repo);
    assert.equal(removed.status, 0);
    assert.equal(removed.payload.forced, true);
    assert.equal(removed.payload.branch, 'worktree-1');
    assert.equal(removed.payload.branchDeletionApplicable, true);
    assert.ok(!fs.existsSync(created.payload.path));

    // The branch still exists, so slot 1 is not free until it is deleted.
    assert.equal(tool(['inventory'], repo).payload.proposedName, 'demo.worktree-2');
    assert.equal(tool(['delete-branch', 'worktree-1'], repo).status, 0);
    assert.equal(tool(['inventory'], repo).payload.proposedName, 'demo.worktree-1');

    // The main and current worktree, and an unregistered path, are all refused.
    const own = tool(['remove', repo], repo);
    assert.equal(own.status, 1);
    assert.equal(own.payload.reason, 'not-deletable');
    const stranger = tool(['remove', path.join(parent, 'nowhere')], repo);
    assert.equal(stranger.status, 1);
    assert.equal(stranger.payload.reason, 'not-registered');
  } finally {
    cleanup(parent);
  }
});

test('create refuses a separator, a traversal, an existing directory, an invalid refname, and a taken branch', () => {
  const { parent, repo } = makeRepo();
  try {
    const cases = [
      ['nested/child', 'invalid-name'],
      ['..', 'invalid-name'],
      ['bad~name', 'invalid-branch'],
      ['main', 'branch-exists'],
    ];
    for (const [name, reason] of cases) {
      const refused = tool(['create', name], repo);
      assert.equal(refused.status, 1, `expected refusal for ${name}`);
      assert.equal(refused.payload.refused, true);
      assert.equal(refused.payload.reason, reason, `unexpected reason for ${name}`);
    }

    fs.mkdirSync(path.join(parent, 'taken'));
    const occupied = tool(['create', 'taken'], repo);
    assert.equal(occupied.status, 1);
    assert.equal(occupied.payload.reason, 'directory-exists');
    assert.equal(fs.readdirSync(path.join(parent, 'taken')).length, 0, 'a refusal mutates nothing');
  } finally {
    cleanup(parent);
  }
});

test('delete-branch refuses an unmerged branch and a skipped merge check without --force', () => {
  const { parent, repo } = makeRepo();
  try {
    git(['checkout', '-q', '-b', 'unmerged'], repo);
    fs.writeFileSync(path.join(repo, 'work.txt'), 'work\n');
    git(['add', '.'], repo);
    git(['commit', '-q', '-m', 'work'], repo);
    git(['checkout', '-q', 'main'], repo);
    git(['branch', 'merged-branch'], repo);

    const missing = tool(['delete-branch', 'no-such-branch'], repo);
    assert.equal(missing.status, 1);
    assert.equal(missing.payload.reason, 'branch-missing');

    const merged = tool(['delete-branch', 'merged-branch'], repo);
    assert.equal(merged.status, 0);
    assert.equal(merged.payload.merged, true);
    assert.equal(merged.payload.forced, false);

    const refused = tool(['delete-branch', 'unmerged'], repo);
    assert.equal(refused.status, 1);
    assert.equal(refused.payload.reason, 'unmerged');
    assert.equal(refused.payload.mergeCheckSkipped, false);
    assert.ok(git(['branch', '--list', 'unmerged'], repo).trim().length > 0, 'a refusal mutates nothing');

    // With the main worktree detached there is no branch to compare against.
    git(['checkout', '-q', '--detach'], repo);
    const skipped = tool(['delete-branch', 'unmerged'], repo);
    assert.equal(skipped.status, 1);
    assert.equal(skipped.payload.reason, 'merge-check-skipped');
    assert.equal(skipped.payload.mergeCheckSkipped, true);

    const forced = tool(['delete-branch', 'unmerged', '--force'], repo);
    assert.equal(forced.status, 0);
    assert.equal(forced.payload.forced, true);
    assert.equal(forced.payload.merged, null);
    assert.equal(forced.payload.mergeCheckSkipped, true);
  } finally {
    cleanup(parent);
  }
});

test('only create announces the indexing pass, and the pass reports exactly one result line', () => {
  const { parent, repo } = makeRepo();
  try {
    const created = tool(['create'], repo);
    assert.equal(created.status, 0);

    // The pass is a separate call, so the pre-announcement can precede it.
    const indexed = tool(['index', created.payload.path], repo);
    assert.equal(indexed.status, 0);
    assert.ok(['created', 'unavailable', 'failed'].includes(indexed.payload.indexing.status));
    assert.equal(indexed.payload.indexing.message.split(String.fromCharCode(10)).length, 1, 'exactly one result line');
    assert.ok(fs.existsSync(created.payload.path), 'the pass never rolls the worktree back');

    // Delete-side calls and inventory re-renders carry no announcement at all.
    for (const call of [['inventory'], ['remove', created.payload.path]]) {
      const payload = tool(call, repo).payload;
      assert.equal(payload.indexAnnouncement, undefined, `${call[0]} must not announce indexing`);
      assert.equal(payload.indexing, undefined, `${call[0]} must not run indexing`);
    }
    const branch = tool(['delete-branch', 'worktree-1'], repo).payload;
    assert.equal(branch.indexAnnouncement, undefined);
    assert.equal(branch.indexing, undefined);
  } finally {
    cleanup(parent);
  }
});

function branchPresent(branch, repo) {
  return spawnSync('git', ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`], { cwd: repo }).status === 0;
}

test('destroy force-removes a matching worktree and then force-deletes its branch', () => {
  const { parent, repo } = makeRepo();
  try {
    const created = tool(['create'], repo).payload;
    // Dirty and unmerged: both steps need the force destroy always applies.
    fs.writeFileSync(path.join(created.path, 'scratch.txt'), 'unsaved\n');
    git(['-C', created.path, 'commit', '--allow-empty', '-m', 'unmerged'], repo);

    const destroyed = tool(['destroy', created.path, '--branch', 'worktree-1'], repo);
    assert.equal(destroyed.status, 0, destroyed.stderr);
    assert.equal(destroyed.payload.ok, true);
    assert.equal(destroyed.payload.action, 'destroy');
    assert.deepEqual(destroyed.payload.removed, [
      { type: 'worktree', path: created.path },
      { type: 'branch', branch: 'worktree-1' },
    ]);
    assert.deepEqual(destroyed.payload.remaining, []);
    assert.equal(destroyed.payload.command, null);
    assert.ok(!fs.existsSync(created.path));
    assert.equal(branchPresent('worktree-1', repo), false);
    assert.equal(tool(['inventory'], repo).payload.worktrees.length, 1);
  } finally {
    cleanup(parent);
  }
});

test('destroy removes nothing when the path or the branch does not match a registered worktree', () => {
  const { parent, repo } = makeRepo();
  try {
    const created = tool(['create'], repo).payload;
    git(['branch', 'other'], repo);
    const cases = [
      { args: [created.path, '--branch', 'other'], registered: true, registeredBranch: 'worktree-1' },
      { args: [path.join(parent, 'nowhere'), '--branch', 'worktree-1'], registered: false, registeredBranch: null },
    ];
    for (const { args, registered, registeredBranch } of cases) {
      const refused = tool(['destroy', ...args], repo);
      assert.equal(refused.status, 1, JSON.stringify(args));
      assert.equal(refused.payload.ok, false);
      assert.equal(refused.payload.refused, true);
      assert.equal(refused.payload.reason, 'mismatch');
      assert.equal(refused.payload.registered, registered);
      assert.equal(refused.payload.registeredBranch, registeredBranch);
      assert.deepEqual(refused.payload.removed, []);
      assert.equal(refused.payload.command, null);
    }
    assert.ok(fs.existsSync(created.path));
    assert.equal(branchPresent('worktree-1', repo), true);
    assert.equal(branchPresent('other', repo), true);

    // The main worktree matches its own branch but is never removable: nothing is removed.
    const own = tool(['destroy', repo, '--branch', 'main'], repo);
    assert.equal(own.status, 1);
    assert.equal(own.payload.reason, 'remove-failed');
    assert.equal(own.payload.failedReason, 'not-deletable');
    assert.deepEqual(own.payload.removed, []);
    assert.equal(own.payload.remaining.length, 2);
    assert.equal(own.payload.command, null, 'no forced command is handed out for the main worktree');
    assert.equal(branchPresent('main', repo), true);

    // The current worktree is never removable either, and gets no forced command.
    const current = tool(['destroy', created.path, '--branch', 'worktree-1'], created.path);
    assert.equal(current.status, 1);
    assert.equal(current.payload.failedReason, 'not-deletable');
    assert.deepEqual(current.payload.removed, []);
    assert.equal(current.payload.command, null);
    assert.ok(fs.existsSync(created.path));
    assert.equal(branchPresent('worktree-1', repo), true);

    const missingBranch = spawnSync(process.execPath, [TOOL, 'destroy', created.path, '--json', '--cwd', repo], { encoding: 'utf8' });
    assert.equal(missingBranch.status, 2, 'a missing --branch is a usage error');
    assert.ok(fs.existsSync(created.path));
  } finally {
    cleanup(parent);
  }
});

test('destroy reports a partial cleanup when the branch deletion fails, without retrying', () => {
  const { parent, repo } = makeRepo();
  try {
    const created = tool(['create'], repo).payload;
    // A second worktree on the same branch makes git refuse the branch deletion
    // after the first worktree is gone.
    const twin = path.join(parent, 'demo.twin');
    git(['worktree', 'add', '--force', twin, 'worktree-1'], repo);

    const partial = tool(['destroy', created.path, '--branch', 'worktree-1'], repo);
    assert.equal(partial.status, 1, partial.stderr);
    assert.equal(partial.payload.ok, false);
    assert.equal(partial.payload.reason, 'delete-branch-failed');
    assert.equal(partial.payload.failedStep, 'delete-branch');
    assert.deepEqual(partial.payload.removed, [{ type: 'worktree', path: created.path }]);
    assert.deepEqual(partial.payload.remaining, [{ type: 'branch', branch: 'worktree-1' }]);
    assert.match(partial.payload.command, /^git -C \S+ branch -D worktree-1$/);
    assert.ok(!fs.existsSync(created.path));
    assert.equal(branchPresent('worktree-1', repo), true);
  } finally {
    cleanup(parent);
  }
});

test('an unknown sub-command is a usage error, not a refusal', () => {
  const unknown = spawnSync(process.execPath, [TOOL, 'frobnicate', '--json'], { encoding: 'utf8' });
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /unknown sub-command/);
});

test('the worktree card drives the tool instead of re-deriving its checks', () => {
  const card = fs.readFileSync(path.join(REPO_ROOT, 'sai', 'commands', 'worktree', 'body.md'), 'utf8');
  assert.match(card, /node <tool-path> <sub-command> \[arguments\] --json --cwd <invoking-directory>/);
  // The tool path comes from the single tool-resolution policy, which the card always loads.
  assert.match(card, /^Fetch `@sai\/policies\/tool-resolution\.md`$/m);
  assert.ok(!card.includes('Fetch? `@sai/policies/tool-resolution.md`'), 'tool-resolution loads unconditionally');
  const resolution = fs.readFileSync(path.join(REPO_ROOT, 'sai', 'policies', 'tool-resolution.md'), 'utf8');
  // The policy resolves tools through the fetch tool's path mode and lists no fixed home candidate.
  assert.ok(resolution.includes('`sai/tools/<name>`'), 'tool-resolution must name the sai/tools/<name> subpath');
  assert.match(resolution, /fetch tool in path mode/);
  assert.match(resolution, /CLAUDE_CONFIG_DIR/);
  assert.match(resolution, /opencode debug paths/);
  assert.ok(!resolution.includes('`~/.claude/sai/tools/<name>`'), 'no fixed ~/.claude candidate is listed');
  // The Create flow announces the indexing pass before running it, and only there.
  const createStep = card.slice(card.indexOf('## Step 3'), card.indexOf('## Step 4'));
  const deleteStep = card.slice(card.indexOf('## Step 4'));
  const announcement = createStep.indexOf('indexAnnouncement');
  const pass = createStep.indexOf('run `index <path>`');
  assert.ok(announcement >= 0, 'Step 3 must print the pre-announcement');
  assert.ok(pass > announcement, 'the pre-announcement must precede the indexing pass');
  assert.match(createStep, /single one-line result\s+notice/);
  assert.ok(!deleteStep.includes('indexAnnouncement'), 'the Delete flow never announces indexing');
  assert.ok(!deleteStep.includes('index <path>'), 'the Delete flow never runs the indexing pass');
  for (const sub of ['inventory', 'create', 'remove', 'delete-branch']) {
    assert.ok(card.includes(`\`${sub}`), `the card must name the ${sub} sub-command`);
  }
  assert.match(card, /\*\*Exit 1\*\*: the tool refused and nothing was mutated/);
  assert.match(card, /verbatim/);
  assert.match(card, /`Create`, `Delete`, `Exit`/);
  // The prose does not restate the checks the tool owns.
  assert.ok(!/git worktree list --porcelain/.test(card));
  assert.ok(!/git check-ref-format/.test(card));
  assert.ok(!/merge-base --is-ancestor/.test(card));
});

function subHelp(sub) {
  const result = spawnSync(process.execPath, [TOOL, sub, '--help'], { encoding: 'utf8' });
  assert.equal(result.status, 0, `${sub} --help failed: ${result.stderr}`);
  return result.stdout;
}

function assertKeysInHelp(sub, payload, topHelp) {
  const help = `${subHelp(sub)}\n${topHelp}`;
  for (const key of Object.keys(payload)) {
    assert.ok(new RegExp(`\\b${key}\\b`).test(help), `${sub} --help must name the result field ${key}`);
  }
}

test('worktree.js --help names every payload field and refusal reason it emits', () => {
  const top = spawnSync(process.execPath, [TOOL, '--help'], { encoding: 'utf8' });
  assert.equal(top.status, 0);
  const topHelp = top.stdout;
  assert.match(topHelp, /Exit codes: 0 = .*1 = refused.*2 = usage error/);

  // Every refusal reason the tool can throw appears in the help of a sub-command that throws it.
  const source = fs.readFileSync(TOOL, 'utf8');
  const reasons = new Set([...source.matchAll(/new Refusal\(\s*'([a-z-]+)'/g)].map(match => match[1]));
  for (const reason of ['remove-failed', 'delete-branch-failed']) reasons.add(reason);
  const allSubHelp = ['inventory', 'create', 'index', 'remove', 'delete-branch', 'destroy'].map(subHelp).join('\n');
  for (const reason of reasons) {
    assert.ok(new RegExp(`\\b${reason}\\b`).test(allSubHelp), `some sub-command --help must name the refusal reason ${reason}`);
  }

  // Each sub-command's own Refusal reasons line names the reasons it can throw.
  const owners = {
    create: ['invalid-name', 'directory-exists', 'invalid-branch', 'branch-exists', 'git-refused'],
    remove: ['not-registered', 'not-deletable', 'dirty', 'git-refused'],
    'delete-branch': ['branch-missing', 'unmerged', 'merge-check-skipped', 'git-refused'],
    destroy: ['mismatch', 'remove-failed', 'delete-branch-failed'],
  };
  for (const [sub, owned] of Object.entries(owners)) {
    const line = subHelp(sub).split('\n').find(text => text.includes('Refusal reasons:')) || '';
    for (const reason of owned) {
      assert.ok(new RegExp(`\\b${reason}\\b`).test(line), `${sub} --help Refusal reasons must name ${reason}`);
    }
  }
  assert.deepEqual([...reasons].sort(), [...new Set(Object.values(owners).flat())].sort());

  const { parent, repo } = makeRepo();
  try {
    const inventory = tool(['inventory'], repo);
    assert.equal(inventory.status, 0);
    assertKeysInHelp('inventory', inventory.payload, topHelp);
    assertKeysInHelp('inventory', inventory.payload.worktrees[0], topHelp);

    const created = tool(['create'], repo);
    assert.equal(created.status, 0);
    assertKeysInHelp('create', created.payload, topHelp);
    const existing = tool(['create', path.basename(created.payload.path)], repo);
    assert.equal(existing.status, 1);
    assertKeysInHelp('create', existing.payload, topHelp);

    const indexed = tool(['index', created.payload.path], repo);
    assert.equal(indexed.status, 0);
    assertKeysInHelp('index', indexed.payload, topHelp);
    assertKeysInHelp('index', indexed.payload.indexing, topHelp);

    fs.writeFileSync(path.join(created.payload.path, 'dirty.txt'), 'x\n');
    const dirty = tool(['remove', created.payload.path], repo);
    assert.equal(dirty.status, 1);
    assert.equal(dirty.payload.reason, 'dirty');
    assertKeysInHelp('remove', dirty.payload, topHelp);
    const removed = tool(['remove', created.payload.path, '--force'], repo);
    assert.equal(removed.status, 0);
    assertKeysInHelp('remove', removed.payload, topHelp);

    const branch = created.payload.branch;
    const worktreeCommit = tool(['create', 'side'], repo);
    assert.equal(worktreeCommit.status, 0);
    fs.writeFileSync(path.join(worktreeCommit.payload.path, 'side.txt'), 'side\n');
    git(['add', '.'], worktreeCommit.payload.path);
    git(['commit', '-m', 'side'], worktreeCommit.payload.path);
    assert.equal(tool(['remove', worktreeCommit.payload.path], repo).status, 0);
    const unmerged = tool(['delete-branch', 'side'], repo);
    assert.equal(unmerged.status, 1);
    assert.equal(unmerged.payload.reason, 'unmerged');
    assertKeysInHelp('delete-branch', unmerged.payload, topHelp);
    const deleted = tool(['delete-branch', branch], repo);
    assert.equal(deleted.status, 0);
    assertKeysInHelp('delete-branch', deleted.payload, topHelp);

    git(['checkout', '--detach'], repo);
    const skipped = tool(['delete-branch', 'side'], repo);
    assert.equal(skipped.status, 1);
    assert.equal(skipped.payload.reason, 'merge-check-skipped');
    assertKeysInHelp('delete-branch', skipped.payload, topHelp);
    const forced = tool(['delete-branch', 'side', '--force'], repo);
    assert.equal(forced.status, 0);
    assertKeysInHelp('delete-branch', forced.payload, topHelp);

    const destroyTarget = tool(['create'], repo);
    assert.equal(destroyTarget.status, 0);
    const mismatch = tool(['destroy', destroyTarget.payload.path, '--branch', 'nope'], repo);
    assert.equal(mismatch.status, 1);
    assertKeysInHelp('destroy', mismatch.payload, topHelp);
    const destroyed = tool(['destroy', destroyTarget.payload.path, '--branch', destroyTarget.payload.branch], repo);
    assert.equal(destroyed.status, 0);
    assertKeysInHelp('destroy', destroyed.payload, topHelp);
  } finally {
    cleanup(parent);
  }
});

test('the retired worktree instructions are recognized for removal on both harnesses', () => {
  const crypto = require('node:crypto');
  const manifest = loadInstallManifest(REPO_ROOT);
  const retirement = manifest.retirements.find(r => r.id === 'retired-worktree-instructions');
  assert.ok(retirement, 'the manifest declares retired-worktree-instructions');
  assert.deepEqual(retirement.destination, { class: 'sai', path: 'commands/worktree/instructions.md' });
  assert.deepEqual(retirement.harnesses, ['claude', 'opencode']);
  // The managed hashes are those of every committed version of the retired file, under both of its paths.
  const hashes = new Set();
  for (const file of ['sai/commands/worktree/instructions.md', 'sai/instructions/worktree.md']) {
    const log = spawnSync('git', ['log', '--format=%H', '--', file], { cwd: REPO_ROOT, encoding: 'utf8' });
    for (const commit of log.stdout.split('\n').filter(Boolean)) {
      const shown = spawnSync('git', ['show', `${commit}:${file}`], { cwd: REPO_ROOT });
      if (shown.status === 0) hashes.add(crypto.createHash('sha256').update(shown.stdout).digest('hex'));
    }
  }
  if (hashes.size) assert.deepEqual([...hashes].sort(), [...retirement.managedHashes].sort());
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'sai', 'commands', 'worktree', 'instructions.md')), false);
});
