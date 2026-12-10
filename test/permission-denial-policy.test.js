'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.join(__dirname, '..');
const policy = fs.readFileSync(path.join(repoRoot, 'sai/policies/obstacle-escalation.md'), 'utf8');

const section = (text, heading) => {
  const start = text.indexOf(`## ${heading}\n`);
  assert.notEqual(start, -1, `missing section ${heading}`);
  const rest = text.slice(start + heading.length + 4);
  const next = rest.search(/\n## /);
  return next === -1 ? rest : rest.slice(0, next);
};

test('the obstacle policy holds a permission denial section after planned stops', () => {
  const headings = [...policy.matchAll(/^## (.+)$/gm)].map(match => match[1]);
  assert.deepEqual(headings.slice(headings.indexOf('Planned stops'), headings.indexOf('Planned stops') + 2), ['Planned stops', 'Permission denial']);

  const body = section(policy, 'Permission denial');
  assert.match(body, /"no" to a permission prompt/);
  assert.match(body, /configured `deny` rule/);
  assert.match(body, /spends no attempt of the budget/);
  assert.match(body, /another path that the contract's write scope already allows/);
  assert.match(body, /not repeated, with the same tool or another/);
  assert.match(body, /closing report names the action as skipped/);
  assert.match(body, /runs again only when the user picks an option that authorizes it/);
  assert.match(body, /missing tool, an execution error, or a failed check, keeps the ordinary obstacle handling/);
  assert.match(body, /Non-essential action/);
  assert.match(body, /Essential action/);
  assert.match(body, /never asks the worker to reach the same effect through another tool or route/);
  assert.match(body, /never edits permission rules, agent files, or `model` lines to lift it/);
  assert.match(body, /Unattended route/);
});

test('the permission denial rule names no harness', () => {
  const body = section(policy, 'Permission denial');
  assert.doesNotMatch(body, /Claude Code|opencode/i);
});

test('force majeure names agent files, permission rules, and model lines in the shared-system item', () => {
  const body = section(policy, 'Force majeure');
  assert.match(body, /shared-system change[^\n]*agent files, permission rules, and `model` lines/);
  assert.doesNotMatch(body, /^- an agent file/m);
});
