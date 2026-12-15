'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { installClaude, installOpencode } = require('../bin/install-flow.js');
const modelCustomization = require('../bin/model-customization.js');

const repoRoot = path.join(__dirname, '..');
const prefix = '[sai-default]-';

function makeRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'sai-default-presets-'));
}

function presetLibrary(base) {
  return path.join(base, 'sai', 'presets');
}

for (const [harness, install, names, foreignOption] of [
  ['claude', installClaude, ['Claude.json'], 'opencodeBase'],
  ['opencode', installOpencode, ['openAI.json', 'opencodeGo.json'], 'claudeBase'],
]) {
  test(`${harness}: installation refreshes distributed defaults and removes stale reserved presets`, () => {
    const root = makeRoot();
    try {
      const base = path.join(root, 'global');
      const presets = presetLibrary(base);
      const project = path.join(root, 'project', harness === 'claude' ? '.claude' : '.opencode', 'agents');
      fs.mkdirSync(project, { recursive: true });
      const projectFile = path.join(project, 'personal.md');
      const projectText = '---\nmodel: personal/model\n---\nPersonal override\n';
      fs.writeFileSync(projectFile, projectText);
      fs.mkdirSync(presets, { recursive: true });
      const kept = [...names, 'personal.json', `${prefix}notes.txt`];
      for (const name of kept) fs.writeFileSync(path.join(presets, name), `personal ${name}`);
      for (const name of names) fs.writeFileSync(path.join(presets, prefix + name), 'edited default');
      fs.writeFileSync(path.join(presets, `${prefix}not-distributed.json`), 'stale default');
      const nested = path.join(presets, 'nested');
      fs.mkdirSync(nested);
      fs.writeFileSync(path.join(nested, prefix + names[0]), 'stale nested default');
      fs.writeFileSync(path.join(nested, 'personal.json'), 'nested personal');
      const expected = [...kept, ...names.map(name => prefix + name), 'nested'].sort();

      for (let round = 0; round < 2; round += 1) {
        const removed = install(base);
        assert.equal(removed, round === 0 ? 2 : 0);
        assert.deepEqual(fs.readdirSync(presets).sort(), expected);
        assert.deepEqual(fs.readdirSync(nested).sort(), ['personal.json']);
        for (const name of names) {
          assert.equal(fs.readFileSync(path.join(presets, prefix + name), 'utf8'),
            fs.readFileSync(path.join(repoRoot, 'sai', 'presets', harness, prefix + name), 'utf8'));
        }
        for (const name of kept) assert.equal(fs.readFileSync(path.join(presets, name), 'utf8'), `personal ${name}`);
        assert.equal(fs.readFileSync(projectFile, 'utf8'), projectText);
        if (round === 0) {
          for (const name of names) fs.writeFileSync(path.join(presets, prefix + name), 'edited again');
        }
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${harness}: a preset library linked into the other harness root fails the install without touching it`, () => {
    const root = makeRoot();
    try {
      const base = path.join(root, 'global');
      const otherBase = path.join(root, 'other-global');
      const otherPresets = presetLibrary(otherBase);
      fs.mkdirSync(otherPresets, { recursive: true });
      const otherFile = path.join(otherPresets, `${prefix}other-harness-stale.json`);
      fs.writeFileSync(otherFile, 'other harness data');
      fs.mkdirSync(path.dirname(presetLibrary(base)), { recursive: true });
      fs.symlinkSync(otherPresets, presetLibrary(base), 'junction');

      assert.throws(() => install(base, { [foreignOption]: otherBase }), error => {
        assert.match(error.message, /symbolic link into the other harness root/);
        assert.ok(error.message.includes(presetLibrary(base)));
        return true;
      });
      assert.equal(fs.readFileSync(otherFile, 'utf8'), 'other harness data');
      assert.deepEqual(fs.readdirSync(otherPresets), [`${prefix}other-harness-stale.json`]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${harness}: a link in sai or at a current preset destination is refused when it points into the other harness root or does not resolve`, () => {
    const root = makeRoot();
    try {
      const otherBase = path.join(root, 'other-global');
      const target = path.join(otherBase, 'sai');
      fs.mkdirSync(target, { recursive: true });
      for (const [base, link, destination, type, message] of [
        ['linked-sai', 'sai', target, 'junction', /into the other harness root/],
        ['linked-default', path.join('sai', 'presets', prefix + names[0]), path.join(target, 'missing.json'), 'file', /does not resolve/],
      ]) {
        const installRoot = path.join(root, base);
        const linkedPath = path.join(installRoot, link);
        fs.mkdirSync(path.dirname(linkedPath), { recursive: true });
        fs.symlinkSync(destination, linkedPath, type);

        assert.throws(() => install(installRoot, { [foreignOption]: otherBase }), error => {
          assert.match(error.message, /symbolic link/);
          assert.match(error.message, message);
          assert.ok(error.message.includes(linkedPath));
          return true;
        });
        assert.ok(fs.lstatSync(linkedPath).isSymbolicLink());
        assert.deepEqual(fs.readdirSync(target), []);
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${harness}: a sai directory shared with another root of the same harness installs through the link`, () => {
    const root = makeRoot();
    try {
      const sharedBase = path.join(root, 'profile-a');
      const base = path.join(root, 'profile-b');
      const otherBase = path.join(root, 'other-global');
      fs.mkdirSync(otherBase, { recursive: true });
      const sharedPresets = presetLibrary(sharedBase);
      fs.mkdirSync(sharedPresets, { recursive: true });
      fs.writeFileSync(path.join(sharedPresets, `${prefix}not-distributed.json`), 'stale default');
      fs.writeFileSync(path.join(sharedPresets, 'personal.json'), 'personal');
      fs.mkdirSync(base, { recursive: true });
      const linkedSai = path.join(base, 'sai');
      fs.symlinkSync(path.join(sharedBase, 'sai'), linkedSai, 'junction');

      const removed = install(base, { [foreignOption]: otherBase });

      assert.equal(removed, 1);
      assert.ok(fs.lstatSync(linkedSai).isSymbolicLink());
      assert.deepEqual(fs.readdirSync(sharedPresets).sort(),
        ['personal.json', ...names.map(name => prefix + name)].sort());
      for (const name of names) {
        assert.equal(fs.readFileSync(path.join(sharedPresets, prefix + name), 'utf8'),
          fs.readFileSync(path.join(repoRoot, 'sai', 'presets', harness, prefix + name), 'utf8'));
      }
      assert.deepEqual(fs.readdirSync(otherBase), []);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${harness}: cleanup keeps the projected file on either case-sensitive or case-insensitive libraries`, () => {
    const root = makeRoot();
    try {
      const base = path.join(root, 'global');
      const presets = presetLibrary(base);
      const projectedName = prefix + names[0];
      const projected = path.join(presets, projectedName);
      const alternateName = names[0].replace(/^./, c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase());
      const alternate = path.join(presets, prefix + alternateName);
      fs.mkdirSync(presets, { recursive: true });
      fs.writeFileSync(alternate, '{}\n');
      const aliasesDestination = fs.existsSync(projected);

      assert.equal(install(base), aliasesDestination ? 0 : 1);
      assert.equal(fs.readFileSync(projected, 'utf8'),
        fs.readFileSync(path.join(repoRoot, 'sai', 'presets', harness, projectedName), 'utf8'));
      if (!aliasesDestination) assert.equal(fs.existsSync(alternate), false);
      assert.equal(install(base), 0);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${harness}: a projected alias reported with different casing is not stale`, t => {
    const root = makeRoot();
    try {
      const base = path.join(root, 'global');
      const presets = presetLibrary(base);
      const projectedName = prefix + names[0];
      const projected = path.join(presets, projectedName);
      const alternateName = names[0].replace(/^./, c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase());
      const alternate = path.join(presets, prefix + alternateName);
      fs.mkdirSync(presets, { recursive: true });
      fs.writeFileSync(alternate, '{}\n');
      const copyFileSync = fs.copyFileSync;
      const lstatSync = fs.lstatSync;
      // On case-sensitive test volumes, model an existing alias for the
      // installer syscalls; readdir still reports its actual spelling.
      if (!fs.existsSync(projected)) {
        t.mock.method(fs, 'copyFileSync', (source, target) =>
          copyFileSync(source, target === projected ? alternate : target));
        t.mock.method(fs, 'lstatSync', target => lstatSync(target === projected ? alternate : target));
      }

      assert.equal(install(base), 0);
      assert.equal(fs.readFileSync(alternate, 'utf8'),
        fs.readFileSync(path.join(repoRoot, 'sai', 'presets', harness, projectedName), 'utf8'));
    } finally {
      t.mock.restoreAll();
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${harness}: cleanup leaves nested symbolic links and their targets untouched`, () => {
    const root = makeRoot();
    try {
      const base = path.join(root, 'global');
      const presets = presetLibrary(base);
      fs.mkdirSync(presets, { recursive: true });
      const outside = path.join(root, 'outside.json');
      fs.writeFileSync(outside, 'outside target');
      const linkedFile = path.join(presets, `${prefix}linked.json`);
      fs.symlinkSync(outside, linkedFile, 'file');
      const linkedDirectoryTarget = path.join(root, 'linked-library');
      fs.mkdirSync(linkedDirectoryTarget);
      const linkedTargetFile = path.join(linkedDirectoryTarget, `${prefix}inside.json`);
      fs.writeFileSync(linkedTargetFile, 'linked library data');
      const linkedDirectory = path.join(presets, 'linked-library');
      fs.symlinkSync(linkedDirectoryTarget, linkedDirectory, 'junction');

      install(base);

      assert.equal(fs.lstatSync(linkedFile).isSymbolicLink(), true);
      assert.equal(fs.readFileSync(outside, 'utf8'), 'outside target');
      assert.equal(fs.lstatSync(linkedDirectory).isSymbolicLink(), true);
      assert.equal(fs.readFileSync(linkedTargetFile, 'utf8'), 'linked library data');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${harness}: a preset removal failure names the file and fails the install`, () => {
    const root = makeRoot();
    const originalUnlink = fs.unlinkSync;
    try {
      const base = path.join(root, 'global');
      const presets = presetLibrary(base);
      fs.mkdirSync(presets, { recursive: true });
      const blocked = path.join(presets, `${prefix}blocked.json`);
      fs.writeFileSync(blocked, 'stale default');
      fs.unlinkSync = target => {
        if (path.resolve(String(target)) === path.resolve(blocked)) {
          const error = new Error('denied');
          error.code = 'EACCES';
          throw error;
        }
        return originalUnlink(target);
      };

      assert.throws(() => install(base), error => {
        assert.match(error.message, /Cannot remove stale preset/);
        assert.ok(error.message.includes(blocked));
        return true;
      });
      assert.ok(fs.existsSync(blocked));
    } finally {
      fs.unlinkSync = originalUnlink;
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${harness}: a preset inspection failure names the directory and fails the install`, () => {
    const root = makeRoot();
    const originalReaddir = fs.readdirSync;
    try {
      const base = path.join(root, 'global');
      const presets = presetLibrary(base);
      const nested = path.join(presets, 'nested');
      fs.mkdirSync(nested, { recursive: true });
      let nestedReads = 0;
      fs.readdirSync = (target, options) => {
        if (path.resolve(String(target)) === path.resolve(nested)) {
          nestedReads += 1;
          if (nestedReads > 1) {
            const error = new Error('denied');
            error.code = 'EACCES';
            throw error;
          }
        }
        return originalReaddir(target, options);
      };

      assert.throws(() => install(base), error => {
        assert.match(error.message, /Cannot inspect preset directory/);
        assert.ok(error.message.includes(nested));
        return true;
      });
      assert.equal(nestedReads, 2);
    } finally {
      fs.readdirSync = originalReaddir;
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${harness}: an inaccessible library during cleanup is not treated as absent`, t => {
    const root = makeRoot();
    try {
      const base = path.join(root, 'global');
      const presets = presetLibrary(base);
      fs.mkdirSync(presets, { recursive: true });
      const existsSync = fs.existsSync;
      const readdirSync = fs.readdirSync;
      let cleanupBlocked = false;
      t.mock.method(fs, 'existsSync', target =>
        target === presets && cleanupBlocked ? false : existsSync(target));
      t.mock.method(fs, 'readdirSync', (target, options) => {
        if (target === presets) {
          if (cleanupBlocked) throw Object.assign(new Error('denied'), { code: 'EACCES' });
          cleanupBlocked = true;
        }
        return readdirSync(target, options);
      });

      assert.throws(() => install(base), error => {
        assert.match(error.message, /Cannot inspect preset directory/);
        assert.ok(error.message.includes(presets));
        return true;
      });
    } finally {
      t.mock.restoreAll();
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
}

test('the distributed opencode presets assign no model to the skill launcher wrappers', () => {
  const skillLaunchers = ['sai-cache-warmer', 'sai-context-cache-ttl-benchmark'];
  for (const name of ['openAI.json', 'opencodeGo.json']) {
    const preset = JSON.parse(fs.readFileSync(path.join(repoRoot, 'sai', 'presets', 'opencode', prefix + name), 'utf8'));
    for (const launcher of skillLaunchers) {
      assert.ok(!Object.keys(preset).some(key => key.endsWith(`:${launcher}`)),
        `${prefix}${name} should carry no entry for ${launcher}`);
    }
  }
});

test('Save preset still rejects the reserved [sai-default]- prefix on both harnesses', async () => {
  for (const [harness, factoryName] of [['OpenCode', 'createOpencodeAdapter'], ['Claude Code', 'createClaudeAdapter']]) {
    const root = makeRoot();
    const originalFactory = modelCustomization[factoryName];
    const originalError = console.error;
    const errors = [];
    modelCustomization[factoryName] = () => ({
      enumerateWorkers: () => ['sai-2-design-worker'],
      enumerateCommands: () => [],
      enumerateTargets: () => ({ worker: ['sai-2-design-worker'], agent: [], command: [], utility: [] }),
      effectiveSetting: () => 'test/model',
      async selectSettings() { return { model: 'test/model' }; },
    });
    console.error = (...args) => errors.push(args.join(' '));
    try {
      const answers = ['Model customization', 'Save preset', harness];
      const names = [`${prefix}blocked`, null];
      await modelCustomization.runPostSetupMenu({
        projectPath: root,
        isTTY: true,
        claudePresetDir: root,
        opencodePresetDir: root,
        promptChoice: async question => {
          assert.ok(answers.length > 0, `unexpected prompt: ${question}`);
          return answers.shift();
        },
        promptInput: async () => names.shift(),
      });
      assert.deepEqual(answers, []);
      assert.equal(errors.length, 1);
      assert.match(errors[0], /reserved for SAI defaults/);
      assert.deepEqual(fs.readdirSync(root), []);
    } finally {
      console.error = originalError;
      modelCustomization[factoryName] = originalFactory;
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
});
