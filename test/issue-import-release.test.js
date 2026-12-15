'use strict';

// issue-import ownership and release: `plan` records provenance only in the
// transfer directory it opened itself, and `release` removes only that directory,
// after the last consumer and on every early exit. No test touches the network.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const issueImport = require('../sai/tools/issue-import');

const repo = path.resolve(__dirname, '..');
const cli = path.join(repo, 'sai', 'tools', 'issue-import.js');
const ISSUE = 'https://github.com/owner/repo/issues/123';
const OTHER = 'https://github.com/owner/repo/issues/999';

const READY_BODY = `## Problem
The greeting is easy to miss.

## Goal
Show the greeting in a banner.

## Scope
- The banner shows the greeting text.

## Non-goals
None.

## Edge cases
- E1: An empty greeting shows no banner.

## Open questions
None.

## Maturity
Ready to propose

## Change
- Change name: greeting-banner
- Depends on: None
`;

function fakeGithub(state, command, args, input) {
  const { query, variables } = JSON.parse(input);
  if (query.includes('__type(')) return JSON.stringify({ data: { __type: { fields: [] } } });
  const issue = variables.number === 123 ? state : null;
  if (!issue) return JSON.stringify({ data: { repository: null } });
  const none = { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } };
  if (query.includes('issueOrPullRequest')) return JSON.stringify({ data: { repository: {
    nameWithOwner: 'owner/repo', isArchived: false,
    issueOrPullRequest: { __typename: 'Issue', number: variables.number, url: ISSUE, title: issue.title, body: issue.description, state: issue.state || 'OPEN' },
  } } });
  if (query.includes('comments(first')) return JSON.stringify({ data: { repository: { issue: { comments: { nodes: [], pageInfo: none.pageInfo } } } } });
  if (query.includes('assignees(first')) return JSON.stringify({ data: { repository: { issue: { assignees: none } } } });
  throw new Error(`unexpected query: ${query}`);
}

function harness() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'issue-import-owner-'));
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'issue-import-owner-cwd-'));
  return { dir, cwd, io: { run: (command, args, input) => fakeGithub({ title: 'Show the greeting in a banner', description: READY_BODY }, command, args, input), dir, cwd } };
}

async function runMain(argv, io) {
  const writes = [];
  const original = process.stdout.write;
  process.stdout.write = chunk => { writes.push(String(chunk)); return true; };
  try {
    const code = await issueImport.main(argv, io);
    return { code, result: JSON.parse(writes.join('')) };
  } finally {
    process.stdout.write = original;
  }
}

function release(...args) {
  const result = spawnSync(process.execPath, [cli, 'release', ...args], { encoding: 'utf8' });
  let json = null;
  try { json = JSON.parse(result.stdout); } catch { /* usage text */ }
  return { status: result.status, json, stderr: result.stderr };
}

test('an import that opened its own directory records provenance and release removes only that directory', async t => {
  for (const harnessName of ['claude', 'opencode']) {
    const { io, cwd } = harness();
    const { code, result } = await runMain(['plan', '--reference', ISSUE, '--harness', harnessName, '--cwd', cwd], { run: io.run });
    assert.equal(code, 0, harnessName);
    assert.equal(result.status, 'composed');
    assert.equal(result.owned, true);
    const provenance = JSON.parse(fs.readFileSync(path.join(result.dir, issueImport.PROVENANCE), 'utf8'));
    assert.deepEqual(provenance, { tool: 'issue-import', version: 1, mode: 'plan', reference: ISSUE, harness: harnessName });

    const released = release('--dir', result.dir, '--harness', harnessName);
    assert.equal(released.status, 0, released.stderr);
    assert.equal(released.json.status, 'released');
    assert.equal(released.json.removed, true);
    assert.equal(released.json.provenance.mode, 'plan');
    assert.equal(fs.existsSync(result.dir), false);

    // Releasing again is not an error: the directory is already gone.
    const again = release('--dir', result.dir, '--harness', harnessName);
    assert.equal(again.status, 0);
    assert.equal(again.json.status, 'released');
    assert.equal(again.json.removed, false);
  }
});

test('a caller-provided --dir is never owned and release refuses it, leaving the document in place', async t => {
  const { io, cwd } = harness();
  const provided = require('../sai/tools/subagent-reports').open('claude').dir;
  t.after(() => fs.rmSync(provided, { recursive: true, force: true }));
  const { code, result } = await runMain(['plan', '--reference', ISSUE, '--dir', provided, '--harness', 'claude', '--cwd', cwd], { run: io.run });
  assert.equal(code, 0);
  assert.equal(result.status, 'composed');
  assert.equal(result.dir, provided);
  assert.equal(result.owned, false);
  assert.equal(fs.existsSync(path.join(provided, issueImport.PROVENANCE)), false);

  const refused = release('--dir', provided, '--harness', 'claude');
  assert.equal(refused.status, 1);
  assert.equal(refused.json.status, 'refused');
  assert.equal(refused.json.reason, 'not-owned');
  assert.ok(fs.existsSync(path.join(provided, 'document.md')));
});

test('a mismatched reference or harness and tampered provenance are refused, and nothing is removed', async t => {
  const { io, cwd } = harness();
  const { result } = await runMain(['plan', '--reference', ISSUE, '--harness', 'claude', '--cwd', cwd], { run: io.run });
  t.after(() => fs.rmSync(result.dir, { recursive: true, force: true }));

  const wrongReference = release('--dir', result.dir, '--harness', 'claude', '--reference', OTHER);
  assert.equal(wrongReference.status, 1);
  assert.equal(wrongReference.json.reason, 'changed');
  assert.ok(fs.statSync(result.dir).isDirectory());

  const wrongHarness = release('--dir', result.dir, '--harness', 'opencode');
  assert.equal(wrongHarness.status, 1);
  assert.equal(wrongHarness.json.reason, 'changed');
  assert.ok(fs.statSync(result.dir).isDirectory());

  const marker = path.join(result.dir, issueImport.PROVENANCE);
  fs.writeFileSync(marker, `${JSON.stringify({ tool: 'somebody-else', version: 1, mode: 'plan', reference: ISSUE, harness: 'claude' })}\n`);
  const tampered = release('--dir', result.dir, '--harness', 'claude');
  assert.equal(tampered.status, 1);
  assert.equal(tampered.json.reason, 'changed');
  assert.ok(fs.statSync(result.dir).isDirectory());

  fs.unlinkSync(marker);
  const unmarked = release('--dir', result.dir, '--harness', 'claude');
  assert.equal(unmarked.json.reason, 'not-owned');
  assert.ok(fs.statSync(result.dir).isDirectory());
});

test('a directory that is not a transfer directory, a relative path, and a missing flag are refused', t => {
  const foreign = fs.mkdtempSync(path.join(os.tmpdir(), 'issue-import-foreign-'));
  t.after(() => fs.rmSync(foreign, { recursive: true, force: true }));
  const refused = release('--dir', foreign, '--harness', 'claude');
  assert.equal(refused.status, 1);
  assert.equal(refused.json.status, 'refused');
  assert.ok(fs.statSync(foreign).isDirectory());

  assert.equal(release('--dir', 'relative-dir', '--harness', 'claude').status, 2);
  assert.equal(release('--dir', foreign).status, 2);
  assert.equal(release('--dir', foreign, '--harness', 'other').status, 2);
});

test('the general help lists release and its example, and its declaration lints', () => {
  const help = spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /issue-import\.js release --dir <transfer-dir> --harness <claude\|opencode>/);
  const usage = require('../sai/tools/usage');
  assert.deepEqual(usage.lint(issueImport.USAGE), []);
});
