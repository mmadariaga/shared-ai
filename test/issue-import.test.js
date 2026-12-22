'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const issueImport = require('../sai/tools/issue-import');
const { encode } = require('../sai/tools/backlog-slice-identity');

// GitHub is the only provider with a fixture here: every read goes through a fake `gh`, so no test touches the network.
const registry = { providers: require('../skills/universal/from-backlog/providers/registry.json').providers.filter(entry => entry.id === 'github') };
const ISSUE = 'https://github.com/owner/repo/issues/123';
const CHILD = 'https://github.com/owner/repo/issues/124';
const PULL = 'https://github.com/owner/repo/pull/123';
const { PLAN_INVALID_INPUT, DIRECT_BUILD_INVALID_INPUT } = require('../sai/tools/invocation');
const transfer = require('../sai/tools/subagent-reports');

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

// One issue per number: `state` describes the selected issue (123), `state.extra[number]` any other issue.
function fakeGithub(state, command, args, input) {
  const { query, variables } = JSON.parse(input);
  if (state.errors) return JSON.stringify({ data: {}, errors: [{ message: 'denied' }] });
  if (query.includes('__type(')) return JSON.stringify({ data: { __type: { fields: [] } } });
  const issue = variables.number === 123 ? state : state.extra[variables.number];
  if (!issue) return JSON.stringify({ data: { repository: null } });
  const none = { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } };
  if (query.includes('issueOrPullRequest')) return JSON.stringify({ data: { repository: {
    nameWithOwner: 'owner/repo', isArchived: false,
    issueOrPullRequest: { __typename: 'Issue', number: variables.number, url: `https://github.com/owner/repo/issues/${variables.number}`, title: issue.title, body: issue.description, state: issue.state || 'OPEN' },
  } } });
  if (query.includes('comments(first')) return JSON.stringify({ data: { repository: { issue: { comments: { nodes: issue.comments || [], pageInfo: none.pageInfo } } } } });
  if (query.includes('assignees(first')) return JSON.stringify({ data: { repository: { issue: { assignees: none } } } });
  throw new Error(`unexpected query: ${query}`);
}

function harness(state = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'issue-import-dir-'));
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'issue-import-cwd-'));
  return { dir, cwd, io: { run: (command, args, input) => fakeGithub({ extra: {}, ...state }, command, args, input), dir, cwd } };
}

const withBody = (description, extra = {}) => ({ title: 'Show the greeting in a banner', description, ...extra });

test('explore delivers the selected issue text with its comments and author', async () => {
  const { io } = harness(withBody('Problem only.', { comments: [{ id: 'c1', url: `${ISSUE}#issuecomment-1`, author: { login: 'alice' }, body: 'A comment.' }] }));
  const result = await issueImport.explore({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'imported');
  assert.equal(result.closed, false);
  assert.equal(result.sources[0].role, 'selected');
  const text = fs.readFileSync(result.sources[0].files[0], 'utf8');
  assert.match(text, /^# Show the greeting in a banner\n\nProblem only\./);
  assert.match(text, /\[Comment 1 by alice \(https:\/\/github\.com\/owner\/repo\/issues\/123#issuecomment-1\)\]\n\nA comment\./);
  assert.equal(result.reading.ready_to_propose_form, false);
});

test('explore reports a closed issue and keeps importing it', async () => {
  const { io } = harness(withBody('Closed body.', { state: 'CLOSED' }));
  const result = await issueImport.explore({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'imported');
  assert.equal(result.closed, true);
});

test('explore lists the closed issue and the missing description in its notices', async () => {
  const { io } = harness(withBody('', { state: 'CLOSED' }));
  const result = await issueImport.explore({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'imported');
  assert.equal(result.description_missing, true);
  assert.deepEqual(result.notices.slice(-2), [`Issue ${ISSUE} is closed.`, '**Description missing**']);
});

// Runs main and returns its exit code and its one JSON line.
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

test('explore imports from --reference in one call: its own transfer directory and the default registry', async () => {
  const { io, cwd } = harness(withBody('Problem only.'));
  const { code, result } = await runMain(['explore', '--reference', ISSUE, '--harness', 'claude', '--cwd', cwd], { run: io.run });
  try {
    assert.equal(code, 0);
    assert.equal(result.status, 'imported');
    assert.ok(fs.statSync(result.dir).isDirectory());
    assert.ok(result.sources[0].files[0].startsWith(result.dir));
  } finally {
    if (result.dir) fs.rmSync(result.dir, { recursive: true, force: true });
  }
});

test('explore opens no transfer directory when the URL is not an issue', async () => {
  const { io, cwd } = harness(withBody('Unused.'));
  const { code, result } = await runMain(['explore', '--reference', PULL, '--harness', 'claude', '--cwd', cwd], { run: io.run });
  assert.equal(code, 1);
  assert.equal(result.status, 'not-issue');
  assert.equal(result.dir, undefined);
});

test('explore removes the transfer directory it opened when a later write fails', async () => {
  const { io, cwd } = harness(withBody('Problem only.'));
  const opened = [];
  const original = fs.writeFileSync;
  fs.writeFileSync = (file, ...rest) => {
    if (String(file).endsWith('intake.md')) { opened.push(path.dirname(String(file))); throw new Error('disk full'); }
    return original(file, ...rest);
  };
  let outcome;
  try {
    outcome = await runMain(['explore', '--reference', ISSUE, '--harness', 'claude', '--cwd', cwd], { run: io.run });
  } finally {
    fs.writeFileSync = original;
  }
  assert.equal(outcome.code, 2);
  assert.equal(outcome.result.status, 'detect-failed');
  assert.equal(opened.length, 1);
  assert.equal(fs.existsSync(opened[0]), false);
});

test('explore reports its own failure as detect-failed', async () => {
  const { code, result } = await runMain(['explore', '--reference', ISSUE], {});
  assert.equal(code, 2);
  assert.equal(result.status, 'detect-failed');
  assert.equal(result.reason, 'usage');
});

test('explore hands a pull request back as ordinary content and writes nothing', async () => {
  const { io, dir } = harness(withBody('Unused.'));
  const result = await issueImport.explore({ reference: PULL }, registry, io);
  assert.equal(result.status, 'not-issue');
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('explore refuses an incomplete read with its message and no partial text', async () => {
  const { io, dir } = harness({ errors: true, ...withBody('Unused.') });
  const result = await issueImport.explore({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'read-failed');
  assert.match(result.message, /GitHub retrieval failed/);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('explore delivers a long issue in complete ordered parts', async () => {
  const long = 'x'.repeat(45000);
  const { io } = harness(withBody('Short.', { comments: [{ id: 'c1', url: `${ISSUE}#c1`, author: { login: 'bob' }, body: long }] }));
  const result = await issueImport.explore({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'imported');
  const files = result.sources[0].files;
  assert.ok(files.length > 1, 'a text over the part limit is split');
  const joined = files.map(file => fs.readFileSync(file, 'utf8')).join('');
  assert.ok(joined.includes(long), 'no part loses or truncates the comment');
  assert.match(path.basename(files[0]), /-part-001\.md$/);
});

test('plan refuses a closed issue with the current message', async () => {
  const { io } = harness(withBody(READY_BODY, { state: 'CLOSED' }));
  const result = await issueImport.plan({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'refused');
  assert.equal(result.reason, 'closed');
  assert.equal(result.message, `Cannot start /sai-plan: issue ${ISSUE} is closed.`);
});

test('plan --command direct-build names /sai-direct-build in its refusal lines and keeps every other outcome', async () => {
  const closed = harness(withBody(READY_BODY, { state: 'CLOSED' }));
  const run = await runMain(['plan', '--reference', ISSUE, '--harness', 'claude', '--command', 'direct-build', '--cwd', closed.cwd], { run: closed.io.run });
  assert.equal(run.code, 1);
  assert.equal(run.result.message, `Cannot start /sai-direct-build: issue ${ISSUE} is closed.`);
  assert.deepEqual(run.result.display_lines, [run.result.message]);
  const pull = harness(withBody(READY_BODY));
  const refused = await runMain(['plan', '--reference', PULL, '--harness', 'claude', '--command', 'direct-build', '--cwd', pull.cwd], { run: pull.io.run });
  assert.equal(refused.result.message, DIRECT_BUILD_INVALID_INPUT);
  const unknown = await runMain(['plan', '--reference', ISSUE, '--harness', 'claude', '--command', 'sideways'], {});
  assert.equal(unknown.code, 2);
});

test('plan refuses a pull request URL with the change-document message', async () => {
  const { io } = harness(withBody(READY_BODY));
  const result = await issueImport.plan({ reference: PULL }, registry, io);
  assert.equal(result.status, 'refused');
  assert.equal(result.reason, 'not-issue');
  assert.equal(result.message, PLAN_INVALID_INPUT);
});

// Runs main while recording every transfer directory the tool opens itself.
async function runOpening(argv, io) {
  const opened = [];
  const original = transfer.open;
  transfer.open = (...args) => {
    const result = original(...args);
    opened.push(result.dir);
    return result;
  };
  try {
    return { ...(await runMain(argv, io)), opened };
  } finally {
    transfer.open = original;
  }
}

test('plan imports from --reference in one call: its own transfer directory, the default registry, and display lines', async () => {
  for (const harnessName of ['claude', 'opencode']) {
    const { io, cwd } = harness(withBody(READY_BODY));
    const { code, result, opened } = await runOpening(['plan', '--reference', ISSUE, '--harness', harnessName, '--cwd', cwd], { run: io.run });
    try {
      assert.equal(code, 0, harnessName);
      assert.equal(result.status, 'composed');
      assert.equal(result.change_name, 'greeting-banner');
      assert.deepEqual(opened, [result.dir]);
      assert.equal(result.document_file, path.join(result.dir, 'document.md'));
      assert.equal(result.hash, crypto.createHash('sha256').update(fs.readFileSync(result.document_file, 'utf8')).digest('hex'));
      assert.deepEqual(result.display_lines, [...result.warnings, ...result.notices]);
    } finally {
      fs.rmSync(result.dir, { recursive: true, force: true });
    }
  }
});

test('plan removes the directory it opened when the import refuses after reading the issue', async () => {
  const body = READY_BODY.replace('Ready to propose', 'Scope agreed');
  const { io, cwd } = harness(withBody(body));
  const { code, result, opened } = await runOpening(['plan', '--reference', ISSUE, '--harness', 'claude', '--cwd', cwd], { run: io.run });
  assert.equal(code, 1);
  assert.equal(result.reason, 'not-ready');
  assert.equal(opened.length, 1);
  assert.equal(fs.existsSync(opened[0]), false);
  assert.equal(result.dir, undefined);
  assert.deepEqual(result.display_lines, [result.message]);
});

test('plan opens no directory for a reference that is not an issue, and prints the shared invalid-input line', async () => {
  const { io, cwd } = harness(withBody('Unused.'));
  const { code, result, opened } = await runOpening(['plan', '--reference', PULL, '--harness', 'claude', '--cwd', cwd], { run: io.run });
  assert.equal(code, 1);
  assert.deepEqual(opened, []);
  assert.deepEqual(result.display_lines, [PLAN_INVALID_INPUT]);
});

test('plan removes the directory it opened when the tool itself fails, and still prints display lines', async () => {
  const { io, cwd } = harness(withBody(READY_BODY));
  const original = fs.writeFileSync;
  fs.writeFileSync = (file, ...rest) => {
    if (String(file).endsWith('document.md')) throw new Error('disk full');
    return original(file, ...rest);
  };
  let outcome;
  try {
    outcome = await runOpening(['plan', '--reference', ISSUE, '--harness', 'claude', '--cwd', cwd], { run: io.run });
  } finally {
    fs.writeFileSync = original;
  }
  assert.equal(outcome.code, 2);
  assert.equal(outcome.result.status, 'error');
  assert.equal(outcome.opened.length, 1);
  assert.equal(fs.existsSync(outcome.opened[0]), false);
  assert.deepEqual(outcome.result.display_lines, ['disk full']);
});

test('plan keeps a caller-owned --dir on a refusal (the registry, input-file, and dir form)', async () => {
  const body = READY_BODY.replace('Ready to propose', 'Scope agreed');
  const { io, dir, cwd } = harness(withBody(body));
  const request = path.join(cwd, 'request.json');
  fs.writeFileSync(request, JSON.stringify({ reference: ISSUE }));
  const registryFile = path.join(cwd, 'registry.json');
  fs.writeFileSync(registryFile, JSON.stringify(registry));
  const { code, result, opened } = await runOpening(['plan', registryFile, '--input-file', request, '--dir', dir, '--cwd', cwd], { run: io.run });
  assert.equal(code, 1);
  assert.equal(result.reason, 'not-ready');
  assert.deepEqual(opened, []);
  assert.ok(fs.statSync(dir).isDirectory());
  assert.ok(fs.existsSync(path.join(dir, 'issue.md')));
});

test('plan display lines run warnings, notices, cause, message, then violations, and omit absent fields', () => {
  const lines = issueImport.displayLines({
    status: 'refused', reason: 'document-invalid', message: 'The composed change document failed its structural check.', cause: 'detail',
    warnings: ['w1'], notices: ['n1'], violations: [{ line: 3, problem: 'MISSING_GOAL', detail: 'no goal' }],
  });
  assert.deepEqual(lines, ['w1', 'n1', 'Cause: detail', 'The composed change document failed its structural check.', 'Line 3: MISSING_GOAL — no goal']);
  assert.deepEqual(issueImport.displayLines({ status: 'refused', message: 'm' }), ['m']);
  assert.deepEqual(issueImport.displayLines({ status: 'composed', warnings: ['w'], notices: [] }), ['w']);
});

test('plan answers a usage error with display lines, and explore does not change its usage shape', async () => {
  const plan = await runMain(['plan', '--bogus'], {});
  assert.equal(plan.code, 2);
  assert.equal(plan.result.status, 'error');
  assert.deepEqual(plan.result.display_lines, ['unknown flag: --bogus']);
  const missing = await runMain(['plan', '--reference', ISSUE], {});
  assert.equal(missing.code, 2);
  assert.equal(missing.result.reason, 'usage');
  assert.equal(missing.result.display_lines.length, 1);
  const explore = await runMain(['explore', '--bogus'], {});
  assert.equal(explore.result.status, 'detect-failed');
  assert.equal(explore.result.display_lines, undefined);
});

test('plan refuses an issue that is not Ready to propose and names its Maturity', async () => {
  const body = READY_BODY.replace('Ready to propose', 'Idea');
  const { io } = harness(withBody(body));
  const result = await issueImport.plan({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'refused');
  assert.equal(result.reason, 'not-ready');
  assert.equal(result.message, `Cannot start /sai-plan: issue ${ISSUE} reads Maturity "Idea", not "Ready to propose". Run /sai-explore ${ISSUE} to mature it.`);
});

test('plan refuses a parent issue and lists its child issues', async () => {
  const correspondence = encode({ version: 1, platform: 'github', role: 'parent', parent: ISSUE, slices: [{ change_name: 'greeting-banner', issue: CHILD, depends_on: [] }] });
  const childCorrespondence = encode({ version: 1, platform: 'github', role: 'child', parent: ISSUE, change_name: 'greeting-banner', slices: [{ change_name: 'greeting-banner', issue: CHILD, depends_on: [] }] });
  const { io } = harness(withBody(`${READY_BODY}\n${correspondence}\n`, { extra: { 124: { title: 'Child', description: `${READY_BODY}\n${childCorrespondence}\n` } } }));
  const result = await issueImport.plan({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'refused');
  assert.equal(result.reason, 'parent');
  assert.deepEqual(result.children, [CHILD]);
  assert.match(result.message, /is a parent issue\. Child issues: https:\/\/github\.com\/owner\/repo\/issues\/124\./);
});

test('plan refuses references the project does not contain', async () => {
  const body = READY_BODY.replace('The banner shows the greeting text.', 'The banner reads `sai/tools/no-such-file.js`.');
  const { io, cwd } = harness(withBody(body));
  assert.equal(spawnSync('git', ['-C', cwd, 'init', '-q'], { encoding: 'utf8' }).status, 0);
  const result = await issueImport.plan({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'refused');
  assert.equal(result.reason, 'missing-references');
  assert.equal(result.missing[0].ref, 'sai/tools/no-such-file.js');
});

test('plan accepts a missing reference the issue declares in Creates, and the document keeps the line', async () => {
  const body = READY_BODY
    .replace('The banner shows the greeting text.', 'The banner lives in `src/banner.js`.')
    .replace('- Depends on: None\n', '- Depends on: None\n- Creates: `src/banner.js`\n');
  const { io } = harness(withBody(body));
  const result = await issueImport.plan({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'composed', result.message);
  assert.match(fs.readFileSync(result.document_file, 'utf8'), /\n- Creates: `src\/banner\.js`\n/);
});

test('plan composes a ready issue into a verified change document and hashes it', async () => {
  const { io, dir } = harness(withBody(READY_BODY));
  const result = await issueImport.plan({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'composed');
  assert.equal(result.change_name, 'greeting-banner');
  assert.equal(result.backlog_origin, ISSUE);
  assert.equal(result.document_file, path.join(dir, 'document.md'));
  assert.equal(result.provider, 'github');
  const document = fs.readFileSync(result.document_file, 'utf8');
  assert.match(document, /^# Show the greeting in a banner\n/);
  assert.match(document, new RegExp(`Backlog origin: ${ISSUE}`));
  assert.equal(result.hash, crypto.createHash('sha256').update(document).digest('hex'));
  assert.equal(fs.readFileSync(path.join(dir, 'issue.md'), 'utf8'), `# Show the greeting in a banner\n\n${READY_BODY}`);
});

test('the plan help names provider among the composed result fields', () => {
  const help = spawnSync(process.execPath, [path.join(__dirname, '..', 'sai', 'tools', 'issue-import.js'), 'plan', '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  const note = JSON.parse(help.stdout).notes.join(' ');
  assert.match(note, /\{status: "composed", change_name, document_file, hash, dir, owned, provider, display_lines\}/);
  assert.match(note, /provider is the registered provider id the read resolved/);
});

test('splitParts keeps every character in order and never exceeds the limit', () => {
  const text = `${'a'.repeat(issueImport.PART_LIMIT - 1)}\n${'😀'.repeat(issueImport.PART_LIMIT)}\nend`;
  const parts = issueImport.splitParts(text);
  assert.ok(parts.length > 1);
  assert.equal(parts.join(''), text);
  for (const part of parts) assert.ok(part.length <= issueImport.PART_LIMIT);
});

test('a short text stays one part', () => {
  assert.deepEqual(issueImport.splitParts('short'), ['short']);
});

test('main prints a usage error with exit code 2 for an unknown mode', async () => {
  const { dir, cwd } = harness();
  const request = path.join(dir, 'request.json');
  fs.writeFileSync(request, JSON.stringify({ reference: ISSUE }));
  const code = await issueImport.main(['sideways', path.join(cwd, 'registry.json'), '--input-file', request, '--dir', dir]);
  assert.equal(code, 2);
});

test('explore writes the intake file with the title and description alone', async () => {
  const { io, dir } = harness(withBody(READY_BODY, { comments: [{ id: 'c1', url: `${ISSUE}#c1`, author: { login: 'carol' }, body: 'A comment.' }] }));
  const result = await issueImport.explore({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'imported');
  assert.equal(result.intake_file, path.join(dir, 'intake.md'));
  assert.equal(fs.readFileSync(result.intake_file, 'utf8'), `# Show the greeting in a banner\n\n${READY_BODY}`);
  assert.equal(result.reading.ready_to_propose_form, true);
});

test('explore imports a parent issue together with its direct child', async () => {
  const correspondence = encode({ version: 1, platform: 'github', role: 'parent', parent: ISSUE, slices: [{ change_name: 'greeting-banner', issue: CHILD, depends_on: [] }] });
  const childCorrespondence = encode({ version: 1, platform: 'github', role: 'child', parent: ISSUE, change_name: 'greeting-banner', slices: [{ change_name: 'greeting-banner', issue: CHILD, depends_on: [] }] });
  const { io } = harness(withBody(`${READY_BODY}\n${correspondence}\n`, { extra: { 124: { title: 'Child', description: `Child body.\n${childCorrespondence}\n` } } }));
  const result = await issueImport.explore({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'imported');
  assert.deepEqual(result.sources.map(source => source.role), ['selected', 'child']);
  assert.match(fs.readFileSync(result.sources[1].files[0], 'utf8'), /^# Child\n\nChild body\./);
});

test('explore reports a detect that cannot run as detect-failed', async () => {
  const { io, dir } = harness(withBody('Unused.'));
  const result = await issueImport.explore({ reference: ' ' }, registry, io);
  assert.equal(result.status, 'detect-failed');
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('explore refuses a missing issue with its message and no text', async () => {
  const { io, dir } = harness({ ...withBody('Unused.'), extra: {} });
  const result = await issueImport.explore({ reference: 'https://github.com/owner/repo/issues/999' }, registry, io);
  assert.equal(result.status, 'read-failed');
  assert.ok(result.message);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('plan refuses a missing issue with the read message', async () => {
  const { io } = harness(withBody(READY_BODY));
  const result = await issueImport.plan({ reference: 'https://github.com/owner/repo/issues/999' }, registry, io);
  assert.equal(result.status, 'refused');
  assert.ok(result.message);
  assert.ok(!fs.existsSync(path.join(io.dir, 'document.md')));
});

test('plan refuses an issue that names no change', async () => {
  const body = READY_BODY.replace('Show the greeting in a banner.', '').replace(/## Change[\s\S]*$/, '');
  const { io } = harness(withBody(body));
  const result = await issueImport.plan({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'refused');
  assert.equal(result.reason, 'no-change-name');
  assert.equal(result.message, `Cannot start /sai-plan: issue ${ISSUE} names no change. Add a Change name line, then run /sai-plan ${ISSUE} again.`);
});

test('plan refuses symbols that git cannot check', async () => {
  const body = READY_BODY.replace('The banner shows the greeting text.', 'The banner calls `renderGreetingBanner`.');
  const { io } = harness(withBody(body));
  const result = await issueImport.plan({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'refused');
  assert.equal(result.reason, 'unchecked-references');
  assert.match(result.message, /^Cannot start \/sai-plan: 1 references could not be checked/);
});

// The READY_BODY written as HTML, the form a tracker stores for a rich-text description.
const HTML_BODY = [
  '<h2>Problem</h2>', '<p>The greeting is easy to miss.</p>',
  '<h2>Goal</h2>', '<p>Show the greeting in a banner.</p>',
  '<h2>Scope</h2>', '<ul><li>The banner shows the greeting text.</li></ul>',
  '<h2>Non-goals</h2>', '<p>None.</p>',
  '<h2>Edge cases</h2>', '<ul><li>E1: An empty greeting shows no banner.</li></ul>',
  '<h2>Open questions</h2>', '<p>None.</p>',
  '<h2>Maturity</h2>', '<p>Ready to propose</p>',
  '<h2>Change</h2>', '<ul><li>Change name: greeting-banner</li><li>Depends on: None</li></ul>',
].join('\n');

test('explore reads an HTML description with a title as Markdown: Maturity and sections are recognized', async () => {
  const { io } = harness(withBody(HTML_BODY));
  const result = await issueImport.explore({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'imported');
  assert.equal(result.reading.maturity, 'Ready to propose');
  assert.equal(result.reading.ready_to_propose_form, true);
  assert.equal(result.reading.sections['review-edge-cases'].status, 'present');
  assert.match(fs.readFileSync(result.intake_file, 'utf8'), /^# Show the greeting in a banner\n+## Problem\n/);
});

test('plan accepts an HTML description with a title and composes it into a verified document', async () => {
  const { io, dir } = harness(withBody(HTML_BODY));
  const result = await issueImport.plan({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'composed', result.message);
  assert.equal(result.change_name, 'greeting-banner');
  assert.match(fs.readFileSync(path.join(dir, 'document.md'), 'utf8'), /^# Show the greeting in a banner\n/m);
});

test('a Markdown description is used byte for byte, with its HTML comment kept', async () => {
  const body = `${READY_BODY}<!-- backlog-id-counters: E=1 I=1 Q=0 -->\n`;
  const { io } = harness(withBody(body));
  const result = await issueImport.explore({ reference: ISSUE }, registry, io);
  assert.equal(fs.readFileSync(result.intake_file, 'utf8'), `# Show the greeting in a banner\n\n${body}`);
});

test('an h2 inside a code span or a fenced code block does not make a Markdown description HTML', async () => {
  const body = 'Write the tag `<h2>Problem</h2>` in the page.\n\n```html\n<h2>Problem</h2>\n<p>Literal.</p>\n```\n';
  const { io } = harness(withBody(body));
  const result = await issueImport.explore({ reference: ISSUE }, registry, io);
  assert.equal(fs.readFileSync(result.intake_file, 'utf8'), `# Show the greeting in a banner\n\n${body}`);
});

test('an empty description produces the title alone', async () => {
  const { io } = harness(withBody(''));
  const result = await issueImport.explore({ reference: ISSUE }, registry, io);
  assert.equal(result.status, 'imported');
  assert.equal(fs.readFileSync(result.intake_file, 'utf8'), '# Show the greeting in a banner\n\n');
});

test('every source file holds the converted description and its comments unchanged', async () => {
  const comment = { id: 'c1', url: `${ISSUE}#issuecomment-1`, author: { login: 'alice' }, body: 'A comment.' };
  const { io } = harness(withBody(HTML_BODY, { comments: [comment] }));
  const result = await issueImport.explore({ reference: ISSUE }, registry, io);
  const text = fs.readFileSync(result.sources[0].files[0], 'utf8');
  assert.match(text, /^# Show the greeting in a banner\n+## Problem\n+The greeting is easy to miss\./);
  assert.match(text, /\[Comment 1 by alice \(https:\/\/github\.com\/owner\/repo\/issues\/123#issuecomment-1\)\]\n\nA comment\./);
});

test('readIssue on HTML without a title keeps its current result', () => {
  const changeDocument = require('../sai/tools/change-document');
  const reading = changeDocument.readIssue(HTML_BODY);
  assert.equal(reading.maturity, 'Ready to propose');
  assert.equal(reading.ready_to_propose_form, true);
});
