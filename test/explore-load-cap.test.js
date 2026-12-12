'use strict';

// I14: a test caps the unconditional load of `/sai-explore` so the load cannot grow
// again unnoticed. The cap is the measurement taken at the close of the change that
// made the rarely used explore sections lazy (`explore-lazy-sections`): the exact
// character count of every non-`?` node `fetch.js` reports for the explore card,
// plus the skill files those nodes load. A section that moves back into the always
// loaded set, or any growth of the loaded files, fails here and must be a deliberate
// decision that updates the number.
// The number was last updated by `lazy-build-coordinator-loads`, which moved the explore
// sections of the stage machine into `stage-machine-explore.md` (a file header and one
// fetch line of overhead) and left the explore load unchanged otherwise.
// The number was last updated by `honor-project-chat-language`: the chat-language rule that
// every unnumbered command reads lives in `public-chat.md`, which the explore card fetches, so
// the unconditional explore load grows by that section.
// The number was last updated by `stage-machine-help`, which retired `stage-machine-explore.md`
// and moved the machine contract of `stage-machine.md` into `sai-state --help <machineId>`.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const manifest = require('../sai/install-manifest.json');
const { expandInstallManifest } = require('../bin/install-manifest.js');

const root = path.join(__dirname, '..');
const fetch = require(path.join(root, 'skills/universal/fetch/fetch.js'));

const CARD = 'sai/commands/explore/body.md';
const CAP = 60205;

// `fetch.js` resolves the project-local root of the working directory first, so the
// closure is measured from this repository's sources through a symlinked root.
function closure() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-explore-load-cap-'));
  try {
    fs.symlinkSync(root, path.join(base, '.opencode'), 'junction');
    const result = fetch.evaluate({
      harness: 'opencode',
      subpaths: [CARD],
      cwd: base,
      home: base,
      env: {},
      runOpencodePaths: () => ({}),
    });
    return loadedNodes(result.text);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
}

// The tree renders every path with forward slashes; on Windows the absolute path
// starts with a drive prefix (`D:/...`), so the optional drive part keeps the line parsed.
const FILE_LINE = /^(?<indent> *)(?<mark>\? )?(?<file>(?:[A-Za-z]:)?\/.*?) {2}\((?<size>[\d.]+)k\)(?: \(project\))?$/;
const SKILL_LINE = /^(?<indent> *)(?<mark>\? )?\[skill\] (?<skill>\S+)$/;

function loadedNodes(text) {
  const required = [];
  const conditional = [];
  for (const line of text.split('\n')) {
    const file = FILE_LINE.exec(line);
    const skill = file ? null : SKILL_LINE.exec(line);
    if (!file && !skill) continue;
    if (file) {
      const chars = fs.statSync(file.groups.file).size;
      // The resolved path runs through the symlinked root, never through the repository itself.
      const name = file.groups.file.includes('/.opencode/')
        ? file.groups.file.split('/.opencode/').pop()
        : path.relative(root, file.groups.file).split(path.sep).join('/');
      const entry = { name, chars };
      (file.groups.mark ? conditional : required).push(entry);
      continue;
    }
    const source = path.join(root, 'skills/universal', skill.groups.skill, 'SKILL.md');
    const chars = fs.existsSync(source) ? fs.statSync(source).size : 0;
    const entry = { name: `skills/${skill.groups.skill}/SKILL.md`, chars };
    (skill.groups.mark ? conditional : required).push(entry);
  }
  return { required, conditional };
}

test('the unconditional explore load stays within the measurement cap (I14)', () => {
  const { required } = closure();
  assert.ok(required.length > 0, 'the card loads at least one required node');
  const total = required.reduce((sum, entry) => sum + entry.chars, 0);
  const largest = [...required]
    .sort((a, b) => b.chars - a.chars)
    .map(entry => `${entry.chars} ${entry.name}`)
    .join(', ');
  assert.ok(
    total <= CAP,
    `the unconditional explore load is ${total} characters, above the ${CAP} cap (${largest})`,
  );
});

test('the lazy explore sections stay conditional and load at their trigger (I9–I11)', () => {
  const { required, conditional } = closure();
  const requiredNames = new Set(required.map(entry => entry.name));
  const conditionalNames = new Set(conditional.map(entry => entry.name));
  for (const file of [
    'sai/commands/explore/steps/poc-entry.md',
    'sai/commands/explore/steps/resume.md',
    'sai/commands/explore/steps/stage-selectors.md',
    'sai/commands/explore/steps/issue-url-import.md',
    'sai/policies/tool-results.md',
  ]) {
    assert.ok(
      conditionalNames.has(file),
      `${file} loads at its trigger, never unconditionally`,
    );
    assert.ok(!requiredNames.has(file), `${file} is not part of the unconditional load`);
  }
});

test('the new explore step files and the tool-results policy install in both projections (I15)', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-explore-lazy-install-'));
  try {
    const destinationRoot = {
      commands: path.join(base, 'commands'),
      sai: path.join(base, 'sai'),
      skills: path.join(base, 'skills'),
      agents: path.join(base, 'agents'),
      config: base,
      root: base,
    };
    const files = [
      'sai/commands/explore/steps/poc-entry.md',
      'sai/commands/explore/steps/resume.md',
      'sai/commands/explore/steps/stage-selectors.md',
      'sai/commands/explore/steps/issue-url-import.md',
      'sai/policies/tool-results.md',
    ];
    for (const harness of ['claude', 'opencode']) {
      const projections = expandInstallManifest(manifest, { harness, repoRoot: root, destinationRoot });
      for (const file of files) {
        const destination = path.join(base, file.split('/').join(path.sep));
        const projection = projections.find(item => item.destinationPath === destination);
        assert.ok(projection, `${harness} projects ${file}`);
        assert.equal(projection.sourcePath, path.join(root, file));
      }
    }
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
