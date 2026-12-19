'use strict';

const { test: baseTest } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { select } = require('../sai/tools/from-next-backlog-item');
const { resolve } = require('../sai/tools/from-backlog');
const registry = require('../skills/universal/from-backlog/providers/registry.json');
const { loadInstallManifest, expandInstallManifest } = require('../bin/install-manifest');
const { isolatedProject } = require('./helpers/isolated-project');
const root = path.resolve(__dirname, '..');
// Each test runs in its own isolated project; every io passed to select carries it as cwd.
let cwd;
function test(name, fn) { return baseTest(name, t => { cwd = isolatedProject(t); return fn(t); }); }
const github = { provider: 'github', owner: 'owner', owner_kind: 'organization', project: 1 };
const gitlab = { provider: 'gitlab', project: 'https://gitlab.com/group/repo', pile: 'issues' };
const azure = { provider: 'azuredevops', organization: 'https://dev.azure.com/org', project: 'Project', team: 'Team', backlog: 'requirements' };
function gh(options = {}) {
  return { cwd, run(command, args, input) {
    assert.equal(command, 'gh'); assert.deepEqual(args, ['api', 'graphql', '--hostname', 'github.com', '--input', '-']);
    const { query } = JSON.parse(input); assert.doesNotMatch(query, /mutation/);
    if (options.fail) throw new Error('denied');
    if (query.includes('projectsV2')) return JSON.stringify({ data: { organization: { projectsV2: { nodes: [{ number: 1, title: 'Pile', url: 'https://github.com/orgs/owner/projects/1' }], pageInfo: { hasNextPage: false } } } } });
    assert.match(query, /field:POSITION,direction:ASC/);
    return JSON.stringify({ data: { organization: { projectV2: { number: 1, url: 'https://github.com/orgs/owner/projects/1', items: {
      nodes: options.empty ? [] : [{ id: 'item', content: options.hidden ? null : { __typename: options.type || 'Issue', url: 'https://github.com/owner/repo/issues/8' } }],
      pageInfo: options.partial ? {} : { hasNextPage: !!options.more },
    } } } } });
  } };
}
const noIo = () => ({ cwd, run() { assert.fail('This selection performs no I/O'); } });
const issue = (id, rank, type = 'issue') => ({ id, iid: id, project_id: 1, relative_position: rank, issue_type: type, web_url: `https://gitlab.com/group/repo/-/issues/${id}` });
function gl(items = [issue(20, 100), issue(8, 2)], options = {}) {
  return { cwd, async run(command, args) {
    assert.equal(command, 'glab'); assert.ok(!args.includes('POST'));
    if (options.fail) throw new Error('not authenticated');
    if (args[0] === 'repo') return JSON.stringify({ id: 1, path_with_namespace: 'group/repo', archived: false, visibility: 'private', issues_enabled: true, web_url: gitlab.project });
    assert.match(args[1], /order_by=relative_position/);
    if (options.check) await options.check(args[1]);
    if (options.partial) return '{}';
    const page = Number(new URL(`https://unused/${args[1]}`).searchParams.get('page'));
    return JSON.stringify(items.slice((page - 1) * 100, page * 100));
  } };
}
function az(options = {}) {
  return { cwd, run(command, args) {
    assert.equal(command, 'az');
    if (options.fail) throw new Error('access denied');
    if (args[0] === 'boards') {
      const id = Number(args[args.indexOf('--id') + 1]);
      return JSON.stringify({ id, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': options.type || 'Custom PBI', 'Custom.Rank': options.missingRank ? null : options.tie ? 1 : id === 20 ? 10 : 1 } });
    }
    assert.fail('Unexpected CLI operation');
  }, sdk(input) {
    if (options.fail) throw new Error('access denied');
    const request = JSON.parse(input);
    assert.equal(request.method, 'GET'); assert.equal(request.route.team, 'Team');
    assert.equal(request.organization, azure.organization);
    if (request.location === 'a93726f9-7867-4e38-b4f2-0bfafc2f6a94') return JSON.stringify({ count: 1, value: [{ id: 'requirements', name: 'Requirements' }] });
    if (request.location === '7799f497-3cb5-4f16-ad4f-5cd06012db64') return JSON.stringify({ backlogFields: { typeFields: { Order: 'Custom.Rank' } } });
    assert.equal(request.location, '7c468d96-ab1d-4294-a360-92f07e9ccd98');
    return JSON.stringify(options.partial ? {} : { workItems: options.empty ? [] : [{ target: { id: 20 } }, { target: { id: 8 } }] });
  } };
}
test('E1 missing provider and provider context remain pending without guessing', async () => {
  const noRemotes = { cwd, run(command, args) { assert.equal(command, 'git'); assert.deepEqual(args, ['remote', '-v']); return ''; } };
  assert.equal((await select({}, noRemotes)).options.length, 3);
  for (const provider of ['github', 'gitlab', 'azuredevops']) {
    assert.equal((await select({ provider }, noRemotes)).status, 'pending');
  }
  assert.equal((await select({ ...github, project: undefined }, gh())).options[0].value, 1);
  assert.equal((await select({ ...gitlab, pile: undefined }, gl())).status, 'candidates');
  assert.equal((await select({ ...azure, backlog: undefined }, az())).options[0].value, 'requirements');
  assert.equal((await select({ ...azure, backlog: 'unknown' }, az())).status, 'pending');
});
test('E2 and E5 first manual position produces complete import references for every provider', async () => {
  const gitlabResult = await select(gitlab, gl());
  assert.equal(gitlabResult.status, 'candidates');
  const outcomes = [await select(github, gh()), { ...gitlabResult, status: 'selected', reference: gitlabResult.candidates[0].reference }, await select(azure, az())];
  for (const outcome of outcomes) { assert.equal(outcome.status, 'selected', JSON.stringify(outcome)); assert.match(outcome.reference, /(?:issues\/8|edit\/8)$/); }
  assert.equal((await resolve(outcomes[0].reference, registry)).url, outcomes[0].reference);
  assert.equal((await resolve(outcomes[1].reference, registry, gl())).url, outcomes[1].reference);
  assert.equal((await resolve(outcomes[2].reference, registry)).url, outcomes[2].reference);
  assert.equal(outcomes[2].type, 'Custom PBI');
});
test('E2 unavailable ranks, top ties, partial responses, and unsupported views stay pending', async () => {
  assert.equal((await select(github, gh({ partial: true }))).status, 'pending');
  assert.equal((await select(gitlab, gl([], { partial: true }))).status, 'pending');
  assert.equal((await select(azure, az({ missingRank: true }))).status, 'pending');
  assert.equal((await select(azure, az({ tie: true }))).reason, 'order-ambiguous');
  assert.equal((await select(azure, az({ partial: true }))).status, 'pending');
  for (const request of [github, gitlab, azure]) assert.equal((await select({ ...request, view: 'filtered' }, noIo())).reason, 'order-unavailable');
  for (const request of [github, gitlab, azure]) assert.equal((await select({ ...request, sort: 'created_at' }, noIo())).reason, 'unsupported-context');
});
test('E2 GitLab filters and complete pagination determine membership before manual selection', async () => {
  const members = Array.from({ length: 101 }, (_, i) => issue(i + 1, 200 - i));
  const result = await select({ ...gitlab, filters: { labels: 'ready', state: 'opened' } }, gl(members, { check(endpoint) { assert.match(endpoint, /labels=ready/); assert.match(endpoint, /state=opened/); } }));
  assert.deepEqual(result.candidates.map(item => item.reference), [issue(101, 100).web_url]);
  assert.equal((await select({ ...gitlab, filters: { order_by: 'created_at' } }, gl())).status, 'pending');
});
test('E3 only complete empty results establish an empty pile', async () => {
  assert.equal((await select(github, gh({ empty: true }))).status, 'empty');
  assert.equal((await select(gitlab, gl([]))).status, 'empty');
  assert.equal((await select(azure, az({ empty: true }))).status, 'empty');
  assert.equal((await select(github, gh({ empty: true, more: true }))).status, 'pending');
});
test('Git remotes resolve provider and GitLab project before any question', async () => {
  for (const remote of ['git@gitlab.com:group/repo.git', 'https://gitlab.com/group/repo.git', 'ssh://git@gitlab.example/group/repo.git']) {
    const host = remote.includes('example') ? 'gitlab.example' : 'gitlab.com';
    const target = `https://${host}/group/repo`;
    const reader = gl();
    const calls = [];
    const result = await select({}, { cwd, async run(command, args) {
      calls.push(command);
      if (command === 'git') { assert.deepEqual(args, ['remote', '-v']); return `origin\t${remote} (fetch)\norigin\t${remote} (push)\n`; }
      const data = JSON.parse(await reader.run(command, args));
      if (args[0] === 'repo') return JSON.stringify({ ...data, web_url: target });
      return JSON.stringify(data.map(item => ({ ...item, web_url: item.web_url.replace('gitlab.com', host) })));
    } });
    assert.equal(calls[0], 'git');
    assert.equal(result.status, 'candidates', JSON.stringify(result));
    assert.equal(result.pile, target);
    assert.ok(result.candidates.every(item => item.reference.startsWith(`${target}/-/issues/`)));
  }
});
test('explicit destination and filters win without consulting Git', async () => {
  const result = await select({ project: gitlab.project, filters: { state: 'closed', labels: 'ready', milestone: 'v1', assignee_id: '7' } }, gl(undefined, { check(endpoint) {
    const params = new URL(`https://unused/${endpoint}`).searchParams;
    assert.equal(params.get('state'), 'closed');
    assert.equal(params.get('labels'), 'ready');
    assert.equal(params.get('milestone'), 'v1');
    assert.equal(params.get('assignee_id'), '7');
  } }));
  assert.equal(result.status, 'candidates');
  assert.equal(result.pile, gitlab.project);
  assert.equal((await select({ ...gitlab, board: 'board' }, gl())).reason, 'order-unavailable');
  assert.equal((await select({ ...gitlab, pile: 'other' }, gl())).reason, 'missing-pile');
});
test('equivalent Git remotes and explicit provider constraints do not require a destination question', async () => {
  for (const [request, remotes] of [
    [{}, 'origin\tgit@gitlab.com:group/repo.git (fetch)\norigin\thttps://gitlab.com/group/repo.git (push)\n'],
    [{ provider: 'gitlab' }, 'origin\tgit@gitlab.com:group/repo.git (fetch)\nother\tgit@github.com:owner/repo.git (fetch)\n'],
  ]) {
    const reader = gl();
    const result = await select(request, { cwd, async run(command, args) {
      if (command === 'git') return remotes;
      return await reader.run(command, args);
    } });
    assert.equal(result.status, 'candidates', JSON.stringify(result));
    assert.equal(result.pile, gitlab.project);
  }
});
test('GitLab defaults to open issues and returns only equally highest available priority', async () => {
  const fixtures = [
    { items: [issue(1, null), issue(2, 0), issue(3, 0), issue(4, 9)], allowed: [2, 3] },
    { items: [issue(1, null), issue(2, undefined), issue(3, -1), issue(4, '2'), issue(5, Number.MAX_SAFE_INTEGER + 1)], allowed: [1, 2, 3, 4, 5] },
    { items: [issue(1, null), issue(2, 4), issue(3, 9)], allowed: [2] },
  ];
  for (const { items, allowed } of fixtures) {
    const result = await select({ provider: 'gitlab', project: gitlab.project }, gl(items, { check(endpoint) { assert.match(endpoint, /state=opened/); } }));
    assert.equal(result.status, 'candidates');
    const references = new Set(allowed.map(id => issue(id).web_url));
    assert.equal(result.candidates.length, references.size);
    for (const candidate of result.candidates) {
      assert.ok(references.has(candidate.reference));
      assert.equal((await resolve(candidate.reference, registry, gl())).url, candidate.reference);
    }
  }
});
test('unresolved remotes retain known provider; conflicting explicit identities remain pending', async () => {
  const io = { cwd, run(command) { assert.equal(command, 'git'); return 'origin\tgit@gitlab.com:group/a.git (fetch)\nother\tgit@gitlab.com:group/b.git (fetch)\n'; } };
  const result = await select({}, io);
  assert.equal(result.status, 'pending');
  assert.equal(result.selection.provider, 'gitlab');
  assert.equal(result.reason, 'repository-ambiguous');
  assert.equal(result.options, undefined);
  assert.equal((await select({ provider: 'github', repository: gitlab.project }, io)).reason, 'provider-destination-conflict');
});
test('GitLab candidate validation does not skip non-importable or incompatible priority members', async () => {
  assert.equal((await select(gitlab, gl([issue(1, 1), issue(2, 1, 'incident')]))).reason, 'non-importable');
  assert.equal((await select(gitlab, gl([{ ...issue(1, 1), web_url: 'https://gitlab.com/other/repo/-/issues/1' }]))).status, 'pending');
  assert.equal((await select(gitlab, gl([{ ...issue(1, 1), project_id: 2 }]))).status, 'pending');
  assert.equal((await select(gitlab, gl([issue(1, 1), issue(1, 2)]))).status, 'pending');
});
test('E4 unsupported first items are not skipped; Azure importer supports custom types', async () => {
  for (const type of ['PullRequest', 'DraftIssue']) assert.equal((await select(github, gh({ type }))).reason, 'non-importable');
  assert.equal((await select(github, gh({ hidden: true }))).reason, 'non-importable');
  assert.equal((await select(gitlab, gl([issue(1, 1, 'incident'), issue(2, 2)]))).reason, 'non-importable');
  assert.equal((await select(azure, az({ type: 'Custom PBI' }))).status, 'selected');
});
test('E6 access failures are pending, not empty; E7 cancellation performs no reads', async () => {
  for (const [request, io] of [[github, gh({ fail: true })], [gitlab, gl([], { fail: true })], [azure, az({ fail: true })]]) {
    assert.equal((await select(request, io)).status, 'pending');
  }
  for (const provider of ['github', 'gitlab', 'azuredevops']) assert.deepEqual(await select({ provider, cancel: true }, { cwd, run() { assert.fail('Cancelled selection has no I/O'); } }), { status: 'cancelled' });
});
test('both installations include selector, tools, and bounded import access', () => {
  const manifest = loadInstallManifest(root);
  for (const harness of ['claude', 'opencode']) {
    const destinationRoot = Object.fromEntries(['sai', 'skills', 'commands', 'agents', 'config', 'root'].map(key => [key, path.join(root, '.unused-install', harness, key)]));
    const projections = expandInstallManifest(manifest, { harness, repoRoot: root, destinationRoot, projectScope: true });
    for (const suffix of ['commands/from-next-backlog-item.md', 'skills/from-next-backlog-item/SKILL.md', ...['', '-github', '-gitlab', '-azuredevops'].map(p => `sai/tools/from-next-backlog-item${p}.js`)]) {
      assert.ok(projections.some(p => p.destinationPath.replace(/\\/g, '/').endsWith(suffix)), `${harness}: ${suffix}`);
    }
    // Selection fields live in `select --help`; the selector projects no provider references.
    assert.ok(!projections.some(p => p.destinationPath.replace(/\\/g, '/').includes('skills/from-next-backlog-item/providers/')), `${harness}: no provider references`);
    const entry = fs.readFileSync(path.join(root, 'commands', harness, 'from-next-backlog-item.md'), 'utf8');
    assert.match(entry, /retaining its context and exploration stage/);
    assert.doesNotMatch(entry, /boot\.md/);
  }
  const profile = manifest.capabilities.profiles['from-next-backlog-item-command'];
  assert.deepEqual(profile.skills, ['from-next-backlog-item', 'from-backlog', 'fetch']);
  assert.deepEqual(profile.shell, ['node {sai}/tools/from-next-backlog-item.js select', 'node {sai}/tools/from-next-backlog-item.js select *', 'node {sai}/tools/from-backlog.js *', 'node {sai}/tools/subagent-reports.js open *']);
  assert.equal(require('../bin/capabilities').resolveProfile(manifest.capabilities, 'from-next-backlog-item-command').write, 'temp');
});
test('selection instructions hand off exactly once without duplicating source retrieval', () => {
  const skill = fs.readFileSync(path.join(root, 'skills/universal/from-next-backlog-item/SKILL.md'), 'utf8');
  const importer = fs.readFileSync(path.join(root, 'skills/universal/from-backlog/SKILL.md'), 'utf8');
  assert.match(skill, /disable-model-invocation: true/);
  assert.match(skill, /Reject non-empty invocation arguments/);
  assert.match(skill, /helper's exact `reference`/);
  assert.match(skill, /Cancellation at any question stops immediately/);
  assert.match(skill, /Offer free text and cancellation/);
  assert.match(importer, /one import continuation authorized/);
  assert.match(importer, /Autonomous invocation remains forbidden/);
  assert.equal((skill.match(/## 3\. Continue the authoritative import/g) || []).length, 1);
  assert.match(skill, /single `from-backlog` continuation/);
  assert.doesNotMatch(skill, /End there with no automatic action after import|\*\*Fit:\*\*|\*\*Feasibility:\*\*/);
});
test('CLI cancellation and unresolved identification use JSON stdin without provider reads', () => {
  const tool = path.join(root, 'sai/tools/from-next-backlog-item.js');
  for (const [input, status, outcome] of [[{ cancel: true }, 0, 'cancelled'], [{}, 1, 'pending']]) {
    const result = spawnSync(process.execPath, [tool, 'select'], { cwd, input: JSON.stringify(input), encoding: 'utf8' });
    assert.equal(result.status, status, result.stderr);
    assert.equal(JSON.parse(result.stdout).status, outcome);
  }
  const bad = spawnSync(process.execPath, [tool, 'select', 'unexpected'], { cwd, input: '{}', encoding: 'utf8' });
  assert.equal(bad.status, 2);
  assert.equal(JSON.parse(bad.stdout).reason, 'usage');
});
test('select help documents every status, pending reason, and exit code the tool and adapters produce', () => {
  const { USAGE } = require('../sai/tools/from-next-backlog-item');
  const notes = USAGE.subcommands.select.notes.join('\n');
  const sources = ['', '-github', '-gitlab', '-azuredevops'].map(suffix => fs.readFileSync(path.join(root, `sai/tools/from-next-backlog-item${suffix}.js`), 'utf8')).join('\n');
  const statuses = new Set([...sources.matchAll(/status: '([a-z_-]+)'/g)].map(match => match[1]).filter(status => status !== 'pending'));
  const reasons = new Set([...sources.matchAll(/pending\('([a-z-]+)'/g)].map(match => match[1]));
  assert.deepEqual([...statuses].sort(), ['cancelled', 'candidates', 'empty', 'selected']);
  for (const status of statuses) assert.match(notes, new RegExp(`\\b${status} \\(exit 0\\)`), status);
  assert.match(notes, /pending \(exit 1\)/);
  for (const reason of reasons) if (reason !== 'usage') assert.match(notes, new RegExp(`\\b${reason}\\b`), reason);
  assert.match(notes, /reason usage and exits 2/);
});
test('each select content example passes parseRequest and names only its provider\'s fields', () => {
  const { USAGE, parseRequest } = require('../sai/tools/from-next-backlog-item');
  const examples = USAGE.subcommands.select.content.map(item => parseRequest(item.text));
  assert.deepEqual(examples.map(example => example.provider), ['github', 'gitlab', 'azuredevops']);
  const notes = USAGE.subcommands.select.notes.join('\n');
  for (const example of examples) for (const key of Object.keys(example)) if (key !== 'provider') assert.match(notes, new RegExp(`${example.provider}: [^;]*\\b${key}\\b`), `${example.provider}.${key}`);
});
