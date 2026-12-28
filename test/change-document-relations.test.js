'use strict';

// The relation keys of `## Change` (`Parent`, `Child`, and URL values of `Depends on`/`Blocked by`), the lines a publication
// writes inside the section, the importer's check of a published body, and the set's reading of a URL on `Depends on`.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const doc = require(path.join(repoRoot, 'sai', 'tools', 'change-document.js'));

const ORIGIN = 'https://github.com/owner/repo/issues/850';
const PARENT = 'https://github.com/owner/repo/issues/849';
const SIBLING = 'https://github.com/owner/repo/issues/851';
const OUTSIDE = 'https://github.com/owner/repo/issues/17';

function withChange(lines) {
  const change = ['## Change', '', ...lines.map((line) => `- ${line}`), ''].join('\n');
  return doc.DISPATCHABLE_EXAMPLE.replace(/## Change[\s\S]*$/, change);
}

// The body an issue carries: the document without its title line, as the importer reads it.
const bodyOf = (text) => text.replace(/^# .*\n+/, '');

const problemsOf = (text) => doc.checkDocument(text).violations.map((entry) => entry.problem);

test('Parent and Child are known keys: one parent value, children comma-separated, each once', () => {
  const ok = doc.checkDocument(withChange(['Change name: greeting-banner', 'Depends on: None', `Parent: ${PARENT}`, `Child: sub-one, ${SIBLING}`]));
  assert.equal(ok.ok, true, JSON.stringify(ok.violations));
  assert.equal(ok.change.parent, PARENT);
  assert.deepEqual(ok.change.children, ['sub-one', SIBLING]);

  const twoParents = problemsOf(withChange(['Change name: greeting-banner', `Parent: ${PARENT}, ${SIBLING}`]));
  assert.ok(twoParents.includes('INVALID_PARENT'));

  const repeatedChild = problemsOf(withChange(['Change name: greeting-banner', `Child: ${SIBLING}, ${SIBLING}`]));
  assert.ok(repeatedChild.includes('DUPLICATE_CHILD'));

  const repeatedKey = problemsOf(withChange(['Change name: greeting-banner', `Parent: ${PARENT}`, `Parent: ${SIBLING}`]));
  assert.ok(repeatedKey.includes('DUPLICATE_CHANGE_KEY'));

  const unknown = problemsOf(withChange(['Change name: greeting-banner', 'Prerequisite: x']));
  assert.ok(unknown.includes('UNKNOWN_CHANGE_KEY'));
});

test('Depends on accepts names and URLs, and refuses a repeated entry or the document\'s own Backlog origin', () => {
  const mixed = doc.checkDocument(withChange(['Change name: greeting-banner', `Depends on: sibling-one, ${SIBLING}`, `Backlog origin: ${ORIGIN}`]));
  assert.deepEqual(mixed.change.depends_on, ['sibling-one', SIBLING]);
  assert.ok(!mixed.violations.some((entry) => entry.problem === 'DEPENDENCY_FORMAT'), JSON.stringify(mixed.violations));

  assert.ok(problemsOf(withChange(['Change name: greeting-banner', `Depends on: ${SIBLING}, ${SIBLING}`])).includes('DUPLICATE_DEPENDENCY'));
  assert.ok(problemsOf(withChange(['Change name: greeting-banner', `Depends on: ${ORIGIN}`, `Backlog origin: ${ORIGIN}`])).includes('DEPENDENCY_IS_ORIGIN'));
  assert.ok(problemsOf(withChange(['Change name: greeting-banner', 'Depends on: #17'])).includes('DEPENDENCY_FORMAT'));
  assert.ok(problemsOf(withChange(['Change name: greeting-banner', `Blocked by: ${OUTSIDE}, ${OUTSIDE}`])).includes('DUPLICATE_BLOCKER'));
});

test('withRelations writes one line per key inside ## Change, with URLs, keeping every other value as written', () => {
  const text = withChange(['Change name: greeting-banner', 'Depends on: sibling-one, other-ext']);
  const written = doc.withRelations(text, { parent: PARENT, urls: new Map([['sibling-one', SIBLING]]) });
  assert.match(written, new RegExp(`^- Parent: ${PARENT}$`, 'm'));
  assert.match(written, new RegExp(`^- Depends on: ${SIBLING}, other-ext$`, 'm'));
  assert.equal((written.match(/Depends on:/g) || []).length, 1, 'one Depends on line');
  assert.equal(doc.checkDocument(written).ok, true, JSON.stringify(doc.checkDocument(written).violations));

  // Writing again replaces the lines it wrote: nothing is appended twice.
  const again = doc.withRelations(written, { parent: PARENT, urls: new Map([['sibling-one', SIBLING]]) });
  assert.equal(again, written);

  // A body without a ## Change section carries no relation line at all.
  const parentBody = 'Agreed whole objective\n';
  assert.equal(doc.withRelations(parentBody, { parent: PARENT, children: [SIBLING] }), parentBody);
});

test('a published part passes the importer check, and a repeated Depends on line does not', () => {
  const agreed = withChange(['Change name: greeting-banner', 'Depends on: sibling-one', `Backlog origin: ${ORIGIN}`]);
  const published = doc.withRelations(bodyOf(agreed), { parent: PARENT, urls: new Map([['sibling-one', SIBLING]]) });
  assert.deepEqual(doc.publishedBodyViolations(published, { title: 'Greeting banner' }), []);

  const repeated = published.replace(/- Backlog origin:/, `- Depends on: ${OUTSIDE}\n- Backlog origin:`);
  const problems = doc.publishedBodyViolations(repeated, { title: 'Greeting banner' }).map((entry) => entry.problem);
  assert.ok(problems.includes('DUPLICATE_CHANGE_KEY'), JSON.stringify(problems));
});

test('a published parent is checked only through its ## Change section', () => {
  assert.deepEqual(doc.publishedBodyViolations('Agreed whole objective\n', { part: false }), []);
  const withChangeSection = 'Agreed whole objective\n\n## Change\n\n- Child: sub-one, sub-two\n- Child: sub-three\n';
  const problems = doc.publishedBodyViolations(withChangeSection, { part: false }).map((entry) => entry.problem);
  assert.ok(problems.includes('DUPLICATE_CHANGE_KEY'), JSON.stringify(problems));
});

test('composing a document keeps its Parent and Child values, URLs included', () => {
  const issue = bodyOf(withChange(['Change name: greeting-banner', 'Depends on: None', `Parent: ${PARENT}`, `Child: sub-one, ${SIBLING}`]));
  const composed = doc.composeChangeDocument(`# Greeting banner\n\n${issue}`, { backlogOrigin: ORIGIN });
  assert.match(composed, new RegExp(`^- Parent: ${PARENT}$`, 'm'));
  assert.match(composed, new RegExp(`^- Child: sub-one, ${SIBLING}$`, 'm'));
});

test('a URL on Depends on that names a sibling\'s Backlog origin is that sibling\'s name; an outside URL is read, never missing', () => {
  const resolve = doc.setReferenceNames([
    { name: 'sibling-one', change: { backlog_origin: SIBLING } },
    { name: 'greeting-banner', change: { backlog_origin: ORIGIN } },
  ]);
  assert.equal(resolve(SIBLING), 'sibling-one');
  assert.equal(resolve('sibling-one'), 'sibling-one');
  assert.equal(resolve(OUTSIDE), OUTSIDE);

  // A lone document naming an outside issue by URL: the URL is an external reference, not a missing name.
  const dependent = withChange(['Change name: greeting-banner', `Depends on: ${OUTSIDE}`, `Backlog origin: ${ORIGIN}`]);
  const open = doc.checkSet([dependent], new Map([[OUTSIDE, { state: 'open', reason: null }]]));
  assert.equal(open.violations.some((entry) => entry.problem === 'MISSING_DEPENDENCY'), false, JSON.stringify(open.violations));
  assert.equal(open.violations.some((entry) => entry.problem === 'DEPENDENCY_CYCLE'), false);

  // A delivered outside issue leaves the line, as a delivered name does.
  const closed = doc.checkSet([dependent], new Map([[OUTSIDE, { state: 'closed', reason: null }]]));
  assert.deepEqual(closed.removed.map((entry) => entry.name), [OUTSIDE]);
  assert.doesNotMatch(closed.texts[0], new RegExp(OUTSIDE.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')));
});

test('the escaped marker of an HTML description is never read as a ## Change line', () => {
  const html = '<h1>Greeting</h1><h2>Problem</h2><p>P</p><h2>Change</h2><ul><li>Change name: greeting-banner</li>'
    + `<li>Depends on: None</li><li>Parent: ${PARENT}</li></ul><pre>sai-backlog-slices@1 {"version":1}</pre>`;
  const composed = doc.composeChangeDocument(html, { backlogOrigin: ORIGIN });
  assert.doesNotMatch(composed, /sai-backlog-slices/);
  assert.match(composed, new RegExp(`^- Parent: ${PARENT}$`, 'm'));
  assert.deepEqual(doc.readIssue(html).change.name, 'greeting-banner');
});

test('withRelations maps the names of Blocked by as those of Depends on, and adds given dependencies without dropping one', () => {
  const text = withChange(['Change name: greeting-banner', `Depends on: sibling-one, ${OUTSIDE}`, 'Blocked by: sibling-one, other-ext']);
  const written = doc.withRelations(text, { urls: new Map([['sibling-one', SIBLING]]), depends: [SIBLING, PARENT] });
  assert.match(written, new RegExp(`^- Depends on: ${SIBLING}, ${OUTSIDE}, ${PARENT}$`, 'm'));
  assert.match(written, new RegExp(`^- Blocked by: ${SIBLING}, other-ext$`, 'm'));
  // A malformed value stays as written, so the importer's check reports it.
  assert.match(doc.withRelations(withChange(['Change name: greeting-banner', 'Depends on: one two'])), /^- Depends on: one two$/m);
});

test('a published part that names its own issue fails the importer check', () => {
  const body = bodyOf(withChange(['Change name: greeting-banner', `Depends on: ${SIBLING}`]));
  assert.deepEqual(doc.publishedBodyViolations(body), []);
  assert.deepEqual(doc.publishedBodyViolations(body, { origin: SIBLING }).map((entry) => entry.problem), ['DEPENDENCY_IS_ORIGIN']);
});

test('an HTML body is checked as the importer converts it', () => {
  const html = '<p>Objective</p><h2>Change</h2><ul><li>Child: sub-one</li><li>Child: sub-two</li></ul>';
  assert.deepEqual(doc.publishedBodyViolations(html, { part: false }).map((entry) => entry.problem), ['DUPLICATE_CHANGE_KEY']);
});

const { document } = require('./helpers/change-document-fixture');

test('a set reads a member URL as its name, and refuses the name and the URL of one member together', () => {
  const member = document('sibling-one', { origin: SIBLING });
  const byUrl = doc.checkSet([document('greeting-banner', { dependencies: SIBLING }), member]);
  assert.equal(byUrl.ok, true, JSON.stringify(byUrl.violations));
  assert.deepEqual(byUrl.order, ['sibling-one', 'greeting-banner']);
  assert.deepEqual(byUrl.dependencies, []);

  const both = doc.checkSet([document('greeting-banner', { dependencies: `sibling-one, ${SIBLING}` }), member]);
  assert.deepEqual(both.violations.map((entry) => entry.problem), ['DUPLICATE_DEPENDENCY']);

  // The recorded slices of a published set name a member whose document carries no Backlog origin.
  const slices = [{ change_name: 'sibling-one', issue: SIBLING }];
  const recorded = doc.readSet([document('greeting-banner', { dependencies: SIBLING }), document('sibling-one')], { slices });
  assert.deepEqual(recorded.documents[0].dependencies, ['sibling-one']);
});

test('an open outside URL on Depends on is reported with its state and fails nothing', () => {
  const set = doc.checkSet([document('greeting-banner', { dependencies: OUTSIDE })], new Map([[OUTSIDE, { state: 'open', reason: null }]]));
  assert.equal(set.ok, true, JSON.stringify(set.violations));
  assert.deepEqual(set.dependencies, [{ document: 'greeting-banner', name: OUTSIDE, state: 'open', reason: null }]);
});

test('attach-origin compares a part URL on Depends on as the name the correspondence records', () => {
  const correspondence = { version: 1, platform: 'github', role: 'parent', parent: PARENT,
    slices: [{ change_name: 'sibling-one', issue: SIBLING, depends_on: [] }, { change_name: 'greeting-banner', issue: ORIGIN, depends_on: ['sibling-one'] }] };
  const attached = doc.attachBacklogOrigins([document('sibling-one'), document('greeting-banner', { dependencies: `${SIBLING}, ${OUTSIDE}` })], correspondence);
  assert.equal(attached.ok, true);
});

test('an issue published before the relations moved imports with one loose Parent line, and not with a repeated key', () => {
  const issue = `${withChange(['Change name: greeting-banner', 'Depends on: None'])}\nParent: ${PARENT}\n`;
  const composed = doc.composeChangeDocument(issue, { backlogOrigin: ORIGIN });
  assert.equal(doc.checkDocument(composed).ok, true);
  assert.match(composed, new RegExp(`^- Parent: ${PARENT}$`, 'm'));
  assert.throws(() => doc.composeChangeDocument(`${issue}Depends on: ${SIBLING}\n`), /"Depends on" appears more than once/);
});
