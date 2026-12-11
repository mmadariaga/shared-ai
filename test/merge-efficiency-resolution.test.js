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

const { git, fixture, launch, resolution, writeAuthored, cli } = require('./helpers/merge-efficiency');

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

test('collision frontier groups all suffixes in one family and escalates uncertain survival', t => {
  const { cwd } = fixture(t);
  fs.mkdirSync(path.join(cwd, 'docs/adr'), { recursive: true });
  fs.mkdirSync(path.join(cwd, 'docs/ddr'), { recursive: true });
  for (const name of ['docs/adr/0010-target.md', 'docs/adr/0010a-older.md', 'docs/ddr/0010-other-family.md', 'docs/adr/0011-old-a.md', 'docs/adr/0011-old-b.md']) {
    fs.writeFileSync(path.join(cwd, name), '# Existing ' + name + '\n');
  }
  git(cwd, ['add', 'docs']); git(cwd, ['commit', '-m', 'target records']);
  git(cwd, ['checkout', 'feature']);
  fs.mkdirSync(path.join(cwd, 'docs/adr'), { recursive: true });
  fs.writeFileSync(path.join(cwd, 'docs/adr/0010-source.md'), '# New source decision\n');
  git(cwd, ['add', 'docs']); git(cwd, ['commit', '-m', 'source record']); git(cwd, ['checkout', 'main']);
  const { provenance, snapshot } = launch(cwd);
  assert.deepEqual(provenance.data.source_introduced_records, ['docs/adr/0010-source.md']);
  assert.throws(() => merge.collision(cwd, provenance), /final resolved integration/);
  writeAuthored(cwd, snapshot); git(cwd, ['add', 'f.txt']);
  const result = merge.collision(cwd, provenance);
  assert.equal(result.data.applicability, 'needs-judgment');
  assert.deepEqual(result.data.groups, [{ key: 'adr:0010', paths: ['docs/adr/0010-source.md', 'docs/adr/0010-target.md', 'docs/adr/0010a-older.md'] }]);
  fs.renameSync(path.join(cwd, 'docs/adr/0010-source.md'), path.join(cwd, 'docs/adr/0010-renamed.md'));
  assert.equal(merge.collision(cwd, provenance).data.reason, 'reconcile-survival-or-rename');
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

test('conflict snapshot protects Git-combined content, not either stage whole file', t => {
  const { cwd } = fixture(t, true);
  const { snapshot } = launch(cwd);
  const before = Buffer.from(snapshot.data.files[0].before, 'base64').toString();
  assert.match(before, /target-extra/); assert.match(before, /source-extra/);
  assert.deepEqual(snapshot.data.files[0].stage_checkout_preserves_combined_content, { 2: false, 3: false });
  const result = resolution(snapshot);
  writeAuthored(cwd, snapshot);
  assert.equal(merge.checkResolution(cwd, snapshot, result.original, result.decisions).outcome, 'success');
  const written = fs.readFileSync(path.join(cwd, 'f.txt'), 'utf8');
  assert.match(written, /target-extra/); assert.match(written, /source-extra/); assert.match(written, /value=resolved/);
  fs.writeFileSync(path.join(cwd, 'f.txt'), written.replace('source-extra', 'lost-content'));
  assert.match(merge.checkResolution(cwd, snapshot, result.original, result.decisions).errors.join('\n'), /outside regions/);
});

test('whole-stage selection that discards automatically combined content is rejected before checkout', t => {
  const { cwd } = fixture(t, true);
  const { snapshot } = launch(cwd);
  const result = resolution(snapshot, 'git-ours', '', false);
  assert.match(merge.checkResolution(cwd, snapshot, result.original, []).errors.join('\n'), /discards Git-combined content/);
});

test('original envelopes, exact inventories and semantic confirmations are validated', t => {
  const { cwd } = fixture(t);
  const { snapshot } = launch(cwd);
  const result = resolution(snapshot);
  writeAuthored(cwd, snapshot);
  const check = original => merge.checkResolution(cwd, snapshot, original, result.decisions);
  assert.equal(check(result.original).outcome, 'success');
  const changed = JSON.parse(result.original);
  delete changed.changed_files;
  assert.throws(() => check(JSON.stringify(changed)), /changed_files/);
  assert.throws(() => check(JSON.stringify(result.payload)), /status|summary/);
  assert.equal(merge.checkResolution(cwd, snapshot, result.original, [{ ...result.decisions[0], decision: 'ours' }]).outcome, 'failure');
  const missing = { ...result.payload, files: [] };
  changed.changed_files = ['f.txt']; changed.summary = '## Complete resolution payload\n' + JSON.stringify(missing);
  assert.match(check(JSON.stringify(changed)).errors.join('\n'), /incomplete affected/);
  const duplicate = { ...result.payload, files: [...result.payload.files, ...result.payload.files] };
  changed.summary = '## Complete resolution payload\n' + JSON.stringify(duplicate);
  assert.match(check(JSON.stringify(changed)).errors.join('\n'), /duplicate file/);
});

test('unexpected writes and index changes reject a resolution without mutating Git', t => {
  const { cwd } = fixture(t);
  const { snapshot } = launch(cwd);
  const result = resolution(snapshot);
  writeAuthored(cwd, snapshot);
  fs.writeFileSync(path.join(cwd, 'unrelated.txt'), 'unauthorized');
  assert.match(merge.checkResolution(cwd, snapshot, result.original, result.decisions).errors.join('\n'), /unrelated content changed/);
  fs.writeFileSync(path.join(cwd, 'unrelated.txt'), 'preserve me\n');
  git(cwd, ['add', 'f.txt']);
  assert.match(merge.checkResolution(cwd, snapshot, result.original, result.decisions).errors.join('\n'), /snapshot HEAD\/index\/operation is stale/);
});

test('safe Git-sourced resolution stays untouched until coordinator checkout and is independently checked', t => {
  const { cwd } = fixture(t);
  const { snapshot } = launch(cwd);
  const result = resolution(snapshot, 'git-ours', '', false);
  assert.equal(merge.checkResolution(cwd, snapshot, result.original, []).outcome, 'success');
  git(cwd, ['checkout', '--ours', '--', 'f.txt']);
  assert.equal(merge.checkResolution(cwd, snapshot, result.original, [], 'materialized').outcome, 'success');
  assert.equal(merge.checkResolution(cwd, snapshot, result.original, [], 'authored').outcome, 'failure');
});

test('snapshot CLI uses exact external references, refuses overwrite and verifies retained hashes', t => {
  const { cwd, parent } = fixture(t);
  launch(cwd);
  const filename = path.join(parent, 'snapshot.json');
  const captured = cli(cwd, ['conflicts', '--record', filename]);
  assert.equal(captured.status, 0);
  assert.equal(captured.payload.record_hash, hash(fs.readFileSync(filename)));
  assert.equal(captured.payload.data.files[0].before, undefined);
  assert.equal(cli(cwd, ['conflicts', '--record', filename]).status, 2);
  assert.equal(cli(cwd, ['conflicts', '--record', path.join(cwd, 'bad.json')]).status, 2);
  const snapshot = JSON.parse(fs.readFileSync(filename));
  const result = resolution(snapshot);
  writeAuthored(cwd, snapshot);
  const source = path.join(parent, 'worker.json'); const confirmed = path.join(parent, 'decisions.json');
  fs.writeFileSync(source, result.original); fs.writeFileSync(confirmed, JSON.stringify(result.decisions));
  const args = ['resolution', '--record', filename, '--record-hash', captured.payload.record_hash, '--source', source, '--confirmed', confirmed];
  assert.equal(cli(cwd, args).status, 0);
  fs.appendFileSync(filename, '\n');
  assert.match(cli(cwd, args).payload.error, /changed snapshot hash/);
});

test('explicit correction ranges work after staging and protect everything outside the authorized fix', t => {
  const { cwd } = fixture(t);
  const { snapshot } = launch(cwd);
  writeAuthored(cwd, snapshot); git(cwd, ['add', 'f.txt']);
  const bytes = fs.readFileSync(path.join(cwd, 'f.txt'));
  const start = bytes.indexOf('value=resolved');
  const authorized = [{ path: 'f.txt', category: 'code', before_hash: hash(bytes), regions: [{ start, end: start + 'value=resolved\n'.length, conflict_id: 'code:f.txt#1' }] }];
  const correction = merge.correction(cwd, authorized);
  const result = resolution(correction, 'authored', 'value=fixed\n', false);
  writeAuthored(cwd, correction, 'value=fixed\n');
  assert.equal(merge.checkResolution(cwd, correction, result.original, []).outcome, 'success');
  assert.throws(() => merge.correction(cwd, authorized), /preimage changed/);
});
