'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const manifest = require('../sai/install-manifest.json');
const { expandInstallManifest } = require('../bin/install-manifest.js');
const fetch = require('../skills/universal/fetch/fetch.js');

const root = path.join(__dirname, '..');
// Task disclosure with warming enabled; coordinators are measured at start,
// before any conditional first-dispatch loads.
const cards = [
  ['build/coordinator.md', null, { claude: 40178, opencode: 40178 }],
  ['implement/coordinator.md', null, { claude: 135684, opencode: 136357 }],
  ['deep-review/coordinator.md', null, { claude: 88893, opencode: 89477 }],
  ['explore/direct-build-coordinator.md', null, { claude: 81188, opencode: 82370 }],
  ['implement/green-worker.md', 'sai-3-green-worker', { claude: 27589, opencode: 27646 }],
  ['implement/red-worker.md', 'sai-3-red-worker', { claude: 25996, opencode: 26053 }],
  ['review/worker.md', 'sai-4-review-worker', { claude: 30824, opencode: 30859 }],
  ['explore/direct-build-worker.md', 'sai-direct-build-worker', { claude: 38456, opencode: 38513 }],
  ['backfill/worker.md', 'sai-backfill-worker', { claude: 39126, opencode: 39161 }],
  ['archive/worker.md', 'sai-archive-worker', { claude: 19676, opencode: 19733 }],
];

// Cards whose dispatcher warming sections come with the worker bindings they
// fetch at first dispatch, not at start.
const noWarmingAtStart = new Set(['explore/direct-build-coordinator.md']);

function project(harness, cwd) {
  const config = path.join(cwd, fetch.HARNESSES[harness].local);
  const destinationRoot = { config, root: config };
  for (const kind of ['commands', 'sai', 'skills', 'agents']) {
    destinationRoot[kind] = path.join(config, kind);
  }
  for (const { destinationPath, sourcePath, sourceText } of
    expandInstallManifest(manifest, { harness, repoRoot: root, destinationRoot, projectScope: true })) {
    if (!destinationPath.endsWith('.md') && !destinationPath.startsWith(path.join(destinationRoot.sai, 'tools') + path.sep)) continue;
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
    fs.writeFileSync(destinationPath, sourceText ?? fs.readFileSync(sourcePath));
  }
  return destinationRoot;
}

function initialLoad(harness, cwd, installed, card, agent, dispatch = false, wrapperStart = false) {
  const loaded = new Map();
  let sectionSize = 0;
  function visit(subpath) {
    if (subpath === '~/.config/opencode/skills/fetch/SKILL.md') subpath = 'skills/fetch/SKILL.md';
    if (loaded.has(subpath)) return;
    const file = path.join(installed.root, subpath);
    const text = fs.readFileSync(file, 'utf8');
    loaded.set(subpath, text);
    for (const item of fetch.parseDirectives(text)) {
      if (wrapperStart && item.subpath === 'sai/commands/explore/direct-build-coordinator.md') continue;
      if (!item.conditional) visit(item.subpath);
    }
  }
  function visitDirectives(text) {
    for (const item of fetch.parseDirectives(text)) {
      if (!item.conditional) visit(item.subpath);
    }
  }
  // The policy is read by section: the opening Terms paragraph and § Begin
  // at start, plus the dispatcher sections a coordinator reads whatever its
  // own warming setting, or the wake acknowledgement and the switch a
  // worker reads as the subagent it is.
  const warming = fs.readFileSync(path.join(installed.sai, 'policies/cache-warming.md'), 'utf8');
  const section = heading => {
    const start = warming.indexOf(`\n## ${heading}\n`);
    assert.ok(start >= 0, `cache-warming.md has § ${heading}`);
    const end = warming.indexOf('\n## ', start + 1);
    return warming.slice(start + 1, end === -1 ? undefined : end);
  };
  const paragraph = lead => {
    const start = warming.indexOf(lead);
    assert.ok(start >= 0, `cache-warming.md has ${lead}`);
    const end = warming.indexOf('\n\n', start);
    return warming.slice(start, end === -1 ? undefined : end);
  };
  const terms = paragraph('Terms. ');
  if (agent) {
    const body = fs.readFileSync(path.join(installed.agents, `${agent}.md`), 'utf8');
    visitDirectives(body);
    if (harness === 'opencode') {
      assert.match(body, /Fetch @~\/\.config\/opencode\/skills\/fetch\/SKILL\.md/);
      visit('skills/fetch/SKILL.md');
    }
    // The warming switch of the task message reads the same sections at start.
    assert.match(warming, /^`Warming: on, agent \{agent\}\. Resolve sai\/policies\/cache-warming\.md with the fetch tool in path mode\. Read the opening Terms paragraph and § Begin as a subagent;/m);
    sectionSize += terms.length + section('Begin').length;
  } else {
    visit(`sai/commands/${card}`);
    // Build reads these sections only after an accepted entry verdict; the start measure still counts them (conservative).
    if (!wrapperStart && !noWarmingAtStart.has(card)) {
      const cardText = loaded.get(`sai/commands/${card}`);
      assert.match(cardText, /[Rr]esolve `sai\/policies\/cache-warming\.md` with the fetch tool in path mode\. Read the opening Terms paragraph, § Begin, and § The switch;/, `${card} reads the dispatcher sections`);
      if (card === 'build/coordinator.md') {
        const read = cardText.indexOf('resolve `sai/policies/cache-warming.md`');
        assert.ok(cardText.indexOf('## Start') < cardText.indexOf('Defer the warming read'), 'Build keeps the warming read out of its preamble');
        assert.ok(cardText.indexOf('Defer the warming read') < read, 'Build reads warming only after an accepted verdict');
      }
      sectionSize += terms.length + ['Begin', 'The switch'].reduce((sum, heading) => sum + section(heading).length, 0);
    }
  }
  if (agent) {
    assert.ok(loaded.has(`sai/commands/${card}`), `${agent} must load ${card}`);
    assert.ok(loaded.has('sai/policies/subagent-worker.md'), `${card} needs the worker policy`);
    assert.ok(!loaded.has('sai/policies/subagent-coordinator.md'), `${card} loads the coordinator policy at start`);
  } else {
    assert.ok(!loaded.has('sai/policies/subagent-worker.md'), `${card} loads the worker policy at start`);
    if (card === 'build/coordinator.md') {
      for (const deferred of ['commands/implement/coordinator.md', 'policies/subagent-coordinator.md', 'policies/implement-ownership.md',
        'policies/publication-answer.md', 'policies/expert.md', 'policies/question-rounds.md', 'policies/question-context.md',
        'policies/remember.md']) {
        assert.ok(!loaded.has(`sai/${deferred}`), `Build entry loads ${deferred} early`);
      }
    } else if (dispatch) {
      assert.ok(loaded.has('sai/policies/subagent-coordinator.md'), `${card} needs the coordinator policy`);
    }
  }
  // A worker that verifies the change document reads its § Change document section
  // at start, so that section counts beside the files it loads.
  if ([...loaded.values()].some(text => text.includes('read only its § Change document'))) {
    const issueFormat = fs.readFileSync(path.join(installed.sai, 'policies/issue-format.md'), 'utf8');
    const start = issueFormat.indexOf(wrapperStart ? '\n**Transport.**' : '\n## Change document\n');
    assert.ok(start >= 0, 'issue-format.md has § Change document');
    const end = issueFormat.indexOf('\n## ', start + 1);
    sectionSize += issueFormat.slice(start + 1, end === -1 ? undefined : end).length;
  }
  return sectionSize + [...loaded.values()].reduce((sum, text) => sum + text.length, 0);
}

test('both callers have one conditional Implement dependency', () => {
  const pathToImplement = 'sai/commands/implement/coordinator.md';
  for (const name of ['build', 'deep-review']) {
    const caller = fs.readFileSync(path.join(root, 'sai/commands', name, 'coordinator.md'), 'utf8');
    const pointers = fetch.parseDirectives(caller).filter(item => item.subpath === pathToImplement);
    assert.equal(pointers.length, 1);
    assert.equal(pointers[0].conditional, true);
  }
});

test('Direct Build rare branches and first-use policies remain conditional', () => {
  const core = fs.readFileSync(path.join(root, 'sai/commands/explore/direct-build-coordinator.md'), 'utf8');
  const overlay = fs.readFileSync(path.join(root, 'sai/commands/explore/direct-build-explore.md'), 'utf8');
  const wrapper = fs.readFileSync(path.join(root, 'sai/commands/direct-build/coordinator.md'), 'utf8');
  for (const [card, file] of [[overlay, 'direct-build-resume.md'], [core, 'direct-build-expert.md']]) {
    const directives = fetch.parseDirectives(card).filter(item => item.subpath === `sai/commands/explore/${file}`);
    assert.equal(directives.length, 1);
    assert.equal(directives[0].conditional, true);
    assert.ok(fs.existsSync(path.join(root, 'sai/commands/explore', file)));
  }
  for (const policy of ['issue-origin-preservation', 'backfill-draft-validation', 'obstacle-escalation', 'implementation-closing-report']) {
    const directives = fetch.parseDirectives(core).filter(item => item.subpath === `sai/policies/${policy}.md`);
    assert.ok(directives.length && directives.every(item => item.conditional), policy);
  }
  for (const step of ['sai/commands/explore/steps/backlog-assignment.md']) {
    const directives = fetch.parseDirectives(overlay).filter(item => item.subpath === step);
    assert.ok(directives.length && directives.every(item => item.conditional), step);
    assert.ok(!fetch.parseDirectives(core).some(item => item.subpath === step), `${step} is explore-only`);
  }
  for (const policy of ['change-telemetry']) {
    const directives = fetch.parseDirectives(overlay).filter(item => item.subpath === `sai/policies/${policy}.md`);
    assert.ok(directives.length && directives.every(item => item.conditional), policy);
    assert.ok(!fetch.parseDirectives(core).some(item => item.subpath === `sai/policies/${policy}.md`), `${policy} is explore-only`);
  }
  for (const policy of ['cache-warming', 'subagent-coordinator', 'issue-format']) {
    assert.ok(fetch.parseDirectives(wrapper).every(item => item.subpath !== `sai/policies/${policy}.md` || item.conditional), policy);
  }
  assert.ok(!fetch.parseDirectives(wrapper).some(item => item.subpath === 'sai/commands/explore/direct-build-explore.md'), 'the explore overlay is not loaded by /sai-direct-build');
  // An unresolved conditional fetch is force majeure, with the fetch error shown.
  assert.match(core.slice(core.indexOf('## Obstacles')), /Force majeure also covers:[^\n]*a `Fetch\?` that does not resolve \(show the `fetch\.js` error\)/);
});

test('the protocol is two policies: every coordinator card or binding loads the coordinator side, every worker the worker side', () => {
  const coordinator = fs.readFileSync(path.join(root, 'sai/policies/subagent-coordinator.md'), 'utf8');
  const worker = fs.readFileSync(path.join(root, 'sai/policies/subagent-worker.md'), 'utf8');
  assert.ok(!fetch.parseDirectives(coordinator).some(item => item.subpath === 'sai/policies/subagent-worker.md'));
  assert.ok(!fetch.parseDirectives(worker).some(item => item.subpath === 'sai/policies/subagent-coordinator.md'));
  for (const harness of ['claude', 'opencode']) {
    const template = fs.readFileSync(path.join(root, 'agents', harness, 'worker-template.md'), 'utf8');
    assert.ok(fetch.parseDirectives(template).some(item => item.subpath === 'sai/policies/subagent-worker.md' && !item.conditional), harness);
  }
});

for (const harness of ['claude', 'opencode']) {
  test(`${harness} build roles keep their exact initial loads`, async t => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-build-load-'));
    t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
    const installed = project(harness, cwd);
    await t.test('both entry tools work in the installed layout', () => {
      const wrapper = fs.readFileSync(path.join(installed.commands, 'sai-build.md'), 'utf8');
      assert.match(wrapper, /^InvocationEnvelope:\n  command_name: build\n  arguments_value: \$ARGUMENTS\n\n<!-- User customizations below this line -->$/m);
      const dir = path.join(cwd, 'openspec', 'changes', 'test-change');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'proposal.md'), '# A test change');
      fs.writeFileSync(path.join(dir, '.openspec.yaml'), 'skip_specs: true\n');
      fs.writeFileSync(path.join(dir, 'tasks.md'), '## Step 1: Verify\n**Closure criterion**: The output matches.\n');
      const run = (tool, args) => {
        const result = spawnSync(process.execPath, [path.join(installed.sai, 'tools', tool), ...args], { encoding: 'utf8' });
        assert.equal(result.status, 0, result.stderr || result.stdout);
        return JSON.parse(result.stdout);
      };
      assert.deepEqual(run('invocation.js', ['build', '--cwd', cwd, '--', '--parent-branch', 'release/a']),
        { ok: true, change_name: 'test-change', publish: null, expert: null, parent_branch: 'release/a' });
      assert.deepEqual(run('file-manifest.js', ['startable', 'test-change', '--cwd', cwd, '--json']), { ok: true });
    });
    await t.test('Direct Build wrapper startup', () => {
      const total = initialLoad(harness, cwd, installed, 'direct-build/coordinator.md', null, false, true);
      assert.equal(total, 24334, `wrapper loads ${total} characters`);
      const card = fs.readFileSync(path.join(installed.sai, 'commands/explore/direct-build-coordinator.md'), 'utf8');
      assert.match(card, /backfill-prepare .* <source> \[--run-dir <run_dir>\] --paths-file/);
      const binding = fs.readFileSync(path.join(installed.sai, 'orchestration/workers/bindings/direct-build-worker.md'), 'utf8');
      assert.match(binding, /direct-build\.js launch[\s\S]*without reading `cache-warming\.md`[\s\S]*Replacement only:\*\* Resolve/);
      const backfill = fs.readFileSync(path.join(installed.sai, 'orchestration/workers/bindings/backfill-worker.md'), 'utf8');
      assert.match(backfill, /direct-build\.js backfill-launch[\s\S]*without reading `cache-warming\.md`[\s\S]*Any other creation:\*\* Resolve/);
      for (const file of ['direct-build-resume.md', 'direct-build-expert.md', 'direct-build-explore.md']) {
        assert.ok(fs.existsSync(path.join(installed.sai, 'commands/explore', file)), `${harness} installs ${file}`);
      }
    });
    for (const [card, agent, sizes] of cards) {
      await t.test(card, () => {
        const total = initialLoad(harness, cwd, installed, card, agent);
        assert.equal(total, sizes[harness], `${card} loads ${total} characters`);
        if (!agent) initialLoad(harness, cwd, installed, card, agent, true);
      });
    }
    await t.test('a missing worker policy and a skill-introduced coordinator policy are detected', () => {
      const template = path.join(installed.agents, 'sai-3-green-worker.md');
      const common = path.join(installed.sai, 'commands/implement/worker-common.md');
      const originals = [template, common].map(file => [file, fs.readFileSync(file, 'utf8')]);
      try {
        for (const [file, text] of originals) fs.writeFileSync(file, text.replace(/^Fetch `@sai\/policies\/subagent-worker\.md`.*\n/m, ''));
        assert.throws(() => initialLoad(harness, cwd, installed, 'implement/green-worker.md', 'sai-3-green-worker'), /needs the worker policy/);
      } finally {
        for (const [file, text] of originals) fs.writeFileSync(file, text);
      }
      const skill = path.join(installed.skills, 'budget-explorer/SKILL.md');
      const originalSkill = fs.readFileSync(skill, 'utf8');
      try {
        fs.writeFileSync(skill, `${originalSkill}\nFetch \`@sai/policies/subagent-coordinator.md\`\n`);
        assert.throws(() => initialLoad(harness, cwd, installed, 'review/worker.md', 'sai-4-review-worker'), /loads the coordinator policy at start/);
      } finally {
        fs.writeFileSync(skill, originalSkill);
      }
    });

  });
}
