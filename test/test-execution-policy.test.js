'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const CARDS = [
  ['sai/commands/implement/coordinator.md', 'Fetch '],
  ['sai/commands/explore/direct-build-coordinator.md', 'Fetch? '],
  ['sai/commands/merge/coordinator.md', 'Fetch '],
];

test('E2 to E9, E13: one policy is the single source of how the three commands choose, run, and classify tests', () => {
  const policy = read('sai/policies/test-execution.md');
  for (const part of ['## Resolve the command once', '## Select', '## Run', '## Classify a failing test', '## Obstacles', '## Closing report']) {
    assert.ok(policy.includes(part), part);
  }
  assert.doesNotMatch(policy, /the routine full-suite run belongs to CI/);
  assert.match(policy, /## Final verification/);
  assert.match(policy, /`test-command`/);
  assert.match(policy, /None — no test runner in this project/);
  assert.match(policy, /> Suite gate: skipped — no test suite found/);
  assert.match(policy, /Never hand over a generic goal such as "run the project's full test suite"/);
  assert.match(policy, /When `restore` answers `failed`, the run blocks: nothing is edited, staged, or committed while base files are in the working tree/);
  assert.match(policy, /When `swap` answers `refused` or a tool error, the failures count as new/);
  for (const [card, marker] of CARDS) {
    assert.ok(read(card).includes(`${marker}\`@sai/policies/test-execution.md\``), `${card} loads the policy`);
  }
});

test('E13: each command reports every test run with its selection result and the full-suite result or why none ran', () => {
  assert.match(read('sai/commands/implement/coordinator.md'), /`selected` with the number of tests, or `full` with the reason[\s\S]{0,120}a statement that the full suite runs in the calling command's final verification/);
  const direct = read('sai/commands/explore/direct-build-coordinator.md');
  const merge = read('sai/commands/merge/coordinator.md');
  assert.match(direct, /`selected N` or `full <reason>`[\s\S]{0,700}the Step 6d full-suite result, or why none ran/);
  assert.match(merge, /`selected N` or `full <reason>`[\s\S]{0,200}the full-suite result or why none ran/);
  for (const card of [direct, merge]) assert.doesNotMatch(card, /the routine full-suite run belongs to CI/);
});

test('I9, E12: classify sorts each conflicted file as build, test, other, or production, and the strongest class is the verdict', () => {
  const { classifyFiles } = require('../sai/tools/test-select.js');
  const classes = (files) => classifyFiles(files).files.map((entry) => entry.class);
  assert.deepEqual(classes(['package.json', 'yarn.lock', 'App.csproj', 'NuGet.Config']), ['build', 'build', 'build', 'build']);
  assert.deepEqual(classes(['src/app.test.js', 'tests/x.py', 'App.Tests/Foo.cs', 'FooTests.cs', 'foo_test.go']), ['test', 'test', 'test', 'test', 'test']);
  assert.deepEqual(classes(['docs/a.md', 'openspec/changes/x/specs/y/spec.md']), ['other', 'other']);
  assert.deepEqual(classes(['src/latest.js', 'src/contest.py', 'src/a.ts']), ['production', 'production', 'production']);
  assert.equal(classifyFiles(['tests/x.py', 'docs/a.md']).verdict, 'test');
  assert.equal(classifyFiles(['tests/x.py', 'yarn.lock']).verdict, 'build');
  assert.equal(classifyFiles(['yarn.lock', 'src/a.ts']).verdict, 'production');
  assert.equal(classifyFiles([]).verdict, 'other');
});

test('I7, E1: the commands hand the executor exact command lines and keep their own scope', () => {
  const direct = read('sai/commands/explore/direct-build-coordinator.md');
  assert.match(direct, /the exact command lines built from each group's command, its scoping idiom, and the group's tests[^.]*never a generic goal/);
  assert.match(direct, /the diff since `base_sha`/);
  assert.match(direct, /untracked and unstaged files included/);
  assert.doesNotMatch(direct, /run the project's full test suite|temporary detached `git worktree`/);
  assert.match(read('sai/commands/implement/coordinator.md'), /After the last step, this segment runs no test\./);
  assert.match(read('sai/commands/merge/coordinator.md'), /the tests related to the conflicted files/);
});

test('I1 I3 I6 I7 E1 E3 E5 E7: the policy groups the selection per package, runs one line per group, and bypasses a cache only at Close', () => {
  const policy = read('sai/policies/test-execution.md');
  assert.match(policy, /It prints `verdict`, `tests`, `groups`, and `reason`/);
  assert.match(policy, /`cache_bypass` names the option that skips a runner cache/);
  assert.match(policy, /Build one exact command line per group of the selection from that group's `command`, `scoping_idiom`, and `tests`, and run it from the group's `dir`/);
  assert.match(policy, /A group whose `scoping_idiom` is `null` runs no test in a step/);
  assert.match(policy, /No run bypasses a runner cache except the full-suite line of the final verification/);
  assert.match(policy, /after `--` when the command is an npm script \(`npm test -- --force`\)/);
  assert.match(read('sai/commands/build/coordinator.md'), /`@sai\/policies\/test-execution\.md` § Final verification/);
  assert.match(read('sai/commands/merge/coordinator.md'), /repeating `--command` once per group: it runs every line and fails when any line fails/);
});

test('I6: Direct Build records the dirty git state when it dispatches the implementer', () => {
  const direct = read('sai/commands/explore/direct-build-coordinator.md');
  const step1 = direct.slice(direct.indexOf('1. **Implement**'), direct.indexOf('2. **Functional fix loop**'));
  assert.match(step1, /Record the dirty git state before the dispatch: write `git status --porcelain` to `baseline-dirty\.txt` in the run directory/);
  assert.match(step1, /emit `record` \(`baseline`\)/);
});

test('E5, E6: Direct Build keeps its skipped-suite literal and treats an ambiguous command as an obstacle of its gate', () => {
  const direct = read('sai/commands/explore/direct-build-coordinator.md');
  assert.match(direct, /print exactly `> Suite gate: skipped — no test suite found`/);
  assert.match(direct, /`ambiguous`, or a runner that fails before running any test[^.]*an obstacle of `step-2b`/);
});

test('E15: GREEN closes on its step tests and selection, the RED test_command means one step\'s tests, and baseline means the dirty git state', () => {
  assert.doesNotMatch(read('sai/commands/implement/green-worker.md'), /earlier steps stay green/);
  assert.doesNotMatch(read('sai/commands/implement/steps/green-step.md'), /earlier steps stay green/);
  assert.match(read('sai/commands/implement/green-worker.md'), /passes together with the tests the coordinator selects for the files you changed/);
  assert.match(read('sai/commands/implement/worker-common.md'), /RED gives the exact command that runs only this step's tests/);
  assert.match(read('sai/commands/design/red-worker.md'), /`test_command` in your report names the command that runs only one step's tests/);
  assert.doesNotMatch(read('sai/commands/design/red-worker.md'), /runs every plan test of the change/);
  assert.doesNotMatch(read('sai/commands/implement/steps/red-step.md'), /command that runs every plan test of the change/);
});

test('E15: no two ADRs carry the same number', () => {
  const numbers = fs.readdirSync(path.join(root, 'docs/adr')).map((name) => /^(\d{4}[a-z]?)-/.exec(name)).filter(Boolean).map((match) => match[1]);
  const duplicates = numbers.filter((number, index) => numbers.indexOf(number) !== index);
  assert.deepEqual(duplicates, []);
  assert.ok(fs.existsSync(path.join(root, 'docs/adr/0232-lazy-failure-baseline-in-the-working-tree.md')));
  assert.match(read('docs/adr/0232-lazy-failure-baseline-in-the-working-tree.md'), /^# ADR 0232:/);
  assert.match(read('docs/adr/0000-INDEX.md'), /\[0232 — Find the failures the base already had lazily at Close, in the working tree\]\(\.\/0232-lazy-failure-baseline-in-the-working-tree\.md\)/);
});

test('I8: design drafts the Test Command from the shared resolver before tasks.md exists', () => {
  assert.match(read('sai/commands/design/steps/tasks.md'), /Take the draft from the shared resolver[\s\S]{0,400}`test-select\.js`[\s\S]{0,200}pass no `--change`/);
});

test('every select names the revision before its run\'s changes, so the graph of that revision gives the tests of a deleted file', () => {
  const policy = read('sai/policies/test-execution.md');
  assert.match(policy, /select --input-file <file> --base <sha> --cwd <project root>/);
  assert.match(policy, /never a worktree/);
  assert.match(policy, /`deleted-file` \(a deletion and no `--base`\)/);
  assert.match(read('sai/commands/implement/coordinator.md'), /select --input-file <file> --base HEAD/);
  assert.match(read('sai/commands/explore/direct-build-coordinator.md'), /run `select` as the policy says, with `--base <base_sha>`/);
  assert.match(read('sai/commands/merge/coordinator.md'), /Run `select` with `--base <pre-launch HEAD>`/);
});
