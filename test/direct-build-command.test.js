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
const CLOSING = 'Direct build ok: <action>.';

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
  assert.match(card, /Fetch `@sai\/commands\/direct-build\/run\.md` and follow it exactly/);
  assert.doesNotMatch(card, /no change telemetry was recorded|What you need to know/);
  assert.match(card, /every terminal stop, even before loading the run card, Fetch\? `@sai\/policies\/implementation-closing-report\.md`/);
  assert.match(card, /Leave the file of the `reference` form in place: its caller owns it/);
  // The in-session explore route is retired: neither card names its overlay, and the files are gone.
  assert.doesNotMatch(card, /direct-build-explore\.md|backlog-assignment\.md/);
  for (const retired of ['sai/commands/explore/direct-build-explore.md', 'sai/commands/explore/direct-build-resume.md', 'sai/commands/explore/steps/backlog-assignment.md', 'sai/commands/explore/steps/pipeline-direct-build.md']) {
    assert.equal(fs.existsSync(path.join(repoRoot, retired)), false, `${retired} is retired`);
  }
  const run = read('sai/commands/direct-build/run.md');
  assert.match(run, /the `\/sai-direct-build` invocation\) consents to the delegated writes and pre-authorizes this slice's local commits/);
  assert.ok(card.split('Direct build ok').length - 1 >= 2, 'the closing line is named in the objective and in the close');
  assert.match(card, /end the output with the closing line of `implementation-closing-report\.md` § Shape, alone on its line and with nothing after it: `Direct build ok: <action>\.`/);
  assert.match(card, /After a stop, a cancellation, or an escalation that is dismissed or cannot be delivered, end with `Direct build stopped: <recovery action>\.`/);
  assert.doesNotMatch(card, /command-bootstrap|boot adapter/);
});

test('the standalone card resolves the expert agent answer at Start and asks only when nothing else answers', () => {
  const card = read(CARD);
  const start = card.slice(card.indexOf('## Start'), card.indexOf('## The run'));
  assert.match(start, /the `expert` value of step 2 when it holds one\. Otherwise `prepare` reads the `expert\.build` setting and answers `needs: expert-question`/);
  assert.match(start, /Keep the answer in the conversation, because this command has no store/);
  assert.ok(start.indexOf('direct-build -- <arguments>') < start.indexOf('**Expert agent answer.**'),
    'the answer is resolved after the document hash and Change name checks');
  assert.match(read('sai/commands/direct-build/run.md'), /`needs: expert-question`\) Fetch\? `@sai\/policies\/expert\.md` and ask its § The Start question/);
  assert.match(card, /Under `ask`, a dismissed reconciliation question keeps no expert correction, and the run continues as after `no`/);
  assert.match(read('sai/commands/direct-build/expert-stage.md'), /reads only|held answer/);
  assert.doesNotMatch(start, /`Yes, decide the corrections`/, 'the card names the question source instead of copying its options');
  // The sources, the never-`no` fallback, and the missing-picker literal live in the policy.
  const policy = read('sai/policies/expert.md');
  assert.match(policy, /An absent, invalid, or unreadable setting reaches the question and never resolves to `no`/);
  assert.match(policy, /Cannot start \/sai-direct-build: no expert agent answer; pass --expert no, auto or ask, or set expert\.build\./);
});

test('the run card keeps its commit grant without a push and names no store', () => {
  const run = read('sai/commands/direct-build/run.md');
  assert.match(run, /pre-authorizes this slice's local commits: one temporary commit per stage[\s\S]*?and the final commit that squashes them/);
  assert.match(run, /Never push, except the one publication that the caller's recorded `yes` answer authorizes at Close \(the `\/sai-direct-build` card's § Close\); an answer of `no` or no answer pushes nothing/);
  assert.doesNotMatch(run, /sai-state|explore-slice@1|direct-build-run@1/, 'the run card names no store or explore machine');
});

test('the benchmark classifies the route by the closing line the card prints', () => {
  assert.equal(ROUTES['direct-build'].command, '/sai-direct-build');
  assert.ok(ROUTES['direct-build'].closingPattern.test(CLOSING), 'the completed line matches the benchmark pattern');
  assert.ok(!ROUTES['direct-build'].closingPattern.test('Direct build stopped: fix the failing check.'), 'a stopped line does not match');
  assert.ok(read(CARD).includes('`Direct build ok: <action>.`'));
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

test('the closing report puts status before Next step, names the three states, and ends on one state-and-action line', () => {
  const policy = read('sai/policies/implementation-closing-report.md');
  const status = policy.indexOf('1. **status**');
  const next = policy.indexOf('2. **Next step**');
  assert.ok(status >= 0 && next > status, 'status block is listed before Next step');
  assert.match(policy, /- `ok`: the command completed and no warning is known\./);
  assert.match(policy, /- `ok with warnings`: the command completed, and at least one warning is known\./);
  assert.match(policy, /- `stopped`: the command did not complete/);
  assert.match(policy, /- `<Command> ok: <action>\.`/);
  assert.match(policy, /- `<Command> stopped: <recovery action>\.`/);
  assert.match(policy, /The sentence is the closing line; it has nothing after it\./);
  assert.doesNotMatch(policy, /^#+ .*Execution details/m, 'the report has no Execution details section');
  assert.doesNotMatch(policy, /^#+ .*What the change does/m, 'the report has no What the change does section');
});

test('a clean completion, a completion with warnings, and a stop each end on the line the benchmark classifies', () => {
  const pattern = ROUTES['direct-build'].closingPattern;
  assert.ok(pattern.test('Direct build ok: publish with /to-pr.'), 'clean completion matches');
  assert.ok(pattern.test('Direct build ok with warnings: review the commit and the skipped check.'), 'completion with warnings matches');
  assert.ok(!pattern.test('Direct build stopped: rerun the failing check with /sai-direct-build.'), 'a stop does not match');
});

test('a stop with uncovered work and no PR gives its cause first, lists uncovered work as warnings, and names the recovery command', () => {
  const policy = read('sai/policies/implementation-closing-report.md');
  assert.match(policy, /Name every uncovered part of the work as a warning\./);
  assert.match(policy, /- \*\*stopped:\*\* give the recovery command in place of the publication action\./);
  assert.match(policy, /The cause comes first, then the warnings\./);
  assert.match(policy, /name the local branch and the local commit, and name `\/to-pr`/);
  const card = read(CARD);
  assert.match(card, /After a stop, a cancellation, or an escalation that is dismissed or cannot be delivered, end with `Direct build stopped: <recovery action>\.`/);
});

test('the direct-build run card and its command page carry no Execution details section', () => {
  const run = read('sai/commands/direct-build/run.md');
  assert.doesNotMatch(run, /Execution details|What you need to know/);
  assert.match(run, /starts fresh; .*manual command/);
  assert.match(run, /Fetch\? `@sai\/policies\/implementation-closing-report\.md`/);
  assert.doesNotMatch(read('docs/commands/sai-direct-build.md'), /Execution details/);
});
