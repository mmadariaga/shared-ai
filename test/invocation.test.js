'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const invocation = require('../sai/tools/invocation');
const usage = require('../sai/tools/usage');
const transfer = require('../sai/tools/subagent-reports');
const changeDocument = require('../sai/tools/change-document');
const { document: fixtureDocument } = require('./helpers/change-document-fixture');

const ISSUE = 'https://github.com/owner/repo/issues/7';
const PUBLISH_PLAN = 'Cannot start /sai-plan: --publish takes yes, no or draft.';
const EXPERT_PLAN = 'Cannot start /sai-plan: --expert takes no, auto or ask.';

const plan = (...external) => invocation.parse(['plan', '--', ...external]);
const directBuild = (...external) => invocation.parse(['direct-build', '--', ...external]);
const backfill = (...external) => invocation.parse(['backfill', '--', ...external]);
const TEST_STEP = '## Step 1: Toggle\n\n**Tests**:\n- test/toggle.test.js :: toggles dark mode\n';
const CLOSURE_STEP = '## Step 2: Docs\n\n**Closure criterion**: The usage shows the toggle.\n';
const TOOL = path.resolve(__dirname, '../sai/tools/invocation.js');
const FILE_MANIFEST = path.resolve(__dirname, '../sai/tools/file-manifest.js');

function buildProject(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "build's project root "));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const changes = path.join(root, 'openspec', 'changes');
  const write = (name, file, text) => {
    const target = path.join(changes, name, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  };
  const ready = name => {
    write(name, 'proposal.md', '# Toggle');
    write(name, 'tasks.md', TEST_STEP);
    write(name, 'specs/ui/spec.md', '# Toggle spec');
  };
  const build = (...external) => runMain(['build', '--cwd', root, '--', ...external]).json;
  return { root, changes, write, ready, build };
}

function gitInit(root, branch = 'main') {
  const run = args => {
    const result = spawnSync('git', ['-c', 'user.email=test@example.com', '-c', 'user.name=test', '-c', 'commit.gpgsign=false', ...args], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  };
  run(['init', '-q', '-b', branch]);
  run(['commit', '-q', '--allow-empty', '-m', 'base']);
}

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

test('the usage declaration lints clean and every help example runs through the real parser', t => {
  assert.deepEqual(usage.lint(invocation.USAGE), []);
  const { root, ready } = buildProject(t);
  ready('add-dark-mode');
  gitInit(root);
  const outcomes = {};
  for (const [name, entry] of Object.entries(invocation.USAGE.subcommands)) {
    for (const example of entry.examples) {
      const argv = usage.exampleArguments(example).map(word => word === '/path/to/project root' ? root : word);
      outcomes[example] = runMain(argv);
    }
    assert.ok(entry.examples.length, name);
  }
  const results = Object.values(outcomes);
  // The reference examples name files that do not exist: they pass classification and stop at verification.
  for (const result of results) {
    if (result.json === null) {
      assert.match(result.stderr, /Usage: /, 'a missing input file is a usage error');
      continue;
    }
    if (result.json.ok) continue;
    assert.match(result.json.message, /does not verify against --document-hash|^Cannot start \/sai-direct-build|^Cannot start \/sai-backfill/);
  }
  const forms = results.filter(result => result.json && result.json.ok && result.json.form).map(result => result.json.form);
  assert.deepEqual(forms.sort(), ['name', 'name', 'pasted', 'pasted', 'url', 'url', 'url']);
  const referenceExample = invocation.USAGE.subcommands.plan.examples.find(example => example.includes('--document-file'));
  assert.match(outcomes[referenceExample].json.message, /^Cannot start \/sai-plan: the document file does not verify against --document-hash/);
  const buildExample = outcomes[invocation.USAGE.subcommands.build.examples[0]];
  assert.equal(buildExample.code, 0);
  assert.deepEqual(buildExample.json, { ok: true, change_name: 'add-dark-mode', publish: 'draft', expert: null, archive: null, unattended: false, parent_branch: 'main' });
  const deepExample = outcomes[invocation.USAGE.subcommands['deep-review'].examples[0]];
  assert.equal(deepExample.code, 0);
  assert.deepEqual(deepExample.json, {
    ok: true, change_name: 'add-dark-mode', expert: 'ask', unattended: false, parent_branch: 'main', url_pending: true,
    options_for: {
      review: ['--parent-branch', 'main'],
      security: ['--parent-branch', 'main'],
      performance: ['--parent-branch', 'main', '--tier', 'backend', '--runtime'],
      accessibility: ['--parent-branch', 'main', '--runtime'],
    },
  });
  // The direct-build example names a file that does not exist: it passes classification and stops at verification.
  const directExample = runMain(usage.exampleArguments(invocation.USAGE.subcommands['direct-build'].examples[0])).json;
  assert.match(directExample.message, /^Cannot start \/sai-direct-build: the document file does not verify against --document-hash \(/);
});

test('plan classifies the four input forms with their own fields', () => {
  assert.deepEqual(plan('add-dark-mode'), { ok: true, form: 'name', change_name: 'add-dark-mode', publish: null, expert: null, unattended: false, unclassified: [] });
  assert.deepEqual(plan(ISSUE), { ok: true, form: 'url', url: ISSUE, publish: null, expert: null, unattended: false, unclassified: [] });
  assert.deepEqual(invocation.parse(['plan', '--pasted-document', '--change-name', 'add-dark-mode', '--']),
    { ok: true, form: 'pasted', change_name: 'add-dark-mode', publish: null, expert: null, unattended: false, unclassified: [] });
  const stored = storedDocument(DOCUMENT);
  try {
    assert.deepEqual(plan('--document-hash', stored.hash, '--document-file', stored.file),
      { ok: true, form: 'reference', change_name: 'plan-demo', document_file: stored.file, hash: stored.hash, publish: null, expert: null, unattended: false, unclassified: [] });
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

test('unattended: plan and build take the flag, refuse --expert ask with it, and direct-build takes no flag', t => {
  const { ready, build } = buildProject(t);
  ready('add-dark-mode');
  assert.equal(plan('add-dark-mode', '--unattended').unattended, true);
  assert.deepEqual(plan('add-dark-mode', '--unattended', '--expert', 'ask'),
    { ok: false, message: 'Cannot start /sai-plan: --unattended takes no --expert ask.' });
  assert.equal(build('add-dark-mode', '--unattended').unattended, true);
  assert.deepEqual(build('add-dark-mode', '--unattended', '--expert=ask'),
    { ok: false, message: 'Cannot start /sai-build: --unattended takes no --expert ask.' });
  assert.equal(build('add-dark-mode', '--unattended', '--unattended').ok, false);
  assert.equal(directBuild(ISSUE, '--unattended').unattended, true);
  assert.deepEqual(directBuild(ISSUE, '--unattended', '--expert', 'ask'),
    { ok: false, message: 'Cannot start /sai-direct-build: --unattended takes no --expert ask.' });
  assert.equal(directBuild(ISSUE, '--unattended', '--unattended').ok, false);
});

test('build preserves flag values, positions, bare forms and refusals', t => {
  const { ready, build } = buildProject(t);
  ready('add-dark-mode');
  const expected = { ok: true, change_name: 'add-dark-mode', publish: null, expert: null, archive: null, unattended: false, parent_branch: null };
  assert.deepEqual(build(), expected);
  assert.deepEqual(build('--archive', 'add-dark-mode'), { ...expected, archive: 'yes' });
  assert.deepEqual(build('--archive=no', 'add-dark-mode', '--publish', 'no'), { ...expected, archive: 'no', publish: 'no' });
  assert.deepEqual(build('add-dark-mode', '--archive', 'no'), { ...expected, archive: 'no' });
  assert.deepEqual(build('add-dark-mode', '--archive=maybe'), { ok: false, message: 'Cannot start /sai-build: --archive takes yes or no.' });
  assert.deepEqual(build('add-dark-mode', '--archive', 'yes', '--archive', 'no'), { ok: false, message: 'Cannot start /sai-build: --archive takes yes or no.' });
  assert.deepEqual(build('--publish=draft', '--parent-branch', 'feature/x', 'add-dark-mode', '--expert', 'ask'),
    { ...expected, publish: 'draft', parent_branch: 'feature/x', expert: 'ask' });
  assert.deepEqual(build('--publish', 'add-dark-mode', '--expert'), { ...expected, publish: 'yes', expert: 'auto' });
  assert.deepEqual(build('--expert', '--publish', 'no', 'add-dark-mode'), { ...expected, publish: 'no', expert: 'auto' });
  assert.equal(build('add-dark-mode', '--publish').publish, 'yes');
  assert.equal(build('add-dark-mode', '--expert=no').expert, 'no');
  for (const options of [['--publish', 'maybe'], ['--publish=maybe'], ['--publish=no', '--publish']]) {
    assert.deepEqual(build('add-dark-mode', ...options), { ok: false, message: 'Cannot start /sai-build: --publish takes yes, no or draft.' });
  }
  assert.deepEqual(build('--expert', 'add-dark-mode'), { ok: false, message: 'Cannot start /sai-build: --expert takes no, auto or ask.' });
  for (const options of [['--expert=maybe'], ['--expert', 'no', '--expert=ask']]) {
    assert.deepEqual(build('add-dark-mode', ...options), { ok: false, message: 'Cannot start /sai-build: --expert takes no, auto or ask.' });
  }
  for (const options of [['--parent-branch'], ['--parent-branch', ''], ['--parent-branch', '--expert'], ['--parent-branch', 'a', '--parent-branch', 'b']]) {
    assert.deepEqual(build('add-dark-mode', ...options), { ok: false, message: 'Cannot start /sai-build: --parent-branch takes one branch name.' });
  }
});

test('build resolves by tasks.md alone, excludes archive, and validates the selected name', t => {
  const { changes, write, ready, build } = buildProject(t);
  assert.deepEqual(build(), { ok: false, message: 'Cannot start /sai-build: name the change (none).' });
  ready('archive');
  ready('archive/old-change');
  write('no-tasks', 'proposal.md', '# Ignored');
  assert.match(build().message, /name the change \(none\)/);
  write('incomplete', 'tasks.md', '');
  assert.match(build().message, /for incomplete: missing proposal\.md/);
  ready('add-dark-mode');
  assert.match(build().message, /name the change \(add-dark-mode, incomplete\)/);
  assert.equal(build('add-dark-mode').change_name, 'add-dark-mode');
  fs.renameSync(path.join(changes, 'incomplete'), path.join(changes, 'Invalid Name'));
  fs.renameSync(path.join(changes, 'add-dark-mode'), path.join(changes, 'no-tasks', 'unselected'));
  assert.match(build().message, /kebab-case/);
  for (const name of ['', '../incomplete', 'archive/old-change', 'archive', '/tmp', 'add dark mode', 'a\\b']) {
    assert.deepEqual(build(name), { ok: false, message: 'Cannot start /sai-build: pass a kebab-case change name other than archive.' }, name);
  }
  assert.match(build('one', 'two').message, /at most one change name/);
});

test('build names the first unknown option before selecting a change', t => {
  const { ready, build } = buildProject(t);
  const refusal = word => ({ ok: false, message: `Cannot start /sai-build: unknown option ${word}.` });
  assert.deepEqual(build('--typo'), refusal('--typo'));
  ready('add-dark-mode');
  assert.deepEqual(build('--typo'), refusal('--typo'));
  assert.deepEqual(build('add-dark-mode', '--foo'), refusal('--foo'));
  assert.deepEqual(build('--foo', 'add-dark-mode'), refusal('--foo'));
  assert.deepEqual(build('--foo', '--bar=1', 'add-dark-mode', '--publish', 'draft'), refusal('--foo'));
  assert.deepEqual(build('one', 'two', '--foo'), refusal('--foo'));
  assert.deepEqual(build('Invalid Name', '--foo'), refusal('--foo'));
  assert.deepEqual(build('--parent-branch=main', 'add-dark-mode'), refusal('--parent-branch=main'));
  assert.deepEqual(build('add-dark-mode', '--'), refusal('--'));
  assert.deepEqual(build('--publish', '--'), refusal('--'));
});

test('build accepts only startable plans without requiring a design or changing the project', t => {
  const { root, changes, write, build } = buildProject(t);
  const name = 'add-dark-mode';
  write(name, 'proposal.md', '# Toggle');
  write(name, 'specs/ui/empty-dir/.keep', '');
  assert.match(build(name).message, /missing tasks\.md/);
  fs.unlinkSync(path.join(changes, name, 'specs/ui/empty-dir/.keep'));
  write(name, 'tasks.md', TEST_STEP);
  for (const metadata of ['skip_specs: false\n', 'skip_specs: "true"\n', 'custom:\n  skip_specs: true\n', '__proto__:\n  skip_specs: true\n']) {
    write(name, '.openspec.yaml', metadata);
    assert.match(build(name).message, /missing specs\//, metadata);
  }
  write(name, '.openspec.yaml', 'skip_specs: true # intentionally has no specs\r\nrules:\r\n  - keep proposals short\r\n');
  for (const text of [TEST_STEP, CLOSURE_STEP, TEST_STEP + '\n' + CLOSURE_STEP,
    CLOSURE_STEP + '\n```markdown\n## Required Documentation\n```\n']) {
    write(name, 'tasks.md', text);
    assert.equal(build(name).ok, true, text);
  }
  for (const [text, refusal] of [
    ['', 'its plan has no plan tests.'],
    [`\`\`\`markdown\n${TEST_STEP}\`\`\`\n`, 'its plan has no plan tests.'],
    ['## Implementation Context\n', 'its plan has no plan tests.'],
    [CLOSURE_STEP + '\n## Step 3: Unclassified\n', 'its plan has no plan tests.'],
    ['## Step 1: Not written back\n\n**Scenarios**:\n- Toggle\n', 'its plan has no plan tests.'],
    ['## Required Documentation\n\n' + TEST_STEP, 'its plan is in the earlier format.'],
    [TEST_STEP + '\n**Files Affected**:\n- M src/toggle.js\n', 'its plan is in the earlier format.'],
  ]) {
    write(name, 'tasks.md', text);
    const before = fs.readdirSync(root, { recursive: true }).sort();
    const result = runMain(['build', '--cwd', root, '--', name]);
    assert.deepEqual(result.json, { ok: false, message: `Cannot start /sai-build for ${name}: ${refusal} Run /sai-plan ${name} again to redo the design.` });
    assert.equal(result.code, 1);
    const startable = spawnSync(process.execPath, [FILE_MANIFEST, 'startable', name, '--json', '--cwd', root], { encoding: 'utf8' });
    assert.equal(startable.status, 1);
    assert.deepEqual(JSON.parse(startable.stdout), { ok: false, message: `Cannot fix ${name}: ${refusal} Run /sai-plan ${name} again to redo the design.` });
    assert.deepEqual(fs.readdirSync(root, { recursive: true }).sort(), before);
    assert.equal(fs.readFileSync(path.join(changes, name, 'tasks.md'), 'utf8'), text);
  }
});

test('the Build CLI takes shell-quoted project roots and arguments as separate words', t => {
  const { root, ready } = buildProject(t);
  ready('add-dark-mode');
  const quote = word => `'${word.replaceAll("'", "'\\''")}'`;
  const cli = (...words) => spawnSync('sh', ['-c', [
    process.execPath, TOOL, 'build', '--cwd', root, '--', ...words,
  ].map(quote).join(' ')], { encoding: 'utf8' });
  const branch = "release/it's-ready";
  const accepted = cli('--parent-branch', branch, 'add-dark-mode', '--publish', 'draft');
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.equal(JSON.parse(accepted.stdout).parent_branch, branch);
  const refused = cli('add-dark-mode and another');
  assert.equal(refused.status, 1, refused.stderr);
  assert.match(JSON.parse(refused.stdout).message, /kebab-case/);
});

test('direct-build classifies the document and issue forms of plan with --publish yes|no and --expert', () => {
  const stored = storedDocument(DOCUMENT);
  try {
    assert.deepEqual(directBuild('--document-hash', stored.hash, '--document-file', stored.file),
      { ok: true, form: 'reference', change_name: 'plan-demo', document_file: stored.file, hash: stored.hash, publish: null, expert: null, unattended: false, unclassified: [] });
    assert.equal(directBuild('--document-file', stored.file, '--document-hash', stored.hash, '--expert').expert, 'auto');
    const answered = directBuild('--publish', 'no', '--document-file', stored.file, '--document-hash', stored.hash, '--expert=ask');
    assert.equal(answered.publish, 'no');
    assert.equal(answered.expert, 'ask');
    const headless = directBuild('--document-file', stored.file, '--document-hash', stored.hash, '--publish', 'no', '--expert');
    assert.deepEqual([headless.publish, headless.expert], ['no', 'auto']);
    assert.equal(directBuild('--document-file', stored.file, '--document-hash', stored.hash, '--publish').ok, false);
  } finally {
    fs.rmSync(stored.dir, { recursive: true, force: true });
  }
  assert.deepEqual(directBuild(ISSUE, '--publish', 'no'), { ok: true, form: 'url', url: ISSUE, publish: 'no', expert: null, unattended: false, unclassified: [] });
  assert.deepEqual(invocation.parse(['direct-build', '--pasted-document', '--change-name', 'plan-demo', '--', '--publish', 'yes', '--expert=no']),
    { ok: true, form: 'pasted', change_name: 'plan-demo', publish: 'yes', expert: 'no', unattended: false, unclassified: [] });
  assert.deepEqual(directBuild('--expert', 'maybe', '--document-file', '/f', '--document-hash', 'h'), { ok: false, message: 'Cannot start /sai-direct-build: --expert takes no, auto or ask.' });
  for (const value of ['draft', 'maybe']) {
    assert.deepEqual(directBuild(ISSUE, '--publish', value), { ok: false, message: 'Cannot start /sai-direct-build: --publish takes yes or no.' }, value);
  }
});

test('direct-build refuses a change name, free text, trailing words, and an incomplete pair, writing nothing', () => {
  const refusal = { ok: false, message: invocation.DIRECT_BUILD_INVALID_INPUT };
  assert.match(refusal.message, /\/sai-explore/);
  assert.match(refusal.message, /\/sai-build/);
  const cases = [
    [],
    ['add-dark-mode'],
    ['add-dark-mode', 'with', 'dark', 'colors'],
    ['Please', 'build', 'it'],
    ['--publish', 'no'],
    ['--document-file', '/g'],
    ['--document-hash', 'h'],
    ['--document-file', '/f', '--document-hash', 'h', '--document-file', '/g'],
    [ISSUE, 'extra'],
    ['http://example.com/issues/7'],
  ];
  for (const external of cases) assert.deepEqual(directBuild(...external), refusal, external.join(' '));
  const stored = storedDocument(DOCUMENT);
  try {
    assert.deepEqual(directBuild('--document-file', stored.file, '--document-hash', stored.hash, 'also', 'this'), refusal);
  } finally {
    fs.rmSync(stored.dir, { recursive: true, force: true });
  }
  assert.deepEqual(invocation.parse(['direct-build', '--pasted-document', '--change-name', 'plan-demo', '--', 'x']), refusal);
  assert.match(invocation.parse(['direct-build', '--pasted-document', '--change-name', 'Plan Demo', '--']).message, /must be kebab-case/);
  assert.match(invocation.parse(['direct-build', '--pasted-document', '--']).message, /needs exactly one "Change name:" line/);
});

test('direct-build verifies the document and reads its kebab-case change name before it answers', () => {
  const verifyLine = /^Cannot start \/sai-direct-build: the document file does not verify against --document-hash \((.+)\)\.$/;
  const missing = directBuild('--document-file', '/nowhere/document.md', '--document-hash', 'a'.repeat(64));
  assert.equal(missing.ok, false);
  assert.match(missing.message, verifyLine);
  const stored = storedDocument(DOCUMENT);
  const retired = storedDocument('## Ready to Propose\n\n- Change name: plan-demo\n', { name: 'retired.md' });
  const unnamed = storedDocument('# Demo\n\n## Goal\nDemo.\n\n## Change\n- Scope: x\n', { name: 'unnamed.md' });
  const camel = storedDocument('# Demo\n\n## Goal\nDemo.\n\n## Change\n- Change name: PlanDemo\n', { name: 'camel.md' });
  try {
    const mismatch = directBuild('--document-file', stored.file, '--document-hash', 'b'.repeat(64));
    assert.equal(mismatch.ok, false);
    assert.equal(mismatch.message, 'Cannot start /sai-direct-build: the document file does not verify against --document-hash (Document file does not match its hash).');
    const block = directBuild('--document-file', retired.file, '--document-hash', retired.hash);
    assert.equal(block.ok, false);
    assert.match(block.message, verifyLine);
    assert.ok(block.message.includes(changeDocument.RETIRED_FORMAT_DETAIL));
    for (const document of [unnamed, camel]) {
      const result = directBuild('--document-file', document.file, '--document-hash', document.hash);
      assert.equal(result.ok, false);
      assert.match(result.message, /^Cannot start \/sai-direct-build: the change document needs exactly one kebab-case "Change name:" line in "## Change" \(line \d+: .+\)\.$/);
    }
  } finally {
    for (const document of [stored, retired, unnamed, camel]) fs.rmSync(document.dir, { recursive: true, force: true });
  }
});

test('plan and direct-build refuse the retired block flags, bare or attached, before any other classification, writing nothing', t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'retired-block-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const blockFile = path.join(cwd, 'block.md');
  const forms = [
    ['--block-file', blockFile, '--block-hash', 'abc'],
    [`--block-file=${blockFile}`, '--block-hash=abc'],
    ['--block-file', blockFile],
    ['--block-hash=abc'],
    ['add-dark-mode', '--block-hash', 'abc'],
    ['--publish', 'maybe', '--block-file', blockFile],
    ['--document-file', '/f', '--document-hash', 'h', '--block-file=x'],
  ];
  for (const [command, label] of [['plan', '/sai-plan'], ['direct-build', '/sai-direct-build']]) {
    const message = `Cannot start ${label}: ${changeDocument.RETIRED_FORMAT_DETAIL}.`
      + (command === 'direct-build' ? ' Crystallize the change with /sai-explore, or run /sai-build when the change is already planned.' : '');
    for (const form of forms) {
      const result = spawnSync(process.execPath, [TOOL, command, '--', ...form], { cwd, encoding: 'utf8' });
      assert.equal(result.status, 1, `${command} ${form.join(' ')}`);
      assert.deepEqual(JSON.parse(result.stdout), { ok: false, message }, `${command} ${form.join(' ')}`);
      assert.equal(result.stderr, '');
    }
  }
  assert.deepEqual(fs.readdirSync(cwd), [], 'nothing is written');
  assert.deepEqual(invocation.parse(['plan', '--pasted-document', '--change-name', 'plan-demo', '--', '--block-file', 'x']),
    { ok: false, message: `Cannot start /sai-plan: ${changeDocument.RETIRED_FORMAT_DETAIL}.` });
});

test('the CLI exits 0 on a parse, 1 on a refusal, and 2 on a usage error, writing nothing', () => {
  assert.equal(runMain(['plan', '--', 'x']).code, 0);
  assert.equal(runMain(['plan', '--', 'Please']).code, 1);
  assert.equal(runMain(['plan', 'x']).code, 2);
  assert.equal(runMain(['plan', '--change-name', 'x', '--', 'x']).code, 2);
  assert.equal(runMain(['build', 'stray', '--', 'x']).code, 2);
  // --help after `--` belongs to the user's arguments, not to the tool.
  assert.equal(runMain(['plan', '--', '--help']).json.ok, false);
  assert.equal(runMain(['plan', '--help']).code, 0);
});

const DEEP_MALFORMED = token => `Cannot start /sai-deep-review: unknown or malformed argument '${token}'. The parent branch is passed as --parent-branch <branch>.`;

function deepProject(t, { git = true } = {}) {
  const project = buildProject(t);
  if (git) gitInit(project.root);
  const deep = (...external) => runMain(['deep-review', '--cwd', project.root, '--', ...external]);
  return { ...project, deep };
}

test('deep-review keeps its own --expert rule: attached value, or the next word only when it is a value', t => {
  const { ready, deep } = deepProject(t);
  ready('add-dark-mode');
  assert.equal(deep('add-dark-mode', '--expert', 'no').json.expert, 'no');
  assert.equal(deep('add-dark-mode', '--expert=ask').json.expert, 'ask');
  // A bare --expert leaves the next word in place: here it is the change name.
  const bare = deep('--expert', 'add-dark-mode').json;
  assert.equal(bare.expert, 'auto');
  assert.equal(bare.change_name, 'add-dark-mode');
  assert.equal(deep('add-dark-mode', '--expert').json.expert, 'auto');
  assert.equal(deep('add-dark-mode').json.expert, null);
  const EXPERT_LINE = 'Cannot start /sai-deep-review: --expert takes no, auto or ask.';
  assert.deepEqual(deep('add-dark-mode', '--expert=maybe').json, { ok: false, message: EXPERT_LINE });
  assert.deepEqual(deep('add-dark-mode', '--expert', 'no', '--expert').json, { ok: false, message: EXPERT_LINE });
});

test('deep-review refuses with the exact Start lines, writing nothing', t => {
  const { ready, deep, root } = deepProject(t);
  ready('add-dark-mode');
  const before = fs.readdirSync(root).sort();
  const cases = [
    [['add-dark-mode', '--full', '--parent-branch', 'main'], 'Cannot start /sai-deep-review: --full takes no --parent-branch.'],
    [['--parent-branch=main', 'add-dark-mode', '--full'], 'Cannot start /sai-deep-review: --full takes no --parent-branch.'],
    [['add-dark-mode', '--unattended', '--expert', 'ask'], 'Cannot start /sai-deep-review: --unattended takes no --expert ask.'],
    [['add-dark-mode', '--expert=ask', '--unattended'], 'Cannot start /sai-deep-review: --unattended takes no --expert ask.'],
    [['add-dark-mode', '--bogus'], DEEP_MALFORMED('--bogus')],
    [['add-dark-mode', '--unattended', '--unattended'], DEEP_MALFORMED('--unattended')],
    [['add-dark-mode', 'main'], DEEP_MALFORMED('main')],
    [['add-dark-mode', '--path'], DEEP_MALFORMED('--path')],
    [['add-dark-mode', '--path', '--full'], DEEP_MALFORMED('--path')],
    [['add-dark-mode', '--tier', 'cache'], DEEP_MALFORMED('cache')],
    [['add-dark-mode', '--tier=cache'], DEEP_MALFORMED('--tier=cache')],
    [['add-dark-mode', '--full=yes'], DEEP_MALFORMED('--full=yes')],
    [['add-dark-mode', '--path', 'a', '--path', 'b'], DEEP_MALFORMED('--path')],
    [['../escape'], DEEP_MALFORMED('../escape')],
    [['missing-change'], 'Cannot start /sai-deep-review for missing-change: missing proposal.md.'],
  ];
  for (const [args, message] of cases) {
    const result = deep(...args);
    assert.equal(result.code, 1, args.join(' '));
    assert.deepEqual(result.json, { ok: false, message }, args.join(' '));
  }
  // An unattended run takes an expert answer other than an explicit ask.
  assert.equal(deep('add-dark-mode', '--unattended', '--expert', 'auto').json.unattended, true);
  assert.deepEqual(fs.readdirSync(root).sort(), before);
});

test('deep-review selects the only change with proposal.md, archive excluded', t => {
  const { changes, write, deep } = deepProject(t);
  assert.deepEqual(deep().json, { ok: false, message: 'Cannot start /sai-deep-review: name the change (none).' });
  write('archive', 'proposal.md', '# old');
  write('plan-only', 'tasks.md', '- [ ] 1');
  write('first-change', 'proposal.md', '# one');
  assert.equal(deep().json.change_name, 'first-change');
  write('second-change', 'proposal.md', '# two');
  assert.deepEqual(deep().json, { ok: false, message: 'Cannot start /sai-deep-review: name the change (first-change, second-change).' });
  assert.equal(deep('second-change').json.change_name, 'second-change');
  assert.ok(fs.existsSync(changes));
});

test('deep-review resolves the parent branch once for a diff scope and hands it to every segment', t => {
  const { ready, deep } = deepProject(t);
  ready('add-dark-mode');
  const detected = deep('add-dark-mode', '--path', 'src', '--tier', 'db', '--url', 'http://localhost:3000').json;
  assert.equal(detected.parent_branch, null, '--path alone is a scope with no diff');
  assert.equal(detected.url_pending, false);
  assert.deepEqual(detected.options_for, {
    review: ['--path', 'src'],
    security: ['--path', 'src'],
    performance: ['--path', 'src', '--tier', 'db'],
    accessibility: ['--path', 'src', '--url', 'http://localhost:3000'],
  });
  const full = deep('add-dark-mode', '--full', '--runtime').json;
  assert.equal(full.parent_branch, null);
  assert.equal(full.url_pending, true);
  assert.deepEqual(full.options_for.review, ['--full']);
  const diff = deep('add-dark-mode', '--unattended').json;
  assert.equal(diff.parent_branch, 'main', 'the default chain reaches main');
  assert.equal(diff.unattended, true);
  for (const list of Object.values(diff.options_for)) assert.deepEqual(list, ['--parent-branch', 'main']);
  const limited = deep('--path=src', '--parent-branch=main', 'add-dark-mode').json;
  assert.deepEqual(limited.options_for.review, ['--path', 'src', '--parent-branch', 'main']);
});

test('deep-review refuses an explicit parent branch that does not verify, and a diff scope with no parent branch', t => {
  const { ready, deep } = deepProject(t);
  ready('add-dark-mode');
  assert.deepEqual(deep('add-dark-mode', '--parent-branch', 'mian').json,
    { ok: false, message: 'Cannot start /sai-deep-review: --parent-branch mian does not verify as a commit.' });
  const other = deepProject(t, { git: false });
  other.ready('add-dark-mode');
  gitInit(other.root, 'trunk');
  assert.deepEqual(other.deep('add-dark-mode').json,
    { ok: false, message: 'Cannot start /sai-deep-review: no parent branch verifies (tried master, main).' });
  // A scope with no diff needs no parent branch.
  assert.equal(other.deep('add-dark-mode', '--full').json.ok, true);
});

test('backfill keeps generic input forms and parses its invocation options', () => {
  assert.deepEqual(backfill(), { ok: true, form: 'empty', diff_source: null, diff_sha: null, fast_track: false, change_name: null });
  assert.deepEqual(backfill('add-dark-mode'), { ok: true, form: 'name', diff_source: null, diff_sha: null, fast_track: false, change_name: 'add-dark-mode' });
  assert.deepEqual(backfill('Please backfill the toggle'), { ok: true, form: 'prose', diff_source: null, diff_sha: null, fast_track: false, change_name: null });
  assert.deepEqual(backfill('--staged', 'add-dark-mode', '--fast-track'),
    { ok: true, form: 'name', diff_source: 'staged', diff_sha: null, fast_track: true, change_name: 'add-dark-mode' });
  assert.deepEqual(backfill('--diff', 'abc123'), { ok: true, form: 'empty', diff_source: 'diff', diff_sha: 'abc123', fast_track: false, change_name: null });
  assert.deepEqual(backfill('--unstaged'), { ok: true, form: 'empty', diff_source: 'unstaged', diff_sha: null, fast_track: false, change_name: null });
  assert.equal(backfill('--diff').ok, false);
  assert.equal(backfill('--staged', '--unstaged').ok, false);
  assert.equal(backfill('--bogus').ok, false);
  assert.equal(backfill("don't skip --staged").diff_source, 'staged');
  assert.equal(backfill('Update links to https://example.com').form, 'prose');
  assert.equal(backfill('Explain the fix for #42').form, 'prose');
  assert.equal(backfill('# Notes\nFirst\n# Ideas\nSecond').form, 'prose');
  assert.equal(backfill('--input-file', 'unchecked.md').ok, false);
  assert.equal(backfill('output-name', 'owner/repo#42').ok, false);
});

test('backfill accepts a pasted dispatchable document, separates its body from header options, and prefers an explicit name', () => {
  const text = fixtureDocument('sample-change');
  const pasted = backfill('--staged', '--fast-track', text);
  assert.equal(pasted.ok, true);
  assert.equal(pasted.form, 'pasted');
  assert.equal(pasted.change_name, 'sample-change');
  assert.equal(pasted.diff_source, 'staged');
  assert.equal(pasted.fast_track, true);
  assert.equal(pasted.document_body, text);
  const explicit = backfill('other-name', '--unstaged', text);
  assert.equal(explicit.change_name, 'other-name');
  assert.equal(explicit.diff_source, 'unstaged');
  // A flag-shaped line inside the document body is document text, never an option.
  const withFlagText = fixtureDocument('flag-change').replace('- The flag-change behavior works.', '- The flag-change behavior works.\n- --fast-track stays document text.');
  const inside = backfill(withFlagText);
  assert.equal(inside.ok, true, inside.message);
  assert.equal(inside.fast_track, false);
  // A title and unknown headings are not a change-document shape and stay generic prose.
  assert.deepEqual(backfill('# Notes\n\n## Ideas\nSome text.\n').form, 'prose');
});

test('backfill accepts a verified document pair and refuses mixed, incomplete, or lookup sources', t => {
  const text = fixtureDocument('pair-change');
  const stored = storedDocument(text);
  try {
    assert.deepEqual(backfill('--document-hash', stored.hash, '--document-file', stored.file), {
      ok: true, form: 'reference', diff_source: null, diff_sha: null, fast_track: false, change_name: 'pair-change', document_file: stored.file, hash: stored.hash, document_body: text,
    });
    assert.equal(backfill('pair-override', '--document-file', stored.file, '--document-hash', stored.hash).change_name, 'pair-override');
    const wrong = backfill('--document-file', stored.file, '--document-hash', 'a'.repeat(64));
    assert.equal(wrong.ok, false);
    assert.match(wrong.message, /does not verify against --document-hash/);
    assert.deepEqual(backfill('--document-file', stored.file), { ok: false, message: invocation.BACKFILL_INCOMPLETE_PAIR });
    assert.deepEqual(backfill('--document-file', stored.file, '--document-hash', stored.hash, text), { ok: false, message: invocation.BACKFILL_MIXED_INPUT });
    assert.deepEqual(backfill('https://github.com/owner/repo/issues/7'), { ok: false, message: invocation.BACKFILL_LOOKUP_REFUSAL });
    assert.deepEqual(backfill('--staged', 'https://github.com/owner/repo/issues/7'), { ok: false, message: invocation.BACKFILL_LOOKUP_REFUSAL });
  } finally {
    fs.rmSync(stored.dir, { recursive: true, force: true });
  }
});

test('backfill refuses a document-shaped paste that is not dispatchable, multiple documents, and retired blocks', () => {
  for (const [label, text, pattern] of [
    ['maturity', fixtureDocument('bad-maturity').replace('Ready to propose', 'Scope agreed'), /MATURITY_NOT_READY|Maturity must read/],
    ['missing section', fixtureDocument('bad-section').replace('## Goal\nProvide the bad-section behavior.\n\n', ''), /MISSING_SECTION|required section/],
    ['open questions', fixtureDocument('bad-questions').replace('## Open questions\nNone.', '## Open questions\n- Q1: Unresolved?'), /OPEN_QUESTIONS_PRESENT/],
    ['pending hygiene', fixtureDocument('bad-hygiene', { notes: 'Create design.md for the change.' }), /pending hygiene verdict/],
  ]) {
    const result = backfill(text);
    assert.equal(result.ok, false, label);
    assert.match(result.message, pattern, label);
    assert.match(result.message, /^Cannot start \/sai-backfill: the change document is not dispatchable/, label);
  }
  const several = `${fixtureDocument('first-doc')}${fixtureDocument('second-doc')}`;
  const multiple = backfill(several);
  assert.equal(multiple.ok, false);
  assert.match(multiple.message, /one change document per invocation|more than one document/);
  assert.match(backfill('## Ready to Propose\n- Change name: old-name\n').message, /retired format/);
  assert.match(backfill('--block-file', 'x', '--block-hash', 'y').message, /retired format/);
});
