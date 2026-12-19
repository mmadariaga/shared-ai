'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const transfer = require('../sai/tools/subagent-reports');
const { validateFile, validateText } = require('../sai/tools/worker-report-validator');
const { linkFile } = require('./helpers/links');

const report = { status: 'completed', summary: 'Quotes " \' $() `cmd` \\ and café\r\nsecond line',
  changed_files: ['src/example.js'], resolved_change_name: 'example' };
const tool = path.join(__dirname, '../sai/tools/worker-report-validator.js');
function fixture(t, bytes = Buffer.from(JSON.stringify(report))) {
  const { dir } = transfer.open('opencode');
  t.after(() => transfer.close(dir));
  return { dir, reference: transfer.put(dir, 'report.json', bytes), bytes };
}
function cli(dir, reference, extra = []) {
  return spawnSync(process.execPath, [tool, 'validate', '--kind', 'terminal', '--command', 'direct-build', '--json',
    '--report-dir', dir, '--report-file', reference.path, '--report-hash', reference.sha256, ...extra],
  { encoding: 'utf8', input: 'must not be read as a report' });
}

test('private reports preserve exact bytes and expose the accepted payload without stdin', t => {
  const { dir, reference, bytes } = fixture(t);
  const result = cli(dir, reference);
  assert.equal(result.status, 0, result.stderr);
  const verdict = JSON.parse(result.stdout);
  assert.equal(Object.keys(verdict)[0], 'received_at');
  assert.equal(verdict.outcome, 'accepted');
  assert.deepEqual(verdict.payload, report);
  assert.deepEqual(fs.readFileSync(reference.path), bytes);
});

test('hash and validation share a single read even if the file changes afterward', t => {
  const { dir, reference } = fixture(t);
  let reads = 0;
  const io = Object.create(fs);
  io.readFileSync = file => {
    reads++;
    const bytes = fs.readFileSync(file);
    fs.writeFileSync(file, 'changed after read');
    return bytes;
  };
  const verdict = validateFile(dir, reference, 'terminal', { io, command: 'direct-build' });
  assert.equal(reads, 1);
  assert.equal(verdict.outcome, 'accepted');
  assert.deepEqual(verdict.payload, report);
});

test('YAML and nested backfill references survive file validation without report rewriting', t => {
  const bytes = Buffer.from('status: completed\r\nsummary: "café and quotes"\r\nchanged_files: []\r\nresolved_change_name: example\r\ndraft_references:\r\n  - path: /private/draft\r\n    sha256: abc\r\n    destination: openspec/changes/example/proposal.md\r\n');
  const { dir, reference } = fixture(t, bytes);
  const verdict = validateFile(dir, reference, 'terminal', { command: 'backfill' });
  assert.equal(verdict.outcome, 'accepted');
  assert.equal(verdict.payload.draft_references[0].sha256, 'abc');
  assert.deepEqual(fs.readFileSync(reference.path), bytes);
});

test('input and failure reports use the same private transport as completion', t => {
  for (const payload of [
    { status: 'needs_input', summary: 'Needs a choice', changed_files: [], question: 'Which?',
      options: [{ label: 'Keep it', value: 'keep' }] },
    { status: 'failed', summary: 'No change name resolved', changed_files: [] },
    { status: 'cancelled', summary: 'Cancelled', changed_files: [] },
    { ...report, summary: 'Escaped JSON preserves a NUL: \u0000' },
  ]) {
    const { dir, reference } = fixture(t, Buffer.from(JSON.stringify(payload)));
    assert.deepEqual(validateFile(dir, reference, 'terminal', { command: 'direct-build' }).payload, payload);
  }
});

test('missing, altered, foreign and symlink reports fail delivery, not report validation', async t => {
  const { dir, reference } = fixture(t);
  const other = fixture(t);
  for (const ref of [
    { ...reference, path: path.join(dir, 'missing.json') },
    { ...reference, sha256: '0'.repeat(64) }, other.reference,
  ]) {
    const verdict = validateFile(dir, ref, 'terminal', { command: 'direct-build' });
    assert.equal(verdict.outcome, 'delivery-failed');
    assert.equal(verdict.payload, undefined);
  }
  await t.test('a linked report file', st => {
    const link = path.join(dir, 'link.json');
    if (!linkFile(st, reference.path, link)) return;
    assert.equal(validateFile(dir, { ...reference, path: link }, 'terminal', { command: 'direct-build' }).outcome, 'delivery-failed');
  });
  fs.writeFileSync(reference.path, 'changed');
  assert.equal(cli(dir, reference).status, 1);
});

test('unsupported bytes and malformed reports are rejected explicitly and retained unchanged', t => {
  for (const bytes of [Buffer.from('status: completed\nsummary: null\0byte\nchanged_files: []'),
    Buffer.from([0xff]), Buffer.from('{bad JSON'), Buffer.from('{"status":"completed"}')]) {
    const { dir, reference } = fixture(t, bytes);
    const verdict = validateFile(dir, reference, 'terminal', { command: 'direct-build' });
    assert.equal(verdict.outcome, 'report-invalid');
    assert.equal(verdict.ok, false);
    assert.equal(verdict.payload, undefined);
    assert.deepEqual(fs.readFileSync(reference.path), bytes);
  }
});

test('unreadable report is a delivery failure and an interrupted call leaves evidence for retry', t => {
  const { dir, reference, bytes } = fixture(t);
  const io = Object.create(fs);
  io.readFileSync = () => { throw Object.assign(new Error('unreadable'), { code: 'EACCES' }); };
  assert.equal(validateFile(dir, reference, 'terminal', { io, command: 'direct-build' }).outcome, 'delivery-failed');
  const interrupted = spawnSync(process.execPath, ['-e', 'process.kill(process.pid, "SIGTERM")']);
  assert.notEqual(interrupted.status, 0);
  assert.deepEqual(fs.readFileSync(reference.path), bytes);
  assert.equal(validateFile(dir, reference, 'terminal', { command: 'direct-build' }).outcome, 'accepted');
});

test('report-only recovery after completed operations has no repository effects', t => {
  const { dir, reference } = fixture(t);
  const archive = path.join(dir, 'already-archived');
  const commit = 'confirmed-commit-reference';
  fs.mkdirSync(archive);
  fs.writeFileSync(path.join(archive, 'commit'), commit);
  const invalid = { ...reference, sha256: '0'.repeat(64) };
  assert.equal(validateFile(dir, invalid, 'terminal', { command: 'direct-build' }).outcome, 'delivery-failed');
  for (let attempt = 0; attempt < 3; attempt++) assert.equal(validateFile(dir, reference, 'terminal', { command: 'direct-build' }).ok, true);
  assert.equal(fs.readFileSync(path.join(archive, 'commit'), 'utf8'), commit);
  assert.ok(fs.existsSync(reference.path));
});

test('legacy stdin and pure validation retain their result shapes', () => {
  const expected = { ok: true, action: 'validate', kind: 'terminal', errors: [] };
  assert.deepEqual(validateText(JSON.stringify(report), 'terminal', { command: 'direct-build' }), expected);
  const result = spawnSync(process.execPath, [tool, 'validate', '--kind', 'terminal', '--command', 'direct-build', '--json'],
    { input: JSON.stringify(report), encoding: 'utf8' });
  const { received_at, ...verdict } = JSON.parse(result.stdout);
  assert.ok(received_at);
  assert.deepEqual(verdict, expected);
});

test('partial file options are usage errors, never a fallback to stdin', () => {
  const result = spawnSync(process.execPath, [tool, 'validate', '--kind', 'terminal', '--command', 'direct-build', '--report-file', '/missing'],
    { input: JSON.stringify(report), encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /requires --report-dir/);
});

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const RETIRED_POLICIES = ['worker-lifecycle', 'worker-report-receiver', 'worker-report-transport', 'worker-report-author', 'worker-report-budget'];

test('the five protocol policies are retired, and the two subagent policies replace them in the bindings and worker contracts', () => {
  const manifest = require('../sai/install-manifest.json');
  for (const name of RETIRED_POLICIES) {
    const file = `policies/${name}.md`;
    assert.equal(fs.existsSync(path.join(__dirname, '..', 'sai', file)), false, `${file} is deleted`);
    const entry = manifest.retirements.find(item => item.destination && item.destination.class === 'sai' && item.destination.path === file);
    assert.ok(entry && entry.managedHashes.length > 0, `${file} has a retirement entry`);
  }
  for (const harness of ['claude', 'opencode']) {
    assert.match(read(`sai/orchestration/workers/bindings/${harness}/standalone-worker-template.md`), /Fetch `@sai\/policies\/subagent-coordinator\.md`/);
  }
  // The worker template every routed worker is materialized from is the single load of the worker policy (P.34);
  // the cards keep their own contract and name the policy only by reference.
  for (const harness of ['claude', 'opencode']) {
    assert.match(read(`agents/${harness}/worker-template.md`), /^Fetch `@sai\/policies\/subagent-worker\.md`$/m, harness);
  }
  for (const [file, contract] of [['sai/commands/implement/worker-common.md', /Run `node sai\/tools\/worker-report-validator\.js validate --help --command implement`/],
    ['sai/commands/plan/worker-common.md', /Your contract is `--command <spec\|design>`/], ['sai/commands/review/worker.md', /Your contract is `--command review`/],
    ['sai/commands/audit/worker-common.md', /Your contract is `--command <security\|performance\|accessibility>`/], ['sai/commands/commit/worker.md', /Your contract is `--command commit`/],
    ['sai/commands/archive/worker.md', /Your contract is `--command archive`/], ['sai/commands/backfill/worker.md', /Your contract is `--command backfill`/],
    ['sai/commands/merge/worker.md', /Your contract is `--command merge`/]]) {
    const text = read(file);
    assert.doesNotMatch(text, /Fetch\?? `@sai\/policies\/subagent-worker\.md`/, `${file} leaves the load to the worker template`);
    assert.match(text, contract, file);
  }
});

test('the old Direct Build policy is retired in the repository and in both installs', () => {
  assert.equal(fs.existsSync(path.join(__dirname, '..', 'sai/policies/direct-build-report-transport.md')), false);
  const manifest = require('../sai/install-manifest.json');
  const entry = manifest.retirements.find(item => item.destination && item.destination.path === 'policies/direct-build-report-transport.md');
  assert.ok(entry, 'the retired path is declared');
  assert.equal(entry.destination.class, 'sai');
  assert.deepEqual([...entry.harnesses].sort(), ['claude', 'opencode']);
  assert.ok(entry.managedHashes.length > 0);
  for (const file of ['AGENTS.md', 'sai/policies/tool-resolution.md', 'sai/commands/explore/direct-build-worker.md',
    'sai/commands/explore/direct-build-coordinator.md', 'sai/commands/backfill/worker.md', 'sai/commands/archive/worker.md']) {
    assert.doesNotMatch(read(file), /direct-build-report-transport/, `${file} no longer names the old policy`);
  }
});

test('a completed review report carries its outcome through the file transport', t => {
  const payload = { status: 'completed', summary: 'Nothing to review', changed_files: [], outcome: 'no-changes' };
  const { dir, reference } = fixture(t, Buffer.from(JSON.stringify(payload)));
  const accepted = validateFile(dir, reference, 'terminal', { command: 'review' });
  assert.equal(accepted.outcome, 'accepted');
  assert.deepEqual(accepted.payload, payload);
  const cliResult = cli(dir, reference, ['--command', 'review']);
  assert.equal(cliResult.status, 0, cliResult.stderr);
  const rejected = validateFile(dir, reference, 'terminal', { command: 'implement' });
  assert.equal(rejected.outcome, 'report-invalid');
  assert.equal(rejected.payload, undefined);
  assert.equal(cli(dir, reference).status, 1, 'an outcome the command does not admit is invalid');
});

// ─── Plan and review workers ─────────────────────────────────────────────────

test('a progress report travels through the file transport and is validated with the progress kind', t => {
  const payload = { event: 'progress', step_ids: ['review-intake', 'establish-diff-scope'], changed_files: [] };
  const { dir, reference } = fixture(t, Buffer.from(JSON.stringify(payload)));
  const accepted = validateFile(dir, reference, 'progress');
  assert.equal(accepted.outcome, 'accepted');
  assert.deepEqual(accepted.payload, payload);
  assert.equal(validateFile(dir, reference, 'terminal', { command: 'review' }).outcome, 'report-invalid',
    'a progress report is not a terminal report');
  const legacy = transfer.put(dir, 'legacy.json', Buffer.from(JSON.stringify({ event: 'step-done', step_id: 'establish-diff-scope' })));
  assert.equal(validateFile(dir, legacy, 'progress').outcome, 'report-invalid', 'the retired step-done is invalid');
});

test('spec and design reports are validated per command; done and blocked are invalid', t => {
  const completed = { status: 'completed', summary: 'Wrote the proposal.', changed_files: ['openspec/changes/x/proposal.md'],
    step_ids: ['spec-intake', 'research'], warnings: [], notes: '' };
  const specReport = { ...completed, research_files: [] };
  const { dir, reference } = fixture(t, Buffer.from(JSON.stringify(completed)));
  const specReference = transfer.put(dir, 'spec-report.json', Buffer.from(JSON.stringify(specReport)));
  for (const [command, ref] of [['spec', specReference], ['design', reference]]) {
    const verdict = validateFile(dir, ref, 'terminal', { command });
    assert.equal(verdict.outcome, 'accepted', command);
    assert.deepEqual(verdict.payload.step_ids, completed.step_ids);
  }
  assert.equal(validateFile(dir, reference, 'terminal', { command: 'spec' }).outcome, 'report-invalid', 'a spec report without research_files is invalid');
  for (const status of ['done', 'blocked']) {
    const stale = transfer.put(dir, `${status}.json`, Buffer.from(JSON.stringify({ ...specReport, status })));
    assert.equal(validateFile(dir, stale, 'terminal', { command: 'spec' }).outcome, 'report-invalid', status);
  }
  const outcome = transfer.put(dir, 'outcome.json', Buffer.from(JSON.stringify({ ...completed, outcome: 'no-changes' })));
  assert.equal(validateFile(dir, outcome, 'terminal', { command: 'design' }).outcome, 'report-invalid',
    'spec and design admit no outcome');
});

test('the spec, design, and review workers and their coordinators have the report grants on both harnesses', () => {
  const manifest = require('../sai/install-manifest.json');
  const { resolveProfile } = require('../bin/capabilities');
  const agents = manifest.capabilities.assignments.agents;
  for (const worker of ['sai-1-spec-proposal-worker', 'sai-2-design-worker', 'sai-4-review-worker']) {
    const shell = resolveProfile(manifest.capabilities, agents[worker]).shell;
    assert.ok(shell.includes('node {sai}/tools/subagent-reports.js put *'), `${worker} may save a report`);
  }
  const commands = manifest.capabilities.assignments.commands;
  for (const command of ['sai-plan', 'sai-build', 'sai-deep-review']) {
    const shell = resolveProfile(manifest.capabilities, commands[command]).shell;
    const grants = tool => shell.includes('*') || shell.includes(`node {sai}/tools/${tool}`);
    assert.ok(grants('subagent-reports.js open *'), `${command} may open the report directory`);
    assert.ok(grants('worker-report-validator.js *'), `${command} may validate a report`);
  }
});

// ─── Audit workers ───────────────────────────────────────────────────────────

test('the audit workers and commands have the report grants on both harnesses', () => {
  const manifest = require('../sai/install-manifest.json');
  const { resolveProfile } = require('../bin/capabilities');
  const agents = manifest.capabilities.assignments.agents;
  for (const worker of ['sai-5-security-worker', 'sai-6-performance-worker', 'sai-7-accessibility-worker']) {
    const shell = resolveProfile(manifest.capabilities, agents[worker]).shell;
    assert.ok(shell.includes('node {sai}/tools/subagent-reports.js put *'), `${worker} may save a report`);
  }
  const commands = manifest.capabilities.assignments.commands;
  for (const command of ['sai-deep-review']) {
    const shell = resolveProfile(manifest.capabilities, commands[command]).shell;
    const grants = tool => shell.includes('*') || shell.includes(`node {sai}/tools/${tool}`);
    assert.ok(grants('subagent-reports.js open *'), `${command} may open the report directory`);
    assert.ok(grants('worker-report-validator.js *'), `${command} may validate a report`);
  }
});

test('the audit progress report advances the step machine through the progress emit', t => {
  const payload = { event: 'progress', step_ids: ['resolve-security-scope', 'discover-module-map'], changed_files: [] };
  const { dir, reference } = fixture(t, Buffer.from(JSON.stringify(payload)));
  const accepted = validateFile(dir, reference, 'progress');
  assert.equal(accepted.outcome, 'accepted');
  const completed = { status: 'completed', summary: 'Wrote security.md.', changed_files: ['openspec/changes/x/security.md'],
    report_path: 'openspec/changes/x/security.md', counts: { critical: 0, high: 1, medium: 0, low: 0 } };
  for (const command of ['security', 'performance', 'accessibility']) {
    // The security audit has no informational count; the other two carry one.
    const counts = command === 'security' ? completed.counts : { ...completed.counts, informational: 0 };
    const done = transfer.put(dir, `completed-${command}.json`, Buffer.from(JSON.stringify({ ...completed, counts })));
    assert.equal(validateFile(dir, done, 'terminal', { command }).outcome, 'accepted', command);
  }
  const mismatched = transfer.put(dir, 'completed-mismatch.json', Buffer.from(JSON.stringify(completed)));
  assert.equal(validateFile(dir, mismatched, 'terminal', { command: 'performance' }).outcome, 'report-invalid', 'counts follow the audit');
  const legacy = transfer.put(dir, 'legacy-question.json', Buffer.from(JSON.stringify({ event: 'question', question: 'Which scope?' })));
  assert.equal(validateFile(dir, legacy, 'terminal', { command: 'security' }).outcome, 'report-invalid');
});

// ─── Commit, archive, backfill, and merge workers ────────────────────────────

test('a blocked merge report is invalid and a failed one is accepted', t => {
  const failed = { status: 'failed', summary: 'The bundle cannot be read: src/a.js', changed_files: [] };
  const { dir, reference } = fixture(t, Buffer.from(JSON.stringify(failed)));
  assert.equal(validateFile(dir, reference, 'terminal', { command: 'merge' }).outcome, 'accepted');
  const blocked = transfer.put(dir, 'blocked.json', Buffer.from(JSON.stringify({ ...failed, status: 'blocked' })));
  assert.equal(validateFile(dir, blocked, 'terminal', { command: 'merge' }).outcome, 'report-invalid');
  const escalate = transfer.put(dir, 'escalate.json', Buffer.from(JSON.stringify({ ...failed, status: 'escalate' })));
  assert.equal(validateFile(dir, escalate, 'terminal', { command: 'merge' }).outcome, 'report-invalid');
  const commit = transfer.put(dir, 'commit.json', Buffer.from(JSON.stringify({ status: 'needs_input', summary: 'Staged files.',
    changed_files: [], question: 'Commit?', options: [{ label: 'Yes', value: 'yes' }] })));
  assert.equal(validateFile(dir, commit, 'terminal', { command: 'commit' }).outcome, 'accepted');
});

test('the commit, archive, backfill, and merge workers and commands have the report grants', () => {
  const manifest = require('../sai/install-manifest.json');
  const { resolveProfile } = require('../bin/capabilities');
  const agents = manifest.capabilities.assignments.agents;
  for (const worker of ['sai-commit-worker', 'sai-archive-worker', 'sai-backfill-worker', 'sai-merge-worker']) {
    const shell = resolveProfile(manifest.capabilities, agents[worker]).shell;
    assert.ok(shell.includes('*') || shell.includes('node {sai}/tools/subagent-reports.js put *'), `${worker} may save a report`);
  }
  const commands = manifest.capabilities.assignments.commands;
  for (const command of ['sai-commit', 'sai-archive', 'sai-backfill', 'sai-merge']) {
    const shell = resolveProfile(manifest.capabilities, commands[command]).shell;
    const grants = tool => shell.includes('*') || shell.includes(`node {sai}/tools/${tool}`);
    assert.ok(grants('subagent-reports.js open *'), `${command} may open the report directory`);
    assert.ok(grants('worker-report-validator.js *'), `${command} may validate a report`);
  }
});

