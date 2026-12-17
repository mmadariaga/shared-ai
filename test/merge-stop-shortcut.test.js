'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const merge = require('../sai/tools/merge');
const machine = require('../sai-state/machines/merge-run.js');

const ROOT = path.join(__dirname, '..');
const TOOL = path.join(ROOT, 'sai/tools/merge.js');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const section = (text, from, to) => text.slice(text.indexOf(from), text.indexOf(to));
const lines = (...items) => items.map(item => `${item}\n`).join('');

function git(cwd, args, allowedFailure = false) {
  const run = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (!allowedFailure) assert.equal(run.status, 0, run.stderr);
  return run;
}

function repository(t) {
  const parent = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sai-merge-shortcut-'));
  const cwd = path.join(parent, 'repo');
  fs.mkdirSync(cwd);
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  git(cwd, ['init', '-b', 'main']);
  git(cwd, ['config', 'user.name', 'Test']);
  git(cwd, ['config', 'user.email', 'test@example.com']);
  git(cwd, ['config', 'core.autocrlf', 'false']);
  return { parent, cwd };
}

const write = (cwd, name, text) => fs.writeFileSync(path.join(cwd, name), text);
const commit = (cwd, subject, files) => {
  for (const [name, text] of Object.entries(files)) write(cwd, name, text);
  git(cwd, ['add', '-A']);
  git(cwd, ['commit', '-m', subject]);
};

function cli(cwd, args) {
  const run = spawnSync(process.execPath, [TOOL, ...args, '--json', '--cwd', cwd], { encoding: 'utf8' });
  return { status: run.status, payload: JSON.parse(run.stdout) };
}

// A rebase of `feature` onto `main` that stops on f.txt: main holds an evolved version of the
// replayed change, which `replayed` shapes.
function rebaseStop(t, { upstream, replayed, base = lines('a', 'b') }) {
  const { parent, cwd } = repository(t);
  commit(cwd, 'base', { 'f.txt': base });
  git(cwd, ['checkout', '-b', 'feature']);
  commit(cwd, 'feat: add x', { 'f.txt': replayed });
  git(cwd, ['checkout', 'main']);
  commit(cwd, 'feat: add x', { 'f.txt': upstream });
  git(cwd, ['checkout', 'feature']);
  assert.equal(git(cwd, ['rebase', 'main'], true).status, 1);
  return { parent, cwd };
}

const entry = (cwd, name = 'f.txt') => merge.conflicts(cwd).data.files.find(file => file.path === name);

test('I2: a replayed change whose added lines all exist on the other side shows a same-subject commit and contained lines', t => {
  const { cwd } = rebaseStop(t, { upstream: lines('a', 'X', 'Y', 'b'), replayed: lines('a', 'X', 'b') });
  const snapshot = merge.conflicts(cwd);
  const file = snapshot.data.files[0];
  assert.equal(snapshot.data.containment.operation, 'rebase');
  assert.deepEqual(file.stage_checkout_preserves_combined_content, { 2: true, 3: true });
  assert.equal(file.containment.incoming.length, 1);
  const [incoming] = file.containment.incoming;
  assert.equal(incoming.subject, 'feat: add x');
  assert.equal(incoming.same_subject.length, 1);
  assert.deepEqual(incoming.patch_id, [], 'the evolved upstream version is not the same patch');
  assert.equal(file.containment.upstream_touching.length, 1);
  assert.deepEqual([file.containment.lines.added, file.containment.lines.present_on_other_side, file.containment.lines.removed, file.containment.lines.still_on_other_side], [1, 1, 0, 0]);
  assert.deepEqual(file.containment.lines.missing, []);
});

test('E2: lines the replayed commit adds that the other side lacks are listed and contradict the shortcut', t => {
  const { cwd } = rebaseStop(t, { upstream: lines('a', 'X', 'b'), replayed: lines('a', 'Z', 'W', 'b') });
  const { lines: indicators } = entry(cwd).containment;
  assert.deepEqual([indicators.added, indicators.present_on_other_side], [2, 0]);
  assert.deepEqual(indicators.missing, ['Z', 'W']);
});

test('lines the replayed commit removes that the other side still holds are counted', t => {
  const { cwd } = rebaseStop(t, { base: lines('a', 'old', 'b'), upstream: lines('a', 'new', 'b'), replayed: lines('a', 'b') });
  const { lines: indicators } = entry(cwd).containment;
  assert.deepEqual([indicators.removed, indicators.still_on_other_side, indicators.still], [1, 0, []],
    'the other side no longer holds the removed line, so removal is already there');
  const kept = rebaseStop(t, { base: lines('a', 'old', 'b'), upstream: lines('a', 'old', 'edit', 'b'), replayed: lines('a', 'b') });
  assert.deepEqual([entry(kept.cwd).containment.lines.removed, entry(kept.cwd).containment.lines.still_on_other_side], [1, 1]);
});

test('a patch-id match and a range-diff pairing name the upstream commit that already holds the change', t => {
  const { parent, cwd } = repository(t);
  const spread = Array.from({ length: 12 }, (_, i) => `line ${i}`);
  commit(cwd, 'base', { 'f.txt': lines('a', 'b', 'c'), 'g.txt': lines(...spread) });
  git(cwd, ['checkout', '-b', 'feature']);
  commit(cwd, 'feat: shared', { 'f.txt': lines('A', 'b', 'c') });
  const shared = git(cwd, ['rev-parse', 'HEAD']).stdout.trim();
  commit(cwd, 'fix: source side', { 'f.txt': lines('A', 'S', 'c') });
  git(cwd, ['checkout', 'main']);
  commit(cwd, 'chore: unrelated', { 'g.txt': lines(...spread, 'extra') });
  git(cwd, ['cherry-pick', shared]);
  commit(cwd, 'fix: target side', { 'f.txt': lines('A', 'T', 'c') });
  assert.equal(git(cwd, ['merge', '--no-ff', '--no-commit', 'refs/heads/feature'], true).status, 1);
  const snapshot = merge.conflicts(cwd);
  assert.equal(snapshot.data.containment.operation, 'merge');
  const incoming = snapshot.data.files[0].containment.incoming;
  assert.deepEqual(incoming.map(item => item.subject).sort(), ['feat: shared', 'fix: source side']);
  const matched = incoming.find(item => item.subject === 'feat: shared');
  assert.equal(matched.patch_id.length, 1, 'the cherry-pick carries the same patch');
  assert.equal(matched.range_diff.status, '=');
  assert.deepEqual(incoming.find(item => item.subject === 'fix: source side').patch_id, []);
  assert.ok(parent);
});

test('I2: the record keeps the complete indicators and stdout carries a bounded summary', t => {
  const { parent, cwd } = rebaseStop(t, { upstream: lines('a', 'X', 'Y', 'b'), replayed: lines('a', 'X', 'b') });
  const record = path.join(parent, 'stop-1.json');
  const result = cli(cwd, ['conflicts', '--record', record]);
  assert.equal(result.status, 0);
  const full = JSON.parse(fs.readFileSync(record, 'utf8')).data.files[0].containment;
  assert.equal(full.incoming[0].same_subject.length, 1, 'the record lists the upstream commits');
  const summary = result.payload.data.files[0].containment;
  assert.deepEqual(summary.incoming, [{ sha: full.incoming[0].sha, subject: 'feat: add x', patch_id: false, same_subject: true, range_diff: '!' }]);
  assert.equal(summary.upstream_touching, 1);
  assert.deepEqual(summary.lines, { added: 1, present_on_other_side: 1, removed: 0, still_on_other_side: 0, missing: [] });
  assert.equal(result.payload.data.containment.operation, 'rebase');
  assert.equal(result.payload.data.files[0].before, undefined);
  assert.equal(result.payload.data.files[0].stage_checkout_preserves_combined_content[2], true, 'the safety check stays beside the indicators');
});

test('a file without all three stages carries commit evidence and no line indicators', t => {
  const { parent, cwd } = repository(t);
  commit(cwd, 'base', { 'f.txt': lines('a'), 'g.txt': lines('keep') });
  git(cwd, ['checkout', '-b', 'feature']);
  commit(cwd, 'feat: edit', { 'f.txt': lines('b') });
  git(cwd, ['checkout', 'main']);
  git(cwd, ['rm', '-q', 'f.txt']);
  git(cwd, ['commit', '-qm', 'chore: drop f']);
  assert.equal(git(cwd, ['merge', '--no-ff', '--no-commit', 'refs/heads/feature'], true).status, 1);
  const [file] = merge.conflicts(cwd).data.files;
  assert.equal(file.containment.lines, null);
  assert.equal(file.containment.incoming.length, 1);
  assert.ok(parent);
});

test('I3: --partial checks only the shortcut files of a mixed stop against the materialized stage', t => {
  const { cwd } = repository(t);
  commit(cwd, 'base', { 'f.txt': lines('a', 'b'), 'g.txt': lines('c', 'd') });
  git(cwd, ['checkout', '-b', 'feature']);
  commit(cwd, 'feat: add x', { 'f.txt': lines('a', 'X', 'b'), 'g.txt': lines('c', 'G1', 'd') });
  git(cwd, ['checkout', 'main']);
  commit(cwd, 'feat: add x', { 'f.txt': lines('a', 'X', 'Y', 'b'), 'g.txt': lines('c', 'G2', 'd') });
  git(cwd, ['checkout', 'feature']);
  assert.equal(git(cwd, ['rebase', 'main'], true).status, 1);
  const snapshot = merge.conflicts(cwd);
  assert.deepEqual(snapshot.data.files.map(file => file.path), ['f.txt', 'g.txt']);
  const payload = { selected_contextual_decisions: [], files: [{ path: 'f.txt', category: 'code', source: 'git-ours', regions: [], decisions: [] }] };
  const source = { payload, changed_files: [], source_hash: null };
  git(cwd, ['checkout', '--ours', '--', 'f.txt']);
  assert.equal(merge.checkResolution(cwd, snapshot, source, [], 'materialized').outcome, 'failure', 'a complete check still wants every file');
  assert.match(merge.checkResolution(cwd, snapshot, source, [], 'materialized').errors.join('\n'), /incomplete affected file inventory/);
  const partial = merge.checkResolution(cwd, snapshot, source, [], 'materialized', true);
  assert.equal(partial.outcome, 'success', partial.errors.join('\n'));
  assert.deepEqual(partial.checked_files, ['f.txt']);
  assert.equal(fs.readFileSync(path.join(cwd, 'f.txt'), 'utf8'), lines('a', 'X', 'Y', 'b'));
  git(cwd, ['checkout', '--theirs', '--', 'f.txt']);
  assert.equal(merge.checkResolution(cwd, snapshot, source, [], 'materialized', true).outcome, 'failure', 'a file that differs from the captured stage fails');
});

test('I3: merge.js shortcut checks out and checks the shortcut files, writes the decisions, and leaves the index alone', t => {
  const { cwd, parent } = repository(t);
  commit(cwd, 'base', { 'f.txt': lines('a', 'b'), 'g.txt': lines('c', 'd') });
  git(cwd, ['checkout', '-b', 'feature']);
  commit(cwd, 'feat: add x', { 'f.txt': lines('a', 'X', 'b'), 'g.txt': lines('c', 'G1', 'd') });
  git(cwd, ['checkout', 'main']);
  commit(cwd, 'feat: add x', { 'f.txt': lines('a', 'X', 'Y', 'b'), 'g.txt': lines('c', 'G2', 'd') });
  git(cwd, ['checkout', 'feature']);
  assert.equal(git(cwd, ['rebase', 'main'], true).status, 1);
  const record = path.join(parent, 'stop-1.json');
  const recordHash = cli(cwd, ['conflicts', '--record', record]).payload.record_hash;
  const index = git(cwd, ['ls-files', '--stage']).stdout;
  const routes = path.join(parent, 'stop-1-routes.json');
  fs.writeFileSync(routes, JSON.stringify([{ path: 'f.txt', route: 'shortcut', reason: 'same subject upstream holds X' },
    { path: 'g.txt', route: 'worker', reason: 'the replayed commit adds G1, which the other side lacks' }]));
  const out = path.join(parent, 'stop-1-shortcuts.md');
  const result = cli(cwd, ['shortcut', '--record', record, '--record-hash', recordHash, '--input-file', routes, '--out', out]);
  assert.equal(result.status, 0, JSON.stringify(result.payload));
  assert.deepEqual(result.payload.data, { passed: ['f.txt'], rejected: [], worker: ['g.txt'] });
  assert.equal(result.payload.record_hash, hash(fs.readFileSync(out)));
  assert.equal(fs.readFileSync(out, 'utf8'), '- f.txt | shortcut ours | same subject upstream holds X\n- g.txt | worker | the replayed commit adds G1, which the other side lacks\n');
  assert.equal(fs.readFileSync(path.join(cwd, 'f.txt'), 'utf8'), lines('a', 'X', 'Y', 'b'));
  assert.equal(git(cwd, ['ls-files', '--stage']).stdout, index, 'the index is untouched');
  assert.equal(cli(cwd, ['shortcut', '--record', record, '--record-hash', recordHash, '--input-file', routes, '--out', out]).status, 2, 'never overwrites');
  fs.writeFileSync(routes, JSON.stringify([{ path: 'f.txt', route: 'shortcut', reason: 'x' }]));
  assert.equal(cli(cwd, ['shortcut', '--record', record, '--record-hash', recordHash, '--input-file', routes, '--out', path.join(parent, 'other.md')]).status, 2,
    'every file of the stop is routed');
});

test('I3: a shortcut file that fails the materialized check gets its conflict back and goes to the worker', t => {
  const { cwd, parent } = repository(t);
  commit(cwd, 'base', { 'f.txt': lines('top', 'a', 'mid', 'b', 'end') });
  git(cwd, ['checkout', '-b', 'feature']);
  commit(cwd, 'feat: edit', { 'f.txt': lines('top', 'A1', 'mid', 'b', 'SOURCE-END') });
  git(cwd, ['checkout', 'main']);
  commit(cwd, 'feat: other', { 'f.txt': lines('TARGET-TOP', 'A2', 'mid', 'b', 'end') });
  assert.equal(git(cwd, ['merge', '--no-ff', '--no-commit', 'refs/heads/feature'], true).status, 1);
  const record = path.join(parent, 'stop-1.json');
  const captured = cli(cwd, ['conflicts', '--record', record]).payload;
  assert.equal(captured.data.files[0].stage_checkout_preserves_combined_content[2], false);
  const before = fs.readFileSync(path.join(cwd, 'f.txt'));
  const routes = path.join(parent, 'routes.json');
  fs.writeFileSync(routes, JSON.stringify([{ path: 'f.txt', route: 'shortcut', reason: 'looked contained' }]));
  const out = path.join(parent, 'stop-1-shortcuts.md');
  const result = cli(cwd, ['shortcut', '--record', record, '--record-hash', captured.record_hash, '--input-file', routes, '--out', out]);
  assert.equal(result.status, 0, JSON.stringify(result.payload));
  assert.deepEqual(result.payload.data.passed, []);
  assert.deepEqual(result.payload.data.worker, ['f.txt']);
  assert.match(result.payload.data.rejected[0].errors.join('\n'), /discards Git-combined content/);
  assert.deepEqual(fs.readFileSync(path.join(cwd, 'f.txt')), before, 'the conflict regions are back for the worker');
  assert.match(fs.readFileSync(out, 'utf8'), /^- f\.txt \| worker \| looked contained; rejected by the materialized check: /);
});

test('I10: bundle --out writes the bundle to a record file and prints a summary with its hash', t => {
  const { parent, cwd } = rebaseStop(t, { upstream: lines('a', 'X', 'Y', 'b'), replayed: lines('a', 'X', 'b') });
  const record = path.join(parent, 'stop-1.json');
  const recordHash = cli(cwd, ['conflicts', '--record', record]).payload.record_hash;
  const args = ['bundle', '--record', record, '--record-hash', recordHash];
  const full = cli(cwd, args).payload;
  const out = path.join(parent, 'stop-1-bundle.json');
  const result = cli(cwd, [...args, '--out', out]);
  assert.equal(result.status, 0);
  assert.equal(result.payload.record, out);
  assert.equal(result.payload.record_hash, hash(fs.readFileSync(out)));
  assert.deepEqual(JSON.parse(fs.readFileSync(out, 'utf8')).data.files, full.data.files, 'the file holds the whole bundle');
  assert.deepEqual(result.payload.data.files, [{ path: 'f.txt', category: 'code', conflict_category: 'text', resolution: 'regions-or-whole-side', regions: 1 }]);
  assert.equal(cli(cwd, [...args, '--out', out]).status, 2, 'an existing file is never overwritten');
});

test('I3: merge-run@1 records the shortcut files as paths without duplicates', () => {
  const dir = '/tmp/claude-1000/sai/merge-1a2b';
  let result = machine.transition(machine.initialState, { kind: 'start', dir });
  for (const file of ['stop-1-shortcuts.md', 'stop-1-shortcuts.md', 'stop-2-shortcuts.md']) {
    result = machine.transition(result.state, { kind: 'record', ref: 'shortcut', path: `${dir}/${file}` });
  }
  assert.deepEqual(result.run.shortcuts, [`${dir}/stop-1-shortcuts.md`, `${dir}/stop-2-shortcuts.md`]);
});

test('I3, I5, I10: the coordinator card decides the shortcut once per stop and creates the worker lazily', () => {
  const card = read('sai/commands/merge/coordinator.md');
  const stop = card.slice(card.indexOf('## A conflict stop'), card.indexOf('## Final'));
  assert.match(stop, /\*\*Shortcut\.\*\*/);
  assert.match(stop, /stop-\{n\}-shortcuts\.md/);
  assert.match(stop, /`merge\.js shortcut`/);
  assert.match(stop, /`record` \(`shortcut`\)/);
  assert.match(stop, /evidence and never decide by themselves/);
  assert.match(stop, /the safety check must hold/);
  assert.match(section(card, '## Resuming', '## Close'), /lists as a shortcut is not decided again/);
  assert.ok(stop.indexOf('**Shortcut.**') < stop.indexOf('**Resolve.**'), 'the shortcut precedes the worker');
  const worker = section(card, '## The worker', '## A conflict stop');
  assert.match(worker, /created at the first step that needs judgment/);
  assert.match(worker, /a run whose stops all take the shortcut and need no correction, creates none/);
});

test('I10: the tool help documents the indicators, the shortcut record format, and the record-and-summary rule', () => {
  const help = sub => JSON.stringify(merge.USAGE.subcommands[sub]);
  for (const text of ['patch_id', 'same_subject', 'range_diff', 'present_on_other_side', 'signature']) assert.ok(help('conflicts').includes(text), `conflicts --help documents ${text}`);
  assert.ok(help('shortcut').includes('- <path> | shortcut ours | <reason>'));
  assert.ok(help('resolution').includes('--partial'));
  assert.ok(help('bundle').includes('--out'));
  assert.match(merge.USAGE.notes.join(' '), /large output goes to the record and stdout prints its summary/);
});

// A rebase of two `feature` commits with the same subject onto `main`: the first replays cleanly, the second stops on
// f.txt against a `main` commit with another subject.
function repeatedSubjectRebase(t) {
  const { parent, cwd } = repository(t);
  commit(cwd, 'base', { 'f.txt': lines('a', 'b'), 'g.txt': lines('c') });
  git(cwd, ['checkout', '-b', 'feature']);
  commit(cwd, 'fix tests', { 'g.txt': lines('c', 'G') });
  commit(cwd, 'fix tests', { 'f.txt': lines('a', 'F', 'b') });
  git(cwd, ['checkout', 'main']);
  commit(cwd, 'chore: other', { 'f.txt': lines('a', 'M', 'b') });
  git(cwd, ['checkout', 'feature']);
  assert.equal(git(cwd, ['rebase', 'main'], true).status, 1);
  return { parent, cwd, onto: git(cwd, ['rev-parse', 'main']).stdout.trim() };
}

test('E7: during a rebase the containment facts use base..onto and never the branch\'s own replayed commits', t => {
  const { cwd, onto } = repeatedSubjectRebase(t);
  const snapshot = merge.conflicts(cwd);
  assert.equal(snapshot.data.containment.operation, 'rebase');
  assert.equal(snapshot.data.containment.upstream_tip, onto.slice(0, 12));
  assert.equal(snapshot.data.containment.upstream_scanned, 1, 'only the main commit is upstream');
  const file = snapshot.data.files.find(item => item.path === 'f.txt');
  assert.deepEqual(file.containment.incoming.map(item => [item.subject, item.same_subject]), [['fix tests', []]],
    'the replayed copy of the first "fix tests" commit is no evidence of containment');
  assert.equal(file.containment.upstream_touching.length, 1);
});

test('E7: during a merge the upstream range stays base..HEAD', t => {
  const { cwd } = repository(t);
  commit(cwd, 'base', { 'f.txt': lines('a', 'b') });
  git(cwd, ['checkout', '-b', 'feature']);
  commit(cwd, 'feat: x', { 'f.txt': lines('a', 'X', 'b') });
  git(cwd, ['checkout', 'main']);
  commit(cwd, 'feat: y', { 'f.txt': lines('a', 'Y', 'b') });
  assert.equal(git(cwd, ['merge', '--no-ff', '--no-commit', 'feature'], true).status, 1);
  const containment = merge.conflicts(cwd).data.containment;
  assert.equal(containment.operation, 'merge');
  assert.equal(containment.upstream_tip, 'HEAD');
});

test('E8: the history facts are computed once per rebase and a bad or foreign cache recomputes without failing', t => {
  const { parent, cwd } = repeatedSubjectRebase(t);
  const first = cli(cwd, ['conflicts', '--record', path.join(parent, 'stop-1.json')]);
  assert.equal(first.status, 0);
  assert.equal(first.payload.data.containment.history_reused, false);
  const cache = path.join(parent, 'history-facts.json');
  assert.ok(fs.existsSync(cache), 'the cache lives in the run directory');
  const second = cli(cwd, ['conflicts', '--record', path.join(parent, 'stop-1-rest.json')]);
  assert.equal(second.payload.data.containment.history_reused, true);
  assert.deepEqual(second.payload.data.files, first.payload.data.files, 'the reused facts give the same indicators');
  fs.writeFileSync(cache, '{not json');
  const unreadable = cli(cwd, ['conflicts', '--record', path.join(parent, 'stop-1-again.json')]);
  assert.equal(unreadable.status, 0);
  assert.equal(unreadable.payload.data.containment.history_reused, false);
  const stored = JSON.parse(fs.readFileSync(cache, 'utf8'));
  fs.writeFileSync(cache, JSON.stringify({ ...stored, key: { ...stored.key, onto: '0'.repeat(40) } }));
  const foreign = cli(cwd, ['conflicts', '--record', path.join(parent, 'stop-1-other.json')]);
  assert.equal(foreign.payload.data.containment.history_reused, false, 'another rebase key recomputes');
});
