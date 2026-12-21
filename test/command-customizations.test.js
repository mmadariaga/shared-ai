'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const childProcess = require('child_process');
const os = require('os');
const path = require('path');
const flow = require('../bin/install-flow');
const doctor = require('../bin/doctor');
const uninstall = require('../bin/uninstall-flow');
const { splitCustomizations } = require('../bin/managed-customizations');

const MARKER = '<!-- User customizations below this line -->';
const repo = path.join(__dirname, '..');
const installers = { claude: flow.installClaude, opencode: flow.installOpencode };

// Installed files embed the install root in a platform form (forward slashes and 8.3 short names on Windows), so a
// pristine copy is retargeted by the unique name of its temporary directory, never by the full native path.
function retarget(text, fromRoot, toRoot) {
  return text.split(path.basename(fromRoot)).join(path.basename(toRoot));
}

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-customizations-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

// Claude Code commands live only in a project: an install into `root` puts them in `root/project/.claude`.
function installInto(harness, root) {
  if (harness !== 'claude') return installers[harness](root);
  fs.mkdirSync(path.join(root, 'project'), { recursive: true });
  return installers[harness](root, { projectPath: path.join(root, 'project') });
}

function commandFile(harness, root, name) {
  return harness === 'claude'
    ? path.join(root, 'project', '.claude', 'commands', name)
    : path.join(root, 'commands', name);
}

for (const harness of ['claude', 'opencode']) {
  test(`${harness}: every command exposes exactly one empty customization section`, () => {
    for (const name of fs.readdirSync(path.join(repo, 'commands', harness))) {
      if (!name.endsWith('.md')) continue;
      const text = fs.readFileSync(path.join(repo, 'commands', harness, name), 'utf8');
      assert.equal(text.split(MARKER).length, 2, name);
      assert.equal(text.split(MARKER)[1], '\n', name);
    }
  });

  test(`${harness}: reinstall refreshes user-level agent bodies and tunables, and preserves only the suffix`, t => {
    const root = fixture(t);
    const pristineRoot = fixture(t);
    installers[harness](pristineRoot);
    const pristine = retarget(fs.readFileSync(path.join(pristineRoot, 'agents', 'sai-3-green-worker.md'), 'utf8'), pristineRoot, root);
    installers[harness](root);
    const file = path.join(root, 'agents', 'sai-3-green-worker.md');
    const suffix = '\n\nMy worker rule.  \nNo final newline';
    fs.writeFileSync(file, `---\ndescription: obsolete\nmodel: custom-model\n---\nOld instructions.\n${MARKER}${suffix}`);
    installers[harness](root);
    const updated = fs.readFileSync(file, 'utf8');
    // The repo copy wins above the marker, tunables included (E2, E6); the installed suffix survives (E3).
    assert.equal(updated, splitCustomizations(pristine).managed + suffix);
    assert.doesNotMatch(updated, /^model: custom-model$/m);
    assert.ok(updated.includes('sai/commands/implement/green-worker.md'));
    assert.equal(updated.slice(updated.indexOf(MARKER) + MARKER.length), suffix);
    installers[harness](root);
    assert.equal(fs.readFileSync(file, 'utf8'), updated);
  });

  test(`${harness}: reinstall replaces legacy commands; project-level tunables survive, user-level ones take the repo copy`, t => {
    const root = fixture(t);
    const pristineRoot = fixture(t);
    installInto(harness, pristineRoot);
    const pristine = retarget(fs.readFileSync(commandFile(harness, pristineRoot, 'sai-explore.md'), 'utf8'), pristineRoot, root);
    installInto(harness, root);
    const file = commandFile(harness, root, 'sai-explore.md');
    const model = harness === 'claude' ? 'custom-model' : 'provider/custom-model#high';
    const tuning = harness === 'claude' ? '\neffort: low' : '';
    fs.writeFileSync(file, `---\ndescription: obsolete\nmodel: ${model}${tuning}\nsubtask: true\n---\nFetch retired/boot.md\n`);
    installInto(harness, root);
    const updated = fs.readFileSync(file, 'utf8');
    assert.ok(updated.includes('sai/commands/explore/body.md'));
    assert.ok(!updated.includes('obsolete'));
    assert.ok(!updated.includes('retired/boot.md'));
    assert.ok(!updated.includes('subtask: true'));
    assert.ok(updated.endsWith(`${MARKER}\n`));
    if (harness === 'claude') {
      // Project-level wrappers keep their tunables (`model`, `effort`).
      assert.ok(updated.includes(`model: ${model}\n`));
      assert.match(updated, /^effort: low$/m);
    } else {
      // A user-level command without the marker is replaced by the repo copy, its tuning included.
      assert.equal(updated, pristine);
    }
    installInto(harness, root);
    assert.equal(fs.readFileSync(file, 'utf8'), updated, 'reinstallation is idempotent');
  });

  test(`${harness}: reinstall preserves the exact suffix, not edits above the marker`, t => {
    const root = fixture(t);
    const pristineRoot = fixture(t);
    installInto(harness, pristineRoot);
    const pristine = retarget(fs.readFileSync(commandFile(harness, pristineRoot, 'from-backlog.md'), 'utf8'), pristineRoot, root);
    installInto(harness, root);
    const file = commandFile(harness, root, 'from-backlog.md');
    const suffix = '\r\n\r\nUse my terminology.  \r\nmodel: this is body text\r\n' + MARKER + '\r\n';
    fs.writeFileSync(file, `---\ndescription: obsolete\nmodel: custom-model\n---\nOld instructions.\n${MARKER}${suffix}`);
    installInto(harness, root);
    const updated = fs.readFileSync(file, 'utf8');
    assert.equal(updated.slice(updated.indexOf(MARKER) + MARKER.length), suffix);
    assert.ok(!updated.includes('Old instructions.'));
    assert.ok(updated.includes('skills/from-backlog/SKILL.md'));
    if (harness === 'claude') assert.match(updated, /^model: custom-model$/m);
    else assert.equal(updated, splitCustomizations(pristine).managed + suffix);
  });

  test(`${harness}: reinstall refreshes existing local commands and agents only`, t => {
    const root = fixture(t);
    const global = path.join(root, 'global');
    const project = path.join(root, 'project');
    const harnessRoot = path.join(project, harness === 'claude' ? '.claude' : '.opencode');
    for (const directory of ['commands', 'agents']) fs.mkdirSync(path.join(harnessRoot, directory), { recursive: true });
    const command = path.join(harnessRoot, 'commands', 'sai-explore.md');
    const agent = path.join(harnessRoot, 'agents', 'sai-3-green-worker.md');
    const tuning = harness === 'claude' ? 'effort: low' : 'variant: high';
    const old = `---\nmodel: custom-model\n${tuning}\n---\nRetired instructions.\n${MARKER}\nMy local rule.\n`;
    fs.writeFileSync(command, old);
    fs.writeFileSync(agent, old);
    const unrelated = path.join(harnessRoot, 'commands', 'my-command.md');
    fs.writeFileSync(unrelated, 'Unrelated user command.');
    installers[harness](global, { projectPath: project });
    assert.ok(fs.readFileSync(command, 'utf8').includes('sai/commands/explore/body.md'));
    assert.ok(fs.readFileSync(agent, 'utf8').includes('sai/commands/implement/green-worker.md'));
    for (const file of [command, agent]) {
      const text = fs.readFileSync(file, 'utf8');
      assert.ok(text.includes('model: custom-model'));
      assert.ok(text.endsWith(`${MARKER}\nMy local rule.\n`));
      assert.ok(!text.includes('Retired instructions.'));
    }
    assert.match(fs.readFileSync(agent, 'utf8'), new RegExp(`^${tuning}$`, 'm'));
    assert.equal(fs.readFileSync(unrelated, 'utf8'), 'Unrelated user command.');
    // Claude Code creates the project's missing wrappers; opencode creates no missing local command.
    assert.equal(fs.existsSync(path.join(harnessRoot, 'commands', 'sai-status.md')), harness === 'claude');
    assert.equal(fs.existsSync(path.join(harnessRoot, 'sai')), false);
  });

  test(`${harness}: local refresh skips links and unrelated projects`, t => {
    const root = fixture(t);
    const project = path.join(root, 'project');
    const harnessRoot = path.join(project, harness === 'claude' ? '.claude' : '.opencode');
    const outside = path.join(root, 'outside.md');
    fs.mkdirSync(path.join(harnessRoot, 'commands'), { recursive: true });
    fs.writeFileSync(outside, 'Do not overwrite.');
    try {
      fs.symlinkSync(outside, path.join(harnessRoot, 'commands', 'sai-explore.md'));
    } catch (error) {
      if (process.platform !== 'win32' || !['EPERM', 'EACCES'].includes(error.code)) throw error;
      t.skip('Creating symbolic links requires privileges on this Windows host.');
      return;
    }
    const notices = [];
    installers[harness](path.join(root, 'global'), { projectPath: project, notices });
    assert.equal(fs.readFileSync(outside, 'utf8'), 'Do not overwrite.');
    assert.ok(notices.some(line => line.includes('sai-explore.md') && /skipped/i.test(line)));
    const absent = path.join(root, 'absent-project');
    flow.refreshProjectOverrides(harness, absent);
    assert.equal(fs.existsSync(absent), false);
  });

  test(`${harness}: doctor accepts tunables and suffixes but reports stale local bodies`, async t => {
    const root = fixture(t);
    const global = path.join(root, 'global');
    const project = path.join(root, 'project');
    fs.mkdirSync(path.join(project, 'openspec'), { recursive: true });
    fs.writeFileSync(path.join(project, 'openspec', 'config.yaml'), 'schema: sai-workflow\n');
    // Claude Code wrappers belong to the project's git work tree.
    childProcess.execFileSync('git', ['init', '-q', project]);
    installers[harness](global, { projectPath: project });
    const command = harness === 'claude'
      ? path.join(project, '.claude', 'commands', 'sai-explore.md')
      : path.join(global, 'commands', 'sai-explore.md');
    // A project-level tunable is ignored by doctor; a user-level one is drift, covered by its own test below.
    const tunable = harness === 'claude' ? (text => text.replace(/^model:.*$/m, 'model: custom-model')) : (text => text);
    fs.writeFileSync(command, tunable(fs.readFileSync(command, 'utf8')) + '\nMy rule.\n');
    const options = {
      argv: ['--json', '--offline'], projectRoot: project,
      claudeBase: harness === 'claude' ? global : path.join(root, 'no-claude'),
      opencodeBase: harness === 'opencode' ? global : path.join(root, 'no-opencode'),
      execOpenspec: () => ({ status: 0, stdout: '1.0.0' }),
      execOpencode: () => ({ status: 0, stdout: '2.2.5\n', stderr: '', error: null }),
    };
    const run = async () => {
      let text = '';
      const code = await doctor.main({ ...options, out: { write: chunk => { text += chunk; } } });
      return { code, text };
    };
    assert.equal((await run()).code, 0);
    if (harness === 'opencode') {
      const current = fs.readFileSync(command, 'utf8');
      fs.writeFileSync(command, current.replace(/^model: ([^#\n]+).*$/m, 'model: $1#custom-variant'));
      const drift = await run();
      assert.equal(drift.code, 1);
      assert.match(drift.text, /global sai-explore\.md/);
      assert.match(drift.text, /Re-run the installer to refresh the user-level definition/);
      fs.writeFileSync(command, current);
    }
    const local = path.join(project, harness === 'claude' ? '.claude' : '.opencode', 'commands', 'sai-explore.md');
    fs.mkdirSync(path.dirname(local), { recursive: true });
    fs.writeFileSync(local, '---\nmodel: custom-model\n---\nRetired body.\n');
    const stale = await run();
    assert.equal(stale.code, 1);
    assert.ok(stale.text.includes('sai-explore.md'));
    installers[harness](global, { projectPath: project });
    assert.equal((await run()).code, 0);
  });

  test(`${harness}: doctor reports a user-level tunable edit as drift and a reinstall restores it`, t => {
    const root = fixture(t);
    installers[harness](root);
    const file = path.join(root, 'agents', 'sai-3-green-worker.md');
    const original = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, original.replace(/^model:.*$/m, 'model: custom-model'));
    const harnessRoot = { kind: harness, id: harness, base: root };
    const recordFor = () => doctor.managedAssetRecords(harnessRoot, repo).find(record => record.name === 'sai-3-green-worker');
    const drifted = recordFor();
    assert.equal(drifted.severity, 'error');
    assert.match(drifted.recommendation, /Re-run the installer/);
    installers[harness](root);
    assert.equal(recordFor().severity, 'ok');
    assert.equal(fs.readFileSync(file, 'utf8'), original);
  });

  test(`${harness}: uninstall keeps user-root commands with tuning or customizations`, t => {
    const root = fixture(t);
    installInto(harness, root);
    // A project wrapper is never uninstalled; the user-global copy of the previous layout is the removable one.
    const userRoot = path.join(root, 'user');
    const command = harness === 'claude' ? path.join(userRoot, 'commands', 'sai-explore.md') : path.join(root, 'commands', 'sai-explore.md');
    if (harness === 'claude') {
      fs.mkdirSync(path.dirname(command), { recursive: true });
      // The copy is the wrapper rendered for this user root, the text the previous layout installed there.
      const rendered = uninstall.enumerateClaudeProjectOnlyLeftovers(userRoot).find(item => item.dest === command);
      fs.copyFileSync(rendered.src, command);
    }
    const pristine = fs.readFileSync(command, 'utf8');
    const entries = harness === 'claude' ? uninstall.enumerateClaudeProjectOnlyLeftovers(userRoot) : uninstall.enumerateOpencode(root);
    const entry = entries.find(item => item.dest === command);
    // Both destinations are user-level, even though new Claude wrappers are project-only.
    fs.writeFileSync(command, pristine.replace(/^model:.*$/m, 'model: custom-model'));
    assert.equal(uninstall.computePlanEntry(entry).action, 'keep-override');
    fs.writeFileSync(command, pristine);
    assert.equal(uninstall.computePlanEntry(entry).action, 'delete');
    fs.appendFileSync(command, '\nKeep my rule.\n');
    assert.equal(uninstall.computePlanEntry(entry).action, 'keep-override');
  });
}

test('opencode user-level commands migrate legacy separate variant fields to the repo copy', t => {
  const root = fixture(t);
  const pristineRoot = fixture(t);
  flow.installOpencode(pristineRoot);
  const pristine = retarget(fs.readFileSync(path.join(pristineRoot, 'commands', 'sai-explore.md'), 'utf8'), pristineRoot, root);
  flow.installOpencode(root);
  const file = path.join(root, 'commands', 'sai-explore.md');
  fs.writeFileSync(file, '---\nmodel: provider/custom\nvariant: high\n---\nOld body.\n');
  flow.installOpencode(root);
  // No marker in the installed file: the repo copy replaces it whole, so the legacy tuning is not carried over (E2, E6).
  assert.equal(fs.readFileSync(file, 'utf8'), pristine);
});

test('only a standalone customization marker starts a preserved section', () => {
  const { splitCustomizations, preserveCustomizations } = require('../bin/managed-customizations');
  assert.equal(splitCustomizations(`Text mentioning ${MARKER}\n`).hasMarker, false);
  const source = `New body.\n${MARKER}\n`;
  assert.equal(preserveCustomizations(source, 'Old unmarked body.'), source);
  assert.equal(preserveCustomizations(source, `Old body.\r\n${MARKER}`), `New body.\n${MARKER}`);
});
