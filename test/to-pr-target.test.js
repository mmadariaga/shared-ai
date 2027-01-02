'use strict';

// `to-pr.js target` and `authorization-target`: read-only publication target lookups of a working tree.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const tool = require('../sai/tools/to-pr');
const manifest = require('../sai/install-manifest.json');

const root = path.resolve(__dirname, '..');
const script = path.join(root, 'sai', 'tools', 'to-pr.js');

function repository(t, remotes = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'to-pr-target-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
  git('init', '-q', '-b', 'feature');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'initial');
  for (const name of remotes) git('remote', 'add', name, `https://example.com/${name}/repo.git`);
  return { dir, git };
}

function cli(args, entry = script) {
  const result = spawnSync(process.execPath, [entry, ...args], { encoding: 'utf8' });
  return { status: result.status, json: JSON.parse(result.stdout) };
}

test('the current branch takes its configured remote, even with several remotes', t => {
  const { dir, git } = repository(t, ['origin', 'fork']);
  git('config', 'branch.feature.remote', 'fork');
  const result = cli(['target', '--cwd', dir]);
  assert.equal(result.status, 0);
  assert.deepEqual(result.json, { branch: 'feature', remote: 'fork', detached: false, remote_error: null });
  assert.deepEqual(Object.keys(result.json), ['branch', 'remote', 'detached', 'remote_error']);
});

test('the current branch without a configured remote takes the only remote', t => {
  const { dir } = repository(t, ['origin']);
  assert.deepEqual(tool.target({ cwd: dir }), { branch: 'feature', remote: 'origin', detached: false, remote_error: null });
});

test('two remotes and no configured remote leave remote null and name why', t => {
  const { dir } = repository(t, ['origin', 'fork']);
  const result = tool.target({ cwd: dir });
  assert.equal(result.branch, 'feature');
  assert.equal(result.remote, null);
  assert.match(result.remote_error, /no configured remote.*2 remotes \(fork, origin\)/);
  const none = repository(t, []);
  assert.deepEqual(tool.target({ cwd: none.dir }), { branch: 'feature', remote: null, detached: false, remote_error: 'the repository has no remote' });
});

test('a detached HEAD has no branch and no remote', t => {
  const { dir, git } = repository(t, ['origin']);
  git('checkout', '-q', '--detach');
  const result = cli(['target', '--cwd', dir]);
  assert.equal(result.status, 0);
  assert.equal(result.json.branch, null);
  assert.equal(result.json.detached, true);
  assert.equal(result.json.remote, null);
  assert.equal(typeof result.json.remote_error, 'string');
});

test('--pending-branch names the branch and takes the only remote, never the current branch\'s configuration', t => {
  const { dir, git } = repository(t, ['origin']);
  git('checkout', '-q', '--detach');
  assert.deepEqual(cli(['target', '--cwd', dir, '--pending-branch', 'feat/add-export']).json, { branch: 'feat/add-export', remote: 'origin', detached: false, remote_error: null });
  git('remote', 'add', 'fork', 'https://example.com/fork/repo.git');
  const several = tool.target({ cwd: dir, pendingBranch: 'feat/add-export' });
  assert.equal(several.remote, null);
  assert.match(several.remote_error, /pending branch has no configured remote/);
});

test('--pending-branch accepts a quoted placeholder branch literally', t => {
  const { dir } = repository(t, ['origin']);
  const result = cli(['target', '--cwd', dir, '--pending-branch', 'feat/<id>_add_export']);
  assert.equal(result.status, 0);
  assert.deepEqual(result.json, { branch: 'feat/<id>_add_export', remote: 'origin', detached: false, remote_error: null });
  assert.equal(tool.target({ cwd: dir, pendingBranch: 'feat/<id>_add_export' }).branch, 'feat/<id>_add_export');
});

test('target --help shows its usage and output fields; a missing --cwd is a usage error, a non-repository is blocked', t => {
  const help = cli(['target', '--help']);
  assert.equal(help.status, 0);
  assert.equal(help.json.usage, 'Usage: node sai/tools/to-pr.js target --cwd <root> [--pending-branch <name>]');
  assert.ok(help.json.notes.some(line => line.includes('"remote_error"')));
  assert.equal(cli(['target']).status, 2);
  const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'to-pr-target-plain-'));
  t.after(() => fs.rmSync(plain, { recursive: true, force: true }));
  const blocked = cli(['target', '--cwd', plain]);
  assert.equal(blocked.status, 2);
  assert.equal(blocked.json.status, 'blocked');
});

const registry = require('../skills/universal/to-pr/providers/registry.json');
function stubbedIo(cwd, provider) {
  return {
    cwd,
    registry,
    run(command, args) {
      if (command === 'git') {
        const result = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
        if (result.status !== 0) throw new Error(`git ${args[0]}: ${result.stderr || `exit ${result.status}`}`);
        return result.stdout;
      }
      if (provider === 'github') {
        assert.equal(command, 'gh');
        return JSON.stringify({ id: 9, html_url: 'https://github.com/team/repo', default_branch: 'main', private: false, archived: false });
      }
      assert.equal(command, 'glab');
      return JSON.stringify({ id: 9, web_url: 'https://gitlab.com/team/repo', path_with_namespace: 'team/repo', default_branch: 'main', visibility: 'private', archived: false });
    },
  };
}

for (const provider of ['github', 'gitlab']) {
  test(`authorization-target resolves and returns the exact ${provider} target in one call`, async t => {
    const { dir, git } = repository(t, []);
    const host = provider === 'github' ? 'github.com' : 'gitlab.com';
    git('remote', 'add', 'origin', `https://${host}/team/repo.git`);
    const io = stubbedIo(dir, provider);
    const run = io.run;
    const calls = [];
    io.run = (command, args) => {
      calls.push([command, ...args]);
      return run(command, args);
    };
    const result = await tool.authorizationTarget({ cwd: dir }, io);
    assert.equal(calls.filter(call => call[1] === '--no-optional-locks' && call[2] === 'status').length, 2);
    assert.equal(calls.filter(call => call[1] === 'remote' && call.includes('--all')).length, 1);
    assert.deepEqual(Object.keys(result), ['branch', 'remote', 'reason', 'repository', 'base', 'authorized_target']);
    assert.deepEqual(result, {
      branch: 'feature',
      remote: 'origin',
      reason: null,
      repository: `https://${host}/team/repo`,
      base: 'main',
      authorized_target: {
        provider,
        host,
        repository_id: 9,
        source: 'feature',
        base: 'main',
        remote: 'origin',
        push_url: `https://${host}/team/repo.git`,
      },
    });
  });
}

test('authorization-target reports detached HEAD and missing remote with reasons and null evidence', t => {
  const detached = repository(t, ['origin']);
  detached.git('checkout', '-q', '--detach');
  const head = cli(['authorization-target', '--cwd', detached.dir]);
  assert.equal(head.status, 0);
  assert.equal(head.json.branch, null);
  assert.equal(head.json.remote, null);
  assert.match(head.json.reason, /detached/i);
  assert.equal(head.json.repository, null);
  assert.equal(head.json.base, null);
  assert.equal(head.json.authorized_target, null);
  const none = repository(t, []);
  const missing = cli(['authorization-target', '--cwd', none.dir]);
  assert.equal(missing.status, 0);
  assert.equal(missing.json.branch, 'feature');
  assert.equal(missing.json.remote, null);
  assert.match(missing.json.reason, /no remote/);
  assert.equal(missing.json.authorized_target, null);
});

test('authorization-target reports an unreadable branch cause and an unresolved provider reason', async t => {
  const broken = repository(t, ['origin']);
  fs.writeFileSync(path.join(broken.dir, '.git', 'HEAD'), 'ref: refs/heads/\n');
  const unreadable = cli(['authorization-target', '--cwd', broken.dir]);
  assert.equal(unreadable.status, 0);
  assert.equal(unreadable.json.branch, null);
  assert.equal(unreadable.json.remote, null);
  assert.equal(unreadable.json.authorized_target, null);
  assert.match(unreadable.json.reason, /symbolic-ref|HEAD/i);

  const selfHosted = repository(t, []);
  selfHosted.git('remote', 'add', 'origin', 'https://git.example.com/team/repo.git');
  const unresolved = await tool.authorizationTarget({ cwd: selfHosted.dir }, stubbedIo(selfHosted.dir, 'github'));
  assert.equal(unresolved.branch, 'feature');
  assert.equal(unresolved.remote, 'origin');
  assert.equal(unresolved.authorized_target, null);
  assert.match(unresolved.reason, /provider is ambiguous/);
});

test('authorization-target and destination require one matching push URL', async t => {
  const { dir, git } = repository(t, []);
  git('remote', 'add', 'origin', 'https://github.com/team/repo.git');
  git('remote', 'set-url', '--push', 'origin', 'https://github.com/team/repo.git');
  git('remote', 'set-url', '--push', '--add', 'origin', 'https://github.com/other/repo.git');
  const result = await tool.authorizationTarget({ cwd: dir }, stubbedIo(dir, 'github'));
  assert.equal(result.authorized_target, null);
  assert.equal(result.repository, 'https://github.com/team/repo');
  assert.equal(result.base, 'main');
  assert.match(result.reason, /single push URL/);
  await assert.rejects(
    () => tool.destination({
      provider: 'github', repository: 'team/repo', remote: 'origin', authorized_target: {
        provider: 'github', host: 'github.com', repository_id: 9, source: 'feature', base: 'main', remote: 'origin',
        push_url: 'https://github.com/team/repo.git',
      },
    }, stubbedIo(dir, 'github')),
    /single authorized push URL/,
  );
});

test('authorization-target refuses a changed source branch', async t => {
  const { dir, git } = repository(t, []);
  git('remote', 'add', 'origin', 'https://github.com/team/repo.git');
  const io = stubbedIo(dir, 'github');
  const run = io.run;
  io.run = (command, args, input) => command === 'git' && args[0] === 'symbolic-ref' ? 'other\n' : run(command, args, input);
  const result = await tool.authorizationTarget({ cwd: dir }, io);
  assert.equal(result.authorized_target, null);
  assert.match(result.reason, /active branch changed/);
});

test('authorization-target --help documents the result contract; a missing --cwd is a usage error', t => {
  const help = cli(['authorization-target', '--help']);
  assert.equal(help.status, 0);
  assert.equal(help.json.usage, 'Usage: node sai/tools/to-pr.js authorization-target --cwd <root>');
  const notes = help.json.notes.join('\n');
  for (const field of ['"branch"', '"remote"', '"reason"', '"repository"', '"base"', '"authorized_target"']) {
    assert.ok(notes.includes(field), `notes name ${field}`);
  }
  assert.ok(help.json.examples.some(line => line.includes('authorization-target --cwd')));
  assert.equal(cli(['authorization-target']).status, 2);
});

test('the installed layouts resolve the bundled registry and run the advertised target lookup', t => {
  const { dir, git } = repository(t);
  git('remote', 'add', 'origin', 'https://example.net/team/repo.git');
  for (const harness of ['claude', 'opencode']) {
    const config = path.join(dir, `.${harness}`);
    for (const id of ['sai-tools', 'to-pr-references']) {
      const projection = manifest.projections.find(item => item.id === id);
      assert.ok(projection.harnesses.includes(harness));
      const target = path.join(config, projection.destination.class, projection.destination.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.cpSync(path.join(root, projection.source), target, { recursive: true });
    }
    const entry = path.join(config, 'sai/tools/to-pr.js');
    const help = cli(['authorization-target', '--help'], entry).json;
    const args = help.examples[0].split(' ').slice(2);
    args[args.indexOf('/path/to/repo')] = dir;
    const result = cli(args, entry);
    assert.equal(result.status, 0);
    assert.deepEqual(result.json, {
      branch: 'feature', remote: 'origin', reason: 'the provider is ambiguous for unknown hosts example.net',
      repository: null, base: null, authorized_target: null,
    });
  }
});

test('target and authorization-target accept a relative --cwd resolved from the run directory; an empty one is rejected', t => {
  const { dir } = repository(t, ['origin']);
  const run = args => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', cwd: dir });
  const relative = run(['target', '--cwd', '.']);
  assert.equal(relative.status, 0);
  assert.deepEqual(JSON.parse(relative.stdout), { branch: 'feature', remote: 'origin', detached: false, remote_error: null });
  assert.equal(JSON.parse(run(['target', '--cwd', dir]).stdout).branch, 'feature');
  const authorization = run(['authorization-target', '--cwd', '.']);
  assert.equal(JSON.parse(authorization.stdout).branch, 'feature');
  assert.throws(() => tool.target({ cwd: '' }), /--cwd must be/);
  assert.equal(run(['target', '--cwd', '']).status !== 0, true);
  assert.equal(run(['authorization-target', '--cwd', '']).status !== 0, true);
});
