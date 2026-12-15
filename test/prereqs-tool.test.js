'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { spawnSync } = require('child_process');

const { commandCheck, SCHEMA_LINE } = require('../sai/tools/prereqs.js');

const REPO_ROOT = path.join(__dirname, '..');
const TOOL = path.join(REPO_ROOT, 'sai', 'tools', 'prereqs.js');
const POLICY = path.join(REPO_ROOT, 'sai', 'policies', 'prereqs-check.md');

const LITERALS = [
  'openspec CLI not found. Install it first: https://github.com/Fission-AI/OpenSpec',
  'OpenSpec not initialized in this project. Run: openspec init',
  'openspec/config.yaml does not declare `schema: sai-workflow`. The sai commands require this schema. Add `schema: sai-workflow` to the top of openspec/config.yaml.',
];

function tool(args, cwd) {
  const result = spawnSync(process.execPath, [TOOL, ...args], { cwd, encoding: 'utf8' });
  let payload = null;
  if (result.stdout.trim() && args.includes('--json')) {
    try {
      payload = JSON.parse(result.stdout);
    } catch (err) {
      assert.fail(`tool stdout was not JSON: ${result.stdout}`);
    }
  }
  return { status: result.status, payload, stdout: result.stdout, stderr: result.stderr };
}

function makeProject() {
  return fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sai-prereqs-'));
}

function cleanup(root) {
  fs.rmSync(root, { recursive: true, force: true });
}

test('a missing openspec/ directory halts on the dir check', () => {
  const root = makeProject();
  try {
    const payload = commandCheck(root);
    // The CLI check may pass or fail depending on the machine; either way the
    // verdict is halt and the first failing check is the one reported.
    assert.equal(payload.verdict, 'halt');
    assert.equal(payload.ok, false);
    assert.ok(['cli', 'dir'].includes(payload.failed_check));
    if (payload.failed_check === 'dir') {
      assert.equal(payload.reason, 'openspec-dir-missing');
      assert.match(payload.message, /does not exist/);
    }
  } finally {
    cleanup(root);
  }
});

test('an openspec/config.yaml without the schema line halts on the schema check', () => {
  const root = makeProject();
  try {
    fs.mkdirSync(path.join(root, 'openspec'));
    fs.writeFileSync(path.join(root, 'openspec', 'config.yaml'), 'schema: something-else\n');
    const payload = commandCheck(root);
    assert.equal(payload.verdict, 'halt');
    if (payload.failed_check === 'schema') {
      assert.equal(payload.reason, 'schema-not-declared');
    }
  } finally {
    cleanup(root);
  }
});

test('the schema pattern accepts the declared line and rejects near misses', () => {
  assert.ok(SCHEMA_LINE.test('version: 1\nschema: sai-workflow\n'));
  assert.ok(SCHEMA_LINE.test('schema:   sai-workflow  \nother: x\n'));
  assert.ok(!SCHEMA_LINE.test('schema: sai-workflow-extended\n'));
  assert.ok(!SCHEMA_LINE.test('# schema: sai-workflow\n'));
  assert.ok(!SCHEMA_LINE.test('nested:\n  schema: sai-workflow\n'));
});

test('the tool never reports a remediation literal — the caller owns the phrasing', () => {
  const root = makeProject();
  try {
    const payload = commandCheck(root);
    const serialized = JSON.stringify(payload);
    for (const literal of LITERALS) {
      assert.ok(!serialized.includes(literal), 'the tool must report which check failed, not how to phrase it');
    }
  } finally {
    cleanup(root);
  }
});

test('a failed check exits 1 with a JSON halt payload', () => {
  const root = makeProject();
  try {
    const result = tool(['check', '--json', '--require-openspec-skills', 'claude', '--cwd', root], REPO_ROOT);
    assert.equal(result.status, 1);
    assert.equal(result.payload.verdict, 'halt');
    assert.equal(result.payload.action, 'check');
    assert.ok(typeof result.payload.message === 'string' && result.payload.message.length > 0);
  } finally {
    cleanup(root);
  }
});

test('the retired harness flag is accepted and ignored, with or without a value', () => {
  const root = makeProject();
  try {
    makeOpenSpecProject(root);
    for (const args of [
      ['check', '--json', '--cwd', root],
      ['check', '--json', '--cwd', root, '--require-openspec-skills', 'claude'],
      ['check', '--json', '--cwd', root, '--require-openspec-skills', 'opencode'],
      ['check', '--require-openspec-skills', '--json', '--cwd', root],
      ['check', '--json', '--cwd', root, '--require-openspec-skills=vscode'],
    ]) {
      const result = tool(args, REPO_ROOT);
      if (result.payload && result.payload.failed_check === 'cli') continue; // openspec binary not installed on this machine
      assert.equal(result.status, 0, `expected exit 0 for ${args.join(' ')}`);
      assert.equal(result.payload.verdict, 'pass');
    }
  } finally {
    cleanup(root);
  }
});

test('the tool checks only the three OpenSpec preconditions and exports no skills check', () => {
  const toolModule = require('../sai/tools/prereqs.js');
  assert.deepEqual(toolModule.CHECKS, ['cli', 'dir', 'schema']);
  assert.equal(toolModule.checkSkills, undefined, 'the skills check is retired');
  assert.equal(toolModule.REQUIRED_SKILLS, undefined, 'no required skill list remains');

  const root = makeProject();
  try {
    makeOpenSpecProject(root);
    const result = tool(['check', '--json', '--cwd', root], REPO_ROOT);
    if (result.payload && result.payload.failed_check === 'cli') return; // openspec binary not installed on this machine
    assert.equal(result.status, 0);
    assert.deepEqual(result.payload.checks.map((check) => check.id), ['cli', 'dir', 'schema']);
    assert.ok(result.payload.checks.every((check) => check.passed));
  } finally {
    cleanup(root);
  }
});

test('a missing directory still halts with the checks that ran, in order', () => {
  const root = makeProject();
  try {
    const payload = commandCheck(root);
    assert.equal(payload.verdict, 'halt');
    if (payload.failed_check === 'cli') assert.deepEqual(payload.checks.map((check) => check.id), ['cli']);
    if (payload.failed_check === 'dir') assert.deepEqual(payload.checks.map((check) => check.id), ['cli', 'dir']);
  } finally {
    cleanup(root);
  }
});

function makeOpenSpecProject(root) {
  fs.mkdirSync(path.join(root, 'openspec'), { recursive: true });
  fs.writeFileSync(path.join(root, 'openspec', 'config.yaml'), 'schema: sai-workflow\n');
}

test('a project passing the three checks reports pass whether or not an OpenSpec skill is installed', () => {
  const root = makeProject();
  try {
    makeOpenSpecProject(root);
    const bare = tool(['check', '--json', '--cwd', root], REPO_ROOT);
    if (bare.payload && bare.payload.failed_check === 'cli') return; // openspec binary not installed on this machine
    assert.equal(bare.status, 0);
    assert.equal(bare.payload.verdict, 'pass');

    fs.mkdirSync(path.join(root, '.claude', 'skills', 'openspec-explore'), { recursive: true });
    fs.writeFileSync(path.join(root, '.claude', 'skills', 'openspec-explore', 'SKILL.md'), 'x\n');
    const withSkill = tool(['check', '--json', '--cwd', root], REPO_ROOT);
    assert.equal(withSkill.status, 0);
    assert.deepEqual(withSkill.payload.checks.map((check) => check.id), ['cli', 'dir', 'schema']);
  } finally {
    cleanup(root);
  }
});

test('usage errors exit 2 and print nothing on stdout that looks like a verdict', () => {
  for (const args of [['bogus', '--json'], ['check', 'extra', '--json'], ['check', '--nope']]) {
    const result = tool(args, REPO_ROOT);
    assert.equal(result.status, 2, `expected exit 2 for ${args.join(' ')}`);
    assert.ok(!result.stdout.includes('"verdict"'), 'a usage error never yields a verdict');
  }
  const missingCwd = tool(['check', '--json', '--cwd', path.join(REPO_ROOT, 'no-such-dir')], REPO_ROOT);
  assert.equal(missingCwd.status, 2);
});

test('--help exits 0 and documents the closed exit codes', () => {
  const result = tool(['--help'], REPO_ROOT);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Exit codes: 0 = pass; 1 = halt, a check failed; 2 = usage or IO error\./);
  assert.match(result.stdout, /--json/);
  assert.match(result.stdout, /--cwd/);
});

test('the check policy delegates to the tool and keeps the three literals byte-identical', () => {
  const policy = fs.readFileSync(POLICY, 'utf8');
  for (const literal of LITERALS) {
    assert.ok(policy.includes(literal), `the policy lost the verbatim literal: ${literal}`);
  }
  assert.match(policy, /node <tool-path> check --json --cwd <project-root>`/);
  assert.ok(!policy.includes('--require-openspec-skills claude'), 'the run lines carry no harness flag');
  assert.ok(!policy.includes('--require-openspec-skills opencode'), 'the run lines carry no harness flag');
  assert.match(policy, /retired `--require-openspec-skills` flag is accepted and ignored/);
  assert.ok(policy.includes('`sai/tools/prereqs.js`'));
  assert.match(policy, /fetch tool in path mode/);
  assert.ok(!policy.includes('~/.claude/sai/tools/prereqs.js'), 'the policy lists no fixed home candidate');
  for (const failed of ['cli', 'dir', 'schema']) {
    assert.ok(policy.includes(`\`${failed}\``), `the policy must map the ${failed} check to its literal`);
  }
  assert.ok(!policy.includes('openspec-skill-missing'), 'the retired skills check has no literal');
  assert.ok(!policy.includes('missing_skills'), 'the retired payload field is gone');
});

test('the explore delegation runs the tool instead of interpreting the checks, with no skill fetch or flag', () => {
  const body = fs.readFileSync(path.join(REPO_ROOT, 'sai', 'commands', 'explore', 'body.md'), 'utf8');
  assert.ok(body.includes('sai/tools/prereqs.js'));
  assert.ok(body.includes('failed_check'));
  assert.match(body, /never as `verdict: pass`/);
  assert.ok(!body.includes('--require-openspec-skills'), 'body.md passes no harness flag');
  assert.ok(!body.includes('@skills/openspec-explore/SKILL.md'), 'body.md loads no OpenSpec skill');
});
