'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const repoRoot = path.resolve(__dirname, '..');
const toolPath = path.join(repoRoot, 'sai', 'tools', 'change-document.js');
const doc = require(toolPath);
const policy = fs.readFileSync(path.join(repoRoot, 'sai/policies/issue-format.md'), 'utf8');
const hygienePolicy = fs.readFileSync(path.join(repoRoot, 'sai/policies/block-hygiene-judgment.md'), 'utf8');

const EXPLORE = 'claude 88a1341a-aab7-4efe-82d8-58de66098f65';

function change(lines = ['Change name: greeting-banner']) {
  return ['## Change', '', ...lines.map((line) => `- ${line}`), ''].join('\n');
}

/** A dispatchable document; `overrides` replace a section body by heading, `null` drops the section. */
function documentText(overrides = {}) {
  const bodies = {
    Problem: 'The greeting is easy to miss.',
    Goal: 'Show the greeting in a banner.',
    Scope: '- The banner shows the greeting text.',
    'Non-goals': 'None.',
    'Edge cases': '- E1: An empty greeting shows no banner.',
    'Implementation notes': '- I1: The banner reuses the existing renderer.',
    'Open questions': 'None.',
    Maturity: 'Ready to propose',
    Change: null,
  };
  const order = doc.SECTIONS.map((section) => section.name);
  const parts = ['# Show the greeting in a banner', ''];
  for (const name of order) {
    if (name === 'Change') {
      parts.push(overrides.Change === null ? '' : (overrides.Change ?? change()));
      continue;
    }
    const body = name in overrides ? overrides[name] : bodies[name];
    if (body === null || body === undefined) continue;
    parts.push(`## ${name}`, body, '');
  }
  return `${parts.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}

function problems(result) {
  return result.violations.map((entry) => entry.problem);
}

test('a complete document is dispatchable and exposes its change metadata', () => {
  const text = documentText({ Change: change(['Change name: greeting-banner', 'Depends on: None', `Explore origin: ${EXPLORE}`, 'Specs: none — documentation only']) });
  const result = doc.checkDocument(text);
  assert.deepEqual(result.violations, []);
  assert.equal(result.dispatchable, true);
  assert.equal(result.name, 'greeting-banner');
  assert.equal(result.title, 'Show the greeting in a banner');
  assert.deepEqual(result.change.explore_origin, ['88a1341a-aab7-4efe-82d8-58de66098f65']);
  assert.equal(result.change.skip_specs, true);
  assert.deepEqual(result.edge_cases, ['E1']);
  assert.deepEqual(result.implementation_notes, ['I1']);
  assert.match(result.hash, /^[0-9a-f]{64}$/);
});

test('E1: Maturity, Open questions, Not agreed yet, and the Change section decide dispatchability and each failure is named', () => {
  assert.ok(problems(doc.checkDocument(documentText({ Maturity: 'Scope agreed' }))).includes('MATURITY_NOT_READY'));
  assert.ok(problems(doc.checkDocument(documentText({ 'Open questions': '- Q1: Which banner colour?' }))).includes('OPEN_QUESTIONS_PRESENT'));
  assert.ok(problems(doc.checkDocument(documentText({ Scope: 'Not agreed yet.' }))).includes('NOT_AGREED'));
  assert.ok(problems(doc.checkDocument(documentText({ Goal: 'Not agreed yet.' }))).includes('NOT_AGREED'));
  const noChange = doc.checkDocument(documentText({ Change: null }));
  assert.ok(problems(noChange).includes('MISSING_CHANGE_SECTION'));
  assert.ok(problems(noChange).includes('MISSING_CHANGE_NAME'));
  const noName = doc.checkDocument(documentText({ Change: change(['Depends on: None']) }));
  assert.deepEqual(problems(noName), ['MISSING_CHANGE_NAME']);
  const several = doc.checkDocument(documentText({ Maturity: 'Idea', 'Open questions': '- Q1: open', Change: null }));
  assert.ok(several.violations.length >= 4, 'every failed check is named, not only the first');
  assert.equal(several.dispatchable, false);
  for (const entry of several.violations) assert.ok(entry.detail && entry.line > 0);
});

test('E2: an unknown heading, sections out of order, and an empty optional section are named', () => {
  const unknown = doc.checkDocument(`${documentText().trimEnd()}\n\n## Rationale\nsome text\n`);
  const unknownEntry = unknown.violations.find((entry) => entry.problem === 'UNKNOWN_SECTION');
  assert.ok(unknownEntry);
  assert.match(unknownEntry.detail, /Rationale/);
  const lines = documentText().split('\n');
  const problemAt = lines.indexOf('## Problem');
  const goalAt = lines.indexOf('## Goal');
  const reordered = [...lines.slice(0, problemAt), ...lines.slice(goalAt, goalAt + 3), ...lines.slice(problemAt, goalAt), ...lines.slice(goalAt + 3)].join('\n');
  const outOfOrder = doc.checkDocument(reordered).violations.find((entry) => entry.problem === 'WRONG_SECTION_ORDER');
  assert.ok(outOfOrder);
  assert.match(outOfOrder.detail, /Problem/);
  const empty = doc.checkDocument(documentText({ Decisions: '' }));
  const emptyEntry = empty.violations.find((entry) => entry.problem === 'EMPTY_SECTION');
  assert.ok(emptyEntry);
  assert.match(emptyEntry.detail, /Decisions/);
  assert.ok(problems(doc.checkDocument(documentText({ Decisions: 'None.' }))).includes('EMPTY_SECTION'));
  assert.ok(problems(doc.checkDocument(`${documentText()}\n## Goal\nagain\n`)).includes('DUPLICATE_SECTION'));
  assert.ok(problems(doc.checkDocument(documentText({ Problem: null }))).includes('MISSING_SECTION'));
});

test('E3: headings and --- lines inside a fenced code block are ignored, and --- outside a fence separates nothing', () => {
  const fenced = documentText({ Scope: '- The banner shows the greeting text:\n\n```markdown\n## Not a section\n---\n# Not a title\n```\n\n---\n\nStill the Scope section.' });
  const result = doc.checkDocument(fenced);
  assert.deepEqual(result.violations, []);
  assert.equal(result.dispatchable, true);
  const tilde = documentText({ Scope: '~~~\n## Hidden\n~~~' });
  assert.deepEqual(doc.checkDocument(tilde).violations, []);
  const longFence = documentText({ Scope: '````\n```\n## Hidden\n````' });
  assert.deepEqual(doc.checkDocument(longFence).violations, []);
  const rule = documentText({ Scope: '- one\n---\n- two' });
  const parsed = doc.parseIssueSections(rule);
  assert.equal(parsed.first('scope').body.filter((line) => line === '---').length, 1);
  assert.equal(doc.checkDocument(rule).dispatchable, true);
});

test('E4: an absent Edge cases or Implementation notes section is agreed empty, but a slice owes one I#', () => {
  const bare = documentText({ 'Edge cases': null, 'Implementation notes': null });
  assert.equal(doc.checkDocument(bare).dispatchable, true);
  const sliced = doc.checkDocument(bare, { sliced: true });
  assert.ok(problems(sliced).includes('NO_IMPLEMENTATION_ITEM'));
  assert.equal(sliced.dispatchable, false);
  assert.equal(doc.checkDocument(documentText(), { sliced: true }).dispatchable, true);
  const set = doc.checkSet([bare, documentText({ Change: change(['Change name: second-slice']) })]);
  assert.equal(set.ok, false);
  assert.ok(set.documents[0].violations.some((entry) => entry.problem === 'NO_IMPLEMENTATION_ITEM'));
  assert.deepEqual(set.documents[1].violations, []);
  assert.equal(doc.checkSet([bare]).ok, true, 'a single change owes no I#');
});

test('identifiers: list items need E#/I# and an I# appears once', () => {
  assert.ok(problems(doc.checkDocument(documentText({ 'Edge cases': '- an empty greeting shows no banner' }))).includes('UNIDENTIFIED_ITEM'));
  assert.ok(problems(doc.checkDocument(documentText({ 'Implementation notes': '- I1: a\n- I1: b' }))).includes('DUPLICATE_IMPLEMENTATION_ITEM'));
  const across = documentText({ 'Out-of-scope implementation notes': '- I1: moved to a later slice' });
  assert.ok(problems(doc.checkDocument(across)).includes('DUPLICATE_IMPLEMENTATION_ITEM'));
  const owned = doc.checkSet([
    documentText({ 'Out-of-scope implementation notes': '- I2: belongs to the second slice', Change: change(['Change name: first-slice']) }),
    documentText({ 'Implementation notes': '- I2: belongs to the second slice', 'Out-of-scope implementation notes': '- I1: The banner reuses the existing renderer.', Change: change(['Change name: second-slice', 'Depends on: first-slice']) }),
  ]);
  assert.deepEqual(owned.violations, []);
  assert.deepEqual(owned.order, ['first-slice', 'second-slice']);
  const unowned = doc.checkSet([
    documentText({ 'Out-of-scope implementation notes': '- I9: nobody owns this', Change: change(['Change name: first-slice']) }),
    documentText({ Change: change(['Change name: second-slice']) }),
  ]);
  assert.ok(unowned.violations.some((entry) => entry.problem === 'UNOWNED_IMPLEMENTATION_ITEM'));
});

test('set rules: unique names, present dependencies, no cycle', () => {
  const named = (name, depends) => documentText({ Change: change([`Change name: ${name}`, ...(depends ? [`Depends on: ${depends}`] : [])]) });
  assert.ok(doc.checkSet([named('same-name'), named('same-name')]).violations.some((entry) => entry.problem === 'DUPLICATE_CHANGE_NAME'));
  assert.ok(doc.checkSet([named('first-slice', 'absent-slice'), named('second-slice')]).violations.some((entry) => entry.problem === 'MISSING_DEPENDENCY'));
  assert.ok(doc.checkSet([named('first-slice', 'second-slice'), named('second-slice', 'first-slice')]).violations.some((entry) => entry.problem === 'DEPENDENCY_CYCLE'));
});

test('a dependency whose issue is closed is removed from Depends on and reported; an open one stays with its state', () => {
  const named = (name, depends) => documentText({ Change: change([`Change name: ${name}`, ...(depends ? [`Depends on: ${depends}`] : [])]) });
  const closed = doc.checkSet([named('first-slice', 'absent-slice')], new Map([['absent-slice', { state: 'closed', reason: null }]]));
  assert.equal(closed.ok, true);
  assert.deepEqual(closed.removed, [{ document: 1, name: 'absent-slice' }]);
  assert.match(closed.texts[0], /Depends on: None/);
  const open = doc.checkSet([named('first-slice', 'absent-slice')], new Map([['absent-slice', { state: 'open', reason: null }]]));
  assert.equal(open.ok, false);
  assert.deepEqual(open.removed, []);
  assert.deepEqual(open.dependencies, [{ document: 'first-slice', name: 'absent-slice', state: 'open', reason: null }]);
  assert.ok(open.violations.some((entry) => entry.problem === 'MISSING_DEPENDENCY'));
});

test('E4: only the closed dependency is removed; the open one stays in Depends on', () => {
  const text = documentText({ Change: change(['Change name: first-slice', 'Depends on: done-slice, open-slice']) });
  const result = doc.checkSet([text], new Map([['done-slice', { state: 'closed', reason: null }], ['open-slice', { state: 'open', reason: null }]]));
  assert.deepEqual(result.removed, [{ document: 1, name: 'done-slice' }]);
  assert.match(result.texts[0], /Depends on: open-slice\n/);
  assert.deepEqual(result.dependencies.map((entry) => entry.name), ['open-slice']);
});

test('I5/E3/E5: dependency states resolve through the origin correspondence; an unreadable provider is unknown; same-set names are not read', async () => {
  const origin = 'https://github.com/owner/repo/issues/10';
  const marker = { version: 1, platform: 'github', role: 'parent', parent: origin, slices: [
    { change_name: 'done-slice', issue: 'https://github.com/owner/repo/issues/11', depends_on: [] },
    { change_name: 'open-slice', issue: 'https://github.com/owner/repo/issues/12', depends_on: [] },
    { change_name: 'dropped-slice', issue: 'https://github.com/owner/repo/issues/13', depends_on: [] },
  ] };
  const identity = require('../sai/tools/backlog-slice-identity');
  const issues = { 10: { body: identity.encode(marker), state: 'OPEN' }, 11: { body: '', state: 'CLOSED', stateReason: 'COMPLETED' }, 12: { body: '', state: 'OPEN' }, 13: { body: '', state: 'CLOSED', stateReason: 'NOT_PLANNED' } };
  const read = [];
  const io = { run: async (command, args, input) => {
    const { number } = JSON.parse(input).variables;
    read.push(number);
    const issue = issues[number];
    return JSON.stringify({ data: { repository: { nameWithOwner: 'owner/repo', isArchived: false, issueOrPullRequest: { __typename: 'Issue', number, url: `https://github.com/owner/repo/issues/${number}`, title: 't', body: issue.body, state: issue.state, stateReason: issue.stateReason ?? null } } } });
  } };
  const named = (name, depends) => documentText({ Change: change([`Change name: ${name}`, `Depends on: ${depends}`, `Backlog origin: ${origin}`]) });
  const states = await doc.readDependencyStates([named('first-slice', 'done-slice, open-slice, dropped-slice, other-slice'), named('second-slice', 'first-slice')], io);
  assert.equal(states.get('done-slice').state, 'closed');
  assert.equal(states.get('open-slice').state, 'open');
  assert.deepEqual(states.get('dropped-slice'), { state: 'closed-undelivered', reason: 'the issue was closed as not planned' }, 'a not-planned close delivered nothing, so the dependency stays');
  assert.equal(states.get('other-slice').state, 'unknown');
  assert.equal(states.has('first-slice'), false);
  const failing = { run: async () => { throw new Error('gh is not authenticated'); } };
  const unreadable = await doc.readDependencyStates([named('first-slice', 'done-slice')], failing);
  assert.deepEqual(unreadable.get('done-slice'), { state: 'unknown', reason: 'gh is not authenticated' });
  const noOrigin = await doc.readDependencyStates([documentText({ Change: change(['Change name: first-slice', 'Depends on: done-slice']) })], failing);
  assert.equal(noOrigin.get('done-slice').state, 'unknown');
  assert.ok(!read.includes(undefined));
});

test('I6: check-set rewrites the file of a document whose closed dependency it removed', () => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'change-document-'));
  try {
    const file = path.join(dir, 'doc.md');
    fs.writeFileSync(file, documentText({ Change: change(['Change name: first-slice', 'Depends on: done-slice']) }));
    const states = path.join(dir, 'states.json');
    fs.writeFileSync(states, JSON.stringify({ 'done-slice': { state: 'closed', reason: null } }));
    const result = spawnSync(process.execPath, [toolPath, 'check-set', '--document-file', file, '--dependency-states-file', states], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout);
    assert.deepEqual(JSON.parse(result.stdout).removed, [{ document: 1, name: 'done-slice' }]);
    assert.match(fs.readFileSync(file, 'utf8'), /Depends on: None/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('E5: a file without a title line, with an empty title, or with two documents fails verify-file naming the reason', () => {
  const transfer = require('../sai/tools/subagent-reports');
  const opened = transfer.open('claude');
  try {
    const verify = (name, text, hash) => {
      const file = path.join(opened.dir, name);
      fs.writeFileSync(file, text);
      return spawnSync(process.execPath, [toolPath, 'verify-file', '--document-file', file, '--document-hash', hash ?? doc.hashDocument(text)], { encoding: 'utf8' });
    };
    const good = documentText();
    const accepted = verify('good.md', good);
    assert.equal(accepted.status, 0, accepted.stderr + accepted.stdout);
    assert.equal(JSON.parse(accepted.stdout).ok, true);
    const mismatch = verify('mismatch.md', good, '0'.repeat(64));
    assert.equal(mismatch.status, 1);
    assert.match(JSON.parse(mismatch.stdout).error, /does not match its hash/);
    const cases = [
      ['untitled.md', good.replace(/^# .*\n/, ''), /first line must be "# <title>"/],
      ['empty-title.md', good.replace(/^# .*\n/, '# \n'), /title after "# " must not be empty/],
      ['two.md', `${good}\n# Second change\n\n## Problem\nx\n`, /more than one document/],
    ];
    for (const [name, text, reason] of cases) {
      const before = fs.readFileSync(path.join(opened.dir, 'good.md'), 'utf8');
      const result = verify(name, text);
      assert.equal(result.status, 1, name);
      assert.match(JSON.parse(result.stdout).error, reason, name);
      assert.equal(fs.readFileSync(path.join(opened.dir, name), 'utf8'), text, 'verify changes nothing');
      assert.equal(before, good);
    }
    const relative = spawnSync(process.execPath, [toolPath, 'verify-file', '--document-file', 'good.md', '--document-hash', doc.hashDocument(good)], { encoding: 'utf8', cwd: opened.dir });
    assert.equal(relative.status, 1);
  } finally {
    transfer.close(opened.dir);
  }
  assert.ok(problems(doc.checkDocument('## Problem\nno title\n')).includes('MISSING_TITLE'));
  assert.ok(problems(doc.checkDocument(`${documentText()}\n# Another\n`)).includes('MULTIPLE_DOCUMENTS'));
  assert.ok(!problems(doc.checkDocument(documentText({ Scope: '```\n# not a title\n```' }))).includes('MULTIPLE_DOCUMENTS'));
});

test('E6: CRLF line endings hash like the LF text, and the hash covers the whole file', () => {
  const text = documentText();
  assert.equal(doc.hashDocument(text.replace(/\n/g, '\r\n')), doc.hashDocument(text));
  assert.equal(doc.checkDocument(text.replace(/\n/g, '\r\n')).hash, doc.checkDocument(text).hash);
  assert.notEqual(doc.hashDocument(`${text}\nextra`), doc.hashDocument(text));
  assert.deepEqual(doc.checkDocument(text.replace(/\n/g, '\r\n')).violations, []);
});

test('E8: an unknown Change key or an invalid value makes the document not dispatchable', () => {
  const bad = (lines) => doc.checkDocument(documentText({ Change: change(lines) }));
  assert.ok(problems(bad(['Change name: ok-name', 'Owner: someone'])).includes('UNKNOWN_CHANGE_KEY'));
  assert.ok(problems(bad(['Change name: Not Kebab'])).includes('INVALID_CHANGE_NAME'));
  assert.ok(problems(bad(['Change name: ok-name', 'Explore origin: claude not-a-uuid'])).includes('INVALID_EXPLORE_ORIGIN'));
  assert.ok(problems(bad(['Change name: ok-name', 'Specs: none'])).includes('INVALID_SPECS_FIELD'));
  assert.ok(problems(bad(['Change name: ok-name', 'Specs: none —'])).includes('EMPTY_SPECS_REASON'));
  assert.ok(problems(bad(['Change name: ok-name', 'Specs: some'])).includes('INVALID_SPECS_FIELD'));
  assert.ok(problems(bad(['Change name: ok-name', 'Backlog origin: https://example.com/not-an-issue'])).includes('INVALID_BACKLOG_ORIGIN'));
  assert.ok(problems(bad(['Change name: ok-name', 'Depends on: Bad Name'])).includes('DEPENDENCY_FORMAT'));
  assert.ok(problems(bad(['Change name: ok-name', 'Depends on: ok-name'])).includes('SELF_DEPENDENCY'));
  assert.ok(problems(bad(['Change name: ok-name', 'Change name: other-name'])).includes('DUPLICATE_CHANGE_KEY'));
  const proseLine = doc.checkDocument(documentText({ Change: '## Change\n\nChange name: ok-name\nthis is not a key line\n' }));
  assert.ok(problems(proseLine).includes('INVALID_CHANGE_LINE'));
  assert.equal(bad(['Change name: ok-name', 'Depends on: first-slice, second-slice']).dispatchable, true);
  assert.ok(doc.parseExploreOrigin(`claude 88a1341a-aab7-4efe-82d8-58de66098f65, 11111111-2222-3333-4444-555555555555`));
  assert.equal(doc.parseExploreOrigin('opencode 88a1341a-aab7-4efe-82d8-58de66098f65'), null);
});

test('the lexical pre-filter and the verdicts run over the whole document', () => {
  const text = documentText({ Scope: '- The banner shows the greeting text.\n- The change documents what git commit does for reviewers.' });
  const result = doc.checkDocument(text);
  assert.equal(result.ok, true);
  assert.equal(result.dispatchable, false);
  assert.deepEqual(result.flagged.map((entry) => entry.clause), ['mutating-git']);
  const line = result.flagged[0].line;
  assert.equal(text.split('\n')[line - 1].includes('git commit'), true, 'the flagged line number is the document line');
  const cleared = doc.checkDocument(text, { verdicts: [{ clause: 'mutating-git', line, evidence: 'the line documents the command', verdict: 'context' }] });
  assert.equal(cleared.dispatchable, true);
  const violation = doc.checkDocument(text, { verdicts: [{ clause: 'mutating-git', line, evidence: 'asks to run it', verdict: 'violation' }] });
  assert.equal(violation.dispatchable, false);
  assert.equal(violation.judgment.violations.length, 1);
  const unknown = doc.checkDocument(text, { verdicts: [{ clause: 'mutating-git', line, evidence: 'e', verdict: 'context' }, { clause: 'mutating-git', line: 1, evidence: 'e', verdict: 'context' }] });
  assert.equal(unknown.dispatchable, false);
  assert.equal(unknown.judgment.unknown.length, 1);
  const malformed = doc.checkDocument(text, { verdicts: [{ clause: 'mutating-git', line, verdict: 'context' }] });
  assert.equal(malformed.judgment.invalid.length, 1);
  const everyClause = documentText({ 'Implementation notes': '- I1: write tasks.md\n- I2: dispatch a worker\n- I3: edit openspec/specs/x/spec.md' });
  assert.deepEqual(doc.checkDocument(everyClause).flagged.map((entry) => entry.clause), ['planning-artifact', 'subagent-dispatch', 'published-spec-edit']);
  const metadataLine = doc.checkDocument(documentText({ Change: change(['Change name: ok-name', 'Specs: none — covers git push wording']) }));
  assert.deepEqual(metadataLine.flagged.map((entry) => entry.clause), ['mutating-git'], 'the Change section is not exempt');
});

test('the hygiene clause ids match the judgment policy', () => {
  const ids = doc.HYGIENE_CLAUSES.map((clause) => clause.id);
  assert.deepEqual(ids, ['planning-artifact', 'mutating-git', 'subagent-dispatch', 'published-spec-edit']);
  for (const id of ids) assert.ok(hygienePolicy.includes(`\`${id}\``), id);
});

test('compare reports metadata only when just the origin lines of Change changed', () => {
  const stored = documentText({ Change: change(['Change name: ok-name']) });
  const withOrigins = documentText({ Change: change(['Change name: ok-name', `Explore origin: ${EXPLORE}`]) });
  const origins = doc.compareDocuments(stored, withOrigins);
  assert.equal(origins.amend_kind, 'metadata');
  assert.deepEqual(origins.changed_fields, ['Change: Explore origin']);
  assert.deepEqual(origins.hunks, []);
  assert.equal(doc.compareDocuments(stored, stored).amend_kind, 'metadata');
  assert.deepEqual(doc.compareDocuments(stored, stored).changed_fields, []);
  const edited = documentText({ Goal: 'A different goal.', Change: change(['Change name: ok-name']) });
  const goal = doc.compareDocuments(stored, edited);
  assert.equal(goal.amend_kind, null, 'a content hunk awaits its verdict');
  assert.deepEqual(goal.changed_fields, ['Goal']);
  const judged = (verdict) => (result) => ({ comparison_hash: result.comparison_hash, verdicts: result.hunks.map((hunk) => ({ hunk: hunk.id, verdict })) });
  assert.equal(doc.compareDocuments(stored, edited, judged('content')(goal)).amend_kind, 'content');
  const renamed = documentText({ Change: change(['Change name: other-name']) });
  assert.equal(doc.compareDocuments(stored, renamed).hunks[0].field, 'Change: Change name');
  const retitled = doc.compareDocuments(stored, stored.replace('# Show', '# Display'));
  assert.deepEqual(retitled.hunks.map((hunk) => [hunk.field, hunk.stored, hunk.amended]), [['Title', 'Show', 'Display']]);
});

test('the issue-intake section reading keeps its stage state, open questions, and seed', () => {
  const read = doc.readIssue(documentText({ 'Open questions': '- Q1: Does E1 hold for an empty greeting?', Maturity: 'Edge cases agreed' }));
  assert.equal(read.maturity, 'Edge cases agreed');
  assert.equal(read.ready_to_propose_form, false);
  assert.equal(read.sections['explore-change'].status, 'present');
  assert.equal(read.sections['review-edge-cases'].status, 'present');
  assert.equal(read.open_questions.length, 1);
  assert.deepEqual(read.seed, {
    sections: {
      'explore-change': { state: 'agreed' },
      'review-edge-cases': { state: 'open' },
      'implementation-details': { state: 'agreed' },
    },
  }, 'the seed records only each section state');
  const none = doc.readIssue(documentText({ 'Edge cases': '- None.' }));
  assert.equal(none.sections['review-edge-cases'].status, 'explicitly-empty');
  assert.deepEqual(none.seed.sections['review-edge-cases'], { state: 'agreed' });
  const missing = doc.readIssue('## Problem\nNot agreed yet.\n');
  for (const stage of ['explore-change', 'review-edge-cases', 'implementation-details']) {
    assert.deepEqual(missing.seed.sections[stage], { state: 'open' }, stage);
  }
  assert.equal(doc.readIssue(documentText()).ready_to_propose_form, true);
  const html = doc.readIssue('<h2>Problem</h2><p>p</p><h2>Goal</h2><p>g</p><h2>Scope</h2><ul><li>s</li></ul><h2>Maturity</h2><p>Ready to propose.</p>');
  assert.equal(html.ready_to_propose_form, true);
  const empty = doc.readIssue('## Problem\nNot agreed yet.\n');
  assert.equal(empty.sections['explore-change'].status, 'absent');
});

test('the command line checks, hashes, compares, and reads sections', () => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'change-document-'));
  try {
    const file = path.join(dir, 'doc.md');
    const text = documentText();
    fs.writeFileSync(file, text);
    const run = (args, input) => spawnSync(process.execPath, [toolPath, ...args], { encoding: 'utf8', input });
    const check = run(['check', '--document-file', file]);
    assert.equal(check.status, 0, check.stdout);
    assert.equal(JSON.parse(check.stdout).dispatchable, true);
    const hashed = run(['hash', '--document-file', file]);
    assert.equal(JSON.parse(hashed.stdout).hash, doc.hashDocument(text));
    const bad = path.join(dir, 'bad.md');
    fs.writeFileSync(bad, documentText({ Maturity: 'Idea' }));
    const failed = run(['check', '--document-file', bad]);
    assert.equal(failed.status, 1);
    assert.ok(JSON.parse(failed.stdout).violations.some((entry) => entry.problem === 'MATURITY_NOT_READY'));
    const flaggedFile = path.join(dir, 'flagged.md');
    const flaggedText = documentText({ Scope: '- The change documents git push for reviewers.' });
    fs.writeFileSync(flaggedFile, flaggedText);
    const pending = run(['check', '--document-file', flaggedFile]);
    assert.equal(pending.status, 1);
    const line = JSON.parse(pending.stdout).flagged[0].line;
    const verdicts = path.join(dir, 'verdicts.json');
    fs.writeFileSync(verdicts, JSON.stringify([{ clause: 'mutating-git', line, evidence: 'documents the command', verdict: 'context' }]));
    assert.equal(run(['check', '--document-file', flaggedFile, '--verdicts-file', verdicts]).status, 0);
    fs.writeFileSync(verdicts, 'not json');
    const unparseable = run(['check', '--document-file', flaggedFile, '--verdicts-file', verdicts]);
    assert.equal(unparseable.status, 1);
    assert.ok(JSON.parse(unparseable.stdout).violations.some((entry) => entry.problem === 'VERDICTS_UNPARSEABLE'));
    const set = run(['check-set', '--document-file', file, '--document-file', bad]);
    assert.equal(set.status, 1);
    const compared = run(['compare', '--stored-file', file, '--document-file', file]);
    assert.equal(JSON.parse(compared.stdout).amend_kind, 'metadata');
    const sections = run(['sections'], '## Problem\np\n\n## Goal\ng\n\n## Scope\n- s\n\n## Maturity\nIdea\n');
    assert.equal(JSON.parse(sections.stdout).maturity, 'Idea');
    assert.equal(run(['check']).status, 2);
    assert.equal(run(['check', '--document-file', path.join(dir, 'missing.md')]).status, 2);
    assert.equal(run(['unknown']).status, 2);
    assert.equal(run(['check', '--nope']).status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('compose writes the literal issue text with the settled Change lines', () => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'change-document-'));
  try {
    const issue = documentText({ Change: null });
    const issueFile = path.join(dir, 'issue.md');
    const outputFile = path.join(dir, 'composed.md');
    fs.writeFileSync(issueFile, issue);
    const run = (args) => spawnSync(process.execPath, [toolPath, ...args], { encoding: 'utf8' });
    const result = run([
      'compose', '--input-file', issueFile,
      '--backlog-origin', 'https://github.com/owner/repo/issues/12',
      '--change-name', 'greeting-banner',
      '--explore-origin', EXPLORE,
      '--explore-origin', 'opencode ses_de1c29264fferEp1LOli9vp1In',
      '--specs', 'none — documentation only',
      '--declared-clean',
      '--output-file', outputFile,
    ]);
    assert.equal(result.status, 0, result.stderr);
    const reference = JSON.parse(result.stdout);
    assert.deepEqual(Object.keys(reference).sort(), ['document_file', 'hash']);
    assert.equal(reference.document_file, outputFile);
    const composed = fs.readFileSync(outputFile, 'utf8');
    assert.equal(reference.hash, doc.hashDocument(composed));
    assert.match(composed, /## Additional notes\n\nThe user declared that the issue has no drift from the current code without validating it\.\n/);
    assert.match(composed, /- Change name: greeting-banner\n- Depends on: None\n- Backlog origin: https:\/\/github\.com\/owner\/repo\/issues\/12\n- Explore origin: claude 88a1341a-aab7-4efe-82d8-58de66098f65, opencode ses_de1c29264fferEp1LOli9vp1In\n- Specs: none — documentation only\n$/);
    assert.equal(composed.indexOf('## Additional notes') < composed.indexOf('## Open questions'), true);
    const checked = doc.checkDocument(composed);
    assert.deepEqual(checked.violations, []);
    assert.equal(checked.dispatchable, true);
    assert.equal(checked.name, 'greeting-banner');
    assert.deepEqual(checked.change.explore_origin, ['88a1341a-aab7-4efe-82d8-58de66098f65', 'ses_de1c29264fferEp1LOli9vp1In']);
    assert.equal(checked.change.skip_specs, true);
    assert.match(composed, /## Problem\nThe greeting is easy to miss\./);
    assert.match(composed, /## Scope\n- The banner shows the greeting text\./);
    assert.match(composed, /## Maturity\nReady to propose/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('compose replaces an existing Change section, keeps every inherited line, and omits absent options', () => {
  const issue = documentText({ Change: change(['Change name: existing-name', 'Depends on: earlier-slice', `Explore origin: ${EXPLORE}`]) });
  const composed = doc.composeChangeDocument(issue, { backlogOrigin: 'https://github.com/owner/repo/issues/12' });
  assert.equal((composed.match(/## Change/g) || []).length, 1);
  assert.ok(composed.startsWith(issue.slice(0, issue.indexOf('## Change')).trimEnd()), 'the text before Change stays literal');
  assert.match(composed, /- Change name: existing-name\n- Depends on: earlier-slice\n- Backlog origin: https:\/\/github\.com\/owner\/repo\/issues\/12\n- Explore origin: claude 88a1341a-aab7-4efe-82d8-58de66098f65\n$/);
  assert.doesNotMatch(composed, /Specs:/);
  assert.doesNotMatch(composed, /Additional notes/);
  assert.equal(doc.checkDocument(composed).dispatchable, true);
  const appended = doc.composeChangeDocument(documentText({ 'Additional notes': 'Existing context.' }), {
    backlogOrigin: 'https://github.com/owner/repo/issues/12',
    changeName: 'greeting-banner',
    declaredClean: true,
  });
  assert.match(appended, /## Additional notes\nExisting context\.\n\nThe user declared that the issue has no drift from the current code without validating it\./);
});

test('compose without a backlog origin writes no Backlog origin line, for an issue pasted or read from a file', () => {
  const composed = doc.composeChangeDocument(documentText({ Change: null }), { changeName: 'greeting-banner' });
  assert.match(composed, /- Change name: greeting-banner\n- Depends on: None\n$/);
  assert.doesNotMatch(composed, /Backlog origin:/);
  assert.equal(doc.checkDocument(composed).dispatchable, true);
});

test('Creates takes comma-separated backticked references, and compose keeps it', () => {
  const valid = documentText({ Change: change(['Change name: greeting-banner', 'Creates: `src/banner.js`, `BannerView`']) });
  assert.equal(doc.checkDocument(valid).dispatchable, true);
  assert.deepEqual(doc.readIssue(valid).change.creates, ['src/banner.js', 'BannerView']);
  const composed = doc.composeChangeDocument(valid, { backlogOrigin: 'https://github.com/owner/repo/issues/12' });
  assert.match(composed, /\n- Creates: `src\/banner\.js`, `BannerView`\n$/);
  assert.equal(doc.checkDocument(composed).dispatchable, true);
  for (const value of ['src/banner.js', '`src/banner.js`,', '``', 'None']) {
    const invalid = documentText({ Change: change(['Change name: greeting-banner', `Creates: ${value}`]) });
    assert.ok(doc.checkDocument(invalid).violations.some((entry) => entry.problem === 'INVALID_CREATES'), value);
  }
});

test('compose rejects an invalid origin, name, Explore origin, and Specs value as usage errors', () => {
  const issue = documentText({ Change: null });
  const usage = (options) => assert.throws(() => doc.composeChangeDocument(issue, options), (error) => error.usage === true);
  usage({ backlogOrigin: 'https://example.com/not-an-issue', changeName: 'greeting-banner' });
  usage({ backlogOrigin: 'https://github.com/owner/repo/issues/12', changeName: 'Not Kebab' });
  usage({ backlogOrigin: 'https://github.com/owner/repo/issues/12', changeName: 'greeting-banner', exploreOrigins: ['claude not-a-uuid'] });
  usage({ backlogOrigin: 'https://github.com/owner/repo/issues/12', changeName: 'greeting-banner', specs: 'none' });
  usage({ backlogOrigin: 'https://github.com/owner/repo/issues/12', changeName: 'greeting-banner', specs: 'none —' });
  usage({ backlogOrigin: 'https://github.com/owner/repo/issues/12', changeName: 'greeting-banner', specs: 'Specs: none — documentation only' });
});

test('issue-format.md defines the change document format the tool enforces', () => {
  const headings = [...policy.matchAll(/^### (.+) — (mandatory|optional)$/gm)].map((match) => match[1]);
  const expected = doc.SECTIONS.filter((section) => section.name !== 'Change').map((section) => section.name);
  assert.deepEqual(headings, expected);
  for (const key of doc.CHANGE_KEYS) assert.ok(policy.includes(`\`${key}:\``), key);
  assert.match(policy, /^## Change document/m);
  assert.match(policy, /sai\/tools\/change-document\.js/);
  assert.match(policy, /^### Change — required to dispatch$/m);
  for (const value of doc.MATURITY_VALUES) assert.ok(policy.includes(`- \`${value}\`:`), value);
  for (const name of doc.MANDATORY_SECTIONS) assert.ok(policy.includes(`### ${name} — mandatory`), name);
});

test('check-set reads dependency issues through the bounded backlog process runner, never an unbounded child process', () => {
  const source = fs.readFileSync(toolPath, 'utf8');
  const runner = source.slice(source.indexOf('function githubIo()'), source.indexOf('async function cli('));
  assert.match(runner, /require\('\.\/backlog-process'\)/);
  assert.match(runner, /runProcess\(/);
  assert.doesNotMatch(runner, /execFile/);
});

const os = require('node:os');
const usageKit = require('../sai/tools/usage');

function scratchDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'change-document-'));
}

/** A slice of a two-document set: I1 belongs to the first slice and I2 to the second. */
function sliceText(name, { inScope, outOfScope, depends = 'None', extra = {} }) {
  return documentText({
    'Implementation notes': inScope,
    'Out-of-scope implementation notes': outOfScope,
    Change: change([`Change name: ${name}`, `Depends on: ${depends}`]),
    ...extra,
  });
}
const I1 = '- I1: The banner reuses the existing renderer.';
const I2 = '- I2: The banner hides on small screens.';
const goodPair = () => [
  sliceText('first-slice', { inScope: I1, outOfScope: I2 }),
  sliceText('second-slice', { inScope: I2, outOfScope: I1, depends: 'first-slice' }),
];

test('compose keeps every inherited Change line, and its flags override or merge', () => {
  const ORIGIN = 'https://github.com/owner/repo/issues/7';
  const OTHER = 'https://github.com/owner/repo/issues/12';
  const issue = documentText({ Change: change([
    'Change name: greeting-banner', 'Depends on: earlier-slice', `Backlog origin: ${ORIGIN}`,
    'Explore origin: opencode ses_a1, ses_b2', 'Specs: none — documentation only', 'Creates: `src/banner.js`',
  ]) });
  const kept = doc.composeChangeDocument(issue);
  assert.match(kept, /- Change name: greeting-banner\n- Depends on: earlier-slice\n- Backlog origin: https:\/\/github\.com\/owner\/repo\/issues\/7\n- Explore origin: opencode ses_a1, ses_b2\n- Specs: none — documentation only\n- Creates: `src\/banner\.js`\n$/);
  const overridden = doc.composeChangeDocument(issue, {
    backlogOrigin: OTHER,
    specs: 'none — tooling only',
    exploreOrigins: [`opencode ses_b2, ${EXPLORE}`, EXPLORE, 'opencode ses_c3'],
  });
  assert.match(overridden, /- Backlog origin: https:\/\/github\.com\/owner\/repo\/issues\/12\n/);
  assert.match(overridden, /- Specs: none — tooling only\n/);
  assert.match(overridden, /- Explore origin: opencode ses_a1, ses_b2, claude 88a1341a-aab7-4efe-82d8-58de66098f65, opencode ses_c3\n/, 'the prefix-less inherited entry stays as written; known ids are skipped; each appended entry names its harness');
  assert.equal(doc.checkDocument(overridden).ok, true);
  assert.deepEqual(doc.checkDocument(overridden).change.explore_origin, ['ses_a1', 'ses_b2', '88a1341a-aab7-4efe-82d8-58de66098f65', 'ses_c3']);
  assert.equal(doc.mergeExploreOrigin(null, []), null);
  assert.equal(doc.mergeExploreOrigin(null, [`${EXPLORE}, opencode ses_x`]), `${EXPLORE}, opencode ses_x`);
  assert.throws(() => doc.mergeExploreOrigin(null, ['ses_x']), (error) => error.usage === true);
});

test('compose --help: each content example composes a checkable document, and a full list value merges without duplicates', () => {
  const dir = scratchDir();
  try {
    for (const { invocation, text } of doc.USAGE.subcommands.compose.content) {
      fs.writeFileSync(path.join(dir, 'issue.md'), text);
      const result = spawnSync(process.execPath, [toolPath, ...usageKit.exampleArguments(invocation)], { encoding: 'utf8', cwd: dir });
      assert.equal(result.status, 0, result.stderr);
      const composed = fs.readFileSync(path.join(dir, 'document.md'), 'utf8');
      assert.deepEqual(Object.keys(JSON.parse(result.stdout)).sort(), ['document_file', 'hash']);
      assert.deepEqual(doc.checkDocument(composed).violations, [], invocation);
      if (/--explore-origin/.test(invocation)) assert.match(composed, /- Explore origin: opencode ses_0123456789abcdef, claude 88a1341a-aab7-4efe-82d8-58de66098f65\n/);
    }
    const help = spawnSync(process.execPath, [toolPath, 'compose', '--help'], { encoding: 'utf8' });
    assert.match(help.stdout, /full list/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('check --help: the dispatchable example passes check, and the verdicts example clears the flagged variant', () => {
  const help = spawnSync(process.execPath, [toolPath, 'check', '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  for (const line of doc.DISPATCHABLE_EXAMPLE.trimEnd().split('\n')) assert.ok(help.stdout.includes(`    ${line}`.trimEnd()), line);
  assert.ok(help.stdout.includes(JSON.stringify(doc.VERDICTS_EXAMPLE, null, 2).split('\n')[2].trim()));
  for (const clause of doc.HYGIENE_CLAUSES) assert.ok(help.stdout.includes(clause.id), clause.id);
  const dir = scratchDir();
  try {
    const run = (...args) => spawnSync(process.execPath, [toolPath, 'check', ...args], { encoding: 'utf8' });
    const file = path.join(dir, 'document.md');
    fs.writeFileSync(file, doc.DISPATCHABLE_EXAMPLE);
    const clean = run('--document-file', file);
    assert.equal(clean.status, 0, clean.stdout);
    assert.equal(JSON.parse(clean.stdout).dispatchable, true);
    const lines = doc.DISPATCHABLE_EXAMPLE.split('\n');
    lines[doc.FLAGGED_EXAMPLE_LINE.line - 1] = doc.FLAGGED_EXAMPLE_LINE.text;
    fs.writeFileSync(file, lines.join('\n'));
    const pending = JSON.parse(run('--document-file', file).stdout);
    assert.deepEqual(pending.flagged, doc.VERDICTS_EXAMPLE.map(({ line, clause }) => ({ line, clause })));
    assert.equal(pending.dispatchable, false);
    const verdicts = path.join(dir, 'verdicts.json');
    fs.writeFileSync(verdicts, JSON.stringify(doc.VERDICTS_EXAMPLE));
    const cleared = run('--document-file', file, '--verdicts-file', verdicts);
    assert.equal(cleared.status, 0, cleared.stdout);
    assert.equal(JSON.parse(cleared.stdout).dispatchable, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('D9: a set of two or more documents covers every I# once per document, in order, with one text', () => {
  const checkSet = (texts) => doc.checkSet(texts, new Map(), { coverage: true });
  assert.deepEqual(checkSet(goodPair()).violations, []);
  const problemsOf = (texts) => checkSet(texts).violations.map((entry) => entry.problem);
  const uncovered = [sliceText('first-slice', { inScope: I1 }), sliceText('second-slice', { inScope: I2, outOfScope: I1, depends: 'first-slice' })];
  const result = checkSet(uncovered);
  assert.equal(result.ok, false);
  assert.equal(doc.checkSet(uncovered).ok, true, 'a publication read of a stored set leaves the coverage rules out');
  const entry = result.violations.find((item) => item.problem === 'IMPLEMENTATION_ITEM_NOT_COVERED');
  assert.equal(entry.document, 1);
  assert.match(entry.detail, /I2/);
  const disordered = [sliceText('first-slice', { inScope: `${I2}\n${I1}` }), sliceText('second-slice', { inScope: I2, outOfScope: I1, depends: 'first-slice' })];
  assert.ok(problemsOf(disordered).includes('IMPLEMENTATION_ITEM_ORDER'));
  const reworded = [sliceText('first-slice', { inScope: I1, outOfScope: '- I2: The banner hides on phones.' }), sliceText('second-slice', { inScope: I2, outOfScope: I1, depends: 'first-slice' })];
  const differs = checkSet(reworded).violations.filter((item) => item.problem === 'IMPLEMENTATION_ITEM_TEXT_DIFFERS');
  assert.equal(differs.length, 1);
  assert.equal(differs[0].document, 2);
  assert.deepEqual(checkSet([sliceText('only-change', { inScope: `${I2}\n${I1}` })]).violations, [], 'a single change has no set-level item rules');
});

test('check-set --slice checks a lone document as a slice, without the set-level item rules', () => {
  const member = goodPair()[1];
  const sliced = doc.checkSet([member], new Map([['first-slice', { state: 'closed', reason: null }]]), { slice: true, coverage: true });
  assert.deepEqual(sliced.violations, [], 'no dependency, UNOWNED, or coverage violation for a lone member');
  assert.deepEqual(sliced.removed, [], 'a lone member keeps its Depends on, even on a closed dependency');
  assert.deepEqual(sliced.dependencies, []);
  assert.equal(sliced.ok, true);
  const empty = doc.checkSet([documentText({ 'Implementation notes': null })], new Map(), { slice: true });
  assert.ok(empty.documents[0].violations.some((entry) => entry.problem === 'NO_IMPLEMENTATION_ITEM'));
  assert.equal(doc.checkSet([documentText({ 'Implementation notes': null })]).ok, true);
});

test('check-set pairs each verdicts file with its document, adds references with --cwd, and reports a dispatchable single change', () => {
  const dir = scratchDir();
  try {
    fs.mkdirSync(path.join(dir, 'src'));
    fs.writeFileSync(path.join(dir, 'src', 'present.js'), 'x\n');
    const run = (args) => spawnSync(process.execPath, [toolPath, 'check-set', ...args], { encoding: 'utf8', cwd: dir });
    const single = path.join(dir, 'single.md');
    fs.writeFileSync(single, documentText({ Scope: '- Uses `src/present.js` and `src/missing.js` and creates `src/banner.js`.', Change: change(['Change name: greeting-banner', 'Creates: `src/banner.js`']) }));
    const one = run(['--document-file', single, '--cwd', dir]);
    assert.equal(one.status, 0, one.stdout + one.stderr);
    const result = JSON.parse(one.stdout);
    assert.equal(result.ok, true);
    assert.equal(result.dispatchable, true);
    assert.deepEqual(result.documents[0].references.missing, [{ kind: 'path', ref: 'src/missing.js', section: 'Scope' }], 'a missing reference never flips ok');
    assert.equal(result.documents[0].references.checked, 2);
    assert.equal(JSON.parse(run(['--document-file', single]).stdout).documents[0].references, undefined, 'no references without --cwd');

    const [first, second] = goodPair();
    const flaggedSecond = second.replace('- The banner shows the greeting text.', '- The banner explains what git commit does.');
    const files = ['first.md', 'second.md'].map((name) => path.join(dir, name));
    fs.writeFileSync(files[0], first);
    fs.writeFileSync(files[1], flaggedSecond);
    const line = doc.checkDocument(flaggedSecond).flagged[0].line;
    const verdicts = path.join(dir, 'second.verdicts.json');
    fs.writeFileSync(verdicts, JSON.stringify([{ clause: 'mutating-git', line, evidence: 'Describes the command.', verdict: 'context' }]));
    const pending = run(['--document-file', files[0], '--document-file', files[1]]);
    assert.equal(pending.status, 1);
    const pendingResult = JSON.parse(pending.stdout);
    assert.equal(pendingResult.ok, true, 'ok stays structural');
    assert.equal(pendingResult.dispatchable, false);
    assert.deepEqual(pendingResult.documents[1].judgment.pending, [{ line, clause: 'mutating-git' }]);
    const cleared = run(['--document-file', files[0], '--document-file', files[1], '--verdicts-file', verdicts]);
    assert.equal(cleared.status, 0, cleared.stdout);
    assert.equal(JSON.parse(cleared.stdout).documents[1].dispatchable, true);
    const misplaced = run(['--document-file', files[0], '--verdicts-file', verdicts, '--document-file', files[1]]);
    assert.equal(misplaced.status, 1, 'a verdict paired with the wrong document clears nothing');
    assert.equal(run(['--verdicts-file', verdicts, '--document-file', files[0]]).status, 2, 'an orphan verdicts file is a usage error');
    assert.equal(run(['--document-file', files[0], '--verdicts-file', verdicts, '--verdicts-file', verdicts]).status, 2);
    assert.equal(run(['--document-file', files[0], '--cwd', path.join(dir, 'absent')]).status, 2);
    fs.writeFileSync(verdicts, 'not json');
    const unparseable = JSON.parse(run(['--document-file', files[0], '--document-file', files[1], '--verdicts-file', verdicts]).stdout);
    assert.ok(unparseable.documents[1].violations.some((entry) => entry.problem === 'VERDICTS_UNPARSEABLE'));
    assert.equal(unparseable.ok, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  // A root the precheck cannot resolve makes it fail: the failure is reported, never thrown.
  const referenced = documentText({ Scope: '- Uses `src/present.js`.' });
  const failed = doc.checkSet([referenced], new Map(), { cwd: Symbol('unresolvable') });
  assert.deepEqual(Object.keys(failed.documents[0].references).sort(), ['error', 'missing', 'unchecked']);
  assert.equal(failed.documents[0].references.unchecked, null);
  assert.equal(failed.ok, true, 'a failed precheck never flips ok');
});

test('check-set --help: the example invocations run, and the example output has the shape of a real result', () => {
  const dir = scratchDir();
  try {
    const [first, second] = goodPair();
    fs.writeFileSync(path.join(dir, 'slice-1.md'), first);
    fs.writeFileSync(path.join(dir, 'slice-2.md'), second);
    fs.writeFileSync(path.join(dir, 'document.md'), documentText());
    for (const name of ['slice-1.verdicts.json', 'slice-2.verdicts.json', 'verdicts.json']) fs.writeFileSync(path.join(dir, name), '[]');
    const results = doc.USAGE.subcommands['check-set'].examples.map((example) => {
      const args = usageKit.exampleArguments(example);
      // A lone --slice member reads no dependency state, so the example runs without a provider.
      const result = spawnSync(process.execPath, [toolPath, ...args], { encoding: 'utf8', cwd: dir });
      assert.notEqual(result.status, 2, `${example}: ${result.stderr}`);
      return JSON.parse(result.stdout);
    });
    assert.equal(results[0].dispatchable, true, JSON.stringify(results[0].violations));
    assert.equal(results[1].dispatchable, true);
    assert.equal(results[2].dispatchable, true, JSON.stringify(results[2].violations));
    const example = doc.CHECK_SET_OUTPUT_EXAMPLE;
    assert.deepEqual(Object.keys(results[0]).sort(), Object.keys(example).sort());
    for (const shown of example.documents) assert.deepEqual(Object.keys(results[0].documents[0]).sort(), Object.keys(shown).sort());
    assert.deepEqual(Object.keys(results[0].documents[0].judgment).sort(), Object.keys(example.documents[0].judgment).sort());
    assert.deepEqual(Object.keys(results[0].documents[0].references).sort(), Object.keys(example.documents[0].references).sort());
    const help = spawnSync(process.execPath, [toolPath, 'check-set', '--help'], { encoding: 'utf8' });
    const shown = help.stdout.slice(help.stdout.indexOf('Example output'), help.stdout.indexOf('\nExamples:')).split('\n').slice(1).join('\n');
    assert.deepEqual(JSON.parse(shown), example, 'the example output in the help parses back to the declared example');
    for (const problem of ['IMPLEMENTATION_ITEM_NOT_COVERED', 'IMPLEMENTATION_ITEM_ORDER', 'IMPLEMENTATION_ITEM_TEXT_DIFFERS', 'UNOWNED_IMPLEMENTATION_ITEM', 'INVALID_CREATES', '--slice']) assert.ok(help.stdout.includes(problem), problem);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/** A repository fixture beside a transfer directory that holds a verified document citing `notes`. */
function watchPathsFixture(notes) {
  const transfer = require('../sai/tools/subagent-reports');
  const root = scratchDir();
  fs.mkdirSync(path.join(root, 'sai', 'tools'), { recursive: true });
  fs.mkdirSync(path.join(root, 'docs'));
  fs.writeFileSync(path.join(root, 'AGENTS.md'), '# Agents\n');
  fs.writeFileSync(path.join(root, 'Makefile'), 'all:\n');
  const opened = transfer.open('claude');
  const text = documentText({ 'Implementation notes': notes });
  const file = path.join(opened.dir, 'document.md');
  fs.writeFileSync(file, text);
  return {
    root, file, hash: doc.hashDocument(text), scratch: path.join(root, 'run', 'scratch-implementer'), output: path.join(root, 'run-paths.json'),
    close: () => { transfer.close(opened.dir); fs.rmSync(root, { recursive: true, force: true }); },
  };
}

function runWatchPaths(fixture, overrides = {}) {
  const args = { '--document-file': fixture.file, '--document-hash': fixture.hash, '--scratch': fixture.scratch, '--output-file': fixture.output, '--cwd': fixture.root, ...overrides };
  return spawnSync(process.execPath, [toolPath, 'watch-paths', ...Object.entries(args).flat()], { encoding: 'utf8' });
}

test('watch-paths lists the directory of each cited path, the root and nearest-parent rules, and the scratch folder', () => {
  const fixture = watchPathsFixture([
    '- I1: Extend `sai/tools/subagent-reports.js:41-57` and add `sai/tools/new/feature.js`.',
    '- I2: Update `AGENTS.md`, `Makefile`, `docs`, `docs/guide.md:3:7`, and `brand/new/thing.js`.',
    '- I3: Not paths: `--cwd`, `https://example.com/a.js`, `../outside.js`, `/etc/passwd`, `<path>`, `/sai-build`, `two words.js`, `renderBanner`.',
    '```',
    'fenced `fenced/only.js` stays out',
    '```',
  ].join('\n'));
  try {
    const result = runWatchPaths(fixture);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    const expected = [fixture.scratch, 'AGENTS.md', 'Makefile', 'brand/new/thing.js', 'docs', 'sai/tools'].sort();
    assert.deepEqual(JSON.parse(result.stdout), { ok: true, output_file: fixture.output, paths: expected });
    assert.deepEqual(JSON.parse(fs.readFileSync(fixture.output, 'utf8')), expected);
    const absolute = doc.watchPaths(`See \`${path.join(fixture.root, 'sai', 'tools', 'x.js')}\` and \`./AGENTS.md\`.`, { root: fixture.root, scratch: 'scratch' });
    assert.deepEqual(absolute, ['AGENTS.md', 'sai/tools', 'scratch']);
  } finally {
    fixture.close();
  }
});

test('watch-paths fails like verify-file on a hash mismatch and writes nothing', () => {
  const fixture = watchPathsFixture('- I1: Extend `sai/tools/subagent-reports.js`.');
  try {
    const result = runWatchPaths(fixture, { '--document-hash': '0'.repeat(64) });
    assert.equal(result.status, 1);
    assert.equal(JSON.parse(result.stdout).ok, false);
    assert.match(JSON.parse(result.stdout).error, /does not match its hash/);
    assert.equal(fs.existsSync(fixture.output), false);
    const noCwd = runWatchPaths(fixture, { '--cwd': path.join(fixture.root, 'missing') });
    assert.equal(noCwd.status, 2);
  } finally {
    fixture.close();
  }
});

test('watch-paths --help: the example invocation runs with real paths in place of its placeholders', () => {
  const fixture = watchPathsFixture('- I1: Extend `sai/tools/subagent-reports.js:41-57` and `AGENTS.md`.');
  try {
    const [example] = doc.USAGE.subcommands['watch-paths'].examples;
    const help = spawnSync(process.execPath, [toolPath, 'watch-paths', '--help'], { encoding: 'utf8' });
    assert.ok(help.stdout.includes(example), 'the help shows the declared example');
    const real = { '--document-file': fixture.file, '--document-hash': fixture.hash, '--scratch': fixture.scratch, '--output-file': fixture.output };
    const args = usageKit.exampleArguments(example).map((arg, index, all) => real[all[index - 1]] ?? arg);
    assert.ok(args.includes('--cwd') && args[args.indexOf('--cwd') + 1] === '.', 'the example keeps --cwd .');
    const result = spawnSync(process.execPath, [toolPath, ...args], { encoding: 'utf8', cwd: fixture.root });
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.deepEqual(JSON.parse(result.stdout).paths, [fixture.scratch, 'AGENTS.md', 'sai/tools'].sort());
  } finally {
    fixture.close();
  }
});
