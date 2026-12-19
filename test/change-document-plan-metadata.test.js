'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const repoRoot = path.resolve(__dirname, '..');
const toolPath = path.join(repoRoot, 'sai', 'tools', 'change-document.js');
const doc = require(toolPath);
const usageKit = require(path.join(repoRoot, 'sai', 'tools', 'usage.js'));

const ISSUE = 'https://github.com/owner/repo/issues/12';
const OTHER_ISSUE = 'https://github.com/owner/repo/issues/7';
const CLAUDE_ID = '88a1341a-aab7-4efe-82d8-58de66098f65';
const BASE_YAML = 'schema: sai-workflow\n# planned by the spec worker\ncreated: 2026-01-31\n';

/** A dispatchable document whose `## Change` carries `changeLines`, with an optional `## Additional notes` body. */
function documentText(changeLines = [], notes = null) {
  const base = doc.DISPATCHABLE_EXAMPLE.replace('- Depends on: None\n', ['- Depends on: None', ...changeLines.map((line) => `- ${line}`), ''].join('\n'));
  if (notes === null) return base;
  return base.replace('## Open questions', `## Additional notes\n${notes}\n\n## Open questions`);
}

/** A project root with one change and its `.openspec.yaml`, in a neutral temporary directory. */
function project(yaml = BASE_YAML, specFiles = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-metadata-'));
  const changeDir = path.join(root, 'openspec', 'changes', 'greeting-banner');
  fs.mkdirSync(path.join(changeDir, 'specs'), { recursive: true });
  fs.writeFileSync(path.join(changeDir, '.openspec.yaml'), yaml);
  for (const file of specFiles) {
    fs.mkdirSync(path.dirname(path.join(changeDir, 'specs', file)), { recursive: true });
    fs.writeFileSync(path.join(changeDir, 'specs', file), '## ADDED Requirements\n');
  }
  return { root, changeDir, yamlPath: path.join(changeDir, '.openspec.yaml'), proposalPath: path.join(changeDir, 'proposal.md') };
}

function run(root, args) {
  const result = spawnSync(process.execPath, [toolPath, 'plan-metadata', '--change', 'greeting-banner', '--cwd', root, ...args], { encoding: 'utf8' });
  return { status: result.status, stderr: result.stderr, json: result.stdout ? JSON.parse(result.stdout) : null };
}

function setup({ yaml = BASE_YAML, specFiles = [], document = null } = {}) {
  const fixture = project(yaml, specFiles);
  let documentPath = null;
  if (document !== null) {
    documentPath = path.join(fixture.root, 'document.md');
    fs.writeFileSync(documentPath, document);
  }
  return { ...fixture, documentPath, cleanup: () => fs.rmSync(fixture.root, { recursive: true, force: true }) };
}

test('plan-metadata writes Backlog origin and Explore origin (flat list, document order), keeping every other line', () => {
  const f = setup({ document: documentText([`Backlog origin: ${ISSUE}`, `Explore origin: opencode ses_b2, claude ${CLAUDE_ID}, opencode ses_a1`]) });
  try {
    const result = run(f.root, ['--document-file', f.documentPath]);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.json, { ok: true, changed: true, changed_files: ['openspec/changes/greeting-banner/.openspec.yaml'], warnings: [] });
    assert.equal(fs.readFileSync(f.yamlPath, 'utf8'), `${BASE_YAML}backlog_origin: ${ISSUE}\nexplore_origin: [ses_b2, ${CLAUDE_ID}, ses_a1]\n`);
    const again = run(f.root, ['--document-file', f.documentPath]);
    assert.deepEqual(again.json, { ok: true, changed: false, changed_files: [], warnings: [] }, 'a second run changes nothing');
  } finally { f.cleanup(); }
});

test('plan-metadata sets skip_specs only for Specs: none with an empty specs/', () => {
  const declared = documentText(['Specs: none — documentation only']);
  const empty = setup({ document: declared });
  const withSpecs = setup({ document: declared, specFiles: ['banner/spec.md'] });
  const undeclared = setup({ document: documentText() });
  try {
    assert.equal(run(empty.root, ['--document-file', empty.documentPath]).json.changed, true);
    assert.equal(fs.readFileSync(empty.yamlPath, 'utf8'), `${BASE_YAML}skip_specs: true\n`);
    assert.deepEqual(run(withSpecs.root, ['--document-file', withSpecs.documentPath]).json.changed_files, [], 'files on disk win');
    assert.equal(fs.readFileSync(withSpecs.yamlPath, 'utf8'), BASE_YAML);
    assert.deepEqual(run(undeclared.root, ['--document-file', undeclared.documentPath]).json.changed, false, 'no declaration, no marker');
    assert.equal(fs.readFileSync(undeclared.yamlPath, 'utf8'), BASE_YAML);
  } finally { empty.cleanup(); withSpecs.cleanup(); undeclared.cleanup(); }
});

test('plan-metadata without a document changes nothing and keeps the existing origins and notes', () => {
  const yaml = `${BASE_YAML}backlog_origin: ${ISSUE}\nexplore_origin: [ses_a1]\n`;
  const f = setup({ yaml });
  try {
    const proposal = '## Why\n\nWhy.\n\n## Request Additional Notes\n\nKept as is.\n\n## Additional Notes\n\nFindings.\n';
    fs.writeFileSync(f.proposalPath, proposal);
    const result = run(f.root, ['--proposal', f.proposalPath]);
    assert.deepEqual(result.json, { ok: true, changed: false, changed_files: [], warnings: [] });
    assert.equal(fs.readFileSync(f.yamlPath, 'utf8'), yaml);
    assert.equal(fs.readFileSync(f.proposalPath, 'utf8'), proposal);
  } finally { f.cleanup(); }
});

test('plan-metadata keeps a conflicting valid origin and leaves a non-canonical URL out, each with a warning', () => {
  const conflict = setup({ yaml: `${BASE_YAML}backlog_origin: ${OTHER_ISSUE}\n`, document: documentText([`Backlog origin: ${ISSUE}`]) });
  const noncanonical = setup({ document: documentText(['Backlog origin: https://example.com/not-an-issue']) });
  try {
    const kept = run(conflict.root, ['--document-file', conflict.documentPath]);
    assert.equal(kept.json.changed, false);
    assert.equal(kept.json.warnings.length, 1);
    assert.match(kept.json.warnings[0], /keeps its backlog_origin https:\/\/github\.com\/owner\/repo\/issues\/7/);
    assert.equal(fs.readFileSync(conflict.yamlPath, 'utf8'), `${BASE_YAML}backlog_origin: ${OTHER_ISSUE}\n`);
    const left = run(noncanonical.root, ['--document-file', noncanonical.documentPath]);
    assert.equal(left.json.changed, false);
    assert.match(left.json.warnings[0], /not a canonical issue URL/);
    assert.equal(fs.readFileSync(noncanonical.yamlPath, 'utf8'), BASE_YAML);
  } finally { conflict.cleanup(); noncanonical.cleanup(); }
});

test('plan-metadata --proposal copies Additional notes byte for byte at the template position', () => {
  const notes = 'First line with trailing spaces   \n\nÑandú — «café» 🚀\n\n```text\n## not a heading\n```\n- keep   ';
  const f = setup({ document: documentText([], notes) });
  try {
    fs.writeFileSync(f.proposalPath, '## Why\n\nWhy.\n\n## Proposal Research Documentation\n\n- None\n\n## Additional Notes\n\nFindings.\n');
    const result = run(f.root, ['--document-file', f.documentPath, '--proposal', f.proposalPath]);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.json.changed_files, ['openspec/changes/greeting-banner/proposal.md']);
    const written = fs.readFileSync(f.proposalPath, 'utf8');
    assert.equal(written, `## Why\n\nWhy.\n\n## Proposal Research Documentation\n\n- None\n\n## Request Additional Notes\n\n${notes}\n\n## Additional Notes\n\nFindings.\n`);
    assert.equal(run(f.root, ['--document-file', f.documentPath, '--proposal', f.proposalPath]).json.changed, false, 'the copy is stable');
    fs.writeFileSync(f.proposalPath, written.replace('Ñandú', 'Nandu'));
    assert.equal(run(f.root, ['--document-file', f.documentPath, '--proposal', f.proposalPath]).json.changed, true, 'an edited copy is restored');
    assert.equal(fs.readFileSync(f.proposalPath, 'utf8'), written);
  } finally { f.cleanup(); }
});

test('plan-metadata --proposal without document notes writes no section and removes a template one', () => {
  const f = setup({ document: documentText() });
  try {
    const plain = '## Why\n\nWhy.\n\n## Additional Notes\n\nFindings.\n';
    fs.writeFileSync(f.proposalPath, plain);
    assert.equal(run(f.root, ['--document-file', f.documentPath, '--proposal', f.proposalPath]).json.changed, false);
    assert.equal(fs.readFileSync(f.proposalPath, 'utf8'), plain);
    fs.writeFileSync(f.proposalPath, '## Why\n\nWhy.\n\n## Request Additional Notes\n\n<!-- template -->\n\n## Additional Notes\n\nFindings.\n');
    assert.equal(run(f.root, ['--document-file', f.documentPath, '--proposal', f.proposalPath]).json.changed, true);
    assert.equal(fs.readFileSync(f.proposalPath, 'utf8'), plain);
  } finally { f.cleanup(); }
});

test('plan-metadata appends the section at the end when the proposal has no Additional Notes', () => {
  assert.equal(doc.withRequestNotes('## Why\n\nWhy.\n', ['note']), '## Why\n\nWhy.\n\n## Request Additional Notes\n\nnote\n');
  assert.equal(doc.withRequestNotes('## Why\n\nWhy.\n\n## Request Additional Notes\n\nold\n', ['new']), '## Why\n\nWhy.\n\n## Request Additional Notes\n\nnew\n');
  assert.equal(doc.withRequestNotes('## Why\n\nWhy.\n\n## Request Additional Notes\n\nold\n', []), '## Why\n\nWhy.\n');
});

test('plan-metadata fails without .openspec.yaml and rejects a non-kebab change name', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-metadata-'));
  try {
    const missing = run(root, []);
    assert.equal(missing.status, 1);
    assert.equal(missing.json.ok, false);
    const bad = spawnSync(process.execPath, [toolPath, 'plan-metadata', '--change', 'Bad Name', '--cwd', root], { encoding: 'utf8' });
    assert.equal(bad.status, 2);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('plan-metadata --help: each example runs on the documented example and yields the documented file', () => {
  const f = setup({ yaml: doc.PLAN_METADATA_EXAMPLE_YAML });
  try {
    const exampleDocument = doc.DISPATCHABLE_EXAMPLE.replace(/## Change\n[\s\S]*$/, `${doc.PLAN_METADATA_EXAMPLE_CHANGE}\n`);
    assert.equal(doc.checkDocument(exampleDocument).ok, true, 'the example document is a valid change document');
    fs.writeFileSync(path.join(f.root, 'document.md'), exampleDocument);
    fs.writeFileSync(f.proposalPath, '## Why\n\nWhy.\n');
    const help = spawnSync(process.execPath, [toolPath, 'plan-metadata', '--help'], { encoding: 'utf8' });
    assert.equal(help.status, 0);
    const shown = help.stdout.slice(help.stdout.indexOf('the file afterwards reads')).split('\n').slice(1).filter((line) => line.startsWith('    ')).map((line) => line.slice(4));
    for (const example of doc.USAGE.subcommands['plan-metadata'].examples) {
      const args = usageKit.exampleArguments(example).map((arg) => arg.replace('/path/to/project', f.root).replace('/path/to/document.md', path.join(f.root, 'document.md')));
      const result = spawnSync(process.execPath, [toolPath, ...args], { encoding: 'utf8' });
      assert.equal(result.status, 0, `${example}: ${result.stderr}`);
      assert.deepEqual(Object.keys(JSON.parse(result.stdout)).sort(), ['changed', 'changed_files', 'ok', 'warnings']);
    }
    assert.equal(fs.readFileSync(f.yamlPath, 'utf8'), `${shown.join('\n')}\n`, 'the help shows the file the example produces');
  } finally { f.cleanup(); }
});

test('plan-metadata keeps a commented conflicting origin and leaves an invalid Explore origin out, each with a warning', () => {
  const commented = setup({ yaml: `${BASE_YAML}backlog_origin: ${OTHER_ISSUE} # selected issue\n`, document: documentText([`Backlog origin: ${ISSUE}`]) });
  const badExplore = setup({ document: documentText(['Explore origin: opencode not-a-session']) });
  try {
    const kept = run(commented.root, ['--document-file', commented.documentPath]);
    assert.equal(kept.json.changed, false);
    assert.match(kept.json.warnings[0], /keeps its backlog_origin/);
    assert.equal(fs.readFileSync(commented.yamlPath, 'utf8'), `${BASE_YAML}backlog_origin: ${OTHER_ISSUE} # selected issue\n`);
    const left = run(badExplore.root, ['--document-file', badExplore.documentPath]);
    assert.equal(left.json.changed, false);
    assert.match(left.json.warnings[0], /Explore origin is not/);
    assert.equal(fs.readFileSync(badExplore.yamlPath, 'utf8'), BASE_YAML);
  } finally { commented.cleanup(); badExplore.cleanup(); }
});

test('plan-metadata copies notes whose HTML comment holds a heading, and keeps CRLF line endings', () => {
  const notes = 'a\n<!--\n## hidden\n-->\nb';
  const f = setup({ yaml: BASE_YAML.replace(/\n/g, '\r\n'), document: documentText(['Specs: none — documentation only'], notes) });
  try {
    fs.writeFileSync(f.proposalPath, '## Why\r\n\r\nWhy.\r\n\r\n## Additional Notes\r\n\r\nFindings.\r\n');
    assert.equal(run(f.root, ['--document-file', f.documentPath, '--proposal', f.proposalPath]).status, 0);
    assert.equal(fs.readFileSync(f.yamlPath, 'utf8'), `${BASE_YAML}skip_specs: true\n`.replace(/\n/g, '\r\n'));
    assert.equal(fs.readFileSync(f.proposalPath, 'utf8'), `## Why\n\nWhy.\n\n## Request Additional Notes\n\n${notes}\n\n## Additional Notes\n\nFindings.\n`.replace(/\n/g, '\r\n'));
  } finally { f.cleanup(); }
});
