'use strict';

// The hybrid comparison of change-document.js: whitespace-only differences are no hunks, every
// other difference of a non-metadata field is a word-level hunk the caller judges in a change
// verdicts file; `compare-set` applies it to a published set and `plan-handoff` prints the
// /sai-plan hand-off block. The closed formats of `--help` are passed through their validators.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const repoRoot = path.resolve(__dirname, '..');
const toolPath = path.join(repoRoot, 'sai', 'tools', 'change-document.js');
const doc = require(toolPath);

const BASE = doc.DISPATCHABLE_EXAMPLE;
const run = (...args) => spawnSync(process.execPath, [toolPath, ...args], { encoding: 'utf8' });
const help = (subcommand) => {
  const result = run(subcommand, '--help');
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
};

function scratch() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'change-document-compare-'));
}

function write(dir, name, value) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
  return file;
}

const judge = (result, verdict) => ({ comparison_hash: result.comparison_hash, verdicts: result.hunks.map((hunk) => ({ hunk: hunk.id, verdict })) });

/**
 * The JSON block that follows the first line of `help` holding `marker`: the indented lines from the
 * next line starting with "{" through its matching "}" line, parsed.
 */
function jsonAfter(text, marker) {
  const lines = text.split('\n');
  let start = lines.findIndex((line) => line.includes(marker));
  assert.ok(start >= 0, `help names ${marker}`);
  start = lines.findIndex((line, index) => index > start && line.trim() === '{');
  const indentation = lines[start].indexOf('{');
  const end = lines.findIndex((line, index) => index > start && line.indexOf('}') === indentation && line.trim() === '}');
  return JSON.parse(lines.slice(start, end + 1).join('\n'));
}

test('a whitespace-only difference is metadata with no hunks', () => {
  const amended = BASE.replace('Show the greeting in a banner.', 'Show  the greeting\tin a   banner. ');
  const result = doc.compareDocuments(BASE, amended);
  assert.equal(result.amend_kind, 'metadata');
  assert.deepEqual(result.hunks, []);
  assert.deepEqual(result.changed_fields, ['Goal']);
});

test('a case, accent, or inner-space typo is a hunk awaiting its verdict', () => {
  for (const amendedGoal of ['Show the greeting in a Banner.', 'Show the gréeting in a banner.', 'Show the greeting in a ban ner.']) {
    const result = doc.compareDocuments(BASE, BASE.replace('Show the greeting in a banner.', amendedGoal));
    assert.equal(result.amend_kind, null, amendedGoal);
    assert.equal(result.hunks.length, 1, amendedGoal);
    assert.equal(result.hunks[0].field, 'Goal');
  }
  const typo = BASE.replace('Show the greeting in a banner.', 'Show the greeting in a Banner.');
  const result = doc.compareDocuments(BASE, typo);
  assert.deepEqual(result.hunks, [{ id: 'h1', field: 'Goal', stored: 'banner.', amended: 'Banner.', before: 'Show the greeting in a', after: '' }]);
  assert.equal(doc.compareDocuments(BASE, typo, judge(result, 'typographic')).amend_kind, 'metadata');
  assert.equal(doc.compareDocuments(BASE, typo, judge(result, 'content')).amend_kind, 'content');
});

test('a negation is a hunk with its context words', () => {
  const stored = BASE.replace('The greeting is easy to miss.', 'The banner must hide the greeting on small screens.');
  const amended = stored.replace('must hide', 'must not hide');
  const result = doc.compareDocuments(stored, amended);
  assert.deepEqual(result.hunks, [{ id: 'h1', field: 'Problem', stored: '', amended: 'not', before: 'The banner must', after: 'hide the greeting on small' }]);
  assert.equal(result.amend_kind, null);
});

test('a metadata-line change produces no hunk', () => {
  const amended = BASE.replace('- Depends on: None', '- Depends on: None\n- Backlog origin: https://github.com/owner/repo/issues/8\n- Explore origin: claude 88a1341a-aab7-4efe-82d8-58de66098f65');
  const result = doc.compareDocuments(BASE, amended);
  assert.equal(result.amend_kind, 'metadata');
  assert.deepEqual(result.hunks, []);
  assert.deepEqual(result.changed_fields, ['Change: Backlog origin', 'Change: Explore origin']);
});

test('hunk ids and the comparison hash are deterministic, in field order then position', () => {
  const amended = BASE
    .replace('# Show the greeting in a banner', '# Show the welcome in a banner')
    .replace('The greeting is easy to miss.', 'The greeting is hard to see and easy to miss.')
    .replace('- I1: The banner reuses the existing renderer.', '- I1: The banner reuses the new renderer.');
  const first = doc.compareDocuments(BASE, amended);
  const second = doc.compareDocuments(BASE, amended);
  assert.deepEqual(first, second);
  assert.deepEqual(first.hunks.map((hunk) => [hunk.id, hunk.field]), [['h1', 'Title'], ['h2', 'Problem'], ['h3', 'Implementation notes']]);
  assert.match(first.comparison_hash, /^[0-9a-f]{64}$/);
  assert.equal(first.comparison_hash, doc.comparisonHash(first.hunks));
  assert.notEqual(first.comparison_hash, doc.compareDocuments(BASE, BASE.replace('miss.', 'see.')).comparison_hash);
});

test('change verdicts are validated: a missing hunk, a duplicate, a wrong hash, or a bad value throws', () => {
  const amended = doc.COMPARE_AMENDED_EXAMPLE;
  const result = doc.compareDocuments(BASE, amended);
  assert.equal(result.hunks.length, 2);
  const good = judge(result, 'typographic');
  assert.equal(doc.compareDocuments(BASE, amended, good).amend_kind, 'metadata');
  const cases = [
    [{ ...good, verdicts: good.verdicts.slice(1) }, /hunk h1 has no verdict/],
    [{ ...good, verdicts: [...good.verdicts, good.verdicts[0]] }, /judged more than once/],
    [{ ...good, comparison_hash: '0'.repeat(64) }, /comparison_hash differs/],
    [{ ...good, verdicts: [{ hunk: 'h1', verdict: 'cosmetic' }, good.verdicts[1]] }, /typographic or content/],
    [{ ...good, verdicts: [...good.verdicts, { hunk: 'h9', verdict: 'content' }] }, /does not have/],
    [{ ...good, extra: true }, /unknown key/],
    [[], /one JSON object/],
  ];
  for (const [verdicts, message] of cases) assert.throws(() => doc.compareDocuments(BASE, amended, verdicts), message);
});

test('compare: the command line asks for verdicts, then reads them; an invalid file exits 1', () => {
  const dir = scratch();
  try {
    const stored = write(dir, 'stored.md', BASE);
    const amended = write(dir, 'amended.md', doc.COMPARE_AMENDED_EXAMPLE);
    const pending = run('compare', '--stored-file', stored, '--document-file', amended);
    assert.equal(pending.status, 0, pending.stderr);
    const body = JSON.parse(pending.stdout);
    assert.deepEqual(Object.keys(body), ['ok', 'amend_kind', 'changed_fields', 'hunks', 'comparison_hash', 'verdicts_required']);
    assert.equal(body.amend_kind, null);
    assert.equal(body.verdicts_required, true);
    const verdicts = write(dir, 'change-verdicts.json', judge(body, 'content'));
    const judged = JSON.parse(run('compare', '--stored-file', stored, '--document-file', amended, '--change-verdicts-file', verdicts).stdout);
    assert.equal(judged.amend_kind, 'content');
    assert.equal('verdicts_required' in judged, false);
    write(dir, 'change-verdicts.json', 'not json');
    const invalid = run('compare', '--stored-file', stored, '--document-file', amended, '--change-verdicts-file', verdicts);
    assert.equal(invalid.status, 1);
    assert.equal(JSON.parse(invalid.stdout).ok, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('compare --help: the change verdicts example judges the comparison of its example documents', () => {
  const text = help('compare');
  const example = jsonAfter(text, 'the change verdicts file reads:');
  assert.deepEqual(example, doc.CHANGE_VERDICTS_EXAMPLE);
  const hunks = jsonAfter(text, 'hunks reads:').hunks;
  assert.deepEqual(hunks, doc.compareDocuments(BASE, doc.COMPARE_AMENDED_EXAMPLE).hunks);
  const dir = scratch();
  try {
    const result = run('compare', '--stored-file', write(dir, 'stored.md', BASE), '--document-file', write(dir, 'amended.md', doc.COMPARE_AMENDED_EXAMPLE),
      '--change-verdicts-file', write(dir, 'change-verdicts.json', example));
    assert.equal(result.status, 0, result.stdout);
    assert.equal(JSON.parse(result.stdout).amend_kind, 'content');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/** A slice document of the set: a different change name and title. */
const sliceDoc = (name) => BASE.replace('greeting-banner', name).replace('# Show the greeting in a banner', `# Show the ${name}`);

function publish(dir, texts) {
  return {
    documents: texts.map((text, index) => {
      const name = doc.changeNameOf(text);
      return { change_name: name, document_file: write(dir, `published-${index}.md`, text), hash: doc.hashDocument(text) };
    }),
  };
}

test('compare-set: unchanged, membership by order and by names, content, and verdicts_required', () => {
  const dir = scratch();
  try {
    const first = sliceDoc('first-slice');
    const second = sliceDoc('second-slice');
    const published = write(dir, 'published.json', publish(dir, [first, second]));
    const current = (...texts) => texts.flatMap((text, index) => ['--document-file', write(dir, `current-${index}.md`, text)]);
    const compare = (texts, extra = []) => {
      const result = run('compare-set', '--published-file', published, ...current(...texts), ...extra);
      assert.equal(result.status, 0, result.stdout + result.stderr);
      return JSON.parse(result.stdout);
    };

    const same = compare([first, second.replace('easy to miss.', 'easy  to\tmiss.')]);
    assert.equal(same.result, 'unchanged');
    assert.deepEqual(same.documents, [{ change_name: 'first-slice', result: 'unchanged' }, { change_name: 'second-slice', result: 'unchanged' }]);
    assert.deepEqual(same.hunks, []);

    assert.equal(compare([second, first]).result, 'membership', 'another order');
    const renamed = compare([first, sliceDoc('third-slice')]);
    assert.equal(renamed.result, 'membership', 'another name');
    assert.deepEqual(renamed.hunks, []);
    assert.equal(compare([first]).result, 'membership', 'a removed slice');

    const edited = [first.replace('in a banner.', 'in a Banner.'), second.replace('greeting text.', 'welcome text.')];
    const pending = compare(edited);
    assert.equal(pending.result, 'verdicts_required');
    assert.deepEqual(pending.hunks.map((hunk) => hunk.id), ['first-slice:h1', 'second-slice:h1']);
    assert.deepEqual(pending.documents.map((entry) => entry.result), ['verdicts_required', 'verdicts_required']);

    const verdicts = { comparison_hash: pending.comparison_hash, verdicts: [{ hunk: 'first-slice:h1', verdict: 'typographic' }, { hunk: 'second-slice:h1', verdict: 'content' }] };
    const content = compare(edited, ['--change-verdicts-file', write(dir, 'change-verdicts.json', verdicts)]);
    assert.equal(content.result, 'content');
    assert.deepEqual(content.documents, [{ change_name: 'first-slice', result: 'unchanged' }, { change_name: 'second-slice', result: 'content' }]);
    verdicts.verdicts[1].verdict = 'typographic';
    assert.equal(compare(edited, ['--change-verdicts-file', write(dir, 'change-verdicts.json', verdicts)]).result, 'unchanged');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('compare-set: a published document that does not match its hash exits 1', () => {
  const dir = scratch();
  try {
    const published = publish(dir, [BASE]);
    fs.writeFileSync(published.documents[0].document_file, BASE.replace('miss.', 'see.'));
    const result = run('compare-set', '--published-file', write(dir, 'published.json', published), '--document-file', write(dir, 'current.md', BASE));
    assert.equal(result.status, 1);
    assert.match(JSON.parse(result.stdout).error, /does not match its published hash/);
    const malformed = run('compare-set', '--published-file', write(dir, 'bad.json', { documents: [{ change_name: 'x', document_file: 'relative.md', hash: 'abc' }] }), '--document-file', write(dir, 'current.md', BASE));
    assert.equal(malformed.status, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('compare-set --help: the published file example passes the validator once its path names the published document', () => {
  const example = jsonAfter(help('compare-set'), 'Published file (closed format)');
  assert.deepEqual(example, doc.PUBLISHED_EXAMPLE);
  const dir = scratch();
  try {
    const file = write(dir, 'greeting-banner.md', BASE);
    const published = JSON.parse(JSON.stringify(example).replace(JSON.stringify(doc.PUBLISHED_EXAMPLE_FILE).slice(1, -1), JSON.stringify(file).slice(1, -1)));
    assert.deepEqual(doc.readPublishedFile(write(dir, 'published.json', published)).map((entry) => entry.change_name), ['greeting-banner']);
    const result = run('compare-set', '--published-file', path.join(dir, 'published.json'), '--document-file', file);
    assert.equal(result.status, 0, result.stdout);
    assert.equal(JSON.parse(result.stdout).result, 'unchanged');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const PARENT = 'https://github.com/owner/repo/issues/7';
const OWN = 'https://github.com/owner/repo/issues/8';
const withOrigin = (origin) => BASE.replace('- Depends on: None', `- Depends on: None\n- Backlog origin: ${origin}`);

test('plan-handoff: a single document with its own issue URL gets form url', () => {
  const dir = scratch();
  try {
    const result = run('plan-handoff', '--document-file', write(dir, 'document.md', withOrigin(OWN)));
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      ok: true,
      form: 'url',
      origin: OWN,
      block: `\`\`\`\n/sai-plan ${OWN}\n\`\`\``,
      unattended_block: `\`\`\`\n/sai-plan --unattended ${OWN}\n\`\`\``,
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('plan-handoff: under --slice a parent URL gets form placeholder when the correspondence names another issue for this change', () => {
  const dir = scratch();
  try {
    const correspondence = write(dir, 'correspondence.json', doc.CORRESPONDENCE_EXAMPLE);
    const result = run('plan-handoff', '--document-file', write(dir, 'document.md', withOrigin(PARENT)), '--correspondence-file', correspondence, '--slice');
    assert.equal(result.status, 0, result.stderr);
    const body = JSON.parse(result.stdout);
    assert.equal(body.form, 'placeholder');
    assert.equal(body.origin, PARENT);
    assert.match(body.block, /^```\n\/sai-plan\n# Show the greeting in a banner\n## Problem\nThe greeting is easy to miss\.\n\.\.\.\n```$/);
    const single = JSON.parse(run('plan-handoff', '--document-file', path.join(dir, 'document.md'), '--correspondence-file', correspondence).stdout);
    assert.equal(single.form, 'placeholder', 'without --slice the correspondence still names another issue for this change');
    const own = JSON.parse(run('plan-handoff', '--document-file', path.join(dir, 'document.md'), '--slice').stdout);
    assert.equal(own.form, 'placeholder', '--slice without a correspondence gets form placeholder');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('plan-handoff: a document without an origin prints the placeholder block with its first 3 non-blank lines', () => {
  const result = doc.planHandoff(BASE);
  assert.deepEqual(result, {
    form: 'placeholder',
    origin: null,
    block: '```\n/sai-plan\n# Show the greeting in a banner\n## Problem\nThe greeting is easy to miss.\n...\n```',
    unattended_block: null,
  });
  assert.equal(doc.planHandoff(withOrigin('https://example.com/not-an-issue')).form, 'placeholder');
});

test('plan-handoff --target: the block names the chosen command in both forms and refuses another target', () => {
  assert.equal(doc.planHandoff(BASE, { target: 'sai-plan' }).block, doc.planHandoff(BASE).block, 'sai-plan is the default');
  const placeholder = doc.planHandoff(BASE, { target: 'sai-direct-build' });
  assert.equal(placeholder.form, 'placeholder');
  assert.equal(placeholder.block, '```\n/sai-direct-build\n# Show the greeting in a banner\n## Problem\nThe greeting is easy to miss.\n...\n```');
  const url = doc.planHandoff(withOrigin(doc.HANDOFF_ORIGIN_EXAMPLE), { target: 'sai-direct-build' });
  assert.equal(url.form, 'url');
  assert.equal(url.block, `\`\`\`\n/sai-direct-build ${doc.HANDOFF_ORIGIN_EXAMPLE}\n\`\`\``);
  assert.equal(url.unattended_block, `\`\`\`\n/sai-direct-build --unattended ${doc.HANDOFF_ORIGIN_EXAMPLE}\n\`\`\``);
  assert.throws(() => doc.planHandoff(BASE, { target: 'sai-build' }), /--target must be sai-plan or sai-direct-build/);
  const dir = scratch();
  try {
    const file = write(dir, 'document.md', BASE);
    const cli = JSON.parse(run('plan-handoff', '--document-file', file, '--target', 'sai-direct-build').stdout);
    assert.match(cli.block, /^```\n\/sai-direct-build\n/);
    const bad = run('plan-handoff', '--document-file', file, '--target', 'sai-build');
    assert.equal(bad.status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Direct Build: an unpublished amendment overrides even a matching slice URL', () => {
  const dir = scratch();
  try {
    const file = write(dir, 'document.md', withOrigin(OWN).replace('Show the greeting', 'Display the greeting'));
    const args = ['plan-handoff', '--document-file', file, '--target', 'sai-direct-build',
      '--slice', '--correspondence-file', write(dir, 'correspondence.json', doc.CORRESPONDENCE_EXAMPLE)];
    assert.equal(JSON.parse(run(...args).stdout).form, 'url');
    const stale = JSON.parse(run(...args, '--placeholder').stdout);
    assert.equal(stale.form, 'placeholder');
    assert.equal(stale.origin, OWN);
    assert.match(stale.block, /^```\n\/sai-direct-build\n# Display the greeting/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('plan-handoff --help: the correspondence example passes the validator and gives its example document form url under --slice', () => {
  const example = jsonAfter(help('plan-handoff'), 'Correspondence file:');
  assert.deepEqual(example, doc.CORRESPONDENCE_EXAMPLE);
  require('../sai/tools/backlog-slice-identity').checkIdentity(example);
  const dir = scratch();
  try {
    const result = run('plan-handoff', '--document-file', write(dir, 'document.md', withOrigin(doc.HANDOFF_ORIGIN_EXAMPLE)),
      '--correspondence-file', write(dir, 'correspondence.json', example), '--slice');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).form, 'url');
    const invalid = run('plan-handoff', '--document-file', path.join(dir, 'document.md'), '--correspondence-file', write(dir, 'bad.json', { version: 2 }));
    assert.equal(invalid.status, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
