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
    'moved.txt': [lines('moved', 20), null, null],
  }, { prepare: {
    1: cwd => fs.writeFileSync(path.join(cwd, 'moved-source.txt'), lines('moved', 20)),
    2: cwd => fs.writeFileSync(path.join(cwd, 'moved-target.txt'), lines('moved', 20)),
  } });
  const files = Object.fromEntries(merge.bundle(fixture.cwd, fixture.snapshot).data.files.map(file => [file.path, file]));
  assert.equal(files['image.bin'].conflict_category, 'binary');
  assert.equal(files['gone.txt'].conflict_category, 'deleted-on-one-side');
  assert.deepEqual(files['gone.txt'].sides_present, { base: true, ours: true, theirs: false });
  for (const name of ['moved.txt', 'moved-source.txt', 'moved-target.txt']) assert.equal(files[name].conflict_category, 'renamed', name);
  for (const file of Object.values(files)) {
    assert.equal(file.resolution, 'whole-side-only', file.path);
    assert.deepEqual(file.regions, [], file.path);
    assert.ok(!('encoding' in file), file.path);
  }
  const rejected = cli(fixture.cwd, ['write', ...reference(fixture)], JSON.stringify({ conflict_id: 'code:gone.txt#1', text: 'x\n' }));
  assert.equal(rejected.status, 1);
  assert.match(rejected.payload.errors[0], /unknown region/);
});

test('a file whose encoding cannot be determined admits only a whole-side choice', t => {
  const latin1 = value => Buffer.from(lines(`caf\xE9 ${value}`), 'latin1');
  const fixture = conflicted(t, { 'legacy.txt': [latin1('base'), latin1('source'), latin1('target')] });
  const [file] = merge.bundle(fixture.cwd, fixture.snapshot).data.files;
  assert.equal(file.conflict_category, 'encoding-undetermined');
  assert.equal(file.resolution, 'whole-side-only');
  assert.deepEqual(file.regions, []);
  const before = fs.readFileSync(path.join(fixture.cwd, 'legacy.txt'));
  const id = fixture.snapshot.data.files[0].regions[0].conflict_id;
  const rejected = cli(fixture.cwd, ['write', ...reference(fixture)], JSON.stringify({ conflict_id: id, text: 'value=resolved\n' }));
  assert.equal(rejected.status, 1);
  assert.match(rejected.payload.errors[0], /encoding undetermined; whole-side choice only: legacy\.txt/);
  assert.deepEqual(fs.readFileSync(path.join(fixture.cwd, 'legacy.txt')), before);
});

test('the write keeps the file\'s BOM, encoding and line endings whatever the text arrives with', t => {
  const crlf = value => Buffer.concat([BOM, Buffer.from(`título=${value}\r\nsecond\r\nthird\r\n`)]);
  const fixture = conflicted(t, { 'bom.txt': [crlf('base'), crlf('source'), crlf('target')] });
  const [captured] = fixture.snapshot.data.files;
  assert.equal(captured.regions[0].start, 0, 'a first-line conflict puts the marker before the BOM');
  const [file] = merge.bundle(fixture.cwd, fixture.snapshot).data.files;
  assert.deepEqual([file.encoding, file.eol], ['utf-8-bom', 'crlf']);
  assert.equal(file.regions[0].ours, 'título=target\r\n');

  // The text arrives with LF, its own BOM, and as UTF-16 with BOM from the shell.
  const text = '﻿título=resuelto\nañadido\n';
  const id = captured.regions[0].conflict_id;
  const utf16 = Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(JSON.stringify({ conflict_id: id, text }), 'utf16le')]);
  const written = cli(fixture.cwd, ['write', ...reference(fixture)], utf16);
  assert.equal(written.status, 0, JSON.stringify(written.payload));
  const expected = Buffer.concat([BOM, Buffer.from('título=resuelto\r\nañadido\r\nsecond\r\nthird\r\n')]);
  assert.deepEqual(fs.readFileSync(path.join(fixture.cwd, 'bom.txt')), expected);
  assert.deepEqual(written.payload.written, [{ path: 'bom.txt', conflict_ids: [id], encoding: 'utf-8-bom', eol: 'crlf', hash: hash(expected), pending: [] }]);

  // The existing resolution check validates the tool's write from the same text.
  const payload = { selected_contextual_decisions: [], files: [{ path: 'bom.txt', category: 'code', source: 'authored',
    regions: [{ conflict_id: id, text }], decisions: [] }] };
  const source = { payload, changed_files: ['bom.txt'], source_hash: null };
  assert.equal(merge.checkResolution(fixture.cwd, fixture.snapshot, source, []).outcome, 'success');

  const lf = conflicted(t, { 'f.txt': [lines('base'), lines('source'), lines('target')] });
  const lfId = lf.snapshot.data.files[0].regions[0].conflict_id;
  assert.equal(cli(lf.cwd, ['write', ...reference(lf)], JSON.stringify({ conflict_id: lfId, text: 'value=resolved\r\n' })).status, 0);
  assert.equal(fs.readFileSync(path.join(lf.cwd, 'f.txt'), 'utf8'), lines('resolved'));
});

test('regions are written one call at a time or together, and a region can be rewritten', t => {
  const two = (a, b) => `${lines(a)}${lines(b)}`;
  const fixture = conflicted(t, { 'f.txt': [two('base', 'base'), two('source', 'source'), two('target', 'target')] });
  const [first, second] = fixture.snapshot.data.files[0].regions.map(region => region.conflict_id);
  const target = path.join(fixture.cwd, 'f.txt');
  const one = cli(fixture.cwd, ['write', ...reference(fixture)], JSON.stringify({ conflict_id: second, text: 'value=two\n' }));
  assert.deepEqual(one.payload.written[0].pending, [first]);
  const both = cli(fixture.cwd, ['write', ...reference(fixture)], JSON.stringify([{ conflict_id: first, text: 'value=one\n' }, { conflict_id: second, text: 'value=second\n' }]));
  assert.deepEqual(both.payload.written[0].pending, []);
  assert.equal(fs.readFileSync(target, 'utf8'), two('one', 'second'));

  // A change the tool did not make stops the next write.
  fs.appendFileSync(target, 'stray\n');
  const stray = fs.readFileSync(target);
  const blocked = cli(fixture.cwd, ['write', ...reference(fixture)], JSON.stringify({ conflict_id: first, text: 'value=again\n' }));
  assert.equal(blocked.status, 1);
  assert.match(blocked.payload.errors[0], /file changed outside the tool: f\.txt/);
  assert.deepEqual(fs.readFileSync(target), stray);
});

test('a rejected write places nothing: markers, unknown regions and a changed record', t => {
  const fixture = conflicted(t, { 'f.txt': [lines('base'), lines('source'), lines('target')] });
  const id = fixture.snapshot.data.files[0].regions[0].conflict_id;
  const target = path.join(fixture.cwd, 'f.txt');
  const before = fs.readFileSync(target);
  const attempt = input => cli(fixture.cwd, ['write', ...reference(fixture)], JSON.stringify(input));
  for (const [input, pattern] of [
    [{ conflict_id: id, text: 'a\n<<<<<<< HEAD\nb\n' }, /conflict markers in text/],
    [{ conflict_id: id, text: 'a\n=======\nb\n' }, /conflict markers in text/],
    [{ conflict_id: 'code:f.txt#9', text: 'value=resolved\n' }, /unknown region: code:f\.txt#9/],
    [{ conflict_id: id }, /text required/],
    // One invalid item rejects the whole call, valid items included.
    [[{ conflict_id: id, text: 'value=resolved\n' }, { conflict_id: 'code:other.txt#1', text: 'x\n' }], /unknown region: code:other\.txt#1/],
  ]) {
    const result = attempt(input);
    assert.equal(result.status, 1);
    assert.equal(result.payload.outcome, 'failure');
    assert.deepEqual(result.payload.written, []);
    assert.match(result.payload.errors.join('\n'), pattern);
    assert.deepEqual(fs.readFileSync(target), before);
  }
  assert.ok(!fs.existsSync(`${fixture.record}.writes.json`));
  const changed = cli(fixture.cwd, ['write', '--record', fixture.record, '--record-hash', hash('other')], JSON.stringify({ conflict_id: id, text: 'x\n' }));
  assert.equal(changed.status, 2);
  assert.match(changed.payload.error, /missing or changed snapshot hash/);
  assert.deepEqual(fs.readFileSync(target), before);
});

test('the write serves coordinator-named correction ranges after staging', t => {
  const fixture = conflicted(t, { 'f.txt': [lines('base'), lines('source'), lines('target')] });
  const id = fixture.snapshot.data.files[0].regions[0].conflict_id;
  const target = path.join(fixture.cwd, 'f.txt');
  assert.equal(cli(fixture.cwd, ['write', ...reference(fixture)], JSON.stringify({ conflict_id: id, text: 'value=wrong\n' })).status, 0);
  git(fixture.cwd, ['add', 'f.txt']);
  const current = fs.readFileSync(target);
  const start = current.indexOf('value=wrong\n');
  const record = path.join(fixture.parent, 'correction.json');
  const view = cli(fixture.cwd, ['correction', '--record', record], JSON.stringify([{ path: 'f.txt', category: 'code',
    before_hash: hash(current), regions: [{ start, end: start + 'value=wrong\n'.length, conflict_id: id }] }])).payload;
  const corrected = cli(fixture.cwd, ['write', '--record', record, '--record-hash', view.record_hash], JSON.stringify({ conflict_id: id, text: 'value=right\n' }));
  assert.equal(corrected.status, 0, JSON.stringify(corrected.payload));
  assert.equal(fs.readFileSync(target, 'utf8'), lines('right'));
  assert.throws(() => merge.bundle(fixture.cwd, JSON.parse(fs.readFileSync(record, 'utf8'))), /not a correction snapshot/);
});

const resolutionSource = (path_, regions) => ({ changed_files: [path_], source_hash: null,
  payload: { selected_contextual_decisions: [], files: [{ path: path_, category: 'code', source: 'authored', regions, decisions: [] }] } });

test('a region is composed from named conflict sides and literal pieces, and the resolution check composes it again', t => {
  const dash = value => lines(`${value} — ${value}`);
  const fixture = conflicted(t, { 'f.txt': [dash('base'), dash('source'), dash('target')] });
  const id = fixture.snapshot.data.files[0].regions[0].conflict_id;
  const segments = [{ side: 'ours' }, { text: '# between\n' }, { side: 'theirs' }, { side: 'base' }];
  const written = cli(fixture.cwd, ['write', ...reference(fixture)], JSON.stringify({ conflict_id: id, segments }));
  assert.equal(written.status, 0, JSON.stringify(written.payload));
  assert.equal(fs.readFileSync(path.join(fixture.cwd, 'f.txt'), 'utf8'),
    lines('x').replace('value=x\n', 'value=target — target\n# between\nvalue=source — source\nvalue=base — base\n'));
  assert.equal(merge.checkResolution(fixture.cwd, fixture.snapshot, resolutionSource('f.txt', [{ conflict_id: id, segments }]), []).outcome, 'success');
  // The rewrite replaces the earlier entry: sides alone give the whole region back.
  assert.equal(cli(fixture.cwd, ['write', ...reference(fixture)], JSON.stringify({ conflict_id: id, segments: [{ side: 'theirs' }] })).status, 0);
  assert.equal(fs.readFileSync(path.join(fixture.cwd, 'f.txt'), 'utf8'), dash('source'));
});

test('composition follows the file\'s BOM and line endings and rejects a side the region lacks, writing nothing', t => {
  const crlf = value => Buffer.concat([BOM, Buffer.from(`título=${value}\r\nsecond\r\n`)]);
  const bom = conflicted(t, { 'bom.txt': [crlf('base'), crlf('source'), crlf('target')] });
  const bomId = bom.snapshot.data.files[0].regions[0].conflict_id;
  const done = cli(bom.cwd, ['write', ...reference(bom)], JSON.stringify({ conflict_id: bomId, segments: [{ side: 'ours' }, { text: 'añadido\n' }, { side: 'theirs' }] }));
  assert.equal(done.status, 0, JSON.stringify(done.payload));
  assert.deepEqual(fs.readFileSync(path.join(bom.cwd, 'bom.txt')),
    Buffer.concat([BOM, Buffer.from('título=target\r\nañadido\r\ntítulo=source\r\nsecond\r\n')]));

  const added = conflicted(t, { 'new.txt': [null, 'source\n', 'target\n'], 'keep.txt': ['x\n', 'x\n', 'x\n'] });
  const addedId = added.snapshot.data.files.find(file => file.path === 'new.txt').regions[0].conflict_id;
  const target = path.join(added.cwd, 'new.txt');
  const before = fs.readFileSync(target);
  const attempt = segments => cli(added.cwd, ['write', ...reference(added)], JSON.stringify({ conflict_id: addedId, segments }));
  for (const [segments, pattern] of [
    [[{ side: 'ours' }, { side: 'base' }], /side absent from region: base: /],
    [[{ side: 'middle' }], /unknown side in segment 0/],
    [[{ side: 'ours', text: 'x' }], /invalid segment 0/],
    [[{ text: 7 }], /invalid segment 0/],
    [[], /segments required/],
    [[{ text: '=======\n' }], /conflict markers in text/],
  ]) {
    const result = attempt(segments);
    assert.equal(result.status, 1, JSON.stringify(segments));
    assert.deepEqual(result.payload.written, []);
    assert.match(result.payload.errors.join('\n'), pattern);
    assert.deepEqual(fs.readFileSync(target), before);
  }
  const both = cli(added.cwd, ['write', ...reference(added)], JSON.stringify({ conflict_id: addedId, text: 'x\n', segments: [{ side: 'ours' }] }));
  assert.match(both.payload.errors.join('\n'), /exactly one of text or segments/);
  assert.ok(!fs.existsSync(`${added.record}.writes.json`));
  assert.equal(attempt([{ side: 'ours' }, { side: 'theirs' }]).status, 0);
  assert.equal(fs.readFileSync(target, 'utf8'), 'target\nsource\n');
});

test('a base piece takes the mapped base and a correction snapshot has no sides to compose', t => {
  const fixture = conflicted(t, { 'f.txt': [lines('base'), lines('source'), lines('target')] });
  const id = fixture.snapshot.data.files[0].regions[0].conflict_id;
  assert.equal(cli(fixture.cwd, ['write', ...reference(fixture)], JSON.stringify({ conflict_id: id, segments: [{ side: 'base' }] })).status, 0);
  assert.equal(fs.readFileSync(path.join(fixture.cwd, 'f.txt'), 'utf8'), lines('base'));
  git(fixture.cwd, ['add', 'f.txt']);
  const current = fs.readFileSync(path.join(fixture.cwd, 'f.txt'));
  const start = current.indexOf('value=base\n');
  const record = path.join(fixture.parent, 'correction.json');
  const view = cli(fixture.cwd, ['correction', '--record', record], JSON.stringify([{ path: 'f.txt', category: 'code',
    before_hash: hash(current), regions: [{ start, end: start + 'value=base\n'.length, conflict_id: id }] }])).payload;
  const side = cli(fixture.cwd, ['write', '--record', record, '--record-hash', view.record_hash], JSON.stringify({ conflict_id: id, segments: [{ side: 'ours' }] }));
  assert.equal(side.status, 1);
  assert.match(side.payload.errors[0], /side absent from region: ours/);
  const literal = cli(fixture.cwd, ['write', '--record', record, '--record-hash', view.record_hash], JSON.stringify({ conflict_id: id, segments: [{ text: 'value=' }, { text: 'fixed\n' }] }));
  assert.equal(literal.status, 0, JSON.stringify(literal.payload));
  assert.equal(fs.readFileSync(path.join(fixture.cwd, 'f.txt'), 'utf8'), lines('fixed'));
});

test('write --input reads a UTF-8 payload file, with or without a BOM, and never together with standard input', t => {
  const fixture = conflicted(t, { 'f.txt': [lines('base'), lines('source'), lines('target')] });
  const id = fixture.snapshot.data.files[0].regions[0].conflict_id;
  const payload = JSON.stringify({ conflict_id: id, text: 'value=em — dash “quoted” ñ\n' });
  const plain = path.join(fixture.parent, 'payload.json');
  const marked = path.join(fixture.parent, 'payload-bom.json');
  fs.writeFileSync(plain, payload);
  fs.writeFileSync(marked, Buffer.concat([BOM, Buffer.from(payload)]));
  for (const file of [plain, marked]) {
    const written = cli(fixture.cwd, ['write', ...reference(fixture), '--input', file]);
    assert.equal(written.status, 0, JSON.stringify(written.payload));
    assert.equal(fs.readFileSync(path.join(fixture.cwd, 'f.txt'), 'utf8'), lines('em — dash “quoted” ñ'));
  }
  // A payload redirected from a file on standard input is a second payload.
  const stdinFile = fs.openSync(plain, 'r');
  const run = spawnSync(process.execPath, [TOOL, 'write', ...reference(fixture), '--input', plain, '--json', '--cwd', fixture.cwd], { stdio: [stdinFile, 'pipe', 'pipe'] });
  fs.closeSync(stdinFile);
  assert.equal(run.status, 2);
  assert.match(JSON.parse(run.stdout.toString('utf8')).error, /--input or standard input, not both/);

  const invalid = path.join(fixture.parent, 'invalid.json');
  fs.writeFileSync(invalid, Buffer.concat([Buffer.from('{"conflict_id":"'), Buffer.from([0xFF]), Buffer.from('"}')]));
  assert.equal(cli(fixture.cwd, ['write', ...reference(fixture), '--input', invalid]).status, 2);
  assert.equal(cli(fixture.cwd, ['bundle', ...reference(fixture), '--input', plain]).status, 2);
});

test('write --input returns while standard input is an open pipe that is never written or closed', async t => {
  const fixture = conflicted(t, { 'f.txt': [lines('base'), lines('source'), lines('target')] });
  const id = fixture.snapshot.data.files[0].regions[0].conflict_id;
  const file = path.join(fixture.parent, 'payload.json');
  fs.writeFileSync(file, JSON.stringify({ conflict_id: id, text: 'value=open\n' }));
  const child = spawn(process.execPath, [TOOL, 'write', ...reference(fixture), '--input', file, '--json', '--cwd', fixture.cwd], { stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', chunk => { out += chunk; });
  const finished = new Promise(resolve => child.on('close', code => resolve(code)));
  const timer = new Promise(resolve => setTimeout(() => resolve('blocked'), 15000));
  const result = await Promise.race([finished, timer]);
  child.stdin.destroy();
  if (result === 'blocked') child.kill();
  assert.equal(result, 0, 'write --input must not wait for standard input');
  assert.equal(JSON.parse(out).outcome, 'success');
  assert.equal(fs.readFileSync(path.join(fixture.cwd, 'f.txt'), 'utf8'), lines('open'));
});

test('the resolution check names the first differing byte and both code points', t => {
  const fixture = conflicted(t, { 'f.txt': [lines('base'), lines('source'), lines('target')] });
  const id = fixture.snapshot.data.files[0].regions[0].conflict_id;
  const text = 'value=a — b\n';
  assert.equal(cli(fixture.cwd, ['write', ...reference(fixture)], JSON.stringify({ conflict_id: id, text })).status, 0);
  const target = path.join(fixture.cwd, 'f.txt');
  const source = resolutionSource('f.txt', [{ conflict_id: id, text }]);
  assert.equal(merge.checkResolution(fixture.cwd, fixture.snapshot, source, []).outcome, 'success');

  const stored = fs.readFileSync(target);
  const offset = stored.indexOf('—');
  fs.writeFileSync(target, Buffer.concat([stored.subarray(0, offset), Buffer.from('?'), stored.subarray(offset + 3)]));
  const mangled = merge.checkResolution(fixture.cwd, fixture.snapshot, source, []);
  assert.equal(mangled.outcome, 'failure');
  assert.ok(mangled.errors.includes(`content outside regions or resolution differs: f.txt; first difference at byte ${offset}: expected U+2014, found U+003F`), mangled.errors.join('\n'));

  // A file that stops early names the end of file.
  fs.writeFileSync(target, stored.subarray(0, offset));
  assert.match(merge.checkResolution(fixture.cwd, fixture.snapshot, source, []).errors.join('\n'),
    new RegExp(`first difference at byte ${offset}: expected U\\+2014, found end of file`));
});

test('the worker steps name the bundle and the tool-owned write', () => {
  const read = name => fs.readFileSync(path.join(__dirname, '..', 'sai/commands/merge/steps', `${name}.md`), 'utf8');
  const common = read('common');
  const apply = read('resolve');
  assert.match(common, /merge-tool> bundle --record/);
  assert.match(apply, /merge-tool> write --record/);
  assert.match(apply, /--input-file <payload-file> --resolution <resolution-file>/);
  assert.match(apply, /`\{"side": "ours"\}`/);
  assert.match(apply, /never through a shell/);
  assert.doesNotMatch(common + apply, /git cat-file blob/);
});

test('write --resolution records the complete resolution payload that the resolution check reads back', t => {
  const two = (a, b) => `${lines(a)}${lines(b)}`;
  const fixture = conflicted(t, { 'f.txt': [two('base', 'base'), two('source', 'source'), two('target', 'target')], 'g.txt': [lines('base'), lines('source'), lines('target')] });
  const files = fixture.snapshot.data.files;
  const [first, second] = files.find(file => file.path === 'f.txt').regions.map(region => region.conflict_id);
  const input = path.join(fixture.parent, 'write.json');
  const record = path.join(fixture.parent, 'resolution-1.json');
  const decisions = [{ conflict_id: first, decision: 'synthesis' }, { conflict_id: 'code:g.txt#1', decision: 'ours' }];
  fs.writeFileSync(input, JSON.stringify({ regions: [{ conflict_id: first, segments: [{ side: 'ours' }, { side: 'theirs' }] }, { conflict_id: second, text: 'value=two\n' }],
    whole_side: [{ path: 'g.txt', source: 'git-ours' }], decisions }));
  // The resolution form needs --resolution, and a pending region refuses the record.
  assert.equal(cli(fixture.cwd, ['write', ...reference(fixture), '--input-file', input]).status, 2);
  const partial = path.join(fixture.parent, 'partial.json');
  fs.writeFileSync(partial, JSON.stringify({ regions: [{ conflict_id: second, text: 'value=two\n' }], whole_side: [], decisions: [] }));
  const pending = cli(fixture.cwd, ['write', ...reference(fixture), '--input-file', partial, '--resolution', path.join(fixture.parent, 'pending.json')]);
  assert.equal(pending.status, 1);
  assert.match(pending.payload.errors.join('\n'), /unresolved regions in a recorded resolution/);
  assert.ok(!fs.existsSync(path.join(fixture.parent, 'pending.json')));

  const written = cli(fixture.cwd, ['write', ...reference(fixture), '--input-file', input, '--resolution', record]);
  assert.equal(written.status, 0, JSON.stringify(written.payload));
  assert.deepEqual(written.payload.resolution, { path: record, sha256: hash(fs.readFileSync(record)) });
  const payload = JSON.parse(fs.readFileSync(record, 'utf8'));
  assert.deepEqual(payload.selected_contextual_decisions, decisions);
  assert.deepEqual(payload.files.map(file => [file.path, file.source, file.regions.length, file.decisions.length]), [['f.txt', 'authored', 2, 1], ['g.txt', 'git-ours', 0, 1]]);
  assert.equal(cli(fixture.cwd, ['write', ...reference(fixture), '--input-file', input, '--resolution', record]).status, 2, 'a record is never overwritten');

  const report = path.join(fixture.parent, 'report.json');
  fs.writeFileSync(report, JSON.stringify({ status: 'completed', summary: 'Resolved.', changed_files: ['f.txt'], decisions, resolution: written.payload.resolution }));
  const check = phase => cli(fixture.cwd, ['resolution', ...reference(fixture), '--source', report, '--phase', phase]);
  assert.equal(check('authored').status, 0, JSON.stringify(check('authored').payload));
  git(fixture.cwd, ['checkout', '--ours', '--', 'g.txt']);
  assert.equal(check('materialized').status, 0, JSON.stringify(check('materialized').payload));
  fs.appendFileSync(record, ' ');
  assert.match(check('materialized').payload.error, /resolution record changed/);
});
