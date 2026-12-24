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
    executableOnPath: () => true,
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
  test(`${harness}: cleanup deletes a recognized retired file, preserves an unrecognized copy, and is idempotent`, t => {
    const base = tempDir(t, 'sai-retire-owned-');
    const retirements = expandRetirementManifest(manifest, { harness, repoRoot, destinationRoot: roots(base) });
    const recognized = retirements.find(item => item.id === `retired-${harness}-retired-audit-sai-6-security`);
    const preserved = retirements.find(item => item.destinationPath.endsWith(path.join('commands', 'sai-pr.md')));
    write(recognized.destinationPath, fs.readFileSync(path.join(__dirname, 'fixtures', 'retired-audit-definitions', harness, 'commands', 'sai-6-security.md')));
    write(preserved.destinationPath, '---\nmodel: old-custom-model\n---\nUnknown edited historical contents.\n');
    const unrelated = path.join(base, 'agents', 'my-own-agent.md');
    write(unrelated, 'Unrelated user definition.');

    const notices = [];
    const results = flow.cleanupRetiredProjections(harness, roots(base), { notices });
    assert.equal(results.find(item => item.id === recognized.id).action, 'deleted');
    assert.equal(fs.existsSync(recognized.destinationPath), false);
    assert.equal(results.find(item => item.id === preserved.id).action, 'skipped');
    assert.equal(fs.existsSync(preserved.destinationPath), true, 'bytes that match no managed version are preserved');
    assert.ok(notices.some(line => line.includes(preserved.destinationPath) && /does not match a managed version/.test(line)));
    assert.equal(fs.readFileSync(unrelated, 'utf8'), 'Unrelated user definition.');

    const again = flow.cleanupRetiredProjections(harness, roots(base), { notices: [] });
    assert.equal(again.find(item => item.id === recognized.id).action, 'not-found');
    assert.equal(again.find(item => item.id === preserved.id).action, 'skipped');
  });
}

for (const harness of ['claude', 'opencode']) {
  test(`${harness}: the retired expert cards are removed when managed and preserved when edited`, t => {
    const base = tempDir(t, 'sai-retire-expert-cards-');
    const retirements = expandRetirementManifest(manifest, { harness, repoRoot, destinationRoot: roots(base) });
    const fixtures = {
      'retired-build-expert-review-checkpoint': 'expert-review-checkpoint.md',
      'retired-direct-build-expert-review': 'direct-build-expert-review.md',
    };
    const fixtureText = name => fs.readFileSync(path.join(__dirname, 'fixtures', 'retired-expert-cards', name), 'utf8');
    for (const [id, fixture] of Object.entries(fixtures)) {
      const retirement = retirements.find(item => item.id === id);
      write(retirement.destinationPath, fixtureText(fixture));
    }
    const managed = flow.cleanupRetiredProjections(harness, roots(base), { notices: [] });
    for (const id of Object.keys(fixtures)) {
      assert.equal(managed.find(item => item.id === id).action, 'deleted', id);
      assert.equal(fs.existsSync(retirements.find(item => item.id === id).destinationPath), false, id);
    }
    const edited = retirements.find(item => item.id === 'retired-build-expert-review-checkpoint');
    write(edited.destinationPath, `${fixtureText(fixtures[edited.id])}\nA local note.\n`);
    const notices = [];
    const kept = flow.cleanupRetiredProjections(harness, roots(base), { notices });
    assert.equal(kept.find(item => item.id === edited.id).action, 'skipped');
    assert.equal(fs.existsSync(edited.destinationPath), true, 'a locally edited copy is preserved');
    assert.ok(notices.some(line => line.includes(edited.destinationPath) && /does not match a managed version/.test(line)));
  });
}

test('retirement removes a file symlink itself, skips a directory destination, and deletes no linked content', t => {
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

test('a linked ancestor directory is traversed and a recognized retired file is deleted', t => {
  const root = tempDir(t, 'sai-retire-linked-ancestor-');
  const base = path.join(root, 'global');
  const shared = path.join(root, 'shared', 'agents');
  fs.mkdirSync(base);
  fs.mkdirSync(shared, { recursive: true });
  const retiredName = 'sai-6-security-worker.md';
  fs.copyFileSync(path.join(__dirname, 'fixtures', 'retired-audit-definitions', 'claude', 'agents', retiredName), path.join(shared, retiredName));
  try {
    fs.symlinkSync(shared, path.join(base, 'agents'), 'junction');
  } catch (error) {
    if (!['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) throw error;
    t.skip(`Symbolic links unavailable: ${error.code}`);
    return;
  }

  const notices = [];
  const results = flow.cleanupRetiredProjections('claude', roots(base), { notices });
  const destination = path.join(base, 'agents', retiredName);
  assert.equal(results.find(item => item.destinationPath === destination).action, 'deleted');
  assert.equal(fs.existsSync(path.join(shared, retiredName)), false);
  assert.deepEqual(notices, []);
});

test('a linked ancestor with unrecognized content is preserved and reported by doctor', async t => {
  const root = tempDir(t, 'sai-retire-linked-unrecognized-');
  const base = path.join(root, 'claude');
  const shared = path.join(root, 'shared-agents');
  fs.mkdirSync(base);
  fs.mkdirSync(shared, { recursive: true });
  try {
    fs.symlinkSync(shared, path.join(base, 'agents'), 'junction');
  } catch (error) {
    if (!['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) throw error;
    t.skip(`Symbolic links unavailable: ${error.code}`);
    return;
  }
  const project = openspecProject(root);
  flow.installClaude(base);
  const destination = path.join(shared, 'sai-6-security-worker.md');
  write(destination, 'user-owned retired copy through a linked ancestor\n');

  const notices = [];
  const retired = flow.cleanupRetiredProjections('claude', roots(base), { notices });
  const rule = 'retired-claude-retired-audit-sai-6-security-worker';
  assert.equal(retired.find(item => item.id === rule).action, 'skipped');
  assert.ok(notices.some(line => /does not match a managed version/.test(line)));
  const { code, report } = await runDoctor({ projectRoot: project, claudeBase: base, opencodeBase: path.join(root, 'not-installed') });
  assert.equal(code, 0);
  const warning = (report['[Claude Code]']['retired-file'] || [])
    .find(record => record.rule === rule);
  assert.ok(warning, 'doctor identifies the retired destination through the linked ancestor');
  assert.equal(warning.recognized, false);
  assert.match(warning.message, /unrecognized retired loader/);
  assert.equal(fs.readFileSync(destination, 'utf8'), 'user-owned retired copy through a linked ancestor\n');
});

test('doctor reports preserved project-local retired copies and handles directories at retired paths', async t => {
  const root = tempDir(t, 'sai-doctor-local-retired-');
  const projectRoot = openspecProject(root);
  const claudeBase = path.join(root, 'claude');
  const agents = path.join(claudeBase, 'agents');
  const directory = path.join(agents, 'sai-6-security-worker.md');
  fs.mkdirSync(directory, { recursive: true });
  const retirement = manifest.retirements.find(item => item.harnesses.includes('claude') && item.customizationsTo);
  const old = path.join(agents, retirement.destination.path);
  const fixture = fs.readFileSync(path.join(__dirname, 'fixtures', 'retired-managed-content', `${retirement.managedHashes[0]}.b64`), 'utf8');
  write(old, `${Buffer.from(fixture, 'base64').toString('utf8')}\nmy note\n`);
  const local = path.join(projectRoot, '.claude', 'agents', 'sai-6-security-worker.md');
  write(local, 'edited project agent\n');

  const { report } = await runDoctor({ projectRoot, claudeBase, opencodeBase: path.join(root, 'not-installed') });
  const warnings = report['[Claude Code]']['retired-file'];
  assert.match(warnings.find(record => record.path === directory).message, /non-regular/);
  const pending = warnings.find(record => record.path === old);
  assert.equal(pending.recognized, true);
  assert.match(pending.recommendation, /preserves this file until it can carry/);
  assert.equal(warnings.find(record => record.path === local).recognized, false);
  assert.equal(fs.readFileSync(local, 'utf8'), 'edited project agent\n');
});

test('a destination link under a linked ancestor is unlinked without touching its target', t => {
  const root = tempDir(t, 'sai-retire-linked-destination-link-');
  const base = path.join(root, 'global');
  const shared = path.join(root, 'shared-agents');
  const target = path.join(root, 'user-notes.md');
  fs.mkdirSync(base);
  fs.mkdirSync(shared, { recursive: true });
  fs.writeFileSync(target, 'User text outside the installation.\n');
  try {
    fs.symlinkSync(shared, path.join(base, 'agents'), 'junction');
    fs.symlinkSync(target, path.join(shared, 'sai-6-security-worker.md'), 'file');
  } catch (error) {
    if (!['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) throw error;
    t.skip(`Symbolic links unavailable: ${error.code}`);
    return;
  }

  const notices = [];
  const results = flow.cleanupRetiredProjections('claude', roots(base), { notices });
  const destination = path.join(base, 'agents', 'sai-6-security-worker.md');
  assert.equal(results.find(item => item.destinationPath === destination).action, 'deleted');
  assert.throws(() => fs.lstatSync(destination), { code: 'ENOENT' });
  assert.equal(fs.readFileSync(target, 'utf8'), 'User text outside the installation.\n');
  assert.deepEqual(notices, []);
});

test('a broken linked ancestor is skipped with a notice and removes nothing', t => {
  const root = tempDir(t, 'sai-retire-broken-ancestor-');
  const base = path.join(root, 'global');
  fs.mkdirSync(base);
  try {
    fs.symlinkSync(path.join(root, 'missing-agents'), path.join(base, 'agents'), 'junction');
  } catch (error) {
    if (!['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) throw error;
    t.skip(`Symbolic links unavailable: ${error.code}`);
    return;
  }

  const notices = [];
  const results = flow.cleanupRetiredProjections('claude', roots(base), { notices });
  const agentResults = results.filter(item => item.destinationPath.startsWith(path.join(base, 'agents') + path.sep));
  assert.ok(agentResults.length > 0);
  assert.ok(agentResults.every(item => item.action === 'skipped'));
  assert.ok(notices.some(line => line.includes(path.join(base, 'agents')) && /unusable linked directory/.test(line)));
});

test('a broken global root link is not mistaken for an absent root', t => {
  const root = tempDir(t, 'sai-retire-broken-root-');
  const base = path.join(root, 'global');
  try {
    fs.symlinkSync(path.join(root, 'missing'), base, 'junction');
  } catch (error) {
    if (!['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) throw error;
    t.skip(`Symbolic links unavailable: ${error.code}`);
    return;
  }
  const notices = [];
  const results = flow.cleanupRetiredProjections('claude', roots(base), { notices });
  assert.ok(results.length > 0 && results.every(item => item.action === 'skipped'));
  assert.ok(notices.some(line => line.includes(`${base} is an unusable linked directory (ENOENT)`)));
});

test('a linked ancestor with a stat-able but unreachable target is named in the notice', t => {
  const root = tempDir(t, 'sai-retire-unreachable-ancestor-');
  const base = path.join(root, 'global');
  const shared = path.join(root, 'shared');
  const linked = path.join(base, 'agents');
  fs.mkdirSync(base);
  fs.mkdirSync(shared);
  try {
    fs.symlinkSync(shared, linked, 'junction');
  } catch (error) {
    if (!['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) throw error;
    t.skip(`Symbolic links unavailable: ${error.code}`);
    return;
  }
  const access = fs.accessSync;
  t.mock.method(fs, 'accessSync', (file, mode) => {
    if (file === linked && mode === fs.constants.X_OK) throw Object.assign(new Error('Permission denied'), { code: 'EACCES' });
    return access(file, mode);
  });
  const notices = [];
  const results = flow.cleanupRetiredProjections('claude', roots(base), { notices });
  const agentResults = results.filter(item => item.destinationPath.startsWith(linked + path.sep));
  assert.ok(agentResults.length > 0 && agentResults.every(item => item.action === 'skipped'));
  assert.ok(notices.some(line => line.includes(`${linked} is an unusable linked directory (EACCES)`)));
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
  test(`${harness}: an upgrade over a legacy tree deletes recognized retired copies, preserves unrecognized ones, keeps user files, and migrates no tunables`, async t => {
    t.mock.method(console, 'warn', () => {});
    const root = tempDir(t, `sai-upgrade-${harness}-`);
    const base = path.join(root, 'global');
    const project = openspecProject(root);
    const retirements = expandRetirementManifest(manifest, { harness, repoRoot, destinationRoot: roots(base) });
    assert.ok(retirements.length > 0, 'the manifest declares retirements for this harness');
    // Every declared retired path is planted. Bytes that match no managed
    // version are preserved; the audit definitions have a managed fixture and
    // are deleted.
    for (const retirement of retirements) write(retirement.destinationPath, '---\nmodel: never-migrate-this\n---\nOld custom body.\n');
    const fixtureFor = (relative) => path.join(__dirname, 'fixtures', 'retired-audit-definitions', harness, relative);
    const recognizedIds = new Set([`retired-${harness}-retired-audit-sai-6-security`, `retired-${harness}-retired-audit-sai-6-security-worker`]);
    for (const retirement of retirements.filter(item => recognizedIds.has(item.id))) {
      fs.writeFileSync(retirement.destinationPath, fs.readFileSync(fixtureFor(path.relative(base, retirement.destinationPath))));
    }
    const unrelated = path.join(base, 'agents', 'my-own-agent.md');
    write(unrelated, 'Unrelated user definition.');
    const localLegacy = path.join(project, harness === 'claude' ? '.claude' : '.opencode', 'agents', 'sai-6-security-worker.md');
    write(localLegacy, fs.readFileSync(fixtureFor(path.join('agents', 'sai-6-security-worker.md'))));

    INSTALL[harness](base, { projectPath: project });

    for (const retirement of retirements) {
      if (recognizedIds.has(retirement.id)) assert.equal(fs.existsSync(retirement.destinationPath), false, retirement.id);
      else assert.equal(fs.existsSync(retirement.destinationPath), true, `${retirement.id} matches no managed version and is preserved`);
    }
    assert.equal(fs.existsSync(localLegacy), false, 'a recognized project-local retired agent is removed');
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
      const retiredCommands = new Set(retirements.map(item => item.destinationPath));
      const leftovers = fs.existsSync(userCommands) ? fs.readdirSync(userCommands).map(name => path.join(userCommands, name)) : [];
      assert.ok(leftovers.every(file => retiredCommands.has(file)),
        'Claude Code commands are project-only; only preserved retired files remain in the user root');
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
    const retiredWarnings = section['retired-file'] || [];
    assert.equal(retiredWarnings.length, retirements.length - recognizedIds.size, 'doctor reports each preserved retired copy');
    assert.ok(retiredWarnings.every(record => record.recognized === false));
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
    assert.match(warning.recommendation, /installer preserves/i);
    assert.equal(fs.readFileSync(destination, 'utf8'), 'user-owned retired copy\n');
    assert.equal((section.unexpected || []).some(record => record.path === destination), false);
    const human = await runDoctor({ projectRoot, claudeBase, opencodeBase, json: false });
    assert.equal(human.code, 0);
    assert.match(human.text, /installer preserves/i);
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

for (const harness of ['claude', 'opencode']) {
  test(`${harness}: the renamed report tool retires the installed transfer.js copy`, t => {
    const base = tempDir(t, 'sai-retire-transfer-tool-');
    const all = { ...roots(base), root: path.join(base, 'root'), config: path.join(base, 'config') };
    const installed = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot: all })
      .map(entry => path.relative(base, entry.destinationPath).split(path.sep).join('/'));
    assert.ok(installed.includes('sai/tools/subagent-reports.js'), 'the renamed tool is installed');
    assert.ok(!installed.includes('sai/tools/transfer.js'), 'the old name is no longer installed');
    const retirement = expandRetirementManifest(manifest, { harness, repoRoot, destinationRoot: roots(base) })
      .find(item => item.id === 'retired-transfer-tool');
    assert.ok(retirement, 'the old copy is declared retired');
    assert.equal(path.relative(base, retirement.destinationPath).split(path.sep).join('/'), 'sai/tools/transfer.js');
    // The last shipped copy is recognized as managed and removed; an edited copy is kept.
    const { execFileSync } = require('node:child_process');
    let shipped = null;
    try {
      shipped = execFileSync('git', ['log', '-1', '--format=%H', '--', 'sai/tools/transfer.js'], { cwd: repoRoot, encoding: 'utf8' }).trim();
    } catch { /* no git history: the declaration checks above still hold */ }
    if (!shipped) return;
    // Before the rename commit the last commit still holds the file; after it, its parent does.
    let bytes;
    try {
      bytes = execFileSync('git', ['show', `${shipped}:sai/tools/transfer.js`], { cwd: repoRoot, stdio: ['ignore', 'pipe', 'ignore'] });
    } catch {
      bytes = execFileSync('git', ['show', `${shipped}^:sai/tools/transfer.js`], { cwd: repoRoot });
    }
    write(retirement.destinationPath, bytes);
    const managed = flow.cleanupRetiredProjections(harness, roots(base), { notices: [] });
    assert.equal(managed.find(item => item.id === 'retired-transfer-tool').action, 'deleted');
    assert.equal(fs.existsSync(retirement.destinationPath), false);
    write(retirement.destinationPath, 'edited by the user');
    const kept = flow.cleanupRetiredProjections(harness, roots(base), { notices: [] });
    assert.equal(kept.find(item => item.id === 'retired-transfer-tool').action, 'skipped');
  });
}
