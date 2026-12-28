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
  const published = section(text, '## Published state');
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

test('the checkpoint precedes the backlog question, which precedes the route question and the publication approval', () => {
  const text = read(STEP);
  const at = heading => {
    const index = text.indexOf(`\n${heading}`);
    assert.ok(index !== -1, `${STEP} carries ${heading}`);
    return index;
  };
  const checkpoint = at('## Expert checkpoint');
  const backlog = at('## Backlog question');
  const route = at('## Route question');
  const approval = at('## Publication approval');
  assert.ok(checkpoint < backlog, 'the checkpoint runs before the backlog question');
  assert.ok(backlog < route, 'the backlog question precedes the route question');
  assert.ok(route < approval, 'the route question is described before the publication approval gate');
  assert.doesNotMatch(section(text, '## Route question'), /\bexpert\b/i, 'the route question asks no expert question');
  assert.match(section(text, '## Backlog question'), /`publish-continue` runs § Publication approval, its publication, and § Origin transport before the route question/);
  assert.match(section(text, '## Backlog question'), /Handle `publish-stop` first[^\n]*show no route question/);
  assert.match(section(text, '## Route question'), /Asked after the backlog answer is resolved and not `publish-stop` or `skip-stop`/);
});

test('the backlog question offers the four stop and publish options in order', () => {
  const backlog = section(read(STEP), '## Backlog question');
  assert.match(backlog, /\*\*Publish and continue with implementation\*\* \(`publish-continue`\)[\s\S]*\*\*Publish and stop\*\* \(`publish-stop`\)[\s\S]*\*\*Do not publish and continue with implementation\*\* \(`skip-continue`\)[\s\S]*\*\*Do not publish and stop\*\* \(`skip-stop`\)/);
  assert.match(backlog, /`skip-stop` publishes nothing, shows no route question, and does not open the leave selector/);
});

test('the backlog question is always shown and a free-text answer maps to one of the four values', () => {
  const backlog = section(read(STEP), '## Backlog question');
  assert.match(backlog, /This question is always shown, so the stop option always exists/);
  assert.doesNotMatch(backlog, /Omitted when the context settles it|Settled decisions notice|Linked-issue rule/);
  assert.match(backlog, /a decline to publish that asks to continue to `skip-continue`, a request to stop without publishing to `skip-stop`/);
  assert.match(backlog, /A plain decline that does not say whether to continue or stop is ambiguous: it is clarified and the question stays pending/);
});

test('Explore asks no branch, base, assignment, publication, or continuation question and runs no Direct Build', () => {
  const text = read(STEP);
  for (const gone of ['## Shared batch', '## Direct Build batch', '## Branch name and base preparation', '## Branch base question',
    '## Publication question', '## Branch creation point', '## Slice branch chain', '## Direct Build continuation', '## Route start']) {
    assert.equal(text.includes(`\n${gone}`), false, `${gone} is retired`);
  }
  for (const pattern of [/new-change-branch/, /inspect-assignment-set/, /direct-build-resume/, /pipeline-direct-build/, /backlog-assignment/,
    /declared-clean/, /intent: direct-build/, /auto-continue/, /to-pr\.js/]) {
    assert.doesNotMatch(text, pattern, String(pattern));
  }
});

test('the route question recommends one route, keeps the fixed order, and offers no Parar option', () => {
  const route = section(read(STEP), '## Route question');
  assert.match(route, /1\. Label `Direct build`[\s\S]*2\. Label `Plan`/);
  assert.doesNotMatch(route, /Parar/);
  assert.match(route, /Append ` \(Recommended\)` to the label of exactly one of the two options; that label selects the same route as the label without the suffix\./);
  assert.match(route, /1\. `Plan` when the change needs new specs and tests, needs careful design, benefits from tests-first implementation, or is large; this includes a bug that needs new specs or tests or that is large/);
  assert.match(route, /2\. `Direct build` for a bug or a small, clear change without specs/);
  assert.match(route, /3\. `Plan` when neither description fits/);
  assert.match(route, /Only the exact returned fixed label, with or without the ` \(Recommended\)` suffix, selects a route/);
});

test('the Publish and stop close cites both next commands only after a complete publication with a URL', () => {
  const close = section(read(STEP), '## Publish and stop close');
  assert.match(close, /the issue link as `to-backlog` returned it, or the parent and every child for a sliced set/);
  assert.match(close, /only when the publication is complete with its target URL returned by `to-backlog`, print the two commands for a new chat, with no recommendation mark, through § Command blocks: `\/sai-plan` and `\/sai-direct-build`, each once, ending in the `\(--unattended\)` marker/);
  assert.match(close, /A single proposal, created or updated, uses its own issue URL/);
  assert.match(close, /uses the URL returned for the first pending slice in inventory order/);
  assert.match(close, /repeat the chosen command in a new chat with each next child's own URL after finishing the previous slice/);
  assert.match(close, /When that URL is unavailable, show the available links and cite no command/);
  assert.match(close, /Only the origin write-back failed after a complete publication:\*\* print both commands as above, and report the pending write-back/);
  assert.match(close, /Approval cancelled, or skipped after missing skill access:\*\* no backlog item was published; cite no command/);
  assert.match(close, /Published without a returned URL:\*\* report the outcome that `to-backlog` returned; cite no command/);
  assert.match(close, /a sliced set is only partly published[^\n]*including any published links; cite no command/);
  assert.match(close, /A later message in this chat presents no route picker/);
});

test('neither stop ending requests another exploration or offers a later route picker', () => {
  const text = read(STEP);
  const backlog = section(text, '## Backlog question');
  for (const stop of [backlog, section(text, '## Publish and stop close'), section(text, '## Output')]) {
    assert.doesNotMatch(stop, /\/sai-explore/);
  }
  assert.match(backlog, /`skip-stop` publishes nothing[^\n]*no backlog item was published and cites no command; a later message in this chat presents no route picker/);
  assert.match(section(text, '## Output'), /Do not publish and stop:\*\* the no-publication line of § After the answer, as the last output, with no command/);
  assert.match(section(text, '## Output'), /Publish and stop:\*\* the outcome lines and, when § Publish and stop close allows them, the two commands/);
});

test('both routes hand off through plan-handoff with their own target and start no worker', () => {
  const text = read(STEP);
  const handoff = section(text, '## Hand-off');
  assert.match(handoff, /stale or you cannot establish a match, add `--placeholder`/);
  assert.match(handoff, /emit `\{intent: route-choice\}` to `explore-slice@1`; a `BLOCKS_STALE` rejection/);
  assert.match(handoff, /run § Command blocks for the chosen route's target only/);
  assert.match(text, /a hand-off prints only the chosen route's command, for a new chat/);
  assert.doesNotMatch(text, /chosen route first/);
  const blocks = section(text, '## Command blocks');
  assert.match(blocks, /plan-handoff --document-file <export> --target <target>/);
  assert.match(blocks, /On either route, apply .*freshness check only to `sai-direct-build`/);
  assert.match(blocks, /Run `sai-plan` without `--placeholder`: even for that stale issue, print its URL block if eligible, otherwise its placeholder block/);
  assert.match(blocks, /Print each `block` verbatim, once per target, as its own copyable block/);
  assert.match(blocks, /Beside each command state the effect of the unattended run/);
  assert.match(blocks, /`\/sai-plan \(--unattended\)`: unattended, by default it can push and publish a draft request/);
  assert.match(blocks, /`\/sai-direct-build \(--unattended\)`: unattended, by default it can push and publish a request ready for review/);
  assert.match(handoff, /`form: placeholder`[^\n]*the placeholder alone is not valid input/);
  assert.match(handoff, /Explore chains no slice and resumes none/);
  assert.equal(text.includes('\n## Leave selector'), false, 'the route selector no longer defines a leave selector');
});
