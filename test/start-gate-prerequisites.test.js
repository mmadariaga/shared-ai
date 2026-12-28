'use strict';

// The prerequisites the start gate reads (`change-document.js blockers`): every value of `Depends on:` and
// `Blocked by:`, a name through the archive and then the backlog marker of any provider, each prerequisite once.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const toolPath = path.resolve(__dirname, '..', 'sai', 'tools', 'change-document.js');
const doc = require(toolPath);
const identity = require('../sai/tools/backlog-slice-identity');

const issueUrl = (number) => `https://github.com/owner/repo/issues/${number}`;
const ORIGIN = issueUrl(10);
const GITLAB = 'https://gitlab.com/group/project';
const AZURE = 'https://dev.azure.com/org/Project/_workitems/edit';

function withChange(lines) {
  const change = ['## Change', '', '- Change name: greeting-banner', ...lines.map((line) => `- ${line}`), ''].join('\n');
  return doc.DISPATCHABLE_EXAMPLE.replace(/## Change[\s\S]*$/, change);
}

const marker = (platform, parent, slices) => ({ version: 1, platform, role: 'parent', parent, slices: slices.map(([change_name, issue]) => ({ change_name, issue, depends_on: [] })) });

/** A project root whose archive holds the given folders. */
function project(t, folders) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'start-gate-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const folder of folders) fs.mkdirSync(path.join(root, 'openspec', 'changes', 'archive', folder), { recursive: true });
  return root;
}

/** A GitHub runner over `{ number: { body, state, stateReason } }` that records each issue it reads. */
function github(issues) {
  const read = [];
  return { read, run: async (command, args, input) => {
    const { number } = JSON.parse(input).variables;
    read.push(number);
    const { body = '', state, stateReason = null } = issues[number];
    return JSON.stringify({ data: { repository: { nameWithOwner: 'owner/repo', isArchived: false, issueOrPullRequest: { __typename: 'Issue', number, url: issueUrl(number), title: 't', body, state, stateReason } } } });
  } };
}

test('every value of both lines is read: a name from the archive, then from the marker, else unknown; a URL on its issue', async (t) => {
  const cwd = project(t, ['2026-01-02-archived-slice', 'undated-slice', '2026-01-02-other-open-slice']);
  const io = github({
    10: { state: 'OPEN', body: identity.encode(marker('github', ORIGIN, [['archived-slice', issueUrl(11)], ['open-slice', issueUrl(12)]])) },
    11: { state: 'OPEN' }, 12: { state: 'OPEN' }, 13: { state: 'CLOSED', stateReason: 'NOT_PLANNED' }, 14: { state: 'CLOSED', stateReason: 'COMPLETED' },
  });
  const text = withChange([`Depends on: archived-slice, open-slice, ${issueUrl(13)}`, `Blocked by: undated-slice, ${issueUrl(14)}`, `Backlog origin: ${ORIGIN}`]);
  const blockers = await doc.readBlockers(text, io, cwd);
  assert.deepEqual(blockers.map(({ reference, state }) => [reference, state]), [
    ['undated-slice', 'unknown'], [issueUrl(14), 'closed'],
    ['archived-slice', 'closed'], ['open-slice', 'open'], [issueUrl(13), 'closed-undelivered'],
  ]);
  assert.match(blockers.find((entry) => entry.reference === 'archived-slice').reason, /2026-01-02-archived-slice/);
  assert.equal(io.read.includes(11), false, 'an archived name does not read its issue');
});

test('a prerequisite on both lines is reported once, in any form of its URL and as a name and its issue URL', async () => {
  const io = github({ 10: { state: 'OPEN', body: identity.encode(marker('github', ORIGIN, [['open-slice', issueUrl(12)]])) }, 12: { state: 'OPEN' }, 13: { state: 'OPEN' } });
  const references = async (depends, blocked) => (await doc.readBlockers(withChange([`Depends on: ${depends}`, `Blocked by: ${blocked}`, `Backlog origin: ${ORIGIN}`]), io)).map((entry) => entry.reference);
  assert.deepEqual(await references('open-slice', 'open-slice'), ['open-slice']);
  assert.deepEqual(await references(issueUrl(13), issueUrl(13).replace('owner', 'Owner')), [issueUrl(13).replace('owner', 'Owner')]);
  assert.deepEqual(await references('open-slice', issueUrl(12)), [issueUrl(12)]);
});

test('a name resolves through the marker of a GitLab origin, where a closed issue counts as delivered', async () => {
  const origin = `${GITLAB}/-/issues/1`;
  const slices = [['done-slice', `${GITLAB}/-/issues/2`], ['open-slice', `${GITLAB}/-/issues/3`]];
  const issues = { 1: { state: 'opened', description: identity.encode(marker('gitlab', origin, slices)) }, 2: { state: 'closed', description: '' }, 3: { state: 'opened', description: '' } };
  const io = { run: async (command, args) => {
    assert.equal(command, 'glab');
    if (args[0] === 'repo') return JSON.stringify({ id: 7, path_with_namespace: 'group/project', archived: false, visibility: 'private', issues_enabled: true, web_url: GITLAB });
    const iid = Number(/\/issues\/(\d+)$/.exec(args[1])[1]);
    return JSON.stringify({ id: 100 + iid, project_id: 7, iid, web_url: `${GITLAB}/-/issues/${iid}`, issue_type: 'issue', title: 't', ...issues[iid] });
  } };
  const blockers = await doc.readBlockers(withChange(['Depends on: done-slice, open-slice', `Backlog origin: ${origin}`]), io);
  assert.deepEqual(blockers.map(({ reference, state }) => [reference, state]), [['done-slice', 'closed'], ['open-slice', 'open']]);
});

test('a name resolves through the marker of an Azure DevOps origin, a Bug with Repro Steps included', async () => {
  const description = identity.encodeHtml(marker('azuredevops', `${AZURE}/1`, [['done-slice', `${AZURE}/2`]]));
  const items = {
    1: { 'System.WorkItemType': 'Bug', 'System.State': 'New', 'System.Description': description, 'Microsoft.VSTS.TCM.ReproSteps': '<div>Open it</div>' },
    2: { 'System.WorkItemType': 'Bug', 'System.State': 'Done', 'System.Description': '' },
  };
  const io = { run: async (command, args) => {
    assert.equal(command, 'az');
    if (args[0] === 'boards') {
      const id = Number(args[args.indexOf('--id') + 1]);
      return JSON.stringify({ id, fields: { 'System.TeamProject': 'Project', 'System.Title': 't', ...items[id] } });
    }
    if (args.includes('comments')) return JSON.stringify({ comments: [], count: 0, totalCount: 0 });
    return JSON.stringify({ name: 'Bug', states: [{ name: 'New', category: 'Proposed' }, { name: 'Done', category: 'Completed' }] });
  } };
  const blockers = await doc.readBlockers(withChange(['Depends on: done-slice', `Backlog origin: ${AZURE}/1`]), io);
  assert.deepEqual(blockers, [{ reference: 'done-slice', state: 'closed', reason: null }]);
});

test('the blockers and check-set commands read the archive of --cwd', (t) => {
  const cwd = project(t, ['2026-01-02-archived-slice']);
  const file = path.join(cwd, 'document.md');
  fs.writeFileSync(file, withChange(['Depends on: archived-slice', 'Blocked by: absent-slice']));
  const run = (command) => JSON.parse(spawnSync(process.execPath, [toolPath, command, '--document-file', file, '--cwd', cwd], { encoding: 'utf8' }).stdout);
  assert.deepEqual(run('blockers'), { ok: true, blockers: [
    { reference: 'absent-slice', state: 'unknown', reason: 'the document has no Backlog origin' },
    { reference: 'archived-slice', state: 'closed', reason: 'archived as 2026-01-02-archived-slice' },
  ] });
  assert.deepEqual(run('check-set').removed, [{ document: 1, name: 'archived-slice' }]);
  assert.match(fs.readFileSync(file, 'utf8'), /- Depends on: None\n/);
});
