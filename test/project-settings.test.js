'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const settings = require('../sai/tools/project-settings');
const toBacklog = require('../sai/tools/to-backlog');
const fromBacklog = require('../sai/tools/from-backlog');
const toRegistry = require('../skills/universal/to-backlog/providers/registry.json');

const root = path.resolve(__dirname, '..');
const providerIds = ['github', 'gitlab', 'azuredevops'];

function project(files = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'project-settings-'));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(directory, name)), { recursive: true });
    fs.writeFileSync(path.join(directory, name), text);
  }
  return directory;
}

test('JSONC parsing strips comments and trailing commas but keeps comment markers inside strings', () => {
  const parsed = settings.parseJsonc(`{
    // line comment
    "backlog": { /* block */ "repository": "https://example.com/a//b/*c*/", "provider": "gitlab", },
  }`);
  assert.deepEqual(parsed, { backlog: { repository: 'https://example.com/a//b/*c*/', provider: 'gitlab' } });
  assert.deepEqual(settings.parseJsonc('{"a":["x,}",],}'), { a: ['x,}'] });
  assert.throws(() => settings.parseJsonc('{ /* open'), /Unterminated/);
});

test('E1 and E2: a missing file, a missing key and "ask" all leave the question normal', () => {
  assert.deepEqual(settings.get('backlog.provider', { cwd: project() }), { value: null, source: 'absent', warnings: [] });
  const cwd = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"ask","project":"p"}}' });
  assert.deepEqual(settings.readBacklog({ cwd, providerIds }), { config: { project: 'p' }, source: 'setting', warnings: [] });
});

test('E6: an unknown id or an invalid value drops only that key, with a warning', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"jira","type":"bug","repository":"owner/repo","project":3},"other":{"key":1}}' });
  const { config, source, warnings } = settings.readBacklog({ cwd, providerIds });
  assert.deepEqual(config, { repository: 'owner/repo' });
  assert.equal(source, 'setting');
  assert.equal(warnings.length, 4);
  assert.match(warnings.join('\n'), /backlog\.provider.*must be one of github, gitlab, azuredevops/);
  assert.match(warnings.join('\n'), /Unknown setting id backlog\.type/);
  assert.match(warnings.join('\n'), /backlog\.project.*nonempty string/);
  assert.match(warnings.join('\n'), /Unknown setting id other\.key/);
});

test('E5: an unparseable file warns once and every setting stays a normal question', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"backlog": ' });
  const result = settings.readBacklog({ cwd, providerIds });
  assert.deepEqual(result.config, {});
  assert.equal(result.source, 'absent');
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /Cannot parse \.sai\/settings\.jsonc/);
});

test('E22: source is setting or absent', () => {
  const options = { providerIds };
  const current = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"gitlab"}}' });
  assert.deepEqual(settings.get('backlog.provider', { ...options, cwd: current }), { value: 'gitlab', source: 'setting', warnings: [] });
  assert.equal(settings.get('backlog.repository', { ...options, cwd: current }).source, 'absent');
  const unreadable = project({ '.sai/settings.jsonc': '{ nope' });
  const result = settings.readBacklog({ cwd: unreadable, providerIds });
  assert.deepEqual([result.config, result.source], [{}, 'absent']);
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /Cannot parse/);
});

test('E4 notices name only settings that no explicit field replaced and the result took', () => {
  const result = { status: 'resolved', provider: 'gitlab', repository: 'g/r', project: 'other' };
  assert.deepEqual(settings.notices({ provider: 'gitlab', project: 'p' }, { project: 'other' }, result), ['Project setting backlog.provider: gitlab']);
});

test('the CLI prints value, source and warnings', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"gitlab"}}' });
  const run = (...args) => spawnSync(process.execPath, [path.join(root, 'sai/tools/project-settings.js'), ...args], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(run('get', 'backlog.provider', '--json', '--cwd', cwd).stdout), { value: 'gitlab', source: 'setting', warnings: [] });
  assert.equal(run('get', 'backlog.type', '--json').status, 2);
});

test('E7: explore language ids accept any language name and normalize English', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"explore":{"readyToProposeLanguage":" Español ","chatPublicLanguage":" español "}}' });
  assert.deepEqual(settings.get('explore.readyToProposeLanguage', { cwd }), { value: 'Español', source: 'setting', warnings: [] });
  assert.deepEqual(settings.get('explore.chatPublicLanguage', { cwd }), { value: 'español', source: 'setting', warnings: [] });
  const english = project({ '.sai/settings.jsonc': '{"explore":{"readyToProposeLanguage":"eNGLISH","chatPublicLanguage":"english"}}' });
  assert.equal(settings.get('explore.readyToProposeLanguage', { cwd: english }).value, 'English');
  assert.equal(settings.get('explore.chatPublicLanguage', { cwd: english }).value, 'English');
});

test('E7: none is invalid for the Ready to Propose language and an empty or non-string value is invalid for both', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"explore":{"readyToProposeLanguage":"none","chatPublicLanguage":""}}' });
  const ready = settings.get('explore.readyToProposeLanguage', { cwd });
  assert.equal(ready.value, null);
  assert.match(ready.warnings.join('\n'), /explore\.readyToProposeLanguage.*not none/);
  const chat = settings.get('explore.chatPublicLanguage', { cwd });
  assert.equal(chat.value, null);
  assert.match(chat.warnings.join('\n'), /explore\.chatPublicLanguage.*nonempty string/);
  const number = project({ '.sai/settings.jsonc': '{"explore":{"readyToProposeLanguage":3}}' });
  assert.match(settings.get('explore.readyToProposeLanguage', { cwd: number }).warnings.join('\n'), /nonempty string/);
});

test('E1: ask matches case-insensitively and counts as an absent setting', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"explore":{"readyToProposeLanguage":"ASK","chatPublicLanguage":" Ask "},"backlog":{"provider":"Ask"}}' });
  assert.deepEqual(settings.get('explore.readyToProposeLanguage', { cwd }), { value: null, source: 'absent', warnings: [] });
  assert.deepEqual(settings.get('explore.chatPublicLanguage', { cwd }), { value: null, source: 'absent', warnings: [] });
  assert.deepEqual(settings.readBacklog({ cwd, providerIds }), { config: {}, source: 'absent', warnings: [] });
});

test('the CLI gets both explore ids with canonical values and rejects an unknown explore id', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"explore":{"readyToProposeLanguage":"english","chatPublicLanguage":"english"}}' });
  const run = (...args) => spawnSync(process.execPath, [path.join(root, 'sai/tools/project-settings.js'), ...args], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(run('get', 'explore.readyToProposeLanguage', '--json', '--cwd', cwd).stdout), { value: 'English', source: 'setting', warnings: [] });
  assert.deepEqual(JSON.parse(run('get', 'explore.chatPublicLanguage', '--json', '--cwd', cwd).stdout), { value: 'English', source: 'setting', warnings: [] });
  assert.equal(run('get', 'explore.itemThree', '--json', '--cwd', cwd).status, 2);
});

test('E3: a retired explore.overviewLanguage key is ignored with the unknown-setting warning and the file keeps loading', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"explore":{"overviewLanguage":"Español","chatPublicLanguage":"Euskara"}}' });
  const result = settings.readSettings({ cwd, providerIds });
  assert.deepEqual(result.values, { 'explore.chatPublicLanguage': 'Euskara' });
  assert.ok(result.warnings.includes('Unknown setting id explore.overviewLanguage in .sai/settings.jsonc is ignored.'), result.warnings.join('\n'));
});

test('to-backlog resolves an unknown host through the configured provider', async () => {
  const remotes = ['https://git.example.com/group/repo.git', 'https://github.com/owner/repo.git'];
  assert.equal((await toBacklog.resolve({ remotes }, toRegistry, {})).reason, 'provider-ambiguous');
  const cwd = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"gitlab"}}' });
  const { config } = settings.readBacklog({ cwd, providerIds });
  const loadAdapter = entry => ({ resolve: input => ({ status: 'resolved', repository: input.remotes[0] }), id: entry.id });
  assert.deepEqual(await toBacklog.resolve({ explicit: {}, config, remotes }, toRegistry, { loadAdapter }), {
    status: 'resolved', repository: remotes[0], provider: 'gitlab', instructions: 'providers/gitlab.md', adapter: 'to-backlog-gitlab.js',
  });
});

test('to-backlog resolve output carries settings warnings and no notice for an unsupported explicit provider', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"github","project":"board","type":"bug"}}' });
  const result = spawnSync(process.execPath, [path.join(root, 'sai/tools/to-backlog.js'), 'resolve', path.join(root, 'skills/universal/to-backlog/providers/registry.json')], {
    cwd, input: JSON.stringify({ explicit: { provider: 'jira' } }), encoding: 'utf8', env: { ...process.env, PATH: '' },
  });
  const output = JSON.parse(result.stdout);
  assert.deepEqual([output.status, output.provider], ['unsupported', 'jira']);
  assert.match(output.warnings.join('\n'), /Unknown setting id backlog\.type/);
  assert.equal(output.notices, undefined);
});

// E15: two fallback providers make a self-hosted URL ambiguous without a setting.
const fromRegistry = { providers: ['gitlab', 'forge'].map(id => ({ id, resolution: 'provider', capabilities: ['read'], instructions: `providers/${id}.md`, adapter: `from-backlog-${id}.js` })) };
const fromIo = extra => ({ ...extra, loadAdapter: entry => entry.id === 'github' ? require('../sai/tools/from-backlog-github') : { resolve: () => ({ status: 'resolved', from: entry.id }) } });
const url = 'https://git.example.com/group/repo/-/issues/1';

test('E15 from-backlog: the configured provider breaks a tie between fallback candidates only', async () => {
  await assert.rejects(async () => await fromBacklog.resolve(url, fromRegistry, fromIo()), { reason: 'unsupported-provider' });
  const picked = await fromBacklog.resolve(url, fromRegistry, fromIo({ configuredProvider: 'forge' }));
  assert.deepEqual([picked.provider, picked.from, picked.settingApplied], ['forge', 'forge', true]);
  await assert.rejects(async () => await fromBacklog.resolve(url, fromRegistry, fromIo({ configuredProvider: 'github' })), { reason: 'provider-destination-conflict' });
});

test('E15 from-backlog: a single fallback candidate needs the setting absent or naming it', async () => {
  const single = { providers: fromRegistry.providers.slice(0, 1) };
  assert.equal((await fromBacklog.resolve(url, single, fromIo())).provider, 'gitlab');
  const named = await fromBacklog.resolve(url, single, fromIo({ configuredProvider: 'gitlab' }));
  assert.deepEqual([named.provider, named.settingApplied], ['gitlab', undefined]);
  await assert.rejects(async () => await fromBacklog.resolve(url, single, fromIo({ configuredProvider: 'forge' })), { reason: 'provider-destination-conflict' });
});

test('E15 from-backlog: a positive match ignores the configured provider', async () => {
  const registry = { providers: [{ id: 'github', hosts: ['github.com'], domainless: true, capabilities: ['read'], instructions: 'providers/github.md', adapter: 'from-backlog-github.js' }, ...fromRegistry.providers] };
  const result = await fromBacklog.resolve('https://github.com/owner/repo/issues/1', registry, fromIo({ configuredProvider: 'forge' }));
  assert.equal(result.provider, 'github');
  assert.equal(result.settingApplied, undefined);
});

const registryPath = path.join(root, 'skills/universal/to-backlog/providers/registry.json');
const resolveCli = (cwd, explicit, env = { ...process.env, PATH: '' }) => spawnSync(process.execPath, [path.join(root, 'sai/tools/to-backlog.js'), 'resolve', registryPath], { cwd, input: JSON.stringify({ explicit }), encoding: 'utf8', env });

test('E4: no notice for a setting that an explicit repository address outranked', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"gitlab"}}' });
  const output = JSON.parse(resolveCli(cwd, { repository: 'https://github.com/o/r' }).stdout);
  assert.deepEqual([output.status, output.provider], ['resolved', 'github']);
  assert.equal(output.notices, undefined);
});

test('E4: a notice names each setting the resolved destination took', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"github","repository":"o/r","organization":"unused"}}' });
  const output = JSON.parse(resolveCli(cwd, {}).stdout);
  assert.equal(output.status, 'resolved');
  assert.deepEqual(output.notices, ['Project setting backlog.provider: github', 'Project setting backlog.repository: o/r']);
  const overridden = JSON.parse(resolveCli(cwd, { repository: 'o/other' }).stdout);
  assert.deepEqual(overridden.notices, ['Project setting backlog.provider: github']);
});

test('E5/E6: settings warnings stay on a failed to-backlog resolve', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"gitlab","bogus":1}}' });
  const bin = project({ glab: '#!/bin/sh\nexit 1\n' });
  fs.chmodSync(path.join(bin, 'glab'), 0o755);
  for (const args of [['init', '-q'], ['remote', 'add', 'origin', 'https://git.example.com/g/r.git']]) spawnSync('git', args, { cwd });
  const result = resolveCli(cwd, {}, { ...process.env, PATH: `${bin}:${process.env.PATH}` });
  const output = JSON.parse(result.stdout);
  assert.equal(output.status, 'failure_before_publication');
  assert.match(output.warnings.join('\n'), /Unknown setting id backlog\.bogus/);
});

test('E5/E6: settings warnings stay on a failed from-next-backlog-item selection', async () => {
  const cwd = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"gitlab","bogus":1}}' });
  const run = command => {
    if (command === 'git') return 'origin\thttps://git.example.com/g/r.git (fetch)\n';
    throw new Error('glab unreachable');
  };
  const output = await require('../sai/tools/from-next-backlog-item').select({}, { cwd, run });
  assert.deepEqual([output.status, output.reason], ['pending', 'retrieval-failed']);
  assert.match(output.warnings.join('\n'), /Unknown setting id backlog\.bogus/);
});

// E9-E11: the settings root is the git top-level directory, then the main worktree.
const git = (cwd, ...args) => {
  const result = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
};
const realTemp = prefix => fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix));

test('E9: a reader run from a subdirectory finds the settings at the git top-level directory', t => {
  const top = realTemp('settings-root-');
  t.after(() => fs.rmSync(top, { recursive: true, force: true }));
  git(top, 'init', '-q');
  fs.mkdirSync(path.join(top, '.sai'));
  fs.writeFileSync(path.join(top, '.sai/settings.jsonc'), '{"backlog":{"provider":"gitlab"}}');
  fs.mkdirSync(path.join(top, 'a/b'), { recursive: true });
  assert.deepEqual(settings.get('backlog.provider', { cwd: path.join(top, 'a/b') }), { value: 'gitlab', source: 'setting', warnings: [] });
  assert.equal(settings.readBacklog({ cwd: path.join(top, 'a'), providerIds }).config.provider, 'gitlab');
});

test('E10: a linked worktree without settings reads the main worktree and says so; its own file wins', t => {
  const top = realTemp('settings-main-');
  const linked = path.join(realTemp('settings-linked-'), 'wt');
  t.after(() => { fs.rmSync(top, { recursive: true, force: true }); fs.rmSync(path.dirname(linked), { recursive: true, force: true }); });
  git(top, 'init', '-q');
  git(top, 'commit', '-q', '--allow-empty', '-m', 'init');
  git(top, 'worktree', 'add', '-q', linked);
  fs.mkdirSync(path.join(top, '.sai'));
  fs.writeFileSync(path.join(top, '.sai/settings.jsonc'), '{"backlog":{"provider":"gitlab"}}');
  const inherited = settings.get('backlog.provider', { cwd: linked });
  assert.equal(inherited.value, 'gitlab');
  assert.match(inherited.notices.join('\n'), /main worktree/);
  assert.equal(settings.readBacklog({ cwd: linked, providerIds }).notices.length, 1);
  fs.mkdirSync(path.join(linked, '.sai'));
  fs.writeFileSync(path.join(linked, '.sai/settings.jsonc'), '{"backlog":{"provider":"github"}}');
  assert.deepEqual(settings.get('backlog.provider', { cwd: linked }), { value: 'github', source: 'setting', warnings: [] });
});

test('E11: outside a git repository only the current directory is read', () => {
  const parent = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"gitlab"}}' });
  const child = path.join(parent, 'child');
  fs.mkdirSync(child);
  assert.equal(settings.get('backlog.provider', { cwd: child }).value, null);
  assert.equal(settings.get('backlog.provider', { cwd: parent }).value, 'gitlab');
});

test('pr.*: readPr returns the four code-host keys and drops an invalid provider with a warning (E12)', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"github"},"pr":{"provider":"gitlab","repository":"g/r","organization":"o","project":"p"}}' });
  assert.deepEqual(settings.readPr({ cwd, providerIds: ['github', 'gitlab'] }).config, { provider: 'gitlab', repository: 'g/r', organization: 'o', project: 'p' });
  assert.equal(settings.readBacklog({ cwd, providerIds }).config.provider, 'github');
  const invalid = project({ '.sai/settings.jsonc': '{"pr":{"provider":"jira","repository":"g/r"}}' });
  const read = settings.readPr({ cwd: invalid, providerIds: ['github', 'gitlab'] });
  assert.deepEqual(read.config, { repository: 'g/r' });
  assert.match(read.warnings.join('\n'), /Setting pr\.provider .*must be one of github, gitlab/);
  assert.equal(settings.get('pr.provider', { cwd, prProviderIds: ['github', 'gitlab'] }).value, 'gitlab');
});

// E6-E8: a configured backlog provider decides bare references; a full URL keeps its own provider.
const realFromRegistry = require('../skills/universal/from-backlog/providers/registry.json');
const remoteIo = (remote, extra = {}) => ({
  ...extra,
  run: command => { assert.equal(command, 'git'); return `origin\t${remote} (fetch)\norigin\t${remote} (push)\n`; },
  loadAdapter: entry => entry.id === 'gitlab' ? { resolve: value => ({ status: 'resolved', value }) } : require(`../sai/tools/${entry.adapter.replace('.js', '')}`),
});

test('E6: with backlog.provider gitlab, N and #N resolve against the repository of the remote', async () => {
  for (const reference of ['8', '#8']) {
    const resolved = await fromBacklog.resolve(reference, realFromRegistry, remoteIo('git@git.example.com:group/sub/repo.git', { configuredProvider: 'gitlab' }));
    assert.deepEqual([resolved.provider, resolved.value, resolved.settingApplied], ['gitlab', 'https://git.example.com/group/sub/repo/-/issues/8', true]);
  }
  const http = await fromBacklog.resolve('8', realFromRegistry, remoteIo('http://git.example.com:8080/g/r.git', { configuredProvider: 'gitlab' }));
  assert.equal(http.value, 'http://git.example.com:8080/g/r/-/issues/8');
});

test('E6: with backlog.provider github, #N resolves against the github.com remote; no single repository asks for a URL', async () => {
  const resolved = await fromBacklog.resolve('#8', realFromRegistry, remoteIo('https://github.com/owner/repo.git', { configuredProvider: 'github' }));
  assert.deepEqual([resolved.provider, resolved.repository, resolved.number, resolved.settingApplied], ['github', 'owner/repo', 8, true]);
  const none = await fromBacklog.resolve('8', realFromRegistry, remoteIo('https://git.example.com/g/r.git', { configuredProvider: 'github' }));
  assert.deepEqual([none.status, none.reason], ['needs_input', 'context-ambiguous']);
});

test('E6: with backlog.provider azuredevops, N resolves against the configured organization and project', async () => {
  const configuredDestination = { organization: 'https://dev.azure.com/acme', project: 'Board One' };
  const resolved = await fromBacklog.resolve('#8', realFromRegistry, remoteIo('https://git.example.com/g/r.git', { configuredProvider: 'azuredevops', configuredDestination }));
  assert.deepEqual([resolved.provider, resolved.organization, resolved.project, resolved.number], ['azuredevops', 'https://dev.azure.com/acme', 'Board One', 8]);
});

test('E6: a configured provider that does not read the registry stops with provider-destination-conflict', async () => {
  await assert.rejects(async () => await fromBacklog.resolve('8', realFromRegistry, remoteIo('https://github.com/o/r.git', { configuredProvider: 'jira' })), { reason: 'provider-destination-conflict' });
});

test('E7: a full URL keeps its own provider and reports that the setting was overridden', async () => {
  const resolved = await fromBacklog.resolve('https://github.com/owner/repo/issues/3', realFromRegistry, remoteIo('https://git.example.com/g/r.git', { configuredProvider: 'gitlab' }));
  assert.deepEqual([resolved.provider, resolved.settingOverridden, resolved.settingApplied], ['github', true, undefined]);
});

test('E8: without backlog.provider, a bare number keeps its current resolution', async () => {
  const io = { run: () => '', loadAdapter: remoteIo('x').loadAdapter };
  await assert.rejects(async () => await fromBacklog.resolve('#8', realFromRegistry, io), { reason: 'invalid-reference' });
  const bare = await fromBacklog.resolve('8', realFromRegistry, io);
  assert.deepEqual([bare.provider, bare.status, bare.reason, bare.settingApplied], ['azuredevops', 'needs_input', 'context-ambiguous', undefined]);
});

test('E6: the from-backlog CLI prints the settings notice and reads the root from a subdirectory', t => {
  const top = realTemp('from-backlog-root-');
  t.after(() => fs.rmSync(top, { recursive: true, force: true }));
  git(top, 'init', '-q');
  git(top, 'remote', 'add', 'origin', 'https://github.com/owner/repo.git');
  fs.mkdirSync(path.join(top, '.sai'));
  fs.writeFileSync(path.join(top, '.sai/settings.jsonc'), '{"backlog":{"provider":"github"}}');
  fs.mkdirSync(path.join(top, 'sub'));
  const result = spawnSync(process.execPath, [path.join(root, 'sai/tools/from-backlog.js'), 'resolve', path.join(root, 'skills/universal/from-backlog/providers/registry.json')], {
    cwd: path.join(top, 'sub'), input: JSON.stringify({ reference: '#4' }), encoding: 'utf8',
  });
  const output = JSON.parse(result.stdout);
  assert.deepEqual([output.status, output.provider, output.repository, output.number], ['resolved', 'github', 'owner/repo', 4]);
  assert.deepEqual(output.notices, ['Project setting backlog.provider: github']);
});

const LOCAL = '.sai/settings.local.jsonc';

test('I3 and E4: the local file overrides the base file key by key, with each key origin', () => {
  const cwd = project({
    '.sai/settings.jsonc': '{"backlog":{"provider":"gitlab","project":"p"},"explore":{"readyToProposeLanguage":"English"}}',
    [LOCAL]: '// mine\n{"backlog":{"provider":"github",},"explore":{"chatPublicLanguage":" español "}}',
  });
  const result = settings.readSettings({ cwd, providerIds });
  assert.deepEqual(result.values, {
    'backlog.provider': 'github', 'backlog.project': 'p', 'explore.readyToProposeLanguage': 'English', 'explore.chatPublicLanguage': 'español',
  });
  assert.deepEqual(result.origins, {
    'backlog.provider': 'local', 'backlog.project': 'base', 'explore.readyToProposeLanguage': 'base', 'explore.chatPublicLanguage': 'local',
  });
  assert.equal(result.baseValues['backlog.provider'], 'gitlab');
  assert.equal(result.localValues['backlog.provider'], 'github');
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(settings.get('backlog.provider', { cwd, providerIds }), { value: 'github', source: 'setting', warnings: [] });
  assert.equal(settings.get('explore.chatPublicLanguage', { cwd }).value, 'español');
  assert.deepEqual(settings.readBacklog({ cwd, providerIds }).config, { provider: 'github', project: 'p' });
  const run = (...args) => spawnSync(process.execPath, [path.join(root, 'sai/tools/project-settings.js'), ...args], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(run('get', 'backlog.provider', '--json', '--cwd', cwd).stdout), { value: 'github', source: 'setting', warnings: [] });
});

test('E1: without a local file the result is the base file alone', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"gitlab"}}' });
  const result = settings.readSettings({ cwd, providerIds });
  assert.deepEqual(result.values, { 'backlog.provider': 'gitlab' });
  assert.deepEqual(result.origins, { 'backlog.provider': 'base' });
  assert.deepEqual(settings.get('explore.chatPublicLanguage', { cwd }), { value: null, source: 'absent', warnings: [] });
});

test('E5: a local file without a base file applies from .sai/ at the project root', () => {
  const cwd = project({ [LOCAL]: '{"explore":{"chatPublicLanguage":"Euskara"}}' });
  assert.deepEqual(settings.get('explore.chatPublicLanguage', { cwd }), { value: 'Euskara', source: 'setting', warnings: [] });
});

test('E7: a local key equal to the base value is still an override', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"gitlab"}}', [LOCAL]: '{"backlog":{"provider":"gitlab"}}' });
  assert.deepEqual(settings.readSettings({ cwd, providerIds }).origins, { 'backlog.provider': 'local' });
});

test('local ask or an invalid local value replaces the base value and leaves the question normal', () => {
  const base = '{"backlog":{"provider":"gitlab","project":"p"},"explore":{"chatPublicLanguage":"Euskara"}}';
  const asked = project({ '.sai/settings.jsonc': base, [LOCAL]: '{"backlog":{"provider":"ASK"}}' });
  const askedResult = settings.readSettings({ cwd: asked, providerIds });
  assert.deepEqual(askedResult.values, { 'backlog.project': 'p', 'explore.chatPublicLanguage': 'Euskara' });
  assert.deepEqual(askedResult.warnings, []);
  const invalid = project({ '.sai/settings.jsonc': base, [LOCAL]: '{"backlog":{"provider":"jira"},"explore":{"chatPublicLanguage":"none"}}' });
  const invalidResult = settings.readSettings({ cwd: invalid, providerIds });
  assert.deepEqual(invalidResult.values, { 'backlog.project': 'p' });
  assert.equal(invalidResult.warnings.length, 2);
  assert.match(invalidResult.warnings.join('\n'), /backlog\.provider in \.sai\/settings\.local\.jsonc must be one of/);
  assert.match(invalidResult.warnings.join('\n'), /explore\.chatPublicLanguage in \.sai\/settings\.local\.jsonc must name a language, not none/);
});

test('E2: an unparseable local file warns once, names the local file, and leaves the base file in force', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"gitlab"}}', [LOCAL]: '{"backlog": ' });
  const result = settings.get('backlog.provider', { cwd, providerIds });
  assert.equal(result.value, 'gitlab');
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /Cannot parse \.sai\/settings\.local\.jsonc/);
  assert.match(result.warnings[0], /; the local overrides are ignored and the base values apply\.$/);
  assert.doesNotMatch(result.warnings[0], /normal question/);
  const base = project({ '.sai/settings.jsonc': '{"backlog": ', [LOCAL]: '{"backlog":{"provider":"github"}}' });
  const baseResult = settings.get('backlog.provider', { cwd: base, providerIds });
  assert.equal(baseResult.value, 'github');
  assert.match(baseResult.warnings[0], /Cannot parse \.sai\/settings\.jsonc: .*; every setting asks its normal question\.$/);
});

test('E3: an unknown id in the local file is ignored with a warning naming the local file', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"gitlab"}}', [LOCAL]: '{"backlog":{"type":"bug"},"other":1}' });
  const result = settings.readSettings({ cwd, providerIds });
  assert.deepEqual(result.values, { 'backlog.provider': 'gitlab' });
  assert.deepEqual(result.origins, { 'backlog.provider': 'base' });
  assert.equal(result.warnings.length, 2);
  assert.match(result.warnings.join('\n'), /Unknown setting id backlog\.type in \.sai\/settings\.local\.jsonc/);
  const notObject = project({ '.sai/settings.jsonc': '{"backlog":{"provider":"gitlab"}}', [LOCAL]: '[1]' });
  assert.match(settings.readSettings({ cwd: notObject, providerIds }).warnings.join('\n'), /\.sai\/settings\.local\.jsonc must contain a JSON object/);
});

test('E5: a linked worktree reads the local file beside the base file it uses', t => {
  const top = realTemp('settings-local-main-');
  const linked = path.join(realTemp('settings-local-linked-'), 'wt');
  t.after(() => { fs.rmSync(top, { recursive: true, force: true }); fs.rmSync(path.dirname(linked), { recursive: true, force: true }); });
  git(top, 'init', '-q');
  git(top, 'commit', '-q', '--allow-empty', '-m', 'init');
  git(top, 'worktree', 'add', '-q', linked);
  fs.mkdirSync(path.join(top, '.sai'));
  fs.writeFileSync(path.join(top, '.sai/settings.jsonc'), '{"backlog":{"provider":"gitlab"}}');
  fs.writeFileSync(path.join(top, LOCAL), '{"backlog":{"provider":"github"}}');
  const inherited = settings.get('backlog.provider', { cwd: linked });
  assert.equal(inherited.value, 'github');
  assert.match(inherited.notices.join('\n'), /main worktree/);
  fs.mkdirSync(path.join(linked, '.sai'));
  fs.writeFileSync(path.join(linked, '.sai/settings.jsonc'), '{"backlog":{"provider":"azuredevops"}}');
  assert.equal(settings.get('backlog.provider', { cwd: linked }).value, 'azuredevops');
});

test('I1: the catalogue labels the screen keys, carries no unread section metadata, and the chat language key accepts any language but none', () => {
  for (const id of ['explore.readyToProposeLanguage', 'explore.chatPublicLanguage', 'backlog.provider', 'pr.provider']) {
    assert.equal(typeof settings.CATALOGUE[id].label, 'string', id);
    assert.equal(settings.CATALOGUE[id].section, undefined, id);
  }
  for (const id of ['backlog.repository', 'pr.project', 'backlog.organization']) assert.equal(settings.CATALOGUE[id].label, undefined, id);
  assert.equal(settings.CATALOGUE['explore.chatPublicLanguage'].label, 'Chat language');
  assert.deepEqual(
    ['explore.readyToProposeLanguage', 'explore.chatPublicLanguage', 'backlog.provider', 'pr.provider'].map(id => settings.CATALOGUE[id].label),
    ['Ready to Propose language', 'Chat language', 'Provider', 'Provider'],
  );
  const cwd = project({ '.sai/settings.jsonc': '{"explore":{"chatPublicLanguage":"english"}}' });
  assert.equal(settings.get('explore.chatPublicLanguage', { cwd }).value, 'English');
  const bad = project({ '.sai/settings.jsonc': '{"explore":{"chatPublicLanguage":"none"}}' });
  assert.deepEqual([settings.get('explore.chatPublicLanguage', { cwd: bad }).value, settings.get('explore.chatPublicLanguage', { cwd: bad }).warnings.length], [null, 1]);
});

test('I7: the explore load reads the chat language after the spawn that carries its resets, through the shared chat-language rule', () => {
  const body = fs.readFileSync(path.join(root, 'sai/commands/explore/body.md'), 'utf8');
  const spawn = body.indexOf('--reset explore-idea@1 --reset explore-slice@1 --reset direct-build-run@1');
  const chat = body.indexOf('Chat language: after `spawn`');
  assert.ok(spawn > 0 && chat > spawn, 'the chat language read follows the spawn and its resets');
  assert.match(body, /Fetch `@sai\/policies\/chat-language\.md` and read and apply the chat language/);
});

test('I7: the chat-language policy owns the rule and names the setting, and public-chat only points to it', () => {
  const publicChat = fs.readFileSync(path.join(root, 'sai/policies/public-chat.md'), 'utf8');
  assert.match(publicChat, /^## Chat language$/m);
  assert.match(publicChat, /resolves it per `sai\/policies\/chat-language\.md`/);
  assert.doesNotMatch(publicChat, /Fetch\??\s*`@sai\/policies\/chat-language\.md`/, 'workers that load public-chat do not load the rule');
  const policy = fs.readFileSync(path.join(root, 'sai/policies/chat-language.md'), 'utf8');
  assert.match(policy, /explore\.chatPublicLanguage/);
  assert.match(policy, /Chat language: <value>/);
  assert.match(policy, /Write the user-facing question, message, and summary fields in this language\./, 'workers that do not load the policy still get the rule');
  assert.match(policy, /subagent whose task message carries a `Chat language:` line/, 'the Plan route subagent inherits instead of reading again');
  assert.match(policy, /The user's language is then the resolved chat language\./);
});

test('I8: the thirteen unnumbered commands read the chat language and the numbered cards do not', () => {
  const unnumbered = [
    'sai/commands/explore/body.md', 'sai/commands/plan/coordinator.md', 'sai/commands/build/coordinator.md',
    'sai/commands/deep-review/coordinator.md', 'sai/commands/direct-build/coordinator.md', 'sai/commands/merge/coordinator.md',
    'sai/commands/commit/coordinator.md', 'sai/commands/archive/coordinator.md', 'sai/commands/backfill/coordinator.md',
    'sai/commands/status/body.md', 'sai/commands/retrospective/body.md', 'sai/commands/retire-docs/body.md',
    'sai/commands/worktree/body.md',
  ];
  const numbered = [
    'sai/commands/spec/coordinator.md', 'sai/commands/design/coordinator.md', 'sai/commands/implement/coordinator.md',
    'sai/commands/review/coordinator.md', 'sai/commands/audit/coordinator.md',
  ];
  for (const card of unnumbered) {
    assert.match(fs.readFileSync(path.join(root, card), 'utf8'), /@sai\/policies\/chat-language\.md/, card);
  }
  for (const card of numbered) {
    assert.equal(fs.readFileSync(path.join(root, card), 'utf8').includes('chatPublicLanguage'), false, card);
  }
});

// The `warming` setting and its resolver (E1, E2, E15, I3, I4).
const warmingSetting = {
  defaults: { agent: { interval: 4, max: 30 }, subagent: false },
  rules: [
    { provider: 'anthropic', model: 'haiku', role: 'subagent', interval: 4, max: 20 },
    { provider: 'anthropic', role: 'subagent', interval: 3, max: 15 },
    { provider: 'opencode-go', role: 'subagent', enabled: false },
  ],
};
const warmingProject = (value = warmingSetting, local) => project({
  '.sai/settings.jsonc': JSON.stringify({ warming: value }),
  ...(local === undefined ? {} : { '.sai/settings.local.jsonc': JSON.stringify({ warming: local }) }),
});
const resolved = async (cwd, provider, model, role, harness = 'claude') => await settings.warming({ provider, model, role, harness }, { cwd });

test('I3: warming is one catalogue id and no setting means off for both roles (E1)', async () => {
  assert.ok(settings.CATALOGUE.warming);
  const cwd = project();
  for (const role of ['agent', 'subagent']) {
    assert.deepEqual(await resolved(cwd, 'anthropic', 'haiku', role), { warming: 'off', origin: 'none', warnings: [] });
  }
  assert.equal((await resolved(warmingProject({ defaults: { agent: false, subagent: false } }), 'anthropic', 'haiku', 'agent')).warming, 'off');
});

test('E3/E4/E5: a harness reads its own block, and a harness without one reads the global fallback', async () => {
  const cwd = warmingProject({
    defaults: { agent: { interval: 9, max: 30 }, subagent: false },
    rules: [{ provider: 'anthropic', role: 'agent', interval: 8, max: 30 }],
    claude: { defaults: { agent: { interval: 1, max: 10 } } },
  });
  assert.deepEqual(await resolved(cwd, 'anthropic', 'haiku', 'agent', 'claude'), { warming: { interval: 1, max: 10 }, origin: 'defaults', warnings: [] });
  assert.deepEqual(await resolved(cwd, 'anthropic', 'haiku', 'agent', 'opencode'), { warming: { interval: 8, max: 30 }, origin: 'provider', warnings: [] });
  assert.equal((await resolved(cwd, 'anthropic', 'haiku', 'subagent', 'opencode')).warming, 'off');
  const scoped = warmingProject({ defaults: { agent: { interval: 9, max: 30 } }, opencode: { rules: [{ provider: 'opencode-go', role: 'subagent', enabled: false }] } });
  assert.deepEqual(await resolved(scoped, 'x', 'y', 'agent', 'opencode'), { warming: 'off', origin: 'none', warnings: [] }, 'a harness block is not merged with the global value');
  assert.equal((await resolved(scoped, 'opencode-go', 'm', 'subagent', 'opencode')).warming, 'off');
  const both = warmingProject({ defaults: { agent: { interval: 9, max: 30 } }, claude: { defaults: { agent: { interval: 1, max: 10 } } }, opencode: { defaults: { agent: { interval: 2, max: 20 } } } });
  assert.deepEqual((await resolved(both, 'x', 'y', 'agent', 'claude')).warming, { interval: 1, max: 10 });
  assert.deepEqual((await resolved(both, 'x', 'y', 'agent', 'opencode')).warming, { interval: 2, max: 20 });
});

test('E2/I4: the model rule beats the provider rule, which beats the role default, separately per role', async () => {
  const cwd = warmingProject();
  assert.deepEqual(await resolved(cwd, 'anthropic', 'haiku', 'subagent'), { warming: { interval: 4, max: 20 }, origin: 'model', warnings: [] });
  assert.deepEqual(await resolved(cwd, 'anthropic', 'opus', 'subagent'), { warming: { interval: 3, max: 15 }, origin: 'provider', warnings: [] });
  assert.deepEqual((await resolved(cwd, 'anthropic', undefined, 'subagent')).warming, { interval: 3, max: 15 });
  assert.deepEqual(await resolved(cwd, 'unlisted', 'any', 'agent'), { warming: { interval: 4, max: 30 }, origin: 'defaults', warnings: [] });
  assert.equal((await resolved(cwd, 'unlisted', 'any', 'subagent')).warming, 'off');
  assert.equal((await resolved(cwd, 'anthropic', 'haiku', 'agent')).origin, 'defaults');
});

test('E3/I4: the family rule applies between the exact model rule and the provider rule, for both roles and anthropic only', async () => {
  const rule = (model, role, interval) => ({ provider: 'anthropic', ...(model === undefined ? {} : { model }), role, interval, max: 30 });
  const cwd = warmingProject({
    defaults: { agent: { interval: 9, max: 30 } },
    rules: [rule('opus', 'agent', 2), rule('claude-opus-5-5', 'agent', 1), rule(undefined, 'agent', 3), rule('opus', 'subagent', 4), rule(undefined, 'subagent', 5), { provider: 'opencode-go', model: 'opus', role: 'agent', interval: 6, max: 30 }],
  });
  assert.deepEqual(await resolved(cwd, 'anthropic', 'claude-opus-5-5', 'agent'), { warming: { interval: 1, max: 30 }, origin: 'model', warnings: [] });
  assert.deepEqual(await resolved(cwd, 'anthropic', 'claude-opus-5-6', 'agent'), { warming: { interval: 2, max: 30 }, origin: 'family', warnings: [] });
  assert.deepEqual(await resolved(cwd, 'anthropic', 'claude-opus-5-6', 'subagent'), { warming: { interval: 4, max: 30 }, origin: 'family', warnings: [] });
  assert.deepEqual(await resolved(cwd, 'anthropic', 'opus', 'agent'), { warming: { interval: 2, max: 30 }, origin: 'model', warnings: [] });
  assert.equal((await resolved(cwd, 'anthropic', 'claude-sonnet-5-5', 'agent')).origin, 'provider');
  assert.equal((await resolved(cwd, 'anthropic', 'claude-sonnet-5-5', 'subagent')).origin, 'provider');
  assert.equal((await resolved(cwd, 'opencode-go', 'claude-opus-5-5', 'agent')).origin, 'defaults');
  assert.equal((await resolved(cwd, 'unlisted', 'claude-opus-5-5', 'agent')).origin, 'defaults');
});

test('E3/I4: an id that names no family skips the family step', async () => {
  const cwd = warmingProject({ rules: [{ provider: 'anthropic', model: 'opus', role: 'agent', interval: 2, max: 30 }, { provider: 'anthropic', role: 'agent', interval: 3, max: 30 }] });
  for (const model of ['gpt-5', 'claude', 'claude-3-5-sonnet-20241022', 'opus-5', 'Claude-opus-5', undefined]) {
    assert.equal((await resolved(cwd, 'anthropic', model, 'agent')).origin, 'provider', String(model));
  }
});

test('E1/E2: a rule with enabled: false turns warming off even where the defaults enable it', async () => {
  const cwd = warmingProject({ defaults: { subagent: { interval: 4, max: 30 } }, rules: [{ provider: 'opencode-go', model: 'm', role: 'subagent', enabled: false }] });
  assert.deepEqual(await resolved(cwd, 'opencode-go', 'm', 'subagent'), { warming: 'off', origin: 'model', warnings: [] });
  assert.deepEqual((await resolved(cwd, 'opencode-go', 'other', 'subagent')).warming, { interval: 4, max: 30 });
});

test('E15/E8: the resolver reads the files again at every call, and the local file replaces the whole entry', async () => {
  const cwd = warmingProject();
  assert.deepEqual((await resolved(cwd, 'x', 'y', 'agent')).warming, { interval: 4, max: 30 });
  fs.writeFileSync(path.join(cwd, '.sai/settings.local.jsonc'), '{ "warming": { "defaults": { "agent": false, "subagent": false }, "rules": [] } }');
  assert.equal((await resolved(cwd, 'x', 'y', 'agent')).warming, 'off');
  assert.equal((await resolved(cwd, 'anthropic', 'haiku', 'subagent')).warming, 'off');
  fs.writeFileSync(path.join(cwd, '.sai/settings.local.jsonc'), '{ "warming": { "claude": { "defaults": { "agent": { "interval": 1, "max": 5 } } } } }');
  assert.deepEqual((await resolved(cwd, 'x', 'y', 'agent', 'claude')).warming, { interval: 1, max: 5 });
  assert.deepEqual(await resolved(cwd, 'x', 'y', 'agent', 'opencode'), { warming: 'off', origin: 'none', warnings: [] }, 'an unnamed harness reads off');
  fs.rmSync(path.join(cwd, '.sai/settings.local.jsonc'));
  assert.deepEqual((await resolved(cwd, 'anthropic', 'haiku', 'subagent')).warming, { interval: 4, max: 20 });
});

test('I3: an invalid warming value drops the key with a warning, so nothing warms', async () => {
  const invalid = [
    'text', { defaults: { agent: { interval: 0, max: 5 } } }, { defaults: { agent: { interval: 5, max: 2 } } }, { defaults: { manager: false } },
    { rules: {} }, { rules: [{ provider: 'p', role: 'agent' }] }, { rules: [{ provider: 'p', role: 'boss', interval: 1, max: 2 }] },
    { rules: [{ provider: '', role: 'agent', interval: 1, max: 2 }] }, { rules: [{ provider: 'p', role: 'agent', enabled: false, interval: 1, max: 2 }] },
    { rules: [{ provider: 'p', role: 'agent', interval: 1, max: 2, extra: 1 }] }, { surprise: true },
    { claude: false }, { claude: { defaults: { agent: { interval: 0, max: 5 } } } }, { opencode: { rules: [{ provider: 'p', role: 'agent' }] } },
    { claude: { defaults: { agent: { interval: 1, max: 2 } }, extra: 1 } },
  ];
  for (const value of invalid) {
    const result = await resolved(warmingProject(value), 'p', 'm', 'agent');
    assert.equal(result.warming, 'off', JSON.stringify(value));
    assert.match(result.warnings.join('\n'), /Setting warming in \.sai\/settings\.jsonc/, JSON.stringify(value));
  }
});

test('I4: the warming subcommand prints the effective values as JSON and rejects bad arguments', () => {
  const cwd = warmingProject();
  const run = (...args) => spawnSync(process.execPath, [path.join(root, 'sai/tools/project-settings.js'), 'warming', ...args, '--json', '--cwd', cwd], { encoding: 'utf8' });
  const ok = run('--provider', 'anthropic', '--model', 'haiku', '--role', 'subagent', '--harness', 'claude');
  assert.equal(ok.status, 0);
  assert.deepEqual(JSON.parse(ok.stdout), { warming: { interval: 4, max: 20 }, origin: 'model', warnings: [] });
  assert.deepEqual(JSON.parse(run('--provider', 'x', '--role', 'subagent', '--harness', 'opencode').stdout).warming, 'off');
  for (const args of [['--role', 'agent', '--harness', 'claude'], ['--provider', 'p', '--role', 'boss', '--harness', 'claude'], ['--provider', 'p', '--role', 'agent'], ['--provider', 'p', '--role', 'agent', '--harness', 'boss'], ['--provider', 'p', '--role', 'agent', '--harness', 'claude', '--wat', '1']]) {
    const bad = run(...args);
    assert.equal(bad.status, 2, args.join(' '));
    assert.equal(JSON.parse(bad.stdout).status, 'error');
  }
});

test('I3: the settings writer validates and saves a warming entry through the catalogue', async () => {
  const writer = require('../bin/project-settings-writer');
  const cwd = project({ '.sai/settings.jsonc': '{\n  // keep me\n  "explore": { "chatPublicLanguage": "English" }\n}\n' });
  assert.equal(writer.saveSettings(cwd, { warming: { defaults: { agent: { interval: 4, max: 30 } } } }).ok, true);
  const text = fs.readFileSync(path.join(cwd, '.sai/settings.jsonc'), 'utf8');
  assert.match(text, /\/\/ keep me/);
  assert.deepEqual((await resolved(cwd, 'x', 'y', 'agent')).warming, { interval: 4, max: 30 });
  assert.equal(writer.saveSettings(cwd, { warming: { claude: { defaults: { agent: { interval: 1, max: 5 } } }, defaults: { agent: { interval: 4, max: 30 } } } }).ok, true);
  assert.deepEqual((await resolved(cwd, 'x', 'y', 'agent', 'claude')).warming, { interval: 1, max: 5 });
  assert.deepEqual((await resolved(cwd, 'x', 'y', 'agent', 'opencode')).warming, { interval: 4, max: 30 });
  const refused = writer.saveSettings(cwd, { warming: { defaults: { agent: { interval: -1, max: 30 } } } });
  assert.equal(refused.ok, false);
  assert.match(refused.error, /warming/);
  const refusedBlock = writer.saveSettings(cwd, { warming: { opencode: { defaults: { agent: { interval: -1, max: 30 } } } } });
  assert.equal(refusedBlock.ok, false);
  assert.match(refusedBlock.error, /opencode/);
});

test('I3: experimental.changeTelemetry is a boolean that reads as absent until set, and a non-boolean is dropped with a warning', () => {
  assert.deepEqual(settings.get('experimental.changeTelemetry', { cwd: project() }), { value: null, source: 'absent', warnings: [] });
  const enabled = project({ '.sai/settings.jsonc': '{ "experimental": { "changeTelemetry": true } }' });
  assert.deepEqual(settings.get('experimental.changeTelemetry', { cwd: enabled }), { value: true, source: 'setting', warnings: [] });
  const local = project({ '.sai/settings.jsonc': '{ "experimental": { "changeTelemetry": true } }', '.sai/settings.local.jsonc': '{ "experimental": { "changeTelemetry": false } }' });
  assert.equal(settings.get('experimental.changeTelemetry', { cwd: local }).value, false);
  const invalid = settings.get('experimental.changeTelemetry', { cwd: project({ '.sai/settings.jsonc': '{ "experimental": { "changeTelemetry": "yes" } }' }) });
  assert.equal(invalid.value, null);
  assert.match(invalid.warnings.join('\n'), /Setting experimental\.changeTelemetry in \.sai\/settings\.jsonc must be true or false/);
  assert.deepEqual({ ...settings.CATALOGUE['experimental.changeTelemetry'], validate: undefined }, { validate: undefined, label: 'Telemetry', absent: 'off' });
});

// Publication consent is shared: a granting value counts from either file, the local file wins key by key, and no read warns.
test('a granting value of the two publication keys counts from the shared file, the local file wins key by key, and no read reports a consent warning', () => {
  const both = (base, local) => project({ '.sai/settings.jsonc': base, ...(local ? { '.sai/settings.local.jsonc': local } : {}) });
  const cases = [
    ['publication.autoApprove', '{ "publication": { "autoApprove": true } }', '{ "publication": { "autoApprove": false } }', '{ "publication": { "autoApprove": false } }', '{ "publication": { "autoApprove": true } }', true, false],
    ['pr.publishAfterRun', '{ "pr": { "publishAfterRun": "yes" } }', '{ "pr": { "publishAfterRun": "no" } }', '{ "pr": { "publishAfterRun": "no" } }', '{ "pr": { "publishAfterRun": "yes" } }', 'yes', 'no'],
  ];
  for (const [id, grant, deny, baseDeny, localGrant, granted, denied] of cases) {
    const shared = settings.get(id, { cwd: both(grant) });
    assert.equal(shared.value, granted, id);
    assert.deepEqual(shared.warnings, [], id);
    assert.equal(settings.get(id, { cwd: both(grant, deny) }).value, denied, id);
    const overGrant = settings.get(id, { cwd: both(baseDeny, localGrant) });
    assert.equal(overGrant.value, granted, id);
    assert.deepEqual(overGrant.warnings, [], id);
  }
  const shared = both('{ "publication": { "autoApprove": true } }');
  assert.equal(settings.autoApprove({ cwd: shared }), true);
  assert.equal(Object.hasOwn(settings.readSettings({ cwd: shared }), 'consentWarnings'), false);
  assert.equal(settings.autoApprove({ cwd: both('{ "publication": { "autoApprove": true } }', '{ "publication": { "autoApprove": false } }') }), false);
});

test('E11 E13: publication.autoApprove is a boolean that reads as false until set, and a non-boolean reads as false with a warning', () => {
  const file = (text, local) => project({ '.sai/settings.jsonc': text, ...(local ? { '.sai/settings.local.jsonc': local } : {}) });
  const flag = cwd => settings.autoApprove({ cwd });
  assert.deepEqual(settings.get('publication.autoApprove', { cwd: project() }), { value: null, source: 'absent', warnings: [] });
  assert.equal(flag(project()), false);
  assert.equal(flag(file('{ "publication": { "autoApprove": true } }')), true);
  assert.equal(flag(file('{ "publication": { "autoApprove": false } }')), false);
  assert.equal(flag(file('{ "publication": { "autoApprove": "ask" } }')), false);
  assert.equal(flag(file('{ "publication": { "autoApprove": true } }', '{ "publication": { "autoApprove": false } }')), false);
  for (const value of ['"yes"', '1', '"true"', 'null']) {
    const invalid = settings.get('publication.autoApprove', { cwd: file(`{ "publication": { "autoApprove": ${value} } }`) });
    assert.equal(invalid.value, null, value);
    assert.match(invalid.warnings.join('\n'), /Setting publication\.autoApprove in \.sai\/settings\.jsonc must be true or false; it reads as false/, value);
    assert.equal(flag(file(`{ "publication": { "autoApprove": ${value} } }`)), false, value);
  }
  assert.deepEqual({ ...settings.CATALOGUE['publication.autoApprove'], validate: undefined, fallback: undefined }, { validate: undefined, fallback: undefined, label: 'Publish without human review of the PR message', absent: 'off' });
});

test('I4 E3: pr.publishAfterRun reads yes or no, leaves ask, an absent key and an invalid value as the question, and is no destination field', () => {
  const file = value => project({ '.sai/settings.jsonc': `{ "pr": { "publishAfterRun": ${value}, "provider": "github" } }` });
  const get = value => settings.get('pr.publishAfterRun', { cwd: file(value) });
  assert.deepEqual(settings.get('pr.publishAfterRun', { cwd: project() }), { value: null, source: 'absent', warnings: [] });
  assert.deepEqual([get('"yes"').value, get('"no"').value, get('"YES"').value, get('" No "').value], ['yes', 'no', 'yes', 'no']);
  assert.deepEqual(get('"ask"'), { value: null, source: 'absent', warnings: [] });
  for (const value of ['"maybe"', 'true', '1', '""']) {
    const result = get(value);
    assert.equal(result.value, null, value);
    assert.deepEqual(result.warnings, ['Setting pr.publishAfterRun in .sai/settings.jsonc must be yes, no, or ask; its question stays normal.'], value);
  }
  // The key is not a destination field: `/to-pr` still reads only its own keys, and the Backlog and PR screen lists it as a row.
  assert.deepEqual(settings.readPr({ cwd: file('"yes"'), providerIds: ['github'] }).config, { provider: 'github' });
  assert.equal(settings.CATALOGUE['pr.publishAfterRun'].label, 'Auto-publish PR/MR');
  const local = project({ '.sai/settings.jsonc': '{ "pr": { "publishAfterRun": "yes" } }', '.sai/settings.local.jsonc': '{ "pr": { "publishAfterRun": "no" } }' });
  assert.equal(settings.get('pr.publishAfterRun', { cwd: local }).value, 'no');
  const row = fs.readFileSync(path.join(__dirname, '../docs/project-settings.md'), 'utf8').split('\n').find(line => line.startsWith('| `pr.publishAfterRun`'));
  assert.match(row, /`ask`, `yes`, or `no`/);
});

test('archive.pushAfterRun reads yes or no, leaves ask, an absent key and an invalid value as the question, and is no destination field', () => {
  const file = value => project({ '.sai/settings.jsonc': `{ "archive": { "pushAfterRun": ${value} }, "pr": { "provider": "github" } }` });
  const get = value => settings.get('archive.pushAfterRun', { cwd: file(value) });
  assert.deepEqual(settings.get('archive.pushAfterRun', { cwd: project() }), { value: null, source: 'absent', warnings: [] });
  assert.deepEqual([get('"yes"').value, get('"no"').value, get('"YES"').value, get('" No "').value], ['yes', 'no', 'yes', 'no']);
  assert.deepEqual(get('"ask"'), { value: null, source: 'absent', warnings: [] });
  for (const value of ['"maybe"', 'true', '1', '""']) {
    const result = get(value);
    assert.equal(result.value, null, value);
    assert.deepEqual(result.warnings, ['Setting archive.pushAfterRun in .sai/settings.jsonc must be yes, no, or ask; its question stays normal.'], value);
  }
  assert.equal(settings.CATALOGUE['archive.pushAfterRun'].label, 'Push after archiving');
  const local = project({ '.sai/settings.jsonc': '{ "archive": { "pushAfterRun": "yes" } }', '.sai/settings.local.jsonc': '{ "archive": { "pushAfterRun": "no" } }' });
  assert.equal(settings.get('archive.pushAfterRun', { cwd: local }).value, 'no');
  assert.deepEqual(settings.readPr({ cwd: file('"yes"'), providerIds: ['github'] }).config, { provider: 'github' });
  const row = fs.readFileSync(path.join(__dirname, '../docs/project-settings.md'), 'utf8').split('\n').find(line => line.startsWith('| `archive.pushAfterRun`'));
  assert.match(row, /`ask`, `yes`, or `no`/);
});

test('pr.language: a language name, normalized like the explore languages, none invalid, and never a destination field of readPr', () => {
  const cwd = project({ '.sai/settings.jsonc': '{"pr":{"language":" eNGLISH ","provider":"github"}}' });
  assert.deepEqual(settings.get('pr.language', { cwd }), { value: 'English', source: 'setting', warnings: [] });
  assert.equal(settings.get('pr.language', { cwd: project({ '.sai/settings.jsonc': '{"pr":{"language":" Español "}}' }) }).value, 'Español');
  assert.equal(settings.get('pr.language', { cwd: project() }).value, null);
  for (const bad of ['"none"', '""', '3']) {
    const result = settings.get('pr.language', { cwd: project({ '.sai/settings.jsonc': `{"pr":{"language":${bad}}}` }) });
    assert.equal(result.value, null, bad);
    assert.match(result.warnings.join('\n'), /pr\.language/, bad);
  }
  assert.match(settings.get('pr.language', { cwd: project({ '.sai/settings.jsonc': '{"pr":{"language":"NONE"}}' }) }).warnings.join('\n'), /not none/);
  assert.deepEqual(settings.get('pr.language', { cwd: project({ '.sai/settings.jsonc': '{"pr":{"language":"none"}}' }) }).warnings,
    ['Setting pr.language in .sai/settings.jsonc must name a language, not none; the draft falls back to English.']);
  assert.deepEqual(settings.get('explore.chatPublicLanguage', { cwd: project({ '.sai/settings.jsonc': '{"explore":{"chatPublicLanguage":"none"}}' }) }).warnings,
    ['Setting explore.chatPublicLanguage in .sai/settings.jsonc must name a language, not none; its question stays normal.']);
  assert.deepEqual(settings.readPr({ cwd, providerIds }).config, { provider: 'github' });
  assert.equal(settings.CATALOGUE['pr.language'].label, 'PR/MR language');
});

test('E1/E9: the expert agent keys store ask as a real value, normalize it, and drop an invalid value with a warning', () => {
  assert.deepEqual(settings.get('expert.explore', { cwd: project() }), { value: null, source: 'absent', warnings: [] });
  const stored = project({ '.sai/settings.jsonc': '{"expert":{"explore":" ASK ","plan":"Auto","build":"no"}}' });
  assert.deepEqual(settings.get('expert.explore', { cwd: stored }), { value: 'ask', source: 'setting', warnings: [] });
  assert.deepEqual(settings.get('expert.plan', { cwd: stored }), { value: 'auto', source: 'setting', warnings: [] });
  assert.deepEqual(settings.get('expert.build', { cwd: stored }), { value: 'no', source: 'setting', warnings: [] });
  const localAsk = project({
    '.sai/settings.jsonc': '{"expert":{"explore":"auto"}}',
    '.sai/settings.local.jsonc': '{"expert":{"explore":"ask"}}',
  });
  assert.deepEqual(settings.get('expert.explore', { cwd: localAsk }), { value: 'ask', source: 'setting', warnings: [] });
  const invalid = settings.get('expert.explore', { cwd: project({ '.sai/settings.jsonc': '{"expert":{"explore":"sometimes"}}' }) });
  assert.equal(invalid.value, null);
  assert.deepEqual(invalid.warnings,
    ['Setting expert.explore in .sai/settings.jsonc must be no, auto, or ask; the command behaves as if the key were absent.']);
  assert.deepEqual(settings.get('expert.plan', { cwd: project({ '.sai/settings.jsonc': '{"expert":{"plan":3}}' }) }).warnings,
    ['Setting expert.plan in .sai/settings.jsonc must be no, auto, or ask; the command behaves as if the key were absent.']);
});
