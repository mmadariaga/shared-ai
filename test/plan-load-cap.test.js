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
  ['plan/coordinator.md', null, { claude: 55680, opencode: 55680 }],
  ['spec/worker.md', 'sai-1-spec-proposal-worker', { claude: 48075, opencode: 48216 }],
  ['design/worker.md', 'sai-2-design-worker', { claude: 41035, opencode: 41092 }],
  ['design/red-worker.md', 'sai-2-red-worker', { claude: 34678, opencode: 34735 }],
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
  } else if (harness === 'opencode') {
    // The route comes from the worker directory's `open --agent` answer: the binding reads no § Route (P.27).
    const binding = fs.readFileSync(path.join(installed.sai, 'orchestration/workers/bindings/spec-worker.md'), 'utf8');
    assert.doesNotMatch(binding, /read only § Route/);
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
      if (!agent) assert.doesNotMatch(file[1], /\/subagent-worker\.md$/);
      else assert.doesNotMatch(file[1], /\/subagent-coordinator\.md$/);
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
  test(`${harness} Plan dispatches have literal brief templates`, t => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-plan-load-'));
    t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
    const installed = project(harness, cwd);
    const cardText = name => fs.readFileSync(path.join(installed.sai, 'commands', name), 'utf8');
    const spec = cardText('plan/cycle.md').split('**Spec brief template.**')[1].split('```')[1];
    const design = cardText('design/coordinator.md');
    const lite = design.split('**Design-lite brief template.**')[1].split('```')[1];
    const red = design.split('**Plan RED brief template.**')[1].split('```')[1];
    for (const template of [spec, lite, red]) {
      assert.match(template, /^\s*Active step: \{stage\} — follow \{next\.follow\}/);
      assert.match(template, /\nfeedback_file: \{/);
      assert.match(template, /\nProtected paths: \{/);
    }
    assert.match(spec, /\ndocument_file: .*?\nfeedback_file: .*?\nresearch_dir: /);
    assert.match(lite, /inherited research:\n\{path\} \{sha256\}/);
    assert.match(red, /\nTest Command: .*?\nScoping idiom: /);
    const validation = cardText('plan/validation.md');
    assert.match(validation, /```[\n]Mode: mutations\nProduct: \{/);
    assert.match(validation, /```\nExpert contrast: \{change-name\}/);
  });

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
