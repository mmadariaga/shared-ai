'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const manifest = require('../sai/install-manifest.json');
const { resolveProfile, translate } = require('../bin/capabilities');
const { ROUTES } = require('../benchmark/corpus');
const { hashDocument } = require('../sai/tools/change-document.js');

const repoRoot = path.join(__dirname, '..');
const read = relative => fs.readFileSync(path.join(repoRoot, relative), 'utf8');
const CARD = 'sai/commands/direct-build/coordinator.md';
const CLOSING = 'Direct build done.';

test('the wrappers fetch the harness skill and the direct-build coordinator, mirrored on both harnesses', () => {
  const skill = { claude: 'Fetch `@skills/fetch/SKILL.md`', opencode: 'Fetch @~/.config/opencode/skills/fetch/SKILL.md before you continue.' };
  for (const harness of ['claude', 'opencode']) {
    const source = read(`commands/${harness}/sai-direct-build.md`);
    const fetches = source.split(/\r?\n/).filter(line => /^Fetch `?@/.test(line.trim())).map(line => line.trim());
    assert.deepEqual(fetches, [
      skill[harness],
      'Fetch `@sai/commands/direct-build/coordinator.md` and follow it exactly, forwarding the InvocationEnvelope block below.',
    ], harness);
    assert.match(source, /command_name: direct-build\n {2}arguments_value: \$ARGUMENTS/);
  }
  assert.match(read('commands/claude/sai-direct-build.md'), /^argument-hint: "\[--publish yes\|no\] \[--expert \[no\|auto\|ask\]\] \[change document \| --document-file <path> --document-hash <sha256> \| issue-url\]"$/m);
  assert.doesNotMatch(read('commands/opencode/sai-direct-build.md'), /^argument-hint:/m);
});

test('the card verifies the stored document through invocation.js and ends before any write when it does not verify', () => {
  const card = read(CARD);
  const start = card.slice(card.indexOf('## Start'), card.indexOf('## The run'));
  assert.match(start, /node <tool-path> direct-build -- <arguments>/);
  assert.match(start, /`ok: false` ends the run with its `message`: nothing is written and nothing is dispatched/);
  assert.match(start, /Keep `form`, `change_name`, `publish`, and `expert`/);
  const tool = read('sai/tools/invocation.js');
  assert.match(tool, /Cannot start \/sai-direct-build: pass a pasted change document, --document-file with --document-hash, or one https issue URL/);
  assert.match(tool, /the document file does not verify against --document-hash/);
  // The card no longer reads issue-format.md: the tool verifies the reference.
  assert.doesNotMatch(card, /issue-format\.md/);
});

test('the card follows the Direct Build card as its run and keeps its closing literal; consent lives in the run card', () => {
  const card = read(CARD);
  assert.match(card, /Fetch `@sai\/commands\/explore\/direct-build-coordinator\.md` and follow it exactly/);
  assert.match(card, /The report states that no change telemetry was recorded/);
  assert.match(card, /Leave the file of the `reference` form in place: its caller owns it/);
  // The explore-only rules (backlog start, telemetry, publication) live in the explore overlay, which this card never loads.
  const overlay = read('sai/commands/explore/direct-build-explore.md');
  assert.match(overlay, /Fetch\? `@sai\/commands\/explore\/steps\/backlog-assignment\.md`/);
  assert.doesNotMatch(card, /direct-build-explore\.md/);
  const run = read('sai/commands/explore/direct-build-coordinator.md');
  assert.match(run, /the `\/sai-direct-build` invocation\) consents to the delegated writes and pre-authorizes this slice's local commits/);
  assert.equal(card.split(CLOSING).length - 1, 2, 'the literal is named in the objective and in the close');
  assert.match(card, /as the last line of the output, alone on its line and with nothing after it: `Direct build done\.`/);
  assert.match(card, /Print no closing line after a stop, a cancellation, or an escalation that is dismissed or cannot be delivered\./);
  assert.doesNotMatch(card, /command-bootstrap|boot adapter/);
});

test('the standalone card resolves the expert agent answer at Start and asks only when nothing else answers', () => {
  const card = read(CARD);
  const start = card.slice(card.indexOf('## Start'), card.indexOf('## The run'));
  assert.match(start, /the `expert` value of step 2 when it holds one\. Otherwise `prepare` reads the `expert\.build` setting and answers `needs: expert-question`/);
  assert.match(start, /Keep the answer in the conversation, because this command has no store/);
  assert.ok(start.indexOf('direct-build -- <arguments>') < start.indexOf('**Expert agent answer.**'),
    'the answer is resolved after the document hash and Change name checks');
  assert.match(read('sai/commands/explore/direct-build-coordinator.md'), /`needs: expert-question`\) Fetch\? `@sai\/policies\/expert\.md` and ask its § The Start question/);
  assert.match(card, /Under `ask`, a dismissed reconciliation question keeps no expert correction, and the run continues as after `no`/);
  assert.match(read('sai/commands/explore/direct-build-expert.md'), /reads only|held answer/);
  assert.doesNotMatch(start, /`Yes, decide the corrections`/, 'the card names the question source instead of copying its options');
  // The sources, the never-`no` fallback, and the missing-picker literal live in the policy.
  const policy = read('sai/policies/expert.md');
  assert.match(policy, /An absent, invalid, or unreadable setting reaches the question and never resolves to `no`/);
  assert.match(policy, /Cannot start \/sai-direct-build: no expert agent answer; pass --expert no, auto or ask, or set expert\.build\./);
});

test('the explore overlay keeps exporting the document from the store, and the run card its commit grant without a push', () => {
  const overlay = read('sai/commands/explore/direct-build-explore.md');
  assert.match(overlay, /node <sai-state-path> block --note "[^"]*" <id> <change-name> --export --harness <claude\|opencode>/);
  const run = read('sai/commands/explore/direct-build-coordinator.md');
  assert.match(run, /pre-authorizes this slice's local commits: one temporary commit per stage[\s\S]*?and the final commit that squashes them/);
  assert.match(run, /Never push, except the one publication that the caller's recorded `yes` answer authorizes at Close/);
  assert.doesNotMatch(run, /sai-state|explore-slice@1|direct-build-run@1/, 'the run card is route-neutral');
});

test('the benchmark classifies the route by the same closing literal the card prints', () => {
  assert.equal(ROUTES['direct-build'].command, '/sai-direct-build');
  assert.equal(ROUTES['direct-build'].closingLiteral, CLOSING);
  assert.ok(read(CARD).includes(`\`${ROUTES['direct-build'].closingLiteral}\``));
});

test('the command holds a coordinator profile that delegates to the Direct Build workers only', () => {
  assert.equal(manifest.capabilities.assignments.commands['sai-direct-build'], 'direct-build-command');
  const resolved = resolveProfile(manifest.capabilities, 'direct-build-command');
  assert.deepEqual(resolved.delegate, ['executor', 'explorer', 'sai-direct-build-worker', 'sai-backfill-worker', 'sai-archive-worker', 'sai-expert-worker']);
  assert.equal(resolved.stopTask, true);
  assert.equal(resolved.write, 'temp');
  for (const harness of ['claude', 'opencode']) {
    const translated = translate(manifest.capabilities, 'direct-build-command', harness);
    assert.ok(translated.toolRequirements.some(item => item.capability === 'shell'), harness);
  }
});

test('verify-file accepts a stored document with its hash and rejects a mismatched hash', () => {
  const tool = name => path.join(repoRoot, 'sai', 'tools', name);
  const run = (name, args) => spawnSync(process.execPath, [tool(name), ...args], { encoding: 'utf8' });
  const opened = JSON.parse(run('subagent-reports.js', ['open', '--harness', 'claude']).stdout);
  try {
    const file = path.join(opened.dir, 'document.md');
    const document = read('test/fixtures/benchmark-corpus/briefs/greeting/document.md');
    fs.writeFileSync(file, document);
    const matching = run('change-document.js', ['verify-file', '--document-file', file, '--document-hash', hashDocument(document)]);
    assert.equal(matching.status, 0, matching.stderr);
    assert.equal(JSON.parse(matching.stdout).ok, true);
    const mismatch = run('change-document.js', ['verify-file', '--document-file', file, '--document-hash', '0'.repeat(64)]);
    assert.notEqual(mismatch.status, 0);
  } finally {
    run('subagent-reports.js', ['close', '--dir', opened.dir]);
  }
});

test('the command page, the README, and the on-demand index document the command', () => {
  const page = read('docs/commands/sai-direct-build.md');
  assert.match(page, /\/sai-direct-build --document-file|`--document-file <path> --document-hash <sha256>`/);
  assert.ok(page.includes(CLOSING));
  assert.match(read('README.md'), /docs\/commands\/sai-direct-build\.md/);
  assert.match(read('docs/on-demand-commands.md'), /commands\/sai-direct-build\.md/);
  assert.match(read('docs/benchmark.md'), /\/sai-direct-build/);
});
