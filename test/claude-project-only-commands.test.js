'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const childProcess = require('child_process');
const flow = require('../bin/install-flow');
const uninstall = require('../bin/uninstall-flow');
const doctor = require('../bin/doctor');
const { loadInstallManifest, expandInstallManifest } = require('../bin/install-manifest');

const MARKER = '<!-- User customizations below this line -->';
const repo = path.join(__dirname, '..');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-project-only-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function claudeCommandNames() {
  return fs.readdirSync(path.join(repo, 'commands', 'claude')).filter(name => name.endsWith('.md'));
}

test('claude-commands is the only project-scoped projection and expands for the project root only', t => {
  const manifest = loadInstallManifest(repo);
  const scoped = manifest.projections.filter(rule => rule.scope === 'project');
  assert.deepEqual(scoped.map(rule => rule.id), ['claude-commands']);
  assert.deepEqual(scoped[0].harnesses, ['claude']);

  const userRoot = fixture(t);
  const destinationRoot = { commands: path.join(userRoot, 'commands'), sai: path.join(userRoot, 'sai'), skills: path.join(userRoot, 'skills'), agents: path.join(userRoot, 'agents'), config: userRoot, root: userRoot };
  const userFiles = expandInstallManifest(manifest, { harness: 'claude', repoRoot: repo, destinationRoot });
  assert.equal(userFiles.some(projection => projection.scope === 'project'), false);
  const withScope = expandInstallManifest(manifest, { harness: 'claude', repoRoot: repo, destinationRoot, projectScope: true });
  const projectFiles = withScope.filter(projection => projection.scope === 'project');
  assert.deepEqual(projectFiles.map(projection => path.basename(projection.destinationPath)).sort(), claudeCommandNames().sort());
});

test('installing Claude Code never writes a command into the user-global root', t => {
  const userRoot = fixture(t);
  flow.installClaude(userRoot);
  assert.equal(fs.existsSync(path.join(userRoot, 'commands', 'sai-explore.md')), false);
  assert.ok(fs.existsSync(path.join(userRoot, 'sai')), 'the shared instructions stay global');
});

test('installing Claude Code retires a user-global command left by the previous layout and names it', t => {
  const userRoot = fixture(t);
  const leftover = path.join(userRoot, 'commands', 'sai-explore.md');
  fs.mkdirSync(path.dirname(leftover), { recursive: true });
  fs.writeFileSync(leftover, 'edited by the user\n');
  const notices = [];
  flow.installClaude(userRoot, { notices });
  assert.equal(fs.existsSync(leftover), false);
  assert.ok(notices.some(line => line.includes(leftover) && line.includes('setup <dir>')));
});

test('refreshing a project creates its missing wrappers and keeps their tunables on the next refresh', t => {
  const project = fixture(t);
  const userRoot = fixture(t);
  flow.refreshProjectOverrides('claude', project, { installRoot: userRoot });
  const wrapper = path.join(project, '.claude', 'commands', 'sai-status.md');
  assert.ok(fs.existsSync(wrapper), 'missing project wrapper is created');
  const text = fs.readFileSync(wrapper, 'utf8');
  assert.ok(text.includes(MARKER));
  assert.ok(!text.includes('{{capabilityAllowedTools}}'), 'the wrapper is rendered, not a template');

  const tuned = text.replace(/^model: .*$/m, 'model: opus').replace(/^effort: .*$/m, 'effort: low');
  fs.writeFileSync(wrapper, tuned + 'Project rule.\n');
  flow.refreshProjectOverrides('claude', project, { installRoot: userRoot });
  const refreshed = fs.readFileSync(wrapper, 'utf8');
  assert.match(refreshed, /^model: opus$/m);
  assert.match(refreshed, /^effort: low$/m);
  assert.ok(refreshed.endsWith('Project rule.\n'));
});

test('a project whose .claude is the user-global root gets no project wrapper', t => {
  const home = fixture(t);
  const userRoot = path.join(home, '.claude');
  fs.mkdirSync(userRoot);
  const notices = [];
  flow.refreshProjectOverrides('claude', home, { installRoot: userRoot, notices });
  assert.equal(fs.existsSync(path.join(userRoot, 'commands')), false);
  assert.ok(notices.some(line => line.includes('user root')));
});

test('the installer outside a git repository has no project to refresh', t => {
  const plain = fixture(t);
  assert.equal(flow.gitTopLevel(plain), null);
});

test('the installer inside a git repository resolves the top-level directory of the work tree', t => {
  const repository = fixture(t);
  childProcess.execFileSync('git', ['init', '-q', repository]);
  const nested = path.join(repository, 'sub');
  fs.mkdirSync(nested);
  assert.equal(fs.realpathSync.native(flow.gitTopLevel(nested)), fs.realpathSync.native(repository));
});

test('doctor reports a user-global command as an error and uninstall keeps the project wrappers', t => {
  const userRoot = fixture(t);
  const leftover = path.join(userRoot, 'commands', 'sai-status.md');
  fs.mkdirSync(path.dirname(leftover), { recursive: true });
  fs.writeFileSync(leftover, 'stale\n');
  const records = doctor.projectOnlyLeftoverRecords({ id: 'Claude Code', base: userRoot, kind: 'claude' });
  assert.equal(records.length, 1);
  assert.equal(records[0].severity, 'error');

  const entries = uninstall.enumerateClaudeProjectOnlyLeftovers(userRoot);
  assert.equal(entries.length, claudeCommandNames().length, 'every projected wrapper is listed for removal');
  assert.deepEqual(entries.filter(entry => fs.existsSync(entry.dest)).map(entry => entry.dest), [leftover]);
  assert.ok(uninstall.buildDeletionSet({ claudeBase: userRoot, opencodeBase: fixture(t) }).some(entry => entry.dest === leftover));
});

test('doctor checks the project wrappers of the git work tree from a subdirectory, and none outside a repository', async t => {
  const repository = fixture(t);
  childProcess.execFileSync('git', ['init', '-q', repository]);
  fs.mkdirSync(path.join(repository, 'openspec'));
  fs.writeFileSync(path.join(repository, 'openspec', 'config.yaml'), 'schema: sai-workflow\n');
  const userRoot = fixture(t);
  flow.installClaude(userRoot, { projectPath: repository });
  const wrapper = path.join(repository, '.claude', 'commands', 'sai-explore.md');
  assert.ok(fs.existsSync(wrapper));
  fs.unlinkSync(wrapper);
  const subdirectory = path.join(repository, 'nested', 'deeper');
  fs.mkdirSync(subdirectory, { recursive: true });
  const outside = fixture(t);

  const run = async projectRoot => {
    let text = '';
    await doctor.main({
      executableOnPath: () => true,
      argv: ['--json', '--offline'],
      projectRoot,
      claudeBase: userRoot,
      opencodeBase: path.join(outside, 'no-opencode'),
      execOpenspec: () => ({ status: 0, stdout: '1.0.0', stderr: '', error: null }),
      execCodegraph: () => ({ status: 0, stdout: '1.0.0', stderr: '', error: null }),
      execOpencode: () => ({ status: 0, stdout: '2.2.5\n', stderr: '', error: null }),
      out: { write: chunk => { text += chunk; } },
    });
    return text;
  };

  assert.match(await run(subdirectory), /project-local sai-explore\.md: missing/,
    'a subdirectory of a set-up repository reports the missing wrapper of its git work tree');
  assert.doesNotMatch(await run(outside), /project-local sai-explore\.md/,
    'a directory outside any repository has no project wrappers to check');
});
