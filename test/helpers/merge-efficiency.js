'use strict';

// Shared fixtures of the merge tool suites (test/merge-efficiency-*.test.js).

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const merge = require('../../sai/tools/merge');
const TOOL = path.join(__dirname, '..', '..', 'sai/tools/merge.js');

function git(cwd, args, allowedFailure = false) {
  const run = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (!allowedFailure) assert.equal(run.status, 0, run.stderr);
  return run;
}

const spacer = Array.from({ length: 25 }, (_, i) => `unchanged ${i}`).join('\n');
const contents = (value, prefix = 'prefix', suffix = 'suffix') => `${prefix}\n${spacer}\nvalue=${value}\n${spacer}\n${suffix}\n`;

// Each test gets its own copy of a repository built once per process and variant: copying
// it costs a fraction of the nine Git calls that build it.
const templates = new Map();
function template(combined) {
  if (!templates.has(combined)) {
    const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sai-merge-efficiency-template-'));
    process.once('exit', () => fs.rmSync(root, { recursive: true, force: true }));
    build(path.join(root, 'repo'), combined);
    templates.set(combined, path.join(root, 'repo'));
  }
  return templates.get(combined);
}

function fixture(t, combined = false) {
  const parent = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sai-merge-efficiency-'));
  const cwd = path.join(parent, 'repo');
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  fs.cpSync(template(combined), cwd, { recursive: true });
  return { parent, cwd, contents };
}

function build(cwd, combined) {
  fs.mkdirSync(cwd);
  git(cwd, ['init', '-b', 'main']);
  git(cwd, ['config', 'user.name', 'Test']);
  git(cwd, ['config', 'user.email', 'test@example.com']);
  // These fixtures compare working files and Git blobs byte-for-byte. CRLF
  // marker parsing has its own test; do not inherit the runner's conversion.
  git(cwd, ['config', 'core.autocrlf', 'false']);
  fs.writeFileSync(path.join(cwd, 'f.txt'), contents('base'));
  fs.writeFileSync(path.join(cwd, 'unrelated.txt'), 'preserve me\n');
  git(cwd, ['add', '.']); git(cwd, ['commit', '-m', 'base']);
  git(cwd, ['checkout', '-b', 'feature']);
  fs.writeFileSync(path.join(cwd, 'f.txt'), contents('source', 'prefix', combined ? 'source-extra' : 'suffix'));
  git(cwd, ['commit', '-am', 'source']);
  git(cwd, ['checkout', 'main']);
  fs.writeFileSync(path.join(cwd, 'f.txt'), contents('target', combined ? 'target-extra' : 'prefix'));
  git(cwd, ['commit', '-am', 'target']);
}

function launch(cwd) {
  const provenance = merge.provenance(cwd, 'refs/heads/feature', 'merge', 'not-applicable');
  assert.equal(git(cwd, ['merge', '--no-ff', '--no-commit', 'refs/heads/feature'], true).status, 1);
  return { provenance, snapshot: merge.conflicts(cwd) };
}

// A resolution as `merge.js resolution` checks it: the payload `write --resolution` records, the
// report's changed files and decisions. `original` is that checked object; `reportFor` saves the
// record and a worker report naming it, as the CLI reads them.
function resolution(snapshot, source = 'authored', text = 'value=resolved\n', semantic = true) {
  const file = snapshot.data.files[0];
  const decisions = semantic ? [{ conflict_id: file.regions[0].conflict_id, decision: 'synthesis' }] : [];
  const payload = { selected_contextual_decisions: decisions, files: [{ path: file.path, category: file.category,
    source, regions: source === 'authored' ? file.regions.map(region => ({ conflict_id: region.conflict_id, text })) : [], decisions }] };
  const changedFiles = source === 'authored' ? [file.path] : [];
  return { decisions, payload, original: { payload, changed_files: changedFiles, decisions, source_hash: null } };
}

function reportFor(result, dir, name = 'stop-1') {
  const record = path.join(dir, `${name}-resolution.json`);
  fs.writeFileSync(record, JSON.stringify(result.payload));
  const report = path.join(dir, `${name}-report.json`);
  fs.writeFileSync(report, JSON.stringify({ status: 'completed', summary: 'Applied strategy 1.', changed_files: result.original.changed_files,
    decisions: result.decisions, resolution: { path: record, sha256: require('node:crypto').createHash('sha256').update(fs.readFileSync(record)).digest('hex') } }));
  return report;
}

function writeAuthored(cwd, snapshot, text = 'value=resolved\n') {
  const file = snapshot.data.files[0];
  const bytes = Buffer.from(file.before, 'base64');
  const parts = []; let cursor = 0;
  for (const region of file.regions) { parts.push(bytes.subarray(cursor, region.start), Buffer.from(text)); cursor = region.end; }
  parts.push(bytes.subarray(cursor));
  fs.writeFileSync(path.join(cwd, file.path), Buffer.concat(parts));
}

function cli(cwd, args, input = '') {
  const run = spawnSync(process.execPath, [TOOL, ...args, '--json', '--cwd', cwd], { encoding: 'utf8', input });
  return { ...run, payload: JSON.parse(run.stdout) };
}

module.exports = { git, fixture, launch, resolution, reportFor, writeAuthored, cli };
