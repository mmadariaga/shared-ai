'use strict';

// The findings tool of /sai-deep-review (`finding-marks.js`): finding states for the Assessment and the Close, and
// the check of the exclusion marks an expert wrote against the reports preserved before its pass.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const usage = require('../sai/tools/usage');
const marks = require('../sai/tools/finding-marks.js');

const ROOT = path.join(__dirname, '..');
const TOOL = path.join(ROOT, 'sai', 'tools', 'finding-marks.js');
const PLAN_GIT = path.join(ROOT, 'sai', 'tools', 'plan-git.js');
const REVIEW = 'openspec/changes/my-change/review.md';
const SECURITY = 'openspec/changes/my-change/security.md';

const REVIEW_TEXT = `# Code Review — My Change

## Security Surface Triage

- **Surface touched:** Yes

## Findings

### Critical

#### C1 — Missing null check
- **Location:** \`src/a.js:3\`

### High

#### H1 — Fixed already (FIXED)
- **Location:** \`src/a.js:9\`

### Medium

#### M1 — Rename helper (EXCLUDED: cosmetic)
- **Location:** \`src/b.js:1\`

#### M2 — Cache the lookup
- **Location:** \`src/b.js:4\`

### Low

None.

### Questions

#### Q1 — Which limit applies?
- **Location:** general

\`\`\`
#### C9 — inside a fence, not a finding
\`\`\`

Summary: Critical=1 High=1 Medium=2 Low=0 Questions=1
`;

const SECURITY_TEXT = `# Security Report — My Change

**Scope:** diff against main

## SAST Findings

### H1 [High] CWE-89 — SQL built from input
- **Location:** \`src/db.js:4\`

## Acknowledged Trade-offs (from change artifacts)

### H7 — not a finding section

Summary: Critical=0 High=1 Medium=0 Low=0
`;

function git(cwd, args) {
  const result = spawnSync('git', ['-c', 'user.email=test@example.com', '-c', 'user.name=test', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function write(root, relative, text) {
  fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  fs.writeFileSync(path.join(root, relative), text);
}

function project(t, { ignoreSecurity = false } = {}) {
  const base = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(base, 'finding-marks-repo-'));
  const build = fs.mkdtempSync(path.join(base, 'finding-marks-build-'));
  t.after(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(build, { recursive: true, force: true });
  });
  git(root, ['init', '-q']);
  write(root, 'src/a.js', 'a\n');
  if (ignoreSecurity) write(root, '.gitignore', 'security.md\n');
  write(root, REVIEW, REVIEW_TEXT);
  write(root, SECURITY, SECURITY_TEXT);
  git(root, ['add', '-A']);
  git(root, ['commit', '-qm', 'base']);
  fs.writeFileSync(path.join(build, 'baseline-dirty.txt'), '');
  const planGit = args => {
    const result = spawnSync(process.execPath, [PLAN_GIT, ...args, '--build-dir', build, '--json', '--cwd', root], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return JSON.parse(result.stdout);
  };
  planGit(['baseline', '--base', git(root, ['rev-parse', 'HEAD']), '--adopt-head']);
  const reportsFile = path.join(build, 'reports.txt');
  fs.writeFileSync(reportsFile, `${REVIEW}\n${SECURITY}\n`);
  const snapshot = () => planGit(['snapshot', '--preserve-file', reportsFile]).snapshot;
  const findings = list => {
    const file = path.join(build, 'expert-1.json');
    fs.writeFileSync(file, JSON.stringify({ status: 'completed', findings: list }));
    return file;
  };
  const run = args => {
    const result = spawnSync(process.execPath, [TOOL, ...args, '--json', '--cwd', root], { encoding: 'utf8' });
    return { status: result.status, payload: result.stdout ? JSON.parse(result.stdout) : null, stderr: result.stderr };
  };
  const verify = (token, file, extra = []) => run(['verify', '--build-dir', build, '--snapshot', token, '--findings-file', file, '--report', REVIEW, '--report', SECURITY, ...extra]);
  const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
  return { root, build, snapshot, findings, run, verify, read };
}

const exclusion = (identifier, correction) => ({ identifier, severity: 'High', location: REVIEW, issue: 'x', correction, paths: [REVIEW] });

test('every help example runs through the tool on a fixture', t => {
  assert.deepEqual(usage.lint(marks.USAGE), []);
  const f = project(t);
  const token = f.snapshot();
  f.findings([]);
  for (const [name, entry] of Object.entries(marks.USAGE.subcommands)) {
    for (const example of entry.examples) {
      const args = usage.exampleArguments(example).map(word => word
        .replace('/tmp/claude/sai/build-demo-Q1w2E3', f.build)
        .replace('/tmp/claude/sai/report-demo/expert-1.json', path.join(f.build, 'expert-1.json'))
        .replace('0f1e2d3c4b5a6978', token)
        .replace('/path/to/project', f.root));
      assert.equal(usage.check(marks.USAGE, args), null, example);
      const result = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8' });
      assert.equal(result.status, 0, `${name}: ${result.stderr}${result.stdout}`);
      assert.equal(JSON.parse(result.stdout).ok, true);
    }
  }
});

test('list gives each finding its source-qualified id, severity, title, and state, outside fences and non-finding sections', t => {
  const f = project(t);
  const { status, payload } = f.run(['list', '--report', REVIEW, '--report', SECURITY]);
  assert.equal(status, 0);
  assert.deepEqual(payload.findings.map(({ id, severity, state, title, reason }) => [id, severity, state, title, reason]), [
    ['review:C1', 'Critical', 'open', 'Missing null check', undefined],
    ['review:H1', 'High', 'fixed', 'Fixed already', undefined],
    ['review:M1', 'Medium', 'excluded', 'Rename helper', 'cosmetic'],
    ['review:M2', 'Medium', 'open', 'Cache the lookup', undefined],
    ['review:Q1', 'Question', 'question', 'Which limit applies?', undefined],
    ['security:H1', 'High', 'open', 'CWE-89 — SQL built from input', undefined],
  ]);
  assert.deepEqual(payload.counts, { fixable: 5, open: 3, fixed: 1, excluded: 1, questions: 1 });
  assert.equal(f.run(['list', '--report', 'openspec/changes/my-change/missing.md']).status, 2);
});

test('verify accepts only the marks the expert names, on fixable unmarked findings, including an ignored report', t => {
  const f = project(t, { ignoreSecurity: true });
  const token = f.snapshot();
  fs.writeFileSync(path.join(f.root, REVIEW), f.read(REVIEW).replace('#### M2 — Cache the lookup', '#### M2 — Cache the lookup (EXCLUDED: cold path)'));
  fs.writeFileSync(path.join(f.root, SECURITY), f.read(SECURITY).replace('— SQL built from input', '— SQL built from input (EXCLUDED: input is a constant)'));
  const file = f.findings([exclusion('review:M2', 'cold path'), exclusion('security:H1', 'input is a constant')]);
  const { status, payload } = f.verify(token, file);
  assert.equal(status, 0, JSON.stringify(payload));
  assert.equal(payload.verdict, 'clean');
  assert.deepEqual(payload.reports.map(report => report.accepted), [['review:M2'], ['security:H1']]);
});

test('verify names each violation and --repair keeps only the accepted marks', t => {
  const f = project(t);
  const token = f.snapshot();
  const edited = f.read(REVIEW)
    .replace('#### C1 — Missing null check', '#### C1 — Missing null check (EXCLUDED: wrong reason)')
    .replace('#### M2 — Cache the lookup', '#### M2 — Cache the lookup (EXCLUDED: cold path)')
    .replace('#### Q1 — Which limit applies?', '#### Q1 — Which limit applies? (EXCLUDED: asked)')
    .replace('#### M1 — Rename helper (EXCLUDED: cosmetic)', '#### M1 — Rename helper (EXCLUDED: cosmetic) (EXCLUDED: again)')
    .replace('- **Location:** `src/b.js:4`', '- **Location:** `src/b.js:5`');
  fs.writeFileSync(path.join(f.root, REVIEW), edited);
  const file = f.findings([
    exclusion('review:C1', 'right reason'),
    exclusion('review:M2', 'cold path'),
    exclusion('review:Q1', 'asked'),
    exclusion('review:M1', 'again'),
    exclusion('review:L9', 'nothing'),
  ]);
  const { status, payload } = f.verify(token, file, ['--repair']);
  assert.equal(status, 1);
  assert.equal(payload.verdict, 'repaired');
  const kinds = payload.violations.map(violation => `${violation.kind}:${violation.identifier ?? ''}`).sort();
  assert.deepEqual(kinds, [
    'marked-finding:review:M1',
    'named-without-mark:review:C1',
    'names-marked-finding:review:M1',
    'names-question:review:Q1',
    'other-edit:',
    'question-marked:review:Q1',
    'unknown-finding:review:L9',
    'unnamed-mark:review:C1',
  ].sort());
  assert.equal(f.read(REVIEW), REVIEW_TEXT.replace('#### M2 — Cache the lookup', '#### M2 — Cache the lookup (EXCLUDED: cold path)'));
  assert.equal(f.read(SECURITY), SECURITY_TEXT, 'an untouched report stays as it was');
});

test('verify refuses a stale snapshot and a report the snapshot did not preserve', t => {
  const f = project(t);
  const token = f.snapshot();
  const file = f.findings([]);
  assert.equal(f.verify('0000000000000000', file).status, 2);
  const other = f.run(['verify', '--build-dir', f.build, '--snapshot', token, '--findings-file', file, '--report', 'openspec/changes/my-change/performance.md']);
  assert.equal(other.status, 1);
  assert.equal(other.payload.violations[0].kind, 'not-preserved');
});

test('verify --repair keeps the CRLF line endings of a report', t => {
  const f = project(t);
  fs.writeFileSync(path.join(f.root, REVIEW), REVIEW_TEXT.replace(/\n/g, '\r\n'));
  const token = f.snapshot();
  fs.writeFileSync(path.join(f.root, REVIEW), f.read(REVIEW).replace('#### C1 — Missing null check', '#### C1 — Missing null check (EXCLUDED: unnamed)'));
  const { status, payload } = f.verify(token, f.findings([]), ['--repair']);
  assert.equal(status, 1);
  assert.equal(payload.verdict, 'repaired');
  assert.equal(f.read(REVIEW), REVIEW_TEXT.replace(/\n/g, '\r\n'));
});
