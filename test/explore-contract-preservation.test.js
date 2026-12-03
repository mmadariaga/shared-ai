'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const stepsDir = path.join(__dirname, '..', 'sai', 'commands', 'explore', 'steps');
const repoRoot = path.join(__dirname, '..');
const ideaMachine = require('../sai-state/machines/explore-idea.js');

function source(relativePath) {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

function commonSection(heading, nextHeading) {
  const common = source('sai/commands/explore/steps/common.md');
  const start = common.indexOf(`**${heading}`);
  const end = common.indexOf(`**${nextHeading}`, start + 1);
  assert.ok(start >= 0 && end > start, `Missing section boundaries: ${heading}`);
  return common.slice(start, end);
}

function comparison() {
  return commonSection('Approach comparison (', 'POC trigger (');
}

test('approach comparison: existing maturity controls applicability, not an option quota (E1–E2, I1)', () => {
  const contract = comparison();
  const discovery = commonSection('Explore change stage (', 'Approach comparison (');
  assert.match(discovery, /Once the idea is solid, apply \*\*Approach comparison\*\* before asking directly whether to move to `Review edge cases`/);
  assert.match(contract, /existing idea-maturity point — when Explore would offer advancement/);
  assert.match(contract, /multiple defensible approaches have meaningful trade-offs, compare them before offering edge-case review/);
  assert.match(contract, /only one is defensible, skip comparison; if none is viable, continue investigating/);
  assert.match(contract, /two or three approaches without inventing options to fill a quota or excluding a clearly superior option/);
});

test('approach comparison: unknown priorities precede the recommendation, which precedes alternatives (E2–E3)', () => {
  const contract = comparison();
  assert.match(contract, /unstated user priority could change the recommendation, ask about that priority before recommending/);
  assert.match(contract, /Present the current recommendation and its grounded rationale first, then alternatives and their meaningful trade-offs/);
});

test('approach comparison: pending substantive questions suppress navigation and resolution restores closure (E4, I2)', () => {
  const closure = commonSection('Pre-crystallization closure:', 'Emission gate (');
  const contract = comparison();
  assert.match(closure, /Apply \*\*Approach comparison\*\* below before offering advancement at idea maturity and while comparison is pending; otherwise use this usual closure/);
  assert.match(contract, /Before and during comparison, omit `next-step` and advancement offers; end with the pending substantive question about priorities, selection, or unresolved implications/);
  assert.match(contract, /pending until the user chooses an approach and no substantive questions about that choice remain/);
  assert.match(contract, /Choosing resolves comparison only, not stage advancement; then restore the usual closure and maturity offer/);
  assert.match(contract, /Unsolicited advancement signals retain \*\*Staged progression advancement\*\* recognition unchanged and never imply acceptance of a recommendation/);
  assert.match(contract, /adds no progression gate or advancement exception/);
});

test('approach comparison: fixed choices, refinements, and material-change precedence remain distinct (E5–E6)', () => {
  const contract = comparison();
  const reset = commonSection('Material change.', 'Sections and `goto`');
  assert.match(contract, /Keep a resolved comparison closed, and respect an approach the user has already fixed, unless new information affects viability or justifies reconsideration/);
  assert.match(contract, /refinements of the same idea, explain only what changes and why/);
  assert.match(contract, /\*\*Material change\*\* uses the existing reset and reassesses approaches for the new idea/);
  assert.match(reset, /Material-change detection runs before selector-response classification/);
  assert.match(reset, /reset wins: clear the pending maturity or later selector response, staged progression, and both agreed lists/);
  assert.match(reset, /do not emit an edge-case prompt, later selector, crystallization, or advancement automatically/);
});

test('approach comparison: conversation-only decisions reuse handoff fields without new machinery (E7, I3–I4)', () => {
  const contract = comparison();
  const format = source('sai/policies/issue-format.md');
  assert.match(contract, /Keep the recommendation, alternatives, pending questions, and chosen approach only in conversation/);
  assert.match(contract, /chosen approach and its rationale into `Decisions`, rejected alternatives into `Alternatives considered`, and accepted trade-offs into `Trade-offs accepted`, preserving the change document format/);
  for (const field of ['Decisions', 'Alternatives considered', 'Trade-offs accepted']) {
    assert.ok(format.includes(`### ${field} — optional`), `Existing format must own ${field}`);
  }
  assert.match(contract, /uses `explore-idea@1` unchanged: no new stage, persistent state, event, or instruction file/);
  assert.match(contract, /replaces no technical experiment and authorizes no implementation or route/);
  assert.match(source('sai/commands/explore/steps/common.md'), /Exploration is read-only/);
});

test('approach comparison: both harness entry paths load the same discovery instructions (I5)', () => {
  for (const harness of ['claude', 'opencode']) {
    assert.ok(source(`commands/${harness}/sai-explore.md`).includes('Fetch `@sai/commands/explore/body.md` and follow it exactly'));
  }
  assert.match(source('sai/commands/explore/body.md'), /Fetch `@sai\/commands\/explore\/instructions\.md`/);
  assert.match(source('sai/commands/explore/instructions.md'), /Fetch `@sai\/commands\/explore\/steps\/common\.md`/);
  assert.equal(ideaMachine.project(ideaMachine.initialState).next.follow, 'sai/commands/explore/steps/common.md');
});

test('approach comparison: ordinary advancement adds no comparison state or acceptance (E4, E7, I3)', () => {
  const initial = ideaMachine.initialState;
  const discussion = ideaMachine.transition(initial, {});
  assert.deepEqual(discussion.state, initial);
  assert.equal(discussion.rejected, 'READINESS_IS_NOT_INTENT');
  const advanced = ideaMachine.transition(initial, { intent: 'next-step' });
  assert.equal(advanced.state.stage, 'review-edge-cases');
  assert.equal(advanced.next.follow, 'sai/commands/explore/steps/review-edge-cases.md');
  // The only addition is the closed section record: advancing confirms the stage-1 section.
  assert.deepEqual(advanced.state, { ...initial, stage: 'review-edge-cases', sections: { ...initial.sections, 'explore-change': { state: 'agreed', source: 'conversation' } } });
  assert.deepEqual(ideaMachine.STAGES, ['explore-change', 'poc-lane', 'review-edge-cases', 'implementation-details', 'crystallize']);
  // Choice is conversation-only: the coordinator emits no selection event.
  assert.match(comparison(), /Choosing resolves comparison only, not stage advancement/);
});

test('contract preservation: all reachable step files exist and are mentioned', () => {
  const stepsFiles = fs.readdirSync(stepsDir)
    .filter(file => file.endsWith('.md'))
    .sort();

  // E3: All twenty-two files should exist, including the follow-loaded stage, slice, POC lane and entry, route selector, issue intake, issue URL import, resume, stage selectors, and explorer dispatch steps
  assert.equal(stepsFiles.length, 22,
    `Expected 22 step files, found ${stepsFiles.length}: ${stepsFiles.join(', ')}`);

  // Verify the specific expected files exist
  const expectedFiles = [
    'artifact-review-language-gate.md',
    'common.md',
    'crystallization-language-gates.md',
    'crystallization-protocol.md',
    'explorer-dispatch.md',
    'handoff-warming.md',
    'implementation-details.md',
    'issue-intake.md',
    'issue-url-import.md',
    'open-decisions.md',
    'pipeline-direct-build.md',
    'pipeline-plan-unattended.md',
    'pipeline-selector.md',
    'poc-entry.md',
    'poc-lane.md',
    'resume.md',
    'review-edge-cases.md',
    'review-loop.md',
    'route-selector.md',
    'slice.md',
    'slicing-assessment.md',
    'stage-selectors.md'
  ];

  for (const expectedFile of expectedFiles) {
    const exists = stepsFiles.includes(expectedFile);
    assert.ok(exists, `Expected step file not found: ${expectedFile}`);
  }
});

test('contract preservation: route names stay English while route guidance is localized', () => {
  const selector = fs.readFileSync(path.join(stepsDir, 'route-selector.md'), 'utf8');
  const languageGate = fs.readFileSync(
    path.join(stepsDir, 'crystallization-language-gates.md'),
    'utf8',
  );

  assert.match(selector, /\*\*Plan - Unattended\*\*/);
  assert.match(selector, /\*\*Direct Build - Unattended\*\*/);
  assert.match(selector, /\*\*Manual\*\*/);
  assert.match(selector, /The route explanation renders in the user's language[\s\S]{0,180}fixed route names remain exactly `Plan - Unattended`, `Direct Build - Unattended`, and `Manual`/i);
  assert.match(languageGate, /post-document route guide, later-turn clarification, and post-Manual handoff prose follow the selected crystallization language[\s\S]{0,220}route names remain the fixed English literals `Plan - Unattended`, `Direct Build - Unattended`, and `Manual`/i);
});

test('list display language: list-writing owns the conversation-language rule and issue intake points to it', () => {
  const listWriting = fs.readFileSync(
    path.join(repoRoot, 'sai', 'commands', 'explore', 'list-writing.md'),
    'utf8',
  );
  const intake = fs.readFileSync(path.join(stepsDir, 'issue-intake.md'), 'utf8');

  assert.match(listWriting, /\*\*Display language\.\*\* Display every item of the list in the conversation language/);
  assert.match(listWriting, /translated for the display, including every revision/);
  assert.match(listWriting, /Identifiers, item order, paths, code, and technical literals stay verbatim and untranslated/);
  assert.match(listWriting, /A domain term with no faithful translation keeps its original form and is explained once/);
  assert.match(intake, /an open `What`\/`Why` is displayed in the conversation language by the display rule of `sai\/commands\/explore\/list-writing\.md` § Display language/);
});

test('open decisions: the step pins one notice, a closed-choice question per decision, and two outcomes', () => {
  const step = fs.readFileSync(path.join(stepsDir, 'open-decisions.md'), 'utf8');
  assert.match(step, /complete when every open decision is answered or explicitly left open/);
  assert.match(step, /show this notice once per idea/);
  assert.equal(step.match(/^> Some decisions are still open\./gm).length, 1, 'the notice text is pinned once');
  assert.match(step, /will be asked during planning or implementation, and that question stops an unattended route/);
  assert.match(step, /Ask each open decision once, one decision per question\. Present it through the harness-native picker per the "Closed-choice prompts" rule/);
  assert.match(step, /sai\/policies\/remember\.md/);
  assert.match(step, /@sai\/policies\/question-context\.md/);
  assert.match(step, /followed by `Leave it open` as the last option/);
  assert.match(step, /write it with its rationale to `Decisions`, and rewrite the `Edge cases` or `Implementation notes` item/);
  assert.match(step, /both agreed lists stay agreed with no second review/);
  assert.match(step, /Write it to the document's `## Additional notes` section in the `Undecided:` form/);
  assert.match(step, /ask that same decision again/);
  assert.match(step, /follows \*\*Material change\*\* in `common\.md`/);
  assert.match(step, /attribute each answered decision and each `Undecided:` entry to the document of the change it belongs to/);
  assert.match(step, /ask only the open decisions that have no outcome yet, without repeating the notice/);
});

test('open decisions: the step adds no stage or event to explore-idea@1', () => {
  const step = fs.readFileSync(path.join(stepsDir, 'open-decisions.md'), 'utf8');
  assert.match(step, /`explore-idea@1` receives no event for this step/);
  assert.doesNotMatch(source('sai-state/machines/explore-idea.js'), /open-decision/);
  assert.deepEqual(ideaMachine.STAGES, ['explore-change', 'poc-lane', 'review-edge-cases', 'implementation-details', 'crystallize']);
});

test('load receipt: wrappers carry only the pointer and body.md owns the rule (I1, I3)', () => {
  for (const harness of ['claude', 'opencode']) {
    const wrapper = source(`commands/${harness}/sai-explore.md`);
    const lines = wrapper.split('\n');
    const closing = lines.indexOf('---', 1);
    assert.match(lines[closing + 1], /^Receipt: .*every explore turn.*`@sai\/commands\/explore\/body\.md` § Load receipt\.$/,
      `${harness} wrapper must lead with the receipt pointer after the frontmatter`);
    assert.doesNotMatch(wrapper, /deferred message/i, `${harness} wrapper must not restate the rule`);
  }
  const body = source('sai/commands/explore/body.md');
  assert.match(body, /^ {2}## Load receipt$/m);
  const section = body.slice(body.indexOf('## Load receipt'), body.indexOf('## Prerequisite checks'));
  for (const rule of ['Turn check', 'Deferred messages', 'Cancellation', 'Prerequisite halt', 'Spawn failure']) {
    assert.ok(section.includes(`**${rule}.**`), `Load receipt must define ${rule}`);
  }
  assert.match(section, /`verdict: pass` of the `prereqs\.js` check plus the id returned by `sai-state spawn`/);
  assert.match(section, /in arrival order/);
  assert.match(section, /keeps the current stage and the agreed lists/);
});

test('load receipt: sai-state spawn is the final load step and stage events emit on the receipt id (I2)', () => {
  const body = source('sai/commands/explore/body.md');
  const spawn = body.indexOf('Run `node <sai-state-path> spawn --note "open the exploration session" --key <stable-key>`');
  assert.ok(spawn > body.indexOf('Fetch `@sai/policies/remember.md`'), 'spawn must follow the instruction loads');
  assert.ok(spawn < body.indexOf('## Run'), 'spawn must precede the Run section');
  const instructions = source('sai/commands/explore/instructions.md');
  assert.match(instructions, /emits against the owning machine on the receipt id from the load/);
  assert.doesNotMatch(instructions, /spawn-then-emit/);
});

test('explore owns its stance and loads no OpenSpec skill (I4, I5)', () => {
  const body = source('sai/commands/explore/body.md');
  assert.ok(!body.includes('@skills/openspec-explore/SKILL.md'), 'body.md loads no OpenSpec skill');
  const instructions = source('sai/commands/explore/instructions.md');
  const start = instructions.indexOf('## Discussion stance');
  assert.ok(start > 0, 'explore instructions carry the stance');
  const stance = instructions.slice(start, instructions.indexOf('## Step loading', start));
  assert.ok(stance.length <= 2000, `the stance stays about 2k characters, found ${stance.length}`);
  assert.match(stance, /stance, not a workflow/);
  assert.match(stance, /Curious, not prescriptive/);
  assert.match(stance, /plain ASCII/);
});

test('question conditioning: the untouched questions keep their text, order, and stable values', () => {
  const selector = source('sai/commands/explore/steps/route-selector.md');
  for (const literal of [
    '`Plan - Unattended`. Description: Create the spec/design plan and stop for your review. Stable identity: `plan-unattended`.',
    '`Direct Build - Unattended`. Description: Implement, update specs, archive, and authorize one final local commit. Stable identity: `direct-build-unattended`.',
    '`Manual`. Description: Take this document to a new chat with `/sai-plan`; start no worker. Stable identity: `manual`.',
    '(`publish-continue`', '(`publish-stop`', '(`skip-continue`',
    '(`shared`', '(`per-slice`', '(`none`',
    '(`assign`', '(`keep`', '(`replace`', '(`skip`',
  ]) assert.ok(selector.includes(literal), literal);
  assert.match(selector, /Would you like to create or update a backlog item for this crystallized proposal\?/);
  assert.match(selector, /If an issue is linked or will be created, should it be assigned when implementation starts\?/);
  assert.match(source('sai/commands/explore/steps/artifact-review-language-gate.md'), /English \(Recommended\)/);
  assert.match(source('sai/commands/explore/steps/handoff-warming.md'), /30 min \(Recommended\)/);
});
