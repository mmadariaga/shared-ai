'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fetch = require('../skills/universal/fetch/fetch.js');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('tool resolution and the worker contract both load the tool source policy', () => {
  assert.ok(fs.existsSync(path.join(root, 'sai/policies/tool-source.md')));
  for (const file of ['sai/policies/tool-resolution.md', 'sai/policies/subagent-worker.md']) {
    const loads = fetch.parseDirectives(read(file)).filter((d) => !d.conditional).map((d) => d.subpath);
    assert.ok(loads.includes('sai/policies/tool-source.md'), file);
  }
});

test('the self-contained expert prompt carries the short form and loads no policy', () => {
  const prompt = read('sai/commands/expert/worker.md');
  assert.deepEqual(fetch.parseDirectives(prompt), []);
  const rule = prompt.split('\n').find((line) => line.includes('SAI tool') && line.includes('source'));
  assert.ok(rule, 'the prompt states when a SAI tool\'s source may be read');
  for (const term of ['--help', 'output', '`summary`']) assert.ok(rule.includes(term), term);
});
