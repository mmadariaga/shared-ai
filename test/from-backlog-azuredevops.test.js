'use strict';

const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { resolve } = require('../sai/tools/from-backlog');
const azure = require('../sai/tools/from-backlog-azuredevops');
const registry = require('../skills/universal/from-backlog/providers/registry.json');
const { loadInstallManifest, expandInstallManifest } = require('../bin/install-manifest');
const { translate } = require('../bin/capabilities');
const link = 'https://dev.azure.com/team/My%20Project/_workitems/edit/42';
let reference;
before(async () => { reference = await resolve(link, registry); });
const html = '<p>Exact ñ &amp; text</p><ul><li><a href="https://example.test">Link</a></li></ul>';

function mock(state = {}) {
  state.calls = [];
  return { run(command, args) {
    state.calls.push([command, args]);
    if (command === 'git') return state.remotes || '';
    assert.equal(command, 'az');
    assert.ok(!args.includes('login') && !args.includes('install') && !args.includes('update'));
    if (args.includes('configure')) { assert.ok(args.includes('--list')); return state.defaults || ''; }
    if (state.failure) throw new Error(state.failure);
    assert.equal(args[args.indexOf('--organization') + 1], 'https://dev.azure.com/team');
    assert.equal(args[args.indexOf('--detect') + 1], 'false');
    assert.equal(args[args.indexOf('--output') + 1], 'json');
    if (args[0] === 'boards') return JSON.stringify({ id: 42, fields: { 'System.TeamProject': state.project || 'My Project', 'System.Title': 'Custom item', 'System.State': 'Custom closed', 'System.WorkItemType': 'Custom type', 'System.Description': state.empty ? '' : state.description ?? html }, ...(state.multiline ? { multilineFieldsFormat: state.multiline } : {}) });
    assert.deepEqual(args.slice(0, 8), ['devops', 'invoke', '--organization', 'https://dev.azure.com/team', '--area', 'wit', '--resource', 'comments']);
    assert.ok(args.includes('project=My Project') && args.includes('workItemId=42') && args.includes('$top=100'));
    assert.equal(args[args.indexOf('--http-method') + 1], 'GET');
    assert.equal(args[args.indexOf('--api-version') + 1], '7.1-preview');
    const second = args.includes('continuationToken=next');
    if (state.commentsFailure || second && state.pageFailure) throw new Error('permission denied');
    const comments = state.noComments ? [] : [{ id: second && !state.duplicate ? 2 : 1, workItemId: 42, text: html, createdBy: second ? null : { displayName: 'Author' }, format: 'html' }];
    return JSON.stringify({ count: comments.length, totalCount: state.noComments ? 0 : state.total ?? 2, comments, continuationToken: state.noComments || second && !state.repeat ? null : 'next', ...state.page });
  } };
}

test('Services references claim their hosts without breaking GitHub or self-hosted GitLab', async () => {
  for (const value of [link, 'https://team.visualstudio.com/My%20Project/_workitems/edit/42', 'https://team.visualstudio.com/DefaultCollection/My%20Project/_workitems/edit/42?x=1#comment']) {
    assert.equal((await resolve(value, registry)).url, link);
    assert.equal((await resolve(value, registry)).provider, 'azuredevops');
  }
  assert.equal((await resolve('/owner/repo/issues/42', registry)).provider, 'github');
  assert.equal((await resolve('https://github.com/owner/repo/issues/42', registry)).provider, 'github');
  const io = { run(command) { assert.equal(command, 'glab'); return JSON.stringify({ id: 1, path_with_namespace: 'group/repo', archived: false, visibility: 'private', issues_enabled: true, web_url: 'https://private.example/group/repo' }); } };
  assert.equal((await resolve('https://private.example/group/repo/-/issues/42', registry, io)).provider, 'gitlab');
  for (const value of ['http://dev.azure.com/team/project/_workitems/edit/42', 'https://user@dev.azure.com/team/project/_workitems/edit/42', 'https://dev.azure.com:8443/team/project/_workitems/edit/42', 'https://dev.azure.com/team/project/_workitems/edit/0', 'https://dev.azure.com/team/project/_workitems/edit/999999999999999999', 'https://dev.azure.com/team/project/_workitems/edit/42/extra', 'https://dev.azure.com/team/project/../project/_workitems/edit/42', 'https://dev.azure.com/team/p%2fq/_workitems/edit/42']) await assert.rejects(async () => await resolve(value, registry));
  assert.equal(azure.classify('https://server.test/collection/project/_workitems/edit/42'), null);
  for (const value of ['https://dev.azure.com/team/p%ZZ/_workitems/edit/42', 'https://dev.azure.com/team/p%0A/_workitems/edit/42']) await assert.rejects(async () => await resolve(value, registry), error => error.reason === 'invalid-reference');
});

test('isolated ID uses only existing unambiguous organization context', async () => {
  assert.equal((await resolve('42', registry, mock())).status, 'needs_input');
  const defaults = 'organization = https://dev.azure.com/team\nproject = My Project';
  assert.equal((await resolve('42', registry, mock({ defaults }))).organization, reference.organization);
  for (const remote of ['https://user@dev.azure.com/team/My%20Project/_git/repo', 'git@ssh.dev.azure.com:v3/team/My%20Project/repo', 'https://team.visualstudio.com/My%20Project/_git/repo']) {
    assert.equal((await resolve('42', registry, mock({ remotes: `origin ${remote} (fetch)\norigin ${remote} (push)` }))).project, 'My Project');
  }
  assert.equal((await resolve('42', registry, mock({ defaults, remotes: 'other https://dev.azure.com/other/project/_git/repo (fetch)' }))).status, 'needs_input');
  const selected = await resolve('42', registry, mock({ defaults: 'organization = https://dev.azure.com/team' }));
  assert.equal(selected.project, undefined);
  assert.equal((await azure.read(selected, mock())).item.project, 'My Project');
});

test('custom type, state, rich content and all comment pages preserve project identity', async () => {
  const state = {}, result = await azure.read(reference, mock(state));
  assert.equal(result.status, 'complete');
  assert.equal(result.item.type, 'Custom type');
  assert.equal(result.item.state, 'Custom closed');
  assert.equal(result.item.description, html);
  assert.equal(result.item.description_format, 'html');
  assert.equal(result.item.repository, undefined);
  assert.equal(result.comments.length, 2);
  assert.equal(result.comments[0].body, html);
  assert.equal(result.comments[1].author, null);
  assert.equal(state.calls.length, 3);
  assert.equal((await azure.read(reference, mock({ noComments: true, empty: true }))).item.description_missing, true);
});

test('partial, repeated, malformed and changing comments never report complete', async () => {
  for (const state of [{ commentsFailure: true }, { pageFailure: true }, { repeat: true }, { duplicate: true }, { total: 3 }, { page: { count: 9 } }, { page: { continuationToken: {} } }, { page: { comments: null } }]) {
    const result = await azure.read(reference, mock(state));
    assert.equal(result.status, 'incomplete', JSON.stringify(state));
    assert.equal(result.item.description, html);
  }
  assert.equal((await azure.read(reference, mock({ pageFailure: true }))).comments.length, 1);
  assert.equal((await azure.read(reference, mock({ project: 'Wrong' }))).status, 'error');
});

test('missing tool, extension, authentication and access failures remain distinct', async () => {
  for (const [failure, reason] of [['spawn az ENOENT', 'tool-unavailable'], ['extension not installed; az extension add', 'extension-unavailable'], ['Run az devops login to setup credentials', 'authentication-failed'], ['does not exist, or you do not have permissions', 'inaccessible-item']]) {
    const result = await azure.read(reference, mock({ failure }));
    assert.equal(result.status, 'error');
    assert.equal(result.reason, reason);
  }
});

test('both harnesses project the adapter and provider without write or direct az grants', () => {
  const root = path.resolve(__dirname, '..'), manifest = loadInstallManifest(root);
  for (const harness of ['claude', 'opencode']) {
    const destinationRoot = Object.fromEntries(['root', 'sai', 'commands', 'skills', 'agents', 'config'].map(key => [key, path.join(os.tmpdir(), 'azure-projection', key)]));
    const projections = expandInstallManifest(manifest, { harness, repoRoot: root, destinationRoot });
    for (const suffix of ['sai/tools/from-backlog-azuredevops.js', 'skills/from-backlog/providers/azuredevops.md', 'skills/from-backlog/providers/registry.json']) assert.ok(projections.some(item => item.destinationPath.endsWith(path.join(...suffix.split('/')))), `${harness}: ${suffix}`);
    const profile = translate(manifest.capabilities, 'from-backlog-command', harness).profile;
    assert.equal(profile.write, 'temp');
    assert.deepEqual(profile.shell, ['node {sai}/tools/from-backlog.js *', 'node {sai}/tools/subagent-reports.js open *']);
  }
});

test('Windows Azure execution bypasses shell syntax and disables automatic extension installation', () => {
  const script = `
    const assert=require('node:assert/strict');
    const path=require('node:path');
    const fs=require('node:fs');
    const child=require('node:child_process');
    Object.defineProperty(process,'platform',{value:'win32'});
    const malicious="project=a&whoami|echo%NAME%\\\"'";
    const calls=[];
    require(${JSON.stringify(path.join(__dirname, 'helpers', 'spawn-stub.js'))}).stub(child,(command,args,options)=>{
      calls.push({command,args,options});
      if(command==='where.exe')return {stdout:'C:\\\\cli\\\\wbin\\\\az\\r\\nC:\\\\cli\\\\wbin\\\\az.cmd\\r\\n',status:0};
      assert.equal(command,path.resolve(path.dirname('C:\\\\cli\\\\wbin\\\\az.cmd'),'..','python.exe'));
      assert.deepEqual(args,['-X','utf8','-IBm','azure.cli','devops','invoke',malicious]);
      assert.equal(options.shell,false);
      assert.equal(options.env.AZURE_EXTENSION_USE_DYNAMIC_INSTALL,'no');
      return {stdout:'{}',status:0};
    });
    const tool=require('./sai/tools/from-backlog');
    fs.existsSync=()=>true;
    fs.readFileSync=()=>'-IBm azure.cli';
    tool.run('az',['devops','invoke',malicious]).then(()=>assert.equal(calls.length,2)).catch(error=>{console.error(error);process.exitCode=1});
  `;
  const result = spawnSync(process.execPath, ['-e', script], { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('azure-cli-utf8-read E2 E3 I1: UTF-8 mode reaches only the Azure CLI that run() starts through the MSI launcher', () => {
  const script = `
    const assert=require('node:assert/strict');
    const fs=require('node:fs');
    const child=require('node:child_process');
    const calls=[];
    let located='';
    require(${JSON.stringify(path.join(__dirname, 'helpers', 'spawn-stub.js'))}).stub(child,(command,args,options)=>{
      calls.push({command,args});
      if(command==='where.exe')return {stdout:located,status:0};
      if(args.includes('show'))return {stdout:JSON.stringify({name:'azure-devops',path:'C:\\\\\\\\extension'}),status:0};
      return {stdout:'{}',status:0};
    });
    const tool=require('./sai/tools/from-backlog');
    fs.existsSync=()=>true;fs.statSync=()=>({isDirectory:()=>true});
    let launcherText='-IBm azure.cli';
    fs.readFileSync=()=>launcherText;
    (async()=>{
      Object.defineProperty(process,'platform',{value:'win32'});
      // MSI launcher: every run() call carries -X utf8; the SDK interpreter keeps its bare -IBc start.
      located='C:\\\\cli\\\\wbin\\\\az.cmd\\r\\n';
      await tool.run('az',['boards','work-item','show']);
      await tool.runAzureSdk(JSON.stringify({client:'wit',method:'GET'}));
      const cli=calls.filter(c=>c.command!=='where.exe'&&c.args[0]!=='-IBc');
      assert.equal(cli.length,2);
      for(const c of cli)assert.deepEqual(c.args.slice(0,4),['-X','utf8','-IBm','azure.cli']);
      const sdk=calls.filter(c=>c.args[0]==='-IBc');
      assert.equal(sdk.length,1);
      assert.ok(!sdk[0].args.includes('utf8'));
      // A direct executable launcher keeps its invocation without -X utf8.
      tool.resetAzureMemory();calls.length=0;
      located='C:\\\\cli\\\\az.exe\\r\\n';
      await tool.run('az',['devops','configure','--list']);
      assert.deepEqual(calls.at(-1),{command:'C:\\\\cli\\\\az.exe',args:['devops','configure','--list']});
      // A .cmd launcher that is not the standard MSI installation is rejected as before.
      tool.resetAzureMemory();
      located='C:\\\\cli\\\\wbin\\\\az.cmd\\r\\n';launcherText='@echo off';
      await assert.rejects(()=>tool.run('az',['devops','invoke']),error=>error.reason==='tool-unavailable');
      // The non-Windows az keeps its invocation without -X utf8.
      tool.resetAzureMemory();calls.length=0;
      Object.defineProperty(process,'platform',{value:'linux'});
      await tool.run('az',['devops','invoke']);
      assert.deepEqual(calls,[{command:'az',args:['devops','invoke']}]);
    })().catch(error=>{console.error(error);process.exitCode=1});
  `;
  const result = spawnSync(process.execPath, ['-e', script], { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('E9 I1 I3: a Markdown work item imports as Markdown with its description entity-decoded, an HTML one as before', async () => {
  const stored = '## Goal\n\nSay &quot;hi&quot; &#128640;\n\n```\n&lt;b&gt; &amp; x\n```';
  for (const multiline of [{ 'System.Description': 'markdown' }, { 'System.Description': 'Markdown' }]) {
    const result = await azure.read(reference, mock({ description: stored, multiline }));
    assert.equal(result.item.description_format, 'markdown');
    assert.equal(result.item.description, '## Goal\n\nSay "hi" \u{1F680}\n\n```\n<b> & x\n```');
    assert.equal(result.item.description_missing, false);
  }
  for (const multiline of [{}, { 'System.Description': 'html' }]) {
    // An HTML work item keeps its stored text even when it reads like Markdown.
    const result = await azure.read(reference, mock({ description: stored, multiline }));
    assert.equal(result.item.description_format, 'html');
    assert.equal(result.item.description, stored);
  }
});
test('E9 E10: without the multilineFieldsFormat key the deterministic detector decides and doubt means Markdown', async () => {
  const format = async description => (await azure.read(reference, mock({ description }))).item.description_format;
  assert.equal(await format(html), 'html');
  assert.equal(await format('<h2>Goal</h2><p>text</p>'), 'html');
  assert.equal(await format('## Goal\n\ntext'), 'markdown');
  assert.equal(await format('plain text'), 'markdown');
  assert.equal(await format('Use `<p>` and <br> in `<div>` text'), 'html');
  assert.equal(await format('Use `<p>` and `<div>` here'), 'markdown');
  assert.equal(await format('```html\n<p>x</p>\n```\ntext'), 'markdown');
  assert.equal(await format('<p>real</p>\n```\n<div>x</div>\n```'), 'html');
});
test('E4 I4: a Markdown work item carries its slice identity as a fenced code block read after entity decoding', () => {
  const identity = require('../sai/tools/backlog-slice-identity');
  const url = n => `https://dev.azure.com/org/Project/_workitems/edit/${n}`;
  const parent = { version: 1, platform: 'azuredevops', role: 'parent', parent: url(1), slices: [{ change_name: 'one', issue: url(2), depends_on: [] }] };
  const marker = identity.encodeMarkdown(parent);
  assert.match(marker, /^```\nsai-backlog-slices@1 \{.*\}\n```$/);
  assert.deepEqual(identity.decode(`Text\n\n${marker}\n`), parent);
  assert.deepEqual(identity.decode(`Text\r\n\r\n${marker.replace(/\n/g, '\r\n').replace(/"/g, '&quot;')}`), parent);
  assert.deepEqual(identity.decode(`\`\`\`\`\n${marker}\n\`\`\`\`\n`), parent);
  assert.equal(identity.decode('```\nplain code\n```'), null);
  assert.throws(() => identity.decode(`${marker}\n\n${marker}`), /Ambiguous/);
  assert.deepEqual(identity.decode(identity.encodeHtml(parent)), parent);
  assert.deepEqual(identity.decode(identity.encode(parent)), parent);
  assert.equal(identity.fenced('a ```` b\n```'), '`````\na ```` b\n```\n`````');
});

// Repro Steps of a Bug (import-azure-bug-repro-steps): each field keeps its content under its own title.
function bugIo(fields, multiline) {
  return { run(command, args) {
    if (command === 'git') return '';
    if (args[0] === 'boards') return JSON.stringify({ id: 42, fields: { 'System.TeamProject': 'My Project', 'System.Title': 'Bug item', 'System.State': 'Active', 'System.WorkItemType': 'Bug', ...fields }, ...(multiline ? { multilineFieldsFormat: multiline } : {}) });
    return JSON.stringify({ count: 0, totalCount: 0, comments: [], continuationToken: null });
  } };
}
const desc = 'System.Description';
const steps = 'Microsoft.VSTS.TCM.ReproSteps';

test('E1 E2: a Bug imports both fields under their titles, Description first', async () => {
  const both = await azure.read(reference, bugIo({ [desc]: '<p>Desc text</p>', [steps]: '<p>Step one</p>' }, { [desc]: 'html', [steps]: 'html' }));
  assert.equal(both.item.description, '## Description\n\nDesc text\n\n## Repro Steps\n\nStep one');
  assert.equal(both.item.description_format, 'markdown');
  assert.equal(both.item.description_missing, false);
  assert.deepEqual(both.item.description_field, { text: '<p>Desc text</p>', format: 'html' });
  const only = await azure.read(reference, bugIo({ [steps]: 'Step **one**' }, { [steps]: 'markdown' }));
  assert.equal(only.item.description, '## Repro Steps\n\nStep **one**');
  assert.equal(only.item.description_missing, false);
});

test('E3 E4: a Bug with Description only keeps today\'s text; neither field reports a missing description', async () => {
  const described = await azure.read(reference, bugIo({ [desc]: '<p>Only desc</p>', [steps]: '<div><br></div>' }, { [desc]: 'html', [steps]: 'html' }));
  assert.equal(described.item.description, '<p>Only desc</p>');
  assert.equal(described.item.description_format, 'html');
  assert.equal(described.item.description_missing, false);
  assert.equal(described.item.description_field, undefined);
  const neither = await azure.read(reference, bugIo({ [desc]: '', [steps]: '<div><br></div>' }, { [desc]: 'html', [steps]: 'html' }));
  assert.equal(neither.item.description, '');
  assert.equal(neither.item.description_missing, true);
});

test('E5: HTML Repro Steps keep images and links; Markdown Description keeps its text', async () => {
  const mixed = await azure.read(reference, bugIo({ [desc]: 'Plain **desc**', [steps]: '<p>See <a href="https://example.test/x">the page</a></p><img src="https://example.test/i.png" alt="shot">' }, { [desc]: 'markdown', [steps]: 'html' }));
  assert.match(mixed.item.description, /^## Description\n\nPlain \*\*desc\*\*\n\n## Repro Steps\n\n/);
  assert.match(mixed.item.description, /\[the page\]\(https:\/\/example\.test\/x\)/);
  assert.match(mixed.item.description, /!\[shot\]\(https:\/\/example\.test\/i\.png\)/);
});

test('E7 E8: other types ignore Repro Steps; a non-text Repro Steps of a Bug fails the read', async () => {
  const task = { run(command, args) {
    if (command === 'git') return '';
    if (args[0] === 'boards') return JSON.stringify({ id: 42, fields: { 'System.TeamProject': 'My Project', 'System.Title': 'Task', 'System.State': 'Active', 'System.WorkItemType': 'Task', [desc]: '<p>Desc</p>', [steps]: '<p>Ignored</p>' }, multilineFieldsFormat: { [desc]: 'html' } });
    return JSON.stringify({ count: 0, totalCount: 0, comments: [], continuationToken: null });
  } };
  const other = await azure.read(reference, task);
  assert.equal(other.item.description, '<p>Desc</p>');
  assert.equal(other.item.description_field, undefined);
  const bad = await azure.read(reference, bugIo({ [steps]: { nope: true } }));
  assert.equal(bad.status, 'error');
});

test('E4: empty markup in both fields delivers an empty description in either format', async () => {
  for (const format of ['html', 'markdown']) {
    for (const empty of ['<div><br></div>', '<p>&nbsp;</p>', '<div>&#160;&#8203;</div>', '<!-- note -->']) {
      const { item } = await azure.read(reference, bugIo({ [desc]: empty, [steps]: empty }, { [desc]: format, [steps]: format }));
      assert.deepEqual([item.description, item.description_missing, item.description_field], ['', true, undefined], format + ' ' + empty);
    }
  }
});

test('E5: HTML images and links keep their text and address whatever their attributes hold', async () => {
  const read = async text => (await azure.read(reference, bugIo({ [steps]: text }, { [steps]: 'html' }))).item.description.replace('## Repro Steps\n\n', '');
  assert.equal(await read('<img alt="it\'s a > b" src="https://example.test/i.png">'), '![it\'s a > b](https://example.test/i.png)');
  assert.equal(await read('<img src="https://example.test/a?x=1&amp;fileName=image (1).png">'), '![](https://example.test/a?x=1&fileName=image%20%281%29.png)');
  assert.equal(await read("<a title=\"a > b\" href='https://example.test/x'>one<br>two</a>"), '[one two](https://example.test/x)');
  assert.equal(await read('<a href="https://example.test/x"><img src="https://example.test/i.png" alt="shot"></a>'), '[![shot](https://example.test/i.png)](https://example.test/x)');
});

test('E5: an HTML field is converted without block tags and with a line that starts with #', async () => {
  const read = async text => (await azure.read(reference, bugIo({ [steps]: text }, { [steps]: 'html' }))).item.description;
  assert.equal(await read('<span>a &amp; b</span>'), '## Repro Steps\n\na & b');
  assert.equal(await read('<pre># npm test\nx &lt; 1</pre><p>Then <b>fail</b></p>'), '## Repro Steps\n\n# npm test\nx < 1\nThen **fail**');
});

test('I5: without multilineFieldsFormat the detector decides each field on its own', async () => {
  const { item } = await azure.read(reference, bugIo({ [desc]: 'Use **bold**', [steps]: '<p>Step <b>one</b></p>' }));
  assert.equal(item.description, '## Description\n\nUse **bold**\n\n## Repro Steps\n\nStep **one**');
  assert.deepEqual(item.description_field, { text: 'Use **bold**', format: 'markdown' });
});
