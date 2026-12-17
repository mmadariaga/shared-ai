'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const repoRoot = path.join(__dirname, '..');

function read(relativePath) {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

function readExploreContract() {
  const exploreSources = [
    'sai/commands/explore/instructions.md',
    'sai/commands/explore/steps/common.md',
    'sai/commands/explore/steps/review-edge-cases.md',
    'sai/commands/explore/steps/implementation-details.md',
    'sai/commands/explore/steps/artifact-review-language-gate.md',
    'sai/commands/explore/steps/slicing-assessment.md',
    'sai/commands/explore/steps/crystallization-protocol.md',
    'sai/commands/explore/steps/crystallization-language-gates.md',
    'sai/commands/explore/steps/review-loop.md',
    'sai/commands/explore/steps/pipeline-direct-build.md',
    'sai/commands/explore/direct-build-coordinator.md',
  ];
  return exploreSources.map(relativePath => read(relativePath)).join('\n');
}

test('the old pre-flight-before-materialization order reproduces the missing-directory failure', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-direct-build-'));
  const changeDir = path.join(root, 'openspec', 'changes', 'clarify-apply-coordinator-contract');

  assert.equal(fs.existsSync(changeDir), false);
  assert.throws(
    () => {
      if (!fs.existsSync(changeDir)) throw new Error('archive pre-flight requires the change directory');
    },
    /requires the change directory/
  );
});

test('backfill execution completes writes before archive preparation and archive execution', () => {
  const backfill = read('sai/commands/backfill/worker.md');
  const archiveWorker = read('sai/commands/archive/worker.md');
  const archive = read(ARCHIVE_EXECUTE);
  const explore = readExploreContract();

  const backfillPrepare = backfill.indexOf('--direct-build-prepare');
  const backfillExecute = backfill.indexOf('--direct-build-execute');
  assert.ok(backfillPrepare >= 0 && backfillPrepare < backfillExecute,
    'backfill preparation must precede its explicit execution continuation');
  // The archive plan is a tool run: the archive worker has no prepare stretch, only the execute order.
  assert.equal(archiveWorker.includes('--direct-build-prepare'), false, 'the archive worker has no prepare stretch');
  assert.match(archiveWorker, /`--direct-build-execute`[^\n]*Fetch\? `@sai\/commands\/archive\/steps\/direct-build-execute\.md`/);
  assert.ok(archive.indexOf('--direct-build-execute') >= 0);
  assert.ok(explore.indexOf('archive-plan.js') >= 0 && explore.indexOf('archive-plan.js') < explore.indexOf('8. **Archive execution**'),
    'the plan tool runs before the archive execution step');
  // The execute order and its destination allow-list live in the step file the worker loads for that continuation.
  const execute = read('sai/commands/backfill/steps/direct-build-execute.md');
  assert.match(backfill, /Fetch\? `@sai\/commands\/backfill\/steps\/direct-build-execute\.md`/);
  assert.match(execute, /openspec\/changes\/\{name\}\/\.openspec\.yaml/);
  assert.match(execute, /openspec\/changes\/\{name\}\/proposal\.md/);
  assert.match(execute, /openspec\/changes\/\{name\}\/specs\/\{capability\}\/spec\.md/);
  assertInOrder(archive, [
    '0. **Retirement declaration**',
    '1. **CLI archive** — `openspec archive <name> --yes --json`',
    '2. **Staging** — classify every approved path before staging any',
    '3. **No commit**',
  ]);
  assert.match(archive, /the archive worker never runs `git commit`/);

  assertInOrder(read('sai/commands/explore/direct-build-coordinator.md'), [
    '6. **Backfill execution**',
    '7. **Archive preparation**',
    '8. **Archive execution**',
  ]);
});

// The archive worker's Direct Build execute order lives in the step file its router loads for that marker.
const ARCHIVE_EXECUTE = 'sai/commands/archive/steps/direct-build-execute.md';

function executionStep(archive, start, end) {
  const execution = archive.slice(archive.indexOf('## Execution'));
  const from = execution.indexOf(start);
  const to = end ? execution.indexOf(end, from) : execution.length;
  assert.ok(from >= 0 && to > from, `${start} should precede ${end}`);
  return execution.slice(from, to);
}

function assertInOrder(text, fragments) {
  let cursor = -1;
  for (const fragment of fragments) {
    const next = text.indexOf(fragment, cursor + 1);
    assert.notEqual(next, -1, `expected ${fragment} after the previous fragment`);
    cursor = next;
  }
}

test('direct-build archive staging omits ignored untracked paths but stages mixed eligible paths', () => {
  const staging = executionStep(read(ARCHIVE_EXECUTE), '2. **Staging**', '3. **No commit**');

  assert.match(staging, /`git ls-files --error-unmatch -- <path>` succeeds, untracked on its exit 1,\s+and any other error is terminal/);
  assert.match(staging, /For an untracked path, run\s+`git check-ignore --quiet -- <path>`/);
  assert.match(staging, /exit 0 means ignored, so omit it and\s+append `\[sai-archive\] warning: omitted ignored untracked path: <path>` to\s+the summary/);
  assert.match(staging, /exit 1 means eligible; anything else is terminal/);
  assert.match(staging, /stage\s+every eligible path with the exact allowlist, deletion-aware/);
  assert.match(staging, /never with\s+`-A`, `\.`, or `-f`/);
});

test('direct-build archive execution keeps the empty-index no-commit result when all paths are ignored', () => {
  const commit = executionStep(read(ARCHIVE_EXECUTE), '3. **No commit**', 'The summary names every retired capability');

  assert.match(commit, /never runs `git commit`/);
  assert.match(commit, /When the index is empty \(every\s+approved path was ignored\), report\s+`\[sai-archive\] no commit: staging left the index empty` in the summary/);
  assert.match(commit, /Never\s+push\.\s+Finish by restoring the foreign entries/);
});

const COORDINATOR = 'sai/commands/explore/direct-build-coordinator.md';

function coordinatorSteps() {
  const card = read(COORDINATOR);
  const step7 = card.indexOf('7. **Archive preparation**');
  const step7b = card.indexOf('7b. **Coverage check**');
  const step8 = card.indexOf('8. **Archive execution**');
  assert.ok(step7 >= 0 && step7 < step7b && step7b < step8, 'Step 7, 7b, and Step 8 must appear in order');
  return {
    prepare: card.slice(step7, step7b),
    coverage: card.slice(step7b, step8),
    execute: card.slice(step8, card.indexOf('**Final commit.**', step8)),
  };
}

// The order text itself (plan fingerprint, implementer-path marker, draft section) is
// the tool's: test/archive-plan.test.js covers `archive-plan.js order`.
test('the Step 7 plan call and the Step 8 order carry the implementer path set through the plan tool', () => {
  const { prepare, execute } = coordinatorSteps();

  assertInOrder(prepare, ['plan <change-name> --json --cwd <project-root> --implementer-paths-file <path>', 'archive-plan.js']);
  assert.match(prepare, /A path set missing from run state stops the route and escalates; never rebuild it from the git index/);
  assert.match(prepare, /--drafts-dir <transfer directory>/);
  assertInOrder(execute, ['order <change-name> --implementer-paths-file <path>', 'archive-plan.js', "the JSON's `order` field is the order", 'exactly that order']);
});

test('the coverage check runs before any execute order and a gap sends no order', () => {
  const { coverage, execute } = coordinatorSteps();

  assert.match(coverage, /`verify` check of `slice-path-scope\.md` § Commit coverage with `slice_snapshot`[\s\S]*?plan's `covering_paths`/);
  assert.match(coverage, /non-empty `uncovered` sends no order/);
  assert.match(coverage, /compute the plan again, spending one `step-7` attempt/);
  assert.match(execute, /a `plan_fingerprint` that differs from Step 7's repeats Step 7b/);
});

test('slice path scope sends a prepared-plan gap back to the plan owner instead of extending the order', () => {
  const policy = read('sai/policies/slice-path-scope.md');
  const coverage = policy.slice(policy.indexOf('## Commit coverage'), policy.indexOf('## Foreign changes'));

  assert.match(coverage, /add\s+those paths to its owned paths and verify again/);
  assert.match(coverage, /An order bound to a prepared plan is not extended/);
  assert.match(coverage, /send the gap back to the plan's owner for\s+a corrected plan and send no order/);
  assert.match(coverage, /applies to an order that no prepared plan binds/);
});

test('the archive worker re-runs the plan from the implementer paths of its order and stages the plan\'s owned paths', () => {
  const archive = read(ARCHIVE_EXECUTE);

  assert.match(archive, /`--implementer-paths` section carries one repository-relative path per line/);
  assert.match(archive, /one `--implementer-path <path>` per path of the section/);
  assert.match(archive, /valid only when that plan\s+is not a refusal and its `plan_fingerprint` equals the order's/);
  assert.match(archive, /the approved\s+paths are the plan's `owned_staging_paths`/);
  assert.match(archive, /A path\s+the plan lists in `already_staged_deletions` is already staged: never add it\s+again, and it stays staged for the coordinator's final commit/);
  assert.match(archive, /with the owned staging paths and the already\s+staged deletions as the owned paths/);
  assert.match(archive, /Every other staged entry|foreign entries under\s+`foreign-index-preservation\.md`/);
});

// The retirement declaration is single-sourced in archive-plan.js: the detection and the preconditions run in
// `plan`, the write in `declare`, and the definition and the out-of-scope note live in `declare --help`. The
// archive cards call the tool and restate none of it.
const RETIREMENT_TOOL_RULES = [
  [/remove the \\?`retire_capabilities: false\\?` entry, or reshape the delta so it does not empty the capability/, 'states both ways forward of the veto'],
  [/archive never guesses which boolean it meant/, 'never guesses which boolean it meant'],
  [/set it to \\?`true\\?` to declare, to \\?`false\\?` to veto, or remove it/, 'states the three ways forward'],
  [/move that content out of the spec, then rerun archive/, 'states the way forward of unaccounted content'],
  [/has no \\?`schema:\\?` key, and archive never authors it/, 'never authors a schema value'],
  [/is missing, and archive never creates it/, 'never creates .openspec.yaml'],
  [/archive itself broke \$\{file\}, which parsed before/, 'names a broken re-parse'],
  [/git checkout HEAD -- \$\{file\}/, 'names the restore command'],
  [/restore it by hand/, 'covers an untracked file'],
];

test('the retirement declaration single source is the archive plan tool', () => {
  const tool = read('sai/tools/archive-plan.js');
  for (const [pattern, what] of RETIREMENT_TOOL_RULES) assert.match(tool, pattern, `archive-plan.js ${what}`);
  const help = JSON.parse(require('child_process').spawnSync(process.execPath, [path.join(repoRoot, 'sai/tools/archive-plan.js'), 'declare', '--help'], { encoding: 'utf8' }).stdout).notes.join(' ');
  assert.match(help, /A capability-emptying delta is a delta spec whose `## REMOVED Requirements`/);
  assert.match(help, /the only component that deletes under openspec\/specs\/\*\*/);
  assert.match(help, /It adds no question, gate, or per-route branch/);
  assert.match(help, /never a second key/);
  assert.match(help, /the write is not reverted/);
  assert.match(help, /Out of scope: cross-capability references/);
  assert.equal(fs.existsSync(path.join(repoRoot, 'sai/commands/archive/retirement-declaration.md')), false);
});

test('archive cards run declare instead of restating the retirement declaration', () => {
  assert.match(read('sai/commands/archive/coordinator.md'), /`retirement\.declaration` is `write`, run `archive-plan\.js declare <name> --json --cwd <project-root>`/);
  assert.match(read(ARCHIVE_EXECUTE), /`retirement\.declaration` is\s+`write`: run `node <tool-path> declare <change-name> --json --cwd <project-root>`/);
  for (const card of [
    'sai/commands/archive/worker.md',
    'sai/commands/archive/coordinator.md',
    'sai/commands/archive/archive-commit-gate.instructions.md',
    'sai/commands/archive/steps/commit-message.md',
    ARCHIVE_EXECUTE,
  ]) {
    const text = read(card);
    assert.doesNotMatch(text, /retirement-declaration\.md/, `${card} names no retired file`);
    assert.doesNotMatch(text, /archive_spec_validation_failed|replace-in-place|Unhonoured value/,
      `${card} must not restate retirement rules`);
  }
});

test('the retirement declaration is a named member of the direct-build closed order', () => {
  const worker = read(ARCHIVE_EXECUTE);

  assert.match(worker, /holds only these lines, in this order/);
  assert.match(worker, /only when the plan's `retirement\.declaration` is\s+`write`/);
  assert.match(worker, /holds the destination, the owned staging paths, the\s+already staged deletions, the omitted ignored paths, the retirement declaration/);
});

test('the direct-build backfill execution and archive preparation blocks appear exactly once', () => {
  const explore = readExploreContract();
  assert.equal((explore.match(/\*\*Backfill execution\*\*/g) || []).length, 1);
  assert.equal((explore.match(/\*\*Archive preparation\*\*/g) || []).length, 1);
  assert.equal((explore.match(/\*\*Archive execution\*\*/g) || []).length, 1);
});

test('Claude Code and opencode retain the same implementer projection without a hands worker', () => {
  const matrix = read('bin/worker-matrix.js');
  const manifest = read('sai/install-manifest.json');
  const parsedManifest = JSON.parse(manifest);
  const backfill = require('../bin/worker-matrix').defineWorkerMatrix(parsedManifest['worker-matrix'].entries, parsedManifest.capabilities).entries
    .find(entry => entry.workerName === 'sai-backfill-worker');

  assert.match(matrix, /phase: 'direct-build'[\s\S]{0,220}workerContract: 'sai\/commands\/explore\/direct-build-worker\.md'/);
  assert.match(manifest, /direct-build/);
  assert.match(backfill.claudeAgent.tools, /\bWrite\b/,
    'Claude backfill agent tools must include Write');
  assert.doesNotMatch(matrix, /direct-build-hands/);
  assert.doesNotMatch(manifest, /direct-build-hands/);
  assert.equal(fs.existsSync(path.join(repoRoot, 'sai/commands/explore/direct-build-hands-worker.md')), false);
});
