'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { COMMAND_FIELDS } = require('../sai/tools/worker-report-validator.js');

const AUDITS = ['security', 'performance', 'accessibility'];
const card = fs.readFileSync(path.join(__dirname, '..', 'sai', 'commands', 'audit', 'worker-common.md'), 'utf8');

test('audit worker card: the report shapes live in the validator, not in the card', () => {
  assert.doesNotMatch(card, /```yaml/);
  assert.match(card, /`subagent-reports\.js put --command <audit>` validates it against your audit's shapes in `worker-report-validator\.js validate --help --command <audit>`/);
});

for (const audit of AUDITS) {
  test(`audit worker card: the ${audit} counts rule matches the keys its validator accepts`, () => {
    const keys = COMMAND_FIELDS[audit].counts.type.keys;
    assert.deepEqual(keys.slice(0, 4), ['critical', 'high', 'medium', 'low']);
    // The card names the one key that differs between the audits.
    assert.match(card, /`counts` carries exactly the keys of your audit \(`informational` for performance and accessibility only\)/);
    assert.equal(keys.includes('informational'), audit !== 'security');
  });
}
