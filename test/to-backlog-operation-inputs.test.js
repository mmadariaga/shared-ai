'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { dispatch } = require('../sai/tools/to-backlog');

const root = path.join(__dirname, '..');
const registryPath = path.join(root, 'skills/universal/to-backlog/providers/registry.json');

function help(operation) {
  const result = spawnSync(process.execPath, [path.join(root, 'sai/tools/to-backlog.js'), operation, registryPath, '--help'], { encoding: 'utf8' });
  assert.equal(result.status, 0, operation);
  return JSON.parse(result.stdout);
}

test('the help of inspect-assignment lists its required input fields and a content example', () => {
  const block = help('inspect-assignment');
  assert.ok(block.notes.includes('  required provider: registered provider id, such as `github`'));
  assert.ok(block.notes.some(line => line.startsWith('  required reference: ')));
  assert.ok(block.content.some(item => item.text.startsWith('{\n  "provider":')));
  assert.ok(!block.notes.some(line => line.startsWith('Example request: ')));
});

test('a field only one provider reads is listed as optional and names that provider', () => {
  const line = help('query').notes.find(entry => entry.startsWith('  optional type: '));
  assert.match(line, /Azure DevOps only/);
});

test('an unsupported dispatch names whether the provider is missing or the operation is', async () => {
  const registry = { providers: [{ id: 'github', capabilities: ['query'], adapter: 'to-backlog-github.js', instructions: 'providers/github.md' }] };
  assert.deepEqual(await dispatch('publish', { provider: 'github' }, registry, {}), { status: 'unsupported', provider: 'github', reason: 'capability-missing' });
  assert.deepEqual(await dispatch('publish', { provider: 'jira' }, registry, {}), { status: 'unsupported', provider: 'jira', reason: 'provider-not-registered' });
});

test('the set operations list the fields their adapters read', () => {
  const update = help('query-set-update').notes;
  for (const field of ['origin', 'title', 'description', 'documents']) assert.ok(update.some(line => line.startsWith(`  required ${field}: `)), field);
  assert.ok(!update.some(line => / baseline: /.test(line)));
  const query = help('query-set').notes;
  assert.ok(query.some(line => line.startsWith('  required description: ')));
  assert.ok(query.some(line => line.startsWith('  optional origin_baseline: ')));
  assert.ok(help('continue-set').notes.some(line => line.startsWith('  optional automatic_retry: ')));
});

test('verify-assignment requires expected_parent, which an absent value never verifies', () => {
  const block = help('verify-assignment');
  assert.ok(block.notes.some(line => line.startsWith('  required expected_parent: ')));
  assert.ok(block.content.some(item => item.text.includes('"expected_parent": null')));
});

test('a single-item request names its content as title and description or as a document', () => {
  for (const operation of ['query', 'publish', 'query-update', 'update']) {
    const notes = help(operation).notes;
    assert.ok(notes.some(line => line.startsWith('  optional title: ')), operation);
    assert.ok(notes.some(line => line.startsWith('  optional document: ')), operation);
    assert.ok(notes.includes('Content: either `title` and `description`, or `document`, never both.'), operation);
  }
});
