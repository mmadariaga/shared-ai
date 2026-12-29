'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const toolPath = path.join(root, 'sai', 'tools', 'issue-precheck.js');
const precheck = require(toolPath);
const { checkDocument } = require('../sai/tools/change-document');

function temporaryDirectory(prefix) {
  return fs.mkdtempSync(path.join(fs.existsSync('/tmp/opencode') ? '/tmp/opencode' : os.tmpdir(), prefix));
}

function git(cwd, args) {
  const result = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

function makeRepository() {
  const directory = temporaryDirectory('issue-precheck-');
  git(directory, ['init', '-q']);
  fs.mkdirSync(path.join(directory, 'src'), { recursive: true });
  fs.mkdirSync(path.join(directory, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(directory, 'src', 'widget.js'), [
    "'use strict';",
    'function read() { return CommercialQuoteStatus; }',
    'module.exports = { read };',
    '',
  ].join('\n'));
  fs.writeFileSync(path.join(directory, 'docs', 'guide.md'), '# Guide\n\nOne line.\n');
  git(directory, ['add', '-A']);
  return directory;
}

const ISSUE = [
  '# Keep the widget status in sync',
  '',
  '## Problem',
  '`QuoteStatus` does not exist; the type is `CommercialQuoteStatus`.',
  '',
  '## Goal',
  'Read `src/widget.js:2` and never `src/widget.js:99`.',
  '',
  '## Scope',
  '- `src/missing.js` is gone.',
  '- `guide.md` is cited by its bare name.',
  '- `docs/guide.md:1` is inside its file.',
  '- `NewWidget` is the symbol this change proposes.',
  '',
  '## Non-goals',
  'None.',
  '',
  '## Open questions',
  'None.',
  '',
  '## Maturity',
  'Ready to propose',
  '',
].join('\n');

test('check reports missing paths, out-of-range lines, and missing symbols with their section', () => {
  const cwd = makeRepository();
  try {
    const result = precheck.checkIssue(ISSUE, { cwd });
    assert.ok(result.checked > 0);
    const missing = result.missing.map((entry) => `${entry.kind}:${entry.ref}:${entry.section}`);
    assert.ok(missing.includes('symbol:QuoteStatus:Problem'), 'a missing symbol is named with its section');
    assert.ok(!missing.includes('symbol:CommercialQuoteStatus:Problem'), 'an existing symbol is not missing');
    assert.ok(missing.includes('path-line:src/widget.js:99:Goal'), 'a line past the end of its file is missing');
    assert.ok(!missing.some((entry) => entry.ref === 'src/widget.js:2'), 'a line inside its file is not missing');
    assert.ok(missing.includes('path:src/missing.js:Scope'), 'a missing path is named with its section');
    assert.ok(!missing.some((entry) => entry.ref === 'guide.md'), 'a bare filename resolves to its tracked file');
    assert.ok(!missing.some((entry) => entry.ref === 'docs/guide.md:1'), 'an in-range path:line is not missing');
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a newly proposed symbol is listed without an error, and the check informs rather than decides', () => {
  const cwd = makeRepository();
  try {
    const directory = temporaryDirectory('issue-precheck-run-');
    const issueFile = path.join(directory, 'issue.md');
    const outputFile = path.join(directory, 'out.json');
    fs.writeFileSync(issueFile, ISSUE);
    const result = spawnSync(process.execPath, [toolPath, 'check', '--input-file', issueFile, '--cwd', cwd], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.deepEqual(Object.keys(payload).sort(), ['checked', 'missing', 'unchecked']);
    assert.equal(payload.unchecked, 0);
    assert.ok(payload.missing.some((entry) => entry.ref === 'NewWidget' && entry.kind === 'symbol' && entry.section === 'Scope'));
    assert.ok(payload.missing.every((entry) => entry.kind && entry.ref && entry.section));
    fs.writeFileSync(outputFile, result.stdout);
    assert.ok(fs.readFileSync(outputFile, 'utf8').length > 0);
    fs.rmSync(directory, { recursive: true, force: true });
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('non-references, commands, URLs, options, and ordinary words are not checked', () => {
  const cwd = makeRepository();
  try {
    const text = [
      '# No references to check',
      '',
      '## Problem',
      'Run `git grep -w -F -l` and `/sai-explore` with `work`/`context`, an `https://example.com/doc` link, and `--document-file`.',
      '',
      '## Goal',
      'None.',
      '',
      '## Scope',
      '- None.',
      '',
      '## Non-goals',
      'None.',
      '',
      '## Maturity',
      'Ready to propose',
      '',
    ].join('\n');
    const result = precheck.checkIssue(text, { cwd });
    assert.equal(result.checked, 0);
    assert.deepEqual(result.missing, []);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('the CLI rejects a wrong invocation with exit 2 and changes nothing', () => {
  const directory = temporaryDirectory('issue-precheck-usage-');
  try {
    const issueFile = path.join(directory, 'issue.md');
    fs.writeFileSync(issueFile, ISSUE);
    const run = (args) => spawnSync(process.execPath, [toolPath, ...args], { encoding: 'utf8', cwd: directory });
    assert.equal(run([]).status, 2);
    assert.equal(run(['check']).status, 2);
    assert.equal(run(['check', '--input-file', issueFile]).status, 2);
    assert.equal(run(['check', '--input-file', issueFile, '--cwd', directory, '--bogus']).status, 2);
    assert.equal(run(['check', '--input-file', path.join(directory, 'missing.md'), '--cwd', directory]).status, 2);
    assert.equal(run(['check', '--input-file', issueFile, '--cwd', path.join(directory, 'missing')]).status, 2);
    assert.equal(fs.readdirSync(directory).length, 1, 'a usage error creates nothing');
    const help = run(['check', '--help']);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /Usage: /);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('the issue format of a composed document keeps its parse after the precheck', () => {
  const cwd = makeRepository();
  try {
    const text = [
      '# A change',
      '',
      '## Problem',
      '`CommercialQuoteStatus` exists.',
      '',
      '## Goal',
      'Use it.',
      '',
      '## Scope',
      '- Use the type.',
      '',
      '## Non-goals',
      'None.',
      '',
      '## Open questions',
      'None.',
      '',
      '## Maturity',
      'Ready to propose',
      '',
      '## Change',
      '',
      '- Change name: a-change',
      '- Depends on: None',
      '- Backlog origin: https://github.com/owner/repo/issues/12',
      '',
    ].join('\n');
    assert.equal(checkDocument(text).dispatchable, true);
    assert.deepEqual(precheck.checkIssue(text, { cwd }).missing, []);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a reference the Creates line declares is not checked, and an undeclared one still is', () => {
  const cwd = makeRepository();
  try {
    const text = [
      '# Creates', '', '## Scope',
      '- `src/banner.js`, `./src/banner.js`, `src/banner.js:3`, `banner.js`, `BannerView`, and `BannerView.render` are new.',
      '- `src/other.js` and `OtherView.render` are not declared.',
      '', '## Change', '', '- Change name: banner', '- Creates: `src/banner.js`, `BannerView`', '',
    ].join('\n');
    assert.deepEqual(precheck.checkIssue(text, { cwd }).missing.map((entry) => entry.ref), ['src/other.js', 'OtherView.render']);
    // A malformed Creates line declares nothing, and its own references are never listed twice.
    const malformed = text.replace('- Creates: `src/banner.js`, `BannerView`', '- Creates: `src/banner.js`, BannerView');
    assert.ok(precheck.checkIssue(malformed, { cwd }).missing.every((entry) => entry.section !== 'Change'));
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a path outside the project is reported missing and never read, even when it exists', () => {
  const cwd = makeRepository();
  try {
    const outside = path.relative(cwd, path.join(root, 'package.json'));
    const text = ['# Outside', '', '## Problem', `\`${outside}:1\` and \`${path.join(root, 'package.json')}\` and \`../package.json\`.`, ''].join('\n');
    const result = precheck.checkIssue(text, { cwd });
    assert.deepEqual(result.missing.map((entry) => entry.kind).sort(), ['path', 'path', 'path-line']);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a bare filename matches a tracked file of exactly that name, not a suffix of another name', () => {
  const cwd = makeRepository();
  try {
    fs.writeFileSync(path.join(cwd, 'src', 'mywidget.ts'), 'export {};\n');
    git(cwd, ['add', '-A']);
    const text = ['# Names', '', '## Problem', '`widget.ts` is not `mywidget.ts`, and `widget.js:2` is.', ''].join('\n');
    const result = precheck.checkIssue(text, { cwd });
    assert.deepEqual(result.missing.map((entry) => entry.ref), ['widget.ts']);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('symbols git cannot search are counted as unchecked, never as found', () => {
  const cwd = temporaryDirectory('issue-precheck-norepo-');
  try {
    const text = ['# No repository', '', '## Problem', '`fooBarBaz` and `other_thing` and `fooBarBaz`.', ''].join('\n');
    const result = precheck.checkIssue(text, { cwd });
    assert.deepEqual(result, { checked: 0, unchecked: 2, missing: [] });
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a repeated reference is checked once and listed once per section', () => {
  const cwd = makeRepository();
  try {
    const text = ['# Repeats', '', '## Problem', '`QuoteStatus`, `QuoteStatus`, and `src/widget.js:2:7`.', '', '## Goal', '`QuoteStatus` again.', ''].join('\n');
    const result = precheck.checkIssue(text, { cwd });
    assert.equal(result.checked, 2);
    assert.deepEqual(result.missing, [
      { kind: 'symbol', ref: 'QuoteStatus', section: 'Problem' },
      { kind: 'symbol', ref: 'QuoteStatus', section: 'Goal' },
    ]);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('the CLI reads --flag=value and flags placed before the sub-command, as its usage guard accepts', () => {
  const cwd = makeRepository();
  const directory = temporaryDirectory('issue-precheck-equals-');
  try {
    const issueFile = path.join(directory, 'issue.md');
    fs.writeFileSync(issueFile, ISSUE);
    const run = (args) => spawnSync(process.execPath, [toolPath, ...args], { encoding: 'utf8' });
    const expected = run(['check', '--input-file', issueFile, '--cwd', cwd]);
    assert.equal(expected.status, 0, expected.stderr);
    for (const args of [['check', `--input-file=${issueFile}`, `--cwd=${cwd}`], ['--input-file', issueFile, 'check', '--cwd', cwd]]) {
      const result = run(args);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, expected.stdout);
    }
    assert.equal(run(['check', `--input-file=${issueFile}`]).status, 2);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a dotted Class.Method is found through a declaration of Class in the same file from that line on', () => {
  const cwd = makeRepository();
  try {
    fs.writeFileSync(path.join(cwd, 'src', 'store.js'), ['const unrelated = 1;', 'class Store {', '  save() {}', '}', ''].join('\n'));
    fs.writeFileSync(path.join(cwd, 'docs', 'notes.md'), 'Store is mentioned here, and delete appears too.\n');
    git(cwd, ['add', '-A']);
    const text = ['# Methods', '', '## Problem', '`Store.save` exists, `Store.delete` does not, `Gone.save` has no declaration.', ''].join('\n');
    const result = precheck.checkIssue(text, { cwd });
    assert.equal(result.checked, 3);
    assert.deepEqual(result.missing.map((entry) => entry.ref), ['Store.delete', 'Gone.save']);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a dotted name whose method precedes its class declaration is missing, and a non-declaration mention does not count', () => {
  const cwd = makeRepository();
  try {
    fs.writeFileSync(path.join(cwd, 'src', 'order.js'), ['function place() {}', 'class Order {', '}', ''].join('\n'));
    fs.writeFileSync(path.join(cwd, 'src', 'mention.js'), '// Order is referred to here\nfunction place() {}\n');
    git(cwd, ['add', '-A']);
    const text = ['# Declarations', '', '## Problem', '`Order.place` and `Mention.place`.', ''].join('\n');
    const result = precheck.checkIssue(text, { cwd });
    assert.deepEqual(result.missing.map((entry) => entry.ref), ['Order.place', 'Mention.place']);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a bare filename that git cannot list is counted as unchecked, never as missing', () => {
  const cwd = temporaryDirectory('issue-precheck-bare-');
  try {
    const text = ['# Bare name', '', '## Problem', '`widget.js` and `widget.js:3`.', ''].join('\n');
    const result = precheck.checkIssue(text, { cwd });
    assert.deepEqual(result, { checked: 0, unchecked: 2, missing: [] });
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a dotted Class.Method declared in a file with a non-ASCII name is found', () => {
  const cwd = makeRepository();
  try {
    fs.writeFileSync(path.join(cwd, 'src', 'café.js'), ['class Ledger {', '  settle() {}', '}', ''].join('\n'));
    git(cwd, ['add', '-A']);
    const text = ['# Unicode path', '', '## Problem', '`Ledger.settle` exists.', ''].join('\n');
    const result = precheck.checkIssue(text, { cwd });
    assert.deepEqual(result.missing, []);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('the --help content example runs through the precheck: the Creates: line skips the reference the change creates', () => {
  const [{ text }] = precheck.USAGE.subcommands.check.content;
  const result = precheck.checkIssue(text, { cwd: root });
  assert.deepEqual(result.missing, [], 'src/banner.js is declared in Creates: and sai/tools/usage.js exists');
  assert.equal(result.checked, 1);
  const undeclared = precheck.checkIssue(text.replace(/- Creates: .*\n/, ''), { cwd: root });
  assert.deepEqual(undeclared.missing.map((entry) => entry.ref), ['src/banner.js']);
  const help = spawnSync(process.execPath, [toolPath, 'check', '--help'], { encoding: 'utf8' });
  assert.match(help.stdout, /Creates: the references the "Creates:" line/);
  assert.match(help.stdout, /INVALID_CREATES/);
});

test('an abbreviated path with one whole-segment match is resolved, with its line when it is valid', () => {
  const cwd = makeRepository();
  try {
    fs.mkdirSync(path.join(cwd, 'web', 'src', 'features', 'orders', 'application'), { recursive: true });
    fs.mkdirSync(path.join(cwd, 'web', 'src', 'preorders', 'application'), { recursive: true });
    fs.writeFileSync(path.join(cwd, 'web', 'src', 'features', 'orders', 'application', 'index.js'), 'one\ntwo\n');
    fs.writeFileSync(path.join(cwd, 'web', 'src', 'preorders', 'application', 'index.js'), 'one\n');
    git(cwd, ['add', '-A']);
    const text = [
      '# Abbreviated', '', '## Scope',
      '- `features/orders/application/index.js` and `./features/orders/application/`.',
      '- `orders/application/index.js:2` and `orders/application/index.js:9`.',
      '- `src/widget.js` stays as written, and `preorders/application` matches only its own segments.',
      '', '## Change', '- Change name: abbreviated', '',
    ].join('\n');
    const result = precheck.checkIssue(text, { cwd });
    assert.deepEqual(result.missing, [
      { kind: 'path', ref: 'features/orders/application/index.js', section: 'Scope', resolved: 'web/src/features/orders/application/index.js' },
      { kind: 'path', ref: './features/orders/application/', section: 'Scope', resolved: 'web/src/features/orders/application' },
      { kind: 'path-line', ref: 'orders/application/index.js:2', section: 'Scope', resolved: 'web/src/features/orders/application/index.js:2' },
      { kind: 'path-line', ref: 'orders/application/index.js:9', section: 'Scope' },
      { kind: 'path', ref: 'preorders/application', section: 'Scope', resolved: 'web/src/preorders/application' },
    ]);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('an abbreviated path with several matches lists them as candidates, and a deleted tracked file never matches', () => {
  const cwd = makeRepository();
  try {
    fs.mkdirSync(path.join(cwd, 'app', 'shared'), { recursive: true });
    fs.mkdirSync(path.join(cwd, 'lib', 'shared'), { recursive: true });
    fs.writeFileSync(path.join(cwd, 'app', 'shared', 'util.js'), 'x\n');
    fs.writeFileSync(path.join(cwd, 'lib', 'shared', 'util.js'), 'y\n');
    git(cwd, ['add', '-A']);
    fs.rmSync(path.join(cwd, 'lib', 'shared'), { recursive: true, force: true });
    const text = ['# Several', '', '## Scope', '- `shared/util.js` and `ghost/util.js`.', '', '## Change', '- Change name: several', ''].join('\n');
    const result = precheck.checkIssue(text, { cwd });
    assert.deepEqual(result.missing, [
      { kind: 'path', ref: 'shared/util.js', section: 'Scope', resolved: 'app/shared/util.js' },
      { kind: 'path', ref: 'ghost/util.js', section: 'Scope' },
    ]);
    fs.mkdirSync(path.join(cwd, 'lib', 'shared'), { recursive: true });
    fs.writeFileSync(path.join(cwd, 'lib', 'shared', 'util.js'), 'y\n');
    const several = precheck.checkIssue(['# Several', '', '## Scope', '- `shared/util.js`.', '', '## Change', '- Change name: several', ''].join('\n'), { cwd });
    assert.deepEqual(several.missing, [
      { kind: 'path', ref: 'shared/util.js', section: 'Scope', candidates: ['app/shared/util.js', 'lib/shared/util.js'] },
    ]);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a stale line cannot choose between paths, and an empty file or reversed range cannot resolve', () => {
  const cwd = makeRepository();
  try {
    for (const dir of ['app', 'lib']) {
      fs.mkdirSync(path.join(cwd, dir, 'shared'), { recursive: true });
      fs.writeFileSync(path.join(cwd, dir, 'shared/util.js'), dir === 'app' ? 'one\ntwo\n' : '');
    }
    fs.writeFileSync(path.join(cwd, 'app/shared/empty.js'), '');
    fs.writeFileSync(path.join(cwd, 'app/shared/full.js'), 'one\n');
    git(cwd, ['add', '-A']);
    const text = '# Lines\n\n## Scope\n`shared/util.js:2` `shared/empty.js:1` `shared/full.js:8-1`\n';
    assert.deepEqual(precheck.checkIssue(text, { cwd }).missing, [
      { kind: 'path-line', ref: 'shared/util.js:2', section: 'Scope', candidates: ['app/shared/util.js:2', 'lib/shared/util.js:2'] },
      { kind: 'path-line', ref: 'shared/empty.js:1', section: 'Scope' },
      { kind: 'path-line', ref: 'shared/full.js:8-1', section: 'Scope' },
    ]);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a created directory is skipped with or without a trailing slash', () => {
  const cwd = makeRepository();
  try {
    fs.mkdirSync(path.join(cwd, 'app/shared/util'), { recursive: true });
    fs.writeFileSync(path.join(cwd, 'app/shared/util/a.js'), 'x');
    git(cwd, ['add', '-A']);
    const text = '# New\n\n## Scope\n`./shared/util/`\n\n## Change\n- Change name: new-dir\n- Creates: `shared/util`\n';
    assert.deepEqual(precheck.checkIssue(text, { cwd }), { checked: 0, unchecked: 0, missing: [] });
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a slashed path through an external link is neither found nor expanded', { skip: process.platform === 'win32' }, () => {
  const cwd = makeRepository();
  const outside = temporaryDirectory('issue-precheck-outside-');
  try {
    fs.writeFileSync(path.join(outside, 'file.js'), 'one\n');
    fs.mkdirSync(path.join(cwd, 'app/shared'), { recursive: true });
    fs.symlinkSync(path.join(outside, 'file.js'), path.join(cwd, 'app/shared/file.js'));
    fs.symlinkSync(outside, path.join(cwd, 'shared'));
    fs.writeFileSync(path.join(cwd, 'app/shared/missing.js'), 'one\n');
    git(cwd, ['add', '-A']);
    const text = '# Links\n\n## Scope\n`app/shared/file.js:1` `shared/missing.js`\n';
    assert.deepEqual(precheck.checkIssue(text, { cwd }).missing, [
      { kind: 'path-line', ref: 'app/shared/file.js:1', section: 'Scope' },
      { kind: 'path', ref: 'shared/missing.js', section: 'Scope' },
    ]);
    fs.unlinkSync(path.join(cwd, 'shared'));
    assert.deepEqual(precheck.checkIssue('# Links\n\n## Scope\n`shared/file.js:1`\n', { cwd }).missing,
      [{ kind: 'path-line', ref: 'shared/file.js:1', section: 'Scope' }]);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test('an abbreviated path git cannot list is counted as unchecked, never as missing', () => {
  const cwd = temporaryDirectory('issue-precheck-nogit-');
  try {
    const text = ['# No git', '', '## Scope', '- `features/orders/application` and `src/missing.js`.', '', '## Change', '- Change name: nogit', ''].join('\n');
    const result = precheck.checkIssue(text, { cwd });
    assert.deepEqual(result, { checked: 0, unchecked: 2, missing: [] }, 'src/missing.js is a slashed path too, so it is unchecked as well');
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

function rootSegmentOf(directory) {
  const resolved = path.resolve(directory);
  return resolved.slice(path.parse(resolved).root.length).split(path.sep)[0];
}

/** Makes the filesystem root hold exactly `names` for the tool, whatever the machine has there. */
function stubFilesystemRoot(t, names) {
  const exists = fs.existsSync;
  t.mock.method(fs, 'existsSync', (target) => {
    const resolved = path.resolve(target);
    const { root: base } = path.parse(resolved);
    if (resolved === base || path.dirname(resolved) !== base) return exists(target);
    return names.includes(path.basename(resolved));
  });
}

test('a slash-leading route whose first segment is absent at the filesystem root is not a reference', () => {
  const cwd = makeRepository();
  try {
    const absent = `sai-route-absent-${Date.now().toString(36)}`;
    assert.equal(fs.existsSync(path.join(path.parse(cwd).root, absent)), false);
    const text = [
      '# Routes', '', '## Problem',
      `\`/${absent}/pantry\`, \`/${absent}/recipes/:id\`, \`/${absent}/[id]\`, \`/${absent}?q=x\`, and \`/${absent}/app.ts:3\`.`,
      '',
    ].join('\n');
    assert.deepEqual(precheck.checkIssue(text, { cwd }), { checked: 0, unchecked: 0, missing: [] });
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a bare slash, an empty first segment, and a slash word are never checked, even when the word exists at the root', (t) => {
  const cwd = makeRepository();
  try {
    stubFilesystemRoot(t, ['tmp']);
    const text = ['# Bare', '', '## Problem', '`/`, `//x`, `/:12`, `/tmp`, `/tmp:12`, and `/sai-plan`.', ''].join('\n');
    assert.deepEqual(precheck.checkIssue(text, { cwd }), { checked: 0, unchecked: 0, missing: [] });
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a slash-leading path whose first segment exists at the filesystem root is checked and reported when missing', () => {
  const cwd = makeRepository();
  try {
    const rootSegment = rootSegmentOf(cwd);
    const text = ['# Machine path', '', '## Problem', `\`/${rootSegment}/sai-precheck-missing.js\`.`, ''].join('\n');
    assert.deepEqual(precheck.checkIssue(text, { cwd }), {
      checked: 1,
      unchecked: 0,
      missing: [{ kind: 'path', ref: `/${rootSegment}/sai-precheck-missing.js`, section: 'Problem' }],
    });
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('the file extension plays no part: the first segment alone decides, with or without a second segment', (t) => {
  const cwd = makeRepository();
  try {
    stubFilesystemRoot(t, ['srv', 'swap.img']);
    const text = [
      '# Extensions', '', '## Problem',
      '`/api/data.json`, `/src/widget.js`, `/robots.txt`, `/srv/data.json`, `/srv/pantry:3`, and `/swap.img`.',
      '',
    ].join('\n');
    const result = precheck.checkIssue(text, { cwd });
    assert.deepEqual(result.missing.map((entry) => entry.ref), ['/srv/data.json', '/srv/pantry:3', '/swap.img']);
    assert.equal(result.checked, 3);
    assert.equal(result.unchecked, 0);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('a relative --cwd looks the first segment up at the filesystem root, never in the project', () => {
  const cwd = makeRepository();
  try {
    const projectOnly = `sai-project-only-${path.basename(cwd)}`;
    fs.mkdirSync(path.join(cwd, projectOnly));
    const machinePath = `/${rootSegmentOf(cwd)}/sai-precheck-missing.js`;
    fs.writeFileSync(path.join(cwd, 'issue.md'), `# Relative\n\n## Problem\n\`/${projectOnly}/tools\` and \`${machinePath}\`.\n`);
    const run = spawnSync(process.execPath, [toolPath, 'check', '--input-file', 'issue.md', '--cwd', '.'], { cwd, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(JSON.parse(run.stdout), {
      checked: 1,
      unchecked: 0,
      missing: [{ kind: 'path', ref: machinePath, section: 'Problem' }],
    });
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('the --help text states which slash-leading tokens are checked', () => {
  const help = spawnSync(process.execPath, [toolPath, 'check', '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /first segment exists at the filesystem root of the --cwd volume/);
});
