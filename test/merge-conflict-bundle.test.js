'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const merge = require('../sai/tools/merge');

const TOOL = path.join(__dirname, '..', 'sai/tools/merge.js');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const BOM = Buffer.from([0xEF, 0xBB, 0xBF]);

function git(cwd, args, allowedFailure = false) {
  const run = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (!allowedFailure) assert.equal(run.status, 0, run.stderr);
  return run;
}

// `versions` maps a path to its [base, source, target] contents; null leaves the path absent.
function conflicted(t, versions, { setup = () => {}, prepare = {} } = {}) {
  const parent = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sai-merge-bundle-'));
  const cwd = path.join(parent, 'repo');
  fs.mkdirSync(cwd);
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  git(cwd, ['init', '-b', 'main']);
  git(cwd, ['config', 'user.name', 'Test']);
  git(cwd, ['config', 'user.email', 'test@example.com']);
  git(cwd, ['config', 'core.autocrlf', 'false']);
  setup(cwd);
  const put = index => {
    for (const [name, contents] of Object.entries(versions)) {
      if (contents[index] === null) fs.rmSync(path.join(cwd, name), { force: true });
      else fs.writeFileSync(path.join(cwd, name), contents[index]);
    }
    prepare[index]?.(cwd);
    git(cwd, ['add', '-A']);
  };
  put(0); git(cwd, ['commit', '-m', 'base']);
  git(cwd, ['checkout', '-b', 'feature']);
  put(1); git(cwd, ['commit', '-m', 'source subject', '-m', 'source body']);
  git(cwd, ['checkout', 'main']);
  put(2); git(cwd, ['commit', '-m', 'target subject']);
  assert.equal(git(cwd, ['merge', '--no-ff', '--no-commit', 'refs/heads/feature'], true).status, 1);
  const record = path.join(parent, 'snapshot.json');
  const view = cli(cwd, ['conflicts', '--record', record]).payload;
  return { parent, cwd, record, recordHash: view.record_hash, snapshot: JSON.parse(fs.readFileSync(record, 'utf8')) };
}

function cli(cwd, args, input = '') {
  const run = spawnSync(process.execPath, [TOOL, ...args, '--json', '--cwd', cwd], { input });
  return { status: run.status, payload: JSON.parse(run.stdout.toString('utf8')) };
}

const lines = (value, count = 12) => {
  const pad = Array.from({ length: count }, (_, i) => `keep ${i}`).join('\n');
  return `head\n${pad}\nvalue=${value}\n${pad}\ntail\n`;
};
const reference = fixture => ['--record', fixture.record, '--record-hash', fixture.recordHash];

test('the bundle carries each region with its three versions, bounded context and both sides\' commit messages', t => {
  const fixture = conflicted(t, { 'f.txt': [lines('base'), lines('source'), lines('target')] });
  const result = cli(fixture.cwd, ['bundle', ...reference(fixture)]);
  assert.equal(result.status, 0);
  const [file] = result.payload.data.files;
  assert.equal(file.conflict_category, 'text');
  assert.equal(file.resolution, 'regions-or-whole-side');
  assert.deepEqual([file.encoding, file.eol], ['utf-8', 'lf']);
  assert.deepEqual(file.sides_present, { base: true, ours: true, theirs: true });
  const [region] = file.regions;
  assert.equal(region.conflict_id, fixture.snapshot.data.files[0].regions[0].conflict_id);
  assert.deepEqual([region.ours, region.base, region.theirs], ['value=target\n', 'value=base\n', 'value=source\n']);
  assert.equal(region.base_from, 'mapped');
  assert.equal(region.start_line, 14);
  assert.equal(region.context_before, 'keep 9\nkeep 10\nkeep 11\n');
  assert.equal(region.context_after, 'keep 0\nkeep 1\nkeep 2\n');
  assert.deepEqual(file.commits.ours.messages.map(item => item.subject), ['target subject']);
  assert.deepEqual(file.commits.theirs.messages.map(item => [item.subject, item.body]), [['source subject', 'source body']]);
  assert.equal(result.payload.data.sides.theirs, git(fixture.cwd, ['rev-parse', 'MERGE_HEAD']).stdout.trim());
  // The bundle is bounded: no whole file travels with it.
  assert.ok(!JSON.stringify(result.payload).includes('keep 5'));
  const wide = merge.bundle(fixture.cwd, fixture.snapshot, 0).data.files[0].regions[0];
  assert.deepEqual([wide.context_before, wide.context_after], ['', '']);
  assert.throws(() => merge.bundle(fixture.cwd, fixture.snapshot, 21), /--context/);
});

test('the bundle maps the base through earlier edits and takes it from diff3 markers when Git wrote them', t => {
  const shifted = value => `added by target\n${lines(value)}`;
  const mapped = conflicted(t, { 'f.txt': [lines('base'), lines('source'), shifted('target')] });
  const region = merge.bundle(mapped.cwd, mapped.snapshot).data.files[0].regions[0];
  assert.deepEqual([region.base, region.base_from], ['value=base\n', 'mapped']);

  const diff3 = conflicted(t, { 'f.txt': [lines('base'), lines('source'), lines('target')] },
    { setup: cwd => git(cwd, ['config', 'merge.conflictStyle', 'diff3']) });
  const marked = merge.bundle(diff3.cwd, diff3.snapshot).data.files[0].regions[0];
  assert.deepEqual([marked.ours, marked.base, marked.theirs, marked.base_from], ['value=target\n', 'value=base\n', 'value=source\n', 'markers']);

  const added = conflicted(t, { 'new.txt': [null, 'source\n', 'target\n'], 'keep.txt': ['x\n', 'x\n', 'x\n'] });
  const both = merge.bundle(added.cwd, added.snapshot).data.files[0];
  assert.deepEqual([both.regions[0].base, both.regions[0].base_from, both.sides_present.base], [null, 'unavailable', false]);
});

test('conflicts with no text to compare appear with their category and no content', t => {
  const binary = value => Buffer.from([0, 1, 2, value, 0, 255]);
  const fixture = conflicted(t, {
    'image.bin': [binary(1), binary(2), binary(3)],
    'gone.txt': [lines('base'), null, lines('target')],
    'removed.txt': [lines('original'), '<<<<<<< HEAD\nexample\n=======\nfixture\n>>>>>>> feature\n', null],
    'moved.txt': [lines('moved', 20), null, null],
  }, { prepare: {
    1: cwd => fs.writeFileSync(path.join(cwd, 'moved-source.txt'), lines('moved', 20)),
    2: cwd => fs.writeFileSync(path.join(cwd, 'moved-target.txt'), lines('moved', 20)),
  } });
  const files = Object.fromEntries(merge.bundle(fixture.cwd, fixture.snapshot).data.files.map(file => [file.path, file]));
  assert.equal(files['image.bin'].conflict_category, 'binary');
  assert.equal(files['gone.txt'].conflict_category, 'deleted-on-one-side');
  assert.deepEqual(files['gone.txt'].sides_present, { base: true, ours: true, theirs: false });
  assert.equal(files['removed.txt'].conflict_category, 'deleted-on-one-side');
  assert.deepEqual(files['removed.txt'].sides_present, { base: true, ours: false, theirs: true });
  for (const name of ['moved.txt', 'moved-source.txt', 'moved-target.txt']) assert.equal(files[name].conflict_category, 'renamed', name);
  for (const file of Object.values(files)) {
    assert.equal(file.resolution, 'whole-side-only', file.path);
    assert.deepEqual(file.regions, [], file.path);
    assert.ok(!('encoding' in file), file.path);
  }
});

test('a file whose encoding cannot be determined admits only a whole-side choice', t => {
  const latin1 = value => Buffer.from(lines(`caf\xE9 ${value}`), 'latin1');
  const fixture = conflicted(t, { 'legacy.txt': [latin1('base'), latin1('source'), latin1('target')] });
  const [file] = merge.bundle(fixture.cwd, fixture.snapshot).data.files;
  assert.equal(file.conflict_category, 'encoding-undetermined');
  assert.equal(file.resolution, 'whole-side-only');
  assert.deepEqual(file.regions, []);
  const id = fixture.snapshot.data.files[0].regions[0].conflict_id;
});

const resolutionSource = (path_, regions) => ({ changed_files: [path_], source_hash: null,
  payload: { selected_contextual_decisions: [], files: [{ path: path_, category: 'code', source: 'authored', regions, decisions: [] }] } });

