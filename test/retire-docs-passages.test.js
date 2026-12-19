'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const manifest = require('../sai/install-manifest.json');
const { resolveProfile, translate } = require('../bin/capabilities');

const REPO_ROOT = path.join(__dirname, '..');
const TOOL = path.join(REPO_ROOT, 'sai', 'tools', 'retire-docs-passages.js');
const RECORD = 'docs/ddr/0042-retire-applied-passages.md';

const RECORD_TEXT = `# DDR 0042: Retire applied passages with a bounded review

## Status

Accepted

## Decision

The command SHALL search the instruction roots for a literal passage that applies the decision, and must keep the whole condition.

## Provenance

Change \`retire-docs-applied-passages\`, decision "Retire applied passages with a bounded review".
`;

const ALPHA_TEXT = `# Alpha

## Rule

The literal passage stays intact and the surrounding file is never restructured.

- First item stays.
- The second item applies the decision and must keep the whole condition.
- Third item stays.
`;

const BETA_TEXT = `# Beta

A literal passage here applies the decision.
`;

const GAMMA_TEXT = `---
description: A literal passage in frontmatter applies the decision.
---

# Literal passage heading

## Body

Unrelated text.
`;

const DELTA_TEXT = `# Delta

The rule is recorded in DDR 0042 and stays active.
`;

const ZETA_TEXT = `# Zeta

The first sentence is unrelated. The literal passage applies the decision here. A third sentence stays.
`;

const UNICODE_TEXT = `# Unicode

An em dash — before the match. The literal passage applies the decision here. A closing sentence stays.
`;

const EPSILON_TEXT = `# Epsilon

The rule applies here.

When the banner is enabled, keep the whole condition.
`;

function project(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-retire-passages-'));
  for (const [relative, content] of Object.entries(files)) {
    const absolute = path.join(root, relative);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, content);
  }
  return root;
}

function fixture(t) {
  const root = project({
    [RECORD]: RECORD_TEXT,
    'sai/policies/alpha.md': ALPHA_TEXT,
    'sai/policies/epsilon.md': EPSILON_TEXT,
    'sai/commands/beta/body.md': BETA_TEXT,
    'skills/gamma/SKILL.md': GAMMA_TEXT,
    'sai/commands/delta/cite.md': 'Unrelated text.',
    'sai/policies/zeta.md': ZETA_TEXT,
    'sai/policies/unicode.md': UNICODE_TEXT,
  });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function run(root, args) {
  return spawnSync(process.execPath, [TOOL, ...args, '--cwd', root], { encoding: 'utf8' });
}

function okJson(result) {
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
}

function output(result, status) {
  assert.equal(result.status, status, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
}

function scan(root, extra = []) {
  return okJson(run(root, [
    'scan', '--record-file', RECORD, '--root', 'sai/commands', '--root', 'sai/policies',
    '--root', 'skills', '--generic-limit', '100', ...extra,
  ]));
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function writeFile(root, relative, content) {
  const absolute = path.join(root, relative);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, content);
  return absolute;
}

function reviewFor(findings, overrides = new Map()) {
  return {
    verdicts: findings.map((finding) => overrides.get(finding.identifier) || {
      identifier: finding.identifier,
      literal: true,
      applies: true,
      reason: 'The quoted block states the rule the record decided.',
    }),
  };
}

function validate(root, scanFile, review, outFile, extra = []) {
  const reviewFile = writeFile(root, `review-${path.basename(outFile)}`, `${JSON.stringify(review, null, 2)}\n`);
  return run(root, [
    'validate', '--findings-file', scanFile, '--verdicts-file', reviewFile,
    '--out-file', outFile, ...extra,
  ]);
}

function revisedBlock(root, relative, quote, start) {
  const startByte = start ?? fs.readFileSync(path.join(root, relative)).indexOf(quote);
  return { path: relative, start_byte: startByte, end_byte: startByte + Buffer.byteLength(quote), quote };
}

/* --------------------------------------------------------------------------------------------
 * Discovery
 * ------------------------------------------------------------------------------------------ */

test('E4 exact discovery counts each literal block once and skips headings and frontmatter', (t) => {
  const root = fixture(t);
  const result = scan(root);

  assert.equal(result.skipped, false);
  const alpha = result.findings.filter((finding) => finding.path === 'sai/policies/alpha.md');
  assert.equal(alpha.length, 2, 'one paragraph and one list item match, each once');
  const paragraph = alpha.find((finding) => finding.quote.startsWith('The literal passage stays intact'));
  const item = alpha.find((finding) => finding.quote.startsWith('- The second item'));
  assert.ok(paragraph, 'the paragraph is a finding');
  assert.ok(item, 'the list item is a finding');
  assert.ok(paragraph.terms.includes('literal') && paragraph.terms.includes('passage'),
    'several matching terms collapse into one finding');
  assert.equal(paragraph.citation, false);
  assert.equal(result.findings.some((finding) => finding.path.startsWith('skills/gamma/')), false,
    'a heading-only and a frontmatter match are never findings');
  assert.equal(item.start_line, 8);
  const zeta = result.findings.find((finding) => finding.path === 'sai/policies/zeta.md');
  assert.equal(zeta.quote, 'The literal passage applies the decision here.',
    'a prose paragraph is shown as the matching sentence, not the whole paragraph');
});

test('E3 a block that names the record is a citation, not an uncited application', (t) => {
  const root = fixture(t);
  writeFile(root, 'sai/commands/delta/cite.md', DELTA_TEXT);
  writeFile(root, 'skills/by-title.md', 'Follow [Retire applied passages with a bounded review](somewhere.md).\n');
  const result = scan(root);
  const delta = result.findings.find((finding) => finding.path === 'sai/commands/delta/cite.md');
  assert.ok(delta);
  assert.equal(delta.citation, true);
  const beta = result.findings.find((finding) => finding.path === 'sai/commands/beta/body.md');
  assert.equal(beta.citation, false);
  const citationsOnly = scan(root, ['--generic-limit', '0']);
  assert.equal(citationsOnly.skipped, true);
  assert.deepEqual(citationsOnly.findings.map(({ path, citation }) => [path, citation]), [
    ['sai/commands/delta/cite.md', true],
    ['skills/by-title.md', true],
  ]);
});

test('discovery excludes AGENTS.md, setext headings, and standalone fenced blocks', (t) => {
  const root = fixture(t);
  writeFile(root, 'sai/commands/AGENTS.md', 'Retire the literal passage.\n');
  writeFile(root, 'skills/format.md', 'Retire the literal passage\n===\n\n~~~text\nRetire the literal passage.\n~~~\n');
  assert.ok(!scan(root).findings.some((finding) => /AGENTS|format/.test(finding.path)));
});

test('E7 generic terms are excluded and reported, and an empty term set skips the search', (t) => {
  const root = fixture(t);
  const result = scan(root, ['--generic-limit', '0']);
  assert.equal(result.skipped, true);
  assert.deepEqual(result.findings, []);
  assert.equal(result.terms.length, 0);
  assert.ok(result.excluded_terms.length > 0);
  assert.ok(result.notices.some((notice) => /^Excluded generic term/.test(notice)));
  assert.ok(result.notices.some((notice) => /the passage search is skipped/.test(notice)));
});

test('absent instruction roots are reported as empty, not failed scans', (t) => {
  const root = project({
    [RECORD]: RECORD_TEXT,
    'skills/one/SKILL.md': BETA_TEXT,
  });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const result = scan(root);
  assert.deepEqual(result.findings.map(({ path }) => path), ['skills/one/SKILL.md']);
  assert.ok(result.notices.includes('Instruction root is absent: sai/commands.'));
  assert.ok(result.notices.includes('Instruction root is absent: sai/policies.'));
});

test('I2 a record’s Markdown link contributes a named path outside its Decision vocabulary', (t) => {
  const root = fixture(t);
  const named = 'sai/policies/quadwidget.md';
  writeFile(root, RECORD, `${RECORD_TEXT}\nSee [this file](../../${named}).\n`);
  writeFile(root, 'sai/commands/named.md', `Fetch \`@${named}\` on launch.\n`);
  const result = scan(root);
  assert.ok(result.terms.some((term) => term.text === named && term.kind === 'path'));
  assert.deepEqual(result.findings.find((finding) => finding.path === 'sai/commands/named.md').terms, [named]);
});

/* --------------------------------------------------------------------------------------------
 * Reviewer validation
 * ------------------------------------------------------------------------------------------ */

test('I5 every finding takes exactly one verdict, and missing, duplicate, or unknown verdicts are refused', (t) => {
  const root = fixture(t);
  const scanFile = path.join(root, 'scan.json');
  okJson(run(root, [
    'scan', '--record-file', RECORD, '--root', 'sai/commands', '--root', 'sai/policies',
    '--root', 'skills', '--generic-limit', '100', '--out-file', scanFile,
  ]));
  const scanned = JSON.parse(fs.readFileSync(scanFile, 'utf8'));
  assert.ok(scanned.findings.length >= 3);

  const missing = reviewFor(scanned.findings.slice(1));
  const missingResult = validate(root, scanFile, missing, path.join(root, 'accepted-missing.json'));
  assert.equal(missingResult.status, 1);
  assert.ok(output(missingResult, 1).errors.some((error) => /missing verdict/.test(error)));

  const duplicate = reviewFor(scanned.findings);
  duplicate.verdicts.push({ ...duplicate.verdicts[0] });
  const duplicateResult = validate(root, scanFile, duplicate, path.join(root, 'accepted-duplicate.json'));
  assert.equal(duplicateResult.status, 1);
  assert.ok(output(duplicateResult, 1).errors.some((error) => /duplicate verdict/.test(error)));

  const unknown = reviewFor(scanned.findings);
  unknown.verdicts.push({ identifier: 'F99', literal: true, applies: true, reason: 'unknown' });
  const unknownResult = validate(root, scanFile, unknown, path.join(root, 'accepted-unknown.json'));
  assert.equal(unknownResult.status, 1);
  assert.ok(output(unknownResult, 1).errors.some((error) => /unknown finding: F99/.test(error)));
});

test('I3 a revised block keeps the whole condition, must be literal, and coalesces matches at the same occurrence', (t) => {
  const root = fixture(t);
  const scanFile = path.join(root, 'scan.json');
  okJson(run(root, [
    'scan', '--record-file', RECORD, '--root', 'sai/commands', '--root', 'sai/policies',
    '--root', 'skills', '--generic-limit', '100', '--out-file', scanFile,
  ]));
  const scanned = JSON.parse(fs.readFileSync(scanFile, 'utf8'));
  const epsilon = scanned.findings.find((finding) => finding.path === 'sai/policies/epsilon.md');
  assert.ok(epsilon);
  const epsilonFindings = scanned.findings.filter((finding) => finding.path === epsilon.path);
  assert.equal(epsilonFindings.length, 2);
  const revised = reviewFor(scanned.findings, new Map(epsilonFindings.map(({ identifier }) => [
    identifier,
    {
      identifier,
      literal: true,
      applies: true,
      reason: 'The condition belongs to the rule.',
      revised_block: revisedBlock(root, epsilon.path, 'The rule applies here.\n\nWhen the banner is enabled, keep the whole condition.'),
    },
  ])));
  const acceptedFile = path.join(root, 'accepted.json');
  const accepted = okJson(validate(root, scanFile, revised, acceptedFile));
  assert.equal(accepted.ok, true);
  const [acceptedFinding, ...duplicates] = JSON.parse(fs.readFileSync(acceptedFile, 'utf8'))
    .findings.filter((finding) => finding.path === epsilon.path);
  assert.deepEqual(duplicates, []);
  assert.match(acceptedFinding.quote, /When the banner is enabled, keep the whole condition\./,
    'the accepted block carries the condition');

  const alpha = scanned.findings.find((finding) => finding.path === 'sai/policies/alpha.md'
    && finding.quote.startsWith('The literal passage'));
  const heading = validate(root, scanFile, reviewFor(scanned.findings, new Map([[
    alpha.identifier,
    {
      identifier: alpha.identifier,
      literal: true,
      applies: true,
      reason: 'heading',
      revised_block: revisedBlock(root, alpha.path, '## Rule\n\nThe literal passage stays intact and the surrounding file is never restructured.'),
    },
  ]])), path.join(root, 'accepted-heading.json'));
  assert.equal(heading.status, 1);
  assert.ok(output(heading, 1).errors.some((error) => /includes a heading/.test(error)));

  const absent = validate(root, scanFile, reviewFor(scanned.findings, new Map([[
    alpha.identifier,
    {
      identifier: alpha.identifier,
      literal: true,
      applies: true,
      reason: 'absent',
      revised_block: revisedBlock(root, alpha.path, 'This text is absent from the file.', alpha.start_byte),
    },
  ]])), path.join(root, 'accepted-absent.json'));
  assert.equal(absent.status, 1);
  assert.ok(output(absent, 1).errors.some((error) => /not literal bytes/.test(error)));
});

test('I3 revised ranges cannot relocate duplicate text or stop mid-instruction', (t) => {
  const root = fixture(t);
  const relative = 'sai/policies/repeated.md';
  const quote = 'A literal passage applies.';
  const text = `${quote} Other text.\n\n${quote} Other text.\n`;
  writeFile(root, relative, text);
  const scanFile = path.join(root, 'scan.json');
  scan(root, ['--out-file', scanFile]);
  const { findings } = JSON.parse(fs.readFileSync(scanFile, 'utf8'));
  const [first, second] = findings.filter((finding) => finding.path === relative);
  assert.ok(second);
  const check = (block, name) => validate(root, scanFile, reviewFor(findings, new Map([[first.identifier, {
    identifier: first.identifier, literal: true, applies: true, reason: 'Reason.', revised_block: block,
  }]])), path.join(root, `${name}.json`));
  assert.match(output(check(revisedBlock(root, relative, quote, second.start_byte), 'wrong'), 1).errors[0], /scanned range/);
  assert.match(output(check(revisedBlock(root, relative, `${quote} Other`), 'partial'), 1).errors[0], /complete instruction/);
  const acceptedFile = path.join(root, 'right.json');
  okJson(check(revisedBlock(root, relative, `${quote} Other text.`), 'right'));
  const accepted = JSON.parse(fs.readFileSync(acceptedFile, 'utf8')).findings.filter((finding) => finding.path === relative);
  assert.equal(accepted.length, 2);
});

test('I5 a verdict that fails either check is rejected, not shown as a passage', (t) => {
  const root = fixture(t);
  const scanFile = path.join(root, 'scan.json');
  okJson(run(root, [
    'scan', '--record-file', RECORD, '--root', 'sai/commands', '--root', 'sai/policies',
    '--root', 'skills', '--generic-limit', '100', '--out-file', scanFile,
  ]));
  const scanned = JSON.parse(fs.readFileSync(scanFile, 'utf8'));
  const beta = scanned.findings.find((finding) => finding.path === 'sai/commands/beta/body.md');
  const review = reviewFor(scanned.findings, new Map([[
    beta.identifier,
    { identifier: beta.identifier, literal: true, applies: false, reason: 'The mention does not apply the decision.' },
  ]]));
  const acceptedFile = path.join(root, 'accepted.json');
  const accepted = okJson(validate(root, scanFile, review, acceptedFile));
  assert.equal(accepted.rejected, 1);
  const acceptedDoc = JSON.parse(fs.readFileSync(acceptedFile, 'utf8'));
  assert.equal(acceptedDoc.rejected[0].identifier, beta.identifier);
  assert.equal(acceptedDoc.findings.some((finding) => finding.identifier === beta.identifier), false);
});

/* --------------------------------------------------------------------------------------------
 * Confirmed removal
 * ------------------------------------------------------------------------------------------ */

test('I7 two confirmed deletions in one file shift the second range and keep every surrounding byte', (t) => {
  const root = fixture(t);
  const scanFile = path.join(root, 'scan.json');
  okJson(run(root, [
    'scan', '--record-file', RECORD, '--root', 'sai/commands', '--root', 'sai/policies',
    '--root', 'skills', '--generic-limit', '100', '--out-file', scanFile,
  ]));
  const scanned = JSON.parse(fs.readFileSync(scanFile, 'utf8'));
  const acceptedFile = path.join(root, 'accepted.json');
  okJson(validate(root, scanFile, reviewFor(scanned.findings), acceptedFile));
  const accepted = JSON.parse(fs.readFileSync(acceptedFile, 'utf8'));
  const alphaFile = path.join(root, 'sai/policies/alpha.md');
  const original = fs.readFileSync(alphaFile);
  const first = accepted.findings.find((finding) => finding.path === 'sai/policies/alpha.md'
    && finding.quote.startsWith('The literal passage'));
  const second = accepted.findings.find((finding) => finding.path === 'sai/policies/alpha.md'
    && finding.quote.startsWith('- The second item'));
  assert.ok(first && second);

  const removed = okJson(run(root, ['remove', '--findings-file', acceptedFile, '--identifier', first.identifier]));
  assert.equal(removed.ok, true);
  assert.deepEqual(fs.readFileSync(alphaFile), Buffer.concat([original.slice(0, first.start_byte), original.slice(first.end_byte)]));

  const shiftedFile = path.join(root, 'accepted-shifted.json');
  const shifted = okJson(run(root, [
    'shift', '--findings-file', acceptedFile, '--file', 'sai/policies/alpha.md',
    '--removed-start', String(first.start_byte), '--removed-end', String(first.end_byte),
    '--expected-sha256', removed.sha256,
    '--out-file', shiftedFile,
  ]));
  assert.equal(shifted.ok, true);
  const after = fs.readFileSync(alphaFile);
  const shiftedFindings = JSON.parse(fs.readFileSync(shiftedFile, 'utf8')).findings;
  const moved = shiftedFindings.find((finding) => finding.identifier === second.identifier);
  const length = first.end_byte - first.start_byte;
  assert.equal(moved.start_byte, second.start_byte - length);
  assert.equal(moved.end_byte, second.end_byte - length);
  assert.equal(moved.expected_sha256, sha256(after));

  const secondRemoval = okJson(run(root, ['remove', '--findings-file', shiftedFile, '--identifier', second.identifier]));
  assert.equal(secondRemoval.ok, true);
  const final = fs.readFileSync(alphaFile);
  assert.deepEqual(final, Buffer.concat([
    original.slice(0, first.start_byte),
    original.slice(first.end_byte, second.start_byte),
    original.slice(second.end_byte),
  ]));
});

test('I3/I7 a sentence-sized passage is removed with its separator, leaving the rest of the line intact', (t) => {
  const root = fixture(t);
  const scanFile = path.join(root, 'scan.json');
  okJson(run(root, [
    'scan', '--record-file', RECORD, '--root', 'sai/commands', '--root', 'sai/policies',
    '--root', 'skills', '--generic-limit', '100', '--out-file', scanFile,
  ]));
  const scanned = JSON.parse(fs.readFileSync(scanFile, 'utf8'));
  const acceptedFile = path.join(root, 'accepted.json');
  okJson(validate(root, scanFile, reviewFor(scanned.findings), acceptedFile));
  const accepted = JSON.parse(fs.readFileSync(acceptedFile, 'utf8'));
  const zeta = accepted.findings.find((finding) => finding.path === 'sai/policies/zeta.md');
  assert.ok(zeta);
  okJson(run(root, ['remove', '--findings-file', acceptedFile, '--identifier', zeta.identifier]));
  assert.equal(
    fs.readFileSync(path.join(root, 'sai/policies/zeta.md'), 'utf8'),
    '# Zeta\n\nThe first sentence is unrelated. A third sentence stays.\n',
  );
});

test('I7 byte ranges stay exact in a file that holds non-ASCII text before and inside the block', (t) => {
  const root = fixture(t);
  const scanFile = path.join(root, 'scan.json');
  okJson(run(root, [
    'scan', '--record-file', RECORD, '--root', 'sai/commands', '--root', 'sai/policies',
    '--root', 'skills', '--generic-limit', '100', '--out-file', scanFile,
  ]));
  const scanned = JSON.parse(fs.readFileSync(scanFile, 'utf8'));
  const acceptedFile = path.join(root, 'accepted.json');
  okJson(validate(root, scanFile, reviewFor(scanned.findings), acceptedFile));
  const accepted = JSON.parse(fs.readFileSync(acceptedFile, 'utf8'));
  const finding = accepted.findings.find((entry) => entry.path === 'sai/policies/unicode.md');
  assert.ok(finding);
  okJson(run(root, ['remove', '--findings-file', acceptedFile, '--identifier', finding.identifier]));
  assert.equal(
    fs.readFileSync(path.join(root, 'sai/policies/unicode.md'), 'utf8'),
    '# Unicode\n\nAn em dash — before the match. A closing sentence stays.\n',
  );
});

test('I7 a changed file or a changed quote is refused without writing', (t) => {
  const root = fixture(t);
  const scanFile = path.join(root, 'scan.json');
  okJson(run(root, [
    'scan', '--record-file', RECORD, '--root', 'sai/commands', '--root', 'sai/policies',
    '--root', 'skills', '--generic-limit', '100', '--out-file', scanFile,
  ]));
  const scanned = JSON.parse(fs.readFileSync(scanFile, 'utf8'));
  const acceptedFile = path.join(root, 'accepted.json');
  okJson(validate(root, scanFile, reviewFor(scanned.findings), acceptedFile));
  const accepted = JSON.parse(fs.readFileSync(acceptedFile, 'utf8'));
  const target = accepted.findings.find((finding) => finding.path === 'sai/policies/alpha.md');
  const alphaFile = path.join(root, 'sai/policies/alpha.md');

  fs.appendFileSync(alphaFile, '\nAdded after the scan.\n');
  const changed = fs.readFileSync(alphaFile);
  const stale = output(run(root, ['remove', '--findings-file', acceptedFile, '--identifier', target.identifier]), 1);
  assert.equal(stale.reason, 'hash-mismatch');
  assert.deepEqual(fs.readFileSync(alphaFile), changed, 'a refused removal writes nothing');

  const tampered = JSON.parse(fs.readFileSync(acceptedFile, 'utf8'));
  const entry = tampered.findings.find((finding) => finding.identifier === target.identifier);
  entry.expected_sha256 = sha256(changed);
  entry.quote = 'A quote that is no longer at the recorded range.';
  const tamperedFile = writeFile(root, 'accepted-tampered.json', `${JSON.stringify(tampered, null, 2)}\n`);
  const mismatch = output(run(root, ['remove', '--findings-file', tamperedFile, '--identifier', target.identifier]), 1);
  assert.equal(mismatch.reason, 'quote-mismatch');
  assert.deepEqual(fs.readFileSync(alphaFile), changed);

  entry.quote = target.quote;
  entry.end_byte = entry.start_byte + Buffer.byteLength(entry.quote) - 1;
  fs.writeFileSync(tamperedFile, JSON.stringify(tampered));
  const truncated = output(run(root, ['remove', '--findings-file', tamperedFile, '--identifier', target.identifier]), 1);
  assert.equal(truncated.reason, 'invalid-range');
  assert.deepEqual(fs.readFileSync(alphaFile), changed);
});

test('I7 a pending range that intersects the removed bytes is refused, not relocated by text', (t) => {
  const root = fixture(t);
  const scanFile = path.join(root, 'scan.json');
  okJson(run(root, [
    'scan', '--record-file', RECORD, '--root', 'sai/commands', '--root', 'sai/policies',
    '--root', 'skills', '--generic-limit', '100', '--out-file', scanFile,
  ]));
  const scanned = JSON.parse(fs.readFileSync(scanFile, 'utf8'));
  const acceptedFile = path.join(root, 'accepted.json');
  okJson(validate(root, scanFile, reviewFor(scanned.findings), acceptedFile));
  const accepted = JSON.parse(fs.readFileSync(acceptedFile, 'utf8'));
  const second = accepted.findings.find((finding) => finding.path === 'sai/policies/alpha.md'
    && finding.quote.startsWith('- The second item'));

  const result = output(run(root, [
    'shift', '--findings-file', acceptedFile, '--file', 'sai/policies/alpha.md',
    '--removed-start', String(second.start_byte - 1), '--removed-end', String(second.start_byte + 1),
    '--expected-sha256', second.expected_sha256,
    '--out-file', path.join(root, 'refused.json'),
  ]), 1);
  assert.equal(result.reason, 'range-intersects');
  assert.deepEqual(result.identifiers, [second.identifier]);
  assert.equal(fs.existsSync(path.join(root, 'refused.json')), false);
  okJson(run(root, [
    'shift', '--findings-file', acceptedFile, '--file', second.path,
    '--removed-start', String(second.start_byte - 1), '--removed-end', String(second.start_byte + 1),
    '--expected-sha256', second.expected_sha256, '--decided', second.identifier, '--decided', 'F999',
  ]));
});

test('I5 and I7 reject edits before validation and between deletion and shifting', (t) => {
  const root = fixture(t);
  const relative = 'sai/policies/alpha.md';
  const filename = path.join(root, relative);
  const scanFile = path.join(root, 'scan.json');
  scan(root, ['--out-file', scanFile]);
  const { findings } = JSON.parse(fs.readFileSync(scanFile, 'utf8'));
  const first = findings.find((finding) => finding.path === relative);
  const review = reviewFor(findings);
  const acceptedFile = path.join(root, 'accepted.json');
  writeFile(root, relative, `${ALPHA_TEXT}\nA change outside the quoted range.\n`);
  assert.match(output(validate(root, scanFile, review, acceptedFile), 1).errors[0], /no longer match the scan/);
  writeFile(root, relative, ALPHA_TEXT);
  okJson(validate(root, scanFile, review, acceptedFile));
  const removed = okJson(run(root, ['remove', '--findings-file', acceptedFile, '--identifier', first.identifier]));
  fs.appendFileSync(filename, '\nAnother change outside the quoted range.\n');
  const shiftedFile = path.join(root, 'shifted.json');
  const result = output(run(root, [
    'shift', '--findings-file', acceptedFile, '--file', removed.path, '--removed-start', String(removed.start_byte),
    '--removed-end', String(removed.end_byte), '--expected-sha256', removed.sha256, '--out-file', shiftedFile,
  ]), 1);
  assert.equal(result.reason, 'hash-mismatch');
  assert.equal(fs.existsSync(shiftedFile), false);
});

/* --------------------------------------------------------------------------------------------
 * Help drift
 * ------------------------------------------------------------------------------------------ */

function helpOf(verb) {
  const result = spawnSync(process.execPath, [TOOL, verb, '--help'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

/** Each name appears as a word in the help's result notes (from its `Result:` or `Success:` line), and the object carries exactly these keys. */
function assertDocumented(help, object, names, label) {
  const start = help.search(/^(?:Result|Success): /m);
  assert.ok(start >= 0, `${label}: the help has a result note`);
  const notes = help.slice(start, help.indexOf('\nExamples:'));
  for (const name of names) assert.match(notes, new RegExp(`\\b${name}\\b`), `${label}: the result notes name ${name}`);
  assert.deepEqual(Object.keys(object).sort(), [...names].sort(), `${label}: the help names every field`);
}

test('help drift: the validate --help verdicts example, filled from a scan, is accepted', (t) => {
  const root = fixture(t);
  const scanFile = path.join(root, 'scan.json');
  scan(root, ['--out-file', scanFile]);
  const { findings } = JSON.parse(fs.readFileSync(scanFile, 'utf8'));
  assert.ok(findings.length > 1 && findings.every((finding) => !finding.citation), 'uncited fixture findings');
  const lines = helpOf('validate').split('\n');
  const first = lines.indexOf('The verdicts file holds exactly one verdict per finding of the scan file:') + 1;
  const last = lines.findIndex((line, index) => index > first && !line.startsWith('  '));
  const template = lines.slice(first, last).map((line) => line.slice(2)).join('\n');
  assert.match(template, /"revised_block"/);
  const verdicts = findings.map((finding) => JSON.parse(template
    .replace('<F#>', finding.identifier)
    .replaceAll('<true|false>', 'true')
    .replace('<one line>', 'The quoted block states the rule the record decided.')
    .replace('<path>', finding.path)
    .replace('<start>', String(finding.start_byte))
    .replace('<end>', String(finding.start_byte + Buffer.byteLength(finding.quote)))
    .replace('"<block>"', JSON.stringify(finding.quote))).verdicts[0]);
  const result = output(validate(root, scanFile, { verdicts }, path.join(root, 'accepted.json'), []), 0);
  assert.equal(result.ok, true);
  assert.equal(result.accepted, findings.length);
});

test('help drift: scan, validate, remove, and shift name the fields and refusal reasons they return', (t) => {
  const root = fixture(t);
  const scanHelp = helpOf('scan');
  const scanned = scan(root);
  assertDocumented(scanHelp, scanned, ['ok', 'record', 'roots', 'terms', 'excluded_terms', 'notices', 'skipped', 'findings'], 'scan');
  assertDocumented(scanHelp, scanned.record, ['path', 'family', 'number', 'title', 'slug'], 'scan record');
  assertDocumented(scanHelp, scanned.findings[0], ['identifier', 'path', 'start_line', 'start_byte', 'end_byte', 'quote', 'terms', 'citation', 'source_sha256'], 'scan finding');
  const scanFile = path.join(root, 'scan.json');
  const summary = scan(root, ['--out-file', scanFile]);
  assertDocumented(scanHelp, summary, ['ok', 'out_file', 'record', 'skipped', 'terms', 'excluded_terms', 'findings', 'citations', 'notices'], 'scan summary');

  const validateHelp = helpOf('validate');
  const { findings } = JSON.parse(fs.readFileSync(scanFile, 'utf8'));
  const rejectedId = findings.find((finding) => finding.path === 'sai/policies/zeta.md').identifier;
  const review = reviewFor(findings, new Map([[rejectedId, { identifier: rejectedId, literal: true, applies: false, reason: 'It does not apply the decision.' }]]));
  const reviewFile = writeFile(root, 'review-full.json', JSON.stringify(review));
  const full = okJson(run(root, ['validate', '--findings-file', scanFile, '--verdicts-file', reviewFile]));
  assertDocumented(validateHelp, full, ['ok', 'findings', 'rejected', 'errors'], 'validate');
  assertDocumented(validateHelp, full.findings[0], ['identifier', 'path', 'start_line', 'start_byte', 'end_byte', 'quote', 'reason', 'terms', 'citation', 'expected_sha256'], 'validate finding');
  assertDocumented(validateHelp, full.rejected[0], ['identifier', 'literal', 'applies', 'reason'], 'validate rejected');
  const acceptedFile = path.join(root, 'accepted.json');
  const accepted = okJson(validate(root, scanFile, review, acceptedFile));
  assertDocumented(validateHelp, accepted, ['ok', 'out_file', 'accepted', 'rejected', 'errors'], 'validate summary');

  const removeHelp = helpOf('remove');
  const target = full.findings.find((finding) => finding.path === 'sai/policies/alpha.md' && finding.quote.startsWith('- The second item'));
  const tampered = (change) => {
    const doc = JSON.parse(fs.readFileSync(acceptedFile, 'utf8'));
    change(doc.findings.find((finding) => finding.identifier === target.identifier));
    return writeFile(root, 'accepted-tampered.json', JSON.stringify(doc));
  };
  const refusal = (file) => output(run(root, ['remove', '--findings-file', file, '--identifier', target.identifier]), 1).reason;
  const reasons = [
    refusal(tampered((entry) => { entry.expected_sha256 = '0'.repeat(64); })),
    refusal(tampered((entry) => { entry.end_byte = entry.start_byte; })),
    refusal(tampered((entry) => { entry.quote = 'Not the quoted block.'; })),
    refusal(tampered((entry) => { entry.end_byte += 5; })),
  ];
  assert.deepEqual(reasons, ['hash-mismatch', 'invalid-range', 'quote-mismatch', 'range-mismatch']);
  for (const reason of reasons) assert.match(removeHelp, new RegExp(reason), `remove help names ${reason}`);
  const removed = okJson(run(root, ['remove', '--findings-file', acceptedFile, '--identifier', target.identifier]));
  assertDocumented(removeHelp, removed, ['ok', 'identifier', 'path', 'start_byte', 'end_byte', 'removed_bytes', 'sha256'], 'remove');

  const shiftHelp = helpOf('shift');
  const shiftArgs = (hash, start, end) => ['shift', '--findings-file', acceptedFile, '--file', removed.path,
    '--removed-start', String(start), '--removed-end', String(end), '--expected-sha256', hash];
  const pending = full.findings.find((finding) => finding.path === 'sai/policies/alpha.md' && finding.identifier !== target.identifier);
  assert.equal(output(run(root, shiftArgs('0'.repeat(64), removed.start_byte, removed.end_byte)), 1).reason, 'hash-mismatch');
  const intersect = output(run(root, shiftArgs(removed.sha256, pending.start_byte, pending.start_byte + 1)), 1);
  assert.equal(intersect.reason, 'range-intersects');
  assert.deepEqual(intersect.identifiers, [pending.identifier]);
  for (const reason of ['hash-mismatch', 'range-intersects', 'identifiers']) assert.match(shiftHelp, new RegExp(reason), `shift help names ${reason}`);
  const shifted = okJson(run(root, shiftArgs(removed.sha256, removed.start_byte, removed.end_byte)));
  assertDocumented(shiftHelp, shifted, ['ok', 'path', 'sha256', 'findings'], 'shift');
});

/* --------------------------------------------------------------------------------------------
 * Command wiring
 * ------------------------------------------------------------------------------------------ */

test('I4/I6/I8 the card gates archival on the passage decisions and names the bounded exceptions', () => {
  const body = fs.readFileSync(path.join(REPO_ROOT, 'sai/commands/retire-docs/body.md'), 'utf8');
  assert.match(body, /retire-docs-passages\.js/);
  assert.match(body, /budget-subagent/);
  assert.match(body, /remove the passage/);
  assert.match(body, /keep the block/);
  assert.match(body, /dismiss it as not applicable/);
  assert.match(body, /`citation` is `true`/);
  assert.match(body, /A dispatch, delivery, or validation failure[\s\S]*?blocks this candidate\./);
  assert.match(body, /`keep the block`:[\s\S]*?It blocks the candidate/);
  assert.match(body, /`dismiss it as not applicable`:[\s\S]*?does not block archival\./);
  assert.match(body, /unsuccessful\s+removal: report it, and that passage keeps blocking/);
  assert.match(body, /On failure keep the completed removal recorded,[\s\S]*?leave the candidate\s+in place; do not use stale ranges/);
  assert.match(body, /Continue to archival confirmation only when every surviving passage was\s+removed or dismissed\./);
  assert.match(body, /blocks the candidate/);
});

test('I6 the utility profile delegates to the budget subagent on both harnesses', () => {
  assert.deepEqual(resolveProfile(manifest.capabilities, 'utility-write').delegate, ['budget']);
  assert.equal(manifest.capabilities.assignments.commands['sai-retire-docs'], 'utility-write');
  const claude = translate(manifest.capabilities, 'utility-write', 'claude');
  assert.ok(claude.nativeTools.includes('Agent(budget-subagent)'));
  assert.ok(claude.allowedTools.includes('TaskStop'));
  const opencode = translate(manifest.capabilities, 'utility-write', 'opencode');
  assert.ok(opencode.permissions.some((rule) => rule.action === 'subagent' && rule.resource === 'budget-subagent' && rule.effect === 'allow'));
});
