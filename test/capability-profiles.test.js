'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const manifest = require('../sai/install-manifest.json');
const { harnessRoot, makeTempDir } = require('../sai/tools/temp-root');
const { resolveProfile, translate, validateRegistry, projectSource } = require('../bin/capabilities');
const { expandInstallManifest, matrixRenderFor } = require('../bin/install-manifest');
const { verifyAccess, missingNotices } = require('../sai/tools/tool-access');
const { tunableSeedInstaller, stripTunableLines } = require('../bin/install-flow');
const repoRoot = path.join(__dirname, '..');
const registry = manifest.capabilities;

function projected(harness) {
  const base = '/tmp/opencode/sai-capability-projection';
  const destinationRoot = Object.fromEntries(['commands', 'agents', 'sai', 'skills', 'config', 'root'].map(key => [key, path.join(base, harness, key)]));
  return expandInstallManifest(manifest, { harness, repoRoot, destinationRoot, projectScope: true });
}

test('all workers, generic agents and commands have canonical assignments', () => {
  validateRegistry(registry);
  for (const entry of manifest['worker-matrix'].entries) {
    assert.ok(registry.assignments.agents[entry.workerName]);
    assert.equal(entry.claudeAgent.tools, undefined);
    assert.equal(entry.opencodeAgent.permissionBlock, undefined);
  }
  for (const harness of ['claude', 'opencode']) {
    for (const file of fs.readdirSync(path.join(repoRoot, 'agents', harness)).filter(file => file !== 'worker-template.md')) {
      assert.ok(registry.assignments.agents[path.basename(file, '.md')]);
    }
    const commands = fs.readdirSync(path.join(repoRoot, 'commands', harness)).map(file => path.basename(file, '.md')).sort();
    assert.deepEqual(Object.keys(registry.assignments.commands).sort(), [...commands, 'new-change-branch'].sort());
    assert.ok(fs.existsSync(path.join(repoRoot, 'skills/universal/new-change-branch/SKILL.md')));
    for (const projection of projected(harness)) {
      if (projection.sourceText !== undefined) {
        assert.doesNotMatch(projection.sourceText, /\{\{capability/);
        assert.ok(projection.sourcePath.includes(`${path.sep}.tmp${path.sep}`), 'materialization must never overwrite canonical source');
      }
    }
  }
});

test('agent profiles never narrow the skills grant', () => {
  for (const [agent, profileName] of Object.entries(registry.assignments.agents)) {
    assert.ok(!Object.hasOwn(registry.profiles[profileName], 'skills'), `${agent} profile ${profileName} declares its own skills key`);
    assert.deepEqual(resolveProfile(registry, profileName).skills, ['*'], `${agent} profile ${profileName} resolves to a restricted skills list`);
  }
});

test('write includes creation and modification, while archive mutates only through shell', () => {
  for (const profile of ['worker-write', 'worker-backfill']) {
    const claude = translate(registry, profile, 'claude');
    assert.ok(claude.nativeTools.includes('Edit'));
    assert.ok(claude.nativeTools.includes('Write'));
    assert.ok(translate(registry, profile, 'opencode').permissions.some(rule => rule.action === 'edit' && rule.effect === 'allow'));
    assert.deepEqual(translate(registry, profile, 'opencode').toolRequirements.find(item => item.capability === 'write').anyOf, [['patch'], ['edit', 'write']]);
    assert.ok(claude.nativeTools.includes('PowerShell'));
  }
  for (const harness of ['claude', 'opencode']) {
    const archive = translate(registry, registry.assignments.agents['sai-archive-worker'], harness);
    assert.equal(archive.profile.write, 'temp', 'a read-only profile writes only inside the SAI temp root');
    assert.deepEqual(archive.profile.shell, ['*']);
  }
});

test('contract-specific web, auxiliary and delegation access is translated separately', () => {
  assert.equal(resolveProfile(registry, 'research').webfetch, true);
  assert.equal(resolveProfile(registry, 'worker-design').webfetch, undefined);
  for (const harness of ['claude', 'opencode']) {
    for (const worker of ['sai-3-red-worker', 'sai-3-green-worker', 'sai-direct-build-worker']) {
      assert.equal(translate(registry, registry.assignments.agents[worker], harness).profile.delegate, undefined);
    }
  }
  const research = translate(registry, 'research', 'opencode');
  assert.deepEqual(research.permissions[0], { action: '*', resource: '*', effect: 'deny' });
  for (const action of ['execute', 'codegraph_codegraph_explore', 'read', 'glob', 'grep', 'webfetch', 'websearch']) {
    assert.ok(research.permissions.some(rule => rule.action === action && rule.effect === 'allow'));
  }
  assert.ok(!research.permissions.some(rule => ['subagent', 'new_tool'].includes(rule.action) && rule.effect === 'allow'));
  assert.ok(!research.permissions.some(rule => rule.action === 'edit' && rule.effect === 'allow' && rule.resource === '*'), 'the explorer holds no unscoped write grant');
  assert.ok(research.permissions.some(rule => rule.action === 'external_directory' && rule.resource.endsWith('/opencode/tool-output/*') && rule.effect === 'allow'));
  const saiTempRoot = path.join(harnessRoot('opencode'), 'sai').split(path.sep).join('/');
  assert.ok(research.permissions.some(rule => rule.action === 'external_directory' && rule.effect === 'allow'
    && (rule.resource === `${saiTempRoot}/*` || (saiTempRoot.startsWith('/tmp/opencode/') && rule.resource === '/tmp/opencode/*'))), 'a grant covers the resolved SAI temp root');
});

test('E6 opencode agents may write the Claude Code SAI temp root, and Claude Code agents gain no such rule', () => {
  const claudeTempRoot = path.join(harnessRoot('claude'), 'sai').split(path.sep).join('/');
  for (const profile of ['research', registry.assignments.agents['sai-3-red-worker']]) {
    const rules = translate(registry, profile, 'opencode').permissions;
    assert.ok(rules.some(rule => rule.action === 'external_directory' && rule.resource === `${claudeTempRoot}/*` && rule.effect === 'allow'), `${profile} is granted ${claudeTempRoot}/*`);
  }
  const claude = translate(registry, 'research', 'claude');
  const rootRules = claude.allowedTools.split(', ').filter(entry => entry.includes(claudeTempRoot));
  assert.ok(rootRules.every(entry => entry.startsWith('Edit(') || /transfer\.js/.test(entry)), 'Claude Code carries no external_directory rule: only the scoped write rule and the transfer.js put rule name the root');
});

test('E2 the temp-root rules cover the folders makeTempDir creates when the temp base is a link', { skip: process.platform === 'linux' }, () => {
  // The temp base is reached through a link (a macOS /var, a Windows 8.3 name): the rules name the real form.
  const box = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'sai-rules-real-'));
  const real = path.join(box, 'real-base');
  const link = path.join(box, 'link-base');
  const original = os.tmpdir;
  try {
    fs.mkdirSync(real);
    fs.symlinkSync(real, link, 'junction');
    os.tmpdir = () => link;
    const created = makeTempDir('claude', 'rules-');
    const forward = target => target.split(path.sep).join('/');
    const realRoot = forward(path.join(fs.realpathSync.native(real), 'claude', 'sai'));
    assert.equal(forward(fs.realpathSync.native(created)).startsWith(`${realRoot}/`), true, 'the folder lies under the real root');

    const opencode = translate(registry, 'worker-read', 'opencode').permissions.find(rule => rule.action === 'edit' && rule.resource !== '*');
    assert.equal(opencode.resource, `${forward(path.join(fs.realpathSync.native(real), 'opencode', 'sai'))}/*`);
    const claudeRule = translate(registry, 'worker-read', 'claude').allowedTools.split(', ').find(rule => rule.startsWith('Edit('));
    assert.ok(claudeRule.toLowerCase().includes('real-base/claude/sai'), claudeRule);
    assert.ok(!claudeRule.includes('link-base') && !opencode.resource.includes('link-base'));
  } finally {
    os.tmpdir = original;
    fs.rmSync(box, { recursive: true, force: true });
  }
});

test('commands have independent requirements without inventing opencode command permissions', () => {
  for (const harness of ['claude', 'opencode']) {
    const projections = projected(harness);
    assert.equal(projections.filter(item => item.id.startsWith(`${harness}-capability-profile-`)).length, Object.keys(registry.profiles).length);
    const requirements = JSON.parse(projections.find(item => item.id === `${harness}-capability-requirements`).sourceText);
    for (const [name, profile] of Object.entries(registry.assignments.commands)) {
      assert.equal(requirements.commands[name].profileName, profile);
      if (name === 'new-change-branch') {
        const skill = projections.find(item => item.destinationPath.endsWith(path.join(name, 'SKILL.md')));
        assert.ok(skill, 'the skill-only workflow is installed without a command wrapper');
        assert.ok(!projections.some(item => path.basename(item.destinationPath) === `${name}.md`));
        continue;
      }
      const wrapper = projections.find(item => path.basename(item.destinationPath) === `${name}.md`).sourceText;
      if (harness === 'claude') assert.match(wrapper, /^allowed-tools: .+/m);
      else assert.doesNotMatch(wrapper, /^(permission|permissions|allowed-tools|agent):/m);
    }
    assert.equal(projections.filter(item => /sai-command-/.test(path.basename(item.destinationPath))).length, 0);
  }
});

test('invalid capabilities and unresolved assignments fail closed', () => {
  assert.throws(() => resolveProfile({ profiles: { x: { extends: 'x' } } }, 'x'), /cycle/);
  assert.throws(() => resolveProfile({ profiles: { x: { unknown: true } } }, 'x'), /Unknown capability/);
  assert.throws(() => translate(registry, 'not-a-profile', 'opencode'), /Unknown capability/);
  assert.throws(() => projectSource('', registry, 'commands', 'not-a-command', 'opencode'), /Missing capability assignment/);
  assert.throws(() => translate(registry, 'boot', 'unsupported'), /Unsupported/);
});

test('evidence distinguishes environment absence, permission blocks and unverified access', () => {
  const required = ['read', 'edit', 'execute', 'shell'].map(action => ({ action, resource: '*' }));
  const report = verifyAccess(required, [
    { action: 'read', resource: '*', available: true, effect: 'allow' },
    { action: 'edit', resource: '*', available: true, effect: 'deny' },
    { action: 'execute', resource: '*', available: false, effect: 'allow' },
  ]);
  assert.equal(report.verdict, 'incomplete');
  assert.deepEqual(report.operations.map(item => item.status), ['allowed', 'permission-blocked', 'unavailable', 'unverified']);
  assert.equal(verifyAccess(required, required.map(item => ({ ...item, available: true, effect: 'allow' }))).verdict, 'pass');
});

test('only applicable granted environmental absences produce notices with remediation', () => {
  const missing = { classification: 'unavailable', tool: 'CodeGraph', reason: 'MCP server unavailable', granted: true, applicable: true, remediation: 'Enable the CodeGraph MCP server.' };
  const discards = [missing, ...['excluded', 'inapplicable', 'instruction-error'].map(classification => ({ ...missing, classification })),
    { ...missing, granted: false }, { ...missing, applicable: false }, { ...missing, remediation: '' }, { level: '1a', reason: 'not available' }];
  assert.deepEqual(missingNotices(discards), ['> Research tool unavailable: CodeGraph — MCP server unavailable. Enable the CodeGraph MCP server.']);
  assert.equal(discards.length, 8, 'internal diagnostics are not discarded');
  const result = spawnSync(process.execPath, [path.join(repoRoot, 'sai/tools/tool-access.js'), 'notices'], { input: JSON.stringify({ ladder_discards: discards }), encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout).notices, missingNotices(discards));
});

test('worker rendering keeps model/effort/variant seeds and native syntax', () => {
  for (const harness of ['claude', 'opencode']) {
    for (const agent of matrixRenderFor(manifest, harness, repoRoot).filter(item => item.kind === 'agent')) {
      const metadata = agent.entry[harness === 'claude' ? 'claudeAgent' : 'opencodeAgent'];
      assert.match(agent.text, new RegExp(`^model: ${metadata.model.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
      if (harness === 'claude') assert.match(agent.text, /^effort: /m);
      else { assert.match(agent.text, /^permissions:/m); assert.doesNotMatch(agent.text, /^permission:/m); }
    }
  }
});

test('changing required grants preserves scalar and structured user-owned tunables', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-tunable-capabilities-'));
  const sourcePath = path.join(root, 'source.md');
  const destinationPath = path.join(root, 'destination.md');
  for (const harness of ['claude', 'opencode']) {
    const extra = harness === 'claude' ? 'effort: high' : 'variant: xhigh';
    const tuning = harness === 'claude' ? `model: "user-model"\n${extra}`
      : `model:\n  providerID: user-provider\n  id: user-model\n${extra}`;
    const old = `---\ndescription: old\n${tuning}\n---\n\nOld body.\n`;
    const source = `---\ndescription: new\nmodel: default-model\n${harness === 'claude' ? 'tools: Read, Write' : 'permissions:\n  - action: edit\n    resource: "*"\n    effect: allow'}\n---\n\nNew body.\n`;
    fs.writeFileSync(sourcePath, source);
    fs.writeFileSync(destinationPath, old.replaceAll('\n', '\r\n'));
    assert.equal(tunableSeedInstaller({ harness, sourcePath, destinationPath }), 'overwritten');
    const actual = fs.readFileSync(destinationPath, 'utf8');
    assert.ok(actual.includes(tuning));
    assert.ok(actual.includes('New body.') && !actual.includes('Old body.'));
    const keys = ['model', harness === 'claude' ? 'effort' : 'variant'];
    assert.deepEqual(stripTunableLines(Buffer.from(actual), keys), stripTunableLines(Buffer.from(source), keys));
    assert.equal(tunableSeedInstaller({ harness, sourcePath, destinationPath }), 'reused');
    assert.equal(fs.readFileSync(destinationPath, 'utf8'), actual);
    assert.ok(!fs.readdirSync(root).some(name => name.includes('owner')));
  }
});

test('the context-cache benchmark delegates only to the same-model general subagent its skill requires', () => {
  const skill = fs.readFileSync(path.join(repoRoot, 'skills/universal/sai-context-cache-ttl-benchmark/SKILL.md'), 'utf8');
  assert.match(skill, /subagent_type: general-purpose/);
  assert.match(skill, /`budget-\*` agents pin their own model and are\s+not valid children/);
  assert.deepEqual(resolveProfile(registry, 'context-cache-benchmark-command').delegate, ['general']);
  const opencode = translate(registry, 'context-cache-benchmark-command', 'opencode');
  assert.deepEqual(opencode.permissions.filter(rule => rule.action === 'subagent').map(rule => rule.resource), ['general']);
  assert.ok(translate(registry, 'context-cache-benchmark-command', 'claude').allowedTools.split(', ').includes('Agent'));
});
