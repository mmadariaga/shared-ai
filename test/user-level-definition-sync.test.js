'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const flow = require('../bin/install-flow');

const MARKER = '<!-- User customizations below this line -->';

const source = [
  '---',
  'description: New',
  'model: repo-model',
  '---',
  'New body',
  MARKER,
  'repo suffix',
  '',
].join('\n');

test('a user-level definition keeps only its installed suffix, taking all frontmatter from the repo (E3)', () => {
  const previous = [
    '---',
    'description: Old',
    'model: tuned-model',
    'harness: opencode',
    '---',
    'Old body',
    MARKER,
    'my suffix',
    '',
  ].join('\n');
  assert.equal(flow.userLevelDefinitionText(source, previous), [
    '---',
    'description: New',
    'model: repo-model',
    '---',
    'New body',
    MARKER,
    'my suffix',
    '',
  ].join('\n'));
});

test('a user-level definition with an empty installed suffix takes the repo suffix (E4)', () => {
  const previous = `---\nmodel: tuned-model\n---\nOld body\n${MARKER}\n`;
  assert.equal(flow.userLevelDefinitionText(source, previous), source);
});

test('a user-level definition without a marker is replaced by the repo copy (E2)', () => {
  const previous = '---\nmodel: tuned-model\neffort: low\nharness: opencode\n---\nLegacy body\n';
  assert.equal(flow.userLevelDefinitionText(source, previous), source);
});

test('installProjection at user level overwrites a tuned model and reports the overwrite', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-user-level-sync-'));
  try {
    const sourcePath = path.join(dir, 'source.md');
    const destinationPath = path.join(dir, 'installed', 'agent.md');
    fs.writeFileSync(sourcePath, source);
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
    fs.writeFileSync(destinationPath, `---\nmodel: tuned-model\n---\nOld\n${MARKER}\nmine\n`);
    const projection = { strategy: 'tunable-seed', harness: 'claude', sourcePath, destinationPath };
    const printed = [];
    const originalLog = console.log;
    console.log = message => printed.push(String(message));
    try {
      assert.equal(flow.installProjection(projection, dir, undefined, { userLevel: true }), undefined);
    } finally {
      console.log = originalLog;
    }
    assert.match(fs.readFileSync(destinationPath, 'utf8'), /^model: repo-model$/m);
    assert.ok(fs.readFileSync(destinationPath, 'utf8').endsWith(`${MARKER}\nmine\n`));
    assert.ok(printed.some(line => line.includes(destinationPath)));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('project-level installs keep the tunable lines of the installed file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-project-level-sync-'));
  try {
    const sourcePath = path.join(dir, 'source.md');
    const destinationPath = path.join(dir, 'installed', 'agent.md');
    fs.writeFileSync(sourcePath, source);
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
    fs.writeFileSync(destinationPath, `---\ndescription: Old\nmodel: tuned-model\n---\nOld body\n`);
    const projection = { strategy: 'tunable-seed', harness: 'claude', sourcePath, destinationPath };
    const originalLog = console.log;
    console.log = () => {};
    try {
      flow.installProjection(projection, dir);
    } finally {
      console.log = originalLog;
    }
    assert.match(fs.readFileSync(destinationPath, 'utf8'), /^model: tuned-model$/m);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
