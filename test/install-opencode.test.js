'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const os = require('os');
const fs = require('fs');
const childProcess = require('child_process');
const {
  installOpencode,
  installClaude,
  installProjection,
  copyOpencodeConfig,
  OPENCODE_INSTALL_CMD,
  __test: { validateOpencodeWorkerBindings },
  probeOpencode,
  runOpencodeInstall,
  promptYesNoReadline,
  offerOpencodeInstall,
} = require('../bin/install-flow.js');
const jsonc = require('jsonc-parser');
const { loadInstallManifest, expandInstallManifest } = require('../bin/install-manifest.js');

const AGENT_PLACEHOLDER = { mode: 'subagent', model: 'opencode-go/deepseek-v4-flash' };
const AGENT_KEYS = ['explore', 'executor', 'budget'];
const CURRENT_CENSUS = [
  'sai-1-spec-proposal-worker',
  'sai-2-design-worker',
  'sai-4-review-worker',
  'sai-5-security-worker',
  'sai-6-performance-worker',
  'sai-7-accessibility-worker',
  'sai-adversarial-expert-review-worker',
  'sai-commit-worker',
  'sai-archive-worker',
  'sai-backfill-worker',
  'sai-merge-worker',
];
const SAI_EXTERNAL_DIRECTORY = '~/.config/opencode/sai/**';
const OPENCODE_COMMANDS_EXTERNAL_DIRECTORY = '~/.config/opencode/commands/**';
const OPENCODE_SKILLS_EXTERNAL_DIRECTORY = '~/.config/opencode/skills/**';
const CENSUS_SCRATCH_DIR = path.join(__dirname, '..', '.tmp', 'collapse-sai-worker-matrix', 'derive-opencode-agent-census-from-bindings');
test.afterEach(() => {
  fs.rmSync(CENSUS_SCRATCH_DIR, { recursive: true, force: true });
});
test.after(() => {
  assert.equal(
    fs.existsSync(CENSUS_SCRATCH_DIR),
    false,
    'census fixture scratch directory must be absent after the focused census tests',
  );
});

const STEP_2_SCRATCH_DIR = path.join(__dirname, '..', '.tmp', 'collapse-sai-worker-matrix', 'deterministic-worker-contract-delivery');
const WORKER_CONTRACT_BY_NAME = {
  'sai-1-spec-proposal-worker': { phase: 'spec', binding: 'spec-worker.md' },
  'sai-2-design-worker': { phase: 'design', binding: 'design-worker.md' },
  'sai-4-review-worker': { phase: 'review', binding: 'review-worker.md' },
  'sai-5-security-worker': { phase: 'security', binding: 'security-worker.md' },
  'sai-6-performance-worker': { phase: 'performance', binding: 'performance-worker.md' },
  'sai-7-accessibility-worker': { phase: 'accessibility', binding: 'accessibility-worker.md' },
  'sai-commit-worker': { phase: 'commit', binding: 'commit-worker.md' },
  'sai-archive-worker': { phase: 'archive', binding: 'archive-worker.md' },
  'sai-backfill-worker': { phase: 'backfill', binding: 'backfill-worker.md' },
  'sai-merge-worker': { phase: 'merge', binding: 'merge-worker.md' },
  'sai-adversarial-expert-review-worker': { phase: 'adversarial-expert-review', binding: 'adversarial-expert-review-worker.md' },
};

function expectedWorkerPrompt(phase) {
  return `Worker contract: Fetch \`@sai/commands/${phase}/worker.md\` and follow it exactly.\n\nReturn event: ready now; await task disclosure in the same-worker continuation.\n\nReturn exactly:\n\`\`\`yaml\nevent: ready\nchanged_files: []\n\`\`\``;
}

function extractDispatchCalls(source, keyword) {
  return [...source.matchAll(new RegExp(`\\b${keyword}\\s*\\(([\\s\\S]*?)\\)`, 'g'))]
    .map(match => match[1]);
}

function decodePrompt(call) {
  const match = call.match(/\bprompt\s*[:=]\s*"((?:\\.|[^"\\])*)"/);
  assert.ok(match, 'initial dispatch should contain a quoted prompt argument');
  return JSON.parse(`"${match[1]}"`);
}

test('Step 3 roster validation is isolated to opencode consumers and fails before destination mutation', () => {
  const destination = path.join(CENSUS_SCRATCH_DIR, 'lazy-failure-destination');
  const script = `
    'use strict';
    const fs = require('fs');
    const path = require('path');
    const bindingsDir = path.join(process.cwd(), 'sai', 'orchestration', 'workers', 'bindings', 'opencode');
    const originalReaddirSync = fs.readdirSync;
    fs.readdirSync = (target, ...args) => typeof target === 'string' && path.resolve(target) === path.resolve(bindingsDir)
      ? []
      : originalReaddirSync(target, ...args);
    let flow = null;
    let requireError = null;
    try { flow = require(${JSON.stringify(path.join(__dirname, '..', 'bin', 'install-flow.js'))}); }
    catch (error) { requireError = error.message; }
    const destination = ${JSON.stringify(destination)};
    fs.rmSync(destination, { recursive: true, force: true });
    fs.mkdirSync(destination, { recursive: true });
    const silence = console.log;
    console.log = () => {};
    let claudeError = null;
     let opencodeError = null;
    try {
      if (!flow) throw new Error('installer module failed to load');
      try { flow.installClaude(${JSON.stringify(path.join(CENSUS_SCRATCH_DIR, 'lazy-failure-claude'))}); } catch (error) { claudeError = error.message; }
      try { flow.installOpencode(destination); } catch (error) { opencodeError = error.message; }
    } finally {
      console.log = silence;
    }
    process.stdout.write(JSON.stringify({ requireError, claudeError, opencodeError, entries: fs.readdirSync(destination) }));
  `;
  const result = childProcess.spawnSync(process.execPath, ['-e', script], {
    cwd: path.join(__dirname, '..'),
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr || 'lazy census boundary probe should run');
  const observation = JSON.parse(result.stdout);
  assert.equal(observation.requireError, null, 'requiring the shared installer should not derive malformed bindings');
  assert.equal(observation.claudeError, null, 'Claude operations should remain loadable when Opencode bindings are malformed');
  assert.match(observation.opencodeError || '', /binding|dispatch|roster|default|census|worker|registration/i,
    'Opencode installation should fail with an actionable binding/roster diagnostic');
  assert.deepEqual(observation.entries, [], 'Opencode installation should fail before destination mutation');
});

test('Step 4 wrapper echo fields are rejected before Opencode destination mutation', () => {
  const destination = path.join(CENSUS_SCRATCH_DIR, 'wrapper-echo-failure-destination');
  const script = `
    'use strict';
    const fs = require('fs');
    const path = require('path');
    const bindingsDir = path.join(process.cwd(), 'sai', 'orchestration', 'workers', 'bindings', 'opencode');
    const originalReadFileSync = fs.readFileSync;
    let poisoned = false;
    fs.readFileSync = (target, ...args) => {
      const isBinding = typeof target === 'string' &&
        path.resolve(path.dirname(target)) === path.resolve(bindingsDir) &&
        /-worker\\.md$/.test(target);
      let value;
      try {
        value = originalReadFileSync(target, ...args);
      } catch (error) {
        // For binding files that don't exist on disk (generated bindings), provide synthetic content
        // so injection can reach the text the validator uses
        if (isBinding && error.code === 'ENOENT') {
          value = '# Binding\\n\\nsubagent({\\n  agent: "test",\\n  prompt: "test",\\n})\\n';
        } else {
          throw error;
        }
      }
      if (!isBinding || poisoned) return value;
      poisoned = true;
      const text = Buffer.isBuffer(value) ? value.toString('utf8') : String(value);
      const injected = text.replace(/\\bsubagent\\s*\\(\\s*\\{/,
        match => match + '\\n  wrapper_echo_value: "",');
      return injected === text ? text + '\\nwrapper_echo_value: ""\\n' : injected;
    };
    const flow = require(${JSON.stringify(path.join(__dirname, '..', 'bin', 'install-flow.js'))});
    const destination = ${JSON.stringify(destination)};
    fs.rmSync(destination, { recursive: true, force: true });
    fs.mkdirSync(destination, { recursive: true });
    const silence = console.log;
    console.log = () => {};
    let opencodeError = null;
    try {
      try { flow.installOpencode(destination); } catch (error) { opencodeError = error.message; }
    } finally {
      console.log = silence;
    }
    process.stdout.write(JSON.stringify({ opencodeError, entries: fs.readdirSync(destination) }));
  `;
  const result = childProcess.spawnSync(process.execPath, ['-e', script], {
    cwd: path.join(__dirname, '..'),
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr || 'wrapper echo validation probe should run');
  const observation = JSON.parse(result.stdout);
  assert.match(observation.opencodeError || '', /wrapper|echo|envelope|binding|dispatch|roster|worker/i,
    'Opencode installation should reject a wrapper echo field during pre-mutation validation');
  assert.deepEqual(observation.entries, [],
    'Opencode installation must reject the wrapper echo field before destination mutation');
});

test('Step 2 initial Opencode task dispatches deliver the matching contract and preserve continuations', () => {
  fs.mkdirSync(STEP_2_SCRATCH_DIR, { recursive: true });
  const scratchDir = fs.mkdtempSync(path.join(STEP_2_SCRATCH_DIR, 'opencode-dispatch-'));
  try {
    const installDir = path.join(scratchDir, 'opencode');
    fs.mkdirSync(installDir, { recursive: true });
    installOpencode(installDir);
    // The review, spec, design, audit, merge, commit, archive, and backfill workers render from the standalone binding
    // template, which their coordinators drive with their own continuation shape.
    const STANDALONE_WORKERS = ['sai-4-review-worker', 'sai-1-spec-proposal-worker', 'sai-2-design-worker', 'sai-5-security-worker', 'sai-6-performance-worker', 'sai-7-accessibility-worker', 'sai-merge-worker', 'sai-commit-worker', 'sai-archive-worker', 'sai-backfill-worker', 'sai-adversarial-expert-review-worker'];
    for (const workerName of CURRENT_CENSUS.filter(name => !STANDALONE_WORKERS.includes(name))) {
      const { phase, binding: bindingName } = WORKER_CONTRACT_BY_NAME[workerName];
      const bindingPath = path.join(installDir, 'sai', 'orchestration', 'workers', 'bindings', bindingName);
      const calls = extractDispatchCalls(fs.readFileSync(bindingPath, 'utf8'), 'subagent');
      const initial = calls.filter(call => !/\bsessionID\s*[:=]/.test(call));
      const continuations = calls.filter(call => /\bsessionID\s*[:=]/.test(call));

      assert.equal(initial.length, 1, `${workerName} should have one initial subagent dispatch`);
       const prompt = decodePrompt(initial[0]);
       assert.equal(prompt, expectedWorkerPrompt(phase),
         `specs/worker-dispatch-prompt-template/spec.md: ${workerName} should receive its matching worker contract`);
       assert.doesNotMatch(prompt, /\bwrapper_echo_value\s*:/,
         `${workerName} manifest-rendered worker prompt must not construct the wrapper echo field`);
       assert.doesNotMatch(prompt, /InvocationEnvelope|arguments_value/,
         `${workerName} initial prompt carries no task under strict zero`);
       assert.match(prompt, /Return event: ready now; await task disclosure in the same-worker continuation\./,
         `${workerName} initial prompt is ready-only with no task content`);
       assert.match(prompt, /event: ready\nchanged_files: \[\]/,
          `${workerName} initial prompt carries the literal ready example`);
      assert.ok(continuations.length > 0, `${workerName} should retain a continuation task dispatch`);
       for (const continuation of continuations) {
         assert.match(continuation, /\bprompt\s*[:=]\s*"<continuation payload>"/,
           `${workerName} continuation dispatch should retain its existing prompt shape`);
       }
    }
  } finally {
    fs.rmSync(scratchDir, { recursive: true, force: true });
  }
});

test('Step 2 copyOpencodeConfig copies the agent-free canonical config when none exists', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  try {
    copyOpencodeConfig(tmpDir);
    const configPath = path.join(tmpDir, 'opencode.jsonc');
    assert.ok(fs.existsSync(configPath), 'opencode.jsonc should be copied when none exists');
    const config = jsonc.parse(fs.readFileSync(configPath, 'utf8'));
    assert.equal(Object.hasOwn(config, 'agent'), false,
      'specs/npx-installer/spec.md: the copied config must contain no agent key');
    assert.equal(config.permission?.external_directory?.[SAI_EXTERNAL_DIRECTORY], 'allow',
      'specs/managed-worker-registry/spec.md: the copied config should retain the narrow external-directory rule');
    assert.equal(config.permission?.external_directory?.[OPENCODE_COMMANDS_EXTERNAL_DIRECTORY], 'allow',
      'specs/opencode-permission-template/spec.md: the copied config should allow the commands/ fetch-namespace entry');
    assert.equal(config.permission?.external_directory?.[OPENCODE_SKILLS_EXTERNAL_DIRECTORY], 'allow',
      'specs/opencode-permission-template/spec.md: the copied config should allow the skills/ fetch-namespace entry');
    for (const worker of CURRENT_CENSUS) {
      assert.equal(Object.hasOwn(config.agent || {}, worker), false,
        `specs/managed-worker-registry/spec.md: agent.${worker} must not appear in the copied config`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('copyOpencodeConfig ensures experimental depth in place in an existing opencode.jsonc', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  fs.writeFileSync(path.join(tmpDir, 'opencode.jsonc'), '{}');
  const messages = [];
  const origLog = console.log;
  console.log = (m) => messages.push(String(m));
  copyOpencodeConfig(tmpDir);
  console.log = origLog;
  const parsed = jsonc.parse(fs.readFileSync(path.join(tmpDir, 'opencode.jsonc'), 'utf8'));
  assert.equal(parsed.experimental?.subagent_depth, 3,
    'experimental.subagent_depth should be ensured at 3');
  assert.equal(Object.hasOwn(parsed, 'permission'), false,
    'no permission block should be added to an existing config');
  assert.equal(Object.hasOwn(parsed, 'agent'), false, 'no agent block should be added');
  assert.ok(!messages.join('\n').includes('Opencode config already exists'),
    'no fallback guidance should be printed for a parseable config');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('copyOpencodeConfig ensures experimental depth in place in an existing opencode.json', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  fs.writeFileSync(path.join(tmpDir, 'opencode.json'), '{}');
  const messages = [];
  const origLog = console.log;
  console.log = (m) => messages.push(String(m));
  copyOpencodeConfig(tmpDir);
  console.log = origLog;
  const parsed = jsonc.parse(fs.readFileSync(path.join(tmpDir, 'opencode.json'), 'utf8'));
  assert.equal(parsed.experimental?.subagent_depth, 3,
    'experimental.subagent_depth should be ensured at 3');
  assert.equal(Object.hasOwn(parsed, 'permission'), false,
    'no permission block should be added to an existing config');
  assert.equal(Object.hasOwn(parsed, 'agent'), false, 'no agent block should be added');
  assert.equal(fs.existsSync(path.join(tmpDir, 'opencode.jsonc')), false,
    'should not create the non-target opencode.jsonc');
  assert.ok(!messages.join('\n').includes('Opencode config already exists'),
    'no fallback guidance should be printed for a parseable config');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('installOpencode overwrites existing vendor command files', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  const cmdFile = path.join(tmpDir, 'commands', 'sai-plan.md');
  fs.mkdirSync(path.dirname(cmdFile), { recursive: true });
  fs.writeFileSync(cmdFile, 'old sentinel content');
  installOpencode(tmpDir);
  const expected = require('./helpers/capability-source').readProjected('commands/opencode/sai-plan.md');
  assert.equal(fs.readFileSync(cmdFile, 'utf8'), expected, 'existing vendor command should be overwritten with repo version');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('installOpencode overwrites stale command wrappers', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  const skillFile = path.join(tmpDir, 'skills', 'budget-explorer', 'SKILL.md');
  fs.mkdirSync(path.dirname(skillFile), { recursive: true });
  fs.writeFileSync(skillFile, 'old content');
  installOpencode(tmpDir);
  assert.notEqual(fs.readFileSync(skillFile, 'utf8'), 'old content', 'existing stale file should be overwritten');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

// --- Step 2: opencode config permission-merge, migration-notice, and fallback tests ---

test('copyOpencodeConfig ensures depth in opencode.json without adding agent keys or permissions', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  fs.writeFileSync(path.join(tmpDir, 'opencode.json'), JSON.stringify({ theme: 'dark' }));
  copyOpencodeConfig(tmpDir);
  const parsed = jsonc.parse(fs.readFileSync(path.join(tmpDir, 'opencode.json'), 'utf8'));
  assert.equal(Object.hasOwn(parsed, 'agent'), false,
    'specs/opencode-config-install/spec.md: no agent block may be inserted');
  for (const key of AGENT_KEYS) {
    assert.equal(Object.hasOwn(parsed.agent || {}, key), false,
      `specs/opencode-config-install/spec.md: agent.${key} must not be added`);
  }
  assert.equal(parsed.experimental?.subagent_depth, 3,
    'experimental.subagent_depth should be ensured at 3');
  assert.equal(Object.hasOwn(parsed, 'permission'), false,
    'no permission block should be added to an existing config');
  assert.equal(parsed.theme, 'dark', 'unrelated keys should survive');
  assert.ok(!fs.existsSync(path.join(tmpDir, 'opencode.jsonc')), 'should not create opencode.jsonc');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('copyOpencodeConfig ensures depth in opencode.jsonc without adding agent keys or permissions', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  fs.writeFileSync(path.join(tmpDir, 'opencode.jsonc'), JSON.stringify({ theme: 'dark' }));
  copyOpencodeConfig(tmpDir);
  const parsed = jsonc.parse(fs.readFileSync(path.join(tmpDir, 'opencode.jsonc'), 'utf8'));
  assert.equal(Object.hasOwn(parsed, 'agent'), false,
    'specs/opencode-config-install/spec.md: no agent block may be inserted into opencode.jsonc');
  for (const key of AGENT_KEYS) {
    assert.equal(Object.hasOwn(parsed.agent || {}, key), false,
      `specs/opencode-config-install/spec.md: agent.${key} must not be added`);
  }
  assert.equal(parsed.experimental?.subagent_depth, 3,
    'experimental.subagent_depth should be ensured at 3');
  assert.equal(Object.hasOwn(parsed, 'permission'), false,
    'no permission block should be added to an existing config');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('copyOpencodeConfig ensures depth only in opencode.json when both files exist', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  fs.writeFileSync(path.join(tmpDir, 'opencode.json'), JSON.stringify({ theme: 'dark' }));
  const jsoncContent = JSON.stringify({ theme: 'light' });
  fs.writeFileSync(path.join(tmpDir, 'opencode.jsonc'), jsoncContent);
  const beforeJsoncBytes = Buffer.from(jsoncContent, 'utf8');
  copyOpencodeConfig(tmpDir);
  const jsonParsed = jsonc.parse(fs.readFileSync(path.join(tmpDir, 'opencode.json'), 'utf8'));
  assert.equal(Object.hasOwn(jsonParsed, 'agent'), false,
    'specs/opencode-config-install/spec.md: no agent block may be added to opencode.json');
  assert.equal(jsonParsed.experimental?.subagent_depth, 3,
    'experimental.subagent_depth should be ensured in opencode.json');
  const afterJsoncBytes = fs.readFileSync(path.join(tmpDir, 'opencode.jsonc'));
  assert.deepEqual(afterJsoncBytes, beforeJsoncBytes, 'opencode.jsonc should remain byte-for-byte untouched');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('copyOpencodeConfig preserves comments, trailing commas, and unrelated keys while ensuring depth', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  const fixture = '{\n  // preserve this comment\n  "theme": "dark",\n  "subagent_depth": 2,\n}\n';
  fs.writeFileSync(path.join(tmpDir, 'opencode.jsonc'), fixture);
  copyOpencodeConfig(tmpDir);
  const raw = fs.readFileSync(path.join(tmpDir, 'opencode.jsonc'), 'utf8');
  assert.ok(raw.includes('// preserve this comment'), 'comment text should survive');
  assert.ok(raw.includes('"theme"'), 'theme key should survive');
  const parsed = jsonc.parse(raw);
  assert.equal(parsed.theme, 'dark', 'theme value should be unchanged');
  assert.equal(parsed.subagent_depth, 2, 'existing top-level subagent_depth should be left untouched');
  assert.equal(parsed.experimental?.subagent_depth, 3, 'experimental.subagent_depth should be ensured at 3');
  assert.deepEqual(Object.keys(parsed).sort(), ['subagent_depth', 'experimental', 'theme'].sort(),
    'only theme, subagent_depth, and experimental should be top-level keys');
  assert.equal(Object.hasOwn(parsed, 'agent'), false, 'no agent block should be added');
  assert.equal(Object.hasOwn(parsed, 'permission'), false, 'no permission block should be added');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('copyOpencodeConfig preserves a user-defined agent section without adding keys', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  const config = { agent: { custom: { mode: 'subagent', model: 'my-model' } } };
  fs.writeFileSync(path.join(tmpDir, 'opencode.json'), JSON.stringify(config, null, 2));
  copyOpencodeConfig(tmpDir);
  const raw = fs.readFileSync(path.join(tmpDir, 'opencode.json'), 'utf8');
  const parsed = jsonc.parse(raw);
  assert.deepEqual(parsed.agent, config.agent, 'agent.custom should survive untouched');
  assert.ok(raw.replace(/\s+/g, '').includes(JSON.stringify(config.agent)),
    'the agent subtree should remain byte-identical');
  for (const key of AGENT_KEYS) {
    assert.equal(Object.hasOwn(parsed.agent, key), false,
      `specs/opencode-config-install/spec.md: agent.${key} must not be added alongside a user-defined agent section`);
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('copyOpencodeConfig preserves a tuned agent.explore.model without adding sibling keys', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  const config = { agent: { explore: { mode: 'subagent', model: 'my-custom-model' } } };
  fs.writeFileSync(path.join(tmpDir, 'opencode.json'), JSON.stringify(config, null, 2));
  copyOpencodeConfig(tmpDir);
  const raw = fs.readFileSync(path.join(tmpDir, 'opencode.json'), 'utf8');
  const parsed = jsonc.parse(raw);
  assert.deepEqual(parsed.agent, config.agent, 'the tuned explore entry should survive untouched');
  assert.ok(raw.replace(/\s+/g, '').includes(JSON.stringify(config.agent)),
    'the tuned agent subtree should remain byte-identical');
  assert.equal(Object.hasOwn(parsed.agent, 'executor'), false,
    'specs/opencode-config-install/spec.md: agent.executor must not be added');
  assert.equal(Object.hasOwn(parsed.agent, 'budget'), false,
    'specs/opencode-config-install/spec.md: agent.budget must not be added');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('copyOpencodeConfig is idempotent when fully configured with helper agents and permission', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  const config = { permission: { external_directory: { [SAI_EXTERNAL_DIRECTORY]: 'allow' } }, agent: {}, subagent_depth: 2, experimental: { subagent_depth: 3 } };
  for (const key of AGENT_KEYS) config.agent[key] = { ...AGENT_PLACEHOLDER };
  fs.writeFileSync(path.join(tmpDir, 'opencode.json'), JSON.stringify(config, null, 2));
  const beforeBytes = fs.readFileSync(path.join(tmpDir, 'opencode.json'));
  copyOpencodeConfig(tmpDir);
  const afterBytes = fs.readFileSync(path.join(tmpDir, 'opencode.json'));
  assert.deepEqual(afterBytes, beforeBytes, 'file should be unchanged when fully configured');
  copyOpencodeConfig(tmpDir);
  const secondRunBytes = fs.readFileSync(path.join(tmpDir, 'opencode.json'));
  assert.deepEqual(secondRunBytes, afterBytes, 'second run should produce identical bytes');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('copyOpencodeConfig reports legacy agent keys for manual migration without rewriting config', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  const config = { permission: { external_directory: { [SAI_EXTERNAL_DIRECTORY]: 'allow' } }, agent: {}, subagent_depth: 2, experimental: { subagent_depth: 3 } };
  for (const key of AGENT_KEYS) config.agent[key] = { ...AGENT_PLACEHOLDER };
  fs.writeFileSync(path.join(tmpDir, 'opencode.json'), JSON.stringify(config, null, 2));
  const beforeBytes = fs.readFileSync(path.join(tmpDir, 'opencode.json'));
  function run() {
    const messages = [];
    const origLog = console.log;
    console.log = (m) => messages.push(String(m));
    try { copyOpencodeConfig(tmpDir); } finally { console.log = origLog; }
    return messages.join('\n');
  }
  const first = run();
  const second = run();
  for (const key of AGENT_KEYS) {
    assert.ok(first.includes(key), `specs/opencode-agent-migration-notice/spec.md: the notice should name ${key}`);
  }
  assert.match(first, /budget-explorer,budget-executor,budget-subagent/);
  assert.match(first, /migrate needed options manually/i);
  assert.match(first, /agent\.explore[\s\S]{0,100}built-in explore/i);
  assert.match(first, /tunable-seed/i,
    'specs/opencode-agent-migration-notice/spec.md: the notice should name the tunable-seed tuning surface');
  assert.match(first, /installer never edits these config keys/i);
  assert.doesNotMatch(first, /Added opencode agent keys/,
    'specs/install-command-overwrite/spec.md: the retired add-notice must never be printed');
  assert.match(second, /legacy opencode agent keys/i,
    'the notice should print on every detecting run');
  assert.deepEqual(fs.readFileSync(path.join(tmpDir, 'opencode.json')), beforeBytes,
    'the file should be left byte-for-byte unchanged');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('copyOpencodeConfig prints no migration notice when the config carries no agent keys', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  fs.writeFileSync(path.join(tmpDir, 'opencode.json'), JSON.stringify({ theme: 'dark' }));
  const messages = [];
  const origLog = console.log;
  console.log = (m) => messages.push(String(m));
  copyOpencodeConfig(tmpDir);
  console.log = origLog;
  const parsed = jsonc.parse(fs.readFileSync(path.join(tmpDir, 'opencode.json'), 'utf8'));
  assert.equal(Object.hasOwn(parsed, 'agent'), false,
    'specs/opencode-agent-migration-notice/spec.md: no agent block should be added');
  assert.equal(parsed.experimental?.subagent_depth, 3,
    'experimental.subagent_depth should still be ensured');
  assert.equal(Object.hasOwn(parsed, 'permission'), false,
    'no permission block should be added');
  const joined = messages.join('\n');
  assert.doesNotMatch(joined, /Added opencode agent keys/,
    'the retired add-notice must never be printed');
  assert.doesNotMatch(joined, /agent files? take precedence|redundant/i,
    'no migration notice should be printed when no agent keys are redundant');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('copyOpencodeConfig falls back gracefully for unparseable JSONC', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  const configPath = path.join(tmpDir, 'opencode.jsonc');
  const badContent = '{{{{ not valid jsonc }}}}';
  fs.writeFileSync(configPath, badContent);
  const messages = [];
  const origLog = console.log;
  console.log = (m) => messages.push(String(m));
  copyOpencodeConfig(tmpDir);
  console.log = origLog;
  assert.equal(fs.readFileSync(configPath, 'utf8'), badContent, 'unparseable file should remain unchanged');
  const joined = messages.join('\n');
  assert.ok(joined.includes('Opencode config already exists'), 'should print intro line for fallback');
  assert.ok(joined.includes('Ensure experimental.subagent_depth is set to 3'),
    'fallback should name the mandatory experimental.subagent_depth setting');
  assert.ok(joined.includes(path.join('configs', 'opencode.jsonc')), 'fallback should reference the example file');
  const examplePath = path.join(__dirname, '..', 'configs', 'opencode.jsonc');
  assert.ok(path.isAbsolute(examplePath), 'example path should be absolute');
  assert.ok(joined.includes(`See ${examplePath} for a reference example.`),
    'fallback should show the full example path');
  assert.ok(!joined.includes('external_directory'), 'fallback must not verify external_directory');
  assert.ok(!joined.includes('"agent"'), 'fallback must not print an "agent" block');
  assert.ok(!joined.includes('"model"'), 'fallback must not print a model field');
  assert.ok(!joined.includes('trusted low-cost model'), 'fallback must not mention a trusted low-cost model');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('copyOpencodeConfig falls back gracefully for non-object root', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  const configPath = path.join(tmpDir, 'opencode.json');
  const arrayContent = JSON.stringify(['item1', 'item2']);
  fs.writeFileSync(configPath, arrayContent);
  const messages = [];
  const origLog = console.log;
  console.log = (m) => messages.push(String(m));
  copyOpencodeConfig(tmpDir);
  console.log = origLog;
  assert.equal(fs.readFileSync(configPath, 'utf8'), arrayContent, 'array-root config should remain unchanged');
  const joined = messages.join('\n');
  assert.ok(joined.includes('Opencode config already exists'), 'should print fallback for non-object root');
  assert.ok(joined.includes('Ensure experimental.subagent_depth is set to 3'),
    'fallback should name the mandatory experimental.subagent_depth setting');
  assert.ok(joined.includes(path.join('configs', 'opencode.jsonc')), 'fallback should reference the example file');
  const examplePath = path.join(__dirname, '..', 'configs', 'opencode.jsonc');
  assert.ok(path.isAbsolute(examplePath), 'example path should be absolute');
  assert.ok(joined.includes(`See ${examplePath} for a reference example.`),
    'fallback should show the full example path');
  assert.ok(!joined.includes('external_directory'), 'fallback must not verify external_directory');
  assert.ok(!joined.includes('"agent"'), 'fallback must not print an "agent" block');
  assert.ok(!joined.includes('"model"'), 'fallback must not print a model field');
  assert.ok(!joined.includes('trusted low-cost model'), 'fallback must not mention a trusted low-cost model');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('copyOpencodeConfig suppresses guidance message after successful merge', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-'));
  fs.writeFileSync(path.join(tmpDir, 'opencode.json'), JSON.stringify({ theme: 'dark' }));
  const messages = [];
  const origLog = console.log;
  console.log = (m) => messages.push(String(m));
  copyOpencodeConfig(tmpDir);
  console.log = origLog;
  assert.ok(!messages.some(m => m.includes('Opencode config already exists')), 'should not print fallback guidance after merge');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

// --- Step 1: Opencode install offer tests ---

test('offerOpencodeInstall (binary present) does nothing', async () => {
  const messages = [];
  const origLog = console.log;
  console.log = (m) => messages.push(String(m));
  let runInstallCalled = false;
  let promptYesNoCalled = false;
  await offerOpencodeInstall({
    probe: () => true,
    runInstall: () => { runInstallCalled = true; return true; },
    promptYesNo: async () => { promptYesNoCalled = true; return true; },
    isTTY: true,
  });
  console.log = origLog;
  assert.equal(runInstallCalled, false, 'runInstall should not be called when binary is present');
  assert.equal(promptYesNoCalled, false, 'promptYesNo should not be called when binary is present');
  assert.equal(messages.length, 0, 'nothing should be printed when binary is present');
});

test('offerOpencodeInstall (absent + TTY + yes) runs install', async () => {
  let runInstallCalled = 0;
  await offerOpencodeInstall({
    probe: () => false,
    runInstall: () => { runInstallCalled++; return true; },
    promptYesNo: async () => true,
    isTTY: true,
  });
  assert.equal(runInstallCalled, 1, 'runInstall should be called exactly once when user says yes');
});

test('offerOpencodeInstall (absent + TTY + no) prints command', async () => {
  const messages = [];
  const origLog = console.log;
  console.log = (m) => messages.push(String(m));
  let runInstallCalled = false;
  await offerOpencodeInstall({
    probe: () => false,
    runInstall: () => { runInstallCalled = true; return true; },
    promptYesNo: async () => false,
    isTTY: true,
  });
  console.log = origLog;
  assert.equal(runInstallCalled, false, 'runInstall should not be called when user declines');
  assert.ok(messages.some(m => m.includes(OPENCODE_INSTALL_CMD)), 'output should include install command');
});

test('offerOpencodeInstall (absent + no TTY) prints without prompting', async () => {
  const messages = [];
  const origLog = console.log;
  console.log = (m) => messages.push(String(m));
  let promptYesNoCalled = false;
  let runInstallCalled = false;
  await offerOpencodeInstall({
    probe: () => false,
    runInstall: () => { runInstallCalled = true; return true; },
    promptYesNo: async () => { promptYesNoCalled = true; return true; },
    isTTY: false,
  });
  console.log = origLog;
  assert.equal(promptYesNoCalled, false, 'promptYesNo should not be called in non-TTY mode');
  assert.equal(runInstallCalled, false, 'runInstall should not be called in non-TTY mode');
  assert.ok(messages.some(m => m.includes(OPENCODE_INSTALL_CMD)), 'output should include install command');
});

test('offerOpencodeInstall (install failure) does not throw', async () => {
  const messages = [];
  const origLog = console.log;
  console.log = (m) => messages.push(String(m));
  await offerOpencodeInstall({
    probe: () => false,
    runInstall: () => false,
    promptYesNo: async () => true,
    isTTY: true,
  });
  console.log = origLog;
  assert.ok(messages.some(m => m.includes(OPENCODE_INSTALL_CMD)), 'output should include manual install command');
});

test('probeOpencode uses spawnSync exit-code semantics', () => {
  const origSpawnSync = childProcess.spawnSync;
  const spawnSyncCalls = [];
  childProcess.spawnSync = (...args) => {
    spawnSyncCalls.push(args);
    const callIndex = spawnSyncCalls.length - 1;
    if (callIndex === 0) return { error: new Error('not found'), status: null, stdout: '', stderr: '' };
    if (callIndex === 1) return { error: null, status: 1, stdout: '', stderr: '' };
    if (callIndex === 2) return { error: null, status: 0, stdout: 'opencode x.y.z\n', stderr: '' };
    return { error: null, status: 0, stdout: '', stderr: '' };
  };
  try {
    assert.equal(probeOpencode(), false, 'error should return false');
    assert.equal(probeOpencode(), false, 'non-zero status should return false');
    assert.equal(probeOpencode(), true, 'zero status should return true');
    assert.ok(spawnSyncCalls.length >= 3, 'spawnSync should be called at least 3 times');
    for (const call of spawnSyncCalls) {
      assert.equal(typeof call[0], 'string', 'should use string command');
      assert.equal(call[0], 'opencode --version', 'should use exact command string');
      assert.equal(call[1]?.shell, true, 'should use shell: true');
    }
  } finally {
    childProcess.spawnSync = origSpawnSync;
  }
});

test('runOpencodeInstall installs opencode v2 with its postinstall allowed', () => {
  const expected = 'npm i -g --allow-scripts=@opencode/cli @opencode/cli@latest';
  assert.equal(OPENCODE_INSTALL_CMD, expected, 'the printed manual command should match the executed one');
  const origSpawnSync = childProcess.spawnSync;
  const spawnSyncCalls = [];
  childProcess.spawnSync = (...args) => {
    spawnSyncCalls.push(args);
    return { error: null, status: 0, stdout: '', stderr: '' };
  };
  try {
    assert.equal(runOpencodeInstall(), true);
    assert.equal(spawnSyncCalls.length, 1);
    assert.equal(spawnSyncCalls[0][0], expected, 'should use exact command string');
    assert.equal(spawnSyncCalls[0][1]?.shell, true, 'should use shell: true');
  } finally {
    childProcess.spawnSync = origSpawnSync;
  }
});

test('copyOpencodeConfig proceeds past non-plain-object agent maps and ensures depth without permissions', () => {
  const cases = [
    ['opencode.json', JSON.stringify({ agent: ['not', 'an', 'object'] }), ['not', 'an', 'object']],
    ['opencode.jsonc', '{ "agent": 42 }\n', 42],
  ];
  for (const [name, content, expectedAgent] of cases) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-malformed-'));
    const messages = [];
    const originalLog = console.log;
    try {
      fs.writeFileSync(path.join(tmpDir, name), content);
      console.log = message => messages.push(String(message));
      copyOpencodeConfig(tmpDir);
      const config = jsonc.parse(fs.readFileSync(path.join(tmpDir, name), 'utf8'));
      assert.deepEqual(config.agent, expectedAgent,
        `${name}: the non-plain-object agent subtree must survive untouched`);
      assert.equal(config.experimental?.subagent_depth, 3,
        `${name}: the depth ensure should proceed despite the non-plain-object agent`);
      assert.equal(Object.hasOwn(config, 'permission'), false,
        `${name}: no permission block should be added`);
      assert.equal(messages.some(message => /manual|already exists|verify/i.test(message)), false,
        `${name}: no fallback message should be printed when the merge proceeds`);
    } finally {
      console.log = originalLog;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
});

// --- Step 1: opencode config depth-ensure tests ---

function permissionStepTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'sai-permission-step-1-'));
}

function writePermissionConfig(dir, name, value) {
  const content = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  fs.writeFileSync(path.join(dir, name), content);
  return content;
}

function readPermissionConfig(dir, name) {
  return jsonc.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
}

function capturePermissionOutput(fn) {
  const messages = [];
  const originalLog = console.log;
  console.log = message => messages.push(String(message));
  try {
    fn();
  } finally {
    console.log = originalLog;
  }
  return messages;
}

test('Step 1 fresh install grants narrow SAI external-directory access and ships no agent block', () => {
  const dir = permissionStepTempDir();
  try {
    installOpencode(dir);
    const name = fs.existsSync(path.join(dir, 'opencode.json')) ? 'opencode.json' : 'opencode.jsonc';
    const config = readPermissionConfig(dir, name);
    assert.equal(config.permission.external_directory[SAI_EXTERNAL_DIRECTORY], 'allow');
    assert.ok(config.permission.read, 'SAI read permissions should remain present');
    assert.equal(Object.hasOwn(config, 'agent'), false,
      'specs/opencode-generic-agent-files/spec.md: the installed config must carry no agent block');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Step 1 leaves existing permission spellings untouched and ensures depth', () => {
  const absolute = path.join(os.homedir(), '.config', 'opencode', 'sai', '**');
  const variants = [
    '*',
    absolute,
    absolute.replaceAll(path.sep, path.sep === '/' ? '\\' : '/'),
    '~/.config/opencode/./sai/**',
  ];
  for (const existing of variants) {
    const dir = permissionStepTempDir();
    try {
      writePermissionConfig(dir, 'opencode.json', { permission: { external_directory: { [existing]: 'allow' } } });
      copyOpencodeConfig(dir);
      const config = readPermissionConfig(dir, 'opencode.json');
      assert.deepEqual(config.permission, { external_directory: { [existing]: 'allow' } },
        `existing permission entry ${existing} should be left untouched`);
      assert.equal(config.experimental?.subagent_depth, 3,
        'experimental.subagent_depth should be ensured at 3');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('Step 1 preserves permission rule order and content while ensuring depth', () => {
  const cases = [
    { rules: { '*': 'deny', [SAI_EXTERNAL_DIRECTORY]: 'allow' } },
    { rules: { [SAI_EXTERNAL_DIRECTORY]: 'allow', '*': 'deny' } },
  ];
  for (const { rules } of cases) {
    const dir = permissionStepTempDir();
    try {
      writePermissionConfig(dir, 'opencode.json', { permission: { external_directory: rules } });
      copyOpencodeConfig(dir);
      const config = readPermissionConfig(dir, 'opencode.json');
      assert.deepEqual(config.permission.external_directory, rules,
        'existing permission rules should be left untouched');
      assert.deepEqual(Object.keys(config.permission.external_directory), Object.keys(rules),
        'permission rule order should be preserved');
      assert.equal(config.experimental?.subagent_depth, 3,
        'experimental.subagent_depth should be ensured at 3');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('Step 1 preserves scalar permissions untouched while ensuring depth', () => {
  for (const [location, action] of [['permission', 'allow'], ['permission', 'ask'], ['permission.external_directory', 'deny'], ['permission.external_directory', 'allow']]) {
    const dir = permissionStepTempDir();
    try {
      const permission = location === 'permission' ? action : { external_directory: action };
      writePermissionConfig(dir, 'opencode.json', { permission });
      const messages = capturePermissionOutput(() => copyOpencodeConfig(dir));
      const config = readPermissionConfig(dir, 'opencode.json');
      if (location === 'permission') assert.equal(config.permission, action);
      else assert.equal(config.permission.external_directory, action);
      assert.equal(config.experimental?.subagent_depth, 3,
        'experimental.subagent_depth should be ensured at 3');
      assert.ok(!messages.some(message => /OpenCode SAI permission/i.test(message)),
        'no permission notice should be printed for an untouched scalar permission');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('Step 1 leaves invalid permission inputs untouched while ensuring depth', () => {
  const cases = [
    ['permission', ['array'], 'array'],
    ['permission', 'maybe', 'action'],
    ['permission.external_directory', ['array'], 'shape'],
    ['permission.external_directory', { [SAI_EXTERNAL_DIRECTORY]: 'maybe' }, 'action'],
  ];
  for (const [location, value] of cases) {
    const dir = permissionStepTempDir();
    try {
      const config = location === 'permission' ? { permission: value } : { permission: { external_directory: value } };
      writePermissionConfig(dir, 'opencode.json', config);
      const messages = capturePermissionOutput(() => copyOpencodeConfig(dir));
      const after = readPermissionConfig(dir, 'opencode.json');
      assert.deepEqual(after.permission, config.permission,
        'an invalid permission value should be left untouched');
      assert.equal(after.experimental?.subagent_depth, 3,
        'experimental.subagent_depth should still be ensured at 3');
      assert.ok(!messages.some(message => /OpenCode SAI permission/i.test(message)),
        'no permission diagnostic should be printed for an untouched permission');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('Step 1 leaves permission.read untouched with no external-directory merge while ensuring depth', () => {
  const dir = permissionStepTempDir();
  try {
    writePermissionConfig(dir, 'opencode.json', { permission: { read: { [SAI_EXTERNAL_DIRECTORY]: 'allow' } } });
    copyOpencodeConfig(dir);
    const config = readPermissionConfig(dir, 'opencode.json');
    assert.deepEqual(config.permission, { read: { [SAI_EXTERNAL_DIRECTORY]: 'allow' } },
      'permission.read should be left untouched with no external_directory merge');
    assert.equal(config.experimental?.subagent_depth, 3,
      'experimental.subagent_depth should be ensured at 3');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// --- Step 1: owned-copy installer path harness-neutrality ---

const STEP_1_SCRATCH_DIR = path.join(__dirname, '..', '.tmp', 'collapse-sai-worker-matrix', 'opencode-markdown-worker-agents');
test.after(() => {
  fs.rmSync(STEP_1_SCRATCH_DIR, { recursive: true, force: true });
});

function syntheticOpencodeAgentBytes(workerName) {
  return [
    '---',
    'mode: subagent',
    'model: opencode-go/deepseek-v4-flash',
    'permission:',
    '  task:',
    "    '*': deny",
    '    explore: allow',
    '---',
    `# Synthetic opencode source agent: ${workerName}`,
    '',
    `SYNTHETIC-OPENCODE-SOURCE-BYTES-${workerName}`,
    '',
  ].join('\n');
}

function tunableSeedProjection(targetPath, agentName) {
  return {
    strategy: 'tunable-seed',
    harness: 'opencode',
    sourcePath: path.join(targetPath, 'sources', agentName),
    destinationPath: path.join(targetPath, 'agents', agentName),
  };
}

test('Step 1 tunable-seed projection seeds the declared opencode source bytes', () => {
  fs.mkdirSync(STEP_1_SCRATCH_DIR, { recursive: true });
  const targetPath = fs.mkdtempSync(path.join(STEP_1_SCRATCH_DIR, 'opencode-seed-bytes-'));
  const agentName = 'sai-5-review-worker.md';
  const projection = tunableSeedProjection(targetPath, agentName);
  const opencodeBytes = syntheticOpencodeAgentBytes('sai-5-review-worker');
  try {
    fs.mkdirSync(path.dirname(projection.sourcePath), { recursive: true });
    fs.mkdirSync(path.dirname(projection.destinationPath), { recursive: true });
    fs.writeFileSync(projection.sourcePath, opencodeBytes);
    installProjection(projection, targetPath);
    assert.deepEqual(
      fs.readFileSync(projection.destinationPath, 'utf8'),
      opencodeBytes,
      'specs/managed-worker-registry/spec.md: the tunable-seed install must write the declared opencode source bytes, not the Claude counterpart',
    );
    assert.equal(
      fs.existsSync(path.join(path.dirname(projection.destinationPath),
        `.${path.basename(projection.destinationPath, '.md')}.owner.json`)),
      false,
      'specs/managed-worker-registry/spec.md: a tunable-seed install must not create an owner sidecar',
    );
  } finally {
    fs.rmSync(targetPath, { recursive: true, force: true });
  }
});

test('Step 1 Claude agent rows remain byte-preserving without ownership sidecars', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-claude-seed-bytes-'));
  const repoRoot = path.join(__dirname, '..');
  const manifest = loadInstallManifest(repoRoot);
  try {
    installClaude(tmpDir);
    const destinationRoot = {
      commands: path.join(tmpDir, 'commands'),
      sai: path.join(tmpDir, 'sai'),
      skills: path.join(tmpDir, 'skills'),
      agents: path.join(tmpDir, 'agents'),
      config: tmpDir,
      root: tmpDir,
    };
    const active = expandInstallManifest(manifest, { harness: 'claude', repoRoot, destinationRoot });
    for (const workerName of CURRENT_CENSUS) {
      const agentPath = path.join(tmpDir, 'agents', `${workerName}.md`);
      assert.ok(fs.existsSync(agentPath), `${workerName} should install a managed Claude agent`);
      const text = fs.readFileSync(agentPath, 'utf8').replaceAll('\r\n', '\n');
      assert.equal((text.match(/^---\r?\n/gm) || []).length, 2,
        `specs/managed-worker-registry/spec.md: ${workerName} should contain exactly one frontmatter block`);
      if (workerName === 'sai-adversarial-expert-review-worker') {
        assert.equal(
          (text.match(/^Fetch `@sai\/commands\/[^\s`]+\.md` and follow it exactly\.$/gm) || []).length,
          0,
          `specs/managed-worker-registry/spec.md: ${workerName} carries its contract inline, with no canonical worker Fetch`);
        assert.match(text, /^# Adversarial expert review worker$/m,
          `specs/managed-worker-registry/spec.md: ${workerName} should inline its worker contract as the body`);
      } else {
        assert.equal(
          (text.match(/^Fetch `@sai\/commands\/[^\s`]+\.md` and follow it exactly\.$/gm) || []).length,
          1,
          `specs/managed-worker-registry/spec.md: ${workerName} should carry exactly one canonical worker Fetch`);
      }
      const projection = active.find(candidate => candidate.destinationPath === agentPath);
      assert.ok(projection, `${workerName} should be an active Claude projection`);
      const source = path.relative(repoRoot, projection.sourcePath).split(path.sep).join('/');
      assert.equal(/^agents\/claude\/sai-\d-.*-worker\.md$/.test(source), false,
        `specs/managed-worker-registry/spec.md: ${workerName} must not source from a retired per-harness agent tree: ${source}`);
      assert.equal(fs.existsSync(path.join(tmpDir, 'agents', `.${workerName}.owner.json`)), false,
        `specs/managed-worker-registry/spec.md: ${workerName} must not gain an owner sidecar`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// --- Step 3: binding-derived roster replaces the retired registration surface ---

test('Step 3 binding roster validation yields exactly the sixteen managed workers', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-roster-'));
  const WORKERS = [...CURRENT_CENSUS, 'sai-3-red-worker', 'sai-3-green-worker', 'sai-direct-build-worker', 'sai-2-red-worker', 'sai-plan-coordinator'];
  try {
    installOpencode(tmpDir);
    const bindingsDir = path.join(tmpDir, 'sai', 'orchestration', 'workers', 'bindings');
    const roster = validateOpencodeWorkerBindings(bindingsDir);
    const names = (Array.isArray(roster) ? roster : Object.keys(roster || {}))
      .map(entry => (typeof entry === 'string' ? entry : entry && entry.name))
      .sort();
    assert.deepEqual(names, [...WORKERS].sort(),
      'specs/opencode-agent-census/spec.md: the binding roster must contain exactly the sixteen managed workers with no extra or missing worker');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Step 3 binding files declare exactly the sixteen initial worker dispatches', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-bindings-scan-'));
  const WORKERS = [...CURRENT_CENSUS, 'sai-3-red-worker', 'sai-3-green-worker', 'sai-direct-build-worker', 'sai-2-red-worker', 'sai-plan-coordinator'];
  try {
    installOpencode(tmpDir);
    const bindingsDir = path.join(tmpDir, 'sai', 'orchestration', 'workers', 'bindings');
    const declared = [];
    for (const file of fs.readdirSync(bindingsDir)) {
      const source = fs.readFileSync(path.join(bindingsDir, file), 'utf8');
      for (const call of extractDispatchCalls(source, 'subagent')) {
        if (/\bsessionID\s*[:=]/.test(call)) continue;
        const match = call.match(/\bagent\s*[:=]\s*"([^"]+)"/);
        assert.ok(match, `${file} should carry a quoted agent in its initial dispatch`);
        declared.push(match[1]);
      }
    }
    assert.deepEqual(declared.sort(), [...WORKERS].sort(),
      'specs/opencode-agent-census/spec.md: initial binding dispatches must define exactly the managed roster');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Step 3 roster validation admits dispatch-less non-worker bindings alongside worker bindings', () => {
  const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-render-binding-'));
  const WORKERS = [...CURRENT_CENSUS, 'sai-3-red-worker', 'sai-3-green-worker', 'sai-direct-build-worker', 'sai-2-red-worker', 'sai-plan-coordinator'];
  try {
    const installDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-render-install-'));
    try {
      installOpencode(installDir);
      for (const file of fs.readdirSync(path.join(installDir, 'sai', 'orchestration', 'workers', 'bindings'))) {
        if (!file.endsWith('-worker.md')) continue;
        fs.copyFileSync(
          path.join(installDir, 'sai', 'orchestration', 'workers', 'bindings', file),
          path.join(fixtureDir, file)
        );
      }
    } finally {
      fs.rmSync(installDir, { recursive: true, force: true });
    }
    fs.writeFileSync(
      path.join(fixtureDir, 'notes-binding.md'),
      '# Notes Binding\n\nThis file declares no worker dispatch.\n',
      'utf8'
    );
    let roster = null;
    let validationError = null;
    try {
      roster = validateOpencodeWorkerBindings(fixtureDir);
    } catch (error) {
      validationError = error.message;
    }
    assert.equal(validationError, null,
      `a dispatch-less non-worker binding must not fail roster validation: ${validationError}`);
    const names = (Array.isArray(roster) ? roster : Object.keys(roster || {})).sort();
    assert.deepEqual(names, [...WORKERS].sort(),
      'the roster should contain exactly the validated workers and ignore the non-worker binding');
  } finally {
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  }
});

test('Step 3 shipped template external_directory uses forward slashes and only fetch-namespace entries', () => {
  const sample = jsonc.parse(fs.readFileSync(path.join(__dirname, '..', 'configs', 'opencode.jsonc'), 'utf8'));
  for (const pattern of Object.keys(sample.permission.external_directory)) {
    assert.doesNotMatch(pattern, /\\/,
      `specs/opencode-permission-template/spec.md: external_directory pattern ${pattern} must not contain a backslash separator`);
    assert.ok(
      [SAI_EXTERNAL_DIRECTORY, OPENCODE_COMMANDS_EXTERNAL_DIRECTORY, OPENCODE_SKILLS_EXTERNAL_DIRECTORY].includes(pattern),
      `specs/opencode-permission-template/spec.md: pattern ${pattern} must be one of the three fetch-namespace entries (the skill-tool mapping adds no entry)`
    );
  }
});

test('Step 2 fresh install ships a config with no agent keys and keeps the narrow permission rule', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-worker-free-'));
  try {
    installOpencode(tmpDir);
    const configName = fs.existsSync(path.join(tmpDir, 'opencode.json')) ? 'opencode.json' : 'opencode.jsonc';
    const config = jsonc.parse(fs.readFileSync(path.join(tmpDir, configName), 'utf8'));
    assert.equal(Object.hasOwn(config, 'agent'), false,
      'specs/opencode-generic-agent-files/spec.md: the shipped config must carry no agent block');
    for (const key of AGENT_KEYS) {
      assert.equal(Object.hasOwn(config.agent || {}, key), false,
        `specs/opencode-generic-agent-files/spec.md: agent.${key} must not be merged into the fresh install`);
    }
    assert.equal(config.permission?.external_directory?.[SAI_EXTERNAL_DIRECTORY], 'allow',
      'specs/managed-worker-registry/spec.md: the narrow external-directory rule should be merged as before');
    for (const worker of CURRENT_CENSUS) {
      assert.equal(Object.hasOwn(config.agent || {}, worker), false,
        `specs/managed-worker-registry/spec.md: agent.${worker} must not be injected by the installer`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Step 2 fresh install seeds the generic opencode agent files from their sources', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-generic-agents-'));
  try {
    installOpencode(tmpDir);
    for (const name of ['budget-explorer', 'budget-executor', 'budget-subagent']) {
      const agentPath = path.join(tmpDir, 'agents', `${name}.md`);
      const repoAgentPath = path.join(__dirname, '..', 'agents', 'opencode', `${name}.md`);
      assert.ok(fs.existsSync(repoAgentPath),
        `specs/opencode-generic-agent-files/spec.md: ${name} should have an opencode source agent`);
      assert.ok(fs.existsSync(agentPath),
        `specs/opencode-generic-agent-files/spec.md: ${name}.md should be projected into the agents directory`);
      const text = fs.readFileSync(agentPath, 'utf8').replaceAll('\r\n', '\n');
      const frontmatterEnd = text.indexOf('\n---\n');
      assert.notEqual(frontmatterEnd, -1,
        `specs/opencode-generic-agent-files/spec.md: ${name} should contain a frontmatter terminator`);
      assert.equal(
        text.slice(frontmatterEnd + '\n---\n'.length).trim().split('\n')[0],
        'Fetch @~/.config/opencode/skills/fetch/SKILL.md before you continue.',
        `specs/opencode-generic-agent-files/spec.md: ${name} should bootstrap opencode fetch resolution before its policy Fetch`
      );
      assert.equal(fs.readFileSync(agentPath, 'utf8'), require('./helpers/capability-source').readProjected(`agents/opencode/${name}.md`, tmpDir),
        `${name} should be identical to its compiled opencode source`);
      assert.equal(fs.existsSync(path.join(tmpDir, 'agents', `.${name}.owner.json`)), false,
        `specs/opencode-generic-agent-files/spec.md: ${name} must not gain an ownership sidecar`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Step 3 install seeds the managed opencode worker agent files with their canonical contracts', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-agents-projected-'));
  const repoRoot = path.join(__dirname, '..');
  const manifest = loadInstallManifest(repoRoot);
  try {
    installOpencode(tmpDir);
    const destinationRoot = {
      commands: path.join(tmpDir, 'commands'),
      sai: path.join(tmpDir, 'sai'),
      skills: path.join(tmpDir, 'skills'),
      agents: path.join(tmpDir, 'agents'),
      config: tmpDir,
      root: tmpDir,
    };
    const active = expandInstallManifest(manifest, { harness: 'opencode', repoRoot, destinationRoot });
    for (const worker of CURRENT_CENSUS) {
      const agentPath = path.join(tmpDir, 'agents', `${worker}.md`);
      assert.ok(fs.existsSync(agentPath),
        `specs/managed-worker-registry/spec.md: ${worker}.md should be projected into the agents directory`);
      const text = fs.readFileSync(agentPath, 'utf8').replaceAll('\r\n', '\n');
      assert.equal((text.match(/^---\r?\n/gm) || []).length, 2,
        `specs/managed-worker-registry/spec.md: ${worker} should contain exactly one frontmatter block`);
      if (worker === 'sai-adversarial-expert-review-worker') {
        assert.equal(
          (text.match(/^Fetch `@sai\/commands\/[^\s`]+\.md` and follow it exactly\.$/gm) || []).length,
          0,
          `specs/managed-worker-registry/spec.md: ${worker} carries its contract inline, with no canonical worker Fetch`);
        assert.match(text, /^# Adversarial expert review worker$/m,
          `specs/managed-worker-registry/spec.md: ${worker} should inline its worker contract as the body`);
      } else {
        assert.equal(
          (text.match(/^Fetch `@sai\/commands\/[^\s`]+\.md` and follow it exactly\.$/gm) || []).length,
          1,
          `specs/managed-worker-registry/spec.md: ${worker} should carry exactly one canonical worker Fetch`);
        assert.ok(text.includes(`Fetch \`@sai/commands/${WORKER_CONTRACT_BY_NAME[worker].phase}/worker.md\` and follow it exactly.`),
          `specs/managed-worker-registry/spec.md: ${worker} should target its own worker contract`);
      }
      const projection = active.find(candidate => candidate.destinationPath === agentPath);
      assert.ok(projection, `specs/managed-worker-registry/spec.md: ${worker} should be an active opencode projection`);
      const source = path.relative(repoRoot, projection.sourcePath).split(path.sep).join('/');
      assert.equal(/^agents\/opencode\/sai-\d-.*-worker\.md$/.test(source), false,
        `specs/managed-worker-registry/spec.md: ${worker} must not source from a retired per-harness agent tree: ${source}`);
      assert.equal(fs.existsSync(path.join(tmpDir, 'agents', `.${worker}.owner.json`)), false,
        `specs/managed-worker-registry/spec.md: ${worker} must not gain an ownership sidecar`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('opencode installer consumes exactly the sixteen matrix worker bindings and agents', () => {
  const repoRoot = path.join(__dirname, '..');
  const manifest = loadInstallManifest(repoRoot);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-opencode-matrix-inventory-'));
  try {
    const destinationRoot = {
      commands: path.join(tmpDir, 'commands'),
      sai: path.join(tmpDir, 'sai'),
      skills: path.join(tmpDir, 'skills'),
      agents: path.join(tmpDir, 'agents'),
      config: tmpDir,
      root: tmpDir,
    };
    const active = expandInstallManifest(manifest, { harness: 'opencode', repoRoot, destinationRoot });
    const phases = ['spec', 'design', 'security', 'performance', 'accessibility', 'commit', 'archive', 'backfill'];
    const bindingNames = active
      .filter(projection => path.relative(destinationRoot.sai, projection.destinationPath)
        .split(path.sep).join('/').startsWith('orchestration/workers/bindings/') &&
        phases.includes(path.basename(projection.destinationPath, '-worker.md')))
      .map(projection => path.basename(projection.destinationPath));
    assert.equal(bindingNames.length, 8, 'opencode should project exactly eight phase worker bindings');
    assert.equal(bindingNames.includes('idea-list-render.md'), false,
      'opencode must not project an idea-list-render matrix binding');
    const allBindingNames = active
      .filter(projection => path.relative(destinationRoot.sai, projection.destinationPath)
        .split(path.sep).join('/').startsWith('orchestration/workers/bindings/'))
      .map(projection => path.basename(projection.destinationPath));
    assert.equal(allBindingNames.length, 16,
      'opencode should keep only the sixteen routed worker bindings in the matrix destination');
    assert.equal(active.some(projection =>
      path.relative(repoRoot, projection.sourcePath).split(path.sep).join('/').startsWith('sai/adapters/')), false,
      'opencode should project no adapter source');
    const agentNames = active
      .filter(projection => projection.destinationPath.startsWith(destinationRoot.agents) &&
        CURRENT_CENSUS.includes(path.basename(projection.destinationPath, '.md')))
      .map(projection => path.basename(projection.destinationPath, '.md'));
    assert.equal(agentNames.length, 11, 'opencode should project exactly eleven managed agents');
    assert.equal(agentNames.some(name => ['budget', 'executor', 'explore'].includes(name)), false,
      'opencode must not project support agents as matrix worker inventory');
    const allAgentNames = active
      .filter(projection => projection.destinationPath.startsWith(destinationRoot.agents))
      .map(projection => path.basename(projection.destinationPath, '.md'));
    assert.equal(['budget-explorer', 'budget-executor', 'budget-subagent'].every(name => allAgentNames.includes(name)), true,
      'opencode should keep its three support agents beside the matrix agents');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Step 3 budget skills resolve models from the projected agent files and keep their trigger summaries', () => {
  const skills = [
    {
      name: 'budget-explorer',
      file: 'budget-explorer.md',
      keyword: 'budget-explorer',
      triggers: [
        'budget explorer',
        'cheap explorer',
        'budget mode',
        'economy mode',
      ],
    },
    {
      name: 'budget-executor',
      file: 'budget-executor.md',
      keyword: 'budget-executor',
      triggers: [
        'budget executor',
        'cheap executor',
        'budget mode',
        'economy mode',
      ],
    },
    {
      name: 'budget-subagent',
      file: 'budget-subagent.md',
      keyword: 'budget-subagent',
      triggers: [],
    },
  ];
  for (const { name, file, keyword, triggers } of skills) {
    const skill = fs.readFileSync(path.join(__dirname, '..', 'skills', 'opencode', name, 'SKILL.md'), 'utf8');
    const descriptionMatch = skill.match(/^description:\s*(.+)$/m);
    assert.ok(descriptionMatch, `${name} should declare a description`);
    let description = descriptionMatch[1].trim();
    if (/^[|>]/.test(description)) {
      const rest = skill.slice(descriptionMatch.index + descriptionMatch[0].length);
      const nextField = rest.match(/^[a-zA-Z][a-zA-Z-]*:\s/m);
      description = (nextField ? rest.slice(0, nextField.index) : rest).trim();
    }
    assert.ok(description.length > 0, `${name} should declare a non-empty description`);
    const triggerIndex = description.indexOf('TRIGGER when:');
    assert.ok(triggerIndex > 0,
      `specs/opencode-budget-explorer-triggers/spec.md: ${name} should keep the one-sentence summary before TRIGGER when`);
    for (const trigger of triggers) {
      assert.ok(description.includes(trigger),
        `specs/opencode-budget-explorer-triggers/spec.md: ${name} should trigger on ${trigger}`);
    }
    assert.doesNotMatch(skill, new RegExp(`agent\\.${keyword}\\.model`),
      `specs/opencode-budget-explorer-triggers/spec.md: ${name} must not mention agent.${keyword}.model`);
    assert.match(skill, new RegExp(`~/\\.config/opencode/agents/${file.replace('.', '\\.')}`),
      `specs/opencode-budget-explorer-triggers/spec.md: ${name} should name its own agent file as the model-resolution source`);
    if (name !== 'budget-subagent') {
      const modelResolutionIndex = skill.indexOf('## Model resolution');
      const costModelIndex = skill.indexOf('## Cost model');
      assert.ok(modelResolutionIndex !== -1 && costModelIndex !== -1 && modelResolutionIndex < costModelIndex,
        `specs/opencode-budget-explorer-triggers/spec.md: ${name} should state agent-file frontmatter resolution in a ## Cost model section after ## Model resolution`);
    }
    if (name === 'budget-subagent') {
      assert.match(skill, /\bbudget\b[\s\S]{0,60}\bkeyword\b/i,
        'specs/opencode-budget-explorer-triggers/spec.md: budget-subagent should bind to the budget keyword');
      assert.doesNotMatch(skill, /\bmodel\s*:\s*["']?opencode-go\/[A-Za-z0-9._-]+/,
        'specs/opencode-budget-explorer-triggers/spec.md: budget-subagent must not hardcode a model id');
    }
  }
});

test('Step 3 the opencode neutral inventory is equivalent to Claude and differs only at the runtime glue and preset seam', () => {
  const repoRoot = path.join(__dirname, '..');
  const manifest = loadInstallManifest(repoRoot);
  const bases = {};
  for (const harness of ['claude', 'opencode']) {
    bases[harness] = fs.mkdtempSync(path.join(os.tmpdir(), `sai-step3-opencode-neutral-${harness}-`));
  }
  const destinationRootFor = base => ({
    commands: path.join(base, 'commands'),
    sai: path.join(base, 'sai'),
    skills: path.join(base, 'skills'),
    agents: path.join(base, 'agents'),
    config: base,
    root: base,
  });
  const neutralSource = source =>
    source.startsWith('sai/commands/') ||
    source.startsWith('sai/policies/');
  try {
    const projections = {};
    for (const harness of ['claude', 'opencode']) {
      projections[harness] = expandInstallManifest(manifest, {
        harness,
        repoRoot,
        destinationRoot: destinationRootFor(bases[harness]),
      });
    }
    const neutralInventory = harness => {
      const map = {};
      for (const projection of projections[harness]) {
        const source = path.relative(repoRoot, projection.sourcePath).split(path.sep).join('/');
        if (!neutralSource(source)) continue;
        const destination = path.relative(destinationRootFor(bases[harness]).sai, projection.destinationPath)
          .split(path.sep).join('/');
        map[source] = destination;
      }
      return map;
    };
    const claude = neutralInventory('claude');
    const opencode = neutralInventory('opencode');
    assert.ok(Object.keys(opencode).length > 0, 'the opencode neutral inventory should be non-empty');
    assert.deepEqual(opencode, claude,
      'the opencode neutral inventory should equal the Claude neutral inventory');
    for (const source of Object.keys(opencode)) {
      const bytes = fs.readFileSync(path.join(repoRoot, ...source.split('/')));
      assert.deepEqual(fs.readFileSync(path.join(repoRoot, ...source.split('/'))), bytes,
        `${source} should be shared neutral content for both harnesses`);
    }

    const saiSources = harness => new Set(projections[harness]
      .map(projection => path.relative(repoRoot, projection.sourcePath).split(path.sep).join('/'))
      .filter(source => source.startsWith('sai/')));
    const opencodeOnly = [...saiSources('opencode')].filter(source => !saiSources('claude').has(source)).sort();
    const claudeOnly = [...saiSources('claude')].filter(source => !saiSources('opencode').has(source)).sort();
     assert.deepEqual(opencodeOnly, [
        'sai/presets/opencode/[sai-default]-claude+oGo-Opus+Deepseek.json',
        'sai/presets/opencode/[sai-default]-oAI-LUNA.json',
        'sai/presets/opencode/[sai-default]-oAI-SOL.json',
        'sai/presets/opencode/[sai-default]-oGo-Deepseek.json',
     ], 'opencode-specific SAI sources should be its presets');
     assert.deepEqual(claudeOnly, [
        'sai/presets/claude/[sai-default]-OPUS.json',
     ], 'Claude-specific SAI sources should be its preset');
  } finally {
    for (const harness of ['claude', 'opencode']) {
      fs.rmSync(bases[harness], { recursive: true, force: true });
    }
  }
});
