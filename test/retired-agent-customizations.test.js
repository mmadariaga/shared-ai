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

test('a retired agent hands its customizations to the agent that replaces it', () => {
  withAgents(({ base, agents }) => {
    const old = path.join(agents, OLD_FILE);
    const replacement = path.join(agents, 'sai-expert-worker.md');
    fs.writeFileSync(old, `old body\n${MARKER}\n\nmy note\n`);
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

test('a retired agent without customizations leaves the replacement unchanged', () => {
  withAgents(({ base, agents }) => {
    const replacement = path.join(agents, 'sai-expert-worker.md');
    fs.writeFileSync(path.join(agents, OLD_FILE), `old body\n${MARKER}\n`);
    fs.writeFileSync(replacement, `new body\n${MARKER}\n`);

    const results = cleanupRetiredProjections('claude', { base }, { notices: [] });
    carryRetiredCustomizations(results, { notices: [] });
    assert.equal(fs.readFileSync(replacement, 'utf8'), `new body\n${MARKER}\n`);
  });
});

test('a replacement without the customization marker keeps its text and reports the loss', () => {
  withAgents(({ base, agents }) => {
    const replacement = path.join(agents, 'sai-expert-worker.md');
    fs.writeFileSync(path.join(agents, OLD_FILE), `old body\n${MARKER}\n\nmy note\n`);
    fs.writeFileSync(replacement, 'new body without a marker\n');
    const notices = [];

    const results = cleanupRetiredProjections('claude', { base }, { notices });
    carryRetiredCustomizations(results, { notices });
    assert.equal(fs.readFileSync(replacement, 'utf8'), 'new body without a marker\n');
    assert.equal(notices.length, 1);
    assert.match(notices[0], /were not carried/);
    assert.equal(fs.existsSync(path.join(agents, OLD_FILE)), false);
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
