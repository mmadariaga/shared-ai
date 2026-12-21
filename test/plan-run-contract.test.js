'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { translate } = require('../bin/capabilities');
const { expandInstallManifest } = require('../bin/install-manifest');
const manifest = require('../sai/install-manifest.json');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, 'sai', 'commands', file), 'utf8');

test('Plan gates same-session segments, final proof, then the local commit and Close', () => {
  const plan = read('plan/coordinator.md');
  const design = read('design/coordinator.md');
  const stage = read('plan/stage.md');
  const spec = read('spec/coordinator.md');
  const ordered = (text, ...facts) => {
    let position = -1;
    for (const fact of facts) {
      const next = text.indexOf(fact, position + 1);
      assert.ok(next > position, `${fact} follows the preceding gate`);
      position = next;
    }
  };
  ordered(plan, '## Segments', '@sai/commands/spec/coordinator.md', 'after its Start step 4',
    '@sai/commands/design/coordinator.md', 'After both segments complete', '## Close');
  ordered(spec, 'Validate the document before any dispatch', 'Record the dirty baseline', 'bindings/spec-worker.md');
  ordered(design, 'Dispatch plan RED always', 'bindings/design-red-worker.md',
    '**Write-back.**', '**Integrated validation.**', '## Close');
  assert.match(design, /continuing plan RED/);
  ordered(stage, '**Checkpoint.**', '**Expert agent of the whole plan.**', '**Contrast and verify.**',
    '**Reconcile the verified set.**', '**Final commit.**');
  assert.match(stage, /Only objections get one expert response/);
  assert.match(stage, /up to three expert continuations/);
  assert.match(stage, /On revert.*verify again without reintroducing rejected changes/);
  assert.doesNotMatch(stage, /\bT2\b/);
});

test('closure-only RED proves the manifest without test write-back; spec defects require a separate decision', () => {
  const red = read('design/red-worker.md');
  const coordinator = read('design/coordinator.md');
  assert.match(red, /`plan_tests: \[\]`.*`file-manifest\.js verify`.*`test_command`/);
  assert.match(coordinator, /removal of the last test.*Skip test acceptance, scenario coverage and write-back/);
  assert.match(red, /`needs_input`.*`in-place` and `route`/);
  assert.match(coordinator, /`openspec-validate` successfully before resuming RED/);
});

for (const harness of ['claude', 'opencode']) {
  test(`the ${harness} projection carries Plan tooling and its worker contracts`, () => {
    const config = path.join(root, `.install-test-${harness}`);
    const destinationRoot = { config, root: config };
    for (const kind of ['commands', 'sai', 'skills', 'agents']) {
      destinationRoot[kind] = path.join(config, kind);
    }
    const projection = new Map(expandInstallManifest(manifest, { harness, repoRoot: root, destinationRoot })
      .map(entry => [path.relative(config, entry.destinationPath).split(path.sep).join('/'), entry]));
    for (const installed of [
      'sai/commands/plan/stage.md', 'sai/commands/plan/validation.md',
      'sai/tools/plan-git.js', 'sai/tools/plan-proof.js', 'sai/sai-state/plan-close.js',
    ]) assert.ok(projection.has(installed), `${harness}: ${installed}`);
    const worker = projection.get('agents/sai-expert-worker.md');
    assert.match(worker.sourceText ?? fs.readFileSync(worker.sourcePath, 'utf8'), /For Plan, run the supplied validation procedure/);

    const { profile } = translate(manifest.capabilities, 'plan-command', harness);
    assert.ok(profile.question);
    assert.ok(profile.shell.includes('*'));
  });
}
