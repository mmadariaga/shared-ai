'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.join(__dirname, '..');
const read = relative => fs.readFileSync(path.join(repoRoot, relative), 'utf8');

const POLICY = 'sai/policies/expert.md';
const STEP = 'sai/commands/explore/steps/route-selector.md';
const CHECKPOINT = 'sai/commands/explore/steps/expert-checkpoint.md';

function startQuestion() {
  const paragraph = read(POLICY).split('\n').find(line => line.startsWith('**The Start question.**'));
  assert.ok(paragraph, 'the policy carries the Start question paragraph');
  return paragraph;
}

// The checkpoint steps: the file up to its first section heading.
function checkpointSection(text) {
  const next = text.indexOf('\n## ');
  return next === -1 ? text : text.slice(0, next);
}

test('the explore checkpoint references the canonical Start question instead of copying its options', () => {
  const step = checkpointSection(read(CHECKPOINT));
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
  const step = checkpointSection(read(CHECKPOINT));
  assert.match(step, /`Hand these change documents to the expert agent before continuing\? A new worker reads them against the agreed Goal, Scope, Capabilities, and Edge cases, and proposes corrections\.`/);
  assert.doesNotMatch(step, /before this Direct build starts/i);
});

test('publication records the finalized export rather than the origin write-back', () => {
  const text = read(STEP);
  const published = text.split('\n').find(line => line.startsWith('**Published state.**'));
  assert.match(text, /`change-document\.js compare-set --published-file <published state> --document-file <export> \.\.\.` over fresh exports of `run\.set`/);
  assert.match(published, /`document_file` and `hash` actually used by `to-backlog`/);
  assert.match(published, /keep origin-transport exports out of them/);
});

test('the Start question explicitly shares its options with the Explore checkpoint', () => {
  assert.match(startQuestion(), /The per-set mode question of the `\/sai-explore` checkpoint offers this same set/);
});

function section(text, heading) {
  const start = text.indexOf(`\n${heading}`);
  assert.ok(start !== -1, `${STEP} carries ${heading}`);
  const rest = text.slice(start + 1 + heading.length);
  const next = rest.indexOf('\n## ');
  return next === -1 ? rest : rest.slice(0, next);
}

test('the checkpoint precedes the shared batch and the Direct Build batch, which precede publication approval', () => {
  const text = read(STEP);
  const at = heading => {
    const index = text.indexOf(`\n${heading}`);
    assert.ok(index !== -1, `${STEP} carries ${heading}`);
    return index;
  };
  const checkpoint = at('## Expert checkpoint');
  const shared = at('## Shared batch');
  const directBuild = at('## Direct Build batch');
  const approval = at('## Publication approval');
  assert.ok(checkpoint < shared, 'the checkpoint runs before the shared batch');
  assert.ok(shared < directBuild, 'the shared batch precedes the Direct Build batch');
  assert.ok(directBuild < approval, 'the Direct Build batch precedes the publication approval');
  const batch = section(text, '## Direct Build batch');
  assert.doesNotMatch(batch, /\bexpert\b/i, 'the Direct Build batch asks no expert question');
});

test('the Direct Build batch follows the shared batch before backlog publication and branch-name resolution', () => {
  const text = read(STEP);
  const batch = section(text, '## Direct Build batch');
  assert.match(batch, /Runs only when the route answer is exactly `Direct build`, the backlog answer is valid and not `publish-stop`/);
  assert.match(batch, /asked immediately after the shared batch, before backlog approval, publication, or origin transport, and before resolving the branch name/);
  const after = section(text, '## After the shared batch');
  assert.match(after, /With `Plan`, `Parar`, `publish-stop`, or a pending shared-batch answer, the Direct Build batch does not open/);
  const prep = section(text, '## Branch name and base preparation');
  assert.match(prep, /after the shared batch and before § Direct Build batch/);
  assert.match(prep, /Only after `yes`, `shared`, or `per-slice`[\s\S]*`preview` operation for the principal issue on `shared` or the first pending slice otherwise/);
  assert.match(batch, /skip it entirely for `No` or `none`[\s\S]*2\. \*\*Publication question/);
  assert.match(after, /Handle `publish-stop` first regardless of route/);
  assert.match(prep, /`preview`/);
  assert.match(prep, /literal identifier `<id>`/);
  assert.match(prep, /without Git validation or branch-existence lookup/);
  assert.match(prep, /Normalization and formatting stay in the `new-change-branch` skill; Explore does not duplicate them/);
});

test('the Direct Build batch uses preview placeholders and keeps base pagination and free text', () => {
  const base = section(read(STEP), '## Branch base question');
  assert.match(base, /display name from `preview`/);
  assert.match(base, /first page of prepared bases/);
  assert.match(base, /free-text entry/);
  assert.match(base, /`More` re-presents the base question alone with the next page/);
});

test('the publication target uses the current branch for No or none and the quoted preview otherwise', () => {
  const pub = section(read(STEP), '## Publication question');
  assert.match(pub, /For a `No` or `none` branch answer, omit the base and all new-name operations and use the current branch/);
  assert.match(pub, /one quoted `--pending-branch "<preview>"` argument/);
  assert.match(pub, /Store only `yes` or `no` for PR\/MR publication/);
});

test('after both batches the normal path runs without another question and cancels gracefully', () => {
  const text = read(STEP);
  const batch = section(text, '## Direct Build batch');
  assert.match(batch, /If approval is cancelled, continue with the surviving linked identity or no id; retain existing failure recovery for an unsuccessful publication/);
  assert.match(batch, /Resolve the backlog disposition[\s\S]*Resolve the real branch name[\s\S]*Create the pending branch[\s\S]*Emit `\{intent: route-choice\}`[\s\S]*emit `\{intent: direct-build\}`/);
  const after = section(text, '## After the shared batch');
  assert.match(after, /after the batch answers, § Direct Build batch's ordered actions run without another question/);
  assert.match(after, /if `Stay` leads to `Direct build`, reuse the settled backlog disposition and identities without publishing twice/);
});
