#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const childProcess = require('child_process');
const https = require('https');

const flow = require('./install-flow');
const uninstall = require('./uninstall-flow');
const { resolveGlobalRoot } = require('../skills/universal/fetch/harness-root');
const { loadInstallManifest, expandInstallManifest } = require('./install-manifest');
const { recognizedRetirement } = require('./retirement-identity');
const { splitCustomizations } = require('./managed-customizations');
const { resolveOpencode, isOnPath, SHIM_UNRESOLVED } = require('../sai/tools/opencode-launcher');
const {
  CODEGRAPH_MIN_VERSION,
  OPENSPEC_MIN_VERSION,
  OPENCODE_MIN_VERSION,
  readVersion,
  compareVersions,
} = require('./cli-versions');

const REPO_ROOT_DEFAULT = path.join(__dirname, '..');

const FETCH_ORDER = {
  claude:   (root, base, sub) => [path.join(root, '.claude', sub), path.join(base, sub)],
  opencode: (root, base, sub) => [path.join(root, '.opencode', sub), path.join(base, sub)],
};

const SKILL_BASES = {
  claude:   (root, base) => [path.join(root, '.claude', 'skills'), path.join(base, 'skills')],
  opencode: (root, base) => [path.join(root, '.opencode', 'skills'), path.join(base, 'skills')],
};

function parseFetchRefs(text) {
  const refs = [];
  const re = /(?<![A-Za-z0-9_])(?:Also fetch|Fetch|fetch)\??\s+`?@([^\s`)]+)/g;
  let m;
  while ((m = re.exec(text)) !== null) refs.push(m[1].replace(/[.,;:]+$/, ''));
  return refs;
}

function resolveFetchRefs(section, wrapperPath, kind, { projectRoot, globalBase, skillsBase }) {
  const records = [];
  let text;
  try { text = fs.readFileSync(wrapperPath, 'utf8'); } catch { return records; }
  for (const ref of parseFetchRefs(text)) {
    if (ref.startsWith('~')) continue;
    const skillMatch = ref.match(/^skills\/([^/]+)\/SKILL\.md$/);
    if (skillMatch) {
      const name = skillMatch[1];
      const bases = SKILL_BASES[kind](projectRoot, skillsBase);
      const found = bases.some(b => fs.existsSync(path.join(b, name, 'SKILL.md')));
      if (!found) {
        records.push({ section, name: 'fetch-skill', severity: 'error', message: `skill not installed: ${name} (in ${shorten(wrapperPath)})`, recommendation: 'Re-run the installer to restore the skill' });
      }
      continue;
    }
    const candidates = FETCH_ORDER[kind](projectRoot, globalBase, ref);
    if (!candidates.some(c => fs.existsSync(c))) {
      records.push({ section, name: 'fetch-ref', severity: 'error', message: `dangling Fetch @${ref} in ${shorten(wrapperPath)}`, recommendation: 'Re-run the installer to restore the referenced file' });
    }
  }
  return records;
}

// The installed project-local wrappers of a Claude Code project: its commands live only in projects, so the checks
// that read the user-global entries also read these. A wrapper that is missing is reported by the wrapper check.
function projectWrapperEntries(harness, wrapperRoot) {
  if (harness.kind !== 'claude' || wrapperRoot === null) return [];
  // Rendered against the user-global root, as the installer and setup render them: the generated permission rules
  // name that root, so a project-root rendering would differ from the installed bytes.
  return flow.projectOverrideProjections('claude', wrapperRoot, undefined, harness.base)
    .filter(projection => projection.scope === 'project' && fs.existsSync(projection.destinationPath))
    .map(projection => ({
      src: projection.sourcePath,
      dest: projection.destinationPath,
      sourceText: projection.sourceText,
      tunableKeys: flow.CLAUDE_TUNABLE_KEYS,
      strategy: projection.strategy,
      ruleId: projection.id,
    }));
}

// `projectWrappers` lists the project-local command files of a harness whose commands live only in projects.
function fetchResolutionRecords(harness, expectedEntries, { projectRoot, projectWrappers = [] }) {
  const section = `[${harness.id}]`;
  const globalBase = harness.base;
  const skillsBase = harness.base;
  const wrappers = expectedEntries
    .filter(e => e.src !== e.dest && e.dest.endsWith('.md') && !e.src.includes(`${path.sep}sai${path.sep}`) && !e.src.includes(`${path.sep}skills${path.sep}`) && !e.src.includes(`${path.sep}agents${path.sep}`))
    .filter(e => fs.existsSync(e.dest))
    .map(e => e.dest);
  const records = [];
  for (const dest of [...wrappers, ...projectWrappers.filter(file => fs.existsSync(file))]) {
    records.push(...resolveFetchRefs(section, dest, harness.kind, { projectRoot, globalBase, skillsBase }));
  }
  return records;
}

function shorten(p) {
  const home = os.homedir();
  return p.startsWith(home) ? '~' + p.slice(home.length) : p;
}

function defaultExecOpenspec(args) {
  if (process.platform === 'win32') {
    return childProcess.spawnSync(['openspec', ...args].join(' '), { encoding: 'utf8', shell: true });
  }
  return childProcess.spawnSync('openspec', args, { encoding: 'utf8' });
}

function checkProjectHealth({ projectRoot, execOpenspec }) {
  const section = '[Project health]';
  const records = [];

  let onPath = false;
  try {
    const r = execOpenspec(['--version']);
    onPath = !!r && !r.error && r.status === 0;
  } catch { onPath = false; }
  records.push(onPath
    ? { section, name: 'openspec binary', id: 'openspec binary', severity: 'ok', message: 'openspec is on PATH' }
    : { section, name: 'openspec binary', id: 'openspec binary', severity: 'error', message: 'openspec CLI not found on PATH', recommendation: 'Install it: https://github.com/Fission-AI/OpenSpec' });

  const hasDir = fs.existsSync(path.join(projectRoot, 'openspec'));
  records.push(hasDir
    ? { section, name: 'openspec directory', id: 'openspec directory', severity: 'ok', message: 'openspec/ exists' }
    : { section, name: 'openspec directory', id: 'openspec directory', severity: 'error', message: 'openspec/ not found at project root', recommendation: 'Run: openspec init' });

  let schemaOk = false;
  const cfgPath = path.join(projectRoot, 'openspec', 'config.yaml');
  if (fs.existsSync(cfgPath)) {
    schemaOk = /^schema:\s*sai-workflow\s*$/m.test(fs.readFileSync(cfgPath, 'utf8'));
  }
  records.push(schemaOk
    ? { section, name: 'workflow schema', id: 'workflow schema', severity: 'ok', message: 'schema: sai-workflow declared' }
    : { section, name: 'workflow schema', id: 'workflow schema', severity: 'error', message: 'openspec/config.yaml missing schema: sai-workflow', recommendation: 'Add `schema: sai-workflow` to openspec/config.yaml' });

  return records;
}

function aggregateExit(records) {
  return records.some(r => r.severity === 'error') ? 1 : 0;
}

function groupSections(records) {
  const order = [];
  const map = new Map();
  for (const r of records) {
    if (!map.has(r.section)) { map.set(r.section, []); order.push(r.section); }
    map.get(r.section).push(r);
  }
  return order.map(section => ({ section, records: map.get(section) }));
}

function objectify(sections) {
  const obj = {};
  for (const { section, records } of sections) {
    obj[section] = records;
  }
  return obj;
}

function renderHuman(sections) {
  const glyph = { ok: '✓', warn: '!', error: '✗' };
  const lines = [];
  for (const { section, records } of sections) {
    lines.push('');
    lines.push(section);
    for (const r of records) {
      lines.push(`  ${glyph[r.severity] || '?'} ${r.name}: ${r.message}`);
      if (r.recommendation && r.severity !== 'ok') lines.push(`      → ${r.recommendation}`);
    }
  }
  return lines.join('\n');
}

function detectHarnesses({ claudeBase, opencodeBase }) {
  return [
    { id: 'Claude Code', base: claudeBase, kind: 'claude', binary: 'claude',
      entries: () => uninstall.enumerateClaude(claudeBase) },
    { id: 'Opencode', base: opencodeBase, kind: 'opencode', binary: 'opencode',
      entries: () => uninstall.enumerateOpencode(opencodeBase) },
  ];
}

function retiredFileRecords(section, entries) {
  const customizationsTo = new Map(loadInstallManifest(REPO_ROOT_DEFAULT).retirements
    .map(retirement => [retirement.id, retirement.customizationsTo]));
  const records = [];
  for (const entry of entries) {
    if (entry.assetType !== 'retired-managed-file') continue;
    const file = shorten(entry.dest);
    const record = (message, recommendation, recognized = false) => ({
      section, name: 'retired-file', severity: 'warn', message: `${message}: ${file}`,
      path: file, rule: entry.ruleId, recognized, recommendation,
    });
    let bytes;
    try {
      const stat = fs.lstatSync(entry.dest);
      if (stat.isSymbolicLink()) {
        records.push(record('retired symbolic link', 'Re-run the installer to unlink this entry without changing its target'));
        continue;
      }
      if (!stat.isFile()) {
        records.push(record('non-regular retired destination', 'The installer skips this entry; review it manually'));
        continue;
      }
      bytes = fs.readFileSync(entry.dest);
    } catch (error) {
      if (error.code !== 'ENOENT') {
        records.push(record(`unreadable retired destination (${error.code || error.message})`, 'The installer skips an unreadable entry; review this path manually'));
      }
      continue;
    }
    const successor = customizationsTo.get(entry.ruleId);
    const recognized = recognizedRetirement(bytes, { ...entry, customizationsTo: successor });
    const needsCarry = recognized && successor && splitCustomizations(bytes.toString('utf8')).suffix.trim() !== '';
    records.push(record(
      `${recognized ? 'recognized' : 'unrecognized'} retired loader`,
      needsCarry
        ? `Review the successor ${successor} before retrying installation; the installer preserves this file until it can carry the customization text`
        : recognized
          ? 'Re-run the installer to delete this declared retired file; old settings and custom text are not migrated'
          : 'The installer preserves this retired file because it matches no managed version; review it and remove it manually when it is obsolete',
      recognized,
    ));
  }
  return records;
}

function projectRetiredFileRecords(harness, projectRoot) {
  if (!projectRoot) return [];
  const base = path.resolve(projectRoot, harness.kind === 'claude' ? '.claude' : '.opencode');
  try {
    if (!fs.lstatSync(base).isDirectory() || fs.realpathSync(base) === fs.realpathSync(harness.base)) return [];
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const destinationRoot = Object.fromEntries(['commands', 'sai', 'skills', 'agents'].map(name => [name, path.join(base, name)]));
  const entries = uninstall.enumerateRetiredFiles(loadInstallManifest(REPO_ROOT_DEFAULT), {
    harness: harness.kind, repoRoot: REPO_ROOT_DEFAULT, destinationRoot: { ...destinationRoot, config: base, root: base }, editorBase: base,
  });
  return retiredFileRecords(`[${harness.id}]`, entries);
}

// Claude Code commands live only in project roots: a copy left in the user-global root shadows every project wrapper.
function projectOnlyLeftoverRecords(harness) {
  const section = `[${harness.id}]`;
  const leftovers = uninstall.enumerateClaudeProjectOnlyLeftovers(harness.base)
    .map(entry => entry.dest)
    .filter(dest => fs.existsSync(dest));
  if (leftovers.length === 0) return [];
  return [{
    section, name: 'user-root commands', severity: 'error',
    message: `${leftovers.length} Claude Code command(s) left in the user-global root shadow the project wrappers: ${leftovers.map(shorten).join(', ')}`,
    path: leftovers.map(shorten).join(', '),
    recommendation: 'Re-run the installer to retire these user-root commands; setup <dir> creates the project wrappers',
  }];
}

function inventoryHarness(harness, roots) {
  const section = `[${harness.id}]`;
  const expectedEntries = roots.entries;
  const projectRoot = roots.projectRoot;
  const records = [];
  const projectOnlyLeftovers = harness.kind === 'claude'
    ? uninstall.enumerateClaudeProjectOnlyLeftovers(harness.base).map(entry => entry.dest)
    : [];
  const expected = expectedEntries.filter(e => e.src !== e.dest && e.assetType !== 'retired-managed-file');
  const expectedDests = new Set(expectedEntries.map(e => e.dest));

  const fatalMissing = expected.filter(e => !fs.existsSync(e.dest) && e.strategy !== 'copy-if-absent').map(e => ({ path: shorten(e.dest), ruleId: e.ruleId }));
  const softMissing = expected.filter(e => !fs.existsSync(e.dest) && e.strategy === 'copy-if-absent').map(e => ({ path: shorten(e.dest), ruleId: e.ruleId }));
  records.push(fatalMissing.length === 0
    ? { section, name: 'files', severity: 'ok', message: `${expected.length} expected files present` }
    : { section, name: 'files', severity: 'error', message: `${fatalMissing.length} expected file(s) missing: ${fatalMissing.map(item => item.path).join(', ')}`, path: fatalMissing.map(item => item.path).join(', '), rules: fatalMissing.map(item => item.ruleId), recommendation: 'Re-run the installer: npx github:mmadariaga/shared-ai install' });
  if (softMissing.length > 0) {
    records.push({ section, name: 'presets', severity: 'warn', message: `${softMissing.length} example preset(s) missing: ${softMissing.map(item => item.path).join(', ')} (customized presets are never overwritten)`, path: softMissing.map(item => item.path).join(', '), rules: softMissing.map(item => item.ruleId), recommendation: 'Re-run the installer to restore missing example presets; existing presets are left intact' });
  }

  const rootsSet = new Set();
  rootsSet.add(path.join(harness.base, 'commands'));
  rootsSet.add(path.join(harness.base, 'sai'));
  rootsSet.add(path.join(harness.base, 'skills'));
  rootsSet.add(path.join(harness.base, 'agents'));
  const unexpected = [];
  function visit(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (entry.isFile() && !expectedDests.has(full) && !projectOnlyLeftovers.includes(full)) unexpected.push(shorten(full));
    }
  }
  for (const root of rootsSet) visit(root);
  if (unexpected.length > 0) {
    records.push({ section, name: 'unexpected', severity: 'warn', message: `${unexpected.length} unexpected file(s): ${unexpected.join(', ')}`, path: unexpected.join(', '), rules: unexpected.map(() => null) });
  }
  records.push(...retiredFileRecords(section, expectedEntries));

  return records;
}

function readGeneratedBy(skillMdPath) {
  let text;
  try { text = fs.readFileSync(skillMdPath, 'utf8'); } catch { return null; }
  const m = text.match(/^generatedBy:\s*["']?([^"'\n]+?)["']?\s*$/m);
  return m ? m[1].trim() : null;
}

// `present` is true when `--version` runs and exits 0; `version` is its first X.Y.Z, or null.
function readCliVersion(exec) {
  try {
    const r = exec(['--version']);
    if (!r || r.error || r.status !== 0) return { present: false, version: null };
    return { present: true, version: readVersion(`${r.stdout || ''}\n${r.stderr || ''}`) };
  } catch { return { present: false, version: null }; }
}

function openspecCliVersion(execOpenspec) {
  return readCliVersion(execOpenspec).version;
}

// `installed` lists the kinds of the harnesses that are installed; the skills of a harness that is not installed are not checked.
function checkSkillStaleness({ projectRoot, execOpenspec, installed = ['claude', 'opencode'] }) {
  const section = '[OpenSpec skills]';
  const roots = [
    ...(installed.includes('claude') ? [path.join(projectRoot, '.claude', 'skills')] : []),
    ...(installed.includes('opencode') ? [path.join(projectRoot, '.opencode', 'skills')] : []),
    path.join(projectRoot, '.github', 'skills'),
  ];
  const skills = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name.startsWith('openspec-')) {
        skills.push({ name: entry.name, md: path.join(root, entry.name, 'SKILL.md') });
      }
    }
  }
  if (skills.length === 0) {
    return [{ section, name: 'skills', severity: 'ok', message: 'nothing to check — no project-local OpenSpec skills installed' }];
  }
  const cliVersion = openspecCliVersion(execOpenspec);
  if (cliVersion === null) {
    return [{ section, name: 'skills', severity: 'warn', message: 'OpenSpec CLI version unavailable — staleness indeterminate' }];
  }
  const records = [];
  for (const s of skills) {
    const gen = readGeneratedBy(s.md);
    if (gen === null) {
      records.push({ section, name: s.name, severity: 'warn', message: `generatedBy could not be read for ${s.name}` });
    } else if (gen !== cliVersion) {
      records.push({ section, name: s.name, severity: 'warn', message: `${s.name} generatedBy ${gen} != CLI ${cliVersion}`, recommendation: 'Re-run: openspec init' });
    } else {
      records.push({ section, name: s.name, severity: 'ok', message: `${s.name} current (${gen})` });
    }
  }
  return records;
}

function sectionObjFromRecords(sectionName, allRecords) {
  const sectionRecords = allRecords.filter(r => r.section === sectionName);
  if (sectionName === '[Project health]' || sectionName === '[OpenSpec skills]') {
    return sectionRecords;
  }
  const obj = {};
  for (const r of sectionRecords) {
    const key = r.name;
    if (r.notInstalled) {
      obj.notInstalled = true;
      continue;
    }
    if (!obj[key]) obj[key] = [];
    obj[key].push(r);
  }
  return obj;
}

function defaultFetchLatestVersion(timeoutMs = 5000) {
  return new Promise((resolve) => {
    const req = https.get(
      'https://raw.githubusercontent.com/mmadariaga/shared-ai/main/package.json',
      { headers: { 'User-Agent': 'shared-ai-doctor' } },
      (res) => {
        if (res.statusCode !== 200) { res.resume(); return resolve(null); }
        let data = '';
        res.on('data', (c) => { data += c; });
        res.on('end', () => {
          try { resolve(JSON.parse(data).version || null); } catch { resolve(null); }
        });
      });
    req.on('error', () => resolve(null));
    req.setTimeout(timeoutMs, () => { req.destroy(); resolve(null); });
  });
}

function readMarker(base) {
  const p = path.join(base, '.version');
  try { return fs.readFileSync(p, 'utf8').trim() || null; } catch { return null; }
}

function diffAgainstBundled(expectedEntries) {
  const drift = [];
  for (const e of expectedEntries.filter(x => x.src !== x.dest)) {
    const destHash = uninstall.sha256File(e.dest);
    if (destHash === null) { drift.push(`${shorten(e.dest)} (missing)`); continue; }
    if (e.tunableKeys && (e.sourceText !== undefined || fs.existsSync(e.src))
        && flow.managedDefinitionBytes(e.sourceText !== undefined ? Buffer.from(e.sourceText, 'utf8') : fs.readFileSync(e.src), e.tunableKeys)
          .equals(flow.managedDefinitionBytes(fs.readFileSync(e.dest), e.tunableKeys))) continue;
    // A generated projection (one that carries permission rules) is compared against its expanded text, never the raw source.
    const srcHash = e.sourceText !== undefined
      ? crypto.createHash('sha256').update(Buffer.from(e.sourceText, 'utf8')).digest('hex')
      : uninstall.sha256File(e.src);
    if (srcHash !== null && srcHash !== destHash) drift.push(`${shorten(e.dest)} (differs)`);
  }
  return drift;
}

function managedBytesMatch(projection, destinationPath) {
  const source = projection.sourceText !== undefined
    ? Buffer.from(projection.sourceText, 'utf8')
    : fs.readFileSync(projection.sourcePath);
  const destination = fs.readFileSync(destinationPath);
  const keys = projection.harness === 'opencode' ? flow.OPENCODE_TUNABLE_KEYS : flow.CLAUDE_TUNABLE_KEYS;
  return flow.managedDefinitionBytes(source, keys).equals(flow.managedDefinitionBytes(destination, keys));
}

// `projectRoot` is the project whose local definitions are checked: the git work tree of the current directory for
// Claude Code (null outside a repository, which has no project wrappers), the current directory for opencode.
function customizableDefinitionRecords(harness, projectRoot, repoRoot) {
  const section = `[${harness.id}]`;
  const records = [];
  const manifest = loadInstallManifest(repoRoot);
  const destinationRoot = Object.fromEntries(['commands', 'sai', 'skills', 'agents']
    .map(directory => [directory, path.join(harness.base, directory)]));
  Object.assign(destinationRoot, { config: harness.base, root: harness.base });
  const global = expandInstallManifest(manifest, { harness: harness.kind, repoRoot, destinationRoot })
    .filter(projection => projection.strategy === 'customizable-copy');
  const local = projectRoot === null ? [] : flow.projectOverrideProjections(harness.kind, projectRoot, repoRoot, harness.base);
  // A project that never ran setup (no openspec/ directory) has no project wrappers to report as missing.
  const setUpProject = projectRoot !== null && fs.existsSync(path.join(projectRoot, 'openspec'));
  for (const [scope, projections] of [['global', global], ['project-local', local]]) {
    for (const projection of projections) {
      if (!fs.existsSync(projection.destinationPath)) {
        if (projection.scope === 'project' && setUpProject) {
          records.push({
            section, name: `project-local ${path.basename(projection.destinationPath)}`, severity: 'warn',
            message: `project-local ${path.basename(projection.destinationPath)}: missing`,
            recommendation: 'Run setup <dir> for this project to create its command wrappers',
          });
        }
        continue;
      }
      const name = `${scope} ${path.basename(projection.destinationPath)}`;
      const compatible = managedBytesMatch(projection, projection.destinationPath);
      records.push({
        section, name, severity: compatible ? 'ok' : 'error',
        message: `${name}: managed content ${compatible ? 'is current' : 'differs from the installed package'}`,
        ...(compatible ? {} : { recommendation: 'Re-run the installer from this project, or run setup for this project, to refresh local definitions' }),
      });
    }
  }
  return records;
}

function managedClaudeWorkerRecords(harness, repoRoot) {
  const section = `[${harness.id}]`;
  const records = [];
  let projections;
  try {
    const manifest = loadInstallManifest(repoRoot);
    const destinationRoot = {
      commands: path.join(harness.base, 'commands'),
      sai: path.join(harness.base, 'sai'),
      skills: path.join(harness.base, 'skills'),
      agents: path.join(harness.base, 'agents'),
      config: harness.base,
      root: harness.base,
    };
    projections = expandInstallManifest(manifest, { harness: 'claude', repoRoot, destinationRoot })
      .filter(projection => projection.strategy === 'tunable-seed' && projection.sourceText !== undefined);
  } catch (err) {
    return [{
      section,
      name: 'claude-projections',
      severity: 'error',
      message: `claude tunable-seed projection expansion failed: ${err.message}`,
      recommendation: 'Fix the install manifest, then re-run',
    }];
  }
  for (const projection of projections) {
    const agentName = path.basename(projection.destinationPath);
    const label = agentName.replace(/\.md$/, '');
    const source = projection.sourcePath;
    const destination = projection.destinationPath;
    if (!fs.existsSync(destination)) {
      records.push({
        section,
        name: label,
        severity: 'error',
        message: `managed Claude worker ${agentName} is missing; re-install to restore the worker`,
        recommendation: 'Re-run the installer to restore the worker',
      });
      continue;
    }
    const compatible = managedBytesMatch(projection, destination);
    records.push(compatible
      ? { section, name: label, severity: 'ok', message: `managed Claude worker ${agentName} is compatible` }
      : { section, name: label, severity: 'error', message: `incompatible Claude worker definition ${agentName}` });
  }
  return records;
}

function managedOpencodeAgentRecords(harness, repoRoot) {
  const section = `[${harness.id}]`;
  const records = [];
  let projections;
  try {
    const manifest = loadInstallManifest(repoRoot);
    const destinationRoot = {
      commands: path.join(harness.base, 'commands'),
      sai: path.join(harness.base, 'sai'),
      skills: path.join(harness.base, 'skills'),
      agents: path.join(harness.base, 'agents'),
      config: harness.base,
      root: harness.base,
    };
    projections = expandInstallManifest(manifest, { harness: 'opencode', repoRoot, destinationRoot })
      .filter(projection => projection.strategy === 'tunable-seed' && projection.sourceText !== undefined);
  } catch (err) {
    return [{
      section,
      name: 'opencode-projections',
      severity: 'error',
      message: `opencode tunable-seed projection expansion failed: ${err.message}`,
      recommendation: 'Fix the install manifest, then re-run',
    }];
  }
  for (const projection of projections) {
    const agentName = path.basename(projection.destinationPath);
    const label = agentName.replace(/\.md$/, '');
    const source = projection.sourcePath;
    const destination = projection.destinationPath;
    if (!fs.existsSync(destination)) {
      records.push({
        section,
        name: label,
        severity: 'error',
        message: `managed opencode worker ${agentName} is missing; re-install to restore the worker`,
        recommendation: 'Re-run the installer to restore the worker',
      });
      continue;
    }
    const compatible = managedBytesMatch(projection, destination);
    records.push(compatible
      ? { section, name: label, severity: 'ok', message: `managed opencode worker ${agentName} is compatible` }
      : { section, name: label, severity: 'error', message: `incompatible opencode worker definition ${agentName}` });
  }
  return records;
}

function managedAssetRecords(harness, repoRoot) {
  if (harness.kind === 'claude') return managedClaudeWorkerRecords(harness, repoRoot);
  if (harness.kind === 'opencode') return managedOpencodeAgentRecords(harness, repoRoot);
  return [];
}

function isPlainObjectValue(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The nesting the routed workers need: the command session, its segment or
// implementation workers, and the budget agents those workers dispatch.
const DEPTH_FLOOR = 2;

function isValidDepthValue(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= DEPTH_FLOOR;
}

function opencodeConfigDepthRecords(opencodeBase, projectRoot) {
  return [...globalDepthRecords(opencodeBase), ...projectDepthRecords(projectRoot)];
}

// A project `opencode.json` merges over the user-global one, so a depth below the
// floor there lowers the setting even when the global file is valid.
function projectDepthRecords(projectRoot) {
  const section = '[Opencode]';
  const name = 'project opencode config depth';
  if (!projectRoot) return [];
  const target = path.join(projectRoot, 'opencode.json');
  if (!fs.existsSync(target)) return [];
  const short = shorten(target);
  let jsoncParser = null;
  try {
    jsoncParser = require('jsonc-parser');
  } catch {
    return [{ section, name, severity: 'warn', message: `skipping depth check for ${short}: jsonc-parser unavailable` }];
  }
  let text;
  try {
    text = fs.readFileSync(target, 'utf8');
  } catch {
    return [{ section, name, severity: 'warn', message: `could not read ${short}`, recommendation: 'Verify the project opencode config file is readable' }];
  }
  const errors = [];
  const root = jsoncParser.parse(text, errors, { allowTrailingComma: true });
  if (errors.length > 0 || !isPlainObjectValue(root)) {
    return [{ section, name, severity: 'warn', message: `could not parse ${short} as JSONC object, skipping depth content validation`, recommendation: 'Verify the project opencode config file parses as a JSON object' }];
  }
  if (!isPlainObjectValue(root.experimental) || !Object.hasOwn(root.experimental, 'subagent_depth')) return [];
  if (isValidDepthValue(root.experimental.subagent_depth)) return [];
  return [{
    section,
    name,
    severity: 'error',
    message: `project ${short} lowers experimental.subagent_depth: expected a number >= ${DEPTH_FLOOR}`,
    recommendation: `Set experimental.subagent_depth to ${DEPTH_FLOOR} or higher in ${short}, or remove it there`,
  }];
}

function globalDepthRecords(opencodeBase) {
  const section = '[Opencode]';
  const name = 'opencode config depth';
  const hasJson = fs.existsSync(path.join(opencodeBase, 'opencode.json'));
  const hasJsonc = fs.existsSync(path.join(opencodeBase, 'opencode.jsonc'));
  if (!hasJson && !hasJsonc) {
    return [{ section, name, severity: 'ok', message: 'no opencode config file present, skipping depth check' }];
  }
  const target = path.join(opencodeBase, hasJson ? 'opencode.json' : 'opencode.jsonc');
  const short = shorten(target);
  let jsoncParser = null;
  try {
    jsoncParser = require('jsonc-parser');
  } catch {
    jsoncParser = null;
  }
  let text;
  try {
    text = fs.readFileSync(target, 'utf8');
  } catch {
    return [{ section, name, severity: 'warn', message: `could not read ${short}`, recommendation: 'Verify the opencode config file is readable' }];
  }
  if (!jsoncParser) {
    return [{ section, name, severity: 'warn', message: `skipping depth check for ${short}: jsonc-parser unavailable` }];
  }
  const errors = [];
  const root = jsoncParser.parse(text, errors, { allowTrailingComma: true });
  if (errors.length > 0 || !isPlainObjectValue(root)) {
    return [{ section, name, severity: 'warn', message: `could not parse ${short} as JSONC object, skipping depth content validation`, recommendation: 'Verify the opencode config file parses as a JSON object' }];
  }
  // opencode v2 reads the depth from the `experimental` key alone: a top-level
  // `subagent_depth` is never consulted, so it can neither satisfy nor fail the check.
  if (root.experimental !== undefined && !isPlainObjectValue(root.experimental)) {
    return [{ section, name, severity: 'error', message: `invalid experimental in ${short}: expected an object with subagent_depth >= ${DEPTH_FLOOR}`, recommendation: `Set experimental.subagent_depth to ${DEPTH_FLOOR} or higher` }];
  }
  if (root.experimental === undefined || !Object.hasOwn(root.experimental, 'subagent_depth')) {
    return [{ section, name, severity: 'error', message: `missing experimental.subagent_depth in ${short}: expected a number >= ${DEPTH_FLOOR} (a top-level subagent_depth is not read by opencode v2)`, recommendation: `Re-run the installer to backfill experimental.subagent_depth at ${DEPTH_FLOOR}` }];
  }
  if (!isValidDepthValue(root.experimental.subagent_depth)) {
    return [{ section, name, severity: 'error', message: `invalid experimental.subagent_depth in ${short}: expected a number >= ${DEPTH_FLOOR}`, recommendation: `Set experimental.subagent_depth to ${DEPTH_FLOOR} or higher` }];
  }
  return [{ section, name, severity: 'ok', message: `experimental.subagent_depth valid in ${short}` }];
}

// Spawns the command that opencode-launcher.js resolves, without a shell, as opencode-dispatch.js and dispose.js
// do: on Windows that is the .exe behind npm's .cmd shim. A command the launcher cannot resolve is not spawned; the
// result carries the launcher's cause (and the shim path) so the version record can name it.
function defaultExecOpencode(args, { resolve = resolveOpencode, spawn = childProcess.spawnSync } = {}) {
  const { command, shim, cause } = resolve();
  if (command === null) return { status: null, stdout: '', stderr: '', error: Object.assign(new Error(cause), { code: cause }), cause, shim };
  return spawn(command, args, { encoding: 'utf8' });
}

// Runs `opencode --version` and compares the first X.Y.Z of its output with the
// minimum. A command that fails or unparseable output is a warning (version unverified),
// never an error. Called only when opencode is installed, so its executable is on PATH.
function opencodeVersionRecords(execOpencode = defaultExecOpencode) {
  const section = '[Opencode]';
  const name = 'opencode version';
  let result = null;
  try {
    result = execOpencode(['--version']);
  } catch {
    result = null;
  }
  const output = result && !result.error && result.status === 0
    ? `${result.stdout || ''}\n${result.stderr || ''}`
    : '';
  const installed = readVersion(output);
  if (!installed && result && result.cause === SHIM_UNRESOLVED) {
    return [{ section, name, severity: 'warn', message: `opencode version unverified: ${SHIM_UNRESOLVED}: the shim ${result.shim} names no opencode executable that exists (minimum ${OPENCODE_MIN_VERSION})`, recommendation: 'Reinstall opencode with npm, or put the directory of opencode.exe on PATH' }];
  }
  if (!installed) {
    return [{ section, name, severity: 'warn', message: `opencode version unverified: the opencode binary was not found or its version output could not be parsed (minimum ${OPENCODE_MIN_VERSION})`, recommendation: `Install opencode ${OPENCODE_MIN_VERSION} or later and make sure \`opencode --version\` runs` }];
  }
  if (compareVersions(installed, OPENCODE_MIN_VERSION) < 0) {
    return [{ section, name, severity: 'error', message: `opencode ${installed} is installed; the minimum supported version is ${OPENCODE_MIN_VERSION}`, recommendation: `Upgrade opencode to ${OPENCODE_MIN_VERSION} or later` }];
  }
  return [{ section, name, severity: 'ok', message: `opencode ${installed} meets the minimum ${OPENCODE_MIN_VERSION}` }];
}

function defaultExecCodegraph(args) {
  if (process.platform === 'win32') {
    return childProcess.spawnSync(['codegraph', ...args].join(' '), { encoding: 'utf8', shell: true });
  }
  return childProcess.spawnSync('codegraph', args, { encoding: 'utf8' });
}

// One warning record for an optional or required CLI whose version is below the
// minimum SAI supports, or cannot be read. An absent binary yields no record:
// CodeGraph is optional and the OpenSpec presence check already reports its absence.
function cliMinimumVersionRecord({ label, name, exec, min, recommendation }) {
  const section = '[CLI versions]';
  const { present, version } = readCliVersion(exec);
  if (!present) return [];
  if (version === null) {
    return [{ section, name, severity: 'warn', message: `${label} version unverified: its version output could not be parsed (minimum ${min})`, recommendation }];
  }
  if (compareVersions(version, min) < 0) {
    return [{ section, name, severity: 'warn', message: `${label} ${version} is installed; the minimum supported version is ${min}`, recommendation }];
  }
  return [{ section, name, severity: 'ok', message: `${label} ${version} meets the minimum ${min}` }];
}

function cliVersionRecords({ execOpenspec, execCodegraph }) {
  return [
    ...cliMinimumVersionRecord({
      label: 'openspec',
      name: 'openspec version',
      exec: execOpenspec,
      min: OPENSPEC_MIN_VERSION,
      recommendation: `Upgrade OpenSpec to ${OPENSPEC_MIN_VERSION} or later: npm i -g @fission-ai/openspec@latest`,
    }),
    ...cliMinimumVersionRecord({
      label: 'codegraph',
      name: 'codegraph version',
      exec: execCodegraph,
      min: CODEGRAPH_MIN_VERSION,
      recommendation: `Upgrade CodeGraph to ${CODEGRAPH_MIN_VERSION} or later with \`codegraph upgrade\` (or npm i -g @colbymchenry/codegraph@latest), then rebuild the index with \`codegraph index\``,
    }),
  ];
}

function versionSkewRecords(harness, expectedEntries, latest) {
  const section = `[${harness.id}]`;
  const marker = readMarker(harness.base);
  if (marker !== null) {
    if (latest === null) {
      return [{ section, name: 'version', severity: 'warn', message: `installed ${marker}; latest version unknown (network)` }];
    }
    return marker === latest
      ? [{ section, name: 'version', severity: 'ok', message: `up to date (${marker})` }]
      : [{ section, name: 'version', severity: 'warn', message: `version skew: installed ${marker}, latest ${latest}`, recommendation: 'Re-run the installer to update' }];
  }
  const drift = diffAgainstBundled(expectedEntries);
  return drift.length === 0
    ? [{ section, name: 'version', severity: 'ok', message: 'no .version marker; installed files match bundled source' }]
    : [{ section, name: 'version', severity: 'warn', message: `no .version marker; ${drift.length} file(s) differ from bundled source: ${drift.join(', ')}`, recommendation: 'Re-run the installer to normalize' }];
}

async function main(options = {}) {
  const {
    argv = process.argv.slice(2),
    projectRoot = process.cwd(),
    claudeBase = resolveGlobalRoot('claude'),
    opencodeBase,
    repoRoot = REPO_ROOT_DEFAULT,
    execOpenspec = defaultExecOpenspec,
    execCodegraph = defaultExecCodegraph,
    execOpencode = defaultExecOpencode,
    out = process.stdout,
    fetchLatestVersion = defaultFetchLatestVersion,
    executableOnPath = binary => isOnPath(binary),
  } = options;
  const resolvedOpencodeBase = opencodeBase !== undefined ? opencodeBase : resolveGlobalRoot('opencode');
  const effectiveOpencodeBase = resolvedOpencodeBase;
  const json = argv.includes('--json');

  const records = [];
  records.push(...checkProjectHealth({ projectRoot, execOpenspec }));
  records.push(...cliVersionRecords({ execOpenspec, execCodegraph }));

  const latest = argv.includes('--offline') ? null : await fetchLatestVersion();
  const harnesses = detectHarnesses({ claudeBase, opencodeBase: effectiveOpencodeBase });
  const installed = [];
  for (const h of harnesses) {
    // A harness is installed only with its user-global directory and its executable on PATH (doctor-harness-inventory).
    const section = `[${h.id}]`;
    const dirPresent = Boolean(h.base) && fs.existsSync(h.base);
    if (!dirPresent || !executableOnPath(h.binary)) {
      const message = dirPresent ? `not installed (${h.binary} not found on PATH)` : 'not installed (user-global dir absent)';
      records.push({ section, name: 'detection', severity: 'ok', message, notInstalled: true });
      continue;
    }
    installed.push(h.kind);
    const entries = h.entries();
    const sectionRecords = inventoryHarness(h, { entries, projectRoot });
    // Claude Code project wrappers belong to the git work tree that contains the project, not to a subdirectory of it.
    const wrapperRoot = h.kind === 'claude' ? flow.gitTopLevel(projectRoot) : projectRoot;
    sectionRecords.push(...projectRetiredFileRecords(h, wrapperRoot || projectRoot));
    const projectWrappers = projectWrapperEntries(h, wrapperRoot);
    sectionRecords.push(...fetchResolutionRecords(h, entries, { projectRoot, projectWrappers: projectWrappers.map(entry => entry.dest) }));
    sectionRecords.push(...managedAssetRecords(h, repoRoot));
    sectionRecords.push(...customizableDefinitionRecords(h, wrapperRoot, repoRoot));
    if (h.kind === 'claude') sectionRecords.push(...projectOnlyLeftoverRecords(h));
    sectionRecords.push(...versionSkewRecords(h, [...entries, ...projectWrapperEntries(h, wrapperRoot)], latest));
    if (h.kind === 'opencode') {
      sectionRecords.push(...opencodeConfigDepthRecords(h.base, projectRoot));
      sectionRecords.push(...opencodeVersionRecords(execOpencode));
    }
    records.push(...sectionRecords);
  }

  records.push(...checkSkillStaleness({ projectRoot, execOpenspec, installed }));

  const sections = groupSections(records);
  const code = aggregateExit(records);

  if (json) {
    const obj = {};
    for (const { section } of sections) {
      obj[section] = sectionObjFromRecords(section, records);
    }
    out.write(JSON.stringify(obj, null, 2) + '\n');
  } else {
    out.write(renderHuman(sections) + '\n');
  }
  return code;
}

module.exports = { main, projectOnlyLeftoverRecords, checkProjectHealth, aggregateExit, groupSections, renderHuman, shorten, detectHarnesses, retiredFileRecords, inventoryHarness, parseFetchRefs, resolveFetchRefs, fetchResolutionRecords, checkSkillStaleness, readGeneratedBy, readMarker, diffAgainstBundled, versionSkewRecords, managedClaudeWorkerRecords, managedOpencodeAgentRecords, managedAssetRecords, defaultFetchLatestVersion, opencodeConfigDepthRecords, projectDepthRecords, opencodeVersionRecords, defaultExecOpencode, cliVersionRecords, defaultExecCodegraph };
