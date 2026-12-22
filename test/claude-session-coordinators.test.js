'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { installClaude } = require('../bin/install-flow.js');
const modelCustomization = require('../bin/model-customization.js');
const { CLAUDE_SESSION_COORDINATORS, SESSION_INHERITED_LABEL } = require('../bin/claude-coordinators.js');

const REPO_ROOT = path.join(__dirname, '..');
const frontmatterKeys = text => {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.ok(match, 'frontmatter must exist');
  return match[1].split(/\r?\n/).map(line => line.split(':')[0]);
};

test('install removes model and effort from a coordinator wrapper, keeps harness and the user customizations', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-coordinator-refresh-'));
  try {
    const projectDir = path.join(tmpDir, 'project');
    const commandDir = path.join(projectDir, '.claude', 'commands');
    fs.mkdirSync(commandDir, { recursive: true });
    const seeded = [
      '---',
      'description: old wrapper',
      'model: opus',
      'effort: xhigh',
      'harness: opencode',
      '---',
      '',
      'old body',
      '',
      '<!-- User customizations below this line -->',
      'my own note',
      '',
    ].join('\n');
    fs.writeFileSync(path.join(commandDir, 'sai-explore.md'), seeded);
    fs.writeFileSync(path.join(commandDir, 'sai-status.md'), seeded.replace('description: old wrapper', 'description: utility'));

    installClaude(tmpDir, { projectPath: projectDir });

    const coordinator = fs.readFileSync(path.join(commandDir, 'sai-explore.md'), 'utf8');
    const keys = frontmatterKeys(coordinator);
    assert.ok(!keys.includes('model'), 'a coordinator keeps no model line');
    assert.ok(!keys.includes('effort'), 'a coordinator keeps no effort line');
    assert.ok(keys.includes('harness'), 'the harness line is kept');
    assert.ok(coordinator.includes('<!-- User customizations below this line -->\nmy own note'), 'customizations are kept');

    const utility = fs.readFileSync(path.join(commandDir, 'sai-status.md'), 'utf8');
    assert.ok(frontmatterKeys(utility).includes('model'), 'a utility keeps its configurable model');
    assert.ok(frontmatterKeys(utility).includes('effort'), 'a utility keeps its configurable effort');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('the Claude Code checklist marks the nine coordinators as fixed rows, and opencode marks none', () => {
  const families = {
    command: [...CLAUDE_SESSION_COORDINATORS, 'sai-cache-warmer'],
    utility: ['sai-status'],
    worker: ['sai-3-red-worker'],
    agent: [],
  };
  const claude = modelCustomization.buildChecklistTargets('All', families, { harness: 'claude' });
  const fixed = claude.filter(entry => entry.fixed).map(entry => entry.name).sort();
  assert.deepEqual(fixed, [...CLAUDE_SESSION_COORDINATORS].sort());
  assert.ok(claude.filter(entry => entry.fixed).every(entry => entry.family === 'command'));
  assert.ok(!claude.find(entry => entry.name === 'sai-status').fixed, 'utilities stay configurable');

  const opencode = modelCustomization.buildChecklistTargets('All', families, { harness: 'opencode' });
  assert.ok(opencode.every(entry => !entry.fixed), 'opencode keeps its coordinators configurable');
});

test('the Claude Code adapter shows a coordinator as session inherited and keeps utilities configurable', () => {
  const adapter = modelCustomization.createClaudeAdapter({
    projectPath: os.tmpdir(),
    packageRoot: REPO_ROOT,
    globalAgentRoot: path.join(REPO_ROOT, 'agents', 'claude'),
    globalCommandRoot: path.join(REPO_ROOT, 'commands', 'claude'),
  });
  for (const name of CLAUDE_SESSION_COORDINATORS) {
    assert.equal(adapter.effectiveSetting({ family: 'command', name }), SESSION_INHERITED_LABEL, name);
    assert.equal(adapter.factorySetting({ family: 'command', name }), SESSION_INHERITED_LABEL, name);
  }
  assert.notEqual(adapter.factorySetting({ family: 'utility', name: 'sai-status' }), SESSION_INHERITED_LABEL);
});
