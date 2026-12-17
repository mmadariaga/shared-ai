'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const tool = require('../sai/tools/direct-build-commit');
const usage = require('../sai/tools/usage');

const TOOL = path.resolve(__dirname, '../sai/tools/direct-build-commit.js');

function sh(cwd, args, input) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', input });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout;
}

// A repository under a neutral scratch path: an ancestor named `opencode` would change harness detection.
function repo(t) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'dbc-scratch-'));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));
  const root = path.join(scratch, 'project');
  fs.mkdirSync(root);
  sh(root, ['init', '-q', '-b', 'main']);
  sh(root, ['config', 'user.email', 'dev@example.com']);
  sh(root, ['config', 'user.name', 'Dev']);
  sh(root, ['config', 'commit.gpgsign', 'false']);
  const write = (file, text) => {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  };
  write('keep.txt', 'keep\n');
  write('gone.txt', 'gone\n');
  write('foreign.txt', 'foreign v1\n');
  write('.gitignore', 'ignored/\n');
  sh(root, ['add', '-A']);
  sh(root, ['commit', '-q', '-m', 'base']);
  const run = path.join(scratch, 'run');
  fs.mkdirSync(run);
  const file = (name, text) => { const target = path.join(run, name); fs.writeFileSync(target, text); return target; };
  const call = (argv) => {
    const out = [];
    const code = tool.main([...argv, '--cwd', root], { stdout: { write: (chunk) => out.push(chunk) }, stderr: { write: () => {} } });
    return { code, json: JSON.parse(out.join('')) };
  };
  const head = () => sh(root, ['rev-parse', 'HEAD']).trim();
  const staged = () => sh(root, ['diff', '--cached', '--name-only']).split('\n').filter(Boolean).sort();
  return { root, run, write, file, call, head, staged, git: (...args) => sh(root, args) };
}

test('the usage declaration lints clean and every help example is a call the guard accepts', () => {
  assert.deepEqual(usage.lint(tool.USAGE), []);
  for (const [name, entry] of Object.entries(tool.USAGE.subcommands)) {
    assert.ok(entry.examples.length, name);
    for (const example of entry.examples) assert.equal(usage.preflight(tool.USAGE, usage.exampleArguments(example)), null, example);
  }
  const help = spawnSync(process.execPath, [TOOL, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  for (const verb of ['stage-commit', 'squash-open', 'squash-commit']) assert.match(help.stdout, new RegExp(verb));
});

test('stage-commit stages and commits exactly the owned paths, deletion-aware, and leaves a foreign staged entry out', (t) => {
  const r = repo(t);
  const base = r.head();
  r.write('src/new.js', 'new\n');
  r.write('keep.txt', 'changed\n');
  fs.rmSync(path.join(r.root, 'gone.txt'));
  r.write('unrelated.txt', 'not owned\n');
  r.write('foreign.txt', 'foreign v2\n');
  r.git('add', 'foreign.txt');
  r.write('ignored/cache.bin', 'x');
  const baseline = r.file('baseline-dirty.txt', '');
  const paths = r.file('paths.txt', 'src/new.js\nkeep.txt\ngone.txt\nignored/cache.bin\nnever-existed.txt\n');
  const result = r.call(['stage-commit', '--paths-file', paths, '--dirty-baseline', baseline, '--subject', 'wip(direct-build): stage-one of demo']);
  assert.equal(result.code, 0, JSON.stringify(result.json));
  assert.equal(result.json.temp_head, r.head());
  assert.deepEqual(result.json.paths.sort(), ['gone.txt', 'keep.txt', 'src/new.js']);
  assert.deepEqual(result.json.omitted_ignored_paths, ['ignored/cache.bin']);
  assert.deepEqual(r.git('diff', '--name-only', base, 'HEAD').split('\n').filter(Boolean).sort(), ['gone.txt', 'keep.txt', 'src/new.js']);
  assert.equal(r.git('log', '-1', '--format=%s').trim(), 'wip(direct-build): stage-one of demo');
  assert.deepEqual(r.staged(), ['foreign.txt'], 'the foreign entry stays staged and out of the commit');
  assert.match(r.git('status', '--porcelain'), /\?\? unrelated\.txt/);
});

test('stage-commit refuses a path of the dirty baseline and stages nothing', (t) => {
  const r = repo(t);
  const before = r.head();
  r.write('keep.txt', 'dirty before the run\n');
  const baseline = r.file('baseline-dirty.txt', r.git('status', '--porcelain'));
  r.write('src/new.js', 'new\n');
  const paths = r.file('paths.txt', 'src/new.js\nkeep.txt\n');
  const result = r.call(['stage-commit', '--paths-file', paths, '--dirty-baseline', baseline, '--subject', 'wip(direct-build): stage-one of demo']);
  assert.equal(result.code, 1);
  assert.equal(result.json.reason, 'dirty-baseline');
  assert.deepEqual(result.json.paths, ['keep.txt']);
  assert.equal(r.head(), before);
  assert.deepEqual(r.staged(), []);
});

test('the dirty baseline reads quoted and renamed porcelain paths', (t) => {
  const r = repo(t);
  const file = r.file('baseline.txt', ' M keep.txt\nR  old.txt -> "new name\\303\\251.txt"\n?? dir/\n');
  assert.deepEqual(tool.readDirtyBaseline(file), ['keep.txt', 'old.txt', 'new nameé.txt', 'dir']);
});

test('stage-commit with nothing to commit is refused', (t) => {
  const r = repo(t);
  const result = r.call(['stage-commit', '--paths-file', r.file('paths.txt', 'keep.txt\n'), '--dirty-baseline', r.file('b.txt', ''), '--subject', 'wip(direct-build): stage-two of demo']);
  assert.equal(result.code, 1);
  assert.equal(result.json.reason, 'nothing-to-commit');
});

function archivedRun(t) {
  const r = repo(t);
  const base = r.head();
  r.write('src/new.js', 'new\n');
  const baseline = r.file('baseline-dirty.txt', '');
  const stage = r.call(['stage-commit', '--paths-file', r.file('paths.txt', 'src/new.js\n'), '--dirty-baseline', baseline, '--subject', 'wip(direct-build): stage-one of demo']);
  assert.equal(stage.code, 0);
  // The archive worker's staging: the archived change and a synced main spec.
  r.write('openspec/changes/archive/2026-12-17-demo/proposal.md', '# Demo\n');
  r.write('openspec/specs/demo/spec.md', '# Demo spec\n');
  r.git('add', '--', 'openspec');
  // The change telemetry, staged inside the archive destination after archive.
  r.write('openspec/changes/archive/2026-12-17-demo/telemetry.md', '# Telemetry\n');
  r.git('add', '--', 'openspec/changes/archive/2026-12-17-demo/telemetry.md');
  // A foreign entry staged before the squash.
  r.write('foreign.txt', 'foreign v2\n');
  r.git('add', 'foreign.txt');
  const plan = r.file('archive-plan.json', JSON.stringify({
    ok: true,
    archive_destination: 'openspec/changes/archive/2026-12-17-demo',
    owned_staging_paths: ['openspec/changes/archive/2026-12-17-demo/proposal.md', 'openspec/specs/demo/spec.md'],
    already_staged_deletions: [],
  }));
  return { ...r, base, tempHead: stage.json.temp_head, plan };
}

test('squash-open refuses a moved HEAD and changes nothing', (t) => {
  const r = archivedRun(t);
  const result = r.call(['squash-open', '--base', r.base, '--expect-head', r.base, '--plan-file', r.plan]);
  assert.equal(result.code, 1);
  assert.equal(result.json.reason, 'head-moved');
  assert.equal(result.json.squash_from, r.tempHead);
  assert.equal(r.head(), r.tempHead);
  assert.deepEqual(r.staged(), ['foreign.txt', 'openspec/changes/archive/2026-12-17-demo/proposal.md', 'openspec/changes/archive/2026-12-17-demo/telemetry.md', 'openspec/specs/demo/spec.md']);
  assert.equal(fs.existsSync(path.join(r.root, '.git', tool.RECORD_NAME)), false);
});

test('the squash derives its owned paths, sets the foreign entry aside, commits from the archive report, and restores it', (t) => {
  const r = archivedRun(t);
  const opened = r.call(['squash-open', '--base', r.base, '--expect-head', r.tempHead, '--plan-file', r.plan]);
  assert.equal(opened.code, 0, JSON.stringify(opened.json));
  assert.equal(opened.json.squash_from, r.tempHead);
  assert.deepEqual(opened.json.owned_paths.sort(), ['openspec/changes/archive/2026-12-17-demo', 'openspec/changes/archive/2026-12-17-demo/proposal.md', 'openspec/specs/demo/spec.md', 'src/new.js']);
  assert.deepEqual(opened.json.foreign_paths, ['foreign.txt']);
  assert.equal(r.head(), r.base);
  assert.deepEqual(r.staged(), ['openspec/changes/archive/2026-12-17-demo/proposal.md', 'openspec/changes/archive/2026-12-17-demo/telemetry.md', 'openspec/specs/demo/spec.md', 'src/new.js']);
  const report = r.file('report.json', JSON.stringify({
    status: 'completed',
    summary: 'feat(demo): add the demo\n\nArchive the demo change.\n',
    changed_files: [],
    resolved_change_name: 'demo',
  }));
  const committed = r.call(['squash-commit', '--report', report]);
  assert.equal(committed.code, 0, JSON.stringify(committed.json));
  assert.equal(committed.json.subject, 'feat(demo): add the demo');
  assert.equal(committed.json.sha, r.head());
  assert.deepEqual(committed.json.restore, { status: 'restored', paths: ['foreign.txt'] });
  assert.equal(r.git('rev-parse', 'HEAD~1').trim(), r.base, 'one commit on the base squashes the temporary one');
  assert.deepEqual(r.git('show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean).sort(),
    ['openspec/changes/archive/2026-12-17-demo/proposal.md', 'openspec/changes/archive/2026-12-17-demo/telemetry.md', 'openspec/specs/demo/spec.md', 'src/new.js']);
  assert.deepEqual(r.staged(), ['foreign.txt'], 'the foreign entry is staged again');
  assert.equal(fs.existsSync(path.join(r.root, '.git', tool.RECORD_NAME)), false);
});

test('a failed squash commit leaves the index and the open squash as they are and names squash_from', (t) => {
  const r = archivedRun(t);
  assert.equal(r.call(['squash-open', '--base', r.base, '--expect-head', r.tempHead, '--plan-file', r.plan]).code, 0);
  const stagedBefore = r.staged();
  // A held index lock makes git refuse the commit.
  const lock = path.join(r.root, '.git', 'index.lock');
  fs.writeFileSync(lock, '');
  const failed = r.call(['squash-commit', '--message-file', r.file('message.txt', 'feat(demo): add the demo\n')]);
  fs.rmSync(lock);
  assert.equal(failed.code, 1, JSON.stringify(failed.json));
  assert.equal(failed.json.reason, 'commit-failed');
  assert.equal(failed.json.squash_from, r.tempHead);
  assert.equal(r.head(), r.base);
  assert.deepEqual(r.staged(), stagedBefore);
  assert.ok(fs.existsSync(path.join(r.root, '.git', tool.RECORD_NAME)), 'the foreign record stays for recovery');
  assert.equal(r.git('cat-file', '-t', r.tempHead).trim(), 'commit', 'the temporary commit stays reachable');
  const retried = r.call(['squash-commit', '--message-file', path.join(r.run, 'message.txt')]);
  assert.equal(retried.code, 0, JSON.stringify(retried.json));
  assert.equal(retried.json.restore.status, 'restored');
});

test('squash-commit refuses a report that is not an accepted archive report, and a call with no open squash', (t) => {
  const r = archivedRun(t);
  assert.equal(r.call(['squash-commit', '--message-file', r.file('m.txt', 'x\n')]).json.reason, 'no-open-squash');
  assert.equal(r.call(['squash-open', '--base', r.base, '--expect-head', r.tempHead, '--plan-file', r.plan]).code, 0);
  const invalid = r.call(['squash-commit', '--report', r.file('bad.json', JSON.stringify({ status: 'completed', summary: 'x' }))]);
  assert.equal(invalid.code, 1);
  assert.equal(invalid.json.reason, 'report-invalid');
  assert.equal(r.head(), r.base);
});

test('squash-open restores a pending record first, and refuses when an entry changed after it was set aside', (t) => {
  const r = archivedRun(t);
  const record = path.join(r.root, '.git', tool.RECORD_NAME);
  const oid = r.git('rev-parse', ':foreign.txt').trim();
  const headOid = r.git('rev-parse', 'HEAD:foreign.txt').trim();
  // A record left by a run that set foreign.txt aside: the index now holds HEAD's entry.
  r.git('reset', '-q', '--', 'foreign.txt');
  fs.writeFileSync(record, `${JSON.stringify({ path: 'foreign.txt', staged: `100644 ${oid}`, head: `100644 ${headOid}` })}\n`);
  const opened = r.call(['squash-open', '--base', r.base, '--expect-head', r.tempHead, '--plan-file', r.plan]);
  assert.equal(opened.code, 0, JSON.stringify(opened.json));
  assert.deepEqual(opened.json.foreign_paths, ['foreign.txt'], 'restored, then set aside again');

  const s = archivedRun(t);
  const stale = path.join(s.root, '.git', tool.RECORD_NAME);
  fs.writeFileSync(stale, `${JSON.stringify({ path: 'foreign.txt', staged: 'deleted', head: '100644 0000000000000000000000000000000000000000' })}\n`);
  const refused = s.call(['squash-open', '--base', s.base, '--expect-head', s.tempHead, '--plan-file', s.plan]);
  assert.equal(refused.code, 1);
  assert.equal(refused.json.reason, 'pending-restore');
  assert.deepEqual(refused.json.paths, ['foreign.txt']);
  assert.equal(s.head(), s.tempHead, 'nothing changed');
});

test('stage-commit treats every path as a literal pathspec, so a bracketed name stages that file alone', (t) => {
  const r = repo(t);
  for (const name of ['pages/[id].js', 'pages/i.js', 'pages/d.js']) r.write(name, 'v1\n');
  r.git('add', '-A');
  r.git('commit', '-q', '-m', 'pages');
  for (const name of ['pages/[id].js', 'pages/i.js', 'pages/d.js']) r.write(name, 'v2\n');
  const result = r.call(['stage-commit', '--paths-file', r.file('paths.txt', 'pages/[id].js\n'), '--dirty-baseline', r.file('b.txt', ''), '--subject', 'wip(direct-build): stage-one of demo']);
  assert.equal(result.code, 0, JSON.stringify(result.json));
  assert.deepEqual(result.json.paths, ['pages/[id].js']);
  assert.deepEqual(r.git('show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean), ['pages/[id].js']);
});

test('the commits run the project hooks: a failing pre-commit hook fails the stage commit', (t) => {
  const r = repo(t);
  const hook = path.join(r.root, '.git', 'hooks', 'pre-commit');
  fs.writeFileSync(hook, '#!/bin/sh\nexit 1\n');
  fs.chmodSync(hook, 0o755);
  const before = r.head();
  r.write('src/new.js', 'new\n');
  const result = r.call(['stage-commit', '--paths-file', r.file('paths.txt', 'src/new.js\n'), '--dirty-baseline', r.file('b.txt', ''), '--subject', 'wip(direct-build): stage-one of demo']);
  assert.equal(result.code, 2);
  assert.equal(r.head(), before);
});

test('squash-open refuses a base that is not an ancestor of HEAD', (t) => {
  const r = archivedRun(t);
  r.git('checkout', '-q', '--orphan', 'other');
  r.git('commit', '-q', '--allow-empty', '-m', 'unrelated');
  const unrelated = r.head();
  r.git('checkout', '-q', 'main');
  const result = r.call(['squash-open', '--base', unrelated, '--expect-head', r.tempHead, '--plan-file', r.plan]);
  assert.equal(result.code, 1);
  assert.equal(result.json.reason, 'base-not-ancestor');
  assert.equal(r.head(), r.tempHead);
});

test('an abandoned open squash is stale once HEAD left its base, and squash-commit refuses it', (t) => {
  const r = archivedRun(t);
  assert.equal(r.call(['squash-open', '--base', r.base, '--expect-head', r.tempHead, '--plan-file', r.plan]).code, 0);
  // The abandoned run's state stays; another commit moves HEAD off the base.
  r.git('commit', '-q', '-m', 'someone else');
  const stale = r.call(['squash-commit', '--message-file', r.file('message.txt', 'feat(demo): add the demo\n')]);
  assert.equal(stale.code, 1);
  assert.equal(stale.json.reason, 'squash-stale');
  // A later run's squash-open drops the stale record and proceeds.
  const later = r.head();
  r.write('src/later.js', 'later\n');
  const stage = r.call(['stage-commit', '--paths-file', r.file('later.txt', 'src/later.js\n'), '--dirty-baseline', r.file('b2.txt', ''), '--subject', 'wip(direct-build): stage-one of later']);
  assert.equal(stage.code, 0, JSON.stringify(stage.json));
  const opened = r.call(['squash-open', '--base', later, '--expect-head', stage.json.temp_head, '--plan-file', r.plan]);
  assert.equal(opened.code, 0, JSON.stringify(opened.json));
});

test('a restore that cannot run after the commit is reported as stopped, never as a failed call', (t) => {
  const r = archivedRun(t);
  assert.equal(r.call(['squash-open', '--base', r.base, '--expect-head', r.tempHead, '--plan-file', r.plan]).code, 0);
  fs.writeFileSync(path.join(r.root, '.git', tool.RECORD_NAME), 'not a record line\n');
  const committed = r.call(['squash-commit', '--message-file', r.file('message.txt', 'feat(demo): add the demo\n')]);
  assert.equal(committed.code, 0, JSON.stringify(committed.json));
  assert.equal(committed.json.sha, r.head());
  assert.equal(committed.json.restore.status, 'stopped');
});
