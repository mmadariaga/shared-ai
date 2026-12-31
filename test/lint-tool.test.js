'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { spawnSync } = require('child_process');

const REPO_ROOT = path.join(__dirname, '..');
const TOOL = path.join(REPO_ROOT, 'sai', 'tools', 'lint.js');

test('model-family and version trailer credits are detected independently of their email', () => {
  const { checkAiAttribution, checkCommitRules } = require('../sai/tools/lint');
  for (const identity of ['Claude Sonnet 4.6', 'Claude Opus 4.6', 'Claude Haiku 4.5',
    'Claude Sonnet', 'Claude 3.5', 'Gemini 2.5', 'DeepSeek V3', 'GPT-4.1']) {
    for (const suffix of [' <bot@example.com>', '']) {
      const message = `feat: add feature\n\nCo-Authored-By: ${identity}${suffix}`;
      const violations = checkAiAttribution(message);
      assert.equal(violations.length, 1, message);
      assert.equal(violations[0].line, 3);
      assert.equal(violations[0].problem, 'AI_ATTRIBUTION');
      assert.ok(checkCommitRules(message).some(v => v.problem === 'AI_ATTRIBUTION'));
      assert.ok(!checkCommitRules(message, { allowAttribution: true }).some(v => v.problem === 'AI_ATTRIBUTION'));
    }
  }
  for (const person of ['Alice Smith', 'Claude Martin', 'Claude Opus Martin']) {
    assert.deepEqual(checkAiAttribution(`Co-Authored-By: ${person} <person@example.com>`), []);
  }
});

test('AI attribution detector reports credit lines without banning human credits or AI topics', () => {
  const { checkAiAttribution, checkCommitRules } = require('../sai/tools/lint');
  for (const credit of [
    'Generated with Claude Code', '🤖 Generated with [Claude Code](https://example.com)',
    'Written by ChatGPT', 'AI-generated content', 'Assisted by GitHub Copilot',
    'Created by an AI assistant', 'Generated using DeepSeek',
    'Co-Authored-By: Claude <noreply@anthropic.com>',
    'Co-Authored-By: OpenAI Codex <bot@example.com>',
    'Co-Authored-By: copilot[bot] <123@users.noreply.github.com>',
  ]) {
    const message = `feat: add feature\n\n${credit}`;
    const violations = checkAiAttribution(message);
    assert.equal(violations.length, 1, credit);
    assert.equal(violations[0].line, 3);
    assert.equal(violations[0].problem, 'AI_ATTRIBUTION');
    assert.ok(checkCommitRules(message).some(v => v.problem === 'AI_ATTRIBUTION'), credit);
    assert.ok(!checkCommitRules(message, { allowAttribution: true }).some(v => v.problem === 'AI_ATTRIBUTION'));
  }
  for (const text of ['Co-Authored-By: Alice Smith <alice@example.com>',
    'Co-Authored-By: Claude Martin <claude@example.com>',
    'feat: reject AI attribution', 'Add support for Claude Code', 'Fix AI-generated input handling']) {
    assert.deepEqual(checkAiAttribution(text), [], text);
  }
  const invalid = checkCommitRules('invalid subject\n\nGenerated with Claude Code', { allowAttribution: true });
  assert.ok(invalid.some(v => v.problem === 'INVALID_FORMAT'));
  assert.ok(!invalid.some(v => v.problem === 'AI_ATTRIBUTION'));
  assert.ok(checkCommitRules('feat: add feature\n\nGenerated with Claude Code', { allowAttribution: 'true' }).some(v => v.problem === 'AI_ATTRIBUTION'));
});

function tool(args, cwd) {
  const result = spawnSync(process.execPath, [TOOL, ...args, '--cwd', cwd], {
    cwd,
    encoding: 'utf8',
  });
  let payload = null;
  if (result.stdout.trim()) {
    try {
      payload = JSON.parse(result.stdout);
    } catch (err) {
      // Not JSON output
    }
  }
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, payload };
}

// ============================================================================
// Basic tool tests
// ============================================================================

test('lint.js usage text is present', () => {
  const result = spawnSync(process.execPath, [TOOL, '--help'], { encoding: 'utf8' });
  assert.match(result.stdout, /Usage: node sai\/tools\/lint\.js/);
  assert.equal(result.status, 0);
});

test('lint.js rejects missing check name', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const result = tool([], tmpdir);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /check name required/i);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js rejects missing file argument', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const result = tool(['commit-rules'], tmpdir);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /file or text argument required/i);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js returns error code 2 for missing file', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const result = tool(['commit-rules', 'nonexistent.txt'], tmpdir);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /cannot read file/i);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js unknown check returns error', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'file.txt');
    fs.writeFileSync(testFile, 'content\n');
    const result = tool(['unknown-check', 'file.txt'], tmpdir);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /unknown check/i);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js --json flag outputs JSON', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'commit.txt');
    fs.writeFileSync(testFile, 'feat: valid subject\n');
    const result = spawnSync(process.execPath, [TOOL, 'commit-rules', 'commit.txt', '--json', '--cwd', tmpdir], {
      cwd: tmpdir,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.ok, true);
    assert.equal(payload.check, 'commit-rules');
    assert.equal(payload.violations.length, 0);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

// ============================================================================
// commit-rules checks
// ============================================================================

test('lint.js commit-rules: valid subject passes', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'commit.txt');
    fs.writeFileSync(testFile, 'feat: add new capability\n');
    const result = tool(['commit-rules', 'commit.txt'], tmpdir);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /check passed/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js commit-rules: subject too long fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'commit.txt');
    const longSubject = 'feat: ' + 'x'.repeat(100);
    fs.writeFileSync(testFile, `${longSubject}\n`);
    const result = tool(['commit-rules', 'commit.txt'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /SUBJECT_TOO_LONG/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js commit-rules: invalid format fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'commit.txt');
    fs.writeFileSync(testFile, 'add new capability\n');
    const result = tool(['commit-rules', 'commit.txt'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /INVALID_FORMAT/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js commit-rules: trailing period fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'commit.txt');
    fs.writeFileSync(testFile, 'feat: add new capability.\n');
    const result = tool(['commit-rules', 'commit.txt'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /TRAILING_PERIOD/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js commit-rules: scope format is valid', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'commit.txt');
    fs.writeFileSync(testFile, 'feat(pickers): add status picker\n');
    const result = tool(['commit-rules', 'commit.txt'], tmpdir);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /check passed/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js commit-rules: missing blank line between subject and body fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'commit.txt');
    fs.writeFileSync(testFile, 'feat: add new capability\nThis is the body\n');
    const result = tool(['commit-rules', 'commit.txt'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /MISSING_BLANK_LINE/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js commit-rules: body line too long fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'commit.txt');
    const longBody = 'feat: add capability\n\n' + 'x'.repeat(100);
    fs.writeFileSync(testFile, longBody);
    const result = tool(['commit-rules', 'commit.txt'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /BODY_LINE_TOO_LONG/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js commit-rules: valid multiline commit passes', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'commit.txt');
    const commit = 'feat: add new capability\n\nThis is a description.\nIt can span multiple lines.\n';
    fs.writeFileSync(testFile, commit);
    const result = tool(['commit-rules', 'commit.txt'], tmpdir);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /check passed/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

// ============================================================================
// pr-title-rules checks
// ============================================================================

test('lint.js pr-title-rules: emojis, flags, keycaps, digits, # and * pass the title check', () => {
  const { checkPrTitleRules } = require('../sai/tools/lint');
  for (const title of [
    'feat: ✨ add export',
    'feat(ui): 🇪🇸 add the Spanish flag',
    'fix: 1\uFE0F\u20E3 keycap in the title',
    'fix: move to 1.5.0',
    'docs: fix #12 and *star* markup',
  ]) {
    assert.deepEqual(checkPrTitleRules(title), [], title);
  }
});

test('lint.js pr-title-rules: an emoji before the type prefix reports only INVALID_FORMAT', () => {
  const { checkPrTitleRules } = require('../sai/tools/lint');
  const violations = checkPrTitleRules('✨ feat: add export');
  assert.deepEqual(violations.map(v => v.problem), ['INVALID_FORMAT']);
});

test('lint.js pr-title-rules: an emoji title over 70 characters reports only TITLE_TOO_LONG', () => {
  const { checkPrTitleRules } = require('../sai/tools/lint');
  const violations = checkPrTitleRules(`feat: ✨ ${'a'.repeat(70)}`);
  assert.deepEqual(violations.map(v => v.problem), ['TITLE_TOO_LONG']);
});

// ============================================================================
// glossary-format checks
// ============================================================================

test('lint.js glossary-format: valid glossary passes', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'GLOSSARY.md');
    const glossary = `# Project Glossary

A short description of the project.

## Language

**Term**: "A concise definition."
*Avoid*: wrong_term, bad_term

**Other**: "Another definition."
*Avoid*: other_wrong

## Relationships

- **Term** has many **Other** (one-to-many relationship)
`;
    fs.writeFileSync(testFile, glossary);
    const result = tool(['glossary-format', 'GLOSSARY.md'], tmpdir);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /check passed/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js glossary-index: index entries match their context files and cover the old glossary', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const dir = path.join(tmpdir, 'docs', 'glossary');
    fs.mkdirSync(dir, { recursive: true });
    const indexFile = path.join(dir, '0000-INDEX.md');
    fs.writeFileSync(indexFile, `# Glossary Index

- **Context** (glossary) — *Avoid*: none. A domain area with its own definitions file. [glossary](./glossary.md)
`);
    fs.writeFileSync(path.join(dir, 'glossary.md'), `# Glossary

## Language

**Context**: "A domain area with its own definitions file."
*Avoid*: none

## Relationships
`);
    const oldFile = path.join(tmpdir, 'GLOSSARY.md');
    fs.writeFileSync(oldFile, '**Context**: "A domain area with its own definitions file."\n*Avoid*: none\n');
    const ok = tool(['glossary-index', 'docs/glossary/0000-INDEX.md', '--old', 'GLOSSARY.md'], tmpdir);
    assert.equal(ok.status, 0, ok.stdout);

    fs.writeFileSync(oldFile, '**Context**: "A domain area with its own definitions file."\n**Unlisted**: "Not in the index."\n');
    const missing = tool(['glossary-index', 'docs/glossary/0000-INDEX.md', '--old', 'GLOSSARY.md'], tmpdir);
    assert.equal(missing.status, 1);
    assert.match(missing.stdout, /OLD_TERM_NOT_INDEXED/);

    fs.writeFileSync(path.join(dir, 'glossary.md'), `# Glossary

## Language

**Context**: "A redefined sentence."
*Avoid*: none
`);
    const mismatch = tool(['glossary-index', 'docs/glossary/0000-INDEX.md'], tmpdir);
    assert.equal(mismatch.status, 1);
    assert.match(mismatch.stdout, /INDEX_ENTRY_MISMATCH/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

/** Runs glossary-index over an index, its context files, and an optional old glossary; returns the problem codes. */
function glossaryProblems({ index, contexts = {}, old }) {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const dir = path.join(tmpdir, 'docs', 'glossary');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '0000-INDEX.md'), index);
    for (const [slug, content] of Object.entries(contexts)) fs.writeFileSync(path.join(dir, `${slug}.md`), content);
    const args = ['glossary-index', 'docs/glossary/0000-INDEX.md', '--json'];
    if (old !== undefined) {
      fs.writeFileSync(path.join(tmpdir, 'GLOSSARY.md'), old);
      args.push('--old', 'GLOSSARY.md');
    }
    const result = tool(args, tmpdir);
    const problems = JSON.parse(result.stdout).violations.map(violation => violation.problem);
    assert.equal(result.status, problems.length ? 1 : 0);
    return problems;
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
}

const GLOSSARY_INDEX = '# Glossary Index\n\n- **Order** (sales) — *Avoid*: cart, req. form. A request to buy. It has lines. [sales](./sales.md)\n';
const GLOSSARY_CONTEXT = '# Sales\n\nWhat customers buy.\n\n## Language\n\n**Order**: "A request to buy. It has lines."\n*Avoid*: cart, req. form\n\n## Relationships\n';

test('lint.js glossary-index: aliases and sentences may hold a period, and CRLF files pass', () => {
  const old = '# Old\n\n## Language\n\n**Order**: "A purchase."\n*Avoid*: cart\n';
  assert.deepEqual(glossaryProblems({ index: GLOSSARY_INDEX, contexts: { sales: GLOSSARY_CONTEXT }, old }), []);
  const crlf = text => text.replace(/\n/g, '\r\n');
  assert.deepEqual(glossaryProblems({ index: crlf(GLOSSARY_INDEX), contexts: { sales: crlf(GLOSSARY_CONTEXT) }, old: crlf(old) }), []);
});

test('lint.js glossary-index: one name in two contexts passes, a repeated definition or entry fails', () => {
  const billing = GLOSSARY_CONTEXT.replace('# Sales', '# Billing');
  const entry = GLOSSARY_INDEX.split('\n')[2];
  const both = `${GLOSSARY_INDEX}${entry.replace('(sales)', '(billing)').replace('[sales](./sales.md)', '[billing](./billing.md)')}\n`;
  assert.deepEqual(glossaryProblems({ index: both, contexts: { sales: GLOSSARY_CONTEXT, billing } }), []);
  assert.deepEqual(glossaryProblems({ index: `${GLOSSARY_INDEX}${entry}\n`, contexts: { sales: GLOSSARY_CONTEXT } }), ['DUPLICATE_INDEX_ENTRY']);
  const twice = GLOSSARY_CONTEXT.replace('\n## Relationships', '\n**Order**: "A later sentence."\n*Avoid*: none\n\n## Relationships');
  assert.deepEqual(glossaryProblems({ index: GLOSSARY_INDEX, contexts: { sales: twice } }), ['DUPLICATE_CONTEXT_TERM']);
});

test('lint.js glossary-index: a context file keeps the glossary structure, an unrelated file is ignored', () => {
  assert.deepEqual(glossaryProblems({ index: GLOSSARY_INDEX, contexts: { sales: GLOSSARY_CONTEXT, notes: 'Team notes.\n' } }), []);
  assert.deepEqual(glossaryProblems({ index: GLOSSARY_INDEX, contexts: { sales: GLOSSARY_CONTEXT.replace('\n## Relationships\n', '') } }), ['MISSING_RELATIONSHIPS_SECTION']);
  const unquoted = GLOSSARY_CONTEXT.replace('\n## Relationships', '\n**Line**: one item\n*Avoid*: none\n\n## Relationships');
  assert.deepEqual(glossaryProblems({ index: GLOSSARY_INDEX, contexts: { sales: unquoted } }), ['CONTEXT_ENTRY_MALFORMED']);
});

test('lint.js glossary-index --old: every block is read and an entry it cannot read fails', () => {
  const problems = old => glossaryProblems({ index: GLOSSARY_INDEX, contexts: { sales: GLOSSARY_CONTEXT }, old });
  const first = '# Old\n\n## Language\n\n**Order**: "A purchase."\n*Avoid*: cart\n\n## Relationships\n\n- **Order** has many **Line** (1..n)\n- **Order**: see above\n\n## Example dialogue\n\n**Dev**: What is an order?\n';
  assert.deepEqual(problems(first), []);
  assert.deepEqual(problems(`${first}\n# Change two\n\n## Language\n\n- **Refund**: money given back\n`), ['OLD_TERM_NOT_INDEXED']);
  assert.deepEqual(problems(`${first}\n## Language (change two)\n\n**Refund** (billing): "Money given back."\n`), ['OLD_ENTRY_UNREADABLE']);
  assert.deepEqual(problems(`${first}\n## Language (change two)\n\n### Refund\nMoney given back.\n*Avoid*: rebate\n`), ['OLD_ENTRY_UNREADABLE']);
  assert.deepEqual(problems('# Old\n\n| Term | Meaning |\n|---|---|\n| Refund | Money given back |\n'), ['OLD_ENTRY_UNREADABLE']);
});

test('lint.js glossary-format: missing H1 fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'GLOSSARY.md');
    const glossary = `## Language

**Term**: "definition"
*Avoid*: wrong_term
`;
    fs.writeFileSync(testFile, glossary);
    const result = tool(['glossary-format', 'GLOSSARY.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /MISSING_H1/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

// ============================================================================
// change-document checks
// ============================================================================

const { document } = require('./helpers/change-document-fixture');

test('lint.js change-document: a valid change document passes', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    fs.writeFileSync(path.join(tmpdir, 'document.md'), document('example-change'));
    const result = tool(['change-document', 'document.md'], tmpdir);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /check passed/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js change-document: a document without a Change name fails with the tool problem name', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    fs.writeFileSync(path.join(tmpdir, 'document.md'), document('example-change').replace(/^- Change name:.*\n/m, ''));
    const result = tool(['change-document', 'document.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /MISSING_CHANGE_NAME/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js change-document: a retired Ready to Propose block fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    fs.writeFileSync(path.join(tmpdir, 'block.md'), '## Ready to Propose\n\n**Change name**: example-change\n**What**: A thing.\n\n---\n');
    const result = tool(['change-document', 'block.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /RETIRED_FORMAT/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js change-document: carries no section list of its own', () => {
  const source = fs.readFileSync(TOOL, 'utf8');
  assert.match(source, /require\('\.\/change-document\.js'\)/);
  assert.doesNotMatch(source, /ready-to-propose/);
  assert.doesNotMatch(source, /'Implementation notes'/);
});

// ============================================================================
// artifact-review checks
// ============================================================================

test('lint.js artifact-review: valid review passes', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'review.md');
    const review = `- Identifier: H1
- Severity: High
- Artifact location: proposal.md
- Issue: Missing critical detail.
- Recommended correction: Add the missing section.

- Identifier: M1
- Severity: Medium
- Artifact location: specs/feature.md
- Issue: Clarity issue.
- Recommended correction: Rephrase for clarity.

Summary: High=1 Medium=1 Low=0
`;
    fs.writeFileSync(testFile, review);
    const result = tool(['artifact-review', 'review.md'], tmpdir);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /check passed/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js artifact-review: accepts CRLF and CR line endings', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'review.md');
    const review = `- Identifier: H1
- Severity: High
- Artifact location: proposal.md
- Issue: Missing critical detail.
- Recommended correction: Add the missing section.

Summary: High=1 Medium=0 Low=0
`;

    for (const lineEnding of ['\r\n', '\r']) {
      fs.writeFileSync(testFile, review.replace(/\n/g, lineEnding));
      const result = tool(['artifact-review', 'review.md'], tmpdir);
      assert.equal(result.status, 0, `line ending ${JSON.stringify(lineEnding)} should pass`);
      assert.match(result.stdout, /check passed/);
    }
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js artifact-review: invalid severity fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'review.md');
    const review = `- Identifier: C1
- Severity: Critical
- Artifact location: proposal.md
- Issue: Missing critical detail.
- Recommended correction: Add the missing section.

Summary: Critical=1 Medium=0 Low=0
`;
    fs.writeFileSync(testFile, review);
    const result = tool(['artifact-review', 'review.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /INVALID_SEVERITY/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js artifact-review: invalid summary format fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'review.md');
    const review = `- Identifier: H1
- Severity: High
- Artifact location: proposal.md
- Issue: Missing critical detail.
- Recommended correction: Add the missing section.

Summary: 1 High, 0 Medium, 0 Low
`;
    fs.writeFileSync(testFile, review);
    const result = tool(['artifact-review', 'review.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /INVALID_SUMMARY_FORMAT/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js artifact-review: invalid identifier format fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'review.md');
    const review = `- Identifier: Finding1
- Severity: High
- Artifact location: proposal.md
- Issue: Missing critical detail.
- Recommended correction: Add the missing section.

Summary: High=1 Medium=0 Low=0
`;
    fs.writeFileSync(testFile, review);
    const result = tool(['artifact-review', 'review.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /INVALID_IDENTIFIER_FORMAT/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js artifact-review: a block without the canonical field labels fails the tally check', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'review.md');
    const review = `### H1 — High
- **Artifact location**: proposal.md
- **Issue**: Missing critical detail.
- **Recommended correction**: Add the missing section.

Summary: High=1 Medium=0 Low=0
`;
    fs.writeFileSync(testFile, review);
    const result = tool(['artifact-review', 'review.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /SUMMARY_TALLY_MISMATCH/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js artifact-review: a block without a Summary line fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'review.md');
    const review = `- Identifier: L1
- Severity: Low
- Artifact location: proposal.md
- Issue: Wording.
- Recommended correction: Tighten the wording.
`;
    fs.writeFileSync(testFile, review);
    const result = tool(['artifact-review', 'review.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /MISSING_SUMMARY/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

// ============================================================================
// sai-learnings-format checks
// ============================================================================

test('lint.js sai-learnings-format: valid learnings passes', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'SAI_LEARNINGS.md');
    const learnings = `# SAI Learnings — My Project

This file documents repository-level build and test facts.

## Stack

- **Node version**: Must use Node 18.x
  *Observed:* example-change — tried Node 16.x, tests failed; Node 18.x passes

## Conventions

- **test command**: Run with \`npm test\` in project root
  *Observed:* example-change — discovered via CI logs

## Avoid

- **Python 2**: Repository requires Python 3.8+
  *Observed:* example-change — build script fails with Python 2

## Test Command

npm test
*Observed:* example-change
`;
    fs.writeFileSync(testFile, learnings);
    const result = tool(['sai-learnings-format', 'SAI_LEARNINGS.md'], tmpdir);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /check passed/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js sai-learnings-format: missing H1 fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'SAI_LEARNINGS.md');
    const learnings = `## Stack

- **key**: fact
  *Observed:* change
`;
    fs.writeFileSync(testFile, learnings);
    const result = tool(['sai-learnings-format', 'SAI_LEARNINGS.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /MISSING_H1/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js sai-learnings-format: missing required section fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'SAI_LEARNINGS.md');
    const learnings = `# SAI Learnings — My Project

Description.

## Stack

## Conventions

## Test Command
`;
    fs.writeFileSync(testFile, learnings);
    const result = tool(['sai-learnings-format', 'SAI_LEARNINGS.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /MISSING_SECTION/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js sai-learnings-format: wrong section order fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'SAI_LEARNINGS.md');
    const learnings = `# SAI Learnings — My Project

Description.

## Conventions

## Stack

## Avoid

## Test Command
`;
    fs.writeFileSync(testFile, learnings);
    const result = tool(['sai-learnings-format', 'SAI_LEARNINGS.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /WRONG_SECTION_ORDER/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

// ============================================================================
// step-contract checks
// ============================================================================

test('lint.js step-contract retired: the check is an unknown selection', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    fs.writeFileSync(path.join(tmpdir, 'interfaces.md'), '## Step 1: Setup\n');
    const result = tool(['step-contract', 'interfaces.md'], tmpdir);
    assert.notEqual(result.status, 0);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

// ============================================================================
// worker-emission-ownership checks
// ============================================================================

test('lint.js worker-emission-ownership: all real worker cards pass the check', () => {
  // Verify the invariant is mechanically enforced by checking all real worker cards
  const commandsDir = path.join(REPO_ROOT, 'sai', 'commands');
  const workerCards = [];

  // Recursively find all *worker*.md files
  function findWorkerCards(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        findWorkerCards(fullPath);
      } else if (entry.isFile() && entry.name.includes('worker') && entry.name.endsWith('.md')) {
        workerCards.push(fullPath);
      }
    }
  }

  findWorkerCards(commandsDir);

  // Every worker card must pass the check (zero violations)
  assert.ok(workerCards.length > 0, 'found at least one worker card');

  for (const cardPath of workerCards) {
    const content = fs.readFileSync(cardPath, 'utf8');
    const { checkWorkerEmissionOwnership } = require('../sai/tools/lint.js');
    const violations = checkWorkerEmissionOwnership(content);
    assert.equal(violations.length, 0, `worker card ${path.relative(REPO_ROOT, cardPath)} must pass the check but has ${violations.length} violation(s): ${violations.map(v => `${v.line}:${v.problem}`).join(', ')}`);
  }
});

test('lint.js worker-emission-ownership: real prose from worker cards passes', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'worker.md');
    // Real examples from the codebase that MUST pass
    const workerContent = `# Worker

## Progress Reporting

Emit progress events marking only the dispatch-local plan's steps.

## Feedback

MUST NOT emit, re-present, or duplicate the feedback-text prompt.

The progress-event-per-batch contract means each batch of work
produces exactly one progress event.
`;
    fs.writeFileSync(testFile, workerContent);
    const result = tool(['worker-emission-ownership', 'worker.md'], tmpdir);
    assert.equal(result.status, 0, 'real worker prose must pass');
    assert.match(result.stdout, /check passed/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js worker-emission-ownership: sai-state emit command fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'worker.md');
    const workerContent = `# Worker

Run: sai-state emit <id> explore-slice@1 '{"intent":"plan"}'
`;
    fs.writeFileSync(testFile, workerContent);
    const result = tool(['worker-emission-ownership', 'worker.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /WORKER_REFERENCES_STAGE_MACHINE_SURFACE/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js worker-emission-ownership: sai-state spawn command fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'worker.md');
    const workerContent = `# Worker

The coordinator calls sai-state spawn --key <session-key>.
`;
    fs.writeFileSync(testFile, workerContent);
    const result = tool(['worker-emission-ownership', 'worker.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /WORKER_REFERENCES_STAGE_MACHINE_SURFACE/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js worker-emission-ownership: stage machine ID fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'worker.md');
    const workerContent = `# Worker

Consult explore-idea@1 before continuing.
`;
    fs.writeFileSync(testFile, workerContent);
    const result = tool(['worker-emission-ownership', 'worker.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /WORKER_REFERENCES_STAGE_MACHINE_SURFACE/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js worker-emission-ownership: legacy /emit command fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'worker.md');
    const workerContent = `# Worker

POST /emit with the updated state.
`;
    fs.writeFileSync(testFile, workerContent);
    const result = tool(['worker-emission-ownership', 'worker.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /WORKER_REFERENCES_STAGE_MACHINE_SURFACE/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js worker-emission-ownership: bin/sai-state.js reference fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'worker.md');
    const workerContent = `# Worker

The worker must not invoke bin/sai-state.js directly.
`;
    fs.writeFileSync(testFile, workerContent);
    const result = tool(['worker-emission-ownership', 'worker.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /WORKER_REFERENCES_STAGE_MACHINE_SURFACE/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js worker-emission-ownership: sai-state reset command fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'worker.md');
    const workerContent = `# Worker

The coordinator must handle \`sai-state reset <id> review-steps@1\`.
`;
    fs.writeFileSync(testFile, workerContent);
    const result = tool(['worker-emission-ownership', 'worker.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /WORKER_REFERENCES_STAGE_MACHINE_SURFACE/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js worker-emission-ownership: review-steps reference in worker fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'worker.md');
    const workerContent = `# Worker

The machine review-steps@1 is coordinator-owned.
`;
    fs.writeFileSync(testFile, workerContent);
    const result = tool(['worker-emission-ownership', 'worker.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /WORKER_REFERENCES_STAGE_MACHINE_SURFACE/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

test('lint.js worker-emission-ownership: security-steps reference in worker fails', () => {
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  try {
    const testFile = path.join(tmpdir, 'worker.md');
    const workerContent = `# Worker

The machine security-steps@1 is coordinator-only.
`;
    fs.writeFileSync(testFile, workerContent);
    const result = tool(['worker-emission-ownership', 'worker.md'], tmpdir);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /WORKER_REFERENCES_STAGE_MACHINE_SURFACE/);
  } finally {
    fs.rmSync(tmpdir, { recursive: true });
  }
});

// ============================================================================
// Manifest test
// ============================================================================

test('the manifest projects sai tools to both harnesses includes lint.js', () => {
  const { loadInstallManifest } = require('../bin/install-manifest.js');
  const manifest = loadInstallManifest(REPO_ROOT);
  const sources = fs.readdirSync(path.join(REPO_ROOT, 'sai', 'tools')).filter(name => name.endsWith('.js'));
  assert.ok(sources.includes('lint.js'), 'lint.js is in sai/tools');

  const rule = manifest.projections.find(projection => projection.id === 'sai-tools');
  assert.ok(rule, 'sai-tools projection exists');
  assert.deepEqual(rule.destination, { class: 'sai', path: 'tools' });
});

// ============================================================================
// review-report checks
// ============================================================================

const REVIEW_REPORT = ({ security = 'Yes', performance = 'No', accessibility = 'No', summary = 'Summary: Critical=1 High=0 Medium=1 Low=0 Questions=1', medium = '#### M1 — Rename helper (EXCLUDED: cosmetic)' } = {}) => `# Code Review — Demo

**Reviewed:** \`main\` abc..def · 2026-12-17

**Scope:** diff against \`main\`

## Security Surface Triage

- **Surface touched:** ${security}

---

## Performance Surface Triage

- **Surface touched:** ${performance}

---

## Accessibility Surface Triage

- **Surface touched:** ${accessibility}

---

## Findings

### Critical

#### C1 — Missing null check (FIXED)
- **Location:** \`src/a.js:3\`

### High

None.

### Medium

${medium}
- **Location:** \`src/b.js:9\`

### Low

None.

### Questions

#### Q1 — Which limit applies?
- **Location:** general

---

${summary}
`;

function reviewReport(text) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-review-'));
  const relative = 'openspec/changes/my-change/review.md';
  fs.mkdirSync(path.join(dir, path.dirname(relative)), { recursive: true });
  fs.writeFileSync(path.join(dir, relative), text);
  const result = spawnSync(process.execPath, [TOOL, 'review-report', relative, '--json', '--cwd', dir], { encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  return { status: result.status, payload: result.stdout ? JSON.parse(result.stdout) : null, stderr: result.stderr };
}

test('lint.js review-report: the help example passes a valid report and returns its counts and triage values', () => {
  const { USAGE } = require('../sai/tools/lint.js');
  const usageKit = require('../sai/tools/usage');
  const [example] = USAGE.subcommands['review-report'].examples;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-review-example-'));
  try {
    const args = usageKit.exampleArguments(example);
    fs.mkdirSync(path.join(dir, path.dirname(args[1])), { recursive: true });
    fs.writeFileSync(path.join(dir, args[1]), REVIEW_REPORT());
    const result = spawnSync(process.execPath, [TOOL, ...args, '--cwd', dir], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.ok, true);
    assert.deepEqual(payload.counts, { critical: 1, high: 0, medium: 1, low: 0, questions: 1 });
    assert.deepEqual(payload.surface_touched, { security: 'Yes', performance: 'No', accessibility: 'No' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('lint.js review-report: an illegible triage value passes the check and comes back illegible', () => {
  const result = reviewReport(REVIEW_REPORT({ performance: 'Maybe' }));
  assert.equal(result.status, 0);
  assert.deepEqual(result.payload.surface_touched, { security: 'Yes', performance: 'illegible', accessibility: 'No' });
});

test('lint.js review-report: a missing triage line, a wrong identifier, and a wrong tally fail', () => {
  const missing = reviewReport(REVIEW_REPORT().replace('- **Surface touched:** No\n\n---\n\n## Accessibility', '\n---\n\n## Accessibility'));
  assert.equal(missing.status, 1);
  assert.deepEqual(missing.payload.violations.map(v => v.problem), ['MISSING_SURFACE_TOUCHED']);
  assert.equal(missing.payload.surface_touched.performance, 'illegible');
  const wrong = reviewReport(REVIEW_REPORT({ medium: '#### H2 — Rename helper' }));
  assert.deepEqual(wrong.payload.violations.map(v => v.problem), ['SEVERITY_IDENTIFIER_MISMATCH']);
  const unnamed = reviewReport(REVIEW_REPORT({ medium: '#### Rename helper' }));
  assert.deepEqual(unnamed.payload.violations.map(v => v.problem), ['FINDING_WITHOUT_IDENTIFIER']);
  const tally = reviewReport(REVIEW_REPORT({ summary: 'Summary: Critical=0 High=0 Medium=1 Low=0 Questions=1' }));
  assert.deepEqual(tally.payload.violations.map(v => v.problem), ['SUMMARY_TALLY_MISMATCH']);
  const form = reviewReport(REVIEW_REPORT({ summary: 'Summary: Critical=1' }));
  assert.deepEqual(form.payload.violations.map(v => v.problem), ['INVALID_SUMMARY_FORMAT']);
  const empty = reviewReport('\n');
  assert.deepEqual(empty.payload.violations.map(v => v.problem), ['EMPTY_REPORT']);
});
