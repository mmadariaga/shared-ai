'use strict';

// `to-pr.js target`: the read-only publication target (branch and remote) of a working tree.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const tool = require('../sai/tools/to-pr');

const script = path.join(__dirname, '..', 'sai', 'tools', 'to-pr.js');

function repository(t, remotes = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'to-pr-target-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
  git('init', '-q', '-b', 'feature');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'initial');
  for (const name of remotes) git('remote', 'add', name, `https://example.com/${name}/repo.git`);
  return { dir, git };
}

function cli(args) {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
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
