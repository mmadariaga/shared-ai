'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const validator = require('../sai/tools/worker-report-validator.js');

const verdict = extra => validator.validateText(
  JSON.stringify({ status: 'completed', summary: 'ok', changed_files: [], ...extra }), 'terminal', { command: 'build-review' });
const finding = { identifier: 'F1', location: 'src/app.js', issue: 'the empty case has no test' };

test('a build-review report lists the defects that need a test change in optional findings', () => {
  assert.deepEqual(verdict({ patches: [], findings: [finding] }).errors, []);
  assert.deepEqual(verdict({ patches: [], findings: [] }).errors, []);
  assert.deepEqual(verdict({ patches: [] }).errors, [], 'findings is optional');
});

test('a build-review finding has exactly its three string keys, on a completed report only', () => {
  assert.match(verdict({ patches: [], findings: [{ identifier: 'F1', issue: 'x' }] }).errors.join(), /findings\[0\] must have exactly the keys/);
  assert.match(verdict({ patches: [], findings: [{ ...finding, severity: 'High' }] }).errors.join(), /findings\[0\] must have exactly the keys/);
  assert.match(verdict({ status: 'failed', findings: [finding] }).errors.join(), /findings/);
});
