'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const manifest = require('../sai/install-manifest.json');
const { expandInstallManifest } = require('../bin/install-manifest.js');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

const CORE = 'sai/policies/stage-machine.md';
const SECTIONS = {
  documents: 'sai/policies/stage-machine-documents.md',
  steps: 'sai/policies/stage-machine-steps.md',
};
// Retired section files: the machine contract they held is the tool's per-machine help.
const RETIRED = ['sai/policies/stage-machine-explore.md', 'sai/policies/stage-machine-direct-build.md'];
const SECTION_FILES = new Set([CORE, ...Object.values(SECTIONS)]);

// A `sai-state` run form that only the section file of its `section` owns.
const OWNED_FORMS = [
  { section: 'documents', form: 'an emit with --document-file', pattern: /sai-state(?:-path)?`?>?[ \t]+emit\b[^\n]*--document-file\b/ },
  { section: 'documents', form: 'an emit with --amend', pattern: /sai-state(?:-path)?`?>?[ \t]+emit\b[^\n]*--amend\b/ },
  { section: 'documents', form: 'a block call', pattern: /sai-state(?:-path)?`?>?[ \t]+block\b/ },
  { section: 'steps', form: 'an emit with --progress', pattern: /sai-state(?:-path)?`?>?[ \t]+emit\b[^\n]*--progress\b/ },
  { section: 'steps', form: 'the reset of a step machine', pattern: /\breset\b[^\n]*-steps@\d/ },
];

const markdownFiles = directory => fs
  .readdirSync(path.join(root, directory), { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
  .map(entry => path.posix.join(directory, path.relative(path.join(root, directory), path.join(entry.parentPath, entry.name)).split(path.sep).join('/')))
  .sort();

const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The directives a file holds, resolved for the `sai/` class only.
const fetchTargets = file => Array.from(
  read(file).matchAll(/Fetch\?? `@sai\/([^`\n]+)`/g),
  match => `sai/${match[1]}`,
);

// Everything a file loads, directly or through the files it fetches.
const fetchClosure = start => {
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!fs.existsSync(path.join(root, current))) continue;
    for (const target of fetchTargets(current)) {
      if (seen.has(target)) continue;
      seen.add(target);
      queue.push(target);
    }
  }
  return seen;
};

test('every card or policy that runs a moved verb form loads its section file', () => {
  const sources = [...markdownFiles('sai/commands'), ...markdownFiles('sai/policies')]
    .filter(file => !SECTION_FILES.has(file));
  const failures = [];
  for (const file of sources) {
    const source = read(file);
    const closure = fetchClosure(file);
    for (const { section, form, pattern } of OWNED_FORMS) {
      if (!pattern.test(source)) continue;
      if (closure.has(SECTIONS[section])) continue;
      failures.push(`${file} runs ${form} without loading ${SECTIONS[section]}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('the core policy keeps the shared sections and each section file carries the moved ones', () => {
  const core = read(CORE);
  for (const heading of ['## The store', '## Verbs', '## Responses', '## Event delivery', '## Corrective retry', '## next.follow', '## Degraded mode']) {
    assert.match(core, new RegExp(`^${escapeRegExp(heading)}$`, 'm'), `the core keeps ${heading}`);
  }
  for (const moved of ['## Explore movement', '## Explore pause and close', '## Step machines', '## Document-emit delivery']) {
    assert.doesNotMatch(core, new RegExp(`^${escapeRegExp(moved)}$`, 'm'), `the core drops ${moved}`);
  }
  for (const bullet of ['- **Progress emit**', '- **Document emit**', '- **Document amend**', '- **Block**', '- **Direct Build run state**']) {
    assert.doesNotMatch(core, new RegExp(`^${escapeRegExp(bullet)}`, 'm'), `the core drops ${bullet}`);
  }

  const documents = read(SECTIONS.documents);
  for (const bullet of ['- **Document emit**', '- **Document amend**', '- **Block**']) {
    assert.match(documents, new RegExp(`^${escapeRegExp(bullet)}`, 'm'), `the documents file holds ${bullet}`);
  }
  assert.match(documents, /^## Document-emit delivery$/m);

  const steps = read(SECTIONS.steps);
  assert.match(steps, /^- \*\*Progress emit\*\*/m);
  assert.match(steps, /^## Step machines$/m);
});

test('the machine contract is the tool\'s per-machine help, not a policy file', () => {
  assert.match(read(CORE), /--help <machineId>/, 'the core points to the per-machine help');
  const sources = [...markdownFiles('sai/commands'), ...markdownFiles('sai/policies')];
  for (const retired of RETIRED) {
    assert.ok(!fs.existsSync(path.join(root, retired)), `${retired} is retired`);
    const name = path.posix.basename(retired);
    assert.deepEqual(sources.filter(file => read(file).includes(name)), [], `no instruction names ${name}`);
  }
});

test('each section file fetches the core policy it split from', () => {
  for (const file of Object.values(SECTIONS)) {
    assert.match(read(file), /^Fetch `@sai\/policies\/stage-machine\.md`/m, `${file} fetches the core`);
  }
});

test('the section files install in both harness projections', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-stage-machine-sections-'));
  try {
    const destinationRoot = {
      commands: path.join(base, 'commands'),
      sai: path.join(base, 'sai'),
      skills: path.join(base, 'skills'),
      agents: path.join(base, 'agents'),
      config: base,
      root: base,
    };
    for (const harness of ['claude', 'opencode']) {
      const projections = expandInstallManifest(manifest, { harness, repoRoot: root, destinationRoot });
      for (const file of Object.values(SECTIONS)) {
        const destination = path.join(base, 'sai', path.relative('sai', file).split(path.sep).join(path.sep));
        const projection = projections.find(item => item.destinationPath === destination);
        assert.ok(projection, `${harness} projects ${file}`);
        assert.equal(projection.sourcePath, path.join(root, file));
      }
    }
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
