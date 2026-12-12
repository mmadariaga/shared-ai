'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.join(__dirname, '..');
const read = relative => fs.readFileSync(path.join(repoRoot, relative), 'utf8');

const POLICY = 'sai/policies/expert.md';
const STEP = 'sai/commands/explore/steps/route-selector.md';
const HEADING = '## Expert checkpoint';

function startQuestion() {
  const paragraph = read(POLICY).split('\n').find(line => line.startsWith('**The Start question.**'));
  assert.ok(paragraph, 'the policy carries the Start question paragraph');
  return paragraph;
}

function checkpointSection(text) {
  const heading = new RegExp(`^${HEADING}$`, 'm').exec(text);
  assert.ok(heading, `${STEP} carries a ${HEADING} section`);
  const next = text.indexOf('\n## ', heading.index + HEADING.length);
  return next === -1 ? text.slice(heading.index) : text.slice(heading.index, next);
}

test('the explore checkpoint references the canonical Start question instead of copying its options', () => {
  const step = checkpointSection(read(STEP));
  assert.match(step, /canonical Start set of `@sai\/policies\/expert\.md` § The Start question/);
  const options = [...startQuestion().matchAll(/`([^`]+)` \(`(no|auto|ask)`\)/g)]
    .map(([, label, value]) => [label, value]);
  assert.deepEqual(options, [
    ['No', 'no'],
    ['Yes, decide the corrections', 'auto'],
    ['Yes, ask me before keeping them', 'ask'],
  ]);
  for (const [label] of options) {
    // Word boundaries distinguish the No label from words such as Note.
    assert.doesNotMatch(step, new RegExp(`\\b${label}\\b`), `the Explore card does not copy the ${label} option`);
  }
  assert.doesNotMatch(step, /`Yes` \(`yes`\)/);
});

test('the checkpoint asks a document-specific question without announcing a route', () => {
  const step = checkpointSection(read(STEP));
  assert.match(step, /`Hand these change documents to the expert agent before continuing\? A new worker reads them against the agreed Goal, Scope, Capabilities, and Edge cases, and proposes corrections\.`/);
  assert.doesNotMatch(step, /before this Direct build starts/i);
});

test('publication records the finalized export rather than the origin write-back', () => {
  const text = read(STEP);
  const comparison = text.split('\n').find(line => line.startsWith('**Backlog comparison inputs.**'));
  const published = text.split('\n').find(line => line.startsWith('**Published state.**'));
  assert.match(comparison, /Export the current stored documents after the checkpoint/);
  assert.match(published, /`document_file` and `hash` actually used by `to-backlog`/);
  assert.match(published, /Keep origin-transport exports separate from this publication baseline/);
  assert.match(text.split('## Publish and stop close\n')[1].split('\n## ')[0],
    /On complete publication success, record the \*\*Published state\*\*/);
});

test('the Start question explicitly shares its options with the Explore checkpoint', () => {
  assert.match(startQuestion(), /The per-set mode question of the `\/sai-explore` checkpoint offers this same set/);
});

test('the checkpoint precedes the shared batch, the publication, and the Direct Build batch', () => {
  const text = read(STEP);
  const at = heading => {
    const index = text.indexOf(`\n${heading}`);
    assert.ok(index !== -1, `${STEP} carries ${heading}`);
    return index;
  };
  const checkpoint = at('## Expert checkpoint');
  const shared = at('## Shared batch');
  const approval = at('## Publication approval');
  const directBuild = at('## Direct Build batch');
  assert.ok(checkpoint < shared, 'the checkpoint runs before the shared batch');
  assert.ok(shared < approval, 'the shared batch precedes the publication approval');
  assert.ok(approval < directBuild, 'the publication approval precedes the Direct Build batch');
  const next = text.indexOf('\n## ', directBuild + '## Direct Build batch'.length);
  const batch = next === -1 ? text.slice(directBuild) : text.slice(directBuild, next);
  assert.doesNotMatch(batch, /\bexpert\b/i, 'the Direct Build batch asks no expert question');
});
