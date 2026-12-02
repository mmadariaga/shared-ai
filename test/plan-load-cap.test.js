'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const manifest = require('../sai/install-manifest.json');
const { expandInstallManifest } = require('../bin/install-manifest.js');
const fetch = require('../skills/universal/fetch/fetch.js');

const root = path.join(__dirname, '..');
// Exact measured startup sizes; opencode also reads the first binding's
// route section and ships a different fetch skill.
const cards = [
  ['plan/coordinator.md', null, { claude: 114714, opencode: 115664 }],
  ['spec/worker.md', 'sai-1-spec-proposal-worker', { claude: 54336, opencode: 54477 }],
  ['design/worker.md', 'sai-2-design-worker', { claude: 44111, opencode: 44252 }],
  ['design/red-worker.md', 'sai-2-red-worker', { claude: 40128, opencode: 40269 }],
];

function project(harness, cwd) {
  const config = path.join(cwd, fetch.HARNESSES[harness].local);
  const destinationRoot = { config, root: config };
  for (const kind of ['commands', 'sai', 'skills', 'agents']) {
    destinationRoot[kind] = path.join(config, kind);
  }
  for (const { destinationPath, sourcePath, sourceText } of
    expandInstallManifest(manifest, { harness, repoRoot: root, destinationRoot })) {
    if (!destinationPath.endsWith('.md')) continue;
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
    fs.writeFileSync(destinationPath, sourceText ?? fs.readFileSync(sourcePath));
  }
  return destinationRoot;
}

function initialLoad(harness, cwd, installed, card, agent) {
  const subpaths = [`sai/commands/${card}`];
  const skills = new Set();
  const sections = [];
  function countSection(source, reference, heading) {
    assert.ok(source.includes(reference), `expected a path-mode read of ${reference}`);
    const relative = reference.match(/`([^`]+)`/)[1];
    const text = fs.readFileSync(path.join(installed.root, relative), 'utf8');
    const start = text.indexOf(`\n## ${heading}\n`);
    assert.ok(start >= 0, `${relative} has § ${heading}`);
    const end = text.indexOf('\n## ', start + 1);
    sections.push(text.slice(start + 1, end === -1 ? undefined : end).length);
  }
  if (agent) {
    // Measure the agent template's additional fetches as part of the same
    // closure so a file reachable from both surfaces counts only once.
    const body = fs.readFileSync(path.join(installed.agents, `${agent}.md`), 'utf8');
    const agentFiles = fetch.parseDirectives(body).filter(dependency => !dependency.conditional);
    subpaths.push(...agentFiles.filter(dependency => !dependency.skill).map(dependency => dependency.subpath));
    for (const dependency of agentFiles.filter(dependency => dependency.skill)) {
      skills.add(dependency.subpath.split('/')[1]);
    }
    if (harness === 'opencode') {
      assert.match(body, /Fetch @~\/\.config\/opencode\/skills\/fetch\/SKILL\.md/);
      skills.add('fetch');
    }
    countSection(body, 'Resolve `sai/policies/worker-lifecycle.md` with the fetch tool in path mode and read § Worker side.', 'Worker side');
  } else if (harness === 'opencode') {
    // The native route query is needed before the first plan worker starts.
    const binding = fs.readFileSync(path.join(installed.sai, 'orchestration/workers/bindings/spec-worker.md'), 'utf8');
    countSection(binding, 'resolve `sai/policies/claude-dispatch.md`', 'Route');
  }
  const result = fetch.evaluate({
    harness, subpaths: [...subpaths, subpaths[0]], cwd, home: cwd,
    env: {}, runOpencodePaths: () => ({}),
  });
  assert.equal(result.code, 0, result.diagnostics.join('\n'));
  let total = sections.reduce((sum, size) => sum + size, 0);
  for (const line of result.text.split('\n')) {
    if (/^\s*\?/.test(line)) continue;
    assert.doesNotMatch(line, /^\s*!/, `unresolved required dependency: ${line}`);
    const file = /^\s*((?:[A-Za-z]:)?\/.*?) {2}\([\d.]+k\)(?: \(project\))?$/.exec(line);
    const skill = /^\s*\[skill\] (\S+)$/.exec(line);
    if (file) {
      assert.doesNotMatch(file[1], /\/worker-report-transport\.md$/);
      if (!agent) assert.doesNotMatch(file[1], /\/worker-report-author\.md$/);
      total += fs.readFileSync(file[1], 'utf8').length;
    }
    if (skill) skills.add(skill[1]);
  }
  for (const name of skills) {
    const source = path.join(installed.skills, name, 'SKILL.md');
    if (fs.existsSync(source)) total += fs.readFileSync(source, 'utf8').length;
  }
  return total;
}

for (const harness of ['claude', 'opencode']) {
  test(`${harness} plan cards stay within their initial-load caps`, async t => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-plan-load-'));
    t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
    const installed = project(harness, cwd);
    for (const [card, agent, caps] of cards) {
      await t.test(card, () => {
        const cap = caps[harness];
        const total = initialLoad(harness, cwd, installed, card, agent);
        assert.ok(total > 0 && total <= cap, `${card} loads ${total} characters (cap: ${cap})`);
      });
    }
  });
}
