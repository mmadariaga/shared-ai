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

const fs = require('node:fs');
const os = require('node:os');
const { defaultRegistry, recoverOperation } = require('../sai/tools/to-backlog');

// A neutral scratch root: an ancestor named `opencode` would change harness detection.
function scratch() { return fs.mkdtempSync(path.join(os.tmpdir(), 'tb-registry-')); }
function place(rootDirectory, relative) {
  const file = path.join(rootDirectory, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '{"providers":[]}');
  return file;
}

test('without a registry argument the tool reads the registry of its own installation, installed or checkout', () => {
  const installed = scratch();
  fs.mkdirSync(path.join(installed, 'sai/tools'), { recursive: true });
  const installedRegistry = place(installed, 'skills/to-backlog/providers/registry.json');
  assert.equal(defaultRegistry(path.join(installed, 'sai/tools')), installedRegistry);
  const checkout = scratch();
  fs.mkdirSync(path.join(checkout, 'sai/tools'), { recursive: true });
  const checkoutRegistry = place(checkout, 'skills/universal/to-backlog/providers/registry.json');
  assert.equal(defaultRegistry(path.join(checkout, 'sai/tools')), checkoutRegistry);
  const empty = scratch();
  assert.throws(() => defaultRegistry(path.join(empty, 'sai/tools')), /Provider registry .* not found/);
  for (const directory of [installed, checkout, empty]) fs.rmSync(directory, { recursive: true, force: true });
});

test('the help example without a registry gives the same output as the explicit registry', () => {
  const directory = scratch();
  const input = path.join(directory, 'request.yaml');
  fs.writeFileSync(input, help('resolve-origin').content[0].text);
  const tool = path.join(root, 'sai/tools/to-backlog.js');
  assert.deepEqual(help('resolve-origin').examples, ['node sai/tools/to-backlog.js resolve-origin --input-file request.yaml']);
  const implicit = spawnSync(process.execPath, [tool, 'resolve-origin', '--input-file', input], { encoding: 'utf8', cwd: directory });
  const explicit = spawnSync(process.execPath, [tool, 'resolve-origin', registryPath, '--input-file', input], { encoding: 'utf8', cwd: directory });
  assert.equal(implicit.status, 0, implicit.stdout + implicit.stderr);
  assert.equal(implicit.stdout, explicit.stdout);
  assert.equal(JSON.parse(implicit.stdout).instructions, 'providers/github-update.md');
  fs.rmSync(directory, { recursive: true, force: true });
});

test('the recovery verbs document auto_continue and the saved receipt, and the content verbs the YAML request', () => {
  for (const operation of ['recover', 'recover-set', 'recover-set-update']) {
    const notes = help(operation).notes;
    assert.ok(notes.some(line => line.startsWith('  optional auto_continue: ')), operation);
    assert.ok(notes.includes('  required receipt: absolute path of the receipt the publication attempt saved'), operation);
  }
  assert.ok(help('recover-update').notes.includes('  required receipt: absolute path of the receipt the publication attempt saved'));
  assert.ok(help('publish').notes.some(line => line.startsWith('  required receipt: new absolute path')));
  for (const operation of ['query', 'publish', 'query-update', 'update', 'query-set', 'publish-set', 'query-set-update', 'update-set']) {
    assert.ok(help(operation).notes.some(line => line.startsWith('Write a request with model-drafted text as YAML')), operation);
  }
  assert.ok(help('query-set').notes.some(line => line.includes('`origin-already-published`') && line.includes('`origin-destination-mismatch`')));
  assert.ok(help('resolve').notes.some(line => line.includes('explicit input, then those settings, then the Git remotes')));
});

// A recovery adapter double: verification returns `verified`; the continuing verb records its request and
// claims the retry through the real gate, as every adapter does.
function recoveryDouble(verified) {
  const calls = [];
  const gate = require('../sai/tools/backlog-publication-retry');
  const continuing = async request => {
    calls.push(request);
    const receipt = JSON.parse(fs.readFileSync(request.receipt, 'utf8'));
    gate.authorize(request, receipt, request.receipt, (file, value) => fs.writeFileSync(file, JSON.stringify(value)));
    return { status: 'complete', continued: true };
  };
  const adapter = {
    recover: async request => (request.confirmation ? continuing(request) : { ...verified }),
    'recover-set': async () => ({ ...verified }),
    'continue-set': continuing,
    'recover-set-update': async () => ({ ...verified }),
    'continue-set-update': continuing,
  };
  const registry = { providers: ['github', 'gitlab'].map(id => ({ id, capabilities: Object.keys(adapter), adapter: 'to-backlog-double.js', instructions: 'providers/double.md' })) };
  return { calls, registry, io: { loadAdapter: () => adapter } };
}
function receiptFile(content = {}) {
  const directory = scratch();
  const file = path.join(directory, 'receipt.json');
  fs.writeFileSync(file, JSON.stringify(content));
  return file;
}
const PENDING = { status: 'partial_failure', pending: [1], continuation: 'token-1' };

test('auto_continue continues verified pending work once, through the retry gate, in the same call', async () => {
  for (const [operation, next] of [['recover-set', 'continue-set'], ['recover-set-update', 'continue-set-update'], ['recover', 'recover']]) {
    const { calls, registry, io } = recoveryDouble(PENDING);
    const receipt = receiptFile();
    const result = await recoverOperation(operation, { provider: 'github', receipt, auto_continue: true }, registry, io);
    assert.deepEqual(result, { status: 'complete', continued: true, auto_continue: 'continued' }, next);
    assert.deepEqual(calls, [{ provider: 'github', receipt, confirmation: 'token-1', automatic_retry: true }], next);
    assert.equal(JSON.parse(fs.readFileSync(receipt, 'utf8')).automatic_retry_consumed, true, next);
  }
});

test('auto_continue returns the verification unchanged when the retry is consumed, nothing is pending, or fallback is asked', async () => {
  const consumed = recoveryDouble(PENDING);
  const spent = await recoverOperation('recover-set', { provider: 'github', receipt: receiptFile({ automatic_retry_consumed: true }), auto_continue: true }, consumed.registry, consumed.io);
  assert.deepEqual(spent, { ...PENDING, auto_continue: 'exhausted' });
  assert.equal(consumed.calls.length, 0);

  for (const verified of [{ status: 'complete', continuation: 'token-1' }, { status: 'partial_failure', message: 'Relationship verification incomplete; consult the user' }, { status: 'uncertain', candidates: [{ url: 'u' }], continuation: 'token-1' }]) {
    const none = recoveryDouble(verified);
    assert.deepEqual(await recoverOperation('recover-set', { provider: 'github', receipt: receiptFile(), auto_continue: true }, none.registry, none.io), { ...verified, auto_continue: 'not-applicable' });
    assert.equal(none.calls.length, 0);
  }

  const fallback = recoveryDouble({ ...PENDING, fallback_proposal: { hierarchy: 'written' } });
  const receipt = receiptFile();
  const written = await recoverOperation('recover-set', { provider: 'github', receipt, fallback: 'written', auto_continue: true }, fallback.registry, fallback.io);
  assert.equal(written.auto_continue, 'needs-approval');
  assert.equal(fallback.calls.length, 0);
  assert.equal(JSON.parse(fs.readFileSync(receipt, 'utf8')).automatic_retry_consumed, undefined);
});

test('auto_continue never continues an individual recovery outside GitHub, and without the field nothing changes', async () => {
  const other = recoveryDouble(PENDING);
  assert.equal((await recoverOperation('recover', { provider: 'gitlab', receipt: receiptFile(), auto_continue: true }, other.registry, other.io)).auto_continue, 'not-applicable');
  assert.equal(other.calls.length, 0);
  const plain = recoveryDouble(PENDING);
  assert.deepEqual(await recoverOperation('recover-set', { provider: 'github', receipt: receiptFile() }, plain.registry, plain.io), PENDING);
  assert.equal(plain.calls.length, 0);
  await assert.rejects(recoverOperation('recover', { provider: 'github', receipt: receiptFile(), auto_continue: true, confirmation: 'token-1' }, plain.registry, plain.io), /pass no confirmation or automatic_retry/);
});
