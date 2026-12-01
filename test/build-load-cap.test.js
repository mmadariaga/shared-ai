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
// Task disclosure with warming enabled; coordinators are measured at start,
// before any conditional first-dispatch loads.
const cards = [
  ['build/coordinator.md', null, { claude: 222761, opencode: 217765 }],
  ['implement/coordinator.md', null, { claude: 200837, opencode: 195841 }],
  ['review/coordinator.md', null, { claude: 130544, opencode: 125561 }],
  ['explore/direct-build-coordinator.md', null, { claude: 254910, opencode: 253409 }],
  ['implement/green-worker.md', 'sai-3-green-worker', { claude: 73224, opencode: 73365 }],
  ['implement/red-worker.md', 'sai-3-red-worker', { claude: 73246, opencode: 73387 }],
  ['review/worker.md', 'sai-4-review-worker', { claude: 75003, opencode: 75307 }],
  ['explore/direct-build-worker.md', 'sai-direct-build-worker', { claude: 87147, opencode: 87288 }],
  ['backfill/worker.md', 'sai-backfill-worker', { claude: 139871, opencode: 140064 }],
  ['archive/worker.md', 'sai-archive-worker', { claude: 118502, opencode: 118643 }],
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

function initialLoad(harness, cwd, installed, card, agent, dispatch = false) {
  const loaded = new Map();
  let sectionSize = 0;
  function visit(subpath) {
    if (subpath === '~/.config/opencode/skills/fetch/SKILL.md') subpath = 'skills/fetch/SKILL.md';
    if (loaded.has(subpath)) return;
    const file = path.join(installed.root, subpath);
    const text = fs.readFileSync(file, 'utf8');
    loaded.set(subpath, text);
    for (const item of fetch.parseDirectives(text)) {
      const taskTransport = agent && subpath === 'sai/commands/implement/worker-common.md'
        && item.subpath === 'sai/policies/worker-report-transport.md';
      const author = agent && subpath === 'sai/policies/worker-report-transport.md'
        && item.subpath === 'sai/policies/worker-report-author.md';
      const receiver = dispatch && subpath === 'sai/policies/worker-report-transport.md'
        && ['sai/policies/worker-report-receiver.md', 'sai/policies/worker-report-budget.md'].includes(item.subpath);
      if (!item.conditional || taskTransport || author || receiver) visit(item.subpath);
    }
  }
  function visitDirectives(text) {
    for (const item of fetch.parseDirectives(text)) {
      if (!item.conditional) visit(item.subpath);
    }
  }
  if (agent) {
    const body = fs.readFileSync(path.join(installed.agents, `${agent}.md`), 'utf8');
    visitDirectives(body);
    if (harness === 'opencode') {
      assert.match(body, /Fetch @~\/\.config\/opencode\/skills\/fetch\/SKILL\.md/);
      visit('skills/fetch/SKILL.md');
    }
    // The dispatched warming switch is defined by the installed policy.
    const warming = fs.readFileSync(path.join(installed.sai, 'policies/cache-warming.md'), 'utf8');
    const switchLine = warming.split('\n').find(line => line.startsWith('`Warming: on, agent {agent}. Fetch '));
    assert.ok(switchLine, 'warming switch must name its fetch');
    visitDirectives(switchLine.slice(1, -1));
    assert.match(body, /Resolve `sai\/policies\/worker-lifecycle\.md` with the fetch tool in path mode and read § Worker side\./);
    const lifecycle = fs.readFileSync(path.join(installed.sai, 'policies/worker-lifecycle.md'), 'utf8');
    const start = lifecycle.indexOf('\n## Worker side\n');
    assert.ok(start >= 0);
    const end = lifecycle.indexOf('\n## ', start + 1);
    sectionSize = lifecycle.slice(start + 1, end === -1 ? undefined : end).length;
  } else visit(`sai/commands/${card}`);
  if (agent) {
    assert.ok(loaded.has(`sai/commands/${card}`), `${agent} must load ${card}`);
    assert.ok(loaded.has('sai/policies/worker-report-author.md'), `${card} needs the author boundary`);
    assert.ok(!loaded.has('sai/policies/worker-report-receiver.md'), `${card} loads receiver at start`);
    assert.ok(!loaded.has('sai/policies/worker-report-budget.md'), `${card} loads budget at start`);
  } else {
    assert.ok(!loaded.has('sai/policies/worker-report-author.md'), `${card} loads author at start`);
    if (dispatch) {
      assert.ok(loaded.has('sai/policies/worker-report-receiver.md'), `${card} needs receiver recovery`);
      assert.ok(loaded.has('sai/policies/worker-report-budget.md'), `${card} needs budget dispatch`);
    }
  }
  return sectionSize + [...loaded.values()].reduce((sum, text) => sum + text.length, 0);
}

test('transport side triggers preserve reporting and lazy dispatch', () => {
  const text = fs.readFileSync(path.join(root, 'sai/policies/worker-report-transport.md'), 'utf8');
  for (const name of ['author', 'receiver', 'budget']) {
    const directive = fetch.parseDirectives(text).find(item =>
      item.subpath === `sai/policies/worker-report-${name}.md`);
    assert.ok(directive && directive.conditional, `${name} must be conditional`);
  }
  assert.match(text, /first creation, continuation, or disposal of a subagent/g);
  assert.match(text, /at your first task if you are a budget agent/);
  assert.match(text, /when you save a report file as a routed worker/);
  assert.match(text, /before your next subagent operation, report receipt, report watch, or undelivered-report recovery if the loaded copy has left your context/);
  assert.match(text, /helper report acceptance, report watch, or undelivered-report recovery if the loaded copy has left your context/);
  for (const card of ['review/worker.md', 'backfill/worker.md']) {
    const worker = fs.readFileSync(path.join(root, 'sai/commands', card), 'utf8');
    assert.match(worker, /receiver and budget sides at the first creation, continuation, or disposal of a subagent, not at start/);
  }
});

for (const harness of ['claude', 'opencode']) {
  test(`${harness} build roles keep their exact initial loads`, async t => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-build-load-'));
    t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
    const installed = project(harness, cwd);
    for (const [card, agent, sizes] of cards) {
      await t.test(card, () => {
        const total = initialLoad(harness, cwd, installed, card, agent);
        assert.equal(total, sizes[harness], `${card} loads ${total} characters`);
        if (!agent) initialLoad(harness, cwd, installed, card, agent, true);
      });
    }
    await t.test('missing author and skill-introduced receiver are detected', () => {
      const common = path.join(installed.sai, 'commands/implement/worker-common.md');
      const transport = path.join(installed.sai, 'policies/worker-report-transport.md');
      const originalCommon = fs.readFileSync(common, 'utf8');
      const originalTransport = fs.readFileSync(transport, 'utf8');
      try {
        fs.writeFileSync(common, originalCommon.replace(/^Fetch `@sai\/policies\/worker-report-author\.md`.*\n/m, ''));
        fs.writeFileSync(transport, originalTransport.replace(/^Fetch\? `@sai\/policies\/worker-report-author\.md`.*\n/m, ''));
        assert.throws(() => initialLoad(harness, cwd, installed, 'implement/green-worker.md', 'sai-3-green-worker'), /needs the author boundary/);
      } finally {
        fs.writeFileSync(common, originalCommon);
        fs.writeFileSync(transport, originalTransport);
      }
      const skill = path.join(installed.skills, 'budget-explorer/SKILL.md');
      const originalSkill = fs.readFileSync(skill, 'utf8');
      try {
        fs.writeFileSync(skill, `${originalSkill}\nFetch \`@sai/policies/worker-report-receiver.md\`\n`);
        assert.throws(() => initialLoad(harness, cwd, installed, 'review/worker.md', 'sai-4-review-worker'), /loads receiver at start/);
        fs.writeFileSync(skill, `${originalSkill}\nFetch \`@sai/policies/worker-report-budget.md\`\n`);
        assert.throws(() => initialLoad(harness, cwd, installed, 'review/worker.md', 'sai-4-review-worker'), /loads budget at start/);
      } finally {
        fs.writeFileSync(skill, originalSkill);
      }
    });
  });
}
