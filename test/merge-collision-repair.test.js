'use strict';

// merge.js collision computes the ADR/DDR repair plan (ADR 0173c) for the integrator.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const merge = require('../sai/tools/merge');

const TOOL = path.join(__dirname, '..', 'sai/tools/merge.js');

function git(cwd, args, env = {}) {
  const run = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout;
}

function repository(t) {
  const parent = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sai-merge-collision-'));
  const cwd = path.join(parent, 'repo');
  fs.mkdirSync(cwd);
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  git(cwd, ['init', '-b', 'main']);
  git(cwd, ['config', 'user.name', 'Test']);
  git(cwd, ['config', 'user.email', 'test@example.com']);
  git(cwd, ['config', 'core.autocrlf', 'false']);
  return { parent, cwd };
}

function commit(cwd, date, files, subject = `records ${date}`) {
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(cwd, name)), { recursive: true });
    fs.writeFileSync(path.join(cwd, name), text);
  }
  git(cwd, ['add', '-A']);
  git(cwd, ['commit', '-qm', subject, '--date', date], { GIT_COMMITTER_DATE: date });
}

// Target records on main, source records on feature, then a clean merge left uncommitted.
function integrate(cwd, target, source) {
  commit(cwd, '2025-12-01T00:00:00Z', { 'README.md': 'base\n' });
  git(cwd, ['checkout', '-qb', 'feature']);
  for (const [date, files] of source) commit(cwd, date, files);
  git(cwd, ['checkout', '-q', 'main']);
  for (const [date, files] of target) commit(cwd, date, files);
  const provenance = merge.provenance(cwd, 'refs/heads/feature', 'merge', 'not-applicable');
  git(cwd, ['merge', '--no-ff', '--no-commit', 'refs/heads/feature']);
  return provenance;
}

test('the plan orders a group by introduction date, reassigns the whole group, and updates every canonical reference', t => {
  const { cwd, parent } = repository(t);
  const provenance = integrate(cwd, [
    ['2026-01-01T00:00:00Z', { 'docs/adr/0010a-first.md': '# ADR 0010a: First\n', 'docs/adr/0000-INDEX.md': '# ADR Index\n\n- [0010a — First](./0010a-first.md)\n' }],
    ['2026-03-01T00:00:00Z', { 'docs/adr/0010b-third.md': '# ADR 0010b: Third\n\nRefs 0010a.\n',
      'docs/adr/0000-INDEX.md': '# ADR Index\n\n- [0010a — First](./0010a-first.md)\n- [0010b — Third](./0010b-third.md) — Refs 0010a\n',
      'docs/adr/0011-other.md': '# ADR 0011: Other\n\n- Builds on [the third](./0010b-third.md) — Refs 0010b\n',
      'openspec/specs/x/spec.md': '# x\n\nSee ADR 0010b (`docs/adr/0010b-third.md`).\n' }],
  ], [
    ['2026-02-01T00:00:00Z', { 'docs/adr/0010-second.md': '# ADR 0010: Second\n' }],
  ]);
  assert.deepEqual(provenance.data.source_introduced_records, ['docs/adr/0010-second.md']);
  const result = merge.collision(cwd, provenance).data;
  assert.equal(result.applicability, 'repair-required');
  assert.deepEqual(result.renames.map(item => [item.old_path, item.new_path, item.identifier]), [
    ['docs/adr/0010-second.md', 'docs/adr/0010b-second.md', '0010b'],
    ['docs/adr/0010b-third.md', 'docs/adr/0010c-third.md', '0010c'],
  ]);
  const third = result.renames[1];
  assert.equal(third.introduction_anchor, 'target_sha');
  assert.equal(third.introduction_timestamp.slice(0, 10), '2026-03-01');
  assert.deepEqual([third.old_h1, third.new_h1, third.old_index_label, third.new_index_label],
    ['# ADR 0010b: Third', '# ADR 0010c: Third', '0010b — Third', '0010c — Third']);
  const updates = Object.fromEntries(result.reference_updates.map(item => [`${item.file}:${item.line}`, item.new]));
  assert.deepEqual(updates, {
    'docs/adr/0000-INDEX.md:4': '- [0010c — Third](./0010c-third.md) — Refs 0010a',
    'docs/adr/0010-second.md:1': '# ADR 0010b: Second',
    'docs/adr/0010b-third.md:1': '# ADR 0010c: Third',
    'docs/adr/0011-other.md:3': '- Builds on [the third](./0010c-third.md) — Refs 0010c',
    'openspec/specs/x/spec.md:3': 'See ADR 0010c (`docs/adr/0010c-third.md`).',
  });
  assert.deepEqual(result.escalations, []);
});

test('a shared old identifier is ambiguous unless the line links or owns one record, and the other escalations are reported', t => {
  const { cwd } = repository(t);
  const provenance = integrate(cwd, [
    ['2026-01-01T00:00:00Z', { 'docs/adr/0020-target.md': '# ADR 0020: Target\n',
      'docs/adr/0021-uses.md': '# ADR 0021: Uses\n\n— Refs 0020\nSee [the missing one](./0020-missing.md).\n' }],
  ], [
    ['2026-02-01T00:00:00Z', { 'docs/adr/0020-source.md': '# ADR 0020: Source\n' }],
  ]);
  const result = merge.collision(cwd, provenance).data;
  assert.equal(result.applicability, 'repair-required');
  assert.deepEqual(result.renames.map(item => item.new_path), ['docs/adr/0020a-target.md', 'docs/adr/0020b-source.md']);
  assert.deepEqual(result.reference_updates.map(item => [item.file, item.new]), [
    ['docs/adr/0020-source.md', '# ADR 0020b: Source'],
    ['docs/adr/0020-target.md', '# ADR 0020a: Target'],
  ]);
  assert.deepEqual(result.escalations.map(item => [item.file, item.kind]), [
    ['docs/adr/0021-uses.md', 'ambiguous'],
    ['docs/adr/0021-uses.md', 'orphan'],
  ]);
});

test('a group with a record no side introduced is undated and left unchanged; a group already in date order needs nothing', t => {
  const { cwd } = repository(t);
  const provenance = integrate(cwd, [
    ['2026-01-01T00:00:00Z', { 'docs/adr/0030a-old.md': '# ADR 0030a: Old\n' }],
  ], [
    ['2026-02-01T00:00:00Z', { 'docs/adr/0030b-new.md': '# ADR 0030b: New\n' }],
  ]);
  assert.equal(merge.collision(cwd, provenance).data.applicability, 'no-collision', 'existing suffixes already follow the dates');
  fs.writeFileSync(path.join(cwd, 'docs/adr/0030-added.md'), '# ADR 0030: Added during the resolution\n');
  git(cwd, ['add', 'docs/adr/0030-added.md']);
  const result = merge.collision(cwd, provenance).data;
  assert.equal(result.applicability, 'escalation-required');
  assert.deepEqual(result.renames, []);
  assert.deepEqual(result.escalations.map(item => [item.file, item.kind]), [['docs/adr/0030-added.md', 'undated']]);
});

test('E3: two source records that collide with each other alone are never repaired, because the current branch contributes neither', t => {
  const { cwd } = repository(t);
  const provenance = integrate(cwd, [], [
    ['2026-01-01T00:00:00Z', { 'docs/adr/0020-first.md': '# ADR 0020: First\n' }],
    ['2026-02-01T00:00:00Z', { 'docs/adr/0020b-second.md': '# ADR 0020b: Second\n' }],
  ]);
  const result = merge.collision(cwd, provenance).data;
  assert.notEqual(result.applicability, 'repair-required');
  assert.deepEqual(result.groups, []);
  assert.deepEqual(result.renames, []);
});

test('E3: origin/main cannot make a shared ancestor record a current contribution', t => {
  const { cwd } = repository(t);
  commit(cwd, '2025-12-01T00:00:00Z', { 'docs/adr/0010-base.md': '# ADR 0010: Base\n' });
  git(cwd, ['checkout', '-qb', 'topic']);
  commit(cwd, '2026-01-01T00:00:00Z', { 'docs/adr/0020-topic.md': '# ADR 0020: Topic\n',
    'docs/adr/0000-INDEX.md': '* [0020: Topic](./0020-topic.md)\n' });
  git(cwd, ['checkout', '-q', 'main']);
  commit(cwd, '2026-02-01T00:00:00Z', { 'docs/adr/0010-main.md': '# ADR 0010: Main\n', 'docs/adr/0020-main.md': '# ADR 0020: Main\n' });
  git(cwd, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  git(cwd, ['checkout', '-q', 'topic']);
  const provenance = merge.provenance(cwd, 'refs/remotes/origin/main', 'rebase', 'no');
  git(cwd, ['rebase', 'origin/main']);
  const result = merge.collision(cwd, provenance).data;
  assert.deepEqual(result.groups.map(group => group.key), ['adr:0020']);
  assert.deepEqual(result.renames.map(item => item.identifier), ['0020a', '0020b']);
  assert.equal(result.reference_updates.find(item => item.file.endsWith('INDEX.md')).new, '* [0020a: Topic](./0020a-topic.md)');
});
