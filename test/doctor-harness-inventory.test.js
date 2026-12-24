'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { PassThrough } = require('stream');

const { main } = require('../bin/doctor.js');
const { isOnPath, SHIM_UNRESOLVED } = require('../sai/tools/opencode-launcher');

function collectOut() {
  const ps = new PassThrough();
  const chunks = [];
  ps.on('data', (c) => chunks.push(c));
  return { stream: ps, end: () => Buffer.concat(chunks).toString() };
}

function nonexistentPath(prefix) {
  return path.join(os.tmpdir(), `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
}

const versionOk = () => ({ status: 0, stdout: '2.2.5\n', stderr: '', error: null });

// Runs doctor twice over one project: `parsed` is the JSON output and `human` the text output, which carries the message.
async function runDoctor({ claudeBase, opencodeBase, executableOnPath, execOpencode = versionOk, projectFiles = {}, execOpenspec = () => ({ status: 0, stdout: '1.5.0\n', stderr: '', error: null }) }) {
  const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-doctor-hi-'));
  fs.mkdirSync(path.join(projectRoot, 'openspec'));
  fs.writeFileSync(path.join(projectRoot, 'openspec', 'config.yaml'), 'schema: sai-workflow\n');
  for (const [relative, text] of Object.entries(projectFiles)) {
    fs.mkdirSync(path.dirname(path.join(projectRoot, relative)), { recursive: true });
    fs.writeFileSync(path.join(projectRoot, relative), text);
  }
  const run = async argv => {
    const { stream: out, end } = collectOut();
    const code = await main({
      argv: [...argv, '--offline'],
      projectRoot,
      claudeBase,
      opencodeBase,
      execOpenspec,
      execCodegraph: () => ({ status: null, stdout: '', stderr: '', error: Object.assign(new Error('absent'), { code: 'ENOENT' }) }),
      execOpencode,
      executableOnPath,
      out,
    });
    return { code, text: end() };
  };
  try {
    const { code, text } = await run(['--json']);
    const human = await run([]);
    assert.equal(human.code, code);
    return { code, parsed: JSON.parse(text), human: human.text };
  } finally {
    fs.rmSync(projectRoot, { recursive: true, force: true });
  }
}

describe('doctor harness inventory', () => {

  test('E1: a user-global directory without its executable is one informational line', async () => {
    const claudeBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-doctor-hi-claude-'));
    try {
      fs.writeFileSync(path.join(claudeBase, 'leftover.md'), 'left by an uninstall\n');
      const { code, parsed, human } = await runDoctor({
        claudeBase,
        opencodeBase: nonexistentPath('sai-doctor-hi-oc'),
        executableOnPath: binary => binary !== 'claude',
      });
      assert.equal(code, 0);
      assert.match(human, /\[Claude Code\]\n  ✓ detection: not installed \(claude not found on PATH\)\n/);
      assert.deepEqual(parsed['[Claude Code]'], { notInstalled: true });
    } finally {
      fs.rmSync(claudeBase, { recursive: true, force: true });
    }
  });

  test('E2: an executable without its user-global directory names the directory', async () => {
    const { code, parsed, human } = await runDoctor({
      claudeBase: nonexistentPath('sai-doctor-hi-claude'),
      opencodeBase: nonexistentPath('sai-doctor-hi-oc'),
      executableOnPath: () => true,
    });
    assert.equal(code, 0);
    assert.equal(human.split('detection: not installed (user-global dir absent)').length - 1, 2);
    assert.deepEqual(parsed['[Claude Code]'], { notInstalled: true });
    assert.deepEqual(parsed['[Opencode]'], { notInstalled: true });
  });

  test('E7: no harness installed runs only the general checks and exits by them', async () => {
    const absent = {
      claudeBase: nonexistentPath('sai-doctor-hi-claude'),
      opencodeBase: nonexistentPath('sai-doctor-hi-oc'),
      executableOnPath: () => false,
    };
    const { code, parsed, human } = await runDoctor(absent);
    assert.equal(code, 0);
    assert.ok(parsed['[Project health]']);
    assert.deepEqual(parsed['[Claude Code]'], { notInstalled: true });
    assert.deepEqual(parsed['[Opencode]'], { notInstalled: true });
    assert.equal(human.split('detection: not installed (user-global dir absent)').length - 1, 2, 'the directory message is used when both parts are missing');

    const missingOpenspec = () => ({ status: null, stdout: '', stderr: '', error: Object.assign(new Error('absent'), { code: 'ENOENT' }) });
    assert.equal((await runDoctor({ ...absent, execOpenspec: missingOpenspec })).code, 1, 'a general check still fails the run');
  });

  test('E5: project files of a harness that is not installed are not checked', async () => {
    const claudeBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-doctor-hi-claude-'));
    const opencodeBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-doctor-hi-oc-'));
    try {
      const { code, parsed } = await runDoctor({
        claudeBase,
        opencodeBase,
        executableOnPath: () => false,
        execOpencode: () => assert.fail('the version of an opencode that is not installed is not read'),
        projectFiles: {
          '.claude/commands/sai-plan.md': 'stale\n',
          '.opencode/commands/sai-plan.md': 'stale\n',
          'opencode.json': '{ "experimental": { "subagent_depth": 0 } }\n',
        },
      });
      assert.equal(code, 0);
      assert.deepEqual(parsed['[Claude Code]'], { notInstalled: true });
      assert.deepEqual(parsed['[Opencode]'], { notInstalled: true });
    } finally {
      fs.rmSync(claudeBase, { recursive: true, force: true });
      fs.rmSync(opencodeBase, { recursive: true, force: true });
    }
  });

  for (const [label, result, expected] of [
    ['E3: a broken opencode launcher', { status: null, stdout: '', stderr: '', error: new Error('shim'), cause: SHIM_UNRESOLVED, shim: 'C:\\npm\\opencode.cmd' }, /opencode-shim-unresolved/],
    ['E4: an opencode that fails to report its version', { status: 1, stdout: '', stderr: 'boom', error: null }, /version unverified/],
  ]) {
    test(`${label} counts as installed and keeps its version warning`, async () => {
      const opencodeBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-doctor-hi-oc-'));
      try {
        const { parsed } = await runDoctor({
          claudeBase: nonexistentPath('sai-doctor-hi-claude'),
          opencodeBase,
          executableOnPath: () => true,
          execOpencode: () => result,
        });
        assert.equal(parsed['[Opencode]'].notInstalled, undefined);
        const [record] = parsed['[Opencode]']['opencode version'];
        assert.equal(record.severity, 'warn');
        assert.match(record.message, expected);
      } finally {
        fs.rmSync(opencodeBase, { recursive: true, force: true });
      }
    });
  }

  test('an installed harness keeps its checks (the opencode version check runs)', async () => {
    const opencodeBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-doctor-hi-oc-'));
    try {
      const { parsed } = await runDoctor({
        claudeBase: nonexistentPath('sai-doctor-hi-claude'),
        opencodeBase,
        executableOnPath: () => true,
      });
      assert.equal(parsed['[Opencode]'].notInstalled, undefined);
      assert.ok(parsed['[Opencode]']['opencode version']);
    } finally {
      fs.rmSync(opencodeBase, { recursive: true, force: true });
    }
  });
});

describe('isOnPath', () => {

  test('Windows: a command is absent only when resolveBinary reports it missing; a broken launcher is present', () => {
    const exists = file => file === 'C:\\tools\\claude.cmd';
    const reads = [];
    const read = file => { reads.push(file); return 'no executable named here'; };
    const env = { Path: 'C:\\tools' };
    assert.equal(isOnPath('claude', { platform: 'win32', env, exists, read }), true);
    assert.deepEqual(reads, ['C:\\tools\\claude.cmd'], 'the shim is read through the injected input');
    assert.equal(isOnPath('opencode', { platform: 'win32', env, exists, read }), false);
  });

  test('POSIX: a PATH entry counts only when it names an executable file', () => {
    const executable = file => file === '/usr/local/bin/opencode';
    const env = { PATH: '/usr/bin:/usr/local/bin' };
    assert.equal(isOnPath('opencode', { platform: 'linux', env, executable }), true);
    assert.equal(isOnPath('claude', { platform: 'linux', env, executable }), false);
    assert.equal(isOnPath('opencode', { platform: 'linux', env: { PATH: '/usr/bin' }, executable }), false);
    assert.equal(isOnPath('opencode', { platform: 'linux', env: {}, executable }), false);
  });

  test('POSIX: links are followed; a dangling link, a directory, and a file without the execute bit do not count', { skip: process.platform === 'win32' }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-doctor-hi-path-'));
    try {
      fs.writeFileSync(path.join(dir, 'real'), '#!/bin/sh\n', { mode: 0o755 });
      fs.writeFileSync(path.join(dir, 'plain'), '#!/bin/sh\n', { mode: 0o644 });
      fs.mkdirSync(path.join(dir, 'folder'));
      fs.symlinkSync(path.join(dir, 'real'), path.join(dir, 'linked'));
      fs.symlinkSync(path.join(dir, 'gone'), path.join(dir, 'dangling'));
      const found = binary => isOnPath(binary, { env: { PATH: dir } });
      assert.deepEqual(['real', 'linked', 'plain', 'folder', 'dangling'].map(found), [true, true, false, false, false]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
