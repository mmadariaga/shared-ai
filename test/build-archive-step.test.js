'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fetch = require('../skills/universal/fetch/fetch.js');

const read = relative => fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');
const card = read('sai/commands/build/coordinator.md');
const step = read('sai/commands/build/archive.md');

test('the archive flag reaches the inspection that resolves the answers', () => {
  assert.match(card, /`sai-state implement-inspect` once with caller `build`, the accepted name and any parsed `publish`, `expert` and `archive` values/);
});

test('the archive step loads every contract it applies, and never the archive card', () => {
  const loaded = fetch.parseDirectives(step).map(item => item.subpath);
  assert.deepEqual(loaded, [
    'sai/policies/foreign-index-preservation.md',
    'sai/commands/archive/archive-commit-gate.instructions.md',
    'sai/policies/no-commit-guard.md',
    'sai/orchestration/workers/bindings/archive-worker.md',
  ]);
});

test('the archive step restores a pending record first, moves, sets aside, commits, and restores', () => {
  const order = ['restore any pending record', '**CLI archive.**', '**Set aside the staged work.**', '**Commit.**', '**Restore the staged work.**'].map(text => step.indexOf(text));
  assert.ok(order.every((at, index) => at > (order[index - 1] ?? -1)), order.join(' '));
});

test('the guard window closes before the archive commit, which a later verify would undo', () => {
  assert.match(step, /Run `verify` once the worker's report is in and \*\*before\*\* the commit/);
});

test('an archived change is a result of the closing report, not a warning', () => {
  assert.match(read('sai/policies/implementation-closing-report.md'), /An archived change is a result, not a warning: give no `\/sai-archive` hint/);
});
