'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { cleanupRetiredProjections, carryRetiredCustomizations } = require('../bin/install-flow.js');

const MARKER = '<!-- User customizations below this line -->';
// The retired agent is read from the manifest, so this test carries no live
// reference to the old worker name (E8).
const retirement = require('../sai/install-manifest.json').retirements
  .find(item => item.harnesses.includes('claude') && item.customizationsTo === 'sai-expert-worker.md');
const RETIRED = retirement.id;
const OLD_FILE = retirement.destination.path;
// A managed historical copy, so the content gate recognizes it (E3). The bytes
// are stored base64-encoded because they name the retired worker, and the file
// name is their sha256; no live tracked file may name the retired worker.
const MANAGED = Buffer.from(
  fs.readFileSync(path.join(__dirname, 'fixtures', 'retired-managed-content', `${retirement.managedHashes[0]}.b64`), 'utf8'),
  'base64',
).toString('utf8');

function withAgents(run) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-retired-custom-'));
  try {
    const agents = path.join(base, 'agents');
    fs.mkdirSync(agents, { recursive: true });
    run({ base, agents });
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
}

test('a recognized retired agent hands its customizations to the agent that replaces it', () => {
  withAgents(({ base, agents }) => {
    const old = path.join(agents, OLD_FILE);
    const replacement = path.join(agents, 'sai-expert-worker.md');
    fs.writeFileSync(old, `${MANAGED}\nmy note\n`);
    fs.writeFileSync(replacement, `new body\n${MARKER}\n`);
    const notices = [];

    const results = cleanupRetiredProjections('claude', { base }, { notices });
    assert.equal(results.find(result => result.id === RETIRED).action, 'pending-carry');
    assert.equal(fs.existsSync(old), true, 'the retired agent file stays until its customizations are carried');

    carryRetiredCustomizations(results, { notices });
    assert.equal(fs.readFileSync(replacement, 'utf8'), `new body\n${MARKER}\n\nmy note\n`);
    assert.equal(results.find(result => result.id === RETIRED).action, 'deleted');
    assert.equal(fs.existsSync(old), false, 'the retired agent file is removed after the carry');
    assert.deepEqual(notices, []);
  });
});

test('a recognized retired agent without customizations leaves the replacement unchanged', () => {
  withAgents(({ base, agents }) => {
    const old = path.join(agents, OLD_FILE);
    const replacement = path.join(agents, 'sai-expert-worker.md');
    fs.writeFileSync(old, MANAGED);
    fs.writeFileSync(replacement, `new body\n${MARKER}\n`);
    const notices = [];

    const results = cleanupRetiredProjections('claude', { base }, { notices });
    assert.equal(results.find(result => result.id === RETIRED).action, 'deleted');
    carryRetiredCustomizations(results, { notices });
    assert.equal(fs.readFileSync(replacement, 'utf8'), `new body\n${MARKER}\n`);
    assert.deepEqual(notices, []);
  });
});

test('an unrecognized retired agent is preserved and never carried', () => {
  withAgents(({ base, agents }) => {
    const old = path.join(agents, OLD_FILE);
    const replacement = path.join(agents, 'sai-expert-worker.md');
    fs.writeFileSync(old, `old body\n${MARKER}\n\nmy note\n`);
    fs.writeFileSync(replacement, `new body\n${MARKER}\n`);
    const notices = [];

    const results = cleanupRetiredProjections('claude', { base }, { notices });
    carryRetiredCustomizations(results, { notices });
    assert.equal(results.find(result => result.id === RETIRED).action, 'skipped');
    assert.equal(fs.existsSync(old), true, 'a file that matches no managed version is preserved');
    assert.equal(fs.readFileSync(replacement, 'utf8'), `new body\n${MARKER}\n`);
    assert.equal(notices.length, 1);
    assert.match(notices[0], /does not match a managed version/);
  });
});

test('a missing successor keeps the retired file and reports the failed carry', () => {
  withAgents(({ base, agents }) => {
    const old = path.join(agents, OLD_FILE);
    fs.writeFileSync(old, `${MANAGED}\nmy note\n`);
    const notices = [];

    const results = cleanupRetiredProjections('claude', { base }, { notices });
    carryRetiredCustomizations(results, { notices });
    assert.equal(results.find(result => result.id === RETIRED).action, 'skipped');
    assert.equal(fs.existsSync(old), true, 'the retired file stays until its text reaches a successor');
    assert.equal(notices.length, 1);
    assert.match(notices[0], /successor .* is missing/);
    assert.match(notices[0], /preserved/);
  });
});

test('a replacement without the customization marker keeps its text and the retired file', () => {
  withAgents(({ base, agents }) => {
    const old = path.join(agents, OLD_FILE);
    const replacement = path.join(agents, 'sai-expert-worker.md');
    fs.writeFileSync(old, `${MANAGED}\nmy note\n`);
    fs.writeFileSync(replacement, 'new body without a marker\n');
    const notices = [];

    const results = cleanupRetiredProjections('claude', { base }, { notices });
    carryRetiredCustomizations(results, { notices });
    assert.equal(fs.readFileSync(replacement, 'utf8'), 'new body without a marker\n');
    assert.equal(results.find(result => result.id === RETIRED).action, 'skipped');
    assert.equal(fs.existsSync(old), true);
    assert.equal(notices.length, 1);
    assert.match(notices[0], /has no customization marker/);
    assert.match(notices[0], /preserved/);
  });
});

test('a linked successor is not written through and the retired file stays intact', t => {
  withAgents(({ base, agents }) => {
    const old = path.join(agents, OLD_FILE);
    const successor = path.join(agents, retirement.customizationsTo);
    const contents = `${MANAGED}\nmy note\n`;
    fs.writeFileSync(old, contents);
    try {
      fs.symlinkSync(old, successor, 'file');
    } catch (error) {
      if (!['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) throw error;
      t.skip(`Symbolic links unavailable: ${error.code}`);
      return;
    }

    const notices = [];
    const results = cleanupRetiredProjections('claude', { base }, { notices });
    carryRetiredCustomizations(results, { notices });
    assert.equal(results.find(result => result.id === RETIRED).action, 'skipped');
    assert.equal(fs.readFileSync(old, 'utf8'), contents);
    assert.ok(fs.lstatSync(successor).isSymbolicLink());
    assert.match(notices[0], /successor .* is not a regular file/);
  });
});

test('a retired entry that changed after recognition is not carried or deleted', () => {
  withAgents(({ base, agents }) => {
    const old = path.join(agents, OLD_FILE);
    const successor = path.join(agents, retirement.customizationsTo);
    const successorText = `new body\n${MARKER}\n`;
    fs.writeFileSync(old, `${MANAGED}\nmy note\n`);
    fs.writeFileSync(successor, successorText);
    const notices = [];
    const results = cleanupRetiredProjections('claude', { base }, { notices });
    fs.writeFileSync(old, 'different, unrecognized content');

    carryRetiredCustomizations(results, { notices });
    assert.equal(results.find(result => result.id === RETIRED).action, 'skipped');
    assert.equal(fs.readFileSync(old, 'utf8'), 'different, unrecognized content');
    assert.equal(fs.readFileSync(successor, 'utf8'), successorText);
    assert.match(notices[0], /changed since recognition/);
  });
});

test('failure to unlink after carrying is reported and retry does not duplicate the suffix', t => {
  withAgents(({ base, agents }) => {
    const old = path.join(agents, OLD_FILE);
    const successor = path.join(agents, retirement.customizationsTo);
    const successorText = `new body\n${MARKER}\n`;
    fs.writeFileSync(old, `${MANAGED}\nmy note\n`);
    fs.writeFileSync(successor, successorText);
    const notices = [];
    const originalUnlink = fs.unlinkSync;
    const unlink = t.mock.method(fs, 'unlinkSync', file => {
      if (file === old) throw Object.assign(new Error('Permission denied'), { code: 'EACCES' });
      return originalUnlink(file);
    });
    const results = cleanupRetiredProjections('claude', { base }, { notices });
    try {
      carryRetiredCustomizations(results, { notices });
      assert.equal(results.find(result => result.id === RETIRED).action, 'skipped');
      assert.match(notices[0], /cannot be removed \(EACCES\)/);
    } finally {
      unlink.mock.restore();
    }

    carryRetiredCustomizations(cleanupRetiredProjections('claude', { base }, { notices }), { notices });
    assert.equal(fs.existsSync(old), false);
    assert.equal(fs.readFileSync(successor, 'utf8'), `${successorText}\nmy note\n`);
  });
});

test('a retired destination link is unlinked without touching its target', t => {
  withAgents(({ base, agents }) => {
    const old = path.join(agents, OLD_FILE);
    const target = path.join(base, 'user-notes.md');
    fs.writeFileSync(target, 'User text outside the installation.\n');
    try {
      fs.symlinkSync(target, old, 'file');
    } catch (error) {
      if (!['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) throw error;
      t.skip(`Symbolic links unavailable: ${error.code}`);
      return;
    }

    const notices = [];
    const results = cleanupRetiredProjections('claude', { base }, { notices });
    carryRetiredCustomizations(results, { notices });
    assert.equal(results.find(result => result.id === RETIRED).action, 'deleted');
    assert.throws(() => fs.lstatSync(old), { code: 'ENOENT' });
    assert.equal(fs.readFileSync(target, 'utf8'), 'User text outside the installation.\n');
    assert.deepEqual(notices, []);
  });
});

test('an unreadable retired agent path is deleted without stopping the install', t => {
  withAgents(({ base, agents }) => {
    const old = path.join(agents, OLD_FILE);
    try {
      fs.symlinkSync(path.join(base, 'missing.md'), old, 'file');
    } catch (error) {
      if (!['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) throw error;
      t.skip(`Symbolic links unavailable: ${error.code}`);
      return;
    }

    const results = cleanupRetiredProjections('claude', { base }, { notices: [] });
    assert.equal(results.find(result => result.id === RETIRED).action, 'deleted');
    assert.throws(() => fs.lstatSync(old), { code: 'ENOENT' });
  });
});
