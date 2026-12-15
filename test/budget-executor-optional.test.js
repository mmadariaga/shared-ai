'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { parseDirectives } = require('../skills/universal/fetch/fetch.js');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('Plan names the session shell for run-file writes, not for mechanical checks', () => {
  const card = read('sai/commands/plan/cycle.md');
  const runState = card.split('## Run state\n')[1].split('\n## ')[0];
  const checks = card.split('## Mechanical checks\n')[1].split('\n## ')[0];
  assert.match(runState, /writes them through the session shell/);
  assert.doesNotMatch(checks, /\b(?:shell|executor|runner)\b/i);
  assert.match(checks, /Read only the failing lines/);
  assert.match(checks, /A segment does not close while a check fails/);
});

test('Explore investigates in its own shell without triggering the investigation-batch policy', () => {
  const directives = parseDirectives(read('sai/commands/explore/body.md'));
  const loads = directives.filter(item => item.subpath === 'sai/policies/investigation-batch.md');
  assert.equal(loads.length, 1);
  assert.equal(loads[0].conditional, true);
  const policy = read(loads[0].subpath);
  assert.match(policy, /not apply to\s+session-shell commands/);
  assert.match(policy, /Put every independent command you delegate in one investigation batch/);
  assert.match(policy, /2 command-runner dispatches per investigation question/);
  assert.match(policy, /own shell is not a dispatch and never counts\s+toward the cap/);
});

test('The gate reports the observed suite result with execution status and summaries', () => {
  const suiteRun = read('sai/commands/explore/direct-build-coordinator.md').split('**Suite run.**')[1].split('\n')[0];
  assert.match(suiteRun, /exact lines, whether each ran, and the results defined by `@sai\/policies\/test-execution\.md` § Run/);
  assert.match(read('sai/policies/test-execution.md'), /its exit code, its summary line .* or an explicit statement that the summary is missing, and its failing tests/);
});
