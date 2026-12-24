'use strict';

// Merge tool: provenance, collisions, conflict snapshots and resolutions. Split from one suite so the files run in parallel.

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

const { git, fixture, launch, resolution, reportFor, writeAuthored, cli } = require('./helpers/merge-efficiency');

test('provenance is immutable historical evidence and collision absence is mechanical', t => {
  const { cwd } = fixture(t);
  const { provenance } = launch(cwd);
  assert.equal(merge.valid(cwd, provenance).outcome, 'failure');
  assert.deepEqual(provenance.data.source_introduced_records, []);
  const snapshot = merge.conflicts(cwd);
  writeAuthored(cwd, snapshot); git(cwd, ['add', 'f.txt']);
  const collision = merge.collision(cwd, provenance);
  assert.equal(collision.data.applicability, 'not-applicable');
  assert.equal(collision.data.reason, 'no-source-introduced-records');
  assert.deepEqual(collision.data.groups, []);
  assert.equal(git(cwd, ['rev-parse', 'HEAD']).stdout.trim(), provenance.data.target_sha);
});

test('collision plans the whole group by introduction order and keeps the other family apart', t => {
  const { cwd } = fixture(t);
  fs.mkdirSync(path.join(cwd, 'docs/adr'), { recursive: true });
  fs.mkdirSync(path.join(cwd, 'docs/ddr'), { recursive: true });
  for (const name of ['docs/adr/0010-target.md', 'docs/ddr/0010-other-family.md']) fs.writeFileSync(path.join(cwd, name), '# Existing ' + name + '\n');
  git(cwd, ['add', 'docs']); git(cwd, ['commit', '-m', 'target records', '--date', '2026-01-01T00:00:00Z']);
  git(cwd, ['checkout', 'feature']);
  fs.mkdirSync(path.join(cwd, 'docs/adr'), { recursive: true });
  fs.writeFileSync(path.join(cwd, 'docs/adr/0010-source.md'), '# ADR 0010: New source decision\n');
  git(cwd, ['add', 'docs']); git(cwd, ['commit', '-m', 'source record', '--date', '2026-02-01T00:00:00Z']); git(cwd, ['checkout', 'main']);
  const { provenance, snapshot } = launch(cwd);
  assert.deepEqual(provenance.data.source_introduced_records, ['docs/adr/0010-source.md']);
  assert.throws(() => merge.collision(cwd, provenance), /final resolved integration/);
  writeAuthored(cwd, snapshot); git(cwd, ['add', 'f.txt']);
  const result = merge.collision(cwd, provenance);
  assert.equal(result.data.applicability, 'repair-required');
  assert.deepEqual(result.data.groups, [{ key: 'adr:0010', paths: ['docs/adr/0010-source.md', 'docs/adr/0010-target.md'] }]);
  assert.deepEqual(result.data.renames.map(item => [item.old_path, item.new_path, item.introduction_anchor]),
    [['docs/adr/0010-target.md', 'docs/adr/0010a-target.md', 'target_sha'], ['docs/adr/0010-source.md', 'docs/adr/0010b-source.md', 'source_sha']]);
  assert.equal(result.data.renames[1].new_h1, '# ADR 0010b: New source decision');
});

test('a record the resolution renamed survives at its resolved path, and one it deleted drops out', t => {
  const { cwd } = fixture(t);
  fs.mkdirSync(path.join(cwd, 'docs/adr'), { recursive: true });
  fs.writeFileSync(path.join(cwd, 'docs/adr/0011-target.md'), '# Existing target decision\n');
  git(cwd, ['add', 'docs']); git(cwd, ['commit', '-m', 'target record']);
  git(cwd, ['checkout', 'feature']);
  fs.mkdirSync(path.join(cwd, 'docs/adr'), { recursive: true });
  fs.writeFileSync(path.join(cwd, 'docs/adr/0010-source.md'), '# A long enough source decision body\nwith several lines\nso rename detection pairs it\n');
  fs.writeFileSync(path.join(cwd, 'docs/adr/0012-dropped.md'), '# Dropped\n');
  git(cwd, ['add', 'docs']); git(cwd, ['commit', '-m', 'source records']); git(cwd, ['checkout', 'main']);
  const { provenance, snapshot } = launch(cwd);
  writeAuthored(cwd, snapshot); git(cwd, ['add', 'f.txt']);
  git(cwd, ['mv', 'docs/adr/0010-source.md', 'docs/adr/0011-source.md']);
  git(cwd, ['rm', '-qf', 'docs/adr/0012-dropped.md']);
  const result = merge.collision(cwd, provenance);
  assert.equal(result.data.applicability, 'repair-required');
  assert.deepEqual(result.data.groups, [{ key: 'adr:0011', paths: ['docs/adr/0011-source.md', 'docs/adr/0011-target.md'] }]);
  assert.deepEqual(result.data.dropped, ['docs/adr/0012-dropped.md']);
});

test('operation detection follows git-path in linked worktrees instead of assuming a .git directory', t => {
  const { cwd, parent } = fixture(t);
  const worktree = path.join(parent, 'linked');
  git(cwd, ['worktree', 'add', '--detach', worktree, 'HEAD']);
  const location = git(worktree, ['rev-parse', '--git-path', 'rebase-merge']).stdout.trim();
  fs.mkdirSync(path.resolve(worktree, location));
  const receipt = merge.preflight(worktree);
  assert.equal(receipt.data.rebase_in_progress, true);
  assert.equal(receipt.data.merge_in_progress, false);
});

test('a leftover REBASE_HEAD alone reports no rebase in progress', t => {
  const { cwd } = fixture(t);
  const leftover = path.resolve(cwd, git(cwd, ['rev-parse', '--git-path', 'REBASE_HEAD']).stdout.trim());
  fs.writeFileSync(leftover, `${git(cwd, ['rev-parse', 'HEAD']).stdout.trim()}
`);
  assert.equal(merge.preflight(cwd).data.rebase_in_progress, false);
  assert.equal(merge.status(cwd).data.rebase_in_progress, false);
});

