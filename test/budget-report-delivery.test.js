'use strict';

// Budget agents (P.25): the same coordinator-named file transport without a schema, read directly by the dispatcher,
// with no watch, accept, or ledger of their own.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const transfer = require('../sai/tools/subagent-reports');
const { translate, resolveProfile } = require('../bin/capabilities');
const manifest = require('../sai/install-manifest.json');

const repoRoot = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(repoRoot, file), 'utf8');
const registry = manifest.capabilities;
const AGENTS = ['explorer', 'subagent', 'executor'];
const HARNESSES = ['claude', 'opencode'];

test('the budget reports are not added to the validator, and subagent-reports.js has no budget-only sub-command', () => {
  const validator = read('sai/tools/worker-report-validator.js');
  assert.doesNotMatch(validator, /\bbudget\b\s*:/);
  const usage = spawnSync(process.execPath, [path.join(repoRoot, 'sai/tools/subagent-reports.js'), '--help'], { encoding: 'utf8' });
  const commands = [...new Set([...JSON.parse(usage.stdout).usage.matchAll(/node sai\/tools\/subagent-reports\.js (\S+)/g)].map(match => match[1]))];
  assert.deepEqual(commands, ['open', 'put', 'receive', 'field', 'watch', 'status', 'live', 'hash', 'verify', 'materialize', 'close']);
});

test('the three agent policies save through the worker policy, and the six budget skills point the dispatcher to § Budget helpers', () => {
  for (const file of ['sai/policies/explore-agent.md', 'sai/policies/executor-agent.md', 'sai/policies/budget-agent.md']) {
    assert.match(read(file), /@sai\/policies\/subagent-worker\.md/, file);
  }
  for (const harness of HARNESSES) {
    for (const agent of AGENTS) {
      const skill = read(`skills/${harness}/budget-${agent}/SKILL.md`);
      const label = `${harness}/${agent}`;
      assert.match(skill, /subagent-coordinator\.md`?( with the fetch tool in path mode and read)? § Budget helpers/, label);
      // `--harness claude` appears only in the route-answering open call of a Claude Code skill, never as an envelope line.
      assert.doesNotMatch(skill.replace(/`--harness claude --agent budget-[a-z]+ --cwd <project-root>`/, ''), /worker-report-budget|--harness claude|warming: (true|false)/, label);
    }
  }
});

test('a budget agent saves without --command: any content is written once, exclusively, into the named file', t => {
  const { dir } = transfer.open('claude');
  t.after(() => transfer.close(dir));
  const helper = transfer.open(null, { parent: dir }).dir;
  const saved = transfer.put(helper, 'explorer-1.md', Buffer.from('files: []\nladder_discards: []\n'), { exclusive: true });
  assert.equal(fs.readFileSync(saved.path, 'utf8'), 'files: []\nladder_discards: []\n');
  assert.throws(() => transfer.put(helper, 'explorer-1.md', Buffer.from('other'), { exclusive: true }), /exist/i, 'a name is never overwritten');
});

test('the executor writes natively only inside the SAI temp root; the explorer keeps its put; the subagent is unchanged', () => {
  assert.equal(registry.profiles.executor.write, 'temp');
  assert.equal(registry.profiles['task'].write, true);
  assert.deepEqual(registry.profiles.research.shell.filter(rule => /subagent-reports\.js/.test(rule)), ['node {sai}/tools/subagent-reports.js put *', 'node {sai}/tools/subagent-reports.js live *']);
  const claude = translate(registry, 'executor', 'claude');
  const tools = claude.tools.split(', ');
  const allowed = claude.allowedTools.split(', ');
  assert.ok(tools.includes('Write') && !tools.includes('Edit'));
  assert.ok(!allowed.includes('Write') && !allowed.includes('Edit'));
  assert.ok(allowed.some(entry => /^Edit\(.*\/sai\/\*\*\)$/.test(entry)), 'one write rule scoped to the SAI temp root');
  const edits = translate(registry, 'executor', 'opencode').permissions.filter(rule => rule.action === 'edit' && rule.effect === 'allow');
  assert.equal(edits.length, 1);
  assert.ok(edits[0].resource.endsWith('/sai/*'));
});

test('every profile that dispatches a budget agent allows subagent-reports.js open and close', () => {
  const checked = [];
  for (const name of Object.keys(registry.profiles)) {
    const profile = resolveProfile(registry, name);
    if (!(profile.delegate || []).some(target => ['explorer', 'executor', 'budget'].includes(target))) continue;
    const shell = profile.shell || [];
    for (const sub of ['open', 'close']) {
      const covered = shell.includes('*') || shell.includes('node {sai}/*') || shell.includes('node {sai}/tools/subagent-reports.js *')
        || shell.includes(`node {sai}/tools/subagent-reports.js ${sub} *`);
      assert.ok(covered, `${name} allows subagent-reports.js ${sub}`);
    }
    checked.push(name);
  }
  assert.ok(checked.includes('implement-command') && checked.includes('explore-command') && checked.includes('worker-research'));
});
