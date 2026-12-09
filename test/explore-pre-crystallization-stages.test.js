'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const repoRoot = path.join(__dirname, '..');

function readArtifact(relativePath) {
  const fullPath = path.join(repoRoot, relativePath);
  assert.equal(fs.existsSync(fullPath), true, `${relativePath} should exist`);
  return fs.readFileSync(fullPath, 'utf8');
}

const explore = () => {
  const exploreSources = [
    'sai/commands/explore/instructions.md',
    'sai/commands/explore/steps/common.md',
    'sai/commands/explore/steps/stage-selectors.md',
    'sai/commands/explore/steps/poc-entry.md',
    'sai/commands/explore/steps/review-edge-cases.md',
    'sai/commands/explore/steps/implementation-details.md',
    'sai/commands/explore/steps/artifact-review-language-gate.md',
    'sai/commands/explore/steps/slicing-assessment.md',
    'sai/commands/explore/steps/crystallization-protocol.md',
    'sai/commands/explore/steps/crystallization-language-gates.md',
    'sai/commands/explore/steps/review-loop.md',
    'sai/commands/explore/steps/pipeline-selector.md',
    'sai/commands/explore/steps/route-selector.md',
    'sai/commands/explore/steps/pipeline-plan-unattended.md',
    'sai/commands/explore/steps/pipeline-direct-build.md',
  ];
  return exploreSources.map(relativePath => readArtifact(relativePath)).join('\n');
};
test('the explore instructions render the four stage labels in order', () => {
  const source = explore();
  const labels = ['Explore change', 'Review edge cases', 'Implementation details', 'Crystallize'];
  let previous = -1;
  for (const label of labels) {
    const position = source.indexOf(label);
    assert.ok(position > previous, `${label} should appear after the preceding stage label`);
    previous = position;
  }
});

test('stage advancement fires only on the literal next-step token with intent recognition', () => {
  const source = explore();
  assert.match(source, /the literal token `next-step`/);
  assert.match(source, /Mere containment of the string `next-step` SHALL NOT fire the token/);
  assert.match(source, /dominant intent/);
});

test('phase-navigation questions fall through while substantive uncertainty remains genuine', () => {
  const source = explore();
  assert.match(source, /question whose dominant purpose is only to navigate[\s\S]{0,500}fall through to the stage-aware reminder/i);
  assert.match(source, /question that contains substantive uncertainty capable of changing the idea remains a genuine unresolved question/i);
});

test('the change document composition orders Edge cases, Implementation notes, Change', () => {
  const source = explore();
  const edgeCases = source.indexOf('`Edge cases`');
  assert.ok(edgeCases >= 0, 'the composition should carry `Edge cases`');
  const implementationDetails = source.indexOf('`Implementation notes`', edgeCases);
  assert.ok(implementationDetails > edgeCases, '`Implementation notes` should follow `Edge cases`');
  const change = source.indexOf('`## Change`', implementationDetails);
  assert.ok(change > implementationDetails, '`## Change` should follow `Implementation notes`');
});

test('the overview question and gate 9 retired from the route round and the Plan activation', () => {
  const source = explore();
  const supervised = readArtifact('sai/commands/explore/steps/pipeline-plan-unattended.md');
  const routeSelector = readArtifact('sai/commands/explore/steps/route-selector.md');
  assert.doesNotMatch(routeSelector, /Change overview question|gate 9|overview_language|--overview-lang/i);
  assert.doesNotMatch(supervised, /overview|gate 9/i);
  assert.match(supervised, /after the native route picker returns|--publish <yes\|no>/);
  assert.doesNotMatch(source, /emitted first and carrying the `Recommended` marker/);
  assert.doesNotMatch(source, /emitted second, carrying no marker/);
  assert.doesNotMatch(readArtifact('sai/commands/explore/steps/crystallization-language-gates.md'), /gate 9/i);
});

test('the change document format has no Overview language field', () => {
  const policy = readArtifact('sai/policies/issue-format.md');

  assert.doesNotMatch(policy, /Overview language/);
  assert.doesNotMatch(policy, /Model \/ Re-framings/);
});

test('optional maturity selectors are additive, text-first, localized, and capability-gated', () => {
  const source = explore();
  const textQuestion = source.indexOf('After the unchanged existing maturity text question has been emitted');
  const selector = source.indexOf('a supported capability may present one maturity selector', textQuestion);

  assert.ok(textQuestion >= 0, 'the unchanged maturity text question must remain authoritative');
  assert.ok(selector > textQuestion, 'the maturity selector must follow the unchanged text question');
  assert.match(source, /NativeStageSelectorCapability\s*=\s*\{ available: boolean, supportsFreeText: boolean, present\(selector, orderedOptions\) -> SelectorResponse \}/);
  assert.match(source, /SelectorResponse\s*=\s*\{ selector: maturity\|later, kind: option\|free-text, value: review-edge-cases\|keep-iterating\|next-step\|discuss-ideas-feedback\|null, text: string\|null \}/);
  assert.match(source, /only when both `available: true` and `supportsFreeText: true`/);
  assert.match(source, /missing capability response, `available: false`, or `supportsFreeText: false`[\s\S]{0,180}text-only fallback[\s\S]{0,120}cannot advance/i);

  const spanishReview = source.indexOf('Revisar edge cases');
  const spanishIterate = source.indexOf('Seguir iterando');
  assert.ok(spanishReview > selector, 'Spanish review option should be part of the maturity selector');
  assert.ok(spanishIterate > spanishReview, 'Spanish maturity options must preserve their order');
  assert.match(source, /review edge cases \(`review-edge-cases`\)[\s\S]{0,260}keep iterating \(`keep-iterating`\)[\s\S]{0,160}free-text/i);
  assert.match(source, /For `kind: option`, `value` is the stable protocol value and `text` is `null`/);
});

test('maturity selector responses preserve staged ask mode and review-entry gates', () => {
  const source = explore();

  assert.match(source, /Selecting `review-edge-cases` enters the existing edge-case writing prompt/);
  assert.match(source, /enters the existing edge-case writing prompt for the current idea, and waits there/);
  assert.match(source, /does not agree the proposed list, run implementation details, crystallize, or advance beyond that prompt/);
  assert.match(source, /Selecting `keep-iterating` or submitting maturity-selector free text keeps the conversation in discussion/);
  assert.match(source, /preserves the current stage and agreed lists/);
  assert.match(source, /performs no automatic progression/);
  assert.match(source, /advances only on a later explicit `next-step` request or equivalent natural-language advancement/);

});

test('material changes reset every pending selector and staged state before classification', () => {
  const source = explore();

  assert.match(source, /Material-change detection runs before selector-response classification/);
  assert.match(source, /reset wins: clear the pending maturity or later selector response, staged progression, and both agreed lists/);
  assert.match(source, /return the new active-uncrystallized lifecycle to `Explore change`/);
  assert.match(source, /do not emit an edge-case prompt, later selector, crystallization, or advancement automatically/);
  assert.match(source, /The new idea waits for explicit intent under the existing staged-progression rules/);
});

test('selector flows keep their ownership unchanged and carry no overview selection', () => {
  const source = explore();

  assert.doesNotMatch(source, /never selects or infers an `Overview language`/);
  assert.doesNotMatch(source, /remains a distinct opt-in and suppresses gate 9/);
  assert.match(readArtifact('sai/commands/explore/body.md'), /Unknown option --overview-lang; the change overview no longer exists\./);
});

test('direct-looking imperative inputs mature as ideas without early implementation handoff', () => {
  const source = explore();

  assert.match(source, /direct-looking request/);
  assert.match(source, /as the initial content of a candidate idea, never as authorization to implement, dispatch, or leave Explore/);
  assert.match(source, /Preserve its stated objectives, constraints, and acceptance criteria/);
  assert.match(source, /never triggers a handoff to `\/sai-build`/);
  assert.match(source, /never advises exiting Explore/);
  assert.match(source, /`Explore change`, `Review edge cases`, `Implementation details`, and `Crystallize`.*remain mandatory/);
  assert.match(source, /never dispatches implementation before the crystallization-close route picker receives an explicit user answer/i);
  assert.match(source, /explicit artifact-review deliverable keeps its existing review path/);
});

test('a turn recognized by staged progression advancement is never answered with the maturity question or selector', () => {
  const source = readArtifact('sai/commands/explore/steps/stage-selectors.md');
  assert.match(source, /A turn recognized by \*\*Staged progression advancement\*\* in `common\.md` — including an explicit request to review edge cases — is never answered with the maturity question or this selector/);
  assert.match(source, /it is served by advancing, and a pending approach comparison neither blocks that recognition nor reopens the offer; a decline keeps the stage at `Explore change`/);
});
