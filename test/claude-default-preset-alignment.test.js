'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { expandInstallManifest } = require('../bin/install-manifest');

const repoRoot = path.resolve(__dirname, '..');
// Shipped Claude Code defaults, pinned per role. They equal the values of sai/presets/claude/[sai-default]-Claude.json.
const preset = {
  'agent:budget-executor': { model: 'haiku', effort: 'medium' },
  'agent:budget-explorer': { model: 'haiku', effort: 'medium' },
  'agent:budget-subagent': { model: 'haiku', effort: 'medium' },
  'worker:sai-direct-build-worker': { model: 'haiku', effort: 'high' },
  'worker:sai-1-spec-proposal-worker': { model: 'haiku', effort: 'high' },
  'worker:sai-2-design-worker': { model: 'haiku', effort: 'high' },
  'worker:sai-2-red-worker': { model: 'haiku', effort: 'high' },
  'worker:sai-expert-worker': { model: 'opus', effort: 'medium' },
  'worker:sai-3-red-worker': { model: 'haiku', effort: 'medium' },
  'worker:sai-3-green-worker': { model: 'haiku', effort: 'high' },
  'worker:sai-4-review-worker': { model: 'haiku', effort: 'high' },
  'worker:sai-5-security-worker': { model: 'haiku', effort: 'high' },
  'worker:sai-6-performance-worker': { model: 'haiku', effort: 'high' },
  'worker:sai-7-accessibility-worker': { model: 'haiku', effort: 'high' },
  'worker:sai-backfill-worker': { model: 'haiku', effort: 'high' },
  'worker:sai-archive-worker': { model: 'haiku', effort: 'medium' },
  'worker:sai-merge-worker': { model: 'haiku', effort: 'high' },
  'worker:sai-commit-worker': { model: 'haiku', effort: 'medium' },
  'utility:sai-retire-docs': { model: 'opus', effort: 'medium' },
  'utility:sai-retrospective': { model: 'opus', effort: 'medium' },
  'utility:sai-status': { model: 'haiku', effort: 'medium' },
  'utility:sai-worktree': { model: 'haiku', effort: 'medium' },
};
const { CLAUDE_SESSION_COORDINATORS } = require('../bin/claude-coordinators.js');
const manifest = require('../sai/install-manifest.json');
const hash = text => crypto.createHash('sha256').update(text).digest('hex');

function settings(text) {
  const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.ok(frontmatter, 'frontmatter must exist');
  const result = {};
  for (const key of ['model', 'effort']) {
    const matches = [...frontmatter[1].matchAll(new RegExp(`^${key}: (.+)$`, 'gm'))];
    assert.equal(matches.length, 1, `${key} must be explicit and unique`);
    result[key] = matches[0][1].trim();
  }
  return result;
}

// Generated opencode agent bodies carry the platform-resolved SAI temp roots, the Claude Code one included, whose
// Linux form names the user id. The pinned hashes were taken on Linux as user 1000, so projection runs as Linux with
// that user id, whatever the host.
function asLinux(action) {
  const original = Object.getOwnPropertyDescriptor(process, 'platform');
  const uid = Object.getOwnPropertyDescriptor(process, 'getuid');
  Object.defineProperty(process, 'platform', { value: 'linux' });
  process.getuid = () => 1000;
  // The Linux temp base is the real form of /tmp; the pinned form is /tmp itself, whatever the host links it to.
  const realpath = fs.realpathSync;
  fs.realpathSync = Object.assign(target => (target === '/tmp' ? target : realpath(target)), { native: realpath.native });
  try { return action(); } finally {
    fs.realpathSync = realpath;
    Object.defineProperty(process, 'platform', original);
    if (uid) Object.defineProperty(process, 'getuid', uid); else delete process.getuid;
  }
}

function projections(harness) {
  const base = path.join(repoRoot, '.tmp', 'align-claude-defaults-opus-preset', harness);
  const destinationRoot = Object.fromEntries(
    ['agents', 'commands', 'config', 'sai', 'skills', 'root'].map(key => [key, path.join(base, key)]),
  );
  return { base, entries: asLinux(() => expandInstallManifest(manifest, { harness, repoRoot, destinationRoot, installRoot: harness === 'claude' ? '/home/test/.claude' : '/home/test/.config/opencode', projectScope: true })) };
}

test('all 22 pinned Claude shipped roles carry their default model and effort', () => {
  const counts = {};
  const { base, entries } = projections('claude');
  for (const [role, expected] of Object.entries(preset)) {
    const [family, name] = role.split(':');
    counts[family] = (counts[family] || 0) + 1;
    const directory = family === 'agent' || family === 'worker' ? 'agents' : 'commands';
    if (family === 'worker') {
      const entry = manifest['worker-matrix'].entries.find(entry => entry.workerName === name);
      assert.ok(entry, role);
      assert.deepEqual({ model: entry.claudeAgent.model, effort: entry.claudeAgent.effort }, expected, role);
    } else {
      assert.deepEqual(settings(fs.readFileSync(path.join(repoRoot, directory, 'claude', `${name}.md`), 'utf8')), expected, role);
    }
    const generated = entries.find(entry => entry.destinationPath === path.join(base, directory, `${name}.md`));
    assert.ok(generated, `${role} must be projected`);
    assert.deepEqual(settings(generated.sourceText ?? fs.readFileSync(generated.sourcePath, 'utf8')), expected, role);
  }
  assert.deepEqual(counts, { agent: 3, worker: 15, utility: 4 });
  for (const name of ['to-pr', 'to-backlog', 'from-backlog', 'from-next-backlog-item']) {
    assert.ok(!Object.hasOwn(preset, `command:${name}`));
  }
});

test('the distributed Claude preset matches the pinned defaults for retire-docs and retrospective', () => {
  const distributed = require('../sai/presets/claude/[sai-default]-Claude.json');
  for (const role of ['utility:sai-retire-docs', 'utility:sai-retrospective']) {
    assert.deepEqual(distributed[role], preset[role], role);
  }
});

test('Claude Code coordinators run on the session model: no model or effort, and no preset entry', () => {
  const distributed = require('../sai/presets/claude/[sai-default]-Claude.json');
  const { base, entries } = projections('claude');
  assert.equal(CLAUDE_SESSION_COORDINATORS.length, 9);
  for (const name of CLAUDE_SESSION_COORDINATORS) {
    assert.ok(!Object.hasOwn(distributed, `command:${name}`), `${name} must not be in the factory preset`);
    assert.ok(!Object.hasOwn(preset, `command:${name}`), `${name} must not be pinned`);
    const source = fs.readFileSync(path.join(repoRoot, 'commands', 'claude', `${name}.md`), 'utf8');
    const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    assert.ok(frontmatter, `${name} frontmatter must exist`);
    assert.doesNotMatch(frontmatter[1], /^(model|effort):/m, `${name} must declare no model or effort`);
    const generated = entries.find(entry => entry.destinationPath === path.join(base, 'commands', `${name}.md`));
    assert.ok(generated, `${name} must be projected`);
    assert.doesNotMatch(generated.sourceText ?? fs.readFileSync(generated.sourcePath, 'utf8'), /^(model|effort):/m, name);
  }
});

test('generated opencode agents, command wrappers, and configuration match the customizable-definition snapshot', () => {
  // Includes the shared budget-* identities, dispatch grants, and customization markers.
  const { base, entries } = projections('opencode');
  const output = entries.map(entry => [
    path.relative(base, entry.destinationPath).split(path.sep).join('/'),
    entry.sourceText ?? fs.readFileSync(entry.sourcePath, 'utf8'),
  ]).filter(([name]) => /^(agents|commands|config)\//.test(name))
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  assert.equal(output.length, 38);
  assert.equal(hash(JSON.stringify(output)), 'f148572719e13d92a8c1015f5c65cbd832cb8fa7aa59d94fe098e720873e5298');
});
