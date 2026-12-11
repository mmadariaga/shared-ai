'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(repoRoot, file), 'utf8');
const manifest = require('../sai/install-manifest.json');
const { EXPERT_REVIEW_ROLES } = require('../bin/worker-matrix.js');
const validator = require('../sai/tools/worker-report-validator.js');

const CARD = 'sai/commands/adversarial-expert-review/worker.md';
const POLICY = 'sai/policies/adversarial-expert-review.md';
const WORKER = 'sai-adversarial-expert-review-worker';

test('the matrix pins one expert review role after the plan roles, on the request expert tier', () => {
  assert.deepEqual(EXPERT_REVIEW_ROLES.map(role => [role.phase, role.workerName, role.bindingStem, role.tier]), [
    ['expert-review', WORKER, 'adversarial-expert-review', 'expert'],
  ]);
  const entries = manifest['worker-matrix'].entries;
  assert.deepEqual(entries.map(entry => entry.phase), [
    'spec', 'design', 'security', 'performance', 'accessibility', 'commit', 'archive', 'backfill', 'merge',
    'direct-build', 'red', 'green', 'review', 'design-red', 'expert-review', 'plan-coordinator',
  ]);
  const entry = entries.find(candidate => candidate.workerName === WORKER);
  assert.ok(entry, 'the manifest should declare the expert review worker');
  assert.equal(entry.workerContract, CARD);
  assert.equal(entry.bindingStem, 'adversarial-expert-review');
  assert.equal(entry.selfContained, true, 'the reviewer agent body is inlined from its contract');
  assert.equal(entry.dispatchPrompt,
    'Return event: ready now; await task disclosure in the same-worker continuation.\n\nReturn exactly:\n```yaml\nevent: ready\nchanged_files: []\n```',
    'the reviewer is created with a ready-only prompt');
  for (const other of entries.filter(candidate => candidate.workerName !== WORKER)) {
    assert.equal(Object.hasOwn(other, 'selfContained'), false,
      `${other.workerName} should keep its canonical fetch chain`);
  }
  assert.equal(entry.claudeAgent.model, 'opus');
  assert.equal(entry.claudeAgent.effort, 'high');
  assert.equal(entry.opencodeAgent.model, 'opencode-go/gpt-5.6-luna');
  assert.equal(entry.opencodeAgent.variant, 'max');
});

test('the expert reviewer holds read, edit, write, and shell access with no delegation', () => {
  assert.equal(manifest.capabilities.assignments.agents[WORKER], 'worker-expert');
  assert.deepEqual(manifest.capabilities.profiles['worker-expert'], { extends: 'worker-write' });
  const resolved = {};
  const walk = name => {
    const profile = manifest.capabilities.profiles[name];
    if (profile.extends) walk(profile.extends);
    for (const [key, value] of Object.entries(profile)) {
      if (key !== 'extends') resolved[key] = value;
    }
  };
  walk('worker-expert');
  assert.equal(resolved.read, true);
  assert.equal(resolved.write, true);
  assert.ok(resolved.shell.includes('*'));
  assert.equal(Object.hasOwn(resolved, 'delegate'), false, 'the reviewer dispatches no subagent');
  for (const command of ['sai-explore', 'sai-plan', 'sai-build', 'sai-deep-review']) {
    const profile = manifest.capabilities.profiles[manifest.capabilities.assignments.commands[command]];
    assert.ok(profile.delegate.includes(WORKER), `${command} should be able to dispatch the reviewer`);
  }
  for (const command of ['sai-merge', 'sai-commit', 'sai-archive']) {
    const profile = manifest.capabilities.profiles[manifest.capabilities.assignments.commands[command]];
    assert.equal((profile.delegate || []).includes(WORKER), false, `${command} should not dispatch the reviewer`);
  }
});

test('the expert review worker prompt is self-contained, carries the protocol, and imports no SAI file', () => {
  const card = read(CARD);
  assert.doesNotMatch(card, /Fetch\??\s+`@/, 'the self-contained prompt carries no Fetch @ directive');
  assert.doesNotMatch(card, /@sai\/(?:policies|commands)\//, 'the prompt names no SAI policy or command file to read');
  assert.doesNotMatch(card, /worker-common/, 'the prompt delegates to no shared worker card');
  assert.match(card, /```yaml\nevent: ready\nchanged_files: \[\]\n```/);
  assert.match(card, /`--report-dir <path>`/);
  assert.match(card, /`Mode:` `document`, `mutations`, or `assessment`/);
  assert.match(card, /`Transfer path:`/);
  assert.match(card, /`Document tool path:`/);
  assert.match(card, /`Verdicts file:`/);
  assert.match(card, /`Report name:`/);
  assert.match(card, /`Chat language:`/);
  assert.match(card, /--exclusive/);
  assert.match(card, /Return only the `\{path, sha256\}`/);
  assert.match(card, /scope observation/);
  assert.match(card, /`High` — a defect/);
  assert.match(card, /`Medium` — a material/);
  assert.match(card, /`Low` — a precision/);
  assert.match(card, /severity: High\|Medium\|Low/);
  assert.match(card, /status: completed\nsummary: string\nchanged_files: string\[\]\nfindings:/);
  assert.match(card, /corrected_documents: \{path: string, sha256: string, change_name: string\}\[\]/);
  assert.match(card, /no `outcome` field/);
  assert.match(card, /Run no git command that changes the repository/);
  assert.match(card, /Dispatch no subagent/);
  assert.match(card, /live --note "check the worker is live"/);
  assert.match(card, /retired` or `gone/);
  assert.match(card, /warming chain/);
  assert.match(card, /no `warming:` line/);
  assert.doesNotMatch(card, /emit --progress|event: progress/, 'the reviewer emits no progress report');
  assert.equal(fs.existsSync(path.join(repoRoot, 'sai/commands/adversarial-expert-review/coordinator.md')), false,
    'the reviewer has no coordinator of its own');
});

test('the review brief carries the mode, product, scope, transport paths, and the mode procedure', () => {
  const brief = read('sai/commands/adversarial-expert-review/brief.md');
  for (const fragment of [
    /^Mode: document \| mutations \| assessment$/m,
    /^Product: /m,
    /^Approved scope: /m,
    /^Allowed write paths: /m,
    /^Transfer path: /m,
    /^Document tool path: /m,
    /^Verdicts file: /m,
    /^Report name: /m,
    /^Scratch folder: /m,
    /^Chat language: /m,
    /## Procedure for document mode/,
    /## Procedure for mutations mode/,
    /check --document-file <corrected file> --slice/,
    /--verdicts-file/,
    /writing-for-agents/,
    /corrected_documents/,
  ]) assert.match(brief, fragment);
  assert.doesNotMatch(brief, /Fetch\??\s+`@/, 'the brief travels as message text, not as a fetch chain');
});

test('the installer inlines the contract as the agent body and renders a ready-only create prompt', () => {
  const { matrixRenderFor } = require('../bin/install-manifest.js');
  const contract = read(CARD).trim();
  for (const harness of ['claude', 'opencode']) {
    const rendered = matrixRenderFor(manifest, harness, repoRoot);
    const agent = rendered.find(item => item.kind === 'agent' && item.phase === 'expert-review');
    assert.ok(agent, `${harness} should render the expert review agent`);
    const frontmatterEnd = agent.text.indexOf('\n---\n') + '\n---\n'.length;
    const marker = agent.text.indexOf('<!-- User customizations below this line -->');
    assert.ok(frontmatterEnd > 0 && marker > frontmatterEnd, `${harness} agent should keep its frontmatter and marker`);
    assert.equal(agent.text.slice(frontmatterEnd, marker).trim(), contract,
      `${harness} agent body should be the worker contract, byte for byte`);
    assert.doesNotMatch(agent.text, /Fetch `@sai\//, `${harness} agent should carry no canonical fetch chain`);

    const binding = rendered.find(item => item.kind === 'binding' && item.phase === 'expert-review');
    assert.ok(binding, `${harness} should render the expert review binding`);
    assert.match(binding.text,
      /prompt: "Return event: ready now; await task disclosure in the same-worker continuation\.\\n\\nReturn exactly:\\n```yaml\\nevent: ready\\nchanged_files: \[\]\\n```"/,
      `${harness} binding should carry the ready-only create prompt`);
    assert.doesNotMatch(binding.text, /Worker contract: Fetch/,
      `${harness} binding should not fetch a contract for the self-contained worker`);
  }
  const other = matrixRenderFor(manifest, 'opencode', repoRoot)
    .find(item => item.kind === 'agent' && item.phase === 'design');
  assert.match(other.text, /^Fetch `@sai\/commands\/design\/worker\.md` and follow it exactly\.$/m,
    'every other managed agent keeps its canonical fetch chain');
});

test('the installer refuses a self-contained contract that is missing, empty, or still fetches', () => {
  const os = require('node:os');
  const { matrixRenderFor } = require('../bin/install-manifest.js');
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-self-contained-'));
  try {
    const written = {
      ...manifest,
      'worker-matrix': {
        ...manifest['worker-matrix'],
        templates: {},
      },
    };
    for (const [name, file] of Object.entries(manifest['worker-matrix'].templates)) {
      const destination = path.join(base, 'templates', `${name}.md`);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.copyFileSync(path.join(repoRoot, file), destination);
      written['worker-matrix'].templates[name] = path.relative(base, destination).split(path.sep).join('/');
    }
    const contractPath = path.join(base, 'sai/commands/adversarial-expert-review/worker.md');
    fs.mkdirSync(path.dirname(contractPath), { recursive: true });
    const render = () => matrixRenderFor(written, 'opencode', base);

    fs.writeFileSync(contractPath, '');
    assert.throws(render, /self-contained contract is empty/,
      'an empty self-contained contract should fail the expansion');

    fs.writeFileSync(contractPath, 'Contract body.\nFetch `@sai/policies/worker-lifecycle.md`\n');
    assert.throws(render, /self-contained contract declares a Fetch @ directive/,
      'a self-contained contract that still fetches an SAI file should fail the expansion');

    fs.rmSync(contractPath);
    assert.throws(render, /self-contained contract does not exist/,
      'a missing self-contained contract should fail the expansion');

    fs.writeFileSync(contractPath, '# Self-contained\n\nContract body.');
    const agent = render().find(item => item.kind === 'agent' && item.phase === 'expert-review');
    assert.match(agent.text, /# Self-contained\n\nContract body\./,
      'a self-contained contract that stands alone should render as the agent body');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('the shared policy owns the answer, the two questions, the cycle, keep-or-revert, and the closing lines', () => {
  const policy = read(POLICY);
  for (const fragment of [
    /The `--expert-review \[no\|auto\|ask\]` argument/,
    /`Cannot start \{command\}: --expert-review takes no, auto or ask\.`/,
    /`No` \(`no`\), `Yes, decide the corrections` \(`auto`\), and `Yes, ask me before keeping them` \(`ask`\)/,
    /`Keep the recommended corrections` \(`recommended`\)/,
    /`Keep all corrections` \(`keep-all`\)/,
    /`Discard all corrections` \(`discard-all`\)/,
    /restore <before-snapshot> <the group's paths>/,
    /review-delta\.js/,
    /Fetch `@sai\/orchestration\/workers\/bindings\/adversarial-expert-review-worker\.md`/,
    /`sai\/commands\/adversarial-expert-review\/brief\.md`/,
    /self-contained prompt/,
    /A missing, invalid, or failed report costs one line in the closing report[\s\S]{0,400}revert every path of the worker's delta from the before-snapshot with `review-delta\.js restore`/,
    /verify the corrected copy against the `sha256` its `corrected_documents` entry reports/,
  ]) assert.match(policy, fragment);
  for (const line of ['Kept:', 'Discarded:', 'Reported without correction:', 'Expert review: no findings.']) {
    assert.match(policy, new RegExp(line.replace('.', '\\.')), `the closing report should carry ${line}`);
  }
  assert.match(policy, /Findings stay out of the repository/);
});

test('a failed worker report and an unverified document copy never leave a correction behind', () => {
  const policy = read(POLICY);
  const checkpoint = policy.slice(policy.indexOf('## The checkpoint'), policy.indexOf('## The findings'));
  assert.match(checkpoint, /Document mode reverts nothing, because the worker wrote only the report directory/);
  assert.match(checkpoint, /A copy that does not match its hash, or that fails the check, is discarded and its stored document stays \(E7\); the finding counts as discarded in the closing report/);
  const design = read('sai/commands/design/coordinator.md');
  assert.doesNotMatch(design, /adversarial-expert-review/, 'the design segment has no checkpoint: the plan stage owns the review');
  assert.doesNotMatch(read('sai/commands/plan/coordinator.md'), /Fetch\?? `@sai\/orchestration\/workers\/bindings\/adversarial-expert-review-worker\.md`/,
    'the binding is single-sourced in the policy');
});

test('each checkpoint sits where its command can keep or revert before settling', () => {
  const plan = read('sai/commands/plan/coordinator.md');
  assert.match(plan, /## Expert review answer/);
  assert.match(plan, /`--expert-review \[no\|auto\|ask\]`/);
  assert.match(plan, /handing it the valid research pointers of the cycle's Research hand-over for its brief/);

  const design = read('sai/commands/design/coordinator.md');
  assert.match(design, /Take `--expert-review <no\|auto\|ask>` out too/);
  const planStage = plan.slice(plan.indexOf('## Plan stage'), plan.indexOf('## Close'));
  assert.match(planStage, /runs once, after the design segment completed/);
  assert.match(planStage, /Expert review of the whole plan \(when the answer is `auto` or `ask`\)/);
  assert.match(planStage, /kind=expert_review_checkpoint --set value=<done\|skipped>/);
  assert.ok(planStage.indexOf('Temporary commit T1') < planStage.indexOf('Expert review of the whole plan') &&
    planStage.indexOf('Expert review of the whole plan') < planStage.indexOf('Final commit'), 'the plan stage orders the commit, the review, and the final commit');

  const build = read('sai/commands/build/coordinator.md');
  assert.match(build, /--expert-review takes no, auto or ask\./);
  assert.match(build, /## Expert review answer/);
  const buildCheckpoint = read('sai/commands/build/expert-review-checkpoint.md');
  assert.match(build, /Fetch\? `@sai\/commands\/build\/expert-review-checkpoint\.md`/);
  assert.match(buildCheckpoint, /after segment 1 completed/);
  assert.match(buildCheckpoint, /test paths/);
  assert.match(build, /`@sai\/policies\/test-execution\.md` § Final verification/);
  assert.match(buildCheckpoint, /one local temporary commit/);
  assert.match(buildCheckpoint, /expert stage/);
  assert.ok(build.indexOf('expert-review-checkpoint.md') < build.indexOf('## Decision records'),
    'the build checkpoint runs before the close steps');
  assert.match(build, /`--expert-review no` always/);

  const implement = read('sai/commands/implement/coordinator.md');
  assert.match(implement, /Take `--expert-review <value>` out too and ignore it/);

  const selector = read('sai/commands/explore/steps/route-selector.md');
  const exploreCheckpoint = selector.slice(selector.indexOf('\n## Expert review checkpoint\n'), selector.indexOf('\n## Optional pre-route actions\n'));
  assert.match(exploreCheckpoint, /right after every document is printed and before round 1/);
  assert.match(exploreCheckpoint, /explore-slice@1 --amend <change-name>/);
  assert.match(exploreCheckpoint, /A corrected copy that fails the check is discarded/);
  assert.ok(selector.indexOf('\n## Expert review checkpoint\n') < selector.indexOf('\n## Optional pre-route actions\n'),
    'explore reviews the documents before its backlog and branch rounds');

  const pipeline = read('sai/commands/explore/steps/pipeline-plan-unattended.md');
  assert.match(pipeline, /--expert-review no/);
});

test('the validator accepts the expert review report shape and rejects an unknown severity', () => {
  assert.ok(Object.hasOwn(validator.COMMAND_FIELDS, 'adversarial-expert-review'));
  assert.deepEqual(Object.keys(validator.COMMAND_FIELDS['adversarial-expert-review']).sort(), ['corrected_documents', 'findings']);
  assert.deepEqual(validator.COMMAND_OUTCOMES['adversarial-expert-review'], []);
  const verdict = payload => validator.validateText(JSON.stringify(payload), 'terminal', { command: 'adversarial-expert-review' });
  const base = { status: 'completed', summary: 'ok', changed_files: [], findings: [] };
  assert.equal(verdict(base).ok, true);
  assert.equal(verdict({ ...base, findings: [{ identifier: 'H1', severity: 'Critical', location: 'a', issue: 'b', correction: 'c' }] }).ok, false);
  assert.equal(verdict({ ...base, findings: [{ identifier: 'H1', severity: 'High', location: 'a', issue: 'b', correction: 'c', paths: ['src/a.js'] }] }).ok, true);
  assert.equal(verdict({ ...base, corrected_documents: [{ path: '/tmp/copy.md', sha256: 'a'.repeat(64), change_name: 'x' }] }).ok, true);
  assert.equal(verdict({ status: 'failed', summary: 'x', changed_files: [] }).ok, true);
});

test('both Direct Build entries ask the Start question only when no source answers, and Step 6c reads the answer once', () => {
  const policy = read(POLICY);
  const answer = policy.slice(policy.indexOf('## The answer'), policy.indexOf('## Direct Build'));
  assert.match(answer, /`\/sai-plan`, `\/sai-build`, `\/sai-direct-build`, `\/sai-deep-review`, and the \*\*Direct Build - Unattended\*\* route of `\/sai-explore` hold one answer/);
  assert.match(answer, /The first source that yields a value wins, and nothing after it is asked/);
  assert.match(answer, /A resumed run reuses it, and asks nothing/);
  assert.match(answer, /The Start question below, for `\/sai-plan`, `\/sai-build`, `\/sai-deep-review`, and both Direct Build entries/);
  assert.match(answer, /Each entry skips a source it does not have: `\/sai-direct-build` has the argument and no recorded answer, and the explore route has the recorded answer and no argument/);
  assert.match(answer, /An explicit argument replaces the recorded answer \(E9\)/);
  assert.match(answer, /An absent, invalid, or unreadable setting reaches the question and never resolves to `no`/);
  assert.match(answer, /Step 6c reads only the recorded value/);
  assert.match(answer, /its Step 6c reads only that held answer/);
  assert.match(answer, /Neither entry reads the setting again, so a setting changed mid-run does not change the run/);
  assert.match(policy, /Both Direct Build entries honor all three values: `no` skips the checkpoint, `auto` runs it and decides, and `ask` runs it and asks its one reconciliation question/);
  assert.match(policy, /Each entry asks its one Start question itself/);
  assert.match(policy, /A cancelled or dismissed question is `no`/);
  assert.match(policy, /`\/sai-direct-build` checks for the harness question tool — `AskUserQuestion` on Claude Code, `question` on opencode — in the live tool catalog before it asks/);
  assert.match(policy, /Cannot start \/sai-direct-build: no expert review answer; pass --expert-review no, auto or ask, or set expertReview\.build\./);
  assert.match(policy, /on the explore route an unpresentable Start question is force majeure under the card's Obstacles, never a hidden `no`/);
  assert.match(policy, /Step 6c reads the answer resolved at Start — the recorded `expert_review` on the explore route, the held answer in `\/sai-direct-build`'s conversation — and never the setting again/);
});

test('the project setting answers before each question, and Direct Build runs the checkpoint at step-6c', () => {
  const policy = read(POLICY);
  assert.match(policy, /`expertReview\.plan` for `\/sai-plan`, `expertReview\.build` for `\/sai-build` and `\/sai-direct-build`/);
  assert.match(policy, /It reads `expertReview\.explore` before its per-set question/);
  assert.match(policy, /In the Plan - Unattended route, only `auto` runs the checkpoint/);
  assert.match(policy, /Both Direct Build entries honor all three values/);
  assert.match(policy, /## Direct Build/);
  assert.match(policy, /`step-6c`, after the backfill execution of Step 6 and before the archive preparation of Step 7/);
  assert.match(policy, /plus the change artifacts already on disk under `openspec\/changes\/\{name\}\/`: `proposal\.md`, `specs\/\*\*\/\*\.md`, and `\.openspec\.yaml`/);
  assert.match(policy, /The checks after the corrections are the Step 6d final verification/);
  assert.doesNotMatch(policy, /reverts every worker change, costs one line, and the route continues as after `no`/);

  assert.match(read('sai/commands/plan/coordinator.md'), /the `expertReview\.plan` setting/);
  assert.match(read('sai/commands/build/coordinator.md'), /the `expertReview\.build` setting/);
  const selector = read('sai/commands/explore/steps/route-selector.md');
  assert.match(selector, /expertReview\.explore/);
  assert.match(selector, /`auto` runs it and decides each finding without asking/);
  const pipeline = read('sai/commands/explore/steps/pipeline-plan-unattended.md');
  assert.match(pipeline, /pass `--expert-review auto` only when the value is `auto`/);
  assert.match(pipeline, /`ask`, `no`, or an absent key it passes `--expert-review no`/);

  const direct = read('sai/commands/explore/direct-build-coordinator.md');
  assert.match(direct, /6c\. \*\*Expert review\*\*/);
  assert.match(direct, /whatever the resolved answer \(`no`, `auto`, or `ask`\)/);
  assert.match(direct, /`expert_review_checkpoint`/);
  assert.match(direct, /verified when Step 6 returns clean, before the stage-one temporary commit/);
  assert.match(direct, /the Step 6c window spans the expert's passes and the relay to the implementer and is verified when its loop closes, before the stage-two temporary commit/);
  assert.match(direct, /`backfill` after the Step 2b suite gate and the changed-path evidence is recorded/);
  assert.match(direct, /`archive` after Step 6c is handled/);
  assert.match(direct, /the Step 6d window spans the correction rounds and is verified before the Step 7 plan/);

  const command = read('sai/commands/direct-build/coordinator.md');
  assert.match(command, /Cannot start \/sai-direct-build: --expert-review takes no, auto or ask\./);
  assert.match(command, /wins over the `expertReview\.build` setting/);
  assert.match(command, /All three values count: `no` skips the checkpoint, `auto` runs it and decides, and `ask` runs it and asks its one reconciliation question/);
  assert.match(read('docs/project-settings.md'), /### Expert review/);
  assert.match(read('docs/project-settings.md'), /Expert review\*\*: opens a submenu with `Explore`, `Plan`, `Build`, and `Deep review`/);
  assert.match(read('docs/project-settings.md'), /runs its checkpoint at `step-6c`/);
});
