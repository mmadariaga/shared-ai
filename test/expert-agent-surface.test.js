'use strict';

// E7: the closing lines and the unpresentable-question literals of the expert
// agent surface. The labels, keys, and flag are covered by the settings and
// command tests; this file pins the user-facing literals Scope names.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.join(__dirname, '..');
const read = relative => fs.readFileSync(path.join(repoRoot, relative), 'utf8');

test('the expert agent closing lines carry the new name', () => {
  assert.match(read('sai/policies/expert.md'), /`Expert agent: no findings\.`/);
  assert.match(read('sai/commands/explore/steps/expert-checkpoint.md'), /`Expert agent: reported High=1 Medium=2 Low=0; accepted High=1 Medium=0 Low=0`/);
});

test('the explore checkpoint question is the signed-off one', () => {
  const card = read('sai/commands/explore/steps/expert-checkpoint.md');
  assert.match(card, /`Hand these change documents to the expert agent before continuing\? A new worker reads them against the agreed Goal, Scope, Capabilities, and Edge cases, and proposes corrections.`/);
});

test('the deep-review unpresentable Start round names the expert agent literal when its answer is pending', () => {
  const card = read('sai/commands/deep-review/coordinator.md');
  assert.match(card, /Cannot start \/sai-deep-review: the Start questions cannot be asked; pass --unattended to run without them\. To choose the expert agent mode, pass --expert no or auto, or set expert\.deepReview\./);
  assert.match(card, /when only the audit question is pending, with `Cannot start \/sai-deep-review: the Start questions cannot be asked; pass --unattended to run without them\.`/);
});

test('the direct-build unpresentable Start question names the expert agent literal', () => {
  // The card asks the Start question of expert.md, which owns the literal.
  const card = read('sai/policies/expert.md');
  assert.match(card, /Cannot start \/sai-direct-build: no expert agent answer; pass --expert no, auto or ask, or set expert\.build\./);
});
