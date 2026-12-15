'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const {
  ROOTS,
  KNOWN_DEAD,
  listMarkdown,
  repositoryDeps,
  referencesInFile,
  scanRepository,
  unlistedDead,
  resolvedKnownDead,
} = require('./helpers/prompt-references.js');

const repoRoot = path.join(__dirname, '..');

// The collaborators of the check, faked for one fixture: the files that exist, the
// installed sources of a path, the setting catalogue, and the USAGE of a tool module.
function fakeDeps({ exists = () => false, installedSources = () => [], catalogue = {}, usage = {} } = {}) {
  return {
    repoRoot: '/repository',
    topLevel: new Set(ROOTS),
    exists,
    installedSources,
    catalogue,
    firstSegments: new Set(Object.keys(catalogue).map(id => id.split('.')[0])),
    usageOf: module => usage[module] || null,
  };
}

function findingsIn(file, content, deps) {
  const { dead } = referencesInFile(file, content, deps);
  return dead.map(finding => `${finding.line} ${finding.reference} ${finding.kind}`);
}

test('the instruction files name no dead reference outside the known-dead list', (t) => {
  const deps = repositoryDeps(repoRoot);
  const { dead, unverifiable } = scanRepository(deps);
  for (const entry of unverifiable) {
    t.diagnostic(`${entry.file}:${entry.line}: ${entry.reference} exists but declares no USAGE; its subcommands and options are unverifiable`);
  }
  const unexpected = unlistedDead(dead, KNOWN_DEAD).map(finding => `${finding.file}:${finding.line}: ${finding.reference} (${finding.kind})`);
  assert.deepEqual(unexpected, [], 'remove each dead reference or add it to KNOWN_DEAD');
});

test('every known-dead entry still names a target that does not resolve', () => {
  const deps = repositoryDeps(repoRoot);
  const resolved = resolvedKnownDead(KNOWN_DEAD, deps).map(entry => `${entry.file}: ${entry.reference}`);
  assert.deepEqual(resolved, [], 'delete the entry of a reference that now resolves');
});

test('the check reads inline code spans and Fetch directives, never prose or a fenced block', () => {
  const content = [
    'Fetch @sai/policies/missing.md and follow it exactly.',
    'The path sai/policies/in-prose.md sits in prose and is not a reference.',
    'A span `sai/policies/dead.md` is read.',
    '```',
    '`sai/policies/fenced-span.md`',
    'Fetch @sai/policies/fenced-directive.md',
    '```',
  ].join('\n');
  assert.deepEqual(findingsIn('sai/x.md', content, fakeDeps()), [
    '1 @sai/policies/missing.md path',
    '3 sai/policies/dead.md path',
  ]);
});

test('a finding names its file, line, reference, and kind', () => {
  const { dead } = referencesInFile('sai/notes.md', ['Intro', 'A dead `sai/tools/missing.js` sits here.', '`sai/tools/live.js`'].join('\n'), fakeDeps({ exists: relative => relative === 'sai/tools/live.js' }));
  assert.deepEqual(dead, [{ file: 'sai/notes.md', line: 2, reference: 'sai/tools/missing.js', kind: 'path' }]);
});

test('a path resolves literally or through the installation correspondence, and is dead otherwise', () => {
  const live = new Set(['sai/tools/live.js', 'skills/universal/fetch/SKILL.md', 'commands/opencode/sai-build.md', 'bin/sai-state.js']);
  const installed = {
    'skills/fetch/SKILL.md': ['skills/universal/fetch/SKILL.md'],
    'commands/sai-build.md': ['commands/claude/sai-build.md', 'commands/opencode/sai-build.md'],
    'sai/bin/sai-state.js': ['bin/sai-state.js'],
  };
  const deps = fakeDeps({ exists: relative => live.has(relative), installedSources: relative => installed[relative] || [] });
  const content = [
    '`sai/tools/live.js` `sai/tools/dead.js`',
    '`skills/fetch/SKILL.md` `.opencode/skills/fetch/SKILL.md`',
    '`~/.claude/commands/sai-build.md` `sai/bin/sai-state.js`',
  ].join('\n');
  assert.deepEqual(findingsIn('sai/x.md', content, deps), ['1 sai/tools/dead.js path']);
});

test('a template marker, a wildcard, and a target-project path are skipped', () => {
  const content = '`sai/commands/{name}/body.md` `sai/tools/*.js` `openspec/changes/{name}/specs/spec.md` `.sai/settings.jsonc`';
  assert.deepEqual(findingsIn('sai/x.md', content, fakeDeps()), []);
});

test('a token that is not a repository path is not checked', () => {
  const content = '`n/a` `PR/MR` `https://example.com/x` `steps/common.md` `/sai-build` `../../outside.md` `C:/Users/x/file.md` `node:test`';
  assert.deepEqual(findingsIn('sai/x.md', content, fakeDeps()), []);
});

test('a location suffix is dropped before a path is checked', () => {
  const content = '`sai/tools/live.js:120-140` `sai/tools/dead.js:12`';
  assert.deepEqual(findingsIn('sai/x.md', content, fakeDeps({ exists: relative => relative === 'sai/tools/live.js' })), ['1 sai/tools/dead.js:12 path']);
});

test('a tool file resolves as sai/tools or as an installed bin entry', () => {
  const deps = fakeDeps({
    exists: relative => relative === 'sai/tools/live.js' || relative === 'bin/sai-state.js',
    installedSources: relative => (relative === 'sai/bin/sai-state.js' ? ['bin/sai-state.js'] : []),
    usage: { 'sai/tools/live.js': { subcommands: { put: { flags: {} } } }, 'bin/sai-state.js': { subcommands: { emit: { flags: {} } } } },
  });
  assert.deepEqual(findingsIn('sai/x.md', '`live.js` `dead.js` `sai-state.js`', deps), ['1 dead.js tool']);
});

test('a tool subcommand and option are checked against USAGE only when the span names the tool', () => {
  const deps = fakeDeps({
    exists: relative => relative === 'sai/tools/live.js',
    usage: { 'sai/tools/live.js': { subcommands: { put: { flags: { '--dir': true, '--note': true } } } } },
  });
  const content = [
    '`live.js put --dir x --note y`',
    '`live.js receive --dir x`',
    '`live.js put --dir x --bogus y`',
    '`put --bogus`',
    '`see live.js bogus`',
  ].join('\n');
  assert.deepEqual(findingsIn('sai/x.md', content, deps), [
    '2 receive subcommand',
    '3 --bogus option',
  ]);
});

test('an option named before the subcommand, or with no subcommand, is still checked against USAGE', () => {
  const deps = fakeDeps({
    exists: relative => relative === 'sai/tools/live.js',
    usage: { 'sai/tools/live.js': { subcommands: { put: { flags: { '--dir': true, '--quiet': false } }, get: { flags: { '--name': true } } } } },
  });
  const content = [
    '`live.js --dir x put --quiet`',
    '`live.js --dir x receive`',
    '`live.js --dir x --name y`',
    '`live.js --bogus`',
    '`live.js --quiet put --bogus`',
  ].join('\n');
  assert.deepEqual(findingsIn('sai/x.md', content, deps), [
    '2 receive subcommand',
    '4 --bogus option',
    '5 --bogus option',
  ]);
});

test('a tool that declares no USAGE is a diagnostic, not a dead reference', () => {
  const deps = fakeDeps({ exists: relative => relative === 'sai/tools/plain.js' });
  const content = ['`plain.js put --nonsense x`', '`plain.js`'].join('\n');
  const { dead, unverifiable } = referencesInFile('sai/x.md', content, deps);
  assert.deepEqual(dead, []);
  assert.deepEqual(unverifiable.map(entry => `${entry.line} ${entry.reference}`), ['1 plain.js', '2 plain.js']);
});

test('a setting id is checked only when its first segment names a known setting family', () => {
  const deps = fakeDeps({ catalogue: { 'explore.chatPublicLanguage': {}, 'experimental.changeTelemetry': {} } });
  const content = '`explore.chatPublicLanguage` `explore.unknown` `experimental.unknown` `review.md` `package.json` `explore.md` `experimental.json`';
  assert.deepEqual(findingsIn('sai/x.md', content, deps), [
    '1 experimental.unknown setting',
    '1 explore.unknown setting',
  ]);
});

test('a dead reference is known only for its own file, and a resolving entry is stale', () => {
  const deps = fakeDeps({
    exists: relative => relative === 'sai/tools/live.js',
    catalogue: { 'explore.known': {} },
  });
  const dead = [{ file: 'sai/a.md', line: 4, reference: 'sai/tools/live.js', kind: 'path' }];
  assert.deepEqual(unlistedDead(dead, [{ file: 'sai/a.md', reference: 'sai/tools/live.js' }]), []);
  assert.equal(unlistedDead(dead, [{ file: 'sai/b.md', reference: 'sai/tools/live.js' }]).length, 1);
  assert.deepEqual(resolvedKnownDead([
    { file: 'sai/a.md', reference: 'sai/tools/live.js' },
    { file: 'sai/a.md', reference: 'sai/tools/gone.js' },
    { file: 'sai/a.md', reference: 'explore.known' },
    { file: 'sai/a.md', reference: 'explore.gone' },
  ], deps).map(entry => entry.reference), ['sai/tools/live.js', 'explore.known']);
});

test('the instruction-file list covers the four roots and no documentation or specification', () => {
  const files = listMarkdown(repoRoot);
  assert.ok(files.length > 0);
  for (const file of files) {
    assert.ok(file.endsWith('.md'), `${file} is Markdown`);
    assert.ok(ROOTS.some(root => file.startsWith(`${root}/`)), `${file} sits under an instruction root`);
  }
  assert.deepEqual(files.filter(file => file.startsWith('docs/') || file.startsWith('openspec/')), []);
});
