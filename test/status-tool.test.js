'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');

const REPO_ROOT = path.join(__dirname, '..');
const TOOL = path.join(REPO_ROOT, 'sai', 'tools', 'status.js');
const { derivePanelCells } = require('../sai/tools/status.js');
const { readOpenspecYaml, ToolError } = require('../sai/tools/openspec-yaml.js');

function tool(args, cwd) {
  const result = spawnSync(process.execPath, [TOOL, ...args, '--json', '--cwd', cwd], { cwd, encoding: 'utf8' });
  let payload = null;
  if (result.stdout.trim()) {
    try {
      payload = JSON.parse(result.stdout);
    } catch (err) {
      return { status: result.status, payload: null, stderr: result.stderr, stdout: result.stdout };
    }
  }
  return { status: result.status, payload, stderr: result.stderr };
}

function toolText(args, cwd) {
  const result = spawnSync(process.execPath, [TOOL, ...args, '--cwd', cwd], { cwd, encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function makeTestOpenspec() {
  const parent = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sai-status-'));
  const cwd = parent;

  // Create openspec structure
  fs.mkdirSync(path.join(cwd, 'openspec', 'changes'), { recursive: true });
  fs.mkdirSync(path.join(cwd, 'openspec', 'changes', 'archive'), { recursive: true });
  fs.mkdirSync(path.join(cwd, 'openspec', 'specs'), { recursive: true });

  // Create minimal config
  fs.writeFileSync(path.join(cwd, 'openspec', 'config.yaml'), 'schema: sai-workflow\n');

  return { parent, cwd };
}

function cleanup(parent) {
  fs.rmSync(parent, { recursive: true, force: true });
}

test('status tool requires a sub-command', () => {
  const result = tool([], REPO_ROOT);
  assert.equal(result.status, 2);
});

test('status tool panel sub-command requires a change name', () => {
  const result = tool(['panel'], REPO_ROOT);
  assert.equal(result.status, 2);
});

test('status tool panel with non-existent change exits non-zero', () => {
  const { cwd, parent } = makeTestOpenspec();
  try {
    const result = tool(['panel', 'nonexistent-change'], cwd);
    assert.ok(result.status !== 0);
  } finally {
    cleanup(parent);
  }
});

test('status tool has correct usage output', () => {
  const result = spawnSync(process.execPath, [TOOL, '--help'], { encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Usage: node/);
  assert.match(result.stdout, /panel <name>/);
  assert.match(result.stdout, /bulk/);
});

test('parseArgs correctly parses command and flags', () => {
  const { parseArgs } = require('../sai/tools/status.js');
  const { opts } = parseArgs(['panel', 'my-change', '--json', '--cwd', '/some/dir']);
  assert.equal(opts.command, 'panel');
  assert.equal(opts.positional[0], 'my-change');
  assert.equal(opts.json, true);
  assert.equal(opts.cwd, '/some/dir');
});

test('parseArgs rejects unknown flags', () => {
  const { parseArgs } = require('../sai/tools/status.js');
  const result = parseArgs(['panel', '--unknown-flag']);
  assert.ok(result.error);
  assert.match(result.error, /unknown flag/);
});

test('E1: archived change detected with date parse and no CLI call', () => {
  const { cwd, parent } = makeTestOpenspec();
  try {
    const archiveDir = path.join(cwd, 'openspec', 'changes', 'archive', '2024-03-15-archived-change');
    fs.mkdirSync(archiveDir, { recursive: true });

    const result = toolText(['panel', 'archived-change'], cwd);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /archived/i);
    assert.match(result.stdout, /2024-03-15/);
  } finally {
    cleanup(parent);
  }
});

test('E2a: absent .openspec.yaml is normal state (returns null)', () => {
  const { cwd, parent } = makeTestOpenspec();
  try {
    const yamlPath = path.join(cwd, 'nonexistent.yaml');
    const result = readOpenspecYaml(yamlPath);
    assert.equal(result, null);
  } finally {
    cleanup(parent);
  }
});

test('I5: backlog_origin is read from the archived change metadata and is null when absent', () => {
  const { cwd, parent } = makeTestOpenspec();
  try {
    const archived = path.join(cwd, 'openspec', 'changes', 'archive', '2026-10-15-pr-closing-references');
    fs.mkdirSync(archived, { recursive: true });
    const yamlPath = path.join(archived, '.openspec.yaml');
    fs.writeFileSync(yamlPath, 'schema: sai-workflow\nbacklog_origin: https://github.com/mmadariaga/shared-ai/issues/120\n');
    assert.equal(readOpenspecYaml(yamlPath).backlog_origin, 'https://github.com/mmadariaga/shared-ai/issues/120');
    fs.writeFileSync(yamlPath, 'schema: sai-workflow\nbacklog_origin: "https://gitlab.example.com/g/p/-/issues/4"\n');
    assert.equal(readOpenspecYaml(yamlPath).backlog_origin, 'https://gitlab.example.com/g/p/-/issues/4');
    fs.writeFileSync(yamlPath, 'schema: sai-workflow\n');
    assert.equal(readOpenspecYaml(yamlPath).backlog_origin, null);
  } finally {
    cleanup(parent);
  }
});

test('explore_origin is read as the ordered session list and is empty when absent', () => {
  const { cwd, parent } = makeTestOpenspec();
  try {
    const yamlPath = path.join(cwd, 'openspec', 'changes', 'explore-origin-change.yaml');
    fs.writeFileSync(yamlPath, 'schema: sai-workflow\nexplore_origin: [ses_one, ses_two]\nbackfilled: true\n');
    assert.deepEqual(readOpenspecYaml(yamlPath).explore_origin, ['ses_one', 'ses_two']);
    fs.writeFileSync(yamlPath, 'schema: sai-workflow\nexplore_origin: ["ses_one"]\n');
    assert.deepEqual(readOpenspecYaml(yamlPath).explore_origin, ['ses_one']);
    fs.writeFileSync(yamlPath, 'schema: sai-workflow\n');
    assert.deepEqual(readOpenspecYaml(yamlPath).explore_origin, []);
  } finally {
    cleanup(parent);
  }
});

test('E2b: unreadable .openspec.yaml throws ToolError with exit code 2', () => {
  const { cwd, parent } = makeTestOpenspec();
  try {
    // Use a directory path to provoke EISDIR on all platforms
    const yamlPath = path.join(cwd, 'directory-not-file');
    fs.mkdirSync(yamlPath, { recursive: true });

    let thrownError = null;
    try {
      readOpenspecYaml(yamlPath);
      assert.fail('readOpenspecYaml should have thrown ToolError');
    } catch (err) {
      thrownError = err;
    }

    assert.ok(thrownError instanceof ToolError, 'should throw ToolError');
    assert.equal(thrownError.code, 2, 'ToolError should have exit code 2');
  } finally {
    cleanup(parent);
  }
});

test('E3: the retired overview cell is gone from the derivation, whatever the YAML holds', () => {
  const statuses = {
    specs: { present: true }, design: { present: true }, tasks: { present: true }, proposal: { present: true },
    review: { present: true }, security: { present: true }, performance: { present: true }, accessibility: { present: true },
  };
  const auditFlags = { review: false, security: false, performance: false, accessibility: false };
  const result = derivePanelCells(statuses, { overview_state: 'stale', backfilled: false }, auditFlags, '');
  assert.equal('overviewCell' in result, false);
  assert.equal('interfaces' in result.cells, false);
  assert.equal('change-overview' in result.cells, false);
});

test('E5: exact "## Not Applicable" heading match is case-sensitive', () => {
  const { hasNotApplicableHeading } = require('../sai/tools/status.js');
  const { cwd, parent } = makeTestOpenspec();
  try {
    const auditFile = path.join(cwd, 'review.md');

    // Exact match
    fs.writeFileSync(auditFile, '# Review\n\n## Not Applicable\n\nText here.');
    assert.equal(hasNotApplicableHeading(auditFile), true);

    // Wrong case
    fs.writeFileSync(auditFile, '# Review\n\n## not applicable\n\nText here.');
    assert.equal(hasNotApplicableHeading(auditFile), false);

    // No space after ##
    fs.writeFileSync(auditFile, '# Review\n\n##Not Applicable\n\nText here.');
    assert.equal(hasNotApplicableHeading(auditFile), false);
  } finally {
    cleanup(parent);
  }
});

test('E6: the panel lists the eight artifact ids in order', () => {
  const statuses = {
    specs: { present: true }, design: { present: true }, tasks: { present: true }, proposal: { present: true },
    review: { present: true }, security: { present: true }, performance: { present: true }, accessibility: { present: true },
  };
  const result = derivePanelCells(statuses, { backfilled: false }, { review: false, security: false, performance: false, accessibility: false }, '');
  assert.deepEqual(Object.keys(result.cells), ['proposal', 'specs', 'design', 'tasks', 'review', 'security', 'performance', 'accessibility']);
});

test('E7: tasks.md absent leaves progress empty, present counts checkboxes', () => {
  const { countTaskProgress } = require('../sai/tools/status.js');
  const { cwd, parent } = makeTestOpenspec();
  try {
    // Absent
    const result1 = countTaskProgress(path.join(cwd, 'nonexistent.md'));
    assert.equal(result1, '');

    // Present with checkboxes
    const file1 = path.join(cwd, 'impl1.md');
    fs.writeFileSync(file1, '- [x] Task 1\n- [x] Task 2\n- [ ] Task 3\n');
    const result2 = countTaskProgress(file1);
    assert.equal(result2, '2/3');

    // Present without checkboxes
    const file2 = path.join(cwd, 'impl2.md');
    fs.writeFileSync(file2, 'No checkboxes here.');
    const result3 = countTaskProgress(file2);
    assert.equal(result3, '');
  } finally {
    cleanup(parent);
  }
});

test('E8a: Next resolves to /sai-plan when specs absent', () => {
  const statuses = {
    specs: { present: false },
    design: { present: false },
    tasks: { present: false },
    proposal: { present: true },
    interfaces: { present: false },
    'change-overview': { present: false },
    review: { present: false },
    security: { present: false },
    performance: { present: false },
    accessibility: { present: false },
  };
  const yaml = null;
  const auditFlags = { review: false, security: false, performance: false, accessibility: false };

  const result = derivePanelCells(statuses, yaml, auditFlags, '');
  assert.equal(result.next, '/sai-plan');
});

test('E8b: Next resolves to /sai-plan when specs present but not approved', () => {
  const statuses = {
    specs: { present: true },
    design: { present: false },
    tasks: { present: false },
    proposal: { present: true },
    interfaces: { present: false },
    'change-overview': { present: false },
    review: { present: false },
    security: { present: false },
    performance: { present: false },
    accessibility: { present: false },
  };
  const yaml = { approval_specs_approved_at: null };
  const auditFlags = { review: false, security: false, performance: false, accessibility: false };

  const result = derivePanelCells(statuses, yaml, auditFlags, '');
  assert.equal(result.next, '/sai-plan');
});

test('E8c: Next resolves to /sai-build when design+tasks present but no task is checked', () => {
  const statuses = {
    specs: { present: true },
    design: { present: true },
    tasks: { present: true },
    proposal: { present: true },
    interfaces: { present: true },
    'change-overview': { present: true },
    review: { present: false },
    security: { present: false },
    performance: { present: false },
    accessibility: { present: false },
  };
  const yaml = { approval_specs_approved_at: '2024-01-01', overview_state: 'current' };
  const auditFlags = { review: false, security: false, performance: false, accessibility: false };

  const result = derivePanelCells(statuses, yaml, auditFlags, '');
  assert.equal(result.next, '/sai-build');
});

test('E8d: Next resolves to /sai-build while tasks are unchecked', () => {
  const statuses = {
    specs: { present: true },
    design: { present: true },
    tasks: { present: true },
    proposal: { present: true },
    interfaces: { present: true },
    'change-overview': { present: true },
    review: { present: false },
    security: { present: false },
    performance: { present: false },
    accessibility: { present: false },
  };
  const yaml = { approval_specs_approved_at: '2024-01-01', overview_state: 'current' };
  const auditFlags = { review: false, security: false, performance: false, accessibility: false };

  const result = derivePanelCells(statuses, yaml, auditFlags, '1/3');
  assert.equal(result.next, '/sai-build');
});

test('E8e: Next resolves to /sai-deep-review when every task is checked and the review is missing', () => {
  const statuses = {
    specs: { present: true },
    design: { present: true },
    tasks: { present: true },
    proposal: { present: true },
    interfaces: { present: true },
    'change-overview': { present: true },
    review: { present: false },
    security: { present: true },
    performance: { present: true },
    accessibility: { present: true },
  };
  const yaml = { approval_specs_approved_at: '2024-01-01', overview_state: 'current' };
  const auditFlags = { review: false, security: false, performance: false, accessibility: false };

  const result = derivePanelCells(statuses, yaml, auditFlags, '3/3');
  assert.equal(result.next, '/sai-deep-review');
});

test('E8f: Next resolves to /to-pr when all audits present', () => {
  const statuses = {
    specs: { present: true },
    design: { present: true },
    tasks: { present: true },
    proposal: { present: true },
    interfaces: { present: true },
    'change-overview': { present: true },
    review: { present: true },
    security: { present: true },
    performance: { present: true },
    accessibility: { present: true },
  };
  const yaml = { approval_specs_approved_at: '2024-01-01', overview_state: 'current' };
  const auditFlags = { review: false, security: false, performance: false, accessibility: false };

  const result = derivePanelCells(statuses, yaml, auditFlags, '3/3');
  assert.equal(result.next, '/to-pr');
});

test('E8g: N/A audits count as satisfied', () => {
  const statuses = {
    specs: { present: true },
    design: { present: true },
    tasks: { present: true },
    proposal: { present: true },
    interfaces: { present: true },
    'change-overview': { present: true },
    review: { present: true },
    security: { present: true },
    performance: { present: true },
    accessibility: { present: false },
  };
  const yaml = { approval_specs_approved_at: '2024-01-01', overview_state: 'current' };
  const auditFlags = { review: true, security: false, performance: false, accessibility: false };

  const result = derivePanelCells(statuses, yaml, auditFlags, '3/3');
  assert.equal(result.cells.review, 'N/A');
  assert.equal(result.next, '/sai-deep-review');
});

test('E9: bulk mode handles partial failure with degraded row', async () => {
  const { renderBulk } = require('../sai/tools/status.js');
  const { cwd, parent } = makeTestOpenspec();
  try {
    // Create three dummy changes
    fs.mkdirSync(path.join(cwd, 'openspec', 'changes', 'change-1'), { recursive: true });
    fs.mkdirSync(path.join(cwd, 'openspec', 'changes', 'change-2'), { recursive: true });
    fs.mkdirSync(path.join(cwd, 'openspec', 'changes', 'change-3'), { recursive: true });

    // Mock gather function that fails for change-2 only
    async function mockGather(cwdParam, changeName) {
      if (changeName === 'change-2') {
        return { error: 'simulated gather failure' };
      }
      // Success for others: return valid minimal status data
      return {
        data: {
          artifacts: [
            { name: 'proposal', status: 'blocked' },
            { name: 'specs', status: 'blocked' },
            { name: 'design', status: 'blocked' },
            { name: 'tasks', status: 'blocked' },
            { name: 'interfaces', status: 'blocked' },
            { name: 'change-overview', status: 'blocked' },
            { name: 'implementation', status: 'blocked' },
            { name: 'review', status: 'blocked' },
            { name: 'security', status: 'blocked' },
            { name: 'performance', status: 'blocked' },
            { name: 'accessibility', status: 'blocked' },
          ],
        },
      };
    }

    // Mock list function that returns all three changes
    async function mockList(cwdParam) {
      return ['change-1', 'change-2', 'change-3'];
    }

    // Call renderBulk with both injectable functions
    const result = await renderBulk(cwd, mockGather, mockList);

    // Verify the result structure
    assert.equal(result.ok, true, 'should return ok=true');
    assert.equal(result.action, 'bulk', 'should have action=bulk');
    assert.equal(result.rows.length, 3, 'should have 3 rows (one per change)');

    // Verify degraded row for the failing change
    const failedRow = result.rows.find(r => r.change === 'change-2');
    assert.ok(failedRow, 'change-2 should appear in rows');
    assert.equal(failedRow.error, true, 'change-2 row should have error flag');
    assert.equal(failedRow.message, 'simulated gather failure', 'error message should be preserved');

    // Verify successful rows still render normally
    const row1 = result.rows.find(r => r.change === 'change-1');
    assert.ok(row1 && !row1.error, 'change-1 should render successfully without error');
    assert.ok(row1.cells, 'change-1 should have cells object');
    assert.ok(row1.next, 'change-1 should have next hint');

    const row3 = result.rows.find(r => r.change === 'change-3');
    assert.ok(row3 && !row3.error, 'change-3 should render successfully without error');
    assert.ok(row3.cells, 'change-3 should have cells object');
    assert.ok(row3.next, 'change-3 should have next hint');

    // Verify the table text reflects both normal and error rows
    assert.ok(result.table.includes('change-1'), 'table should include change-1');
    assert.ok(result.table.includes('change-2'), 'table should include change-2');
    assert.ok(result.table.includes('change-3'), 'table should include change-3');
    assert.ok(result.table.includes('ERROR'), 'table should show ERROR marker for degraded row');
  } finally {
    cleanup(parent);
  }
});

test('status --help names every payload field and only the exit codes the tool returns', async () => {
  const { USAGE, renderPanel, renderBulk } = require('../sai/tools/status.js');
  const usageKit = require('../sai/tools/usage.js');
  const general = usageKit.render(USAGE);
  const panelHelp = usageKit.render(USAGE, 'panel');
  const bulkHelp = usageKit.render(USAGE, 'bulk');
  for (const help of [general, panelHelp, bulkHelp]) {
    assert.match(help, /Exit codes: 0 = /);
    assert.doesNotMatch(help, /\b1 = /, 'the tool never exits 1');
  }

  const { cwd, parent } = makeTestOpenspec();
  try {
    fs.mkdirSync(path.join(cwd, 'openspec', 'changes', 'archive', '2024-03-15-old-change'), { recursive: true });
    fs.mkdirSync(path.join(cwd, 'openspec', 'changes', 'live-change'), { recursive: true });
    const bin = path.join(parent, 'bin');
    fs.mkdirSync(bin);
    const statusJson = JSON.stringify({ artifacts: [{ id: 'proposal', status: 'done' }] });
    const script = path.join(bin, 'openspec-stub.js');
    fs.writeFileSync(script, `process.stdout.write(${JSON.stringify(statusJson)});\n`);
    fs.writeFileSync(path.join(bin, 'openspec'), `#!/bin/sh\nexec "${process.execPath}" "${script}"\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(bin, 'openspec.cmd'), `@echo off\r\n"${process.execPath}" "${script}"\r\n`);
    const env = { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` };
    const live = spawnSync(process.execPath, [TOOL, 'panel', 'live-change', '--json', '--cwd', cwd], { cwd, encoding: 'utf8', env });
    assert.equal(live.status, 0, live.stderr);
    const active = JSON.parse(live.stdout);
    assert.equal(active.archived, false);
    const archived = renderPanel(cwd, 'old-change');
    assert.equal(archived.archived, true);
    for (const key of new Set([...Object.keys(active), ...Object.keys(archived)])) {
      assert.ok(panelHelp.includes(key), `panel help names the payload field ${key}`);
    }

    const empty = await renderBulk(cwd, async () => ({}), async () => []);
    assert.ok(bulkHelp.includes(empty.table), 'bulk help names the empty table text');
    const full = await renderBulk(cwd, async (dir, name) => (name === 'bad' ? { error: 'boom' } : { data: { artifacts: [] } }),
      async () => ['live-change', 'bad']);
    const keys = new Set([...Object.keys(empty), ...Object.keys(full)]);
    for (const row of full.rows) for (const key of Object.keys(row)) keys.add(key);
    for (const key of keys) assert.ok(bulkHelp.includes(key), `bulk help names the payload field ${key}`);
  } finally {
    cleanup(parent);
  }
});

test('the retired status-picker policy is recognized for removal on both harnesses', () => {
  const { execFileSync } = require('child_process');
  const crypto = require('node:crypto');
  const manifest = require('../sai/install-manifest.json');
  const retirement = manifest.retirements.find(r => r.id === 'retired-status-picker-policy');
  assert.deepEqual(retirement.destination, { class: 'sai', path: 'policies/status-picker.md' });
  assert.deepEqual(retirement.harnesses, ['claude', 'opencode']);
  // The managed hashes are those of every committed version of the retired file, under both of its paths.
  const hashes = new Set();
  for (const file of ['sai/policies/status-picker.md', 'sai/instructions/status-picker.md']) {
    const commits = execFileSync('git', ['log', '--format=%H', '--', file], { cwd: REPO_ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
    for (const commit of commits) {
      try {
        hashes.add(crypto.createHash('sha256').update(execFileSync('git', ['show', `${commit}:${file}`], { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'ignore'] })).digest('hex'));
      } catch { /* the commit that deleted or renamed it */ }
    }
  }
  if (hashes.size) assert.deepEqual([...hashes].sort(), [...retirement.managedHashes].sort());
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'sai', 'policies', 'status-picker.md')), false);
});
