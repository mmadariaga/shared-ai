'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.join(__dirname, '..');
const read = relative => fs.readFileSync(path.join(repoRoot, relative), 'utf8');

const POLICY = 'sai/policies/expert.md';
const STEP = 'sai/commands/explore/steps/route-selector.md';
const HEADING = '## Expert review checkpoint';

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

test('the Start question explicitly shares its options with the Explore checkpoint', () => {
  assert.match(startQuestion(), /The per-set mode question of the `\/sai-explore` checkpoint offers this same set/);
});
