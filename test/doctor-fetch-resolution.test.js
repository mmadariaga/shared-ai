'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { PassThrough } = require('stream');

const { main } = require('../bin/doctor.js');
const { installClaude, installOpencode, ensureDir } = require('../bin/install-flow.js');

function execOk() {
  return { status: 0, stdout: '1.4.1\n', stderr: '', error: null };
}

function collectOut() {
  const ps = new PassThrough();
  const chunks = [];
  ps.on('data', (c) => chunks.push(c));
  const end = () => Buffer.concat(chunks).toString();
  return { stream: ps, end };
}

function makeGoodFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-doctor-fr-'));
  fs.mkdirSync(path.join(dir, 'openspec'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'openspec', 'config.yaml'), 'schema: sai-workflow\n');
  // A project's Claude Code wrappers belong to its git work tree, so the fixture is a repository.
  require('child_process').execFileSync('git', ['init', '-q', dir]);
  return dir;
}

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function nonexistentPath(prefix) {
  const ts = Date.now().toString(36);
  const rnd = Math.random().toString(36).slice(2, 8);
  return path.join(os.tmpdir(), prefix + '-' + ts + '-' + rnd);
}

async function runDoctor({ projectRoot, claudeBase, opencodeBase }) {
  const { stream: out, end } = collectOut();
  const code = await main({
    executableOnPath: () => true,
    argv: ['--json'],
    projectRoot,
    claudeBase,
    opencodeBase,
    execOpenspec: execOk,
    execOpencode: () => ({ status: 0, stdout: '2.2.5\n', stderr: '', error: null }),
    out,
  });
  const raw = end();
  const parsed = JSON.parse(raw);
  return { code, parsed };
}

describe('doctor fetch resolution', () => {

  test('1: Fetch `@sai/commands/x/command-bootstrap.md` resolved via global fallback — no error', async () => {
    const projectRoot = makeGoodFixture();
    const claudeBase = makeTempDir('sai-dr-fr-claude-');
    try {
      installClaude(claudeBase, { projectPath: projectRoot });

      for (const file of ['sai-2-design.md', 'sai-3-implement.md']) {
        assert.equal(fs.existsSync(path.join(claudeBase, 'sai', 'commands', file)), false);
      }

      const wrapper = path.join(projectRoot, '.claude', 'commands', 'sai-plan.md');
      fs.appendFileSync(wrapper, '\nFetch `@sai/commands/fr-test-x/command-bootstrap.md`\n');

      const targetDir = path.join(claudeBase, 'sai', 'commands', 'fr-test-x');
      ensureDir(targetDir);
      fs.writeFileSync(path.join(targetDir, 'command-bootstrap.md'), '# x\n');

      const opencodeBase = nonexistentPath('sai-dr-fr-oc-');
      const { code, parsed } = await runDoctor({ projectRoot, claudeBase, opencodeBase });

      assert.equal(code, 0);

      const claude = parsed['[Claude Code]'];
      assert.ok(claude, '[Claude Code] section should exist');

      const fetchRefErrors = (claude['fetch-ref'] || []).filter(r => r.severity === 'error');
      assert.equal(fetchRefErrors.length, 0,
        `expected no fetch-ref errors, got: ${JSON.stringify(fetchRefErrors)}`);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
      fs.rmSync(claudeBase, { recursive: true, force: true });
    }
  });

  test('2: Fetch `@sai/commands/missing/command-bootstrap.md` resolvable nowhere — error + exit 1', async () => {
    const projectRoot = makeGoodFixture();
    const claudeBase = makeTempDir('sai-dr-fr-claude-');
    try {
      installClaude(claudeBase, { projectPath: projectRoot });

      const wrapper = path.join(projectRoot, '.claude', 'commands', 'sai-plan.md');
      fs.appendFileSync(wrapper, '\nFetch `@sai/commands/fr-test-missing/command-bootstrap.md`\n');

      const opencodeBase = nonexistentPath('sai-dr-fr-oc-');
      const { code, parsed } = await runDoctor({ projectRoot, claudeBase, opencodeBase });

      assert.equal(code, 1);

      const claude = parsed['[Claude Code]'];
      assert.ok(claude, '[Claude Code] section should exist');
      const fetchRefErrors = (claude['fetch-ref'] || []).filter(r => r.severity === 'error');
      assert.ok(fetchRefErrors.length >= 1, 'should have at least one fetch-ref error');
      assert.ok(
        fetchRefErrors.some(r => r.message.includes('fr-test-missing')),
        'error message should reference the missing target'
      );
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
      fs.rmSync(claudeBase, { recursive: true, force: true });
    }
  });

  test('4a: Fetch `@skills/fetch/SKILL.md` — installed skill, no error', async () => {
    const projectRoot = makeGoodFixture();
    const claudeBase = makeTempDir('sai-dr-fr-claude-');
    try {
      installClaude(claudeBase, { projectPath: projectRoot });

      const opencodeBase = nonexistentPath('sai-dr-fr-oc-');
      const { code, parsed } = await runDoctor({ projectRoot, claudeBase, opencodeBase });

      assert.equal(code, 0);

      const claude = parsed['[Claude Code]'];
      assert.ok(claude, '[Claude Code] section should exist');
      const fetchSkillErrors = (claude['fetch-skill'] || []).filter(r => r.severity === 'error');
      assert.equal(fetchSkillErrors.length, 0,
        `expected no fetch-skill errors, got: ${JSON.stringify(fetchSkillErrors)}`);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
      fs.rmSync(claudeBase, { recursive: true, force: true });
    }
  });

  test('4b: Fetch `@skills/nonexistent/SKILL.md` — absent skill, error', async () => {
    const projectRoot = makeGoodFixture();
    const claudeBase = makeTempDir('sai-dr-fr-claude-');
    try {
      installClaude(claudeBase, { projectPath: projectRoot });

      const wrapper = path.join(projectRoot, '.claude', 'commands', 'sai-plan.md');
      fs.appendFileSync(wrapper, '\nFetch `@skills/nonexistent/SKILL.md`\n');

      const opencodeBase = nonexistentPath('sai-dr-fr-oc-');
      const { code, parsed } = await runDoctor({ projectRoot, claudeBase, opencodeBase });

      assert.equal(code, 1);

      const claude = parsed['[Claude Code]'];
      assert.ok(claude, '[Claude Code] section should exist');
      const fetchSkillErrors = (claude['fetch-skill'] || []).filter(r => r.severity === 'error');
      assert.ok(fetchSkillErrors.length >= 1, 'should have at least one fetch-skill error');
      assert.ok(
        fetchSkillErrors.some(r => r.message.includes('nonexistent')),
        'error message should reference the nonexistent skill name'
      );
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
      fs.rmSync(claudeBase, { recursive: true, force: true });
    }
  });

  test('Step 2: installed routed launchers and wrappers classify all direct worker bindings as non-skill fetches', async () => {
    const projectRoot = makeGoodFixture();
    const claudeBase = makeTempDir('sai-dr-fr-claude-');
    const opencodeBase = makeTempDir('sai-dr-fr-opencode-');
    const phaseFolders = ['archive', 'backfill'];
    const phases = [
      'spec-worker.md',
      'design-worker.md',
      'security-worker.md',
      'performance-worker.md',
      'accessibility-worker.md',
      'commit-worker.md',
      'archive-worker.md',
      'backfill-worker.md',
    ];
    const wrapperExploreRefs = {};

    try {
      installClaude(claudeBase, { projectPath: projectRoot });
      installOpencode(opencodeBase);

      const { code, parsed } = await runDoctor({ projectRoot, claudeBase, opencodeBase });
      assert.equal(code, 0);

      const expected = {
        '[Claude Code]': [
           ...phases.map(binding => `bindings/${binding}`),
           'bindings/spec-worker.md',
           'bindings/design-worker.md',
          ],
          '[Opencode]': [
            ...phases.map(binding => `bindings/${binding}`),
            'bindings/spec-worker.md',
            'bindings/design-worker.md',
          ],
       };

      for (const [sectionName, refs] of Object.entries(wrapperExploreRefs)) {
        const base = sectionName === '[Claude Code]' ? claudeBase : opencodeBase;
        const commandsDir = sectionName === '[Claude Code]' ? path.join(projectRoot, '.claude', 'commands') : path.join(base, 'commands');
        for (const [wrapper, target] of refs) {
          const source = fs.readFileSync(path.join(commandsDir, wrapper), 'utf8');
           const fetchRoot = target.startsWith('adapters/') ? 'sai/' : 'sai/orchestration/workers/';
           assert.match(source, new RegExp(`Fetch \`@${fetchRoot}${target.replace(/[\\/.-]/g, '\\$&')}`),
             `${sectionName} ${wrapper} should use ${target}`);
          assert.doesNotMatch(source, /Fetch `@skills\/sai-[^\s/]+-worker\/SKILL\.md`/,
            `${sectionName} ${wrapper} should not use a worker skill fetch`);
        }
      }

      for (const [sectionName, targets] of Object.entries(expected)) {
        const base = sectionName === '[Claude Code]' ? claudeBase : opencodeBase;
        const section = parsed[sectionName];
        assert.ok(section, `${sectionName} section should exist`);
        const refs = section['fetch-ref'] || [];
        const refText = refs.map(ref => JSON.stringify(ref));
        for (const target of new Set(targets)) {
          assert.doesNotMatch(JSON.stringify(section['fetch-skill'] || []),
            new RegExp(target.replace(/[\\/.-]/g, '\\$&')),
            `${sectionName} should not classify ${target} as fetch-skill`);
           const installedTarget = target.startsWith('adapters/')
              ? path.join(base, 'sai', ...target.split('/'))
              : path.join(base, 'sai', 'orchestration', 'workers', ...target.split('/'));
           assert.equal(
              fs.existsSync(installedTarget),
              true,
              `${sectionName} should install ${target}`
            );
           if (target.endsWith('-worker.md')) {
             const bindingText = fs.readFileSync(
               path.join(base, 'sai', 'orchestration', 'workers', ...target.split('/')), 'utf8');
             // The worker's agent file carries its contract Fetch; the binding creates it with the caller's first message.
             assert.match(bindingText, /prompt: "<first message>"/, `${sectionName} ${target} creates its worker with its first message`);
             assert.match(
               bindingText,
               sectionName === '[Claude Code]' ? /Agent\(/ : /subagent\(/,
               `${sectionName} ${target} should preserve its dispatch mechanism`
             );
           }
         }

        assert.equal(refText.filter(text => /Fetch `@skills\/sai-.*worker\/SKILL\.md`/.test(text)).length, 0,
          `${sectionName} should contain no active worker skill fetches`);
      }

      for (const [index, folder] of phaseFolders.entries()) {
        for (const base of [claudeBase, opencodeBase]) {
          assert.ok(fs.existsSync(path.join(base, 'sai', 'commands', folder, 'coordinator.md')), `coordinator for ${folder} should be installed`);
          assert.equal(fs.existsSync(path.join(base, 'sai', 'commands', folder, 'command-bootstrap.md')), false,
            `${folder} has no installed command bootstrap`);
        }
      }
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
      fs.rmSync(claudeBase, { recursive: true, force: true });
      fs.rmSync(opencodeBase, { recursive: true, force: true });
    }
  });

  test('Step 2: installed utility body cards resolve with no boot adapter, command runner, or bootstrap', async () => {
    const projectRoot = makeGoodFixture();
    const claudeBase = makeTempDir('sai-dr-boot-claude-');
    const opencodeBase = makeTempDir('sai-dr-boot-opencode-');
    const utilities = ['explore', 'retire-docs', 'retrospective', 'status', 'worktree'];
    try {
      installClaude(claudeBase, { projectPath: projectRoot });
      installOpencode(opencodeBase);

      for (const [base, harness, foreign] of [
        [claudeBase, 'claude', 'opencode'],
        [opencodeBase, 'opencode', 'claude'],
      ]) {
        for (const adapter of [harness, foreign]) {
          assert.equal(fs.existsSync(path.join(base, 'sai', 'adapters', adapter, 'boot.md')), false,
            `${harness} harness must not install the ${adapter} boot adapter`);
        }
        assert.equal(fs.existsSync(path.join(base, 'sai', 'orchestration', 'command-runner.md')), false,
          `${harness} harness must not install the command runner`);
        for (const utility of utilities) {
          assert.ok(fs.existsSync(path.join(base, 'sai', 'commands', utility, 'body.md')),
            `${harness} harness should install the ${utility} utility body card`);
          assert.equal(fs.existsSync(path.join(base, 'sai', 'commands', utility, 'command-bootstrap.md')), false,
            `${harness} harness must not install a ${utility} command bootstrap`);
        }
  for (const name of ['archive', 'backfill']) {
          for (const card of ['coordinator.md', 'worker.md']) {
            assert.ok(fs.existsSync(path.join(base, 'sai', 'commands', name, card)),
              `${harness} harness should install the goal-driven ${name} ${card} card`);
          }
          assert.equal(fs.existsSync(path.join(base, 'sai', 'commands', name, 'command-bootstrap.md')), false,
            `${harness} harness must not install a ${name} command bootstrap`);
        }
        for (const card of ['coordinator.md']) {
          assert.ok(fs.existsSync(path.join(base, 'sai', 'commands', 'deep-review', card)),
            `${harness} harness should install the deep-review ${card} card`);
        }
        assert.ok(fs.existsSync(path.join(base, 'sai', 'commands', 'build', 'coordinator.md')),
          `${harness} harness should install the build coordinator card`);
  for (const card of ['coordinator.md', 'worker.md']) {
          assert.ok(fs.existsSync(path.join(base, 'sai', 'commands', 'commit', card)),
            `${harness} harness should install the goal-driven commit ${card} card`);
        }
        assert.equal(fs.existsSync(path.join(base, 'sai', 'commands', 'commit', 'command-bootstrap.md')), false,
          `${harness} harness must not install a commit command bootstrap`);
        assert.equal(fs.existsSync(path.join(base, 'sai', 'commands', 'commit', 'body.md')), false,
          `${harness} harness must not install the retired commit body card`);
        const buildWrapper = harness === 'claude'
          ? path.join(projectRoot, '.claude', 'commands', 'sai-build.md')
          : path.join(base, 'commands', 'sai-build.md');
        assert.ok(fs.existsSync(buildWrapper), `${harness} harness should install sai-build.md`);
        assert.match(
          fs.readFileSync(buildWrapper, 'utf8'),
          /Fetch `@sai\/commands\/build\/coordinator\.md`/,
          `${harness} sai-build wrapper should resolve the build coordinator`
        );
        for (const card of ['coordinator.md', 'red-worker.md', 'green-worker.md', 'worker-common.md']) {
          assert.ok(fs.existsSync(path.join(base, 'sai', 'commands', 'implement', card)),
            `${harness} harness should install the implement card ${card}`);
        }
        assert.equal(fs.existsSync(path.join(base, 'sai', 'commands', 'apply')), false,
          `${harness} harness must not install the retired apply card set`);
        assert.equal(fs.existsSync(path.join(base, 'sai', 'commands', 'sai-4-apply.md')), false,
          `${harness} harness must not install the flat sai-4-apply.md source`);
      }

      const { code, parsed } = await runDoctor({ projectRoot, claudeBase, opencodeBase });
      assert.equal(code, 0);
      for (const sectionName of ['[Claude Code]', '[Opencode]']) {
        const section = parsed[sectionName];
        assert.ok(section, `${sectionName} section should exist`);
        const refErrors = (section['fetch-ref'] || []).filter(r => r.severity === 'error');
        assert.equal(refErrors.length, 0,
          `${sectionName} should resolve every Fetch reference including the utility body cards and the routed deep-review cards`);
      }
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
      fs.rmSync(claudeBase, { recursive: true, force: true });
      fs.rmSync(opencodeBase, { recursive: true, force: true });
    }
  });

});

const repoRoot = path.join(__dirname, '..');

function positionOf(source, pattern) {
  const match = source.match(pattern);
  assert.ok(match, `expected source to contain ${pattern}`);
  return match.index;
}

// Retired Copilot fetch contract intentionally has no test.

test('matrix worker bindings are the sole active binding inventory for both harnesses', () => {
  const { loadInstallManifest, expandInstallManifest } = require('../bin/install-manifest.js');
  const manifest = loadInstallManifest(repoRoot);
  const phases = ['spec', 'design', 'security', 'performance', 'accessibility', 'commit', 'archive', 'backfill'];
  for (const harness of ['claude', 'opencode']) {
    const destinationRoot = {
      commands: path.join(os.tmpdir(), `sai-matrix-fetch-${harness}-commands`),
      sai: path.join(os.tmpdir(), `sai-matrix-fetch-${harness}-sai`),
      skills: path.join(os.tmpdir(), `sai-matrix-fetch-${harness}-skills`),
      agents: path.join(os.tmpdir(), `sai-matrix-fetch-${harness}-agents`),
      config: os.tmpdir(),
      root: os.tmpdir(),
    };
    const active = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot });
    const bindingNames = active
      .filter(projection => path.relative(destinationRoot.sai, projection.destinationPath)
        .split(path.sep).join('/').startsWith('orchestration/workers/bindings/'))
      .map(projection => path.basename(projection.destinationPath));
    assert.equal(bindingNames.length, 15, `${harness} should project exactly fifteen worker bindings`);
    const phaseBindingNames = bindingNames.filter(name => phases.includes(name.replace(/-worker\.md$/, '')));
    assert.deepEqual(phaseBindingNames.sort(), phases.map(phase => `${phase}-worker.md`).sort(),
      `${harness} phase worker binding names should match the canonical phase matrix`);
    assert.equal(bindingNames.includes('idea-list-render.md'), false,
      `${harness} must not project an idea-list-render matrix binding`);
    const allBindingNames = active
      .filter(projection => path.relative(destinationRoot.sai, projection.destinationPath)
        .split(path.sep).join('/').startsWith('orchestration/workers/bindings/'))
      .map(projection => path.basename(projection.destinationPath));
     assert.equal(allBindingNames.length, 15,
       `${harness} should keep only the fifteen routed worker bindings in the matrix destination`);
     assert.equal(active.some(projection =>
       path.relative(repoRoot, projection.sourcePath).split(path.sep).join('/').startsWith('sai/adapters/')), false,
       `${harness} projects no adapter seam`);
  }
});

const STEP3_FLAT_UTILITY_SOURCES = [
  'sai/commands/sai-4-apply.md',
  'sai/commands/sai-archive.md',
  'sai/commands/sai-backfill.md',
  'sai/commands/sai-commit.md',
  'sai/commands/sai-explore.md',
  'sai/commands/sai-pr.md',
  'sai/commands/sai-status.md',
  'sai/commands/sai-worktree.md',
];
const STEP3_SUPERSEDED_WORKERS = [
  'sai-1-spec-proposal-worker',
  'sai-2-design-worker',
  'sai-3-implementation-worker',
  'sai-5-review-worker',
  'sai-6-security-worker',
  'sai-7-performance-worker',
  'sai-8-accessibility-worker',
];
test('parseFetchRefs reads the backticked, bare, marked, and lowercase directive as the same reference', () => {
  const { parseFetchRefs } = require('../bin/doctor.js');
  const text = [
    'Fetch `@skills/fetch/SKILL.md`',
    'Fetch `@sai/commands/commit/coordinator.md` and follow it exactly.',
    'Also fetch `@sai/policies/remember.md`, then continue.',
    'Fetch @sai/policies/public-chat.md and follow it exactly.',
    'Fetch? `@sai/policies/obstacle-escalation.md`',
    'Otherwise fetch `@commands/sai-<name>.md`.',
  ].join('\n');
  assert.deepEqual(parseFetchRefs(text), [
    'skills/fetch/SKILL.md',
    'sai/commands/commit/coordinator.md',
    'sai/policies/remember.md',
    'sai/policies/public-chat.md',
    'sai/policies/obstacle-escalation.md',
    'commands/sai-<name>.md',
  ]);
});
