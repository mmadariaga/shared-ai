'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const invocation = require('../sai/tools/invocation');
const usage = require('../sai/tools/usage');
const transfer = require('../sai/tools/transfer');
const changeDocument = require('../sai/tools/change-document');

const ISSUE = 'https://github.com/owner/repo/issues/7';
const PUBLISH_PLAN = 'Cannot start /sai-plan: --publish takes yes, no or draft.';
const EXPERT_PLAN = 'Cannot start /sai-plan: --expert takes no, auto or ask.';

const plan = (...external) => invocation.parse(['plan', '--', ...external]);
const build = (...external) => invocation.parse(['build', '--', ...external]);
const directBuild = (...external) => invocation.parse(['direct-build', '--', ...external]);

// A stored change document in a real transfer directory, so verifyDocumentFile accepts its location.
function storedDocument(text, { name = 'document.md' } = {}) {
  const { dir } = transfer.open('claude');
  const file = path.join(dir, name);
  fs.writeFileSync(file, text, 'utf8');
  return { dir, file, hash: changeDocument.hashDocument(text) };
}

const DOCUMENT = '# Plan demo\n\n## Goal\nDemo.\n\n## Change\n- Change name: plan-demo\n';

function runMain(argv) {
  const out = [];
  const err = [];
  const code = invocation.main(argv, { stdout: { write: chunk => out.push(chunk) }, stderr: { write: chunk => err.push(chunk) } });
  let json = null;
  try { json = JSON.parse(out.join('')); } catch { /* help text */ }
  return { code, stdout: out.join(''), stderr: err.join(''), json };
}

test('the usage declaration lints clean and every help example runs through the real parser', () => {
  assert.deepEqual(usage.lint(invocation.USAGE), []);
  const outcomes = {};
  for (const [name, entry] of Object.entries(invocation.USAGE.subcommands)) {
    for (const example of entry.examples) outcomes[example] = runMain(usage.exampleArguments(example));
    assert.ok(entry.examples.length, name);
  }
  const results = Object.values(outcomes);
  // The reference examples name files that do not exist: they pass classification and stop at verification.
  for (const result of results) {
    if (result.json.ok) continue;
    assert.match(result.json.message, /does not verify against --document-hash|^Cannot start \/sai-direct-build/);
  }
  const forms = results.filter(result => result.json.ok && result.json.form).map(result => result.json.form);
  assert.deepEqual(forms.sort(), ['name', 'pasted', 'url']);
  const referenceExample = invocation.USAGE.subcommands.plan.examples.find(example => example.includes('--document-file'));
  assert.match(outcomes[referenceExample].json.message, /^Cannot start \/sai-plan: the document file does not verify against --document-hash/);
  const buildExample = runMain(usage.exampleArguments(invocation.USAGE.subcommands.build.examples[0])).json;
  assert.deepEqual(buildExample, { ok: true, arguments: ['add-dark-mode'], publish: 'draft', expert: null, parent_branch: 'main' });
  const directExample = runMain(usage.exampleArguments(invocation.USAGE.subcommands['direct-build'].examples[0])).json;
  assert.equal(directExample.ok, true);
  assert.equal(directExample.expert, 'ask');
});

test('plan classifies the four input forms with their own fields', () => {
  assert.deepEqual(plan('add-dark-mode'), { ok: true, form: 'name', change_name: 'add-dark-mode', publish: null, expert: null, unclassified: [] });
  assert.deepEqual(plan(ISSUE), { ok: true, form: 'url', url: ISSUE, publish: null, expert: null, unclassified: [] });
  assert.deepEqual(invocation.parse(['plan', '--pasted-document', '--change-name', 'add-dark-mode', '--']),
    { ok: true, form: 'pasted', change_name: 'add-dark-mode', publish: null, expert: null, unclassified: [] });
  const stored = storedDocument(DOCUMENT);
  try {
    assert.deepEqual(plan('--document-hash', stored.hash, '--document-file', stored.file),
      { ok: true, form: 'reference', change_name: 'plan-demo', document_file: stored.file, hash: stored.hash, publish: null, expert: null, unclassified: [] });
  } finally {
    fs.rmSync(stored.dir, { recursive: true, force: true });
  }
});

test('plan: an absent flag is null, never a negative answer, and draft is yes', () => {
  assert.equal(plan('x').publish, null);
  assert.equal(plan('x').expert, null);
  assert.equal(plan('x', '--publish', 'draft').publish, 'yes');
  assert.equal(plan('x', '--publish=draft').publish, 'yes');
  assert.equal(plan('x', '--publish', 'no').publish, 'no');
  assert.equal(plan('x', '--expert=ask').expert, 'ask');
});

test('bare --publish: at the end or before an option it is yes; while input is pending it leaves the next word as input', () => {
  assert.equal(plan('x', '--publish').publish, 'yes');
  assert.equal(plan('x', '--publish', '--expert', 'no').publish, 'yes');
  const pending = plan('--publish', 'add-dark-mode');
  assert.equal(pending.publish, 'yes');
  assert.equal(pending.change_name, 'add-dark-mode');
  assert.deepEqual(plan('add-dark-mode', '--publish', 'maybe'), { ok: false, message: PUBLISH_PLAN });
  assert.deepEqual(plan('x', '--publish=maybe'), { ok: false, message: PUBLISH_PLAN });
  assert.deepEqual(plan('x', '--publish', 'no', '--publish', 'yes'), { ok: false, message: PUBLISH_PLAN });
  assert.deepEqual(plan('x', '--publish', '--publish'), { ok: false, message: PUBLISH_PLAN });
});

test('bare --expert is auto only at the end or before another option; any other next word is refused, even before the name', () => {
  assert.equal(plan('x', '--expert').expert, 'auto');
  assert.equal(plan('--expert', '--publish', 'no', 'x').expert, 'auto');
  assert.deepEqual(plan('--expert', 'add-dark-mode'), { ok: false, message: EXPERT_PLAN });
  assert.deepEqual(plan('x', '--expert=always'), { ok: false, message: EXPERT_PLAN });
  assert.deepEqual(plan('x', '--expert', 'no', '--expert', 'ask'), { ok: false, message: EXPERT_PLAN });
});

test('plan never takes a URL as a change name, and refuses a non-https URL', () => {
  assert.deepEqual(plan('http://example.com/issues/7'), { ok: false, message: invocation.PLAN_INVALID_INPUT });
  assert.deepEqual(plan('ftp://example.com/x'), { ok: false, message: invocation.PLAN_INVALID_INPUT });
  for (const unsafe of ["https://x/'$(id)'", 'https://x/$(id)', 'https://x/`id`', 'https://x/a;b', 'https://x/a|b']) {
    assert.deepEqual(plan(unsafe), { ok: false, message: invocation.PLAN_INVALID_INPUT }, unsafe);
  }
  assert.equal(plan('https://dev.azure.com/org/project/_workitems/edit/42?view=x#y').form, 'url');
  const urlThenName = plan(ISSUE, 'some-change');
  assert.equal(urlThenName.form, 'url');
  assert.deepEqual(urlThenName.unclassified, ['some-change']);
});

test('plan refuses a missing or invalid input with the shared line, which names no existing-specs prerequisite', () => {
  assert.deepEqual(plan(), { ok: false, message: invocation.PLAN_INVALID_INPUT });
  assert.deepEqual(plan('Please', 'plan', 'this'), { ok: false, message: invocation.PLAN_INVALID_INPUT });
  assert.deepEqual(plan('--fast-track', 'x'), { ok: false, message: invocation.PLAN_INVALID_INPUT });
  assert.deepEqual(plan('../demo'), { ok: false, message: invocation.PLAN_INVALID_INPUT });
  assert.doesNotMatch(invocation.PLAN_INVALID_INPUT, /proposal\.md|specs\//);
  for (const form of ['backlog issue URL', 'pasted change document', '--document-file with --document-hash', 'change name']) {
    assert.ok(invocation.PLAN_INVALID_INPUT.includes(form), form);
  }
});

test('feedback words come back unclassified, and a flag mentioned in prose that reaches the parser is refused, never consent', () => {
  // The caller passes the options and the primary input; anything else it passed by mistake comes back unclassified.
  assert.deepEqual(plan('add-dark-mode', 'keep', 'the', 'old', 'toggle', '--publish', 'no').unclassified, ['keep', 'the', 'old', 'toggle']);
  // "https://… \n Please also mention --publish in the docs": passed whole, the prose after the input makes the flag invalid.
  assert.deepEqual(plan(ISSUE, 'Please', 'also', 'mention', '--publish', 'in', 'the', 'docs'), { ok: false, message: PUBLISH_PLAN });
  // Corrected by the caller (feedback kept apart), the rerun holds no publication answer.
  const corrected = plan(ISSUE);
  assert.equal(corrected.ok, true);
  assert.equal(corrected.publish, null);
});

test('pasted mode takes only the options that precede the document and validates the name the caller read', () => {
  const pasted = (...args) => invocation.parse(['plan', '--pasted-document', ...args]);
  assert.equal(pasted('--change-name', 'add-dark-mode', '--', '--publish').publish, 'yes');
  assert.deepEqual(pasted('--change-name', 'add-dark-mode', '--', 'stray'), { ok: false, message: invocation.PLAN_INVALID_INPUT });
  assert.match(pasted('--').message, /needs exactly one "Change name:" line/);
  assert.match(pasted('--change-name', 'a', '--change-name', 'b', '--').message, /needs exactly one "Change name:" line/);
  assert.match(pasted('--change-name', '../demo', '--').message, /must be kebab-case/);
  assert.deepEqual(pasted('--change-name', 'x', '--', '--document-file', '/a', '--document-hash', 'b'), { ok: false, message: invocation.PLAN_INVALID_INPUT });
  assert.throws(() => invocation.parse(['plan', '--change-name', 'x', '--', 'x']), /only with --pasted-document/);
});

test('a reference needs exactly one file and one hash, verifies before use, and keeps a path with spaces as one argument', () => {
  const stored = storedDocument(DOCUMENT, { name: 'my document.md' });
  try {
    const ok = plan('--document-file', stored.file, '--document-hash', stored.hash, '--publish', 'no');
    assert.equal(ok.document_file, stored.file);
    assert.equal(ok.publish, 'no');
    assert.deepEqual(plan('--document-file', stored.file), { ok: false, message: invocation.PLAN_INVALID_INPUT });
    assert.deepEqual(plan('--document-file', stored.file, '--document-hash', stored.hash, '--document-hash', stored.hash), { ok: false, message: invocation.PLAN_INVALID_INPUT });
    const wrong = plan('--document-file', stored.file, '--document-hash', 'a'.repeat(64));
    assert.equal(wrong.ok, false);
    assert.match(wrong.message, /^Cannot start \/sai-plan: the document file does not verify against --document-hash \(Document file does not match its hash\)\.$/);
    assert.match(plan('--document-file', 'relative.md', '--document-hash', stored.hash).message, /absolute transfer-file path/);
  } finally {
    fs.rmSync(stored.dir, { recursive: true, force: true });
  }
});

test('a referenced document needs exactly one kebab-case Change name line; fenced examples do not count', () => {
  const cases = [
    ['# T\n\n## Goal\nG.\n', /MISSING_CHANGE_SECTION|"## Change"/],
    ['# T\n\n## Change\n- Depends on: None\n', /must carry a "Change name:" line/],
    ['# T\n\n## Change\n- Change name: one-name\n- Change name: other-name\n', /appears more than once/],
    ['# T\n\n## Change\n- Change name: ../demo\n', /must be kebab-case/],
    ['# T\n\n## Change\n```\n- Change name: fenced-example\n```\n', /must carry a "Change name:" line/],
  ];
  for (const [text, expected] of cases) {
    const stored = storedDocument(text);
    try {
      const result = plan('--document-file', stored.file, '--document-hash', stored.hash);
      assert.equal(result.ok, false, text);
      assert.match(result.message, /^Cannot start \/sai-plan: the change document needs exactly one kebab-case "Change name:" line/);
      assert.match(result.message, expected, text);
    } finally {
      fs.rmSync(stored.dir, { recursive: true, force: true });
    }
  }
  const fencedPlusReal = storedDocument('# T\n\n## Change\n```\n- Change name: fenced-example\n```\n- Change name: real-name\n');
  try {
    assert.equal(plan('--document-file', fencedPlusReal.file, '--document-hash', fencedPlusReal.hash).change_name, 'real-name');
  } finally {
    fs.rmSync(fencedPlusReal.dir, { recursive: true, force: true });
  }
});

test('build keeps draft distinct, forwards the remaining words in order, and refuses a missing or second --parent-branch', () => {
  assert.deepEqual(build('add-dark-mode', '--publish', 'draft'), { ok: true, arguments: ['add-dark-mode'], publish: 'draft', expert: null, parent_branch: null });
  assert.equal(build('--publish', 'add-dark-mode').arguments[0], 'add-dark-mode');
  assert.deepEqual(build('add-dark-mode', '--publish', 'maybe'), { ok: false, message: 'Cannot start /sai-build: --publish takes yes, no or draft.' });
  assert.deepEqual(build('--expert', 'add-dark-mode'), { ok: false, message: 'Cannot start /sai-build: --expert takes no, auto or ask.' });
  assert.deepEqual(build('x', '--parent-branch'), { ok: false, message: 'Cannot start /sai-build: --parent-branch takes one branch name.' });
  assert.deepEqual(build('x', '--parent-branch', 'a', '--parent-branch', 'b'), { ok: false, message: 'Cannot start /sai-build: --parent-branch takes one branch name.' });
  assert.deepEqual(build().arguments, []);
});

test('direct-build takes only --expert and exactly one file and hash pair', () => {
  assert.deepEqual(directBuild('--document-hash', 'h', '--document-file', '/f'), { ok: true, document_file: '/f', hash: 'h', expert: null });
  assert.equal(directBuild('--document-file', '/f', '--document-hash', 'h', '--expert').expert, 'auto');
  assert.deepEqual(directBuild('--expert', 'maybe', '--document-file', '/f', '--document-hash', 'h'), { ok: false, message: 'Cannot start /sai-direct-build: --expert takes no, auto or ask.' });
  for (const extra of [['x'], ['--publish'], ['--document-file', '/g']]) {
    assert.deepEqual(directBuild('--document-file', '/f', '--document-hash', 'h', ...extra), { ok: false, message: invocation.DIRECT_BUILD_REFERENCE }, extra.join(' '));
  }
});

test('the CLI exits 0 on a parse, 1 on a refusal, and 2 on a usage error, writing nothing', () => {
  assert.equal(runMain(['plan', '--', 'x']).code, 0);
  assert.equal(runMain(['plan', '--', 'Please']).code, 1);
  assert.equal(runMain(['plan', 'x']).code, 2);
  assert.equal(runMain(['plan', '--change-name', 'x', '--', 'x']).code, 2);
  // --help after `--` belongs to the user's arguments, not to the tool.
  assert.equal(runMain(['plan', '--', '--help']).json.ok, false);
  assert.equal(runMain(['plan', '--help']).code, 0);
});
