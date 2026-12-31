'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, spawnSync } = require('node:child_process');
const tool = require('../sai/tools/to-pr');
const { readRequest } = require('../sai/tools/yaml-subset');
const { resolveTempRoot } = require('../sai/tools/temp-root');
const registry = require('../skills/universal/to-pr/providers/registry.json');
const { linkDirectory, linkFile } = require('./helpers/links');

function fixture(provider, existing = false) {
  const host = provider === 'github' ? 'github.com' : 'gitlab.example.com';
  const url = `https://${host}/team/repo`;
  const state = { head: 'a'.repeat(40), remoteHead: 'a'.repeat(40), rows: [], mutations: [], calls: [], labels: ['bug', 'enhancement', 'performance', 'wontfix'] };
  const row = (title = 'feat: old content', description = 'Old description') => provider === 'github'
    ? { number: 7, node_id: 'PR_7', draft: false, html_url: `${url}/pull/7`, title, body: description, updated_at: 'version', head: { ref: 'feature', repo: { id: 9 } }, base: { ref: 'main' } }
    : { iid: 7, draft: false, web_url: `${url}/-/merge_requests/7`, title, description, updated_at: 'version', source_project_id: 9, target_project_id: 9, source_branch: 'feature', target_branch: 'main' };
  if (existing) state.rows = [row()];
  const io = { registry, run(command, args, input) {
    state.calls.push({ command, args, input });
    if (command === 'git') {
      if (args[0] === 'symbolic-ref') return 'feature\n';
      if (args[0] === 'rev-parse') return state.head;
      if (args[0] === 'status') return ' M pending.txt\n';
      if (args[0] === 'fetch') return '';
      if (args[0] === 'remote') return args.length === 1 ? 'origin\n' : `${url}.git\n`;
      if (args[0] === 'ls-remote') return state.remoteHead ? `${state.remoteHead}\trefs/heads/feature\n` : '';
      if (args[0] === 'push') { state.mutations.push({ command, args }); state.remoteHead = state.head; return ''; }
      if (args[0] === 'log') return `${state.head}\nfeat: add feature`;
      if (args.includes('diff')) return 'committed diff';
      throw new Error('Unexpected Git operation');
    }
    if (command === 'glab' && args[0] === 'repo') return JSON.stringify({ id: 9, web_url: url, path_with_namespace: 'team/repo', default_branch: 'main', visibility: 'private', archived: false });
    assert.equal(command, provider === 'github' ? 'gh' : 'glab');
    const endpoint = args[1], method = args[args.indexOf('--method') + 1];
    if (endpoint === 'repos/team/repo') return JSON.stringify({ id: 9, html_url: url, default_branch: 'main', private: false, archived: false });
    if (method === 'GET' && endpoint === 'user') return JSON.stringify(provider === 'github' ? { login: 'octo' } : { id: 5, username: 'octo' });
    if (method === 'GET' && /\/labels\?/.test(endpoint)) return JSON.stringify(Number(/&page=(\d+)/.exec(endpoint)[1]) === 1 ? state.labels.slice(0, 100).map(name => ({ name })) : state.labels.slice(100, 200).map(name => ({ name })));
    if (method === 'GET') return JSON.stringify(state.rows);
    const body = JSON.parse(input);
    state.mutations.push({ command, method, endpoint, body });
    if (endpoint === 'graphql') {
      assert.equal(body.variables.id, 'PR_7');
      if (state.markReadyFails) throw new Error('GraphQL refused');
      const markReady = /markPullRequestReadyForReview/.test(body.query);
      state.rows[0].draft = state.keepDraft ? true : !markReady;
      return JSON.stringify({ data: markReady ? { markPullRequestReadyForReview: { pullRequest: { id: 'PR_7', isDraft: false } } } : { convertPullRequestToDraft: { pullRequest: { id: 'PR_7', isDraft: true } } } });
    }
    if (provider === 'github' && /\/issues\/\d+$/.test(endpoint)) {
      // Second call after creation: the assignee and labels of the created pull request.
      if (state.labelCallFails) throw new Error('Labelling refused');
      Object.assign(state.rows[0], { assignees: (body.assignees || []).map(login => ({ login })), labels: (body.labels || []).map(name => ({ name })) });
      return '{}';
    }
    const wasDraft = state.rows[0]?.draft;
    state.rows = [row(body.title, body.body ?? body.description)];
    state.rows[0].draft = state.dropDraft ? false : provider === 'github' ? (body.draft ?? wasDraft ?? false) : /^Draft: /.test(body.title);
    if (provider === 'gitlab' && !state.dropLabels) Object.assign(state.rows[0], { assignees: (body.assignee_ids || []).map(() => ({ id: 5, username: 'octo' })), labels: body.labels ? body.labels.split(',') : [] });
    if (state.loseResponse) throw new Error('Lost response');
    return JSON.stringify(state.rows[0]);
  } };
  return { state, io, request: { provider, repository: provider === 'github' ? 'team/repo' : url, base: 'main', remote: 'origin', title: 'feat: add feature', description: '## Summary\nCommitted feature' } };
}
function temporaryDirectory(t, prefix) {
  const directory = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}
function receipt(t) {
  const directory = temporaryDirectory(t, 'to-pr-test-');
  return path.join(directory, 'receipt.json');
}
// publish creates its own receipt; the tests hand it the directory of a known receipt path instead.
const withReceipt = (io, file) => ({ ...io, makeTempDir: () => path.dirname(file) });

test('a Plan or Build target restricts existing publication operations to one push URL and base', async t => {
  const { request, io, state } = fixture('github');
  const { base, ...unresolved } = request;
  const initial = await tool.destination(unresolved, io);
  assert.equal(base, initial.base);
  const held = {
    provider: request.provider, host: initial.target.host, repository_id: initial.target.id,
    source: initial.source, base: initial.base, remote: initial.remote, push_url: initial.pushUrl,
  };
  const input = { ...unresolved, authorized_target: held, unattended: true };
  const run = io.run;
  let pushUrls = [held.push_url];
  let defaultBranch = 'main';
  io.run = (command, args, data) => {
    if (command === 'git' && args[0] === 'remote' && args.includes('--all')) return pushUrls.join('\n');
    if (command === 'gh' && args[1] === 'repos/team/repo') {
      return JSON.stringify({ ...JSON.parse(run(command, args, data)), default_branch: defaultBranch });
    }
    return run(command, args, data);
  };
  for (const [urls, branch] of [
    [[held.push_url, 'https://github.com/elsewhere/another.git'], 'main'],
    [[held.push_url], 'trunk'],
  ]) {
    pushUrls = urls;
    defaultBranch = branch;
    await assert.rejects(() => tool.push(input, io), { refusal: 'target-changed' });
    await assert.rejects(() => tool.publish({ ...input, harness: 'claude' }, withReceipt(io, receipt(t))), { refusal: 'target-changed' });
    assert.deepEqual(state.mutations, []);
  }
  defaultBranch = 'main';
  state.remoteHead = null;
  assert.equal((await tool.push(input, io)).status, 'complete');
  assert.deepEqual(state.mutations[0].args, ['push', '--', held.push_url, `${state.head}:refs/heads/feature`]);
});

for (const provider of ['github', 'gitlab']) {
  for (const existing of [false, true]) {
    test(`${provider} publish_pr_as_draft:true ${existing ? 'keeps the state of an existing ready request' : 'creates a draft'} and verifies state`, async t => {
      const { io, request, state } = fixture(provider, existing);
      const input = { ...request, publish_pr_as_draft: true };
      const ready = await tool.query(input, io);
      assert.equal(ready.proposal.publish_pr_as_draft, true);
      await assert.rejects(async () => await tool.publish({ ...input, approved: true, confirmation: (await tool.query({ ...request, publish_pr_as_draft: false }, io)).confirmation, harness: 'claude' }, withReceipt(io, receipt(t))), /approval/);
      assert.equal(state.mutations.length, 0);
      const result = await tool.publish({ ...input, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)));
      assert.equal(result.status, 'complete');
      assert.deepEqual(result.publish_pr_as_draft, { value: true, status: 'complete' });
      assert.equal(Object.hasOwn(result, 'draft'), false);
      assert.equal(Object.hasOwn(result, 'ready'), false);
      assert.equal(result.request.isDraft, !existing, 'a ready request is never turned back into a draft');
      assert.equal(state.rows.length, 1);
      assert.equal(state.mutations.some(row => row.endpoint === 'graphql'), false);
      if (provider === 'github' && !existing) assert.equal(state.mutations[0].body.draft, true);
      if (provider === 'github' && existing) assert.equal(Object.hasOwn(state.mutations[0].body, 'draft'), false);
      if (provider === 'gitlab') assert.equal(state.mutations[0].body.title, existing ? 'feat: add feature' : 'Draft: feat: add feature');
      assert.equal((await tool.query(input, io)).status, 'no_changes');
    });
  }
  test(`${provider} a request without publish_pr_as_draft behaves as publish_pr_as_draft:true`, async t => {
    const { io, request, state } = fixture(provider);
    const ready = await tool.query(request, io);
    assert.equal(ready.proposal.publish_pr_as_draft, true);
    const result = await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(result.status, 'complete');
    assert.deepEqual(result.publish_pr_as_draft, { value: true, status: 'complete' });
    assert.equal(result.request.isDraft, true);
    if (provider === 'github') assert.equal(state.mutations[0].body.draft, true);
    else assert.equal(state.mutations[0].body.title, 'Draft: feat: add feature');
  });
  test(`${provider} publish_pr_as_draft:false is accepted in an interactive publication, creates a ready request and marks an existing draft ready`, async t => {
    const created = fixture(provider);
    const queried = await tool.query({ ...created.request, publish_pr_as_draft: false }, created.io);
    assert.equal(queried.proposal.publish_pr_as_draft, false);
    const first = await tool.publish({ ...created.request, publish_pr_as_draft: false, approved: true, confirmation: queried.confirmation, harness: 'claude' }, withReceipt(created.io, receipt(t)));
    assert.equal(first.status, 'complete');
    assert.deepEqual(first.publish_pr_as_draft, { value: false, status: 'complete' });
    assert.equal(first.request.isDraft, false);
    if (provider === 'github') assert.equal(Object.hasOwn(created.state.mutations[0].body, 'draft'), false);
    else assert.equal(created.state.mutations[0].body.title, 'feat: add feature');
    const { io, request, state } = fixture(provider, true);
    state.rows[0].draft = true;
    if (provider === 'gitlab') state.rows[0].title = 'Draft: feat: old content';
    const ready = await tool.query({ ...request, publish_pr_as_draft: false }, io);
    const result = await tool.publish({ ...request, publish_pr_as_draft: false, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(result.status, 'complete');
    assert.equal(result.request.isDraft, false);
    assert.equal(state.mutations.some(row => row.endpoint === 'graphql' && /markPullRequestReadyForReview/.test(row.body.query)), provider === 'github');
  });
  test(`${provider} the retired draft and ready fields are rejected with an error that names publish_pr_as_draft`, async () => {
    const { io, request } = fixture(provider);
    for (const field of ['draft', 'ready']) {
      for (const value of [true, false]) await assert.rejects(async () => await tool.query({ ...request, [field]: value }, io), /publish_pr_as_draft/);
    }
    await assert.rejects(async () => await tool.query({ ...request, publish_pr_as_draft: 'false' }, io), /must be a boolean/);
  });
  test(`${provider} an unverified draft recovers read-only, never creates twice`, async t => {
    const { io, request, state } = fixture(provider);
    const input = { ...request, publish_pr_as_draft: true }, ready = await tool.query(input, io), file = receipt(t);
    state.dropDraft = true;
    assert.equal((await tool.publish({ ...input, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file))).status, 'uncertain');
    const count = state.mutations.length;
    const pending = await tool.recover({ receipt: file }, io);
    assert.equal(pending.status, 'uncertain');
    assert.deepEqual(pending.publish_pr_as_draft, { value: true, status: 'pending' });
    assert.equal(state.mutations.length, count);
    state.rows[0].draft = true;
    assert.equal((await tool.recover({ receipt: file }, io)).status, 'complete');
    assert.equal(state.mutations.length, count);
  });
  test(`${provider} lost draft response recovers the published request without another mutation`, async t => {
    const { io, request, state } = fixture(provider);
    const input = { ...request, publish_pr_as_draft: true }, ready = await tool.query(input, io), file = receipt(t);
    state.loseResponse = true;
    assert.equal((await tool.publish({ ...input, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file))).status, 'uncertain');
    const count = state.mutations.length;
    assert.equal((await tool.recover({ receipt: file }, io)).status, 'complete');
    assert.equal(state.mutations.length, count);
  });
  test(`${provider} existing draft with content edit preserves draft without conversion; ambiguity and cancellation mutate nothing`, async t => {
    const { io, request, state } = fixture(provider, true);
    state.rows[0].draft = true;
    const input = { ...request, publish_pr_as_draft: true }, ready = await tool.query(input, io);
    await assert.rejects(async () => await tool.publish({ ...input, approved: false, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t))), /approval/);
    assert.equal(state.mutations.length, 0);
    assert.equal((await tool.publish({ ...input, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)))).status, 'complete');
    assert.equal(state.mutations.some(row => row.endpoint === 'graphql'), false);
    state.rows.push({ ...state.rows[0], number: 8, iid: 8 });
    await assert.rejects(async () => await tool.query(input, io), /Multiple matching/);
  });
  test(`${provider} ordinary updates preserve an existing draft without requesting conversion`, async t => {
    const { io, request, state } = fixture(provider, true);
    state.rows[0].draft = true;
    const ready = await tool.query(request, io);
    assert.equal((await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)))).status, 'complete');
    assert.equal(state.rows[0].draft, true);
    assert.equal(state.mutations.some(row => row.endpoint === 'graphql'), false);
  });
}

// Risk allocation is author-authenticated, approval-bound, and recovered per operation.
const riskBlock = '<!-- sai-inherent-risk:start -->\n## Inherent Risk\nComplete ratings\n<!-- sai-inherent-risk:end -->';
function commentFixture(provider, existing = false) {
  const made = fixture(provider, existing), run = made.io.run;
  made.state.comments = [];
  made.io.run = (command, args, input) => {
    const endpoint = args[1] || '', method = args[args.indexOf('--method') + 1];
    if (command !== 'git' && /\/(?:comments|notes)(?:\?|\/|$)/.test(endpoint)) {
      if (method === 'GET') {
        if (made.state.commentReadFails) throw new Error('Comment read unavailable');
        return JSON.stringify(made.state.comments.map(row => provider === 'github'
          ? { id: row.id, body: row.body, user: { login: row.actor } }
          : { id: row.id, body: row.body, author: { username: row.actor } }));
      }
      const body = JSON.parse(input).body;
      made.state.mutations.push({ method, endpoint, body });
      if (made.state.commentRejected) throw Object.assign(new Error('Comment rejected'), { rejected: true });
      if (method === 'POST') made.state.comments.push({ id: 11, body, actor: 'octo' });
      else made.state.comments.find(row => row.id === Number(endpoint.split('/').pop())).body = body;
      if (made.state.commentLost) throw new Error('Comment response lost');
      return '{}';
    }
    return run(command, args, input);
  };
  made.request = { ...made.request, risk_placement: 'comment', risk_block: riskBlock, description_overflow: { length: 5000, limit: 4000 } };
  return made;
}
for (const provider of ['github', 'gitlab']) {
  test(`${provider} relocation validates the composed description at and above the supplied limit`, async () => {
    const { io, request, state } = commentFixture(provider);
    const run = io.run;
    io.run = (command, args, input) => command === 'git' && args[0] === 'log' ? 'Closes #5' : run(command, args, input);
    const limit = 2800, suffix = `\n\n<!-- sai-closing-refs:start -->\nCloses #5\n<!-- sai-closing-refs:end -->`;
    const exact = { ...request, description: 'x'.repeat(limit - suffix.length), description_overflow: { length: 5000, limit } };
    const ready = await tool.query(exact, io);
    assert.equal(ready.proposal.description, exact.description + suffix);
    assert.equal(ready.proposal.description.length, limit);
    const above = { ...exact, description: exact.description + 'x' };
    const diagnostic = error => error.code === 'description-too-long' && error.provider === provider && error.length === limit + 1 && error.limit === limit && error.excess === 1;
    await assert.rejects(async () => await tool.query(above, io), diagnostic);
    await assert.rejects(async () => await tool.publish({ ...above, approved: true, confirmation: ready.confirmation }, io), diagnostic);
    assert.equal(state.mutations.length, 0);
    await assert.rejects(async () => await tool.query({ ...exact, description: 'x'.repeat(limit + 100) }, io), error => error.length === limit + 100 + suffix.length);
  });
  test(`${provider} original overflow excludes tool-added closing references and its evidence binds approval`, async t => {
    const { io, request, state } = commentFixture(provider);
    const run = io.run;
    io.run = (command, args, input) => command === 'git' && args[0] === 'log' ? 'Closes #5' : run(command, args, input);
    const block = riskBlock.replace('Complete ratings', 'r'.repeat(1580 - riskBlock.length + 'Complete ratings'.length));
    assert.equal(block.length, 1580);
    const chosen = { ...request, description: 'x'.repeat(1500), risk_block: block, description_overflow: { length: 3080, limit: 2800 } };
    const ready = await tool.query(chosen, io);
    assert.ok(ready.proposal.description.length > 1500);
    assert.ok(ready.proposal.description.length <= 2800);
    assert.deepEqual(ready.proposal.inherent_risk.description_overflow, chosen.description_overflow);
    for (const evidence of [{ length: 3081, limit: 2800 }, { length: 3080, limit: 2801 }]) {
      const changed = { ...chosen, description_overflow: evidence };
      assert.notEqual((await tool.query(changed, io)).confirmation, ready.confirmation);
      await assert.rejects(async () => await tool.publish({ ...changed, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t))), /approval/);
    }
    assert.equal(state.mutations.length, 0);
    assert.equal((await tool.publish({ ...chosen, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)))).status, 'complete');
    assert.equal(state.comments[0].body, `<!-- sai-to-pr:inherent-risk -->\n${block}`);
  });
  test(`${provider} risk comment creation, idempotent update and full allocation approval`, async t => {
    const { io, request, state } = commentFixture(provider);
    const ready = await tool.query(request, io), file = receipt(t);
    assert.equal(ready.proposal.inherent_risk.placement, 'comment');
    assert.equal(ready.proposal.inherent_risk.body, `<!-- sai-to-pr:inherent-risk -->\n${riskBlock}`);
    await assert.rejects(async () => await tool.publish({ ...request, risk_block: riskBlock.replace('ratings', 'changed'), approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file)), /approval/);
    await assert.rejects(async () => await tool.publish({ ...request, risk_placement: 'description', description: `${request.description}\n${riskBlock}`, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file)), /approval/);
    const published = await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file));
    assert.equal(published.status, 'complete');
    assert.equal(published.pr.status, 'complete'); assert.equal(published.comment.status, 'complete');
    assert.equal(state.comments.length, 1);
    const count = state.mutations.length;
    assert.equal((await tool.recover({ receipt: file }, io)).status, 'complete');
    assert.equal((await tool.query(request, io)).status, 'no_changes');
    assert.equal(state.mutations.length, count);
    state.comments.push({ id: 12, body: 'Unrelated comment', actor: 'someone-else' });
    const updated = { ...request, risk_block: riskBlock.replace('ratings', 'new ratings') };
    const next = await tool.query(updated, io);
    assert.equal((await tool.publish({ ...updated, approved: true, confirmation: next.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)))).status, 'complete');
    assert.equal(state.comments.length, 2); assert.equal(state.comments[1].body, 'Unrelated comment');
    assert.match(state.comments[0].body, /new ratings/);
    const restored = { ...request, description: `${request.description}\n${riskBlock}`, risk_placement: 'description' };
    assert.equal((await tool.publish({ ...restored, approved: true, confirmation: (await tool.query(restored, io)).confirmation, harness: 'claude' }, withReceipt(io, receipt(t)))).status, 'complete');
    assert.doesNotMatch(state.comments[0].body, /sai-inherent-risk:start/);
    assert.match(state.rows[0].body ?? state.rows[0].description, /sai-inherent-risk:start/);
  });
  test(`${provider} rejected comment resumes alone after read-only recovery and exact approval`, async t => {
    const { io, request, state } = commentFixture(provider);
    state.commentRejected = true;
    const file = receipt(t), ready = await tool.query(request, io);
    const partial = await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file));
    assert.equal(partial.status, 'partial_failure'); assert.equal(partial.pr.status, 'complete');
    const count = state.mutations.length;
    const recovered = await tool.recover({ receipt: file }, io);
    assert.equal(state.mutations.length, count); assert.ok(recovered.continuation);
    await assert.rejects(async () => await tool.resume({ receipt: file, approved: true, confirmation: 'wrong' }, io), /approval/);
    state.commentRejected = false;
    assert.equal((await tool.resume({ receipt: file, approved: true, confirmation: recovered.continuation }, io)).status, 'complete');
    assert.equal(state.mutations.length, count + 1);
    assert.match(state.mutations.at(-1).endpoint, /comments|notes/);
  });
  test(`${provider} a stale base warning stays in the result of a published request whose risk comment is pending`, async t => {
    const { io, request, state } = commentFixture(provider);
    state.commentRejected = true;
    const run = io.run;
    io.run = (command, args, input, options) => { if (args[0] === 'fetch') throw new Error('git: no network'); return run(command, args, input, options); };
    const ready = await tool.query(request, io);
    const partial = await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(partial.status, 'partial_failure');
    assert.match(partial.warnings.join('\n'), /remote-tracking ref origin\/main is used and may be stale/);
  });
  test(`${provider} lost comment response verifies without duplicate and unreadable/ambiguous state cannot resume`, async t => {
    const { io, request, state } = commentFixture(provider);
    state.commentLost = true;
    const file = receipt(t), ready = await tool.query(request, io);
    assert.equal((await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file))).status, 'complete');
    assert.equal(state.comments.length, 1);
    state.commentReadFails = true;
    const count = state.mutations.length, uncertain = await tool.recover({ receipt: file }, io);
    assert.equal(uncertain.status, 'partial_failure'); assert.equal(uncertain.comment.status, 'uncertain');
    assert.equal(uncertain.continuation, undefined); assert.equal(state.mutations.length, count);
    state.commentReadFails = false;
    state.comments[0].actor = 'different-author';
    await assert.rejects(async () => await tool.query(request, io), /different author/);
    assert.equal((await tool.recover({ receipt: file }, io)).comment.status, 'uncertain');
    state.comments[0].actor = 'octo';
    state.comments.push({ ...state.comments[0], id: 22 });
    await assert.rejects(async () => await tool.query(request, io), /Ambiguous/);
    assert.equal((await tool.recover({ receipt: file }, io)).comment.status, 'uncertain');
  });
  test(`${provider} comment choice requires overflow and complete block, supports the publish_pr_as_draft state`, async () => {
    const { io, request } = commentFixture(provider);
    await assert.rejects(async () => await tool.query({ ...request, description_overflow: undefined }, io), /overflow/);
    await assert.rejects(async () => await tool.query({ ...request, risk_block: 'summary' }, io), /complete/);
    assert.equal((await tool.query({ ...request, publish_pr_as_draft: false }, io)).proposal.publish_pr_as_draft, false);
    assert.equal((await tool.query(request, io)).proposal.publish_pr_as_draft, true);
    assert.equal((await tool.query({ ...request, risk_placement: undefined, risk_block: undefined, description: 'x'.repeat(4001) }, io)).status, 'ready');
  });
  test(`${provider} trailing line breaks in risk_block are dropped once and the other boundaries stay rejected`, async t => {
    const { io, request, state } = commentFixture(provider), clean = await tool.query(request, io);
    // E1/E4: JSON endings, one or more line breaks, keep the confirmation and the normalized block.
    for (const ending of ['\n', '\r\n', '\n\n', '\r\n\r\n']) {
      const ready = await tool.query({ ...request, risk_block: riskBlock + ending }, io);
      assert.equal(ready.status, 'ready');
      assert.equal(ready.confirmation, clean.confirmation);
      assert.equal(ready.proposal.inherent_risk.block, riskBlock);
      assert.equal(ready.proposal.inherent_risk.body, `<!-- sai-to-pr:inherent-risk -->\n${riskBlock}`);
      const described = { ...request, risk_placement: 'description', description: `${request.description}\n${riskBlock}`, risk_block: riskBlock };
      const describedReady = await tool.query({ ...described, risk_block: riskBlock + ending }, io);
      assert.equal(describedReady.proposal.inherent_risk.block, riskBlock);
      assert.equal(describedReady.confirmation, (await tool.query(described, io)).confirmation);
    }
    // E1: YAML `|`, `|-` and `|+` block scalars read through the shared request reader.
    const yaml = header => [
      `provider: ${provider}`,
      `repository: ${request.repository}`,
      'base: main',
      'remote: origin',
      'title: "feat: add feature"',
      'description: |',
      '  ## Summary',
      '  Committed feature',
      'risk_placement: comment',
      `risk_block: ${header}`,
      ...riskBlock.split('\n').map(line => `  ${line}`),
      ...(header === '|+' ? [''] : []),
      'description_overflow:',
      '  length: 5000',
      '  limit: 4000'
    ].join('\n') + '\n';
    const clipped = await tool.query(readRequest(yaml('|')), io);
    assert.equal(clipped.proposal.inherent_risk.block, riskBlock);
    for (const header of ['|-', '|+']) {
      const parsed = await tool.query(readRequest(yaml(header)), io);
      assert.equal(parsed.proposal.inherent_risk.block, riskBlock);
      assert.equal(parsed.confirmation, clipped.confirmation);
    }
    // E3: internal line breaks are kept as written; a break before START, text or spaces after END stay rejected.
    assert.equal((await tool.query({ ...request, risk_block: `${riskBlock.replace(/\n/g, '\r\n')}\r\n` }, io)).proposal.inherent_risk.block, riskBlock.replace(/\n/g, '\r\n'));
    for (const rejected of [`${riskBlock}\ntrailing`, `${riskBlock} `, `\n${riskBlock}`, riskBlock.replace('<!-- sai-inherent-risk:end -->', ''),
      `${riskBlock}\n${riskBlock}`, riskBlock.replace('## Inherent Risk', '## Risk')]) {
      await assert.rejects(async () => await tool.query({ ...request, risk_block: rejected }, io), /complete/);
    }
    await assert.rejects(async () => await tool.query({ ...request, risk_block: 42 }, io), /complete/);
    // E4: description placement still compares the block with the normalized value.
    const described = { ...request, risk_placement: 'description', description: `${request.description}\n${riskBlock}` };
    await assert.rejects(async () => await tool.query({ ...described, risk_block: `${riskBlock.replace('Complete ratings', 'Other ratings')}\n` }, io), /Keep exactly one complete risk block/);
    // E2/E5: publish accepts the same unnormalized request and writes the normalized managed comment.
    const ready = await tool.query({ ...request, risk_block: `${riskBlock}\n` }, io);
    const published = await tool.publish({ ...request, risk_block: `${riskBlock}\r\n`, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(published.status, 'complete');
    assert.equal(published.comment.status, 'complete');
    assert.equal(state.comments[0].body, `<!-- sai-to-pr:inherent-risk -->\n${riskBlock}`);
    assert.doesNotMatch(state.rows[0].body ?? state.rows[0].description, /sai-inherent-risk:start/);
  });
  test(`${provider} an unconfirmed absent comment cannot be blindly retried and baseline edits invalidate approval`, async t => {
    const { io, request, state } = commentFixture(provider, true);
    state.comments = [{ id: 11, body: '<!-- sai-to-pr:inherent-risk -->\nold block', actor: 'octo' }];
    const before = await tool.query(request, io);
    state.comments[0].body += '\nconcurrent edit';
    await assert.rejects(async () => await tool.publish({ ...request, approved: true, confirmation: before.confirmation, harness: 'claude' }, withReceipt(io, receipt(t))), /approval/);
    assert.equal(state.mutations.length, 0);
    state.comments = [];
    const run = io.run;
    io.run = (command, args, input) => {
      if (command !== 'git' && /\/(comments|notes)$/.test(args[1] || '') && args[args.indexOf('--method') + 1] === 'POST') {
        state.mutations.push({ endpoint: args[1] });
        throw new Error('Connection lost: submission outcome unknown');
      }
      return run(command, args, input);
    };
    const file = receipt(t);
    const result = await tool.publish({ ...request, approved: true, confirmation: (await tool.query(request, io)).confirmation, harness: 'claude' }, withReceipt(io, file));
    assert.equal(result.pr.status, 'complete'); assert.equal(result.comment.status, 'uncertain');
    assert.equal(result.continuation, undefined);
    const count = state.mutations.length;
    await assert.rejects(async () => await tool.resume({ receipt: file, approved: true }, io), /approval/);
    assert.equal(state.mutations.length, count);
  });
}

for (const provider of ['github', 'gitlab']) {
  for (const existing of [false, true]) {
    test(`${provider} ${existing ? 'update' : 'create'} checks AI attribution at query and publish before mutation`, async t => {
      const { request, io, state } = fixture(provider, existing);
      request.description += '\n\nGenerated with Claude Code';
      await assert.rejects(async () => await tool.query(request, io), /AI_ATTRIBUTION/);
      await assert.rejects(async () => await tool.query({ ...request, allow_attribution: 'true' }, io), /AI_ATTRIBUTION/);
      const allowed = { ...request, allow_attribution: true };
      const ready = await tool.query(allowed, io);
      const file = receipt(t);
      await assert.rejects(async () => await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file)), /AI_ATTRIBUTION/);
      assert.equal(fs.existsSync(file), false);
      assert.equal(state.mutations.length, 0);
      await assert.rejects(async () => await tool.query({ ...allowed, title: 'invalid title' }, io), /title/);
      await assert.rejects(async () => await tool.publish({ ...allowed, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file)), /approval/);
      state.remoteHead = null;
      await assert.rejects(async () => await tool.publish({ ...allowed, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file)), /push approval/);
      assert.equal(state.mutations.length, 0);
      state.remoteHead = state.head;
      assert.equal((await tool.publish({ ...allowed, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file))).status, 'complete');
    });
    test(`${provider} ${existing ? 'update' : 'create'} allows a human coauthor without an exception`, async t => {
      const { request, io } = fixture(provider, existing);
      request.description += '\n\nCo-Authored-By: Alice Smith <alice@example.com>';
      const ready = await tool.query(request, io);
      assert.equal((await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)))).status, 'complete');
    });
  }
}

// E9 / I10: GitHub/GitLab regressions below cover create/update, independent
// questions/approval tokens, forbidden mutations, recovery and optional context.
// All provider calls are mocked; these are not live Azure publication tests.
for (const provider of ['github', 'gitlab']) {
  for (const existing of [false, true]) test(`${provider} ${existing ? 'update' : 'create'} publishes exact content and reads it back`, async t => {
    const { request, io, state } = fixture(provider, existing);
    const ready = await tool.query(request, io);
    assert.equal(Boolean(ready.proposal.existing), existing);
    const result = await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(result.status, 'complete');
    // GitHub sets the assignee on the created pull request with a second call on its issue.
    assert.equal(state.mutations.length, provider === 'github' && !existing ? 2 : 1);
    assert.deepEqual(Object.keys(state.mutations[0].body).sort(), existing
      ? (provider === 'github' ? ['body', 'title'] : ['description', 'title'])
      : (provider === 'github' ? ['base', 'body', 'draft', 'head', 'title'] : ['assignee_ids', 'description', 'source_branch', 'target_branch', 'title']));
  });
  test(`${provider} approvals are independent, declines mutate nothing and changed content invalidates approval`, async t => {
    const { request, io, state } = fixture(provider);
    const ready = await tool.query(request, io);
    await assert.rejects(async () => await tool.publish({ ...request, confirmation: ready.confirmation }, io), /approval/);
    await assert.rejects(async () => await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, description: 'Changed' }, io), /approval/);
    state.remoteHead = null;
    await assert.rejects(async () => await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t))), /push approval/);
    await assert.rejects(async () => await tool.push({ ...request, approved: true, confirmation: ready.confirmation }, io), /push approval/);
    assert.equal(state.mutations.length, 0);
    const pushReady = await tool.pushQuery(request, io);
    await assert.rejects(async () => await tool.push({ ...request, confirmation: pushReady.confirmation }, io), /push approval/);
    assert.equal((await tool.push({ ...request, approved: true, confirmation: pushReady.confirmation }, io)).status, 'complete');
    assert.equal(state.mutations[0].command, 'git');
    assert.ok(!state.mutations[0].args.some(arg => /force/.test(arg)));
    assert.equal((await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)))).status, 'complete');
  });
  test(`${provider} uncertain creation uses read-only recovery and never creates duplicates`, async t => {
    const { request, io, state } = fixture(provider);
    const ready = await tool.query(request, io), file = receipt(t);
    state.loseResponse = true;
    assert.equal((await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file))).status, 'uncertain');
    assert.equal((await tool.recover({ receipt: file }, io)).status, 'complete');
    assert.equal(state.mutations.length, 1);
    assert.equal((await tool.query(request, io)).status, 'no_changes');
    await assert.rejects(async () => await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t))), /approval/);
    assert.equal(state.mutations.length, 1);
  });
  test(`${provider} stale baseline, moved HEAD, duplicate matches and tool errors block`, async () => {
    const { request, io, state } = fixture(provider, true);
    const ready = await tool.query(request, io);
    state.rows[0].title = 'feat: concurrent change';
    await assert.rejects(async () => await tool.publish({ ...request, approved: true, confirmation: ready.confirmation }, io), /approval/);
    state.head = 'b'.repeat(40);
    await assert.rejects(async () => await tool.publish({ ...request, approved: true, confirmation: ready.confirmation }, io), /approval/);
    state.rows.push({ ...state.rows[0], number: 8, iid: 8 });
    await assert.rejects(async () => await tool.query(request, io), /Multiple/);
    await assert.rejects(async () => await tool.query(request, { registry, run() { throw new Error('Authentication missing'); } }), /Authentication/);
    assert.equal(state.mutations.length, 0);
  });
  test(`${provider} collection is committed Git only and OpenSpec is optional`, async t => {
    const { io } = fixture(provider);
    const directory = temporaryDirectory(t, 'to-pr-context-');
    io.cwd = directory;
    const absent = await tool.collect({ base: 'main', change: 'optional' }, io);
    assert.deepEqual(absent.context, {});
    assert.match(absent.pending, /pending.txt/);
    assert.equal(Object.hasOwn(absent, 'diff'), false);
    assert.equal(absent.diff_omitted.characters, 'committed diff'.length);
    assert.match(absent.diff_omitted.request, /"diff": true/);
    assert.match(absent.diff_omitted.request, /"diff": \["<path>", \.\.\.\]/);
    fs.mkdirSync(path.join(directory, 'openspec/changes/optional'), { recursive: true });
    fs.writeFileSync(path.join(directory, 'openspec/changes/optional/proposal.md'), 'Optional purpose');
    assert.equal((await tool.collect({ base: 'main', change: 'optional' }, io)).context.proposal, 'Optional purpose');
  });
  test(`${provider} collect returns the whole diff or the diff of listed paths only when requested`, async t => {
    const { io } = fixture(provider);
    const directory = temporaryDirectory(t, 'to-pr-diff-request-');
    io.cwd = directory;
    const diffCalls = [];
    const recording = { ...io, run: (command, args, input) => { if (args[0] === 'diff') diffCalls.push(args); return io.run(command, args, input); } };
    assert.equal((await tool.collect({ base: 'main', diff: true }, recording)).diff, 'committed diff');
    assert.equal((await tool.collect({ base: 'main', diff: false }, recording)).diff_omitted.characters, 'committed diff'.length);
    const byPath = await tool.collect({ base: 'main', diff: ['src/a.js'] }, recording);
    assert.equal(byPath.diff, 'committed diff');
    assert.equal(Object.hasOwn(byPath, 'diff_omitted'), false);
    assert.ok(diffCalls.some(args => args.join(' ') === 'diff refs/remotes/origin/main...HEAD -- :(top,literal)src/a.js'));
    assert.equal(Object.hasOwn(await tool.collect({ diff: true }, io), 'diff'), false);
    for (const invalid of ['--stat', [], ['--stat'], ['src/a.js', 3]]) {
      await assert.rejects(async () => await tool.collect({ base: 'main', diff: invalid }, io), /diff must be true, false, or a non-empty list of paths/);
    }
  });
}

test('collect names complete paths in diffStats and returns the diff of exactly the listed paths', async t => {
  const cwd = temporaryDirectory(t, 'to-pr-diff-paths-');
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  git('commit', '-q', '--allow-empty', '-m', 'base');
  git('checkout', '-q', '-b', 'feature');
  const long = `docs/${'nested-directory/'.repeat(6)}page.md`;
  const files = { [long]: 'long', 'docs/año.md': 'accent', 'pages/[i].js': 'bracket', 'pages/i.js': 'plain' };
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
    fs.writeFileSync(path.join(cwd, file), `${content}\n`);
  }
  git('add', '.');
  git('commit', '-q', '-m', 'change');
  // Run from a subdirectory: diffStats names paths from the repository root, and so do the requests.
  const io = { cwd: path.join(cwd, 'pages'), run: (command, args) => execFileSync(command, args, { cwd: path.join(cwd, 'pages'), encoding: 'utf8' }) };
  const { diffStats } = await tool.collect({ base: 'main' }, io);
  for (const file of Object.keys(files)) {
    assert.ok(diffStats.includes(`${file} `), file);
    const { diff } = await tool.collect({ base: 'main', diff: [file] }, io);
    assert.deepEqual(diff.split('\n').filter(line => /^\+[^+]/.test(line)), [`+${files[file]}`], file);
  }
});

// A stub repository for the base resolution: which refs exist, whether `git fetch` succeeds, and which remotes are listed.
function baseStub(t, { fetch = 'ok', tracking = true, local = true, remotes = ['origin'] } = {}) {
  const calls = [];
  const io = { cwd: temporaryDirectory(t, 'to-pr-base-'), run(command, args, input, options) {
    calls.push({ args, options });
    if (args[0] === 'symbolic-ref') return 'feature\n';
    if (args[0] === 'rev-parse' && args[1] === 'HEAD') return 'a'.repeat(40);
    if (args[0] === 'rev-parse') {
      const name = args[args.length - 1].replace(/\^\{commit\}$/, '');
      if ((name === 'refs/remotes/origin/main' && tracking) || (name === 'refs/heads/main' && local)) return 'a'.repeat(40);
      throw new Error('git rev-parse: unknown revision');
    }
    if (args[0] === 'remote') return args.length === 1 ? remotes.map(name => `${name}\n`).join('') : 'https://github.com/team/repo.git\n';
    if (args[0] === 'status') return '';
    if (args[0] === 'fetch') { if (fetch === 'fail') throw new Error('git: fatal: could not read from remote repository'); return ''; }
    if (args[0] === 'log') return `${'a'.repeat(40)}\nfeat: add feature`;
    if (args.includes('diff')) return 'committed diff';
    throw new Error('Unexpected Git operation');
  } };
  return { io, calls, ranges: () => calls.filter(call => ['log', 'diff'].includes(call.args[0]) || call.args.includes('--stat=4096')).map(call => call.args.find(arg => /\.\.\.?HEAD/.test(arg))) };
}

test('collect fetches the base from the remote and computes every range from the fetched ref', async t => {
  const { io, calls, ranges } = baseStub(t);
  const result = await tool.collect({ base: 'main' }, io);
  const fetch = calls.find(call => call.args[0] === 'fetch');
  assert.deepEqual(fetch.args, ['fetch', '--no-tags', 'origin', '+refs/heads/main:refs/remotes/origin/main']);
  assert.equal(fetch.options.timeout, 30000);
  assert.equal(fetch.options.env.GIT_TERMINAL_PROMPT, '0');
  assert.equal(result.base, 'main');
  assert.equal(result.base_ref, 'refs/remotes/origin/main');
  assert.equal(Object.hasOwn(result, 'warnings'), false, 'E2: a successful fetch gives no warning');
  assert.deepEqual(ranges(), ['refs/remotes/origin/main..HEAD', 'refs/remotes/origin/main...HEAD', 'refs/remotes/origin/main...HEAD']);
});

test('collect falls back to the remote-tracking ref with a stale warning when the fetch fails', async t => {
  const { io, ranges } = baseStub(t, { fetch: 'fail' });
  const result = await tool.collect({ base: 'main' }, io);
  assert.equal(result.base_ref, 'refs/remotes/origin/main');
  assert.match(result.warnings.join('\n'), /Fetching main from origin failed.*remote-tracking ref origin\/main is used and may be stale/);
  assert.deepEqual(ranges(), ['refs/remotes/origin/main..HEAD', 'refs/remotes/origin/main...HEAD', 'refs/remotes/origin/main...HEAD']);
});

test('collect uses the local base with a warning when the fetch fails and no remote-tracking ref exists', async t => {
  const { io, ranges } = baseStub(t, { fetch: 'fail', tracking: false });
  const result = await tool.collect({ base: 'main' }, io);
  assert.equal(result.base_ref, 'refs/heads/main');
  assert.deepEqual(ranges(), ['refs/heads/main..HEAD', 'refs/heads/main...HEAD', 'refs/heads/main...HEAD']);
  assert.match(result.warnings.join('\n'), /no remote-tracking ref origin\/main exists, so the local branch main is used/);
});

test('collect stops with an error that names the base when no ref resolves for it', async t => {
  const { io } = baseStub(t, { fetch: 'fail', tracking: false, local: false });
  await assert.rejects(() => tool.collect({ base: 'release/9' }, io), /No ref resolves for base release\/9/);
});

test('collect uses the local base and warns when no remote is selected, and never fetches', async t => {
  const { io, calls, ranges } = baseStub(t, { remotes: ['origin', 'upstream'] });
  const result = await tool.collect({ base: 'main' }, io);
  assert.equal(calls.some(call => call.args[0] === 'fetch'), false);
  assert.equal(result.base_ref, 'refs/heads/main');
  assert.deepEqual(ranges(), ['refs/heads/main..HEAD', 'refs/heads/main...HEAD', 'refs/heads/main...HEAD']);
  assert.match(result.warnings.join('\n'), /No remote is selected for main, so the local branch main is used/);
});

test('collect fetches the remote named by the request', async t => {
  const { io, calls, ranges } = baseStub(t, { remotes: ['origin', 'upstream'] });
  const result = await tool.collect({ base: 'main', remote: 'upstream' }, io);
  assert.deepEqual(calls.find(call => call.args[0] === 'fetch').args.slice(0, 3), ['fetch', '--no-tags', 'upstream']);
  assert.equal(result.base_ref, 'refs/remotes/upstream/main');
  assert.deepEqual(ranges(), ['refs/remotes/upstream/main..HEAD', 'refs/remotes/upstream/main...HEAD', 'refs/remotes/upstream/main...HEAD']);
});

test('query computes its closing references from the fetched base, the same one collect uses (E1)', async () => {
  const { io, request } = fixture('github');
  const logs = [];
  const run = io.run;
  io.run = (command, args, input, options) => { if (args[0] === 'log') logs.push(args[1]); return run(command, args, input, options); };
  await tool.query(request, io);
  assert.deepEqual(logs, ['refs/remotes/origin/main..HEAD']);
});

// I7: a base fallback reaches the publication result of a created and of an updated request, and of one whose write is uncertain.
for (const [label, existing, loseResponse] of [['created', false, false], ['updated', true, false], ['uncertain', false, true]]) {
  test(`a stale base warning stays in the publication result of a request that is ${label}`, async t => {
    const { io, request, state } = fixture('github', existing);
    const run = io.run;
    io.run = (command, args, input, options) => { if (args[0] === 'fetch') throw new Error('git: fatal: no network\n\nCheck it.\n'); return run(command, args, input, options); };
    const ready = await tool.query(request, io);
    const stale = 'Fetching main from origin failed (git: fatal: no network Check it.), so the remote-tracking ref origin/main is used and may be stale.';
    assert.deepEqual(ready.warnings, [stale]);
    state.loseResponse = loseResponse;
    const result = await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(result.status, loseResponse ? 'uncertain' : 'complete');
    assert.deepEqual(result.warnings, [stale]);
  });
}

test('the skill reads the committed diff through collect before drafting', () => {
  const skill = fs.readFileSync(path.join(__dirname, '../skills/universal/to-pr/SKILL.md'), 'utf8').replace(/\s+/g, ' ');
  assert.match(skill, /Read the diff before drafting: run `collect` again with `\{base,remote,diff\}`, leaving `change` out/);
  assert.match(skill, /`diff: true`/);
  assert.match(skill, /`diff: \["<path>", \.\.\.\]`/);
  assert.match(tool.USAGE.subcommands.collect.notes.join('\n'), /"diff": true.*"diff": \["<path>", \.\.\.\]/);
});

test('collect returns the resolved draft language in both output shapes, with the settings warnings', async t => {
  const { io } = fixture('github');
  const directory = temporaryDirectory(t, 'to-pr-language-');
  io.cwd = directory;
  const both = async () => [await tool.collect({}, io), await tool.collect({ base: 'main' }, io)];
  for (const result of await both()) {
    assert.equal(result.language, 'English');
    assert.equal(Object.hasOwn(result, 'warnings'), false);
  }
  const write = text => { fs.mkdirSync(path.join(directory, '.sai'), { recursive: true }); fs.writeFileSync(path.join(directory, '.sai/settings.jsonc'), text); };
  write('{"pr":{"language":" español "}}');
  for (const result of await both()) assert.equal(result.language, 'español');
  write('{"pr":{"language":"english"}}');
  for (const result of await both()) assert.equal(result.language, 'English');
  write('{"pr":{"language":"none"}}');
  for (const result of await both()) {
    assert.equal(result.language, 'English');
    assert.match(result.warnings.join('\n'), /pr\.language.*not none/);
  }
});

test('collect reports the stored inherent-risk block as fresh, stale, or absent against the base', async t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'to-pr-risk-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  fs.writeFileSync(path.join(cwd, 'keep.txt'), 'keep\n');
  git('add', '.');
  git('commit', '-m', 'base');
  git('checkout', '-b', 'feature');
  fs.mkdirSync(path.join(cwd, 'src'));
  fs.writeFileSync(path.join(cwd, 'src/a.js'), 'a\n');
  git('add', '.');
  git('commit', '-m', 'change');
  const computed = JSON.parse(execFileSync('node', [path.join(__dirname, '../sai/tools/risk-signals.js'), 'compute', '--parent', 'main', '--cwd', cwd], { encoding: 'utf8' }));
  const stored = ['<!-- sai-inherent-risk:start -->', '## Inherent Risk', '', `Merge-base: \`${computed.merge_base}\` | Code fingerprint: \`${computed.fingerprint}\``, '', '| Rating | Level | Justification |', '|--------|-------|---------------|',
    ...['Security', 'Reversibility', 'Critical sections', 'Blast radius'].map(name => `| ${name} | low | src/a.js:1 |`), '<!-- sai-inherent-risk:end -->'].join('\n');
  const review = path.join(cwd, 'openspec/changes/risky/review.md');
  fs.mkdirSync(path.dirname(review), { recursive: true });
  const io = { cwd, run: (command, args) => {
    if (args[0] === 'symbolic-ref') return 'feature\n';
    if (args[0] === 'remote') return '';
    if (args[0] === 'status') return '';
    if (args[0] === 'diff') return 'committed diff';
    return execFileSync(command, args, { cwd, encoding: 'utf8' });
  } };
  const inherent = async () => (await tool.collect({ base: 'main', change: 'risky' }, io)).inherent_risk;
  assert.deepEqual(await inherent(), { state: 'absent' });
  fs.writeFileSync(review, `# Code Review\n\n${stored}\n\nSummary: Critical=0 High=0 Medium=0 Low=0 Questions=0\n`);
  assert.deepEqual(await inherent(), { state: 'fresh', block: stored });
  assert.deepEqual((await tool.collect({ base: 'main' }, io)).inherent_risk, { state: 'absent' });
  fs.writeFileSync(review, '# Code Review\n\n<!-- sai-inherent-risk:start -->\nbroken\n');
  assert.deepEqual(await inherent(), { state: 'absent' });
  fs.writeFileSync(review, `# Code Review\n\n${stored}\n`);
  fs.writeFileSync(path.join(cwd, 'src/b.js'), 'b\n');
  git('add', '.');
  git('commit', '-m', 'later');
  assert.deepEqual(await inherent(), { state: 'stale' });
});

test('resolution uses backlog precedence, asks on ambiguity and supports explicit self-hosted GitLab', async () => {
  const { io } = fixture('gitlab');
  assert.equal((await tool.resolve({ explicit: {}, config: {}, remotes: [] }, registry, io)).status, 'needs_input');
  assert.equal((await tool.resolve({ explicit: {}, config: {}, remotes: ['git@gitlab.example.com:team/repo.git'] }, registry, io)).status, 'needs_input');
  assert.equal((await tool.resolve({ explicit: { provider: 'unknown' }, config: {}, remotes: [] }, registry, io)).status, 'unsupported');
  assert.equal((await tool.resolve({ explicit: { provider: 'gitlab', repository: 'https://gitlab.example.com/team/repo' }, config: {}, remotes: [] }, registry, io)).repository, 'https://gitlab.example.com/team/repo');
});

test('I1 / I10: registry metadata selects hosts, adapter and instructions without a provider enumeration', async t => {
  const { io, request, state } = fixture('github');
  const entry = { id: 'test-provider', hosts: ['test.example'], capabilities: ['publish'], instructions: 'providers/test-provider.md', adapter: 'to-pr-github.js' };
  io.registry = { providers: [entry] };
  const resolved = await tool.resolve({ remotes: ['https://test.example/team/repo.git'] }, io.registry, io);
  assert.deepEqual(resolved, { status: 'resolved', provider: entry.id, repository: 'team/repo', project: undefined, instructions: entry.instructions, adapter: entry.adapter });
  request.provider = entry.id;
  const ready = await tool.query(request, io);
  assert.equal(ready.proposal.provider, entry.id);
  await assert.rejects(async () => await tool.publish({ ...request, confirmation: ready.confirmation }, io), /approval/);
  assert.equal(state.mutations.length, 0);
  const file = receipt(t);
  assert.equal((await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file))).status, 'complete');
  assert.equal((await tool.recover({ receipt: file }, io)).status, 'complete');
  assert.equal(state.mutations.length, 2, 'Recovery must not publish');
  assert.equal((await tool.query(request, io)).status, 'no_changes');
});

test('I1 / I10: unsafe references and unregistered adapters block before provider or Git operations', async () => {
  const { request, io, state } = fixture('github');
  for (const overrides of [
    { adapter: '../to-pr-github.js' },
    { adapter: 'to-backlog-github.js' },
    { instructions: '../github.md' },
    { instructions: 'providers/../../github.md' },
  ]) {
    const selected = { providers: [{ ...registry.providers[0], ...overrides }] };
    await assert.rejects(async () => await tool.resolve({ explicit: { provider: 'github', repository: 'team/repo' } }, selected, io), /Invalid/);
    await assert.rejects(async () => await tool.query(request, { ...io, registry: selected }), /Invalid/);
  }
  for (const provider of ['unknown', 'unregistered-provider']) {
    assert.equal((await tool.resolve({ explicit: { provider } }, registry, io)).status, 'unsupported');
    await assert.rejects(async () => await tool.query({ ...request, provider }, io), /Unsupported/);
  }
  assert.equal(state.calls.length, 0);
  assert.equal(state.mutations.length, 0);
  assert.deepEqual(registry.providers.map(entry => entry.id), ['github', 'gitlab', 'azuredevops'], 'Azure extends the same provider registry');
});

test('E9 / I1 / I10: destination precedence and unknown-host questions are unchanged', async () => {
  const { io, state } = fixture('gitlab');
  const configured = { provider: 'gitlab', repository: 'https://gitlab.example.com/team/repo' };
  const explicit = await tool.resolve({ explicit: { repository: 'https://github.com/other/repo' }, config: configured, remotes: ['https://gitlab.com/team/repo'] }, registry, io);
  assert.equal(explicit.provider, 'github');
  assert.equal(explicit.repository, 'other/repo');
  assert.equal(explicit.instructions, 'providers/github.md');
  const configuredResult = await tool.resolve({ config: configured, remotes: ['https://github.com/other/repo'] }, registry, io);
  assert.equal(configuredResult.provider, 'gitlab');
  assert.equal(configuredResult.repository, configured.repository);
  assert.equal((await tool.resolve({ remotes: ['https://gitlab.com/team/repo'] }, registry, io)).provider, 'gitlab');
  const calls = state.calls.length;
  const unknown = await tool.resolve({ explicit: { repository: 'https://unknown.example/team/repo' } }, registry, io);
  assert.deepEqual(unknown, { status: 'needs_input', reason: 'provider-ambiguous', unknownHosts: ['unknown.example'] });
  assert.equal(state.calls.length, calls, 'Unknown-host clarification runs no commands');
  assert.equal(state.mutations.length, 0);
});

test('I1 / I10: CLI operations honor the supplied registry rather than a fixed adapter list', t => {
  const directory = temporaryDirectory(t, 'to-pr-registry-');
  const file = path.join(directory, 'registry.json');
  fs.writeFileSync(file, JSON.stringify({ providers: [] }));
  const result = spawnSync(process.execPath, ['sai/tools/to-pr.js', 'destination', file], {
    encoding: 'utf8', input: JSON.stringify({ provider: 'github', repository: 'team/repo' }),
  });
  assert.equal(result.status, 2);
  assert.deepEqual(JSON.parse(result.stdout), { status: 'blocked', message: 'Unsupported provider' });
});

test('publish creates a new private receipt under the SAI temp root, needs a harness, and rejects a receipt field', async t => {
  const { request, io, state } = fixture('github');
  const ready = await tool.query(request, io);
  const approved = { ...request, approved: true, confirmation: ready.confirmation };
  await assert.rejects(async () => await tool.publish({ ...approved, receipt: receipt(t) }, io), /send harness .* instead of receipt/);
  await assert.rejects(async () => await tool.publish({ ...approved, harness: 'unknown' }, io), /publish requires harness/);
  assert.equal(state.mutations.length, 0);
  const result = await tool.publish({ ...approved, harness: 'claude' }, io);
  const directory = path.dirname(result.receipt);
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  assert.equal(result.status, 'complete');
  assert.ok(path.isAbsolute(result.receipt));
  assert.equal(path.basename(result.receipt), 'receipt.json');
  if (process.platform !== 'win32') assert.equal(fs.statSync(result.receipt).mode & 0o777, 0o600);
  assert.equal(path.dirname(directory), fs.realpathSync.native(resolveTempRoot('claude')));
  assert.match(path.basename(directory), /^to-pr-/);
  if (process.platform !== 'win32') assert.equal(fs.statSync(directory).mode & 0o777, 0o700);
});

test('missing required OpenCode temporary root gives a concrete blocker without repairing or replacing it', async () => {
  const reads = [];
  const { request, io, state } = fixture('github');
  const ready = await tool.query(request, io);
  const { makeTempDir } = require('../sai/tools/temp-root');
  await assert.rejects(async () => await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'opencode' }, { ...io, makeTempDir: (harness, prefix) => makeTempDir(harness, prefix, {
    platform: 'linux',
    uid: 1000,
    io: {
      realpathSync: file => file,
      lstatSync(file) { reads.push(file); throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' }); },
      mkdirSync() { assert.fail('Must not create the shared root'); },
      mkdtempSync() { assert.fail('Must not create a replacement temporary directory'); },
      chmodSync() { assert.fail('Must not repair the shared root'); },
    },
  }) }), /Required harness temporary root \/tmp\/opencode is missing/);
  assert.deepEqual(reads, ['/tmp/opencode']);
  assert.equal(state.mutations.length, 0);
});

for (const provider of ['github', 'gitlab']) test(`${provider} rejects repository, symlink and unsafe receipts before publication or recovery`, async t => {
  const { request, io, state } = fixture(provider);
  const ready = await tool.query(request, io);
  const directory = temporaryDirectory(t, 'to-pr-receipt-boundary-');
  const valid = path.join(directory, 'valid.json');
  fs.writeFileSync(valid, '{}', { mode: 0o600 });
  const privateDirectory = path.join(directory, 'private');
  fs.mkdirSync(privateDirectory, { mode: 0o700 });
  const rejects = (name, error, prepare) => t.test(name, async st => {
    const file = prepare(st);
    if (!file) return;
    // publish never takes a receipt path: it creates its own, so only recovery reads a supplied one.
    await assert.rejects(async () => await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, receipt: file }, io), /instead of receipt/);
    const calls = state.calls.length;
    await assert.rejects(async () => await tool.recover({ receipt: file }, io), error);
    assert.equal(state.calls.length, calls, 'Recovery must validate the file before trusting content or contacting the provider');
  });
  await rejects('a receipt outside the repository', /outside the repository/, () => path.resolve('to-pr-rejected-receipt.json'));
  await rejects('a linked receipt file', /regular, unlinked private file/, st => {
    const linkedFile = path.join(directory, 'linked-file.json');
    return linkFile(st, valid, linkedFile) && linkedFile;
  });
  await rejects('a receipt under a linked directory', /symbolic links/, () => {
    const alias = path.join(directory, 'alias');
    linkDirectory(privateDirectory, alias);
    return path.join(alias, 'receipt.json');
  });
  if (process.platform !== 'win32') {
    await rejects('a receipt in an unsafe directory', /private and owned/, () => {
      const unsafeDirectory = path.join(directory, 'unsafe');
      fs.mkdirSync(unsafeDirectory);
      fs.chmodSync(unsafeDirectory, 0o755);
      return path.join(unsafeDirectory, 'receipt.json');
    });
    await rejects('an unsafe receipt file', /private and owned/, () => {
      const unsafeFile = path.join(directory, 'unsafe-file.json');
      fs.writeFileSync(unsafeFile, '{}');
      fs.chmodSync(unsafeFile, 0o644);
      return unsafeFile;
    });
  }
  assert.equal(state.mutations.length, 0);
  assert.equal(fs.existsSync(path.resolve('to-pr-rejected-receipt.json')), false);
  assert.equal(fs.existsSync(path.join(privateDirectory, 'receipt.json')), false);
  assert.equal(fs.readFileSync(valid, 'utf8'), '{}');
});

test('blocked CLI recovery retains the supplied receipt path', t => {
  const result = { receipt: receipt(t) };
  const run = spawnSync(process.execPath, ['sai/tools/to-pr.js', 'recover', 'skills/universal/to-pr/providers/registry.json'], {
    encoding: 'utf8', input: JSON.stringify({ receipt: result.receipt }),
  });
  assert.equal(run.status, 2);
  const payload = JSON.parse(run.stdout);
  assert.equal(payload.status, 'blocked');
  assert.equal(payload.receipt, result.receipt);
});

test('I2 / I10: skill presents full content before one combined approval, covers push and publication and discloses providers conditionally', () => {
  const text = fs.readFileSync('skills/universal/to-pr/SKILL.md', 'utf8');
  assert.ok(text.indexOf('Show the complete proposed title') < text.indexOf('Then ask:'));
  assert.ok(text.indexOf('Run `push-query`') < text.indexOf('Then ask:'));
  assert.match(text, /load\s+only the returned/);
  assert.match(text, /returned `instructions` reference/);
  assert.doesNotMatch(text, /providers\/(?:github|gitlab|azuredevops)\.md/);
  assert.doesNotMatch(text, /disable-model-invocation: true/);
  assert.match(text, /^description: Use when the user requests PR\/MR publication\. Creates or updates a GitHub, GitLab, or Azure Repos request from committed changes after confirmation\.$/m);
  // The unattended overlay is a conditional load of the preamble, reached only by a coordinator's recorded answer.
  assert.match(text, /recorded publication answer:\nFetch\? `@skills\/to-pr\/unattended\.md`/);
  assert.ok(text.replace(/\s+/g, ' ').includes('Push this commit to this remote branch without force and publish the title and description above?'));
  assert.match(text, /"Approve PR message and push branch", "Edit", "Cancel"/);
  assert.match(text, /"Approve PR message", "Edit", "Cancel"/);
  assert.match(text, /`PR` on GitHub and Azure Repos and `MR` on GitLab/);
  assert.match(text, /Cancel runs none of the operations in that question and keeps the draft/);
  assert.match(text, /a completed push is never repeated/);
  assert.match(text, /never combined or interchangeable/);
  assert.doesNotMatch(text, /Independently authorize any push/);
  assert.doesNotMatch(text, /Offer approve or decline/);
  assert.match(text, /Any content, destination, baseline or HEAD change/);
  assert.match(text, /every entry of the `query` result's `warnings` verbatim before approval/);
  assert.match(text, /Claude Code.*AskUserQuestion/);
  assert.match(text, /OpenCode[\s\S]*question/);
});

for (const provider of ['github', 'gitlab']) {
  test(`${provider} combined approval pushes then publishes with separate non-interchangeable tokens`, async t => {
    const { request, io, state } = fixture(provider);
    state.remoteHead = null;
    const ready = await tool.query(request, io), pushReady = await tool.pushQuery(request, io);
    assert.equal(pushReady.status, 'ready');
    assert.notEqual(ready.confirmation, pushReady.confirmation);
    await assert.rejects(async () => await tool.push({ ...request, approved: true, confirmation: ready.confirmation }, io), /push approval/);
    await assert.rejects(async () => await tool.publish({ ...request, approved: true, confirmation: pushReady.confirmation, harness: 'claude' }, withReceipt(io, receipt(t))), /approval/);
    assert.equal(state.mutations.length, 0);
    assert.equal((await tool.push({ ...request, approved: true, confirmation: pushReady.confirmation }, io)).status, 'complete');
    assert.equal((await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)))).status, 'complete');
    assert.equal(state.mutations[0].command, 'git');
    assert.ok(!state.mutations[0].args.some(arg => /force/.test(arg)));
    assert.equal(state.mutations.length, provider === 'github' ? 3 : 2);
  });
  test(`${provider} publication-only approval needs no push when the remote branch holds the commit`, async t => {
    const { request, io, state } = fixture(provider);
    const ready = await tool.query(request, io);
    assert.equal((await tool.pushQuery(request, io)).status, 'no_changes');
    assert.equal((await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)))).status, 'complete');
    assert.ok(state.mutations.every(mutation => mutation.command !== 'git'));
  });
  test(`${provider} failed push skips publication and leaves the remote history untouched`, async t => {
    const { request, io, state } = fixture(provider);
    state.remoteHead = null;
    const ready = await tool.query(request, io), pushReady = await tool.pushQuery(request, io), run = io.run;
    io.run = (command, args, input) => {
      if (command === 'git' && args[0] === 'push') throw new Error('Push rejected');
      return run(command, args, input);
    };
    await assert.rejects(async () => await tool.push({ ...request, approved: true, confirmation: pushReady.confirmation }, io), /Push rejected/);
    await assert.rejects(async () => await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t))), /push approval/);
    assert.equal(state.mutations.length, 0);
    assert.equal(state.remoteHead, null);
  });
  test(`${provider} unverified push is reported and publication stays blocked`, async t => {
    const { request, io, state } = fixture(provider);
    state.remoteHead = null;
    const ready = await tool.query(request, io), pushReady = await tool.pushQuery(request, io), run = io.run;
    io.run = (command, args, input) => {
      if (command === 'git' && args[0] === 'push') { state.mutations.push({ command, args }); return ''; }
      return run(command, args, input);
    };
    await assert.rejects(async () => await tool.push({ ...request, approved: true, confirmation: pushReady.confirmation }, io), /could not be verified/);
    await assert.rejects(async () => await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t))), /push approval/);
    assert.equal(state.mutations.length, 1);
  });
  test(`${provider} E7 I4: a push that reaches the process limit is read back and reported as uncertain, never blocked or repeated`, async () => {
    const { request, io, state } = fixture(provider);
    const run = io.run;
    for (const readback of ['at-approved-commit', 'not-at-approved-commit', 'unverified']) {
      state.remoteHead = null;
      const pushReady = await tool.pushQuery(request, io), pushes = [];
      io.run = (command, args, input) => {
        if (command === 'git' && args[0] === 'push') {
          pushes.push(args);
          if (readback === 'at-approved-commit') state.remoteHead = state.head;
          throw Object.assign(new Error('git push did not finish within 120 s and was stopped.'), { reason: 'process-timeout' });
        }
        if (readback === 'unverified' && command === 'git' && args[0] === 'ls-remote' && pushes.length) throw Object.assign(new Error('git ls-remote did not finish within 120 s and was stopped.'), { reason: 'process-timeout' });
        return run(command, args, input);
      };
      const result = await tool.push({ ...request, approved: true, confirmation: pushReady.confirmation }, io);
      assert.equal(result.status, 'uncertain');
      assert.equal(result.reason, 'push-timeout');
      assert.equal(result.remote_state, readback);
      assert.match(result.message, /not repeated automatically/);
      assert.equal(pushes.length, 1, 'the push is never repeated on its own');
    }
  });
  test(`${provider} failed publication after a verified push keeps the pushed branch and recovers read-only`, async t => {
    const { request, io, state } = fixture(provider);
    state.remoteHead = null;
    const ready = await tool.query(request, io), pushReady = await tool.pushQuery(request, io), file = receipt(t);
    assert.equal((await tool.push({ ...request, approved: true, confirmation: pushReady.confirmation }, io)).status, 'complete');
    state.loseResponse = true;
    assert.equal((await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file))).status, 'uncertain');
    assert.equal(state.remoteHead, state.head);
    assert.equal((await tool.pushQuery(request, io)).status, 'no_changes');
    const mutations = state.mutations.length;
    assert.equal((await tool.recover({ receipt: file }, io)).status, 'complete');
    assert.equal(state.mutations.length, mutations);
  });
}

test('E9 / I2 / I10: both harnesses retain thin explicit-invocation wrappers and bounded tool access', () => {
  const manifest = require('../sai/install-manifest.json');
  const { translate } = require('../bin/capabilities');
  for (const harness of ['claude', 'opencode']) {
    const wrapper = fs.readFileSync(`commands/${harness}/to-pr.md`, 'utf8');
    assert.match(wrapper, /Follow that skill in the current conversation/);
    assert.doesNotMatch(wrapper, /providers\//);
    assert.equal(manifest.capabilities.assignments.commands['to-pr'], 'to-pr-command');
    const profile = translate(manifest.capabilities, 'to-pr-command', harness).profile;
    assert.equal(profile.question, true);
    assert.deepEqual(profile.shell, ['*']);
    assert.ok(profile.skills.includes('to-pr'));
    assert.ok(profile.skills.includes('safe-operations'));
  }
});

test('E9 / I1 / I2 / I10: both harnesses install to-pr and delete retired sai-pr copies while preserving unrelated user documents and edited overrides', t => {
  const flow = require('../bin/install-flow');
  const capabilities = require('../bin/capabilities');
  // Pin to the last revision that still shipped sai-pr, so the test survives later commits.
  const retired = execFileSync('git', ['log', '-1', '--diff-filter=D', '--format=%H', '--', 'commands/claude/sai-pr.md'], { encoding: 'utf8' }).trim();
  const old = JSON.parse(execFileSync('git', ['show', `${retired}^:sai/install-manifest.json`], { encoding: 'utf8' }));
  for (const harness of ['claude', 'opencode']) {
    const directory = temporaryDirectory(t, 'to-pr-install-');
    fs.mkdirSync(path.join(directory, 'commands'), { recursive: true });
    const original = execFileSync('git', ['show', `${retired}^:commands/${harness}/sai-pr.md`], { encoding: 'utf8' });
    const file = path.join(directory, 'commands/sai-pr.md');
    fs.writeFileSync(file, capabilities.projectSource(original, old.capabilities, 'commands', 'sai-pr', harness));
    fs.writeFileSync(path.join(directory, 'pr.md'), 'User document');
    if (harness === 'claude') flow.installClaude(directory); else flow.installOpencode(directory);
    assert.equal(fs.existsSync(file), false);
    for (const relative of ['skills/to-pr/SKILL.md', 'skills/to-pr/providers/registry.json', 'skills/to-pr/providers/github.md', 'skills/to-pr/providers/gitlab.md', 'skills/to-pr/risk-overflow.md', 'skills/to-pr/unattended.md', 'sai/tools/to-pr.js', 'sai/tools/to-pr-comments.js', 'sai/tools/to-pr-github.js', 'sai/tools/to-pr-gitlab.js', 'sai/tools/to-pr-azuredevops.js']) assert.ok(fs.existsSync(path.join(directory, relative)), relative);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(directory, 'skills/to-pr/providers/registry.json'), 'utf8')), registry);
    assert.equal(fs.readFileSync(path.join(directory, 'sai/tools/to-pr.js'), 'utf8'), fs.readFileSync('sai/tools/to-pr.js', 'utf8'));
    assert.match(fs.readFileSync(path.join(directory, 'skills/to-pr/SKILL.md'), 'utf8'), /returned `instructions` reference/);
    assert.equal(fs.existsSync(path.join(directory, 'skills/to-pr/description-format.md')), false);
    assert.equal(fs.readFileSync(path.join(directory, 'pr.md'), 'utf8'), 'User document');
    fs.writeFileSync(file, 'User override');
    flow.cleanupRetiredProjections(harness, { base: directory });
    assert.equal(fs.existsSync(file), true, 'an unrecognized retired copy is preserved');
    assert.equal(fs.readFileSync(file, 'utf8'), 'User override');
    assert.equal(fs.readFileSync(path.join(directory, 'pr.md'), 'utf8'), 'User document');
  }
});

// Closing references (E1-E6, I1-I3): the tool owns the closing block at the end of the description.
const { encode } = require('../sai/tools/backlog-slice-identity');
const START = '<!-- sai-closing-refs:start -->', END = '<!-- sai-closing-refs:end -->';
const block = (...lines) => `${START}\n${lines.join('\n')}\n${END}`;
const githubIssue = number => `https://github.com/team/repo/issues/${number}`;
const gitlabIssue = number => `https://gitlab.example.com/team/repo/-/issues/${number}`;
// `children` maps the branch issue to its child numbers; `states` marks closed issues; `fail` breaks the provider read.
function closingFixture(provider, { log = '', source = 'feature', children = [], states = {}, fail = false, description } = {}) {
  const made = fixture(provider, description !== undefined);
  // Closing tests must not inherit this checkout's configured backlog provider.
  made.io.cwd = os.tmpdir();
  const parent = 10, issue = provider === 'github' ? githubIssue : gitlabIssue;
  if (description !== undefined) made.state.rows = [{ ...made.state.rows[0], title: 'feat: add feature', ...(provider === 'github' ? { body: description } : { description }) }];
  if (description !== undefined) {
    if (provider === 'github') made.state.rows[0].head.ref = source;
    else made.state.rows[0].source_branch = source;
  }
  const base = made.io.run;
  made.io.run = (command, args, input) => {
    if (command === 'git' && args[0] === 'log') return log;
    if (command === 'git' && args[0] === 'symbolic-ref') return `${source}\n`;
    if (command === 'gh' && args[1] === 'graphql') {
      if (fail) throw new Error('GitHub unavailable');
      const { query, variables } = JSON.parse(input);
      if (query.includes('__type(')) return JSON.stringify({ data: { __type: { fields: [{ name: 'subIssues' }] } } });
      if (query.includes('subIssues(')) return JSON.stringify({ data: { repository: { issue: { subIssues: { nodes: children.map(number => ({ url: issue(number) })), pageInfo: { hasNextPage: false } } } } } });
      return JSON.stringify({ data: { repository: { nameWithOwner: 'team/repo', isArchived: false, issueOrPullRequest: { __typename: 'Issue', number: variables.number, url: issue(variables.number), title: 'Issue', body: '', state: states[variables.number] || 'OPEN' } } } });
    }
    if (command === 'glab' && args[0] === 'repo') return JSON.stringify({ ...JSON.parse(base(command, args, input)), issues_enabled: true });
    if (command === 'glab' && args[0] === 'api' && /issues\/\d+$/.test(args[1])) {
      if (fail) throw new Error('GitLab unavailable');
      const number = Number(args[1].split('/').pop());
      const body = number === parent ? encode({ version: 1, platform: 'gitlab', role: 'parent', parent: issue(parent), slices: children.map(child => ({ change_name: `slice-${child}`, issue: issue(child), depends_on: [] })) }) : '';
      return JSON.stringify({ id: number, project_id: 9, iid: number, web_url: issue(number), issue_type: 'issue', title: 'Issue', description: body, state: states[number] === 'CLOSED' ? 'closed' : 'opened' });
    }
    return base(command, args, input);
  };
  return made;
}
const queried = async (provider, options) => {
  const { request, io, state } = closingFixture(provider, options);
  return { ...await tool.query({ ...request, description: options?.draft ?? request.description }, io), request, state };
};

for (const provider of ['github', 'gitlab']) {
  const other = provider === 'github' ? 'other/repo' : 'group/sub/project';
  const foreign = provider === 'github' ? 'https://gitlab.com/g/p/-/issues/3' : 'https://github.com/g/p/issues/3';
  const sameUrl = provider === 'github' ? githubIssue(7) : gitlabIssue(7);
  test(`${provider} parent and three children produce four stable closing references`, async () => {
    const options = { source: 'feat/10_closing', children: [11, 12, 13], log: 'Closes team/repo#11\nCloses team/repo#12\nCloses team/repo#13' };
    const first = (await queried(provider, options)).proposal.description;
    assert.equal(first, `## Summary\nCommitted feature\n\n${block('Closes #11', 'Closes #12', 'Closes #13', 'Closes #10')}`);
    assert.equal((await queried(provider, { ...options, draft: first, description: first })).status, 'no_changes');
  });
  test(`${provider} manually written child closing references count toward parent coverage`, async () => {
    const draft = 'Summary\nCloses #13';
    const options = { source: 'feat/10_closing', children: [11, 12, 13], log: 'Closes #11\nCloses #12', draft };
    const first = (await queried(provider, options)).proposal.description;
    assert.equal(first, `${draft}\n\n${block('Closes #11', 'Closes #12', 'Closes #10')}`);
    assert.equal((await queried(provider, { ...options, draft: first, description: first })).status, 'no_changes');
  });
  test(`${provider} a same-numbered issue in another repository does not cover a child`, async () => {
    const result = await queried(provider, { source: 'feat/10_closing', children: [11, 12, 13], log: `Closes #11\nCloses #12\nCloses ${other}#13\nRefs: #13` });
    assert.doesNotMatch(result.proposal.description, /Closes #10\b/);
    assert.match(result.proposal.description, new RegExp(`Closes ${other}#13`));
  });
  test(`${provider} E1 / E2 / I1: closing set is the keyword issues of the commits, normalized to the destination`, async () => {
    const log = `${'b'.repeat(40)}\nfeat: add\nCloses #5\nFixes: ${other}#6\nresolved ${sameUrl}\nRefs: #8\nCloses #5\nCloses ${foreign}\n`;
    const result = await queried(provider, { log });
    assert.equal(result.proposal.description, `## Summary\nCommitted feature\n\n${block('Closes #5', `Closes ${other}#6`, 'Closes #7')}`);
    assert.equal(result.warnings.length, 1);
    assert.match(result.warnings[0], /another host/);
  });
  test(`${provider} E1: an empty closing set publishes the description without a block`, async () => {
    const result = await queried(provider, { log: `${'b'.repeat(40)}\nfeat: add\nRefs: #8\n` });
    assert.equal(result.proposal.description, '## Summary\nCommitted feature');
    assert.equal(result.warnings, undefined);
  });
  test(`${provider} E3: a hand-written closing line stays and the block omits that issue`, async () => {
    const draft = '## Summary\nCloses #5\nDone';
    const result = await queried(provider, { log: 'Closes #5\nCloses #6\n', draft });
    assert.equal(result.proposal.description, `${draft}\n\n${block('Closes #6')}`);
    assert.equal((await queried(provider, { log: 'Closes #5\n', draft })).proposal.description, draft);
  });
  test(`${provider} E4: an update replaces the previous block and keeps the other text`, async () => {
    const draft = `Intro\n\n## Notes\nKeep this\n\n${block('Closes #99')}`;
    const result = await queried(provider, { log: 'Closes #5\n', draft, description: draft });
    assert.equal(result.proposal.description, `Intro\n\n## Notes\nKeep this\n\n${block('Closes #5')}`);
    assert.equal(result.status, 'ready');
    const same = await queried(provider, { log: 'Closes #99\n', draft, description: draft });
    assert.equal(same.status, 'no_changes');
    assert.equal((await queried(provider, { log: '', draft, description: draft })).proposal.description, 'Intro\n\n## Notes\nKeep this');
  });
  test(`${provider} E5 / I2: the branch issue closes only when every child is covered or already closed`, async () => {
    const source = 'feat/10_closing';
    const done = await queried(provider, { source, children: [11, 12, 13], states: { 13: 'CLOSED' }, log: 'Closes #11\nFixes #12\n' });
    assert.equal(done.proposal.description, `## Summary\nCommitted feature\n\n${block('Closes #11', 'Closes #12', 'Closes #10')}`);
    const pending = await queried(provider, { source, children: [11, 12, 13], log: 'Closes #11\nFixes #12\n' });
    assert.equal(pending.proposal.description, `## Summary\nCommitted feature\n\n${block('Closes #11', 'Closes #12')}`);
    const leaf = await queried(provider, { source, children: [], log: 'Closes #11\n' });
    assert.doesNotMatch(leaf.proposal.description, /#10/);
    const explicit = await queried(provider, { source, children: [11, 12], log: 'Closes #10\n' });
    assert.equal(explicit.proposal.description, `## Summary\nCommitted feature\n\n${block('Closes #10')}`);
    assert.equal((await queried(provider, { source: 'feat/abc_closing', children: [11], log: 'Closes #11\n' })).proposal.description.includes('#10'), false);
  });
  test(`${provider} E6: a failed provider read leaves the parent out and warns before approval`, async () => {
    const result = await queried(provider, { source: 'feat/10_closing', fail: true, log: 'Closes #11\n' });
    assert.equal(result.proposal.description, `## Summary\nCommitted feature\n\n${block('Closes #11')}`);
    assert.match(result.warnings[0], /#10.*not evaluated/);
  });
}
test('E4 / I3: a GitLab work-item origin closes through the same merge-request line as an issue origin', async () => {
  const host = 'https://gitlab.example.com';
  const log = [`Closes team/repo#7`, `Closes ${host}/team/repo/-/work_items/7`, `Closes group/sub/project#8`, `Closes ${host}/group/sub/project/-/work_items/8`].join('\n');
  const { request, io } = closingFixture('gitlab', { log });
  const refs = tool.closingReferences(log, { host: 'gitlab.example.com', repository: 'team/repo' });
  assert.deepEqual(refs.map(ref => `${ref.repository}#${ref.number}`), ['team/repo#7', 'team/repo#7', 'group/sub/project#8', 'group/sub/project#8']);
  assert.equal((await tool.query(request, io)).proposal.description, `## Summary\nCommitted feature\n\n${block('Closes #7', 'Closes group/sub/project#8')}`);
});
test('I3: the archive closing-line rule names the GitLab work-item form', () => {
  const rules = fs.readFileSync('sai/policies/commit-rules.md', 'utf8');
  const section = rules.slice(rules.indexOf('## Closing Lines'), rules.indexOf('## Repo Commit-Style Detection Rubric'));
  assert.match(section, /-\/work_items\/N/);
});
test('I3: publication writes the block into the created request exactly as approved', async t => {
  const { request, io, state } = closingFixture('github', { log: 'Closes #5\n' });
  const ready = await tool.query(request, io);
  const result = await tool.publish({ ...request, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)));
  assert.equal(result.status, 'complete');
  assert.equal(state.mutations[0].body.body, `## Summary\nCommitted feature\n\n${block('Closes #5')}`);
});

// Origin-driven closing: `closing_change` reads the change's backlog origin, `closing_line` passes the line explicitly.
function originFixture(t, provider, { active, archived } = {}) {
  const made = closingFixture(provider, {});
  const cwd = temporaryDirectory(t, 'to-pr-origin-');
  made.io.cwd = cwd;
  if (active !== undefined) {
    fs.mkdirSync(path.join(cwd, 'openspec/changes/demo'), { recursive: true });
    fs.writeFileSync(path.join(cwd, 'openspec/changes/demo/.openspec.yaml'), active);
  }
  if (archived !== undefined) {
    const directory = path.join(cwd, 'openspec/changes/archive/2026-01-02-demo');
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, '.openspec.yaml'), archived);
  }
  return made;
}
const META = origin => `schema: sai-workflow\ncreated: 2026-01-01\nbacklog_origin: ${origin}\n`;
for (const provider of ['github', 'gitlab']) {
  const origin = provider === 'github' ? githubIssue(7) : gitlabIssue(7);
  test(`${provider} closing_change closes the issue of the active .openspec.yaml origin`, async t => {
    const { request, io } = originFixture(t, provider, { active: META(origin) });
    const result = await tool.query({ ...request, closing_change: 'demo' }, io);
    assert.equal(result.proposal.description, `## Summary\nCommitted feature\n\n${block('Closes #7')}`);
    assert.equal(result.proposal.closing_change, 'demo');
    assert.equal(result.warnings, undefined);
  });
  test(`${provider} closing_change falls back to the archived .openspec.yaml`, async t => {
    const { request, io } = originFixture(t, provider, { archived: META(origin) });
    const result = await tool.query({ ...request, closing_change: 'demo' }, io);
    assert.equal(result.proposal.description, `## Summary\nCommitted feature\n\n${block('Closes #7')}`);
  });
}
test('closing_line is an explicit reference and needs no change metadata', async t => {
  const { request, io } = originFixture(t, 'github', {});
  const result = await tool.query({ ...request, closing_line: 'Closes team/repo#42' }, io);
  assert.equal(result.proposal.description, `## Summary\nCommitted feature\n\n${block('Closes #42')}`);
  assert.equal(result.proposal.closing_line, 'Closes team/repo#42');
  assert.equal(result.warnings, undefined);
});
test('E4: a non-canonical origin warns without inventing a line, a foreign host or Azure origin adds nothing, and a missing metadata warns', async t => {
  const nonCanonical = originFixture(t, 'github', { active: META('https://github.com/team/repo/pull/7') });
  const warned = await tool.query({ ...nonCanonical.request, closing_change: 'demo' }, nonCanonical.io);
  assert.equal(warned.proposal.description, '## Summary\nCommitted feature');
  assert.equal(warned.warnings.length, 1);
  assert.match(warned.warnings[0], /no closing reference/);
  for (const [label, url] of [['another host', 'https://gitlab.com/team/repo/issues/7'], ['Azure DevOps', 'https://dev.azure.com/org/proj/_workitems/edit/3']]) {
    const foreign = originFixture(t, 'github', { active: META(url) });
    const result = await tool.query({ ...foreign.request, closing_change: 'demo' }, foreign.io);
    assert.equal(result.proposal.description, '## Summary\nCommitted feature', label);
    assert.equal(result.warnings, undefined, label);
  }
  const missing = originFixture(t, 'github', {});
  const unreadable = await tool.query({ ...missing.request, closing_change: 'ghost' }, missing.io);
  assert.equal(unreadable.proposal.description, '## Summary\nCommitted feature');
  assert.equal(unreadable.warnings.length, 1);
  assert.match(unreadable.warnings[0], /no \.openspec\.yaml/);
  const noOrigin = originFixture(t, 'github', { active: 'schema: sai-workflow\ncreated: 2026-01-01\n' });
  const none = await tool.query({ ...noOrigin.request, closing_change: 'demo' }, noOrigin.io);
  assert.equal(none.proposal.description, '## Summary\nCommitted feature');
  assert.equal(none.warnings, undefined);
});
test('E4: the active .openspec.yaml is authoritative even without a backlog_origin', async t => {
  const { request, io } = originFixture(t, 'github', {
    active: 'schema: sai-workflow\ncreated: 2026-01-01\n',
    archived: META(githubIssue(7)),
  });
  const result = await tool.query({ ...request, closing_change: 'demo' }, io);
  assert.equal(result.proposal.description, '## Summary\nCommitted feature');
  assert.equal(result.warnings, undefined);
});
test('E4: an explicit closing_line from a foreign-host origin adds no line', async t => {
  const { request, io } = originFixture(t, 'github', { active: META('https://gitlab.com/team/repo/issues/7') });
  const result = await tool.query({ ...request, closing_change: 'demo', closing_line: 'Closes team/repo#7' }, io);
  assert.equal(result.proposal.description, '## Summary\nCommitted feature');
  assert.equal(result.warnings, undefined);
});
test('E4: a same-host explicit closing_line still closes', async t => {
  const { request, io } = originFixture(t, 'github', { active: META(githubIssue(7)) });
  const result = await tool.query({ ...request, closing_change: 'demo', closing_line: 'Closes team/repo#42' }, io);
  assert.equal(result.proposal.description, `## Summary\nCommitted feature\n\n${block('Closes #42')}`);
});
test('E5 / I4: the closing fields enter the query proposal and its approval digest', async t => {
  const { request, io, state } = originFixture(t, 'github', { active: META(githubIssue(7)) });
  const ready = await tool.query({ ...request, closing_change: 'demo' }, io);
  await assert.rejects(async () => await tool.publish({ ...request, closing_change: 'demo', closing_line: 'Closes team/repo#99', approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t))), /approval/);
  assert.equal(state.mutations.length, 0);
  const result = await tool.publish({ ...request, closing_change: 'demo', approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)));
  assert.equal(result.status, 'complete');
  assert.equal(state.mutations[0].body.body, `## Summary\nCommitted feature\n\n${block('Closes #7')}`);
});
test('the closing fields are validated before any destination is read', async t => {
  const { request, io } = originFixture(t, 'github', {});
  await assert.rejects(async () => await tool.query({ ...request, closing_line: '#12' }, io), /closing_line/);
  await assert.rejects(async () => await tool.query({ ...request, closing_change: 'Bad Name' }, io), /closing_change/);
});

// Assignee and labels on creation (E1-E10, I1-I6): the current user plus existing type/area labels.
const labelCalls = state => state.calls.filter(call => call.command !== 'git' && (call.args[1] === 'user' || /\/labels\?/.test(call.args[1])));
for (const provider of ['github', 'gitlab']) {
  test(`${provider} labelling: creation reads the user and every label page, keeps only listed labels and applies them`, async t => {
    const { request, io, state } = fixture(provider);
    state.labels = Array.from({ length: 120 }, (_, index) => `label-${index}`).concat(['bug', 'performance']);
    const ready = await tool.query({ ...request, labels: ['bug', 'bug', 'performance', 'invented', 'label-3'] }, io);
    assert.equal(ready.available_labels.length, 122, 'E6: every page is read');
    assert.deepEqual(ready.proposal.labels, ['bug', 'performance', 'label-3'], 'E5: exact names only, no duplicates');
    assert.equal(ready.proposal.assignee.login, 'octo');
    assert.match(ready.warnings.join('\n'), /dropped: invented/);
    assert.notEqual((await tool.query({ ...request, labels: ['bug'] }, io)).confirmation, ready.confirmation, 'I2: labels enter the digest');
    const chosen = { ...request, labels: ['bug', 'performance', 'label-3'] };
    const result = await tool.publish({ ...chosen, approved: true, confirmation: (await tool.query(chosen, io)).confirmation, harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(result.status, 'complete');
    assert.equal(result.warnings, undefined);
    assert.deepEqual([...result.request.labels].sort(), ['bug', 'label-3', 'performance']);
    assert.deepEqual(result.request.assignees, ['octo'], 'I4: the actual assignee and labels are reported');
    if (provider === 'github') {
      assert.deepEqual(state.mutations.map(item => `${item.method} ${item.endpoint}`), ['POST repos/team/repo/pulls', 'PATCH repos/team/repo/issues/7']);
      assert.deepEqual(state.mutations[1].body, { assignees: ['octo'], labels: ['bug', 'performance', 'label-3'] });
    } else {
      assert.equal(state.mutations.length, 1);
      assert.deepEqual([state.mutations[0].body.assignee_ids, state.mutations[0].body.labels], [[5], 'bug,performance,label-3']);
    }
  });
  test(`${provider} labelling: a request without a matching label publishes with the assignee only`, async t => {
    const { request, io, state } = fixture(provider);
    state.labels = [];
    const chosen = { ...request, labels: ['bug'] };
    const ready = await tool.query(chosen, io);
    assert.deepEqual(ready.proposal.labels, []);
    assert.equal((await tool.publish({ ...chosen, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)))).status, 'complete');
    assert.ok(!state.mutations.some(item => item.body.labels));
  });
  test(`${provider} labelling: unreadable user or labels warn and never stop publication`, async t => {
    const { request, io, state } = fixture(provider);
    const run = io.run;
    io.run = (command, args, input) => {
      if (command !== 'git' && (args[1] === 'user' || /\/labels\?/.test(args[1]))) throw new Error('Forbidden');
      return run(command, args, input);
    };
    const chosen = { ...request, labels: ['bug'] };
    const ready = await tool.query(chosen, io);
    assert.equal(ready.warnings.length, 3, 'E3: user, labels and the dropped request are named');
    assert.equal(ready.proposal.assignee, undefined);
    assert.deepEqual(ready.proposal.labels, []);
    assert.equal((await tool.publish({ ...chosen, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)))).status, 'complete');
    assert.equal(state.mutations.length, 1);
  });
  test(`${provider} labelling: an update reads and sends no assignee or labels`, async t => {
    const { request, io, state } = fixture(provider, true);
    const chosen = { ...request, labels: ['bug'] };
    const ready = await tool.query(chosen, io);
    assert.equal(labelCalls(state).length, 0, 'E8: nothing is read');
    assert.equal(ready.proposal.assignee, undefined);
    assert.equal(ready.proposal.labels, undefined);
    assert.equal(ready.proposal.existing.labels, undefined);
    assert.equal((await tool.publish({ ...chosen, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)))).status, 'complete');
    assert.deepEqual(Object.keys(state.mutations[0].body).sort(), provider === 'github' ? ['body', 'title'] : ['description', 'title']);
  });
  test(`${provider} labelling: an assignee or label the provider silently drops is reported as a difference`, async t => {
    const { request, io, state } = fixture(provider);
    const run = io.run;
    // The provider accepts the creation but keeps neither the assignee nor the labels.
    io.run = (command, args, input) => {
      const out = run(command, args, input);
      if (command !== 'git' && args[0] === 'api' && args[args.indexOf('--method') + 1] !== 'GET') Object.assign(state.rows[0], { assignees: [], labels: [] });
      return out;
    };
    const chosen = { ...request, labels: ['bug'] };
    const ready = await tool.query(chosen, io);
    const result = await tool.publish({ ...chosen, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(result.status, 'complete', 'E10: the request counts as published');
    assert.equal(result.warnings.length, 2);
    assert.match(result.warnings.join('\n'), /missing the approved assignee: octo/);
    assert.match(result.warnings.join('\n'), /missing the approved labels: bug/);
  });
}
test('labelling: a failed second GitHub call keeps the created request and warns with its URL', async t => {
  const { request, io, state } = fixture('github');
  state.labelCallFails = true;
  const chosen = { ...request, labels: ['bug'] };
  const ready = await tool.query(chosen, io);
  const result = await tool.publish({ ...chosen, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)));
  assert.equal(result.status, 'complete', 'E1: never uncertain');
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /https:\/\/github\.com\/team\/repo\/pull\/7 was created.*assignee and labels could not be applied: Labelling refused/);
  assert.equal(state.mutations.length, 2, 'no retry and no deletion');
});
test('labelling: recovery of an uncertain creation reports the actual assignee and labels without applying any', async t => {
  const { request, io, state } = fixture('gitlab');
  const chosen = { ...request, labels: ['bug'] };
  const ready = await tool.query(chosen, io), file = receipt(t);
  state.loseResponse = true;
  assert.equal((await tool.publish({ ...chosen, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, file))).status, 'uncertain');
  const recovered = await tool.recover({ receipt: file }, io);
  assert.equal(recovered.status, 'complete');
  assert.deepEqual(recovered.request.labels, ['bug']);
  assert.deepEqual(recovered.request.assignees, ['octo']);
  assert.equal(state.mutations.length, 1);
});

// E10: a user or label read that fails when publish re-queries never rejects an approved creation.
for (const provider of ['github', 'gitlab']) {
  test(`${provider} labelling: a read failing at publication still publishes exactly the approved assignee and labels`, async t => {
    const { request, io, state } = fixture(provider);
    const chosen = { ...request, labels: ['bug', 'performance'] };
    const ready = await tool.query(chosen, io);
    const run = io.run;
    io.run = (command, args, input) => {
      if (command !== 'git' && (args[1] === 'user' || /\/labels\?/.test(args[1]))) throw new Error('Rate limited');
      return run(command, args, input);
    };
    const approved = { ...chosen, assignee: ready.proposal.assignee, approved: true, confirmation: ready.confirmation };
    // Without the approved values echoed back, or with different ones, the digest still rejects.
    await assert.rejects(async () => await tool.publish({ ...chosen, approved: true, confirmation: ready.confirmation, harness: 'claude' }, withReceipt(io, receipt(t))), /approval/);
    await assert.rejects(async () => await tool.publish({ ...approved, labels: ['bug', 'wontfix'], harness: 'claude' }, withReceipt(io, receipt(t))), /approval/);
    await assert.rejects(async () => await tool.publish({ ...approved, assignee: { ...ready.proposal.assignee, login: 'someone-else' }, harness: 'claude' }, withReceipt(io, receipt(t))), /approval/);
    assert.equal(state.mutations.length, 0);
    const result = await tool.publish({ ...approved, harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(result.status, 'complete', 'the request counts as published');
    assert.equal(result.warnings.length, 1, 'no warning says that the applied values were not applied');
    assert.match(result.warnings.join('\n'), /could not be re-read at publication/);
    assert.deepEqual([...result.request.labels].sort(), ['bug', 'performance']);
    assert.deepEqual(result.request.assignees, ['octo']);
    const created = state.mutations.find(item => item.endpoint.endsWith(provider === 'github' ? '/issues/7' : '/merge_requests'));
    assert.deepEqual(provider === 'github' ? created.body : [created.body.assignee_ids, created.body.labels], provider === 'github' ? { assignees: ['octo'], labels: ['bug', 'performance'] } : [[5], 'bug,performance']);
  });
}

// pr.* settings and the deprecated .to-pr.json (E1-E5, E12).
function settingsProject(t, files) {
  const directory = temporaryDirectory(t, 'to-pr-settings-');
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(directory, name)), { recursive: true });
    fs.writeFileSync(path.join(directory, name), text);
  }
  return directory;
}
const SETTINGS = '.sai/settings.jsonc';
const selfHosted = ['https://git.example.com/team/repo.git'];

test('E3: pr.provider resolves a self-hosted remote without asking and names the setting', async t => {
  const { io } = fixture('gitlab');
  const cwd = settingsProject(t, { [SETTINGS]: '{"pr":{"provider":"gitlab"}}' });
  assert.equal((await tool.resolve({ explicit: {}, config: {}, remotes: selfHosted }, registry, io)).reason, 'provider-ambiguous');
  const result = await tool.resolve({ explicit: {}, remotes: selfHosted }, registry, { ...io, cwd });
  assert.deepEqual([result.status, result.provider, result.notices], ['resolved', 'gitlab', ['Project setting pr.provider: gitlab']]);
  assert.equal(result.warnings, undefined);
});

test('E5: backlog.* never chooses the pull request destination', async t => {
  const { io } = fixture('gitlab');
  const cwd = settingsProject(t, { [SETTINGS]: '{"backlog":{"provider":"gitlab","repository":"g/r"}}' });
  const result = await tool.resolve({ explicit: {}, remotes: selfHosted }, registry, { ...io, cwd });
  assert.deepEqual([result.status, result.reason, result.notices], ['needs_input', 'provider-ambiguous', undefined]);
});

test('E1: pr.* wins over .to-pr.json, which is reported as deprecated', async t => {
  const { io } = fixture('gitlab');
  const cwd = settingsProject(t, { [SETTINGS]: '{"pr":{"provider":"gitlab"}}', '.to-pr.json': '{"provider":"github","repository":"o/r"}' });
  const result = await tool.resolve({ explicit: {}, remotes: selfHosted }, registry, { ...io, cwd });
  assert.equal(result.provider, 'gitlab');
  assert.match(result.warnings.join('\n'), /\.to-pr\.json is deprecated and ignored because pr\.\* in \.sai\/settings\.jsonc is set/);
});

test('E2: only .to-pr.json is used and reported as deprecated', async t => {
  const { io } = fixture('github');
  const cwd = settingsProject(t, { '.to-pr.json': '{"provider":"github","repository":"team/repo"}' });
  const result = await tool.resolve({ explicit: {}, remotes: [] }, registry, { ...io, cwd });
  assert.deepEqual([result.status, result.provider, result.repository], ['resolved', 'github', 'team/repo']);
  assert.match(result.warnings.join('\n'), /\.to-pr\.json is deprecated; move its keys to pr\.\* in \.sai\/settings\.jsonc/);
  assert.equal(result.notices, undefined);
  const typed = settingsProject(t, { '.to-pr.json': '{"type":"bug"}' });
  await assert.rejects(async () => await tool.resolve({ explicit: {}, remotes: [] }, registry, { ...io, cwd: typed }), /invocation-scoped/);
});

test('E4: an explicit provider or repository wins over pr.* with a notice', async t => {
  const { io } = fixture('github');
  const cwd = settingsProject(t, { [SETTINGS]: '{"pr":{"provider":"gitlab","repository":"https://gitlab.example.com/team/repo"}}' });
  const result = await tool.resolve({ explicit: { provider: 'github', repository: 'team/repo' }, remotes: [] }, registry, { ...io, cwd });
  assert.deepEqual([result.provider, result.repository], ['github', 'team/repo']);
  assert.deepEqual(result.notices, [
    'Project setting pr.provider: gitlab is overridden by the explicit provider github',
    'Project setting pr.repository: https://gitlab.example.com/team/repo is overridden by the explicit repository team/repo',
  ]);
  const address = await tool.resolve({ explicit: { repository: 'https://github.com/other/repo' }, remotes: [] }, registry, { ...io, cwd });
  assert.equal(address.provider, 'github');
  assert.match(address.notices.join('\n'), /pr\.provider: gitlab is overridden by the explicit repository address, which selects github/);
});

test('E12: an invalid pr.provider is dropped with a warning and resolution continues', async t => {
  const { io } = fixture('gitlab');
  const cwd = settingsProject(t, { [SETTINGS]: '{"pr":{"provider":"jira"}}' });
  const result = await tool.resolve({ explicit: {}, remotes: selfHosted }, registry, { ...io, cwd });
  assert.equal(result.reason, 'provider-ambiguous');
  assert.match(result.warnings.join('\n'), /Setting pr\.provider .*must be one of github, gitlab, azuredevops/);
});

test('the resolve CLI reads pr.* from the project root, not the subdirectory', t => {
  const top = temporaryDirectory(t, 'to-pr-cli-root-');
  const run = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, encoding: 'utf8' });
  run(top, 'init', '-q');
  run(top, 'commit', '-q', '--allow-empty', '-m', 'init');
  run(top, 'remote', 'add', 'origin', 'https://github.com/team/repo.git');
  fs.mkdirSync(path.join(top, '.sai'));
  fs.writeFileSync(path.join(top, SETTINGS), '{"pr":{"provider":"github","repository":"other/repo"}}');
  fs.mkdirSync(path.join(top, 'sub'));
  const result = spawnSync(process.execPath, [path.join(__dirname, '../sai/tools/to-pr.js'), 'resolve', path.join(__dirname, '../skills/universal/to-pr/providers/registry.json')], {
    cwd: path.join(top, 'sub'), input: '{}', encoding: 'utf8',
  });
  const output = JSON.parse(result.stdout);
  assert.deepEqual([output.status, output.provider, output.repository], ['resolved', 'github', 'other/repo']);
  assert.deepEqual(output.notices, ['Project setting pr.provider: github', 'Project setting pr.repository: other/repo']);
});

// Unattended mode (`--unattended` on plan-commit, push and publish): a SAI coordinator that holds a recorded
// publication answer replaces the tokens; every other check stays, and each refusal names its cause.
const refusal = cause => error => error.refusal === cause;
function closedFixture(provider, existing = false, closed = []) {
  const made = fixture(provider, existing), run = made.io.run;
  const github = provider === 'github';
  const closedRow = ({ number, state }) => github
    ? { number, node_id: `PR_${number}`, draft: false, html_url: `https://github.com/team/repo/pull/${number}`, title: 'feat: earlier', body: 'Earlier', updated_at: 'v', merged_at: state === 'merged' ? '2020-01-01T00:00:00Z' : null, head: { ref: 'feature', repo: { id: 9 } }, base: { ref: 'main' } }
    : { iid: number, state, draft: false, web_url: `https://gitlab.example.com/team/repo/-/merge_requests/${number}`, title: 'feat: earlier', description: 'Earlier', updated_at: 'v', source_project_id: 9, target_project_id: 9, source_branch: 'feature', target_branch: 'main' };
  made.state.closedQueries = [];
  made.io.run = (command, args, input) => {
    const endpoint = args[1] || '';
    if (command !== 'git' && args[args.indexOf('--method') + 1] === 'GET') {
      const asked = github ? /\/pulls\?state=closed/.test(endpoint) && 'closed' : /merge_requests\?state=(merged|closed)/.exec(endpoint)?.[1];
      if (asked) {
        made.state.closedQueries.push(endpoint);
        return JSON.stringify(closed.filter(row => github || row.state === asked).map(closedRow));
      }
    }
    return run(command, args, input);
  };
  return made;
}
for (const provider of ['github', 'gitlab']) {
  test(`${provider} unattended push and publish need no tokens, never force, and publish a draft`, async t => {
    const { request, io, state } = fixture(provider);
    state.remoteHead = null;
    const input = { ...request, publish_pr_as_draft: true, unattended: true };
    await assert.rejects(async () => await tool.publish({ ...input, harness: 'claude' }, withReceipt(io, receipt(t))), refusal('not-published'));
    assert.equal(state.mutations.length, 0);
    await assert.rejects(async () => await tool.push({ ...request, publish_pr_as_draft: true }, io), /push approval/);
    assert.equal((await tool.push(input, io)).status, 'complete');
    assert.equal(state.mutations[0].command, 'git');
    assert.deepEqual(state.mutations[0].args, ['push', 'origin', `${state.head}:refs/heads/feature`]);
    assert.ok(!state.mutations[0].args.some(arg => /force|^\+|--/.test(arg)));
    assert.equal((await tool.push(input, io)).status, 'no_changes');
    await assert.rejects(async () => await tool.publish({ ...request, publish_pr_as_draft: true, harness: 'claude' }, withReceipt(io, receipt(t))), /approval/);
    const result = await tool.publish({ ...input, approved: false, confirmation: 'stale', harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(result.status, 'complete');
    assert.equal(result.request.isDraft, true);
    assert.equal(state.rows.length, 1);
  });
  test(`${provider} unattended publication refuses a force push, a detached HEAD and the default branch before any write`, async t => {
    const { request, io, state } = fixture(provider);
    state.remoteHead = null;
    const input = { ...request, publish_pr_as_draft: true, unattended: true, harness: 'claude' };
    io.makeTempDir = () => assert.fail('A refusal creates no receipt');
    for (const operation of [tool.push, tool.publish]) {
      await assert.rejects(async () => await operation({ ...input, force: true }, io), refusal('force-push'));
    }
    const run = io.run;
    io.run = (command, args, body) => command === 'git' && args[0] === 'symbolic-ref' ? (() => { throw new Error('fatal: ref HEAD is not a symbolic ref'); })() : run(command, args, body);
    for (const operation of [tool.push, tool.publish]) await assert.rejects(async () => await operation(input, io), refusal('detached-head'));
    io.run = (command, args, body) => command === 'git' && args[0] === 'symbolic-ref' ? 'main\n' : run(command, args, body);
    for (const operation of [tool.push, tool.publish]) await assert.rejects(async () => await operation({ ...input, base: 'develop' }, io), refusal('default-branch'));
    assert.equal(state.mutations.length, 0);
  });
  for (const closedState of ['merged', 'closed']) {
    test(`${provider} unattended publication never reopens a ${closedState} request and names it`, async t => {
      const { request, io, state } = closedFixture(provider, false, [{ number: 3, state: closedState }]);
      state.remoteHead = null;
      const input = { ...request, publish_pr_as_draft: true, unattended: true, harness: 'claude' };
      io.makeTempDir = () => assert.fail('A refusal creates no receipt');
      for (const operation of [tool.push, tool.publish]) {
        await assert.rejects(async () => await operation(input, io), error => error.refusal === `request-${closedState}` && error.request.number === 3 && error.request.state === closedState && /\/3 of branch feature/.test(error.message));
      }
      assert.ok(state.closedQueries.length >= 2);
      assert.equal(state.mutations.length, 0);
    });
  }
  test(`${provider} unattended publication updates an open request even when an earlier one was merged, and keeps its ready state`, async t => {
    const { request, io, state } = closedFixture(provider, true, [{ number: 3, state: 'merged' }]);
    const result = await tool.publish({ ...request, publish_pr_as_draft: true, unattended: true, harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(result.status, 'complete');
    assert.equal(result.request.number, 7);
    assert.equal(result.request.isDraft, false);
    assert.equal(state.mutations.some(row => row.endpoint === 'graphql'), false);
    assert.equal(state.closedQueries.length, 0, 'an open request ends the search before the closed ones are read');
    state.rows[0].draft = true;
    const again = await tool.publish({ ...request, title: 'feat: add feature again', publish_pr_as_draft: true, unattended: true, harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(again.status, 'complete');
    assert.equal(again.request.isDraft, true);
  });
  test(`${provider} unattended publish_pr_as_draft:false creates a ready request, marks an existing draft ready and verifies the readback`, async t => {
    const created = fixture(provider);
    const input = { ...created.request, publish_pr_as_draft: false, unattended: true };
    const queried = await tool.query({ ...created.request, publish_pr_as_draft: false }, created.io);
    assert.equal(queried.proposal.publish_pr_as_draft, false);
    assert.equal(Object.hasOwn(queried.proposal, 'draft'), false);
    assert.equal(Object.hasOwn(queried.proposal, 'ready'), false);
    const first = await tool.publish({ ...input, harness: 'claude' }, withReceipt(created.io, receipt(t)));
    assert.equal(first.status, 'complete');
    assert.equal(first.request.isDraft, false);
    const creation = created.state.mutations.find(row => row.method === 'POST');
    if (provider === 'github') assert.equal(Object.hasOwn(creation.body, 'draft'), false);
    else assert.equal(creation.body.title, 'feat: add feature');
    const { request, io, state } = fixture(provider, true);
    state.rows[0].draft = true;
    if (provider === 'gitlab') state.rows[0].title = 'Draft: feat: old content';
    const result = await tool.publish({ ...request, publish_pr_as_draft: false, unattended: true, harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(result.status, 'complete');
    assert.equal(result.request.isDraft, false);
    assert.equal(state.rows[0].draft, false);
    assert.equal(state.rows.length, 1);
    assert.equal(state.mutations.some(row => row.endpoint === 'graphql' && /markPullRequestReadyForReview/.test(row.body.query)), provider === 'github');
    if (provider === 'gitlab') assert.equal(state.mutations.at(-1).body.title, 'feat: add feature');
    assert.equal((await tool.query({ ...request, publish_pr_as_draft: false }, io)).status, 'no_changes');
  });
  test(`${provider} unattended publish_pr_as_draft:false on a ready request updates it without marking anything`, async t => {
    const { request, io, state } = fixture(provider, true);
    const result = await tool.publish({ ...request, publish_pr_as_draft: false, unattended: true, harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(result.status, 'complete');
    assert.equal(result.request.isDraft, false);
    assert.equal(state.mutations.some(row => row.endpoint === 'graphql'), false);
  });
  test(`${provider} a ready state that the readback does not show stays uncertain and recovers read-only`, async t => {
    const { request, io, state } = fixture(provider, true);
    state.rows[0].draft = true;
    state.keepDraft = true;
    const file = receipt(t);
    const input = { ...request, publish_pr_as_draft: false, unattended: true, harness: 'claude' };
    io.makeTempDir = () => path.dirname(file);
    if (provider === 'gitlab') {
      // GitLab's draft flag follows the title; a title that keeps its prefix keeps the request a draft.
      const run = io.run;
      io.run = (command, args, body) => command !== 'git' && args.includes('PUT') && body ? run(command, args, JSON.stringify({ ...JSON.parse(body), title: 'Draft: feat: add feature' })) : run(command, args, body);
    }
    const result = await tool.publish(input, io);
    assert.equal(result.status, 'uncertain');
    assert.equal(result.pr.status, 'uncertain');
    assert.deepEqual(result.publish_pr_as_draft, { value: false, status: 'pending' });
    const count = state.mutations.length;
    assert.equal((await tool.recover({ receipt: file }, io)).status, 'uncertain');
    assert.equal(state.mutations.length, count);
    state.rows[0].draft = false;
    state.rows[0].title = 'feat: add feature';
    assert.equal((await tool.recover({ receipt: file }, io)).status, 'complete');
    assert.equal(state.mutations.length, count);
  });
  if (provider === 'github') test('github a failed mark-ready leaves the updated content and a draft request, and recovery reports the pending ready state', async t => {
    const { request, io, state } = fixture(provider, true);
    state.rows[0].draft = true;
    state.markReadyFails = true;
    const file = receipt(t);
    const result = await tool.publish({ ...request, publish_pr_as_draft: false, unattended: true, harness: 'claude' }, withReceipt(io, file));
    assert.equal(result.status, 'uncertain');
    assert.match(result.message, /content was updated, but marking it ready for review failed: GraphQL refused/);
    assert.equal(state.rows[0].title, 'feat: add feature');
    assert.equal(state.rows[0].draft, true);
    const count = state.mutations.length;
    const recovered = await tool.recover({ receipt: file }, io);
    assert.equal(recovered.status, 'uncertain');
    assert.deepEqual(recovered.publish_pr_as_draft, { value: false, status: 'pending' });
    assert.equal(state.mutations.length, count);
  });
  test(`${provider} the retired draft and ready fields are rejected in an unattended publication and false is accepted in an interactive one`, async t => {
    const { request, io, state } = fixture(provider, true);
    await assert.rejects(async () => await tool.query({ ...request, ready: true, draft: true }, io), /publish_pr_as_draft/);
    await assert.rejects(async () => await tool.publish({ ...request, ready: true, unattended: true, harness: 'claude' }, withReceipt(io, receipt(t))), /publish_pr_as_draft/);
    await assert.rejects(async () => await tool.publish({ ...request, draft: true, unattended: true, harness: 'claude' }, withReceipt(io, receipt(t))), /publish_pr_as_draft/);
    await assert.rejects(async () => await tool.query({ ...request, publish_pr_as_draft: 'no' }, io), /must be a boolean/);
    const ready = await tool.query({ ...request, publish_pr_as_draft: false }, io);
    assert.equal(ready.proposal.publish_pr_as_draft, false);
    assert.equal(state.mutations.length, 0);
  });
  test(`${provider} an unattended read of closed requests that fails blocks publication`, async t => {
    const { request, io, state } = fixture(provider);
    const run = io.run;
    io.run = (command, args, body) => { if (command !== 'git' && /state=(closed|merged)/.test(args[1] || '')) throw new Error('Closed list unavailable'); return run(command, args, body); };
    await assert.rejects(async () => await tool.publish({ ...request, unattended: true, harness: 'claude' }, withReceipt(io, receipt(t))), /Closed list unavailable/);
    assert.equal(state.mutations.length, 0);
  });
}
test('I1: the unattended flag applies to plan-commit, push and publish only, and a field of the input never enables it', () => {
  const run = (...args) => spawnSync(process.execPath, [path.join(__dirname, '../sai/tools/to-pr.js'), ...args], { encoding: 'utf8' });
  for (const operation of ['query', 'push-query', 'collect', 'recover', 'resolve']) {
    for (const registryArgument of [[path.join(__dirname, '../skills/universal/to-pr/providers/registry.json')], []]) {
      const result = run(operation, '--unattended', ...registryArgument);
      assert.equal(result.status, 2, operation);
      assert.match(JSON.parse(result.stdout).message, /--unattended applies only to plan-commit, push, publish/);
    }
  }
  const source = fs.readFileSync(path.join(__dirname, '../sai/tools/to-pr.js'), 'utf8');
  assert.match(source, /if \(unattended\) request\.unattended = true; else delete request\.unattended;/);
});
test('I3: the three provider adapters report merged and closed requests of a branch', async t => {
  for (const id of ['github', 'gitlab', 'azuredevops']) assert.equal(typeof require(`../sai/tools/to-pr-${id}`).closedRequests, 'function', id);
  const azureAdapter = require('../sai/tools/to-pr-azuredevops');
  const azureTool = require('../sai/tools/azure-publication');
  const original = azureTool.api;
  t.after(() => { azureTool.api = original; });
  const row = (id, status) => ({ pullRequestId: id, repository: { id: 'repo-id', project: { id: 'project-id' } }, title: `PR ${id}`, description: '', sourceRefName: 'refs/heads/feature', targetRefName: 'refs/heads/main', status, createdBy: { id: 'actor' }, lastMergeSourceCommit: { commitId: 'c'.repeat(40) } });
  const queries = [];
  azureTool.api = async (target, client, resource, route, io, method, body, query) => { queries.push(query); const value = [row(1, 'completed'), row(2, 'abandoned'), row(3, 'active')]; return { value, count: value.length }; };
  const target = { id: 'repo-id', projectId: 'project-id', project: 'Team', url: 'https://dev.azure.com/org/Team/_git/Repo' };
  const found = await azureAdapter.closedRequests(target, 'feature', 'main', {});
  assert.deepEqual(found.map(({ number, state }) => [number, state]), [[1, 'merged'], [2, 'closed']]);
  assert.equal(queries[0]['searchCriteria.status'], 'all');
});

// `publication.autoApprove`: with the key true, the tool reads it, binds it into both tokens, skips nothing of the token
// check, and applies the refusals of the unattended mode to the interactive push and publish.
function autoApproving(t, { io, ...rest }, setting = '{ "publication": { "autoApprove": true } }') {
  const cwd = temporaryDirectory(t, 'to-pr-auto-');
  fs.mkdirSync(path.join(cwd, '.sai'));
  if (setting) fs.writeFileSync(path.join(cwd, '.sai', 'settings.jsonc'), setting);
  io.cwd = cwd;
  return { io, ...rest };
}
for (const provider of ['github', 'gitlab']) {
  test(`${provider} E1 E14: the proposals report auto_approve only when the key is true, and the key is part of both tokens`, async t => {
    const off = autoApproving(t, fixture(provider), '');
    const offQuery = await tool.query(off.request, off.io), offPush = await tool.pushQuery(off.request, off.io);
    assert.equal(Object.hasOwn(offQuery.proposal, 'auto_approve'), false);
    assert.equal(Object.hasOwn(offPush.proposal, 'auto_approve'), false);
    for (const invalid of ['{ "publication": { "autoApprove": false } }', '{ "publication": { "autoApprove": "yes" } }']) {
      const same = autoApproving(t, fixture(provider), invalid);
      assert.equal((await tool.query(same.request, same.io)).confirmation, offQuery.confirmation, invalid);
      assert.equal((await tool.pushQuery(same.request, same.io)).confirmation, offPush.confirmation, invalid);
    }
    const on = autoApproving(t, fixture(provider));
    const onQuery = await tool.query(on.request, on.io), onPush = await tool.pushQuery(on.request, on.io);
    assert.equal(onQuery.proposal.auto_approve, true);
    assert.equal(onPush.proposal.auto_approve, true);
    assert.notEqual(onQuery.confirmation, offQuery.confirmation);
    assert.notEqual(onPush.confirmation, offPush.confirmation);
  });
  test(`${provider} E2: with the key true the shown proposal's tokens push without force and publish`, async t => {
    const { io, request, state } = autoApproving(t, fixture(provider));
    state.remoteHead = null;
    const pushQuery = await tool.pushQuery(request, io), query = await tool.query(request, io);
    const pushed = await tool.push({ ...request, approved: true, confirmation: pushQuery.confirmation }, io);
    assert.equal(pushed.status, 'complete');
    assert.deepEqual(state.mutations[0].args, ['push', 'origin', `${state.head}:refs/heads/feature`]);
    const published = await tool.publish({ ...request, approved: true, confirmation: query.confirmation, harness: 'claude' }, withReceipt(io, receipt(t)));
    assert.equal(published.status, 'complete');
    assert.equal(state.rows.length, 1);
  });
  test(`${provider} E14: a key turned on after the proposal was shown fails the token check and publishes nothing`, async t => {
    const { io, request, state } = autoApproving(t, fixture(provider), '');
    state.remoteHead = null;
    const pushQuery = await tool.pushQuery(request, io), query = await tool.query(request, io);
    fs.writeFileSync(path.join(io.cwd, '.sai', 'settings.jsonc'), '{ "publication": { "autoApprove": true } }');
    await assert.rejects(async () => await tool.push({ ...request, approved: true, confirmation: pushQuery.confirmation }, io), /push approval/);
    await assert.rejects(async () => await tool.publish({ ...request, approved: true, confirmation: query.confirmation, harness: 'claude' }, withReceipt(io, receipt(t))), /approval|published at the approved commit/);
    assert.equal(state.mutations.length, 0);
  });
  test(`${provider} E3: with the key true push and publish keep their tokens and add the unattended refusals`, async t => {
    const { io, request, state } = autoApproving(t, fixture(provider));
    state.remoteHead = null;
    const pushQuery = await tool.pushQuery(request, io), query = await tool.query(request, io);
    const input = { ...request, approved: true, confirmation: pushQuery.confirmation, harness: 'claude' };
    io.makeTempDir = () => assert.fail('A refusal creates no receipt');
    const publishInput = { ...input, confirmation: query.confirmation };
    await assert.rejects(async () => await tool.push({ ...input, force: true }, io), refusal('force-push'));
    await assert.rejects(async () => await tool.publish({ ...publishInput, force: true }, io), refusal('force-push'));
    const run = io.run;
    io.run = (command, args, body) => command === 'git' && args[0] === 'symbolic-ref' ? (() => { throw new Error('fatal: ref HEAD is not a symbolic ref'); })() : run(command, args, body);
    await assert.rejects(async () => await tool.push(input, io), refusal('detached-head'));
    await assert.rejects(async () => await tool.publish(publishInput, io), refusal('detached-head'));
    io.run = (command, args, body) => command === 'git' && args[0] === 'symbolic-ref' ? 'main\n' : run(command, args, body);
    await assert.rejects(async () => await tool.push({ ...input, base: 'develop' }, io), refusal('default-branch'));
    await assert.rejects(async () => await tool.publish({ ...publishInput, base: 'develop' }, io), refusal('default-branch'));
    io.run = run;
    assert.equal(state.mutations.length, 0);
  });
  test(`${provider} E3: with the key true a merged or closed request stops the publication`, async t => {
    for (const closedState of ['merged', 'closed']) {
      const { io, request, state } = autoApproving(t, closedFixture(provider, false, [{ number: 3, state: closedState }]));
      state.remoteHead = null;
      const pushQuery = await tool.pushQuery(request, io), query = await tool.query(request, io);
      await assert.rejects(async () => await tool.push({ ...request, approved: true, confirmation: pushQuery.confirmation }, io), error => error.refusal === `request-${closedState}` && error.request.number === 3);
      await assert.rejects(async () => await tool.publish({ ...request, approved: true, confirmation: query.confirmation, harness: 'claude' }, withReceipt(io, receipt(t))), error => error.refusal === `request-${closedState}`);
      assert.equal(state.mutations.length, 0);
    }
  });
  test(`${provider} E1: with the key absent the interactive push and publish never apply the unattended refusals`, async t => {
    const { io, request, state } = autoApproving(t, closedFixture(provider, false, [{ number: 3, state: 'merged' }]), '');
    state.remoteHead = null;
    const pushQuery = await tool.pushQuery(request, io);
    assert.equal((await tool.push({ ...request, approved: true, confirmation: pushQuery.confirmation }, io)).status, 'complete');
    assert.equal(state.closedQueries.length, 0);
  });
}
test('E3: a provider that cannot report closed requests refuses an auto-approved publication', async t => {
  const { io, request, state } = autoApproving(t, fixture('github'));
  state.remoteHead = null;
  const adapter = require('../sai/tools/to-pr-github');
  const original = adapter.closedRequests;
  t.after(() => { adapter.closedRequests = original; });
  adapter.closedRequests = undefined;
  const pushQuery = await tool.pushQuery(request, io);
  await assert.rejects(async () => await tool.push({ ...request, approved: true, confirmation: pushQuery.confirmation }, io), refusal('provider-unsupported'));
  assert.equal(state.mutations.length, 0);
});

// A neutral scratch root: an ancestor named `opencode` would change harness detection.
function neutralScratch(t) {
  const directory = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'tp-registry-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}
test('TP.6: without a registry argument the tool reads the registry of its own installation, installed or checkout', t => {
  const place = (rootDirectory, relative) => {
    const file = path.join(rootDirectory, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '{"providers":[]}');
    return file;
  };
  const installed = neutralScratch(t);
  const installedRegistry = place(installed, 'skills/to-pr/providers/registry.json');
  assert.equal(tool.bundledRegistryPath(path.join(installed, 'sai/tools')), installedRegistry);
  const checkout = neutralScratch(t);
  const checkoutRegistry = place(checkout, 'skills/universal/to-pr/providers/registry.json');
  assert.equal(tool.bundledRegistryPath(path.join(checkout, 'sai/tools')), checkoutRegistry);
  assert.throws(() => tool.bundledRegistryPath(path.join(neutralScratch(t), 'sai/tools')), /registry was not found .* pass <registry.json>/);
});
test('TP.6 / TP.17: the resolve help example runs without a registry, matches the explicit registry, and reports pending files', t => {
  const repository = neutralScratch(t);
  const git = (...args) => execFileSync('git', ['-C', repository, ...args], { encoding: 'utf8' });
  git('init', '-q', '-b', 'feature');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '--allow-empty', '-m', 'init');
  git('remote', 'add', 'origin', 'https://github.com/example-owner/example-repo.git');
  fs.writeFileSync(path.join(repository, 'pending.txt'), 'not committed\n');
  const help = JSON.parse(spawnSync(process.execPath, [path.join(__dirname, '../sai/tools/to-pr.js'), 'resolve', '--help'], { encoding: 'utf8' }).stdout);
  assert.deepEqual(help.examples, ['node sai/tools/to-pr.js resolve --input-file request.json']);
  assert.ok(help.notes.some(line => /backlog\.\* never chooses the destination/.test(line) && /pr\.provider resolves a self-hosted host/.test(line)));
  assert.ok(help.notes.some(line => /`pending`/.test(line)));
  const input = path.join(repository, '..', `${path.basename(repository)}-request.json`);
  fs.writeFileSync(input, help.content[0].text);
  t.after(() => fs.rmSync(input, { force: true }));
  const cli = path.join(__dirname, '../sai/tools/to-pr.js');
  const implicit = spawnSync(process.execPath, [cli, 'resolve', '--input-file', input], { encoding: 'utf8', cwd: repository });
  const explicit = spawnSync(process.execPath, [cli, 'resolve', path.join(__dirname, '../skills/universal/to-pr/providers/registry.json'), '--input-file', input], { encoding: 'utf8', cwd: repository });
  assert.equal(implicit.status, 0, implicit.stdout + implicit.stderr);
  assert.equal(implicit.stdout, explicit.stdout);
  const result = JSON.parse(implicit.stdout);
  assert.equal(result.status, 'resolved');
  assert.equal(result.provider, 'github');
  assert.match(result.pending, /\?\? pending\.txt/);
});
test('TP.9 / TP.11 / TP.13 / TP.14: the help carries the YAML shape, refusals, closing rule and harness of publish; prepare is retired', () => {
  const { subcommands } = tool.USAGE;
  assert.equal(subcommands.prepare, undefined);
  for (const verb of ['query', 'publish']) {
    assert.match(subcommands[verb].content[0].invocation, /--input-file request\.yaml$/, verb);
    assert.match(subcommands[verb].content[0].text, /^title: "feat: add export"$/m, verb);
    assert.match(subcommands[verb].content[0].text, /^description: \|$/m, verb);
    assert.ok(subcommands[verb].notes.some(line => /description: \|/.test(line) && /line number/.test(line)), verb);
    assert.ok(subcommands[verb].notes.some(line => /only a canonical GitHub or GitLab origin on the destination host/.test(line)), verb);
  }
  for (const verb of ['push', 'publish', 'plan-commit']) {
    const notes = subcommands[verb].notes.join('\n');
    for (const refusal of ['force-push', 'detached-head', 'default-branch', 'provider-unsupported', 'request-merged', 'request-closed', 'target-changed']) assert.match(notes, new RegExp(refusal), `${verb} ${refusal}`);
    assert.equal(/not-published/.test(notes), verb === 'publish', verb);
    assert.match(notes, /a request field named `unattended` never does/, verb);
  }
  assert.ok(subcommands.publish.notes.some(line => /harness \("claude" or "opencode"\)/.test(line) && /a `receipt` field is rejected/.test(line)));
  assert.equal(tool.USAGE.subcommands.publish.content.every(item => !/"receipt"|^receipt:/m.test(item.text)), true);
  for (const verb of Object.keys(subcommands).filter(name => !['target', 'authorization-target'].includes(name))) {
    assert.match(subcommands[verb].usage[0], /\[<registry\.json>\]/, verb);
    assert.ok(subcommands[verb].examples.every(example => !/registry\.json/.test(example)), verb);
  }
});
test('TP.6: a positional that is not a provider registry is a usage error', t => {
  const directory = neutralScratch(t);
  const input = path.join(directory, 'request.json');
  fs.writeFileSync(input, '{}');
  const run = spawnSync(process.execPath, [path.join(__dirname, '../sai/tools/to-pr.js'), 'collect', input, '--input-file', input], { encoding: 'utf8', cwd: directory });
  assert.equal(run.status, 2);
  assert.match(JSON.parse(run.stdout).message, /is not a provider registry; omit <registry\.json>/);
});
