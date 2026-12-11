'use strict';

// Upgrade, retirement, and doctor inventory, consolidated. The retirement declarations of
// the manifest are checked as data; one full install per harness proves an upgrade over a
// legacy tree, and one shared Claude Code install proves the doctor inventory findings.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PassThrough } = require('node:stream');

const flow = require('../bin/install-flow');
const uninstall = require('../bin/uninstall-flow');
const { main: doctor } = require('../bin/doctor.js');
const { loadInstallManifest, expandInstallManifest, expandRetirementManifest, validateManifest } = require('../bin/install-manifest');

const repoRoot = path.join(__dirname, '..');
const manifest = loadInstallManifest(repoRoot);
const INSTALL = { claude: flow.installClaude, opencode: flow.installOpencode };

function tempDir(t, prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function roots(base) {
  return { base, ...Object.fromEntries(['commands', 'agents', 'skills', 'sai'].map(name => [name, path.join(base, name)])) };
}

function openspecProject(root) {
  const project = path.join(root, 'project');
  fs.mkdirSync(path.join(project, 'openspec'), { recursive: true });
  fs.writeFileSync(path.join(project, 'openspec', 'config.yaml'), 'schema: sai-workflow\n');
  return project;
}

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

async function runDoctor({ projectRoot, claudeBase, opencodeBase, json = true }) {
  const out = new PassThrough();
  const chunks = [];
  out.on('data', chunk => chunks.push(chunk));
  const code = await doctor({
    argv: json ? ['--json'] : [],
    projectRoot,
    claudeBase,
    opencodeBase,
    execOpenspec: () => ({ status: 0, stdout: '1.4.1\n', stderr: '', error: null }),
    execOpencode: () => ({ status: 0, stdout: '2.2.5\n', stderr: '', error: null }),
    out,
  });
  const text = Buffer.concat(chunks).toString();
  return { code, text, report: json ? JSON.parse(text) : null };
}

const SECTION = { claude: '[Claude Code]', opencode: '[Opencode]' };

// --- Retirement declarations, checked as data -------------------------------------------

test('retirement declarations must name exact relative files inside a harness root', () => {
  for (const invalid of ['../outside.md', '/outside.md', 'C:\\outside.md', 'agents/*.md', '', 'folder/../outside.md']) {
    const copy = structuredClone(manifest);
    copy.retirements[0].destination.path = invalid;
    assert.throws(() => validateManifest(copy), /relative|exact|path/i, invalid);
  }
});

test('no retired path collides with an active projection on either harness', () => {
  for (const harness of ['claude', 'opencode']) {
    const base = path.join(os.tmpdir(), `sai-retirement-inventory-${harness}`);
    const destinationRoot = { ...roots(base), config: base, root: base };
    const active = new Set(expandInstallManifest(manifest, { harness, repoRoot, destinationRoot }).map(item => item.destinationPath));
    for (const item of expandRetirementManifest(manifest, { harness, repoRoot, destinationRoot })) {
      assert.equal(active.has(item.destinationPath), false, item.id);
    }
  }
});

for (const harness of ['claude', 'opencode']) {
  test(`${harness}: cleanup removes every declared retired file regardless of contents and is idempotent`, t => {
    const base = tempDir(t, 'sai-retire-owned-');
    const retirements = expandRetirementManifest(manifest, { harness, repoRoot, destinationRoot: roots(base) });
    for (const retirement of retirements) write(retirement.destinationPath, '---\nmodel: old-custom-model\n---\nUnknown edited historical contents.\n');
    const unrelated = path.join(base, 'agents', 'my-own-agent.md');
    write(unrelated, 'Unrelated user definition.');
    const results = flow.cleanupRetiredProjections(harness, roots(base));
    assert.equal(results.length, retirements.length);
    assert.ok(results.every(item => item.action === 'deleted'));
    for (const retirement of retirements) assert.equal(fs.existsSync(retirement.destinationPath), false, retirement.id);
    assert.equal(fs.readFileSync(unrelated, 'utf8'), 'Unrelated user definition.');
    assert.ok(flow.cleanupRetiredProjections(harness, roots(base)).every(item => item.action === 'not-found'));
  });
}

test('retirement removes a file symlink itself, never follows directory links or recursively removes directories', t => {
  const root = tempDir(t, 'sai-retire-links-');
  const base = path.join(root, 'global');
  const outside = path.join(root, 'outside');
  fs.mkdirSync(path.join(base, 'sai', 'commands'), { recursive: true });
  fs.mkdirSync(outside);
  const target = path.join(outside, 'instructions.md');
  fs.writeFileSync(target, 'Outside the install root.');
  const link = path.join(base, 'sai', 'commands', 'review');
  const oldAgent = path.join(base, 'agents', 'sai-review-fix-worker.md');
  fs.mkdirSync(path.dirname(oldAgent), { recursive: true });
  try {
    fs.symlinkSync(outside, link, 'junction');
    fs.symlinkSync(target, oldAgent, 'file');
  } catch (error) {
    if (!['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) throw error;
    t.skip(`Symbolic links unavailable: ${error.code}`);
    return;
  }
  const directory = path.join(base, 'sai', 'commands', 'explore', 'command-bootstrap.md');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'keep.txt'), 'Not a retired file.');
  const results = flow.cleanupRetiredProjections('claude', roots(base), { notices: [] });
  assert.equal(fs.existsSync(oldAgent), false);
  assert.equal(fs.readFileSync(target, 'utf8'), 'Outside the install root.');
  assert.equal(fs.readFileSync(path.join(directory, 'keep.txt'), 'utf8'), 'Not a retired file.');
  assert.ok(results.some(item => item.destinationPath === directory && item.action === 'skipped'));
});

test('a linked project harness root is skipped before retirement or refresh', t => {
  const root = tempDir(t, 'sai-retire-linked-project-');
  const project = path.join(root, 'project');
  const shared = path.join(root, 'shared-opencode');
  const oldAgent = path.join(shared, 'agents', 'sai-review-fix-worker.md');
  write(oldAgent, 'Shared with other projects.');
  fs.mkdirSync(project);
  try {
    fs.symlinkSync(shared, path.join(project, '.opencode'), 'junction');
  } catch (error) {
    if (!['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) throw error;
    t.skip(`Symbolic links unavailable: ${error.code}`);
    return;
  }
  const notices = [];
  flow.refreshProjectOverrides('opencode', project, { notices });
  assert.equal(fs.readFileSync(oldAgent, 'utf8'), 'Shared with other projects.');
  assert.equal(notices.length, 1);
  assert.match(notices[0], /Skipped project-local definitions/);
});

test('guarded uninstall recognizes definitions installed by earlier releases, ignoring only tunables', t => {
  const cases = [
    ...['explore', 'executor', 'budget'].map(name => ({
      harness: 'opencode',
      find: entries => entries.find(item => item.ruleId === `retired-opencode-generic-${name}`),
      fixture: path.join(__dirname, 'fixtures', 'retired-opencode-agents', `${name}.md`),
    })),
    ...['claude', 'opencode'].flatMap(harness => ['commands/sai-6-security.md', 'agents/sai-6-security-worker.md'].map(relative => ({
      harness,
      find: (entries, base) => entries.find(item => item.assetType === 'retired-managed-file' && item.dest === path.join(base, relative)),
      fixture: path.join(__dirname, 'fixtures', 'retired-audit-definitions', harness, relative),
    }))),
  ];
  for (const { harness, find, fixture } of cases) {
    const base = tempDir(t, 'sai-retire-uninstall-');
    const entry = find((harness === 'claude' ? uninstall.enumerateClaude : uninstall.enumerateOpencode)(base), base);
    const installed = fs.readFileSync(fixture, 'utf8');
    write(entry.dest, installed);
    assert.equal(uninstall.computePlanEntry(entry).action, 'delete', `${fixture} as installed`);
    write(entry.dest, installed.replace(/^model:.*$/m, 'model: my/custom-model').replace(/^variant:.*\n/m, ''));
    assert.equal(uninstall.computePlanEntry(entry).action, 'delete', `${fixture} with custom tunables`);
    write(entry.dest, `${installed}\nMy own instructions.\n`);
    assert.equal(uninstall.computePlanEntry(entry).action, 'keep-override', `${fixture} with an edited body`);
  }
});

// --- Upgrade over a legacy tree: one full install per harness ----------------------------

for (const harness of ['claude', 'opencode']) {
  test(`${harness}: an upgrade over a legacy tree removes every retired copy, keeps user files, migrates no tunables, and leaves doctor clean`, async t => {
    t.mock.method(console, 'warn', () => {});
    const root = tempDir(t, `sai-upgrade-${harness}-`);
    const base = path.join(root, 'global');
    const project = openspecProject(root);
    const retirements = expandRetirementManifest(manifest, { harness, repoRoot, destinationRoot: roots(base) });
    assert.ok(retirements.length > 0, 'the manifest declares retirements for this harness');
    for (const retirement of retirements) write(retirement.destinationPath, '---\nmodel: never-migrate-this\n---\nOld custom body.\n');
    const unrelated = path.join(base, 'agents', 'my-own-agent.md');
    write(unrelated, 'Unrelated user definition.');
    const localLegacy = path.join(project, harness === 'claude' ? '.claude' : '.opencode', 'agents', 'sai-review-fix-worker.md');
    write(localLegacy, '---\nmodel: never-migrate-this\n---\nOld custom body.');

    INSTALL[harness](base, { projectPath: project });

    for (const retirement of retirements) assert.equal(fs.existsSync(retirement.destinationPath), false, retirement.id);
    assert.equal(fs.existsSync(localLegacy), false, 'project-local retired agents are removed');
    // Every active projection of the manifest lands: global ones under the base, and on
    // Claude Code the project-only command wrappers under the project, never the base.
    const active = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot: { ...roots(base), config: base, root: base } });
    for (const projection of active.filter(item => item.scope !== 'project')) {
      assert.ok(fs.existsSync(projection.destinationPath), `${projection.id || projection.destinationPath} is installed`);
    }
    if (harness === 'claude') {
      const local = path.join(project, '.claude');
      const projectOnly = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot: { ...roots(local), config: local, root: local }, projectScope: true })
        .filter(item => item.scope === 'project');
      assert.ok(projectOnly.length > 0);
      for (const projection of projectOnly) assert.ok(fs.existsSync(projection.destinationPath), `${projection.destinationPath} is installed in the project`);
      const userCommands = path.join(base, 'commands');
      assert.deepEqual(fs.existsSync(userCommands) ? fs.readdirSync(userCommands).filter(name => name.endsWith('.md')) : [], [],
        'Claude Code commands are project-only');
    }
    assert.equal(fs.readFileSync(unrelated, 'utf8'), 'Unrelated user definition.');
    const security = fs.readFileSync(path.join(base, 'agents', 'sai-5-security-worker.md'), 'utf8');
    assert.ok(!security.includes('never-migrate-this'), 'a renamed agent receives shipped defaults, not retired tunables');

    const missing = path.join(root, 'not-installed');
    const { code, report } = await runDoctor({
      projectRoot: project,
      claudeBase: harness === 'claude' ? base : missing,
      opencodeBase: harness === 'opencode' ? base : missing,
    });
    assert.equal(code, 0);
    const section = report[SECTION[harness]];
    assert.ok(section.files.length > 0);
    for (const record of section.files) assert.equal(record.severity, 'ok', record.name || record.path);
    assert.deepEqual(section['retired-file'] || [], []);
  });
}

// --- Doctor inventory findings on one shared Claude Code install -------------------------

test('doctor inventory: a retired copy warns without change, an extra file is unexpected, a missing file is an error', async t => {
  const root = tempDir(t, 'sai-doctor-inventory-');
  const claudeBase = path.join(root, 'claude');
  const projectRoot = openspecProject(root);
  const opencodeBase = path.join(root, 'not-installed');
  flow.installClaude(claudeBase);

  await t.test('a clean install reports both harnesses and no finding', async () => {
    const { code, report } = await runDoctor({ projectRoot, claudeBase, opencodeBase });
    assert.equal(code, 0);
    assert.equal(report['[Opencode]'].notInstalled, true);
    assert.ok(report['[Claude Code]'].files.every(record => record.severity === 'ok'));
  });

  await t.test('an unrecognized retired copy is a retirement warning, unchanged, and neither missing nor unexpected', async () => {
    const destination = path.join(claudeBase, 'sai', 'commands', 'sai-2-design-inline.md');
    write(destination, 'user-owned retired copy\n');
    const { code, report } = await runDoctor({ projectRoot, claudeBase, opencodeBase });
    assert.equal(code, 0);
    const section = report['[Claude Code]'];
    const warning = (section['retired-file'] || []).find(record => record.destination === destination || record.path === destination);
    assert.ok(warning, 'doctor identifies the retired destination');
    assert.equal(warning.severity, 'warn');
    assert.equal(warning.recognized, false);
    assert.match(warning.recommendation, /installer.*delete/i);
    assert.equal(fs.readFileSync(destination, 'utf8'), 'user-owned retired copy\n');
    assert.equal((section.unexpected || []).some(record => record.path === destination), false);
    const human = await runDoctor({ projectRoot, claudeBase, opencodeBase, json: false });
    assert.equal(human.code, 0);
    assert.match(human.text, /installer.*delete/i);
    fs.rmSync(destination);
  });

  await t.test('an extra .md file is an unexpected warning', async () => {
    const extra = path.join(claudeBase, 'commands', 'extra-user-file.md');
    write(extra, '# User-added file\n');
    const { code, report } = await runDoctor({ projectRoot, claudeBase, opencodeBase });
    assert.equal(code, 0);
    assert.ok(report['[Claude Code]'].unexpected.some(record => record.severity === 'warn' && `${record.name || ''}${record.path || ''}`.includes('extra-user-file')));
    fs.rmSync(extra);
  });

  await t.test('a missing expected file is an error and exits 1', async () => {
    fs.unlinkSync(path.join(claudeBase, 'sai', 'commands', 'implement', 'coordinator.md'));
    const { code, report } = await runDoctor({ projectRoot, claudeBase, opencodeBase });
    assert.equal(code, 1);
    const error = report['[Claude Code]'].files.find(record => record.severity === 'error');
    assert.ok(error && `${error.name || ''}${error.path || ''}`.includes('coordinator.md'));
  });
});
