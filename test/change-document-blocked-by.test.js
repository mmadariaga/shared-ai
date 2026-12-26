'use strict';

// The `Blocked by:` line of `## Change`: its form in the offline check, its removal of delivered blockers in
// `check-set`, the external-dependency hint, and the provider-routed state reading of one blocker.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const repoRoot = path.resolve(__dirname, '..');
const toolPath = path.join(repoRoot, 'sai', 'tools', 'change-document.js');
const doc = require(toolPath);
const { blockerState } = require(path.join(repoRoot, 'sai', 'tools', 'backlog-blocker-state.js'));

const ORIGIN = 'https://github.com/owner/repo/issues/850';
const BLOCKER_A = 'https://github.com/owner/repo/issues/17';
const BLOCKER_B = 'https://gitlab.com/group/project/-/issues/4';

test('blockers validates its arguments and never reports an invalid line as no blockers', () => {
  const run = (...args) => spawnSync(process.execPath, [toolPath, 'blockers', ...args], { encoding: 'utf8' });
  const missing = run();
  assert.equal(missing.status, 2);
  assert.doesNotMatch(missing.stderr, /at blockersCommand/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blocked-by-cli-'));
  try {
    const file = path.join(dir, 'document.md');
    fs.writeFileSync(file, withChange(['Change name: greeting-banner', 'Blocked by: #17']));
    assert.equal(JSON.parse(run('--document-file', file).stdout).ok, false);
    fs.writeFileSync(file, withChange(['Change name: greeting-banner', 'Blocked by: None']));
    assert.deepEqual(JSON.parse(run('--document-file', file).stdout), { ok: true, blockers: [] });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function withChange(lines) {
  const change = ['## Change', '', ...lines.map((line) => `- ${line}`), ''].join('\n');
  return doc.DISPATCHABLE_EXAMPLE.replace(/## Change[\s\S]*$/, change);
}

test('Blocked by accepts None and comma-separated canonical issue URLs in any provider', () => {
  const none = doc.checkDocument(withChange(['Change name: greeting-banner', 'Depends on: None', 'Blocked by: None']));
  assert.equal(none.ok, true, JSON.stringify(none.violations));
  assert.deepEqual(none.change.blocked_by, []);

  const two = doc.checkDocument(withChange(['Change name: greeting-banner', 'Depends on: None', `Blocked by: ${BLOCKER_A}, ${BLOCKER_B}`, `Backlog origin: ${ORIGIN}`]));
  assert.equal(two.dispatchable, true, JSON.stringify(two.violations));
  assert.deepEqual(two.change.blocked_by, [BLOCKER_A, BLOCKER_B]);
});

test('Blocked by refuses a short reference, a repeated issue, and the document\'s own origin', () => {
  const empty = doc.checkDocument(withChange(['Change name: greeting-banner', 'Blocked by:']));
  assert.ok(empty.violations.some((entry) => entry.problem === 'INVALID_BLOCKED_BY'));
  const short = doc.checkDocument(withChange(['Change name: greeting-banner', 'Depends on: None', 'Blocked by: #17']));
  assert.equal(short.dispatchable, false);
  assert.ok(short.violations.some((entry) => entry.problem === 'INVALID_BLOCKED_BY'));

  const repeated = doc.checkDocument(withChange(['Change name: greeting-banner', 'Depends on: None', `Blocked by: ${BLOCKER_A}, ${BLOCKER_A}`]));
  assert.ok(repeated.violations.some((entry) => entry.problem === 'DUPLICATE_BLOCKER'));

  const own = doc.checkDocument(withChange(['Change name: greeting-banner', 'Depends on: None', `Blocked by: ${ORIGIN}`, `Backlog origin: ${ORIGIN}`]));
  assert.ok(own.violations.some((entry) => entry.problem === 'BLOCKER_IS_ORIGIN'));
  const alias = doc.checkDocument(withChange(['Change name: greeting-banner', `Blocked by: ${ORIGIN.replace('owner', 'Owner')}`, `Backlog origin: ${ORIGIN}`]));
  assert.ok(alias.violations.some((entry) => entry.problem === 'BLOCKER_IS_ORIGIN'));
  const routes = doc.checkDocument(withChange(['Change name: greeting-banner', `Blocked by: ${BLOCKER_B}, ${BLOCKER_B.replace('/issues/', '/work_items/')}`]));
  assert.ok(routes.violations.some((entry) => entry.problem === 'DUPLICATE_BLOCKER'));
});

test('an unknown key still fails, and Depends on naming an outside issue points to Blocked by', () => {
  const unknown = doc.checkDocument(withChange(['Change name: greeting-banner', 'Depends on: None', 'Prerequisite: x']));
  assert.ok(unknown.violations.some((entry) => entry.problem === 'UNKNOWN_CHANGE_KEY'));
  assert.throws(() => doc.composeChangeDocument(withChange(['Change name: greeting-banner', 'Bloked by: x'])), /unknown key/);

  const dependent = withChange(['Change name: greeting-banner', 'Depends on: outside-slice', `Backlog origin: ${ORIGIN}`]);
  const states = new Map([['outside-slice', { state: 'open', reason: null }]]);
  const set = doc.checkSet([dependent], states);
  const missing = set.violations.find((entry) => entry.problem === 'MISSING_DEPENDENCY');
  assert.ok(missing, 'an external Depends on name is still a failed check');
  assert.match(missing.detail, /Blocked by:/);
});

test('check-set removes a delivered blocker from the line and keeps every other blocker', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blocked-by-'));
  try {
    const file = path.join(dir, 'document.md');
    fs.writeFileSync(file, withChange(['Change name: greeting-banner', 'Depends on: None', `Blocked by: ${BLOCKER_A}, ${BLOCKER_B}`, `Backlog origin: ${ORIGIN}`]));
    const states = path.join(dir, 'states.json');
    fs.writeFileSync(states, JSON.stringify({ [BLOCKER_A]: { state: 'closed', reason: null }, [BLOCKER_B]: { state: 'open', reason: null } }));
    const result = spawnSync(process.execPath, [toolPath, 'check-set', '--document-file', file, '--dependency-states-file', states], { encoding: 'utf8' });
    const report = JSON.parse(result.stdout);
    assert.deepEqual(report.removed, [{ document: 1, blocker: BLOCKER_A }]);
    assert.deepEqual(report.blockers, [{ document: 'greeting-banner', url: BLOCKER_B, state: 'open', reason: null }]);
    assert.match(fs.readFileSync(file, 'utf8'), new RegExp(`- Blocked by: ${BLOCKER_B}\\n`));
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), new RegExp(BLOCKER_A));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a lone slice still reads its external blockers and reports every undelivered state without failing', async () => {
  const text = withChange(['Change name: greeting-banner', 'Depends on: sibling', `Blocked by: ${BLOCKER_A}, ${BLOCKER_B}`, `Backlog origin: ${ORIGIN}`]);
  const calls = [];
  const states = await doc.readDependencyStates([text], { run: async (command) => {
    calls.push(command);
    throw new Error('offline');
  } }, true);
  assert.deepEqual(calls, ['gh', 'glab']);
  states.set(BLOCKER_A, { state: 'closed-undelivered', reason: 'duplicate' });
  const report = doc.checkSet([text], states, { slice: true });
  assert.equal(report.dispatchable, true, JSON.stringify(report.documents));
  assert.deepEqual(report.blockers.map(({ url, state }) => [url, state]), [[BLOCKER_A, 'closed-undelivered'], [BLOCKER_B, 'unknown']]);
  assert.equal(report.texts[0], text);
});

test('an imported blocker survives composition and changing it changes the agreement', () => {
  const text = withChange(['Change name: greeting-banner', `Blocked by: ${BLOCKER_A}`]).replace('## Change\n', `## Change\n\`\`\`\nBlocked by: ${BLOCKER_B}\n\`\`\`\n`);
  assert.deepEqual(doc.readIssue(text).change.blocked_by, [BLOCKER_A]);
  const composed = doc.composeChangeDocument(text, { backlogOrigin: ORIGIN });
  assert.deepEqual(doc.checkDocument(composed).change.blocked_by, [BLOCKER_A]);
  assert.ok(doc.diffDocuments(composed, composed.replace(BLOCKER_A, BLOCKER_B)).hunks.length);
});

test('blockerState routes by provider and reads GitHub close reasons', async () => {
  const issue = (state, stateReason) => ({ run: async (command, args, input) => {
    const { number } = JSON.parse(input).variables;
    return JSON.stringify({ data: { repository: { nameWithOwner: 'owner/repo', isArchived: false, issueOrPullRequest: { __typename: 'Issue', number, url: `https://github.com/owner/repo/issues/${number}`, title: 't', body: '', state, stateReason } } } });
  } });
  assert.deepEqual(await blockerState(BLOCKER_A, issue('OPEN', null)), { state: 'open', reason: null });
  assert.deepEqual(await blockerState(BLOCKER_A, issue('CLOSED', 'COMPLETED')), { state: 'closed', reason: null });
  assert.equal((await blockerState(BLOCKER_A, issue('CLOSED', 'NOT_PLANNED'))).state, 'closed-undelivered');
});

test('blockerState reports unknown with the reason when the provider cannot be read', async () => {
  const failing = { run: async () => { throw new Error('gh: not authenticated'); } };
  const known = await blockerState(BLOCKER_A, failing);
  assert.equal(known.state, 'unknown');
  assert.match(known.reason, /not authenticated/);
});

test('an Azure DevOps blocker is delivered by its state category, not by its state name', async () => {
  const { issueState } = require(path.join(repoRoot, 'sai', 'tools', 'from-backlog-azuredevops.js'));
  const url = 'https://dev.azure.com/org/project/_workitems/edit/9';
  const workItem = (state) => JSON.stringify({ id: 9, fields: { 'System.TeamProject': 'project', 'System.Title': 't', 'System.State': state, 'System.WorkItemType': 'Task', 'System.Description': '' } });
  const io = (state, states) => ({ run: async (command, args) => {
    if (args.includes('work-item')) return workItem(state);
    if (args.includes('comments')) return JSON.stringify({ comments: [], count: 0, totalCount: 0 });
    if (args.includes('workitemtypes')) return JSON.stringify({ name: 'Task', states });
    throw new Error(`unexpected ${args.join(' ')}`);
  } });
  const states = [{ name: 'To Do', category: 'Proposed' }, { name: 'Doing', category: 'InProgress' }, { name: 'Done', category: 'Completed' }, { name: 'Cut', category: 'Removed' }];
  assert.deepEqual(await issueState(url, io('Done', states)), { state: 'closed', reason: null });
  assert.deepEqual(await issueState(url, io('Doing', states)), { state: 'open', reason: null });
  assert.equal((await issueState(url, io('Cut', states))).state, 'closed-undelivered');
  assert.equal((await issueState(url, io('Custom', states))).state, 'unknown');
});

test('a GitLab blocker is delivered once closed, since GitLab records no close reason', async () => {
  const { issueState } = require(path.join(repoRoot, 'sai', 'tools', 'from-backlog-gitlab.js'));
  const io = (state) => ({ run: async (command, args) => {
    if (args[0] === 'repo') return JSON.stringify({ id: 7, path_with_namespace: 'group/project', web_url: 'https://gitlab.com/group/project', archived: false, visibility: 'public', issues_enabled: true });
    if (args[0] === 'api') return JSON.stringify({ id: 70, project_id: 7, iid: 4, web_url: 'https://gitlab.com/group/project/-/issues/4', issue_type: 'issue', title: 't', description: '', state });
    throw new Error(`unexpected ${args.join(' ')}`);
  } });
  assert.deepEqual(await issueState(BLOCKER_B, io('opened')), { state: 'open', reason: null });
  assert.deepEqual(await issueState(BLOCKER_B, io('closed')), { state: 'closed', reason: null });
});
