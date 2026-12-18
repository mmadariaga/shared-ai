'use strict';

// `inspect-assignment-set`: every linked reference of a set, derived from its verified documents, inspected in one call.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const backlog = require('../sai/tools/to-backlog');
const doc = require('../sai/tools/change-document');
const transfer = require('../sai/tools/subagent-reports');
const { readRequest, normalizeRequestText } = require('../sai/tools/yaml-subset');
const { document } = require('./helpers/change-document-fixture');

const root = path.join(__dirname, '..');
const registry = require('../skills/universal/to-backlog/providers/registry.json');
const ISSUE = n => `https://github.com/owner/repo/issues/${n}`;

function withDirectory(t) {
  const { dir } = transfer.open('claude');
  t.after(() => transfer.close(dir));
  return (name, text) => ({ document_file: transfer.put(dir, name, Buffer.from(text)).path, document_hash: doc.hashDocument(text) });
}

// A stub adapter answers inspect-assignment from a table keyed by reference; a missing row is the parent refusal.
function stub(table) {
  const calls = [];
  const adapter = {
    async 'inspect-assignment'(request) {
      calls.push(request);
      const row = table[request.reference];
      if (!row) throw new Error('Assignment requires a verified child and parent; parent responsibility is preserved');
      return { status: 'complete', issue: request.reference, parent: row.parent ?? null, actor: row.actor, assignees: row.assignees };
    },
  };
  return { calls, io: { loadAdapter: () => adapter } };
}

test('every linked issue assigned only to its actor gives omit-keep, in one call per distinct reference', async t => {
  const put = withDirectory(t);
  const documents = [put('one.md', document('one', { origin: ISSUE(2) })), put('two.md', document('two', { origin: ISSUE(3) }))];
  const { calls, io } = stub({ [ISSUE(2)]: { actor: 'me', assignees: ['me'], parent: ISSUE(1) }, [ISSUE(3)]: { actor: 'me', assignees: ['me'], parent: ISSUE(1) } });
  const result = await backlog.inspectAssignmentSet({ documents }, registry, io);
  assert.equal(result.status, 'complete');
  assert.equal(result.form, 'omit-keep');
  assert.deepEqual(result.unlinked, []);
  assert.deepEqual(result.issues, [
    { change_name: 'one', reference: ISSUE(2), provider: 'github', status: 'complete', actor: 'me', assignees: ['me'], parent: ISSUE(1), error: null },
    { change_name: 'two', reference: ISSUE(3), provider: 'github', status: 'complete', actor: 'me', assignees: ['me'], parent: ISSUE(1), error: null },
  ]);
  assert.deepEqual(calls.map(call => [call.provider, call.reference]), [['github', ISSUE(2)], ['github', ISSUE(3)]]);
});

test('no linked document and no origin gives intent, with every document listed as unlinked', async t => {
  const put = withDirectory(t);
  const { calls, io } = stub({});
  const result = await backlog.inspectAssignmentSet({ documents: [put('one.md', document('one')), put('two.md', document('two'))] }, registry, io);
  assert.deepEqual(result, { status: 'complete', form: 'intent', issues: [], unlinked: ['one', 'two'] });
  assert.equal(calls.length, 0);
});

test('another assignee, an empty assignment, or an unlinked document gives concrete', async t => {
  const put = withDirectory(t);
  const other = stub({ [ISSUE(2)]: { actor: 'me', assignees: ['me', 'you'] } });
  assert.equal((await backlog.inspectAssignmentSet({ documents: [put('a.md', document('a', { origin: ISSUE(2) }))] }, registry, other.io)).form, 'concrete');
  const empty = stub({ [ISSUE(2)]: { actor: 'me', assignees: [] } });
  assert.equal((await backlog.inspectAssignmentSet({ documents: [put('b.md', document('b', { origin: ISSUE(2) }))] }, registry, empty.io)).form, 'concrete');
  const mixed = stub({ [ISSUE(2)]: { actor: 'me', assignees: ['me'] } });
  const result = await backlog.inspectAssignmentSet({ documents: [put('c.md', document('c', { origin: ISSUE(2) })), put('d.md', document('d'))] }, registry, mixed.io);
  assert.equal(result.form, 'concrete');
  assert.deepEqual(result.unlinked, ['d']);
});

test('a failed inspection of a document issue gives concrete; a failing parent origin is listed but never blocks omit-keep', async t => {
  const put = withDirectory(t);
  const linkedParent = stub({});
  const failed = await backlog.inspectAssignmentSet({ documents: [put('p.md', document('p', { origin: ISSUE(1) }))] }, registry, linkedParent.io);
  assert.equal(failed.form, 'concrete');
  assert.equal(failed.issues[0].status, 'failed');
  const { calls, io } = stub({ [ISSUE(2)]: { actor: 'me', assignees: ['me'], parent: ISSUE(1) }, [ISSUE(3)]: { actor: 'me', assignees: ['me'], parent: ISSUE(1) } });
  const documents = [put('one.md', document('one', { origin: ISSUE(2) })), put('two.md', document('two', { origin: ISSUE(3) }))];
  const result = await backlog.inspectAssignmentSet({ documents, origin: ISSUE(1) }, registry, io);
  assert.equal(result.form, 'omit-keep');
  assert.deepEqual(result.issues[2], { change_name: null, reference: ISSUE(1), provider: 'github', status: 'failed', actor: null, assignees: null, parent: null, error: 'Assignment requires a verified child and parent; parent responsibility is preserved' });
  assert.deepEqual(calls.map(call => call.reference), [ISSUE(2), ISSUE(3), ISSUE(1)]);
});

test('an origin with no linked document gives concrete, and an origin equal to a linked reference is inspected once', async t => {
  const put = withDirectory(t);
  const alone = stub({ [ISSUE(7)]: { actor: 'me', assignees: [] } });
  const result = await backlog.inspectAssignmentSet({ documents: [put('one.md', document('one'))], origin: ISSUE(7) }, registry, alone.io);
  assert.equal(result.form, 'concrete');
  assert.deepEqual(result.issues.map(issue => [issue.change_name, issue.reference, issue.status]), [[null, ISSUE(7), 'complete']]);
  const same = stub({ [ISSUE(2)]: { actor: 'me', assignees: ['me'] } });
  const once = await backlog.inspectAssignmentSet({ documents: [put('two.md', document('two', { origin: ISSUE(2) }))], origin: ISSUE(2) }, registry, same.io);
  assert.equal(once.form, 'omit-keep');
  assert.equal(same.calls.length, 1);
});

test('a reference no single registered provider owns fails on its issue; an empty set is rejected', async t => {
  const put = withDirectory(t);
  const azureOnly = { providers: registry.providers.filter(entry => entry.id === 'azuredevops') };
  const { calls, io } = stub({});
  const result = await backlog.inspectAssignmentSet({ documents: [put('one.md', document('one', { origin: ISSUE(2) }))] }, azureOnly, io);
  assert.equal(result.form, 'concrete');
  assert.equal(result.issues[0].status, 'failed');
  assert.match(result.issues[0].error, /^origin-provider-ambiguous/);
  assert.equal(result.issues[0].provider, null);
  assert.equal(calls.length, 0);
  await assert.rejects(backlog.inspectAssignmentSet({ documents: [] }, registry, io), /at least one/);
});

test('a document that fails its hash is rejected before any inspection', async t => {
  const put = withDirectory(t);
  const reference = put('one.md', document('one', { origin: ISSUE(2) }));
  const { calls, io } = stub({});
  await assert.rejects(backlog.inspectAssignmentSet({ documents: [{ ...reference, document_hash: 'f'.repeat(64) }] }, registry, io), /does not match its hash/);
  assert.equal(calls.length, 0);
});

test('the help example of inspect-assignment-set passes the request validation, and wrong shapes are named', () => {
  const run = spawnSync(process.execPath, [path.join(root, 'sai/tools/to-backlog.js'), 'inspect-assignment-set', path.join(root, 'skills/universal/to-backlog/providers/registry.json'), '--help'], { encoding: 'utf8' });
  assert.equal(run.status, 0);
  const help = JSON.parse(run.stdout);
  assert.ok(help.notes.some(line => line.startsWith('  required documents: ')));
  assert.ok(help.notes.some(line => line.startsWith('  optional origin: ')));
  assert.ok(help.notes.some(line => line.startsWith('form: `omit-keep`')));
  const request = normalizeRequestText(readRequest(help.content[0].text));
  assert.equal(backlog.validateAssignmentSetRequest(request), request);
  assert.throws(() => backlog.validateAssignmentSetRequest({ ...request, references: [] }), /Unknown request field: references/);
  assert.throws(() => backlog.validateAssignmentSetRequest({ documents: [{ document_file: 'relative.md', document_hash: 'a'.repeat(64) }] }), /absolute path/);
  assert.throws(() => backlog.validateAssignmentSetRequest({ documents: [{ document_file: '/a.md', document_hash: 'short' }] }), /sha256/);
});
