'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const detector = require('../sai/tools/change-document');
const { document } = require('./helpers/change-document-fixture');
const identity = require('../sai/tools/backlog-slice-identity');

const block = (name, dependencies = 'None', notes) => document(name, { dependencies, ...(notes ? { notes } : {}) });
function fixture(platform) {
  const azure = platform === 'azuredevops', repository = azure ? 'https://dev.azure.com/org/Project' : 'https://gitlab.example/group/repo';
  const adapter = require(`../sai/tools/to-backlog-${platform}`), source = require(`../sai/tools/from-backlog-${platform}`);
  const state = { rows: [], writes: [], calls: [], lost: false, failRead: null, failRelation: false, failLinkRead: null, comments: 0, blockers: new Map(), noUniqueName: false, assignmentFailure: null };
  const actor = azure ? 'actor-id' : 7, uniqueName = 'actor@example.com';
  const url = number => azure ? `${repository}/_workitems/edit/${number}` : `${repository}/-/issues/${number}`;
  function create(title, description) {
    // A provider may store a description in a different but harmless form (state.normalize).
    description = state.normalize ? state.normalize(description) : description;
    const number = state.rows.length + 1;
    const row = azure ? { id: number, rev: 1, fields: { 'System.Title': title, 'System.Description': description, 'System.WorkItemType': 'Task', 'System.TeamProject': 'Project', 'System.State': 'New', 'System.CreatedBy': { id: actor } }, relations: [] }
      : { id: number + 100, iid: number, project_id: 1, title, description, web_url: url(number), author: { id: actor }, assignees: [], issue_type: 'issue', state: 'opened', updated_at: 'v1' };
    state.rows.push(row); return row;
  }
  function show(number) {
    if (state.failRead === number) throw new Error('injected missing full child read');
    const row = state.rows[number - 1];
    if (state.gone?.has(number)) throw new Error(`HTTP status 404: work item ${number} not found`);
    if (!row) throw new Error('missing item');
    return row;
  }
  // Azure returns every relation URL with the project GUID between the organization and `/_apis/`.
  const served = row => JSON.stringify(row.relations ? { ...row, relations: row.relations.map(link => ({ ...link, url: link.url.replace(/^(https:\/\/dev\.azure\.com\/[^/]+)\/_apis\//, '$1/6f3c1d2e-8a4b-4c5d-9e7f-0123456789ab/_apis/') })) } : row);
  const io = { run(command, args, input) {
    state.calls.push({ command, args, input });
    if (!azure) {
      if (args[0] === 'repo') return JSON.stringify({ id: 1, path_with_namespace: 'group/repo', archived: false, visibility: 'private', issues_enabled: true, web_url: repository });
      const endpoint = args[1], method = args[args.indexOf('--method') + 1];
      if (endpoint === 'user') return JSON.stringify({ id: actor });
      if (endpoint === 'graphql') return JSON.stringify(state.graphql ? state.graphql(JSON.parse(input)) : { data: { namespace: { workItem: { userPermissions: { updateWorkItem: !state.cannotEdit }, widgets: [{ type: 'ASSIGNEES' }, { type: 'HIERARCHY', parent: null, children: { nodes: [] } }] } } } });
      if (endpoint.includes('/links')) {
        const number = Number(/issues\/(\d+)/.exec(endpoint)[1]);
        if (state.failLinkRead && method === 'GET') throw new Error(state.failLinkRead);
        if (method === 'POST') {
          if (state.failRelation) throw new Error('native relation denied');
          const body = JSON.parse(input); state.writes.push({ method, body });
          state.blockers.set(number, [...(state.blockers.get(number) || []), body.target_issue_iid]);
          return '{}';
        }
        return JSON.stringify((state.blockers.get(number) || []).map(id => ({ id: id + 100, web_url: url(id), link_type: 'is_blocked_by' })));
      }
      if (endpoint.includes('/notes?')) {
        const page = Number(/[?&]page=(\d+)/.exec(endpoint)[1]);
        return JSON.stringify(Array.from({ length: Math.min(100, Math.max(0, state.comments - (page - 1) * 100)) }, (_, i) => ({ id: (page - 1) * 100 + i + 1, body: 'Full comment α', system: false, author: { username: 'writer' } })));
      }
      if (endpoint.includes('/issues?')) {
        const page = Number(/[?&]page=(\d+)/.exec(endpoint)[1]); return JSON.stringify(state.rows.slice((page - 1) * 100, page * 100));
      }
      if (method === 'POST') {
        state.writes.push({ method, body: JSON.parse(input) });
        const body = JSON.parse(input), row = create(body.title, body.description);
        if (state.lost) { state.lost = false; throw new Error('lost response'); }
        return JSON.stringify(row);
      }
      const row = show(Number(/issues\/(\d+)/.exec(endpoint)[1]));
      if (method === 'PUT') {
        const body = JSON.parse(input); state.writes.push({ method, body });
        if (body.title !== undefined) row.title = body.title;
        if (body.description !== undefined) row.description = state.normalize ? state.normalize(body.description) : body.description;
        if (body.assignee_ids) row.assignees = body.assignee_ids.map(id => ({ id }));
        row.updated_at += '+';
      }
      return JSON.stringify(row);
    }
    if (command === 'azure-sdk') {
      const request = JSON.parse(input), { route, body, method } = request;
      if (request.client === 'location') return JSON.stringify({ authenticatedUser: { id: actor, ...(state.noUniqueName ? {} : { properties: { Account: { $type: 'System.String', $value: uniqueName } } }) } });
      if (method === 'POST') {
        state.writes.push({ method, body });
        const row = create(body.find(part => part.path === '/fields/System.Title').value, body.find(part => part.path === '/fields/System.Description').value);
        const format = body.find(part => part.path === '/multilineFieldsFormat/System.Description');
        if (format) row.multilineFieldsFormat = { 'System.Description': format.value.toLowerCase() };
        if (state.lost) { state.lost = false; throw new Error('lost response'); }
        return JSON.stringify(row);
      }
      const row = show(route.id);
      // A validate-only update is evaluated like a real one and saves nothing.
      if (method === 'PATCH' && request.query?.validateOnly) return state.cannotEdit ? JSON.stringify({ sdk_error: 'TF401232: no permission to edit', status_code: 403 }) : JSON.stringify(row);
      if (method === 'PATCH') {
        state.writes.push({ method, body });
        assert.equal(body[0].path, '/rev'); assert.equal(body[0].value, row.rev);
        // Azure resolves an identity field by unique name only; an id is an unknown identity (bridge payload shape).
        const assigned = body.find(part => part.path === '/fields/System.AssignedTo');
        if (assigned && state.assignmentFailure) { if (state.assignmentFailure.thrown) throw new Error(state.assignmentFailure.thrown); return JSON.stringify(state.assignmentFailure.payload); }
        if (assigned && assigned.value !== uniqueName) return JSON.stringify({ sdk_error: `VS402625: Unknown identity ${assigned.value}`, status_code: 400 });
        for (const part of body.slice(1)) {
          if (part.path === '/relations/-') {
            if (state.failRelation) throw new Error('native relation rejected by project rules');
            row.relations.push(part.value);
            const other = show(Number(part.value.url.split('/').pop()));
            other.relations.push({ rel: part.value.rel.replace('-Reverse', '-Forward'), url: `https://dev.azure.com/org/_apis/wit/workItems/${row.id}` });
          } else {
            const field = part.path.slice('/fields/'.length);
            row.fields[field] = field === 'System.AssignedTo' ? { id: actor } : field === 'System.Description' && state.normalize ? state.normalize(part.value) : part.value;
          }
        }
        row.rev++;
      }
      return served(row);
    }
    if (args[0] === 'boards') return served(show(Number(args[args.indexOf('--id') + 1])));
    const resource = args[args.indexOf('--resource') + 1];
    if (resource === 'projects') return JSON.stringify({ id: 'project-id', name: 'Project', visibility: 'private' });
    if (resource === 'workitemtypes') return JSON.stringify({ name: 'Task' });
    if (resource === 'wiql') {
      // The query travels in a payload file; a description filter narrows the rows like Azure does.
      const query = JSON.parse(fs.readFileSync(args[args.indexOf('--in-file') + 1], 'utf8')).query, name = /CONTAINS '([^']*)'/.exec(query)?.[1];
      (state.queries ||= []).push(query);
      if (name && state.refuseFilter) throw new Error('HTTP status 400: TF51005 the query is not supported');
      return JSON.stringify({ workItems: state.rows.filter(row => !name || (row.fields['System.Description'] || '').includes(name)).map(row => ({ id: row.id })) });
    }
    if (resource === 'comments') {
      const token = args.find(arg => arg.startsWith('continuationToken='));
      const offset = token ? Number(token.split('=')[1]) : 0, count = Math.min(100, Math.max(0, state.comments - offset));
      return JSON.stringify({ count, totalCount: state.comments, comments: Array.from({ length: count }, (_, i) => ({ id: offset + i + 1, text: 'Full comment α', createdBy: { displayName: 'writer' } })), ...(offset + count < state.comments ? { continuationToken: offset + count } : {}) });
    }
    throw new Error(`Unexpected transport ${command} ${args.join(' ')}`);
  } };
  return { platform, adapter, source, state, io, actor, url, create, request: { provider: platform, repository, ...(azure ? { type: 'Task' } : {}), title: 'Whole objective', description: 'Full parent α', documents: [block('dependent', 'blocker'), block('blocker')] } };
}
async function publish(t, fixture) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-provider-parity-')); fs.chmodSync(directory, 0o700);
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'receipt.json'), ready = await fixture.adapter['query-set'](fixture.request, fixture.io);
  assert.equal(ready.status, 'ready');
  return { file, ready, result: await fixture.adapter['publish-set']({ ...fixture.request, receipt: file, confirmation: ready.confirmation }, fixture.io) };
}
for (const platform of ['gitlab', 'azuredevops']) {
  test(`${platform}: published set content update preserves correspondence and writes only differences`, async t => {
    const f = fixture(platform), published = await publish(t, f);
    assert.equal(published.result.status, 'complete');
    const marker = published.result.correspondence;
    const request = { origin: await f.url(1), title: f.request.title, description: f.request.description, documents: [block('blocker'), block('dependent', 'blocker')] };
    const original = JSON.stringify(f.state.rows);
    assert.equal((await f.adapter['query-set-update'](request, f.io)).status, 'no_changes');
    assert.equal(JSON.stringify(f.state.rows), original);
    request.title = 'Refined objective';
    const ready = await f.adapter['query-set-update'](request, f.io);
    assert.equal(ready.status, 'ready', JSON.stringify(ready));
    assert.equal(ready.proposal.items.filter(item => item.changed).length, 1);
    const before = f.state.writes.length;
    const file = published.file + '.update';
    const result = await f.adapter['update-set']({ ...request, confirmation: ready.confirmation, receipt: file }, f.io);
    assert.equal(result.status, 'complete', JSON.stringify(result));
    assert.equal(f.state.writes.length, before + 1);
    assert.equal(f.state.rows.length, 3);
    assert.deepEqual(result.updated.map(item => item.url), [await f.url(1)]);
    assert.deepEqual(result.correspondence, marker);
    assert.equal((await f.adapter['recover-set-update']({ receipt: file }, f.io)).status, 'complete');
    request.documents = [block('renamed'), block('dependent', 'renamed')];
    const blocked = await f.adapter['query-set-update'](request, f.io);
    assert.equal(blocked.reason, 'composition-changed');
    assert.deepEqual(blocked.added, ['renamed']);
    assert.deepEqual(blocked.removed, ['blocker']);
    assert.equal(f.state.writes.length, before + 1);
  });
  test(`${platform}: one automatic retry is durable across relationship failures`, async t => {
    const f = fixture(platform); f.state.failRelation = true;
    const { file, result } = await publish(t, f);
    assert.equal(result.status, 'partial_failure');
    let verified = await f.adapter['recover-set']({ receipt: file }, f.io);
    const before = f.state.writes.length;
    assert.equal((await f.adapter['continue-set']({ receipt: file, confirmation: verified.continuation, automatic_retry: true }, f.io)).status, 'partial_failure');
    assert.equal(JSON.parse(fs.readFileSync(file)).automatic_retry_consumed, true);
    verified = await f.adapter['recover-set']({ receipt: file }, f.io);
    const after = f.state.writes.length;
    assert.ok(after >= before);
    await assert.rejects(async () => await f.adapter['continue-set']({ receipt: file, confirmation: verified.continuation, automatic_retry: true }, f.io), /exhausted/);
    assert.equal(f.state.writes.length, after);
    f.state.failRelation = false;
    assert.equal((await f.adapter['continue-set']({ receipt: file, confirmation: verified.continuation }, f.io)).status, 'complete');
    assert.equal(f.state.rows.length, 3);
  });
  test(`${platform}: verified parent/child publication, complete import, identity transport and lookup`, async t => {
    const f = fixture(platform), { file, result } = await publish(t, f);
    assert.equal(result.status, 'complete', result.message);
    assert.equal(result.correspondence.platform, platform);
    assert.deepEqual(result.correspondence.slices.map(slice => slice.change_name), ['blocker', 'dependent']);
    assert.equal(result.created.length, 3);
    const routed = await require('../sai/tools/to-backlog').dispatch('query-set', f.request, require('../skills/universal/to-backlog/providers/registry.json'), f.io);
    assert.equal(routed.status, 'ready'); assert.equal(routed.proposal.provider, platform);
    assert.deepEqual(result.representation, platform === 'gitlab' ? { hierarchy: 'written', dependencies: 'native' } : { hierarchy: 'native', dependencies: 'native' });
    f.state.comments = 101;
    const before = f.state.writes.length;
    const imported = await f.source.readSet(await f.source.resolve(await f.url(1), f.io), f.io);
    assert.equal(imported.status, 'complete', imported.message);
    assert.deepEqual(imported.sources.map(source => source.role), ['selected', 'child', 'child']);
    assert.equal(imported.origin.issue, await f.url(1));
    assert.ok(imported.sources.every(source => source.comments.length === 101));
    const child = await f.source.readSet(await f.source.resolve(await f.url(3), f.io), f.io);
    assert.deepEqual(child.sources.map(source => source.role), ['selected', 'parent-context']);
    assert.equal(child.origin.issue, await f.url(3));
    assert.deepEqual(child.item.dependencies, [await f.url(2)]);
    if (platform === 'azuredevops') {
      const numeric = await f.source.readSet({ status: 'resolved', organization: 'https://dev.azure.com/org', number: 3 }, f.io);
      assert.equal(numeric.status, 'complete', numeric.message); assert.equal(numeric.origin.issue, await f.url(3));
    }
    const attached = detector.attachBacklogOrigins(f.request.documents, result.correspondence);
    for (const entry of attached.documents) {
      assert.equal(detector.checkDocument(entry.text).ok, true);
      assert.equal(detector.hashDocument(entry.text), entry.hash);
      assert.equal(detector.checkDocument(entry.text).change.backlog_origin, entry.backlog_origin);
    }
    assert.equal((await f.adapter['lookup-slice']({ ...f.request, change_name: 'dependent' }, f.io)).issue, await f.url(3));
    assert.equal(f.state.writes.length, before, 'import and lookup never mutate remote content');
    const verified = await f.adapter['recover-set']({ receipt: file }, f.io);
    assert.equal(verified.status, 'complete', verified.message);
    assert.equal(f.state.writes.length, before, 'recovery recognizes the existing native relations and adds none');
  });
  test(`${platform}: isolated exact-approved assignment, existing responsibility, keep and verification`, async t => {
    const f = fixture(platform); await publish(t, f);
    const request = { provider: platform, reference: await f.url(2) };
    const ready = await f.adapter['propose-assignment'](request, f.io);
    assert.equal(ready.status, 'ready');
    await assert.rejects(async () => await f.adapter.assign({ ...request, confirmation: 'wrong' }, f.io), /approval/);
    assert.equal((await f.adapter.assign({ ...request, confirmation: ready.confirmation }, f.io)).verified, true);
    const last = f.state.writes.at(-1).body;
    if (platform === 'gitlab') assert.deepEqual(Object.keys(last), ['assignee_ids']);
    else assert.deepEqual(last.map(part => part.path), ['/rev', '/fields/System.AssignedTo']);
    assert.equal((await f.adapter['propose-assignment'](request, f.io)).reason, 'already-assigned');
    const before = f.state.writes.length;
    const keep = await f.adapter['propose-assignment']({ ...request, choice: 'keep' }, f.io);
    assert.equal((await f.adapter['verify-assignment']({ ...request, choice: 'keep', expected_assignees: keep.proposal.target, expected_parent: keep.proposal.parent, confirmation: keep.confirmation }, f.io)).verified, true);
    assert.equal(f.state.writes.length, before);
    await assert.rejects(async () => await f.adapter['inspect-assignment']({ reference: await f.url(1) }, f.io), /child/);
    const parent = f.state.rows[0];
    assert.deepEqual(platform === 'gitlab' ? parent.assignees : parent.fields['System.AssignedTo'], platform === 'gitlab' ? [] : undefined);
  });
  test(`${platform}: lost creation recovery identifies existing result before approved continuation`, async t => {
    const f = fixture(platform); f.state.lost = true;
    const { result, file } = await publish(t, f);
    assert.equal(result.status, 'partial_failure'); assert.equal(f.state.rows.length, 1);
    const before = f.state.writes.length;
    const recovered = await f.adapter['recover-set']({ receipt: file }, f.io);
    assert.equal(recovered.candidates.length, 1); assert.equal(f.state.writes.length, before);
    const identified = { 0: await f.url(1) }, approved = await f.adapter['recover-set']({ receipt: file, identified }, f.io);
    await assert.rejects(async () => await f.adapter['continue-set']({ receipt: file, identified, confirmation: 'wrong' }, f.io), /approval/);
    const complete = await f.adapter['continue-set']({ receipt: file, identified, confirmation: approved.continuation }, f.io);
    assert.equal(complete.status, 'complete', complete.message); assert.equal(f.state.rows.length, 3);
  });
  test(`${platform}: dependency failures and incomplete required reads never silently succeed`, async t => {
    const f = fixture(platform);
    for (const documents of [[block('one', 'missing')], [block('one', 'one')], [block('one', 'two, two'), block('two')], [block('one', 'two'), block('two', 'one')]]) {
      assert.equal((await f.adapter['query-set']({ ...f.request, documents }, f.io)).reason, 'invalid-dependencies');
    }
    await publish(t, f); f.state.failRead = 3;
    const result = await f.source.readSet(await f.source.resolve(await f.url(1), f.io), f.io);
    assert.equal(result.status, 'incomplete'); assert.equal(result.item.url, await f.url(1));
  });
  test(`${platform}: singleton sets still create a parent; marker errors and duplicate identities reject`, async t => {
    const f = fixture(platform); f.request.documents = [block('only')];
    const { result } = await publish(t, f); assert.equal(result.status, 'complete', result.message); assert.equal(result.created.length, 2);
    const value = result.correspondence;
    assert.throws(() => identity.checkIdentity({ ...value, slices: [...value.slices, value.slices[0]] }), /correspondence/);
    const encoded = platform === 'gitlab' ? identity.encode(value) : identity.encodeHtml(value);
    assert.throws(() => identity.decode(encoded + '\n' + encoded), /ambiguous|Ambiguous/);
  });
  test(`${platform}: replacement uses fresh approval; changed responsibility and incomplete recovery block`, async t => {
    const f = fixture(platform); const { file } = await publish(t, f);
    const row = f.state.rows[1], previous = platform === 'gitlab' ? 22 : 'previous-id';
    function assignLocal(id) {
      if (platform === 'gitlab') row.assignees = [{ id }];
      else row.fields['System.AssignedTo'] = { id };
    }
    assignLocal(previous);
    const request = { reference: await f.url(2), choice: 'replace' }, ready = await f.adapter['propose-assignment'](request, f.io);
    assignLocal(platform === 'gitlab' ? 33 : 'changed-id');
    await assert.rejects(async () => await f.adapter.assign({ ...request, confirmation: ready.confirmation }, f.io), /approval/);
    const fresh = await f.adapter['propose-assignment'](request, f.io);
    assert.equal((await f.adapter.assign({ ...request, confirmation: fresh.confirmation }, f.io)).verified, true);
    f.state.failRead = 3;
    const before = f.state.writes.length, result = await f.adapter['recover-set']({ receipt: file }, f.io);
    assert.equal(result.status, 'partial_failure'); assert.equal(result.continuation, undefined);
    assert.equal(result.created.length, 3); assert.equal(f.state.writes.length, before);
    await assert.rejects(async () => await f.adapter['continue-set']({ receipt: file }, f.io), /approval/);
  });
}
test('azuredevops: Azure entity encoding of a Markdown set does not stop its publication or its recovery readback', async t => {
  const f = fixture('azuredevops');
  f.state.normalize = text => text.replace(/"/g, '&quot;').replace(/α/g, '&#945;');
  const { result, file } = await publish(t, f);
  assert.equal(result.status, 'complete', result.message);
  assert.equal(f.state.rows.length, 3);
  assert.equal((await f.adapter['recover-set']({ receipt: file }, f.io)).status, 'complete');
  assert.match(f.state.rows[0].fields['System.Description'], /&quot;version&quot;:1/);
  assert.match(f.state.rows[0].fields['System.Description'], /&#945;/);
  assert.equal(identity.decode(f.state.rows[0].fields['System.Description']).role, 'parent');
});
test('azuredevops: a meaningful change in a set item stays a divergence', async t => {
  const f = fixture('azuredevops');
  f.state.normalize = html => html.replace('Full parent', 'Full  parent');
  const { result } = await publish(t, f);
  assert.equal(result.status, 'partial_failure');
  assert.match(result.message, /Creation identity or complete content not verified/);
});
test('gitlab: a normalized description stays a byte-exact mismatch in a set publication', async t => {
  const f = fixture('gitlab');
  f.state.normalize = text => `${text}\n`;
  const { result } = await publish(t, f);
  assert.equal(result.status, 'partial_failure');
  assert.match(result.message, /Creation identity or complete content not verified/);
});
test('GitLab unavailable native blocking links require approved written fallback without duplicate creation', async t => {
  const f = fixture('gitlab'); f.state.failRelation = true;
  f.state.failLinkRead = 'GitLab issue links feature is not available for this license';
  const { result, file } = await publish(t, f); assert.equal(result.status, 'partial_failure');
  const pending = await f.adapter['recover-set']({ receipt: file, fallback: 'written' }, f.io);
  assert.equal(pending.fallback_proposal.dependencies, 'written');
  const complete = await f.adapter['continue-set']({ receipt: file, fallback: 'written', confirmation: pending.continuation }, f.io);
  assert.equal(complete.status, 'complete', complete.message); assert.equal(f.state.rows.length, 3);
  assert.equal((await f.source.readSet(await f.source.resolve(await f.url(1), f.io), f.io)).status, 'complete');
});
test('H1 Azure imports actual cross-project parent, direct-child and blocker identities with complete contents', async t => {
  const f = fixture('azuredevops'); await publish(t, f); f.state.comments = 101;
  const projects = ['ParentProject', 'Child Project', 'OtherChild'];
  f.state.rows.forEach((row, i) => {
    row.fields['System.TeamProject'] = projects[i];
    row.fields['System.Description'] = `Full unchanged source ${i + 1} α\n<pre>code\nnext line</pre>`;
  });
  f.state.rows.push({ id: 4, rev: 1, fields: { 'System.TeamProject': 'BlockerProject', 'System.Title': 'External blocker', 'System.Description': 'Full blocker α', 'System.WorkItemType': 'Task', 'System.State': 'New' }, relations: [] });
  f.state.rows[2].relations.push({ rel: 'System.LinkTypes.Dependency-Reverse', url: 'https://dev.azure.com/org/_apis/wit/workItems/4' });
  const actual = (project, number) => `https://dev.azure.com/org/${encodeURIComponent(project)}/_workitems/edit/${number}`;
  const before = f.state.writes.length;
  const parent = await f.source.readSet(await f.source.resolve(actual('ParentProject', 1), f.io), f.io);
  assert.equal(parent.status, 'complete', parent.message);
  assert.deepEqual(parent.sources.map(source => source.item.url), [actual('ParentProject', 1), actual('Child Project', 2), actual('OtherChild', 3)]);
  assert.deepEqual(parent.sources.map(source => source.item.description), f.state.rows.slice(0, 3).map(row => row.fields['System.Description']));
  assert.ok(parent.sources.every(source => source.comments.length === 101 && source.comments.at(-1).body === 'Full comment α'));
  assert.deepEqual(parent.sources[2].item.dependencies, [actual('Child Project', 2), actual('BlockerProject', 4)]);
  const child = await f.source.readSet(await f.source.resolve(actual('OtherChild', 3), f.io), f.io);
  assert.equal(child.status, 'complete', child.message);
  assert.deepEqual(child.sources.map(source => source.role), ['selected', 'parent-context']);
  assert.equal(child.origin.issue, actual('OtherChild', 3));
  assert.equal(child.sources[1].item.description, f.state.rows[0].fields['System.Description']);
  assert.ok(child.sources.every(source => source.comments.length === 101));
  const numeric = await f.source.readSet({ organization: 'https://dev.azure.com/org', number: 3 }, f.io);
  assert.equal(numeric.status, 'complete', numeric.message); assert.equal(numeric.origin.issue, actual('OtherChild', 3));
  assert.equal(f.state.writes.length, before);
});
test('H1 Azure related-project lookup failure preserves selected content and leaves import pending', async t => {
  const f = fixture('azuredevops'); await publish(t, f); f.state.comments = 101;
  f.state.rows[1].fields['System.TeamProject'] = 'OtherProject';
  f.state.failRead = 2;
  const before = f.state.writes.length, result = await f.source.readSet(await f.source.resolve(await f.url(1), f.io), f.io);
  assert.equal(result.status, 'incomplete'); assert.equal(result.origin.issue, await f.url(1));
  assert.equal(result.item.description, f.state.rows[0].fields['System.Description']);
  assert.equal(result.comments.length, 101); assert.match(result.message, /missing full child read/);
  assert.equal(f.state.writes.length, before);
});
test('H1 Azure rejects foreign organizations and unverified related projects without fabricated URLs', async t => {
  const f = fixture('azuredevops'); await publish(t, f);
  const parent = f.state.rows[0], original = parent.relations[0].url;
  parent.relations[0].url = 'https://dev.azure.com/foreign/_apis/wit/workItems/2';
  const start = f.state.calls.length;
  const foreign = await f.source.readSet(await f.source.resolve(await f.url(1), f.io), f.io);
  assert.equal(foreign.status, 'incomplete'); assert.match(foreign.message, /relation identity/);
  assert.ok(!f.state.calls.slice(start).some(call => call.command === 'az' && call.args[0] === 'boards' && call.args[call.args.indexOf('--id') + 1] === '2'));
  parent.relations[0].url = original;
  f.state.rows[1].fields['System.TeamProject'] = null;
  const unknown = await f.source.readSet(await f.source.resolve(await f.url(1), f.io), f.io);
  assert.equal(unknown.status, 'incomplete'); assert.match(unknown.message, /project could not be verified/);
  assert.equal(unknown.origin.issue, await f.url(1));
});
test('H2 GitLab written correspondence reconciles additional readable native blockers and retained fallback links', async t => {
  const f = fixture('gitlab'); f.state.failRelation = true;
  const { file } = await publish(t, f);
  // A relation verified before the failed stretch remains present at fallback.
  f.state.blockers.set(3, [2]);
  const pending = await f.adapter['recover-set']({ receipt: file, fallback: 'written' }, f.io);
  assert.deepEqual(pending.fallback_proposal.existing_native_dependencies, [{ issue: { id: 103, number: 3, url: await f.url(3) }, depends_on: ['blocker'] }]);
  const complete = await f.adapter['continue-set']({ receipt: file, fallback: 'written', confirmation: pending.continuation }, f.io);
  assert.equal(complete.status, 'complete', complete.message);
  f.state.rows.push({ id: 104, iid: 4, project_id: 1, title: 'External blocker', description: 'Full external blocker', web_url: await f.url(4), author: { id: f.actor }, assignees: [], issue_type: 'issue', state: 'opened', updated_at: 'v1' });
  f.state.blockers.set(3, [2, 4]);
  const before = f.state.writes.length, imported = await f.source.readSet(await f.source.resolve(await f.url(3), f.io), f.io);
  assert.equal(imported.status, 'complete', imported.message);
  assert.equal(imported.item.correspondence.dependency_representation, 'written');
  assert.deepEqual(imported.item.dependencies, [await f.url(2), await f.url(4)]);
  assert.equal(f.state.writes.length, before); assert.equal(f.state.rows.length, 4);
});
test('H2 GitLab arbitrary native read failures stay pending; only established unavailability permits disclosed written fallback import', async t => {
  const f = fixture('gitlab'); f.state.failRelation = true;
  const { file } = await publish(t, f), pending = await f.adapter['recover-set']({ receipt: file, fallback: 'written' }, f.io);
  assert.equal((await f.adapter['continue-set']({ receipt: file, fallback: 'written', confirmation: pending.continuation }, f.io)).status, 'complete');
  const before = f.state.writes.length;
  for (const message of ['HTTP 403: permission denied', 'HTTP 404: item not found', 'connection timed out', 'Incomplete GitLab dependency links']) {
    f.state.failLinkRead = message;
    const result = await f.source.readSet(await f.source.resolve(await f.url(3), f.io), f.io);
    assert.equal(result.status, 'incomplete', message); assert.equal(result.origin.issue, await f.url(3));
    assert.match(result.message, /403|404|timed out|Incomplete/);
  }
  f.state.failLinkRead = 'GitLab issue links feature is not supported by this server';
  const supportedFallback = await f.source.readSet(await f.source.resolve(await f.url(3), f.io), f.io);
  assert.equal(supportedFallback.status, 'complete', supportedFallback.message);
  assert.deepEqual(supportedFallback.item.dependencies, [await f.url(2)]);
  assert.equal(supportedFallback.item.native_dependency_status, 'unavailable');
  assert.match(supportedFallback.item.native_dependency_notice, /not supported/);
  assert.equal(f.state.writes.length, before);
});
test('GitLab recovery exhausts inventory pages and excludes every pre-existing identity', async t => {
  const f = fixture('gitlab');
  for (let i = 1; i <= 101; i++) f.state.rows.push({ id: i + 100, iid: i, project_id: 1, title: 'Existing', description: 'Existing full content', web_url: await f.url(i), author: { id: f.actor }, assignees: [], issue_type: 'issue', state: 'opened', updated_at: 'v1' });
  f.request.documents = [block('only')]; f.state.lost = true;
  const { file } = await publish(t, f);
  const verified = await f.adapter['recover-set']({ receipt: file }, f.io);
  assert.deepEqual(verified.candidates[0].issues.map(issue => issue.url), [await f.url(102)]);
  const identified = { 0: await f.url(102) }, approved = await f.adapter['recover-set']({ receipt: file, identified }, f.io);
  const result = await f.adapter['continue-set']({ receipt: file, identified, confirmation: approved.continuation }, f.io);
  assert.equal(result.status, 'complete', result.message); assert.equal(f.state.rows.length, 103);
});
test('Azure native relationship rejection requires explicitly approved disclosed written fallback', async t => {
  const f = fixture('azuredevops'); f.state.failRelation = true;
  const { result, file } = await publish(t, f); assert.equal(result.status, 'partial_failure');
  const pending = await f.adapter['recover-set']({ receipt: file, fallback: 'written' }, f.io);
  assert.equal(pending.fallback_proposal.hierarchy, 'written');
  await assert.rejects(async () => await f.adapter['continue-set']({ receipt: file, fallback: 'written', confirmation: 'wrong' }, f.io), /approval/);
  const complete = await f.adapter['continue-set']({ receipt: file, fallback: 'written', confirmation: pending.continuation }, f.io);
  assert.equal(complete.status, 'complete', complete.message); assert.equal(complete.correspondence.hierarchy, 'written');
  assert.equal(f.state.rows.length, 3);
});
test('provider registry and both managed projections share operations; import access and next-item selection stay read-only', () => {
  const registry = require('../skills/universal/to-backlog/providers/registry.json');
  for (const entry of registry.providers) {
    for (const op of ['query-set', 'publish-set', 'recover-set', 'continue-set', 'lookup-slice', 'inspect-assignment', 'propose-assignment', 'assign', 'verify-assignment']) {
      assert.ok(entry.capabilities.includes(op)); assert.equal(typeof require(`../sai/tools/${entry.adapter}`)[op], 'function');
    }
  }
  const manifest = require('../sai/install-manifest.json');
  assert.deepEqual(manifest.capabilities.profiles['from-backlog-command'].shell, ['node {sai}/tools/from-backlog.js *', 'node {sai}/tools/subagent-reports.js open *']);
  const { expandInstallManifest } = require('../bin/install-manifest');
  for (const harness of ['claude', 'opencode']) {
    const repoRoot = path.resolve(__dirname, '..');
    const destinationRoot = Object.fromEntries(['sai', 'skills', 'agents', 'commands', 'root', 'schemas', 'config'].map(key => [key, path.join(os.tmpdir(), `sai-parity-${harness}`, key)]));
    const rows = expandInstallManifest(manifest, { repoRoot, harness, destinationRoot });
    for (const file of ['backlog-provider-set.js', 'backlog-provider-import.js', 'backlog-provider-assignment.js']) assert.ok(rows.some(row => row.sourcePath === path.join(repoRoot, 'sai', 'tools', file)), `${harness}: ${file}`);
    assert.ok(rows.some(row => row.sourcePath === path.join(repoRoot, 'skills', 'universal', 'to-backlog', 'slice-set.md')));
  }
});

for (const platform of ['gitlab', 'azuredevops']) {
  test(`${platform}: propose emits a choice that assign accepts for an unassigned child`, async t => {
    const f = fixture(platform); await publish(t, f);
    const request = { provider: platform, reference: await f.url(2) }, ready = await f.adapter['propose-assignment'](request, f.io);
    assert.equal(ready.proposal.choice, 'assign');
    const echoed = await f.adapter['propose-assignment']({ ...request, choice: ready.proposal.choice }, f.io);
    assert.equal(echoed.confirmation, ready.confirmation);
    assert.equal((await f.adapter.assign({ ...request, choice: ready.proposal.choice, confirmation: ready.confirmation }, f.io)).verified, true);
    await assert.rejects(async () => await f.adapter['propose-assignment']({ ...request, choice: 'bogus' }, f.io), /Invalid assignment choice/);
  });
}
test('azuredevops: assignment writes the unique name and compares identity ids', async t => {
  const f = fixture('azuredevops'); await publish(t, f);
  const request = { provider: 'azuredevops', reference: await f.url(2) }, ready = await f.adapter['propose-assignment'](request, f.io);
  assert.deepEqual(ready.proposal.target, [f.actor]);
  const result = await f.adapter.assign({ ...request, confirmation: ready.confirmation }, f.io);
  assert.equal(result.verified, true); assert.deepEqual(result.assignees, [f.actor]);
  assert.equal(f.state.writes.at(-1).body[1].value, 'actor@example.com');
});
test('azuredevops: a provider rejection that proves nothing changed returns rejected, not uncertain', async t => {
  const f = fixture('azuredevops'); await publish(t, f);
  const request = { provider: 'azuredevops', reference: await f.url(2) }, ready = await f.adapter['propose-assignment'](request, f.io);
  // The opencode run's failure: Azure answered 400 "unknown identity" through the SDK bridge payload.
  f.state.assignmentFailure = { payload: { sdk_error: 'VS402625: The identity is an unknown identity', status_code: 400 } };
  const result = await f.adapter.assign({ ...request, confirmation: ready.confirmation }, f.io);
  assert.equal(result.status, 'rejected'); assert.match(result.message, /No change was applied/);
  assert.equal(result.next_operation, undefined);
  assert.equal(f.state.rows[1].fields['System.AssignedTo'], undefined);
});
test('azuredevops: transport errors, timeouts and 5xx stay uncertain and lead to verification', async t => {
  for (const failure of [{ payload: { sdk_error: 'Service unavailable', status_code: 503 } }, { payload: { sdk_error: 'read timed out', status_code: null } }, { thrown: 'socket hang up' }]) {
    const f = fixture('azuredevops'); await publish(t, f);
    const request = { provider: 'azuredevops', reference: await f.url(2) }, ready = await f.adapter['propose-assignment'](request, f.io);
    f.state.assignmentFailure = failure;
    const result = await f.adapter.assign({ ...request, confirmation: ready.confirmation }, f.io);
    assert.equal(result.status, 'uncertain'); assert.equal(result.next_operation, 'verify-assignment');
  }
});
test('azuredevops: without a reported unique name assign fails before the PATCH as rejected', async t => {
  const f = fixture('azuredevops'); await publish(t, f);
  const request = { provider: 'azuredevops', reference: await f.url(2) }, ready = await f.adapter['propose-assignment'](request, f.io);
  f.state.noUniqueName = true;
  const before = f.state.writes.length, result = await f.adapter.assign({ ...request, confirmation: ready.confirmation }, f.io);
  assert.equal(result.status, 'rejected'); assert.equal(f.state.writes.length, before);
});
async function gitlabLeaf(row = {}) {
  const f = fixture('gitlab');
  f.state.rows.push({ id: 101, iid: 1, project_id: 1, title: 'Leaf', description: 'Plain description', web_url: await f.url(1), author: { id: f.actor }, assignees: [], issue_type: 'issue', state: 'opened', updated_at: 'v1', ...row });
  const hierarchy = (parent, children) => ({ data: { namespace: { workItem: { widgets: [{ type: 'HIERARCHY', parent, children: { nodes: children } }] } } } });
  return { ...f, hierarchy, request: { provider: 'gitlab', reference: await f.url(1) }, graphqlCalls: () => f.state.calls.filter(call => call.args[1] === 'graphql') };
}
test('gitlab: a verified standalone leaf of any work-item type is assigned and verified with a null parent', async () => {
  for (const type of ['issue', 'task']) {
    const f = await gitlabLeaf({ issue_type: type });
    const current = await f.adapter['inspect-assignment'](f.request, f.io);
    assert.equal(current.parent, null); assert.equal(current.issue, await f.url(1));
    const query = JSON.parse(f.graphqlCalls()[0].input);
    assert.deepEqual(query.variables, { path: 'group/repo', iid: '1' });
    const ready = await f.adapter['propose-assignment'](f.request, f.io);
    assert.equal(ready.status, 'ready'); assert.equal(ready.proposal.parent, null);
    const done = await f.adapter.assign({ ...f.request, confirmation: ready.confirmation }, f.io);
    assert.equal(done.verified, true, type); assert.equal(done.parent, null);
    assert.deepEqual(Object.keys(f.state.writes.at(-1).body), ['assignee_ids']);
    assert.deepEqual(f.state.rows[0].assignees, [{ id: f.actor }]);
    assert.equal((await f.adapter['verify-assignment']({ ...f.request, expected_parent: null }, f.io)).verified, true);
  }
});
test('gitlab: an unmarked work item with native children, open or closed, is rejected as a parent', async () => {
  const f = await gitlabLeaf(); f.state.graphql = () => f.hierarchy(null, [{ id: 'gid://gitlab/WorkItem/9' }]);
  for (const operation of ['inspect-assignment', 'propose-assignment']) await assert.rejects(async () => await f.adapter[operation](f.request, f.io), /has child items; parent responsibility is preserved/);
  await assert.rejects(async () => await f.adapter.assign({ ...f.request, confirmation: 'any' }, f.io), /has child items/);
  assert.equal(f.state.writes.length, 0);
});
test('gitlab: an incomplete native hierarchy read never accepts a standalone leaf', async () => {
  const widgets = widget => ({ data: { namespace: { workItem: { widgets: widget } } } });
  const causes = {
    'graphql error': () => ({ errors: [{ message: 'boom' }], data: null }),
    'transport failure': () => { throw new Error('network down'); },
    'missing work item': () => ({ data: { namespace: { workItem: null } } }),
    'missing namespace': () => ({ data: { namespace: null } }),
    'no hierarchy widget': () => widgets([{ type: 'ASSIGNEES' }]),
    'missing parent field': () => widgets([{ type: 'HIERARCHY', children: { nodes: [] } }]),
    'missing children field': () => widgets([{ type: 'HIERARCHY', parent: null }]),
  };
  for (const [cause, graphql] of Object.entries(causes)) {
    const f = await gitlabLeaf(); f.state.graphql = graphql;
    await assert.rejects(async () => await f.adapter['inspect-assignment'](f.request, f.io), /GitLab work item hierarchy could not be verified/, cause);
    assert.equal(f.state.writes.length, 0, cause);
  }
});
test('gitlab: an unmarked work item with a native parent keeps being rejected and marked items skip the native read', async t => {
  const f = await gitlabLeaf(); f.state.graphql = () => f.hierarchy({ id: 'gid://gitlab/WorkItem/8' }, []);
  await assert.rejects(async () => await f.adapter['inspect-assignment'](f.request, f.io), /Assignment requires a verified child and parent/);
  const g = fixture('gitlab'); await publish(t, g);
  assert.equal((await g.adapter['propose-assignment']({ provider: 'gitlab', reference: await g.url(2) }, g.io)).status, 'ready');
  assert.equal(g.state.calls.filter(call => call.args[1] === 'graphql').length, 0);
});
test('gitlab: verification compares expected_parent and fails when the leaf gains a child', async () => {
  const f = await gitlabLeaf(), ready = await f.adapter['propose-assignment'](f.request, f.io);
  await f.adapter.assign({ ...f.request, confirmation: ready.confirmation }, f.io);
  assert.equal((await f.adapter['verify-assignment']({ ...f.request, expected_parent: await f.url(5) }, f.io)).verified, false);
  assert.equal((await f.adapter['verify-assignment']({ ...f.request }, f.io)).verified, false);
  f.state.graphql = () => f.hierarchy(null, [{ id: 'gid://gitlab/WorkItem/9' }]);
  await assert.rejects(async () => await f.adapter['verify-assignment']({ ...f.request, expected_parent: null }, f.io), /has child items/);
});
test('azuredevops: an item without a parent keeps being rejected and verification compares expected_parent', async t => {
  const f = fixture('azuredevops'); await publish(t, f);
  const request = { provider: 'azuredevops', reference: await f.url(2) }, ready = await f.adapter['propose-assignment'](request, f.io);
  const done = await f.adapter.assign({ ...request, confirmation: ready.confirmation }, f.io);
  assert.equal(done.verified, true);
  assert.equal((await f.adapter['verify-assignment']({ ...request, expected_parent: await f.url(5) }, f.io)).verified, false);
  f.state.rows.push({ id: 4, rev: 1, fields: { 'System.Title': 'Lone', 'System.Description': 'Lone', 'System.WorkItemType': 'Task', 'System.TeamProject': 'Project', 'System.State': 'New', 'System.CreatedBy': { id: f.actor } }, relations: [] });
  await assert.rejects(async () => await f.adapter['inspect-assignment']({ reference: await f.url(4) }, f.io), /Assignment requires a verified child and parent/);
});
test('all providers: a definite rejection maps to rejected and an unmarked failure to uncertain through one shared contract', async () => {
  const { bind } = require('../sai/tools/backlog-provider-assignment');
  for (const platform of ['github', 'gitlab', 'azuredevops']) {
    const item = { url: 'https://example.test/child', parent: 'p', assignees: [], correspondence: undefined };
    for (const [error, status] of [[Object.assign(new Error('refused'), { rejected: true }), 'rejected'], [new Error('timeout'), 'uncertain']]) {
      const adapter = bind(platform, { native: true, inspect: () => ({ actor: platform === 'gitlab' ? 7 : 'me', result: { status: 'complete', item, sources: [{ role: 'parent-context', item: { url: 'https://example.test/parent' } }] } }), assign: () => { throw error; } });
      const ready = await adapter['propose-assignment']({}, {});
      assert.equal((await adapter.assign({ confirmation: ready.confirmation }, {})).status, status, platform);
    }
  }
});
test('the provider adapter docs hold no assignment text and offer no Skip of their own', () => {
  for (const provider of ['github', 'gitlab', 'azuredevops']) {
    const doc = fs.readFileSync(path.join(__dirname, `../skills/universal/to-backlog/providers/${provider}.md`), 'utf8');
    // Assignment callers run the tool and never load a provider file, so the provider files hold no assignment text.
    assert.doesNotMatch(doc, /inspect-assignment|propose-assignment|apply-assignment|backlog-assignment/, provider);
    assert.ok(!/Skip/.test(doc), `${provider} adapter doc must not diverge from the shared gate`);
  }
});

// An originating issue becomes the set parent on every provider; nothing replaces it.
async function seedOrigin(f, description = 'Old origin text') {
  const row = await f.create('Origin title', description);
  const url = await f.url(row.iid ?? row.id);
  const baseline = (await f.adapter['read-update']({ reference: url }, f.io)).baseline;
  Object.assign(f.request, { origin: url, origin_baseline: baseline, description: 'Agreed whole objective' });
  return { row, url };
}
const text = (f, row) => f.platform === 'azuredevops' ? row.fields['System.Description'] : row.description;
const setClosed = (f, row) => { if (f.platform === 'azuredevops') row.fields['System.State'] = 'Closed'; else row.state = 'closed'; };
const sets = f => f.state.writes.filter(write => write.method !== 'GET');
for (const platform of ['gitlab', 'azuredevops']) {
  test(`${platform}: a set under an originating issue reuses it as the parent and rewrites it last`, async t => {
    const f = fixture(platform), { row, url } = await seedOrigin(f);
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-provider-origin-')); fs.chmodSync(directory, 0o700);
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const file = path.join(directory, 'receipt.json'), ready = await f.adapter['query-set'](f.request, f.io);
    assert.equal(ready.status, 'ready', JSON.stringify(ready));
    assert.equal(ready.proposal.origin.issue.url, url);
    assert.deepEqual(ready.proposal.origin.children, []);
    const result = await f.adapter['publish-set']({ ...f.request, receipt: file, confirmation: ready.confirmation }, f.io);
    assert.equal(result.status, 'complete', JSON.stringify(result));
    assert.equal(f.state.rows.length, 3);
    assert.equal(result.created.length, 2);
    assert.equal(result.correspondence.parent, url);
    const title = f.platform === 'azuredevops' ? row.fields['System.Title'] : row.title;
    assert.equal(title, 'Origin title');
    const body = text(f, row);
    assert.ok(body.includes('Agreed whole objective') && !body.includes('Old origin text'));
    assert.ok(!body.includes('Child:'), 'a parent without ## Change carries no relation line');
    assert.ok(identity.decode(body).slices.some(slice => slice.change_name === 'blocker'));
    assert.equal(identity.decode(body).role, 'parent');
    // Each published part passes the importer's check, with its Parent line inside ## Change.
    for (const child of f.state.rows.slice(1)) {
      assert.ok(text(f, child).includes(`- Parent: ${url}`));
      assert.deepEqual(detector.publishedBodyViolations(text(f, child), { title: child.title || 'Child' }), []);
    }
    // Every child exists and is linked before the origin is touched, and the origin is never recreated.
    const creations = sets(f).filter(write => f.platform === 'azuredevops' ? write.body.some(part => part.path === '/fields/System.Title') && !write.body.some(part => part.path === '/rev') : write.method === 'POST' && write.body.title);
    assert.equal(creations.length, 2);
    if (f.platform === 'azuredevops') {
      const last = sets(f).at(-1);
      assert.ok(last.body.some(part => part.path === '/fields/System.Description'));
      assert.equal(last.body[0].value, f.state.rows[0].rev - 1);
      for (const child of f.state.rows.slice(1)) assert.ok(child.relations.some(link => link.rel === 'System.LinkTypes.Hierarchy-Reverse' && link.url.endsWith('/1')));
    }
    assert.equal((await f.adapter['recover-set']({ receipt: file }, f.io)).status, 'complete');
  });
  test(`${platform}: an origin that cannot take children stops before any write`, async () => {
    const stop = async (mutate, status, reason) => {
      const f = fixture(platform), seeded = await seedOrigin(f);
      mutate(f, seeded.row, seeded);
      const result = await f.adapter['query-set'](f.request, f.io);
      assert.equal(result.status, status, JSON.stringify(result));
      assert.equal(result.reason, reason);
      assert.equal(sets(f).length, 0);
      assert.equal(f.state.rows.length, 1);
    };
    await stop((f, row) => setClosed(f, row), 'blocked', 'origin-closed');
    await stop(f => { f.state.cannotEdit = true; }, 'blocked', 'origin-unavailable');
    await stop(async (f, row, seeded) => {
      const value = { version: 1, platform: f.platform, role: 'parent', parent: seeded.url, slices: [{ change_name: 'one', issue: await f.url(9), depends_on: [] }] };
      const description = `Earlier\n${f.platform === 'azuredevops' ? identity.encodeHtml(value) : identity.encode(value)}`;
      if (f.platform === 'azuredevops') row.fields['System.Description'] = description; else row.description = description;
      f.request.origin_baseline = (await f.adapter['read-update']({ reference: seeded.url }, f.io)).baseline;
    }, 'blocked', 'origin-already-published');
    await stop((f, row) => { if (f.platform === 'azuredevops') row.rev++; else row.updated_at = 'v2'; }, 'needs_input', 'stale-baseline');
    await stop((f, row, seeded) => { f.request.origin = f.platform === 'azuredevops' ? 'https://gitlab.example/group/repo/-/issues/1' : 'https://github.com/owner/repo/issues/1'; }, 'blocked', 'origin-destination-mismatch');
  });
  test(`${platform}: an interrupted origin publication leaves the origin text and resumes with the same parent`, async t => {
    const f = fixture(platform), { row, url } = await seedOrigin(f);
    f.state.failRelation = true;
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-provider-origin-')); fs.chmodSync(directory, 0o700);
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const file = path.join(directory, 'receipt.json'), ready = await f.adapter['query-set'](f.request, f.io);
    const result = await f.adapter['publish-set']({ ...f.request, receipt: file, confirmation: ready.confirmation }, f.io);
    assert.equal(result.status, 'partial_failure');
    assert.equal(text(f, row), 'Old origin text');
    assert.equal(JSON.parse(fs.readFileSync(file)).items[0].issue.url, url);
    f.state.failRelation = false;
    const verified = await f.adapter['recover-set']({ receipt: file }, f.io);
    assert.equal((await f.adapter['continue-set']({ receipt: file, confirmation: verified.continuation }, f.io)).status, 'complete');
    assert.equal(f.state.rows.length, 3);
    assert.equal(identity.decode(text(f, row)).parent, url);
  });
}

for (const platform of ['gitlab', 'azuredevops']) {
  test(`${platform}: an origin that is a published child takes a set and keeps its earlier correspondence`, async t => {
    const f = fixture(platform), first = await publish(t, f);
    assert.equal(first.result.status, 'complete');
    const url = await f.url(2), parent = await f.url(1);
    const row = f.state.rows[1];
    const request = { ...f.request, documents: [block('sub-one')], origin: url, origin_baseline: (await f.adapter['read-update']({ reference: url }, f.io)).baseline, description: 'Agreed sub objective' };
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-provider-origin-')); fs.chmodSync(directory, 0o700);
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const ready = await f.adapter['query-set'](request, f.io);
    assert.equal(ready.status, 'ready', JSON.stringify(ready));
    const result = await f.adapter['publish-set']({ ...request, receipt: path.join(directory, 'receipt.json'), confirmation: ready.confirmation }, f.io);
    assert.equal(result.status, 'complete', JSON.stringify(result));
    assert.equal(f.state.rows.length, 4);
    const marker = identity.decode(text(f, row));
    assert.equal(marker.role, 'parent');
    assert.equal(marker.parent, url);
    assert.equal(marker.child_of.change_name, 'blocker');
    assert.equal(marker.child_of.parent, parent);
    assert.equal(marker.child_of.parent, parent);
    // The earlier set still resolves the origin as its child, and the origin imports with both neighbours.
    const found = await f.adapter['lookup-slice']({ ...f.request, change_name: 'blocker' }, f.io);
    assert.equal(found.issue, url); assert.equal(found.parent, parent);
    assert.equal((await f.adapter['lookup-slice']({ ...f.request, change_name: 'sub-one' }, f.io)).issue, await f.url(4));
    const imported = await f.source.readSet(await f.source.resolve(url, f.io), f.io);
    assert.equal(imported.status, 'complete', imported.message);
    assert.deepEqual(imported.sources.map(source => source.role), ['selected', 'parent-context', 'child']);
    assert.equal(imported.item.parent, parent);
    const descendant = JSON.stringify(f.state.rows[3]);
    const relationships = JSON.stringify(f.state.rows.map(row => row.relations));
    const blockers = JSON.stringify([...f.state.blockers]);
    const updateRequest = { origin: parent, title: f.request.title, description: f.request.description,
      documents: [block('dependent', 'blocker'), block('blocker', 'None', 'Refined upper slice')] };
    const prepared = await f.adapter['query-set-update'](updateRequest, f.io);
    assert.equal(prepared.status, 'ready', JSON.stringify(prepared));
    const before = f.state.writes.length;
    const updated = await f.adapter['update-set']({ ...updateRequest, confirmation: prepared.confirmation, receipt: path.join(directory, 'update.json') }, f.io);
    assert.equal(updated.status, 'complete', JSON.stringify(updated));
    assert.deepEqual(updated.updated.map(item => item.url), [url]);
    assert.deepEqual(identity.decode(text(f, row)), marker);
    assert.ok(text(f, row).includes('Refined upper slice'));
    const subOne = await f.url(4);
    assert.ok(identity.decode(text(f, row)).slices.some(slice => slice.issue === subOne));
    assert.equal(identity.decode(text(f, row)).child_of.parent, parent);
    assert.equal(JSON.stringify(f.state.rows[3]), descendant);
    assert.equal(JSON.stringify(f.state.rows.map(row => row.relations)), relationships);
    assert.equal(JSON.stringify([...f.state.blockers]), blockers);
    assert.equal(f.state.rows.length, 4);
    assert.equal(f.state.writes.length, before + 1);
  });
}

// Azure sets: every work item a set creates is Markdown; an existing originating work item keeps its own format.
const FORMAT = '/multilineFieldsFormat/System.Description';
const publishSet = async (t, f) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-provider-format-')); fs.chmodSync(directory, 0o700);
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'receipt.json'), ready = await f.adapter['query-set'](f.request, f.io);
  assert.equal(ready.status, 'ready', JSON.stringify(ready));
  return { file, ready, result: await f.adapter['publish-set']({ ...f.request, receipt: file, confirmation: ready.confirmation }, f.io) };
};
const creations = f => sets(f).filter(write => write.method === 'POST');
test('azuredevops E1 E4 I2 I4: a set creates Markdown work items holding the change documents, Markdown links and a fenced marker', async t => {
  const f = fixture('azuredevops'), { file, ready, result } = await publishSet(t, f);
  assert.equal(ready.proposal.format, 'markdown');
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.equal(creations(f).length, 3);
  for (const write of creations(f)) assert.deepEqual(write.body.find(part => part.path === FORMAT), { op: 'add', path: FORMAT, value: 'Markdown' });
  // The format is never sent again when the references are written into the created work items.
  for (const write of sets(f).filter(write => write.method === 'PATCH')) assert.ok(write.body.every(part => part.path !== FORMAT));
  f.state.rows.forEach(row => assert.equal(row.multilineFieldsFormat['System.Description'], 'markdown'));
  const [parent, ...children] = f.state.rows.map(row => row.fields['System.Description']);
  assert.match(parent, /^Full parent α\n\n```\nsai-backlog-slices@1 /);
  for (const child of children) {
    assert.match(child, /^## Problem\n[\s\S]*\n## Change\n[\s\S]*\n- Parent: .*\n\n```\nsai-backlog-slices@1 /);
    assert.doesNotMatch(child, /<pre>|<p>/);
  }
  assert.equal(identity.decode(parent).role, 'parent');
  assert.equal((await f.adapter['recover-set']({ receipt: file }, f.io)).status, 'complete');
  // A later update reads each work item as Markdown and finds nothing to change.
  const update = { origin: await f.url(1), title: f.request.title, description: f.request.description, documents: [block('blocker'), block('dependent', 'blocker')] };
  assert.equal((await f.adapter['query-set-update'](update, f.io)).status, 'no_changes');
});
test('azuredevops E1 E3 E8: raw HTML in the parent description is rejected before any set write', async t => {
  const f = fixture('azuredevops'); f.request.description = 'Parent\n\n<p>raw</p>';
  await assert.rejects(async () => await f.adapter['query-set'](f.request, f.io), /raw HTML.*line 3/);
  assert.equal(sets(f).length, 0);
});
test('azuredevops E3 E8: an existing HTML origin keeps HTML and never receives the format operation, its children are Markdown', async t => {
  const f = fixture('azuredevops'), { row, url } = await seedOrigin(f);
  const { file, ready, result } = await publishSet(t, f);
  assert.equal(ready.proposal.format, 'html');
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.equal(creations(f).length, 2);
  for (const write of creations(f)) assert.ok(write.body.some(part => part.path === FORMAT));
  assert.ok(sets(f).every(write => write.method === 'POST' || write.body.every(part => part.path !== FORMAT)));
  assert.equal(row.multilineFieldsFormat, undefined);
  const body = text(f, row);
  assert.match(body, /^<p>Agreed whole objective<\/p>\n<pre>sai-backlog-slices@1 /);
  assert.equal(identity.decode(body).role, 'parent');
  for (const child of f.state.rows.slice(1)) {
    assert.equal(child.multilineFieldsFormat['System.Description'], 'markdown');
    assert.ok(text(f, child).startsWith('## Problem\n'));
    assert.ok(text(f, child).includes(`\n- Parent: ${url}\n`));
    assert.deepEqual(detector.publishedBodyViolations(text(f, child), { title: 'Child' }), []);
    assert.ok(text(f, child).includes('\n```\nsai-backlog-slices@1 '));
  }
  assert.equal((await f.adapter['recover-set']({ receipt: file }, f.io)).status, 'complete');
});
test('azuredevops E2 E8: an existing Markdown origin receives Markdown without the format operation', async t => {
  const f = fixture('azuredevops'), { row } = await seedOrigin(f, 'Old *origin*');
  row.multilineFieldsFormat = { 'System.Description': 'Markdown' };
  const { file, ready, result } = await publishSet(t, f);
  assert.equal(ready.proposal.format, 'markdown');
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.ok(sets(f).every(write => write.method === 'POST' || write.body.every(part => part.path !== FORMAT)));
  assert.match(text(f, row), /^Agreed whole objective\n\n```\nsai-backlog-slices@1 /);
  assert.equal(row.multilineFieldsFormat['System.Description'], 'Markdown');
  assert.equal((await f.adapter['recover-set']({ receipt: file }, f.io)).status, 'complete');
});

// `publication.autoApprove` (E15): set and set-update proposals report the key and their tokens bind it.
for (const platform of ['gitlab', 'azuredevops']) {
  test(`${platform}: E15 set and set-update proposals report auto_approve and their tokens bind the key`, async t => {
    const f = fixture(platform), keyed = { ...f.io, autoApprove: true };
    const off = await f.adapter['query-set'](f.request, f.io), on = await f.adapter['query-set'](f.request, keyed);
    assert.equal(Object.hasOwn(off.proposal, 'auto_approve'), false);
    assert.equal(on.proposal.auto_approve, true);
    assert.notEqual(on.confirmation, off.confirmation);
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-provider-auto-')); fs.chmodSync(directory, 0o700);
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const refused = await f.adapter['publish-set']({ ...f.request, receipt: path.join(directory, 'refused.json'), confirmation: on.confirmation }, f.io);
    assert.equal(refused.status, 'failure_before_publication');
    assert.equal(f.state.rows.length, 0);
    const published = await f.adapter['publish-set']({ ...f.request, receipt: path.join(directory, 'receipt.json'), confirmation: on.confirmation }, keyed);
    assert.equal(published.status, 'complete', JSON.stringify(published));
    const request = { origin: await f.url(1), title: 'Refined objective', description: f.request.description, documents: [block('blocker'), block('dependent', 'blocker')] };
    const updateOff = await f.adapter['query-set-update'](request, f.io), updateOn = await f.adapter['query-set-update'](request, keyed);
    assert.equal(updateOff.status, 'ready', JSON.stringify(updateOff));
    assert.equal(Object.hasOwn(updateOff.proposal, 'auto_approve'), false);
    assert.equal(updateOn.proposal.auto_approve, true);
    assert.ok(updateOn.proposal.items.filter(item => item.changed).every(item => item.proposal.auto_approve === true));
    assert.notEqual(updateOn.confirmation, updateOff.confirmation);
  });
}

// Azure set publication, recovery and lookup cost a number of calls that grows with the set, not with the project.
const workItemReads = f => f.state.calls.filter(call => call.command === 'azure-sdk').map(call => JSON.parse(call.input))
  .filter(request => request.client === 'wit' && request.method === 'GET' && request.route.id !== undefined).map(request => request.route.id);
const BYSTANDERS = 30;
function crowded() {
  const f = fixture('azuredevops');
  for (let i = 0; i < BYSTANDERS; i++) f.create(`Other ${i}`, `Unrelated ${i}`);
  const lines = [];
  return { f, io: { ...f.io, progress: line => lines.push(line) }, lines };
}
function privateDirectory(t, name) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), name)); fs.chmodSync(directory, 0o700);
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}
test('azuredevops: publication reads no existing work item and reports each step through io.progress without content', async t => {
  const { f, io, lines } = crowded(), file = path.join(privateDirectory(t, 'sai-provider-calls-'), 'receipt.json');
  const ready = await f.adapter['query-set'](f.request, io);
  const result = await f.adapter['publish-set']({ ...f.request, receipt: file, confirmation: ready.confirmation }, io);
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.ok(workItemReads(f).every(id => id > BYSTANDERS), 'no work item of the project is read to build a baseline');
  assert.equal(f.state.queries.length, 3, 'one ID query per creation');
  assert.deepEqual([...new Set(lines.map(line => line.step))].sort(), ['create', 'ids', 'read', 'references', 'relation']);
  assert.ok(lines.every(line => Object.keys(line).every(key => ['step', 'index', 'number', 'ms'].includes(key)) && Number.isFinite(line.ms)));
  assert.equal(lines.filter(line => line.step === 'ids').length, 3);
  // The baseline keeps its format: the list of IDs.
  assert.ok(JSON.parse(fs.readFileSync(file)).items.every(item => Array.isArray(item.baseline) && item.baseline.length >= BYSTANDERS));
});
test('azuredevops: recovery reads only the new IDs and skips one that vanished', async t => {
  const { f, io } = crowded(); f.state.lost = true;
  const file = path.join(privateDirectory(t, 'sai-provider-recover-'), 'receipt.json'), ready = await f.adapter['query-set'](f.request, io);
  assert.equal((await f.adapter['publish-set']({ ...f.request, receipt: file, confirmation: ready.confirmation }, io)).status, 'partial_failure');
  const created = BYSTANDERS + 1;
  assert.equal(f.state.rows.length, created);
  f.state.calls.length = 0;
  assert.equal((await f.adapter['recover-set']({ receipt: file }, io)).candidates.length, 1);
  assert.deepEqual([...new Set(workItemReads(f))], [created], 'only the new ID is read');
  f.state.gone = new Set([created]);
  assert.deepEqual((await f.adapter['recover-set']({ receipt: file }, io)).candidates, [{ index: 0, issues: [] }]);
});
test('azuredevops: lookup-slice reads only the matching Tasks and the parent, and falls back to the full read when the filter is refused', async t => {
  const { f, io, lines } = crowded(), file = path.join(privateDirectory(t, 'sai-provider-lookup-'), 'receipt.json');
  const ready = await f.adapter['query-set'](f.request, io);
  assert.equal((await f.adapter['publish-set']({ ...f.request, receipt: file, confirmation: ready.confirmation }, io)).status, 'complete');
  f.state.calls.length = 0; f.state.queries.length = 0;
  assert.equal((await f.adapter['lookup-slice']({ ...f.request, change_name: 'dependent' }, io)).issue, await f.url(BYSTANDERS + 3));
  assert.match(f.state.queries[0], /\[System\.Description\] CONTAINS 'dependent'/);
  assert.ok(workItemReads(f).every(id => id > BYSTANDERS), 'no bystander is read');
  assert.equal((await f.adapter['lookup-slice']({ ...f.request, change_name: 'nothing-here' }, io)).reason, 'slice-identity-ambiguous');
  f.state.refuseFilter = true; f.state.calls.length = 0;
  assert.equal((await f.adapter['lookup-slice']({ ...f.request, change_name: 'dependent' }, io)).issue, await f.url(BYSTANDERS + 3));
  assert.ok(lines.some(line => line.step === 'lookup-fallback'));
  assert.ok(workItemReads(f).some(id => id <= BYSTANDERS), 'the fallback reads the full inventory');
});
for (const platform of ['gitlab', 'azuredevops']) {
  test(`${platform}: a continue-set approval error names the confirmation field`, async t => {
    const f = fixture(platform); f.state.failRelation = true;
    const { file } = await publish(t, f);
    await assert.rejects(async () => await f.adapter['continue-set']({ receipt: file, confirmation: 'wrong' }, f.io), /`confirmation` field/);
  });
}
test('gitlab: publication emits no progress lines', async t => {
  const f = fixture('gitlab'), lines = [];
  const { result } = await publish(t, { ...f, io: { ...f.io, progress: line => lines.push(line) } });
  assert.equal(result.status, 'complete');
  assert.deepEqual(lines, []);
});
test('sole-self-assignee keep is a read-only no-op advance approval on every provider', async t => {
  for (const platform of ['gitlab', 'azuredevops']) {
    const f = fixture(platform); await publish(t, f);
    const request = { provider: platform, reference: await f.url(2) };
    const ready = await f.adapter['propose-assignment'](request, f.io);
    await f.adapter.assign({ ...request, confirmation: ready.confirmation }, f.io);
    const inspected = await f.adapter['inspect-assignment'](request, f.io);
    assert.equal(inspected.status, 'complete');
    assert.deepEqual(inspected.assignees, [inspected.actor], platform);
    const before = f.state.writes.length;
    const keep = await f.adapter['propose-assignment']({ ...request, choice: 'keep' }, f.io);
    assert.equal(keep.status, 'ready');
    assert.deepEqual(keep.proposal.target, [inspected.actor]);
    const verified = await f.adapter['verify-assignment']({ ...request, choice: 'keep', expected_assignees: keep.proposal.target, expected_parent: keep.proposal.parent, confirmation: keep.confirmation }, f.io);
    assert.equal(verified.verified, true);
    assert.equal(f.state.writes.length, before);
  }
});

for (const platform of ['gitlab', 'azuredevops']) {
  test(`${platform}: apply-assignment assigns once, keeps read-only, asks on a change, and verifies without writing`, async t => {
    const f = fixture(platform); await publish(t, f);
    const reference = await f.url(2);
    const apply = request => f.adapter['apply-assignment']({ provider: platform, reference, ...request }, f.io);
    const before = f.state.writes.length;
    const changed = await apply({ answer: 'keep', expected_assignees: [f.actor] });
    assert.equal(changed.outcome, 'ask'); assert.deepEqual(changed.assignees, []); assert.equal(f.state.writes.length, before);
    const started = await apply({ answer: 'assign', expected_actor: f.actor, expected_assignees: [] });
    assert.equal(started.outcome, 'started', JSON.stringify(started)); assert.equal(started.verified, true);
    const written = f.state.writes.length;
    assert.equal(written, before + 1);
    for (const request of [{ answer: 'assign', expected_actor: f.actor, expected_assignees: [] }, { answer: 'keep', expected_assignees: [f.actor] }, { answer: 'assign', expected_assignees: [], verify_only: true }]) {
      const result = await apply(request);
      assert.equal(result.outcome, 'started', JSON.stringify(request)); assert.equal(result.verified, true);
    }
    assert.equal(f.state.writes.length, written, 'keep, the no-op assign, and verify_only never write');
  });
}
test('azuredevops: apply-assignment reports uncertain and rejected without replaying', async t => {
  const f = fixture('azuredevops'); await publish(t, f);
  const reference = await f.url(2), apply = request => f.adapter['apply-assignment']({ provider: 'azuredevops', reference, answer: 'assign', expected_assignees: [], ...request }, f.io);
  f.state.assignmentFailure = { thrown: 'socket hang up' };
  assert.equal((await apply({})).outcome, 'uncertain');
  const writes = f.state.writes.length;
  assert.equal((await apply({ verify_only: true })).outcome, 'uncertain');
  assert.equal(f.state.writes.length, writes, 'verify_only never replays the write');
  f.state.assignmentFailure = { payload: { sdk_error: 'VS402625: The identity is an unknown identity', status_code: 400 } };
  const rejected = await apply({});
  assert.equal(rejected.outcome, 'rejected'); assert.match(rejected.reason, /No change was applied/);
});

// The relations of a published set, read back through the importer of /sai-plan.
const EXTERNAL = 'https://github.com/other/repo/issues/9';
const PARENT_CHANGE = 'Agreed whole objective\n\n## Change\n\n- Specs: none — parent only';
async function importPart(f, reference) {
  const registry = require('../skills/universal/from-backlog/providers/registry.json');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-part-import-'));
  try { return await require('../sai/tools/issue-import').plan({ reference }, registry, { ...f.io, dir, cwd: dir }); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
for (const platform of ['gitlab', 'azuredevops']) {
  test(`${platform}: every published part imports with its relations, and the parent carries one Child line`, async t => {
    const f = fixture(platform);
    Object.assign(f.request, { description: PARENT_CHANGE, documents: [block('dependent', `blocker, ${EXTERNAL}`), block('blocker')] });
    const { result } = await publish(t, f);
    assert.equal(result.status, 'complete', JSON.stringify(result));
    assert.deepEqual(result.correspondence.slices[1].depends_on, ['blocker'], 'the marker keeps names of the set only');
    const [parent, blocker, dependent] = [await f.url(1), await f.url(2), await f.url(3)];
    for (const reference of [blocker, dependent]) {
      const imported = await importPart(f, reference);
      assert.equal(imported.status, 'composed', JSON.stringify(imported));
      assert.equal(imported.backlog_origin, reference);
    }
    assert.equal((await importPart(f, parent)).reason, 'parent');
    const { change } = detector.checkDocument(`# t\n\n${text(f, f.state.rows[2])}`);
    assert.deepEqual(change.depends_on, [blocker, EXTERNAL]);
    assert.equal(change.parent, parent);
    const body = text(f, f.state.rows[0]);
    assert.ok(body.includes(`\n- Child: ${blocker}, ${dependent}\n`), body);
    assert.deepEqual(detector.publishedBodyViolations(body, { part: false }), []);
  });
  test(`${platform}: a body that fails the check before the relations writes no link`, async t => {
    const f = fixture(platform);
    // The part names the issue the set is about to give it: only the second check, with the URLs, can see it.
    f.request.documents = [block('blocker', await f.url(2))];
    const { result } = await publish(t, f);
    assert.equal(result.status, 'partial_failure');
    assert.match(result.message, /no relation was written/);
    assert.ok(f.state.rows.every(row => !text(f, row).includes('sai-backlog-slices@1')));
  });
  test(`${platform}: an update of an adopted part keeps its outside dependency and both sets of relations`, async t => {
    const f = fixture(platform);
    f.request.documents = [block('upper-first'), block('adopted', `upper-first, ${EXTERNAL}`)];
    assert.equal((await publish(t, f)).result.status, 'complete');
    const [top, first, adopted] = [await f.url(1), await f.url(2), await f.url(3)];
    const upper = { ...f.request };
    Object.assign(f.request, { origin: adopted, origin_baseline: (await f.adapter['read-update']({ reference: adopted }, f.io)).baseline, documents: [block('sub-one')],
      description: detector.splitDocument(block('adopted', `upper-first, ${EXTERNAL}`)).description });
    const { result } = await publish(t, f);
    assert.equal(result.status, 'complete', JSON.stringify(result));
    const sub = await f.url(4);
    const relations = () => { const { change } = detector.checkDocument(`# t\n\n${text(f, f.state.rows[2])}`); return [change.parent, change.children, change.depends_on]; };
    assert.deepEqual(relations(), [top, [sub], [first, EXTERNAL]]);
    // The URL of a part counts as its name, so this is a content-only update.
    const documents = [block('upper-first'), block('adopted', `${first}, ${EXTERNAL}`, 'refined')];
    const ready = await f.adapter['query-set-update']({ origin: top, title: upper.title, description: upper.description, documents }, f.io);
    assert.equal(ready.status, 'ready', JSON.stringify(ready));
    const updated = ready.proposal.items[2].request.description;
    const { change } = detector.checkDocument(`# t\n\n${updated}`);
    assert.deepEqual([change.parent, change.children, change.depends_on], [top, [sub], [first, EXTERNAL]]);
  });
}
test('azuredevops: an HTML origin with a ## Change section gets its relations before the conversion', async t => {
  const f = fixture('azuredevops'), { row } = await seedOrigin(f);
  f.request.description = PARENT_CHANGE;
  const { file, result } = await publishSet(t, f);
  assert.equal(result.status, 'complete', JSON.stringify(result));
  const body = text(f, row);
  assert.ok(body.includes(`<li>Child: ${await f.url(2)}, ${await f.url(3)}</li>`), body);
  assert.ok(body.indexOf('<li>Child:') < body.indexOf('<pre>sai-backlog-slices@1 '));
  assert.deepEqual(detector.publishedBodyViolations(body, { part: false }), []);
  assert.equal((await f.adapter['recover-set']({ receipt: file }, f.io)).status, 'complete');
});
