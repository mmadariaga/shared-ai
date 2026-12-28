'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const read = relative => fs.readFileSync(relative, 'utf8');
const CARD = 'sai/commands/build/coordinator.md';
const policy = read('sai/policies/implementation-closing-report.md');

test('the build close fetches the shared closing report and holds no Build done literal', () => {
  const card = read(CARD);
  const close = card.slice(card.indexOf('## Close'));
  assert.match(close, /Fetch\? `@sai\/policies\/implementation-closing-report\.md` and print its closing report once/);
  assert.match(close, /following § Shape as the single format authority/);
  assert.doesNotMatch(card, /Build done\./);
});

test('a clean build ends with a Next step archive hint and the Build ok line', () => {
  const close = read(CARD).slice(read(CARD).indexOf('## Close'));
  assert.match(close, /Completion only.*Archive hint.*before the final action/);
  assert.match(policy, /1\. \*\*status\*\*[\s\S]+2\. \*\*Next step\*\*[\s\S]+<Command> ok: <action>\.[\s\S]+<Command> ok with warnings: <action>\./);
  assert.match(policy, /Without a PR, end on the optional `\/to-pr` action/);
  assert.match(policy, /When HEAD is detached or no new commit was made/);
  assert.match(close, /`\/sai-archive \{name\} \(--unattended\)` when the answer is `yes` or `draft`/);
  assert.match(close, /otherwise `\/sai-archive \{name\} --push no \(--unattended\)`/);
  assert.doesNotMatch(close, /--push yes/);
  assert.match(close, /archive never creates or updates a request/);
});

test('the text beside each archive hint form states the effect of its unattended run', () => {
  const close = read(CARD).slice(read(CARD).indexOf('## Close'));
  const pushed = close.match(/Beside the first form[^.]*(?:\.[a-z][^.]*)*\./)?.[0] ?? '';
  const local = close.match(/Beside the second form[^.]*\./)?.[0] ?? '';
  for (const text of [pushed, local]) {
    assert.match(text, /removing both parentheses runs it unattended/);
    assert.match(text, /archive never creates or updates a request/);
  }
  assert.match(pushed, /pushes the branch unless `archive\.pushAfterRun` is `no` or the branch has no upstream and is not a change branch/);
  assert.doesNotMatch(pushed, /--push/);
  assert.match(local, /`--push no` keeps the branch local/);
});

test('answers sit in the status block after the state, and stage reports feed warnings rather than printing as blocks', () => {
  const close = read(CARD).slice(read(CARD).indexOf('## Close'));
  assert.match(close, /one `Answers:` line.*`answers\.txt`/);
  assert.match(policy, /Answer overrides \(`Answers:`\) follow the state and any stop cause/);
  assert.match(policy, /least to most important/);
  assert.match(policy, /tool incidents and telemetry, only when they change the result or need an action/);
  assert.match(close, /they are not printed as blocks of their own/);
});

test('a stop with uncovered work gives its cause first and ends on Build stopped with no archive hint', () => {
  const close = read(CARD).slice(read(CARD).indexOf('## Close'));
  assert.match(read(CARD), /When segment 1 ends blocked.*go to § Close with its cause/);
  assert.doesNotMatch(read(CARD), /without a closing line|print its report/i);
  assert.match(close, /every terminal exit/);
  assert.match(policy, /The cause comes first, then the warnings\.[\s\S]+Name every uncovered part of the work as a warning/);
  assert.match(policy, /<Command> stopped: <recovery action>\./);
  assert.match(policy, /recovery command in place of the publication action/);
});
