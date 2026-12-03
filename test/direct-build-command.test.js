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
  assert.match(read('commands/claude/sai-direct-build.md'), /^argument-hint: "--document-file <path> --document-hash <sha256> \[--expert-review \[no\|auto\|ask\]\]"$/m);
  assert.doesNotMatch(read('commands/opencode/sai-direct-build.md'), /^argument-hint:/m);
});

test('the card verifies the stored document with verify-file and ends before any write when it does not verify', () => {
  const card = read(CARD);
  assert.match(card, /change-document\.js/);
  assert.match(card, /`verify-file --document-file <path> --document-hash <hash>`/);
  assert.match(card, /Cannot start \/sai-direct-build: pass --document-file <path> and --document-hash <sha256>/);
  assert.match(card, /Cannot start \/sai-direct-build: the document file does not verify against --document-hash \(\{problem\}\)\./);
  assert.match(card, /write nothing, and dispatch nothing/);
});

test('the card follows the explore Direct Build card as its run and keeps its single commit and its closing literal', () => {
  const card = read(CARD);
  assert.match(card, /Fetch `@sai\/commands\/explore\/direct-build-coordinator\.md` and follow it exactly/);
  assert.match(card, /pre-authorizes the local temporary commits of the run's stages and the one final commit that squashes them/);
  assert.match(card, /Record no change telemetry; the card's Change telemetry paragraph does not run/);
  assert.match(card, /Skip `backlog-implementation-start\.md`/);
  assert.match(card, /not `\/sai-build`/);
  assert.equal(card.split(CLOSING).length - 1, 2, 'the literal is named in the goal and in the close');
  assert.match(card, /as the last line of the output, alone on its line and with nothing after it: `Direct build done\.`/);
  assert.match(card, /Print no closing line after a stop, a cancellation, or an escalation\./);
  assert.doesNotMatch(card, /command-bootstrap|boot adapter/);
});

test('the standalone card resolves the expert review answer at Start and asks only when nothing else answers', () => {
  const card = read(CARD);
  const start = card.slice(card.indexOf('## Start'), card.indexOf('## The run'));
  assert.match(start, /The argument wins over the `expertReview\.build` setting; Start step 5 resolves the answer/);
  assert.match(start, /take the `--expert-review` value kept in step 1 when there is one, else read `expertReview\.build`/);
  assert.match(start, /check the live tool catalog for the harness question tool — `AskUserQuestion` on Claude Code, `question` on opencode/);
  assert.match(start, /Fetch\? `@sai\/policies\/adversarial-expert-review\.md` to ask its § The Start question once/);
  assert.match(start, /An absent, invalid, or unreadable setting reaches the question and never resolves to `no`; a dismissed question is `no`/);
  assert.match(start, /the question is asked once and is not retried/);
  assert.match(start, /Cannot start \/sai-direct-build: no expert review answer; pass --expert-review no, auto or ask, or set expertReview\.build\./);
  assert.match(start, /Keep the answer in the conversation, because this command has no store/);
  assert.ok(start.indexOf('Read the change name') < start.indexOf('Resolve the expert review answer'),
    'the answer is resolved after the document hash and Change name checks');
  assert.match(card, /Step 6c reads only that held answer and never the setting/);
  assert.match(card, /All three values count: `no` skips the checkpoint, `auto` runs it and decides, and `ask` runs it and asks its one reconciliation question/);
  assert.doesNotMatch(start, /`Yes, decide the corrections`/, 'the card names the question source instead of copying its options');
});

test('the explore card keeps exporting the document from the store and its two-commit grant', () => {
  const explore = read('sai/commands/explore/direct-build-coordinator.md');
  assert.match(explore, /node <sai-state-path> block --note "[^"]*" <id> <change-name> --export --harness <claude\|opencode>/);
  assert.match(explore, /pre-authorized exactly one final local commit for this slice: the archived change and its change telemetry/);
});

test('the benchmark classifies the route by the same closing literal the card prints', () => {
  assert.equal(ROUTES['direct-build'].command, '/sai-direct-build');
  assert.equal(ROUTES['direct-build'].closingLiteral, CLOSING);
  assert.ok(read(CARD).includes(`\`${ROUTES['direct-build'].closingLiteral}\``));
});

test('the command holds a coordinator profile that delegates to the Direct Build workers only', () => {
  assert.equal(manifest.capabilities.assignments.commands['sai-direct-build'], 'direct-build-command');
  const resolved = resolveProfile(manifest.capabilities, 'direct-build-command');
  assert.deepEqual(resolved.delegate, ['executor', 'explorer', 'sai-direct-build-worker', 'sai-backfill-worker', 'sai-archive-worker', 'sai-adversarial-expert-review-worker']);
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
  const opened = JSON.parse(run('transfer.js', ['open', '--harness', 'claude']).stdout);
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
    run('transfer.js', ['close', '--dir', opened.dir]);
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
