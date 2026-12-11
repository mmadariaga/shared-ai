'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  loadInstallManifest,
  expandInstallManifest,
  expandRetirementManifest,
} = require('../bin/install-manifest.js');
const { MANAGED_WORKERS } = require('../bin/install-flow.js');

function makeRepo() {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-manifest-'));
  fs.mkdirSync(path.join(repoRoot, 'sai'), { recursive: true });
  fs.mkdirSync(path.join(repoRoot, 'commands', 'claude'), { recursive: true });
  fs.mkdirSync(path.join(repoRoot, 'commands', 'opencode'), { recursive: true });
  fs.writeFileSync(path.join(repoRoot, 'commands', 'claude', 'alpha.md'), 'alpha');
  fs.writeFileSync(path.join(repoRoot, 'commands', 'claude', 'zeta.md'), 'zeta');
  fs.writeFileSync(path.join(repoRoot, 'commands', 'opencode', 'foreign.md'), 'foreign');
  return repoRoot;
}

function rule(overrides = {}) {
  return {
    id: 'commands',
    source: 'commands/claude',
    destination: { class: 'root', path: 'claude/commands' },
    harnesses: ['claude', 'opencode'],
    strategy: 'copy',
    recursive: true,
    include: ['**/*.md'],
    exclude: [],
    ownership: 'managed',
    drift: 'content',
    ...overrides,
  };
}

const MANAGED_WORKER_PROJECTIONS = {
  'sai-2-design-worker': {
    claudeBinding: {
      id: 'claude-design-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/design-worker.md',
       destinationPath: 'orchestration/workers/bindings/design-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-design-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/design-worker.md',
       destinationPath: 'orchestration/workers/bindings/design-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-2-design-worker',
      sourcePath: 'agents/claude/sai-2-design-worker.md',
      destinationPath: 'sai-2-design-worker.md',
    },
  },
  'sai-4-review-worker': {
    claudeBinding: {
      id: 'claude-review-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/review-worker.md',
       destinationPath: 'orchestration/workers/bindings/review-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-review-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/review-worker.md',
       destinationPath: 'orchestration/workers/bindings/review-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-4-review-worker',
      sourcePath: 'agents/claude/sai-4-review-worker.md',
      destinationPath: 'sai-4-review-worker.md',
    },
  },
  'sai-5-security-worker': {
    claudeBinding: {
      id: 'claude-security-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/security-worker.md',
       destinationPath: 'orchestration/workers/bindings/security-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-security-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/security-worker.md',
       destinationPath: 'orchestration/workers/bindings/security-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-5-security-worker',
      sourcePath: 'agents/claude/sai-5-security-worker.md',
      destinationPath: 'sai-5-security-worker.md',
    },
  },
  'sai-6-performance-worker': {
    claudeBinding: {
      id: 'claude-performance-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/performance-worker.md',
       destinationPath: 'orchestration/workers/bindings/performance-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-performance-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/performance-worker.md',
       destinationPath: 'orchestration/workers/bindings/performance-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-6-performance-worker',
      sourcePath: 'agents/claude/sai-6-performance-worker.md',
      destinationPath: 'sai-6-performance-worker.md',
    },
  },
  'sai-7-accessibility-worker': {
    claudeBinding: {
      id: 'claude-accessibility-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/accessibility-worker.md',
       destinationPath: 'orchestration/workers/bindings/accessibility-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-accessibility-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/accessibility-worker.md',
       destinationPath: 'orchestration/workers/bindings/accessibility-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-7-accessibility-worker',
      sourcePath: 'agents/claude/sai-7-accessibility-worker.md',
      destinationPath: 'sai-7-accessibility-worker.md',
    },
  },
  'sai-1-spec-proposal-worker': {
    claudeBinding: {
      id: 'claude-spec-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/spec-worker.md',
       destinationPath: 'orchestration/workers/bindings/spec-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-spec-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/spec-worker.md',
       destinationPath: 'orchestration/workers/bindings/spec-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-1-spec-proposal-worker',
      sourcePath: 'agents/claude/sai-1-spec-proposal-worker.md',
      destinationPath: 'sai-1-spec-proposal-worker.md',
    },
  },
  'sai-commit-worker': {
    claudeBinding: {
      id: 'claude-commit-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/commit-worker.md',
       destinationPath: 'orchestration/workers/bindings/commit-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-commit-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/commit-worker.md',
       destinationPath: 'orchestration/workers/bindings/commit-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-commit-worker',
      sourcePath: 'agents/claude/sai-commit-worker.md',
      destinationPath: 'sai-commit-worker.md',
    },
  },
  'sai-archive-worker': {
    claudeBinding: {
      id: 'claude-archive-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/archive-worker.md',
       destinationPath: 'orchestration/workers/bindings/archive-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-archive-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/archive-worker.md',
       destinationPath: 'orchestration/workers/bindings/archive-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-archive-worker',
      sourcePath: 'agents/claude/sai-archive-worker.md',
      destinationPath: 'sai-archive-worker.md',
    },
  },
  'sai-backfill-worker': {
    claudeBinding: {
      id: 'claude-backfill-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/backfill-worker.md',
       destinationPath: 'orchestration/workers/bindings/backfill-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-backfill-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/backfill-worker.md',
        destinationPath: 'orchestration/workers/bindings/backfill-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-backfill-worker',
      sourcePath: 'agents/claude/sai-backfill-worker.md',
      destinationPath: 'sai-backfill-worker.md',
    },
  },
  'sai-merge-worker': {
    claudeBinding: {
      id: 'claude-merge-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/merge-worker.md',
       destinationPath: 'orchestration/workers/bindings/merge-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-merge-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/merge-worker.md',
        destinationPath: 'orchestration/workers/bindings/merge-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-merge-worker',
      sourcePath: 'agents/claude/sai-merge-worker.md',
      destinationPath: 'sai-merge-worker.md',
    },
  },


  'sai-3-red-worker': {
    claudeBinding: {
      id: 'claude-red-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/red-worker.md',
       destinationPath: 'orchestration/workers/bindings/red-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-red-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/red-worker.md',
       destinationPath: 'orchestration/workers/bindings/red-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-3-red-worker',
      sourcePath: 'agents/claude/sai-3-red-worker.md',
      destinationPath: 'sai-3-red-worker.md',
    },
  },
  'sai-3-green-worker': {
    claudeBinding: {
      id: 'claude-green-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/green-worker.md',
       destinationPath: 'orchestration/workers/bindings/green-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-green-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/green-worker.md',
       destinationPath: 'orchestration/workers/bindings/green-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-3-green-worker',
      sourcePath: 'agents/claude/sai-3-green-worker.md',
      destinationPath: 'sai-3-green-worker.md',
    },
  },
  'sai-direct-build-worker': {
    claudeBinding: {
      id: 'claude-direct-build-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/direct-build-worker.md',
       destinationPath: 'orchestration/workers/bindings/direct-build-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-direct-build-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/direct-build-worker.md',
       destinationPath: 'orchestration/workers/bindings/direct-build-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-direct-build-worker',
      sourcePath: 'agents/claude/sai-direct-build-worker.md',
      destinationPath: 'sai-direct-build-worker.md',
    },
  },
  'sai-2-red-worker': {
    claudeBinding: {
      id: 'claude-design-red-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/design-red-worker.md',
       destinationPath: 'orchestration/workers/bindings/design-red-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-design-red-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/design-red-worker.md',
       destinationPath: 'orchestration/workers/bindings/design-red-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-2-red-worker',
      sourcePath: 'agents/claude/sai-2-red-worker.md',
      destinationPath: 'sai-2-red-worker.md',
    },
  },
  'sai-adversarial-expert-review-worker': {
    claudeBinding: {
      id: 'claude-adversarial-expert-review-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/adversarial-expert-review-worker.md',
       destinationPath: 'orchestration/workers/bindings/adversarial-expert-review-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-adversarial-expert-review-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/adversarial-expert-review-worker.md',
       destinationPath: 'orchestration/workers/bindings/adversarial-expert-review-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-adversarial-expert-review-worker',
      sourcePath: 'agents/claude/sai-adversarial-expert-review-worker.md',
      destinationPath: 'sai-adversarial-expert-review-worker.md',
    },
  },
  'sai-plan-coordinator': {
    claudeBinding: {
      id: 'claude-plan-coordinator-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/claude/plan-coordinator-worker.md',
       destinationPath: 'orchestration/workers/bindings/plan-coordinator-worker.md',
    },
    opencodeBinding: {
      id: 'opencode-plan-coordinator-worker-binding',
      sourcePath: 'sai/orchestration/workers/bindings/opencode/plan-coordinator-worker.md',
       destinationPath: 'orchestration/workers/bindings/plan-coordinator-worker.md',
    },
    claudeAgent: {
      id: 'claude-sai-plan-coordinator',
      sourcePath: 'agents/claude/sai-plan-coordinator.md',
      destinationPath: 'sai-plan-coordinator.md',
    },
  },
};

function workerDestinationRoots(prefix) {
  return {
    commands: path.join(prefix, 'commands'),
    sai: path.join(prefix, 'sai'),
    skills: path.join(prefix, 'skills'),
    agents: path.join(prefix, 'agents'),
    config: path.join(prefix, 'config'),
    root: path.join(prefix, 'config'),
  };
}

function normalizeWorkerProjection(projection, repoRoot, destinationRoot) {
  const destinationRootEntry = Object.entries(destinationRoot).find(([, root]) => {
    const relative = path.relative(root, projection.destinationPath);
    return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
  });
  assert.ok(destinationRootEntry, `destination root should contain ${projection.destinationPath}`);
  return {
    id: projection.id,
    harness: projection.harness,
    destinationPath: path.relative(destinationRootEntry[1], projection.destinationPath).split(path.sep).join('/'),
    strategy: projection.strategy,
    ownership: projection.ownership,
    drift: projection.drift,
  };
}

function expectedWorkerProjection(record, harness, metadata) {
  return {
    id: record.id,
    harness,
    destinationPath: record.destinationPath,
    strategy: metadata.strategy,
    ownership: metadata.ownership,
    drift: 'content',
  };
}

function relSource(projection, repoRoot) {
  return path.relative(repoRoot, projection.sourcePath).split(path.sep).join('/');
}

function isRetiredPerPhaseSource(source, harness) {
  if (source.startsWith(`sai/orchestration/workers/bindings/${harness}/`)) return true;
  return new RegExp(`^agents/${harness}/sai-\\d-.*-worker\\.md$`).test(source);
}

function workerDestinationClass(id) {
  if (id.endsWith('-worker') || id.endsWith('-coordinator')) return 'agents';
  return 'sai';
}

function compareWorkerProjections(left, right, destinationRoot) {
  const leftPath = path.join(destinationRoot[workerDestinationClass(left.id)], left.destinationPath);
  const rightPath = path.join(destinationRoot[workerDestinationClass(right.id)], right.destinationPath);
  return leftPath.localeCompare(rightPath) || left.id.localeCompare(right.id);
}

test('managed worker registry has complete Claude and opencode manifest projections', () => {
  const repoRoot = path.join(__dirname, '..');
  const manifest = loadInstallManifest(repoRoot);
  const destinationRoot = workerDestinationRoots(path.join(os.tmpdir(), 'sai-worker-projections'));
  const expectedByHarness = {
    claude: Object.values(MANAGED_WORKER_PROJECTIONS).flatMap(worker => [
      expectedWorkerProjection(worker.claudeBinding, 'claude', { strategy: 'copy', ownership: 'managed' }),
      expectedWorkerProjection(worker.claudeAgent, 'claude', { strategy: 'tunable-seed', ownership: 'managed' }),
    ]),
    opencode: Object.values(MANAGED_WORKER_PROJECTIONS).flatMap(worker => [
      expectedWorkerProjection(worker.opencodeBinding, 'opencode', { strategy: 'copy', ownership: 'managed' }),
    ]),
  };
  for (const expected of Object.values(expectedByHarness)) {
    expected.sort((left, right) => compareWorkerProjections(left, right, destinationRoot));
  }

  assert.deepEqual(Object.keys(MANAGED_WORKERS), Object.keys(MANAGED_WORKER_PROJECTIONS));
  assert.equal(Object.hasOwn(MANAGED_WORKERS['sai-1-spec-proposal-worker'], 'opencode'), false,
    'spec opencode compatibility assets must not imply managed-agent registration metadata');

  for (const [harness, expected] of Object.entries(expectedByHarness)) {
    const first = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot });
    const second = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot });
    const actual = first.map(projection => normalizeWorkerProjection(projection, repoRoot, destinationRoot))
      .filter(projection => expected.some(record => record.id === projection.id));
    const actualSecond = second.map(projection => normalizeWorkerProjection(projection, repoRoot, destinationRoot))
      .filter(projection => expected.some(record => record.id === projection.id));

    assert.deepEqual(actual, expected, `${harness} worker projections should match complete records`);
    assert.deepEqual(actual, actualSecond, `${harness} worker expansion should be deterministic`);
    assert.deepEqual(actual, [...actual].sort((left, right) =>
      compareWorkerProjections(left, right, destinationRoot)));
    assert.equal(new Set(actual.map(projection => projection.destinationPath)).size, actual.length,
      `${harness} worker destinations should be unique`);
    assert.ok(actual.filter(projection => projection.id.endsWith('-worker-binding'))
      .every(projection => !projection.destinationPath.includes(`${path.sep}claude${path.sep}`) &&
        !projection.destinationPath.includes(`${path.sep}opencode${path.sep}`)),
    `${harness} active worker bindings should use neutral destinations`);

    for (const workerName of Object.keys(MANAGED_WORKERS)) {
      const workerRecords = actual.filter(record =>
        MANAGED_WORKER_PROJECTIONS[workerName][`${harness === 'claude' ? 'claude' : 'opencode'}Binding`].id === record.id ||
         (harness === 'claude' && MANAGED_WORKER_PROJECTIONS[workerName].claudeAgent.id === record.id)
      );
      assert.equal(workerRecords.length, harness === 'claude' ? 2 : 1,
        `${harness} should project the expected number of records for ${workerName}`);
    }

    const workerProjections = first.filter(projection =>
      expected.some(record => record.id === projection.id));
    for (const projection of workerProjections) {
      assert.equal(isRetiredPerPhaseSource(relSource(projection, repoRoot), harness), false,
        `${harness} worker projection must not source from a retired per-phase tree: ${relSource(projection, repoRoot)}`);
    }
  }

  const workerSources = new Set(Object.values(MANAGED_WORKER_PROJECTIONS).flatMap(worker => [
    worker.claudeBinding.sourcePath,
    worker.opencodeBinding.sourcePath,
     worker.claudeAgent.sourcePath,
  ]));
});

test('Step 6 security worker exposes matrix binding and worker projections', () => {
  const repoRoot = path.join(__dirname, '..');
  const manifest = loadInstallManifest(repoRoot);
  const destinationRoot = workerDestinationRoots(path.join(os.tmpdir(), 'sai-security-worker-projections'));
  const expected = [
     ['claude', 'claude-security-worker-binding', 'orchestration/workers/bindings/security-worker.md'],
     ['opencode', 'opencode-security-worker-binding', 'orchestration/workers/bindings/security-worker.md'],
     ['claude', 'claude-sai-5-security-worker', 'sai-5-security-worker.md'],
  ];

  for (const [harness, expectedId, expectedDestination] of expected) {
    const projection = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot })
      .find(candidate => candidate.id === expectedId);
    assert.ok(projection, `${harness} should project ${expectedId}`);
    const relative = projection.destinationPath.includes(`${path.sep}agents${path.sep}`)
      ? path.relative(destinationRoot.agents, projection.destinationPath)
      : path.relative(destinationRoot.sai, projection.destinationPath);
    assert.equal(relative.split(path.sep).join('/'), expectedDestination,
      `${expectedId} should land at ${expectedDestination}`);
    assert.equal(isRetiredPerPhaseSource(relSource(projection, repoRoot), harness), false,
      `${expectedId} must not source from a retired per-harness tree`);
  }

});

test('security worker fixture preserves the owned Claude agent contract', () => {
  assert.deepEqual(MANAGED_WORKER_PROJECTIONS['sai-5-security-worker'].claudeAgent, {
    id: 'claude-sai-5-security-worker',
    sourcePath: 'agents/claude/sai-5-security-worker.md',
    destinationPath: 'sai-5-security-worker.md',
  });
});

test('loadInstallManifest reads the versioned manifest shape', () => {
  const repoRoot = makeRepo();
  try {
    fs.writeFileSync(
      path.join(repoRoot, 'sai', 'install-manifest.json'),
      '{"version": 1, "projections": [], "retirements": []}'
    );
    const manifest = loadInstallManifest(repoRoot);
    assert.deepEqual(manifest, { version: 1, projections: [], retirements: [] });
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});

test('canonical manifest projects policies recursively to all harnesses', () => {
  const manifest = loadInstallManifest(path.join(__dirname, '..'));
  const policyRule = manifest.projections.find(projection => projection.id === 'sai-policies');
  assert.deepEqual(policyRule, {
    id: 'sai-policies',
    source: 'sai/policies',
    destination: { class: 'sai', path: 'policies' },
    harnesses: ['claude', 'opencode'],
    strategy: 'copy',
    recursive: true,
    include: ['**/*.md'],
    ownership: 'managed',
    drift: 'content',
  });
  assert.equal(manifest.projections.filter(projection => projection.source === 'sai/policies').length, 1);
});

test('canonical manifest has no active compatibility ADR-template projection', () => {
  const manifest = loadInstallManifest(path.join(__dirname, '..'));
  const compatibility = manifest.projections
    .filter(projection => projection.source.startsWith('sai/compat/'))
    .map(projection => ({
      source: projection.source,
      destination: projection.destination,
      harnesses: projection.harnesses,
      recursive: projection.recursive,
      overrides: projection.overrides,
    }));
  assert.deepEqual(compatibility, []);
  assert.equal(
    manifest.projections.some(projection => projection.source === 'sai/compat/_templates/adr-index.md'),
    false
  );
});

test('canonical manifest projects implement assets to neutral matrix destinations', () => {
  const repoRoot = path.join(__dirname, '..');
  const manifest = loadInstallManifest(repoRoot);
  const destinationRoot = {
    commands: path.join(os.tmpdir(), 'sai-matrix-commands'),
    sai: path.join(os.tmpdir(), 'sai-matrix-sai'),
    skills: path.join(os.tmpdir(), 'sai-matrix-skills'),
    agents: path.join(os.tmpdir(), 'sai-matrix-agents'),
    config: path.join(os.tmpdir(), 'sai-matrix-config'),
    root: path.join(os.tmpdir(), 'sai-matrix-config'),
  };
  const retiredImplementationSources = [
    'sai/orchestration/workers/bindings/claude/implementation-worker.md',
    'sai/orchestration/workers/bindings/opencode/implementation-worker.md',
    'agents/claude/sai-3-implementation-worker.md',
    'agents/opencode/sai-3-implementation-worker.md',
    'sai/commands/implement/worker.md',
  ];

  for (const harness of ['claude', 'opencode']) {
    const projections = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot });
    const sourceSet = new Set(projections.map(projection => path.relative(repoRoot, projection.sourcePath).split(path.sep).join('/')));
    const destinations = projections.map(projection => projection.destinationPath);

    assert.equal(new Set(destinations).size, destinations.length, `${harness} destinations should be unique`);
    assert.deepEqual(destinations, [...destinations].sort((a, b) => a.localeCompare(b)), `${harness} destinations should be ordered`);
    for (const source of [
      'sai/commands/implement/coordinator.md',
      'sai/commands/implement/red-worker.md',
      'sai/commands/implement/green-worker.md',
      'sai/commands/implement/worker-common.md',
    ]) {
      assert.ok(sourceSet.has(source), `${harness} should include ${source}`);
    }
    for (const stem of ['red', 'green']) {
      const binding = projections.find(projection =>
        projection.destinationPath.endsWith(path.join('orchestration', 'workers', 'bindings', `${stem}-worker.md`)));
      assert.ok(binding, `${harness} should project the neutral matrix ${stem} binding`);
      assert.equal(binding.harness, harness, `${harness} ${stem} binding should be harness-scoped`);
      assert.equal(isRetiredPerPhaseSource(relSource(binding, repoRoot), harness), false,
        `${harness} ${stem} binding must not source from a retired per-harness tree`);
    }
    if (harness === 'claude') {
      const agent = projections.find(projection =>
        projection.destinationPath.endsWith(path.join('agents', 'sai-3-red-worker.md')));
      assert.ok(agent, 'claude should project the RED worker agent');
      assert.equal(isRetiredPerPhaseSource(relSource(agent, repoRoot), harness), false,
        'claude RED agent must not source from a retired per-harness agent tree');
    }
    for (const retiredSource of retiredImplementationSources) {
      assert.equal(sourceSet.has(retiredSource), false,
        `${harness} must not source from the retired per-harness tree ${retiredSource}`);
    }
  }
});

test('canonical manifest projects routed spec assets only to Claude Code and opencode', () => {
  const repoRoot = path.join(__dirname, '..');
  const manifest = loadInstallManifest(repoRoot);
  const expectedSources = {
    claude: ['sai/commands/spec/worker.md'],
    opencode: ['sai/commands/spec/worker.md'],
  };
  const destinationRoot = {
    commands: path.join(os.tmpdir(), 'sai-spec-commands'),
    sai: path.join(os.tmpdir(), 'sai-spec-sai'),
    skills: path.join(os.tmpdir(), 'sai-spec-skills'),
    agents: path.join(os.tmpdir(), 'sai-spec-agents'),
    config: path.join(os.tmpdir(), 'sai-spec-config'),
    root: path.join(os.tmpdir(), 'sai-spec-config'),
  };
  for (const [harness, requiredSources] of Object.entries(expectedSources)) {
    const projections = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot });
    const sources = new Set(projections.map(projection => path.relative(repoRoot, projection.sourcePath).split(path.sep).join('/')));
    for (const source of requiredSources) assert.ok(sources.has(source), `${harness} should project ${source}`);
    const binding = projections.find(projection =>
      projection.destinationPath.endsWith(path.join('orchestration', 'workers', 'bindings', 'spec-worker.md')));
    assert.ok(binding, `${harness} should project the neutral spec binding destination`);
    assert.equal(isRetiredPerPhaseSource(relSource(binding, repoRoot), harness), false,
      `${harness} spec binding must not source from a retired per-harness tree`);
    if (harness === 'claude') {
      const agent = projections.find(projection =>
        projection.destinationPath.endsWith(path.join('agents', 'sai-1-spec-proposal-worker.md')));
      assert.ok(agent, 'claude should project the spec proposal worker agent destination');
      assert.equal(isRetiredPerPhaseSource(relSource(agent, repoRoot), harness), false,
        'claude spec agent must not source from a retired per-harness agent tree');
      assert.equal(sources.has('sai/orchestration/workers/bindings/opencode/spec-worker.md'), false);
    } else {
      assert.equal(sources.has('sai/orchestration/workers/bindings/claude/spec-worker.md'), false);
      assert.equal(sources.has('agents/claude/sai-1-spec-proposal-worker.md'), false);
    }
  }
});

test('Installer projects every routed review surface', () => {
  const repoRoot = path.join(__dirname, '..');
  const manifest = loadInstallManifest(repoRoot);
  const destinationRoot = {
    commands: path.join(os.tmpdir(), 'sai-review-commands'),
    sai: path.join(os.tmpdir(), 'sai-review-sai'),
    skills: path.join(os.tmpdir(), 'sai-review-skills'),
    agents: path.join(os.tmpdir(), 'sai-review-agents'),
    config: path.join(os.tmpdir(), 'sai-review-config'),
    root: path.join(os.tmpdir(), 'sai-review-config'),
  };
  const expected = [
     ['claude', path.join('orchestration', 'workers', 'bindings', 'review-worker.md')],
     ['opencode', path.join('orchestration', 'workers', 'bindings', 'review-worker.md')],
     ['claude', path.join('agents', 'sai-4-review-worker.md')],
  ];

  for (const harness of ['claude', 'opencode']) {
    const first = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot });
    const second = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot });
    const normalize = projections => projections.map(projection => ({
      source: path.relative(repoRoot, projection.sourcePath).split(path.sep).join('/'),
      destination: projection.destinationPath,
    }));
    assert.deepEqual(normalize(first), normalize(second), `${harness} review expansion should be deterministic`);

    for (const [expectedHarness, destinationSuffix] of expected.filter(item => item[0] === harness)) {
      const projection = first.find(item => item.destinationPath.endsWith(destinationSuffix));
      assert.ok(projection, `${expectedHarness} should project a matrix review destination ${destinationSuffix}`);
      assert.equal(isRetiredPerPhaseSource(relSource(projection, repoRoot), harness), false,
        `${expectedHarness} review destination ${destinationSuffix} must not source from a retired per-harness tree`);
    }
  }

});

test('Installer projects deterministic routed performance surfaces with ownership metadata', () => {
  const repoRoot = path.join(__dirname, '..');
  const manifest = loadInstallManifest(repoRoot);
  const destinationRoot = workerDestinationRoots(path.join(os.tmpdir(), 'sai-performance-worker-projections'));
  const expected = {
    'sai/commands/performance/worker.md': {
      harnesses: ['claude', 'opencode'],
      destination: 'commands/performance/worker.md',
      strategy: 'copy',
      ownership: 'managed',
    },
  };
  const matrixDestinations = [
    ['claude', 'orchestration/workers/bindings/performance-worker.md', 'copy', 'managed'],
    ['opencode', 'orchestration/workers/bindings/performance-worker.md', 'copy', 'managed'],
    ['claude', 'sai-6-performance-worker.md', 'tunable-seed', 'managed'],
  ];

  for (const harness of ['claude', 'opencode']) {
    const normalize = projections => projections.map(projection => ({
      source: path.relative(repoRoot, projection.sourcePath).split(path.sep).join('/'),
      destination: path.relative(
        destinationRoot[projection.sourcePath.includes(`${path.sep}agents${path.sep}`) ? 'agents' :
          projection.sourcePath.includes(`${path.sep}skills${path.sep}`) ? 'skills' : 'sai'],
        projection.destinationPath
      ).split(path.sep).join('/'),
      strategy: projection.strategy,
      ownership: projection.ownership,
      drift: projection.drift,
    }));
    const first = normalize(expandInstallManifest(manifest, { harness, repoRoot, destinationRoot }));
    const second = normalize(expandInstallManifest(manifest, { harness, repoRoot, destinationRoot }));
    assert.deepEqual(first, second, `${harness} performance expansion should be deterministic`);

    for (const [source, contract] of Object.entries(expected)) {
      if (!contract.harnesses.includes(harness)) continue;
      const projection = first.find(candidate => candidate.source === source);
      assert.ok(projection, `${harness} should project ${source}`);
      assert.equal(projection.destination, contract.destination, `${source} destination should be stable`);
      assert.equal(projection.strategy, contract.strategy, `${source} strategy should be stable`);
      assert.equal(projection.ownership, contract.ownership, `${source} ownership should be stable`);
      assert.equal(projection.drift, 'content', `${source} drift should be content`);
    }

    const projections = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot });
    for (const [expectedHarness, destinationSuffix, strategy, ownership] of matrixDestinations.filter(item => item[0] === harness)) {
      const projection = projections.find(candidate =>
        path.relative(destinationRoot.agents, candidate.destinationPath).split(path.sep).join('/') === destinationSuffix ||
        path.relative(destinationRoot.sai, candidate.destinationPath).split(path.sep).join('/') === destinationSuffix);
      assert.ok(projection, `${expectedHarness} should project matrix performance destination ${destinationSuffix}`);
      assert.equal(projection.strategy, strategy, `${expectedHarness} ${destinationSuffix} strategy should be stable`);
      assert.equal(projection.ownership, ownership, `${expectedHarness} ${destinationSuffix} ownership should be stable`);
      assert.equal(isRetiredPerPhaseSource(relSource(projection, repoRoot), harness), false,
        `${expectedHarness} ${destinationSuffix} must not source from a retired per-harness tree`);
    }
  }

});

test('Routed review bindings remain harness-specific', () => {
  const repoRoot = path.join(__dirname, '..');
  const manifest = loadInstallManifest(repoRoot);
  const destinationRoot = workerDestinationRoots(path.join(os.tmpdir(), 'sai-routed-review-matrix'));
  for (const harness of ['claude', 'opencode']) {
    const projections = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot });
    const binding = projections.find(projection =>
      path.relative(destinationRoot.sai, projection.destinationPath)
        .split(path.sep).join('/') === ['orchestration', 'workers', 'bindings', 'review-worker.md'].join('/'));
    assert.ok(binding, `${harness} should project the matrix review binding at its neutral destination`);
    assert.equal(binding.harness, harness, `${harness} review binding should be harness-scoped`);
    assert.equal(isRetiredPerPhaseSource(relSource(binding, repoRoot), harness), false,
      `${harness} review binding must not source from a retired per-harness tree`);
    const agent = projections.find(projection =>
      path.relative(destinationRoot.agents, projection.destinationPath)
        .split(path.sep).join('/') === 'sai-4-review-worker.md');
    assert.ok(agent, `${harness} should project the matrix review worker agent`);
    assert.equal(isRetiredPerPhaseSource(relSource(agent, repoRoot), harness), false,
      `${harness} review agent must not source from a retired per-harness tree`);
  }
});

test('compatibility and policy projections resolve for every supported harness', () => {
  const manifest = loadInstallManifest(path.join(__dirname, '..'));
  const destinationRoot = {
    commands: path.join(os.tmpdir(), 'sai-projection-commands'),
    sai: path.join(os.tmpdir(), 'sai-projection-sai'),
    skills: path.join(os.tmpdir(), 'sai-projection-skills'),
    agents: path.join(os.tmpdir(), 'sai-projection-agents'),
    config: path.join(os.tmpdir(), 'sai-projection-config'),
    root: path.join(os.tmpdir(), 'sai-projection-config'),
  };
  for (const harness of ['claude', 'opencode']) {
    const projections = expandInstallManifest(manifest, {
      harness,
      repoRoot: path.join(__dirname, '..'),
      destinationRoot,
    });
     assert.ok(projections.some(p => p.destinationPath.endsWith(path.join('adr-index.template.md'))));
     assert.ok(projections.some(p => path.relative(path.join(__dirname, '..'), p.sourcePath).split(path.sep).join('/') === 'sai/commands/implement/adr-index.template.md'));
     assert.equal(projections.some(p => p.destinationPath.endsWith(path.join('compat', '_templates', 'adr-index.md'))), false);
    assert.ok(projections.some(p => p.destinationPath.endsWith(path.join('policies', 'glossary-format.md'))));
    assert.ok(projections.some(p => p.destinationPath.endsWith(path.join('policies', 'remember.md'))));
    assert.ok(projections.some(p => p.destinationPath.endsWith(path.join('policies', 'sai-learnings-format.md'))));
     assert.equal(projections.some(p => p.destinationPath.endsWith(path.join('compat', 'implement-invocation.md'))), false);
     assert.equal(projections.some(p => p.destinationPath.endsWith(path.join('compat', 'sai-2-design-core.md'))), false);
     assert.equal(projections.some(p => p.destinationPath.endsWith(path.join('compat', 'sai-3-implementation-core.md'))), false);
  }
});

test('the same manifest expansion provides one ordered inventory for all consumers', () => {
  const repoRoot = makeRepo();
  try {
    const manifest = { version: 1, projections: [rule()], retirements: [] };
     const options = { harness: 'claude', repoRoot, destinationRoot: { root: '' } };
    const installer = expandInstallManifest(manifest, options);
    const doctor = expandInstallManifest(manifest, options);
    const uninstall = expandInstallManifest(manifest, options);
    assert.deepEqual(installer.map(p => p.destinationPath), [
      path.resolve('', 'claude/commands', 'alpha.md'),
      path.resolve('', 'claude/commands', 'zeta.md'),
    ]);
    assert.deepEqual(doctor, installer);
    assert.deepEqual(uninstall, installer);
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});

test('recursive candidates are normalized, sorted, and filtered include-before-exclude', () => {
  const repoRoot = makeRepo();
  try {
      const manifest = {
        version: 1,
        projections: [rule({ include: ['**/alpha.md', '**/zeta.md'], exclude: ['**/zeta.md'] })],
        retirements: [],
    };
    const projections = expandInstallManifest(manifest, { harness: 'claude', repoRoot, destinationRoot: { root: '/dest' } });
    assert.deepEqual(projections.map(p => p.destinationPath), [
      path.resolve('/dest', 'claude/commands', 'alpha.md'),
    ]);
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});

test('explicit rules replace recursive candidates only when declared as overrides', () => {
  const repoRoot = makeRepo();
  try {
      const manifest = {
        version: 1,
        projections: [
          rule({ id: 'recursive' }),
          rule({ id: 'explicit', source: 'commands/claude/alpha.md', destination: { class: 'root', path: 'claude/commands/alpha.md' }, recursive: false, overrides: 'recursive' }),
        ],
        retirements: [],
    };
     const projections = expandInstallManifest(manifest, { harness: 'claude', repoRoot, destinationRoot: { root: '' } });
    assert.equal(projections.filter(p => p.destinationPath.endsWith('alpha.md')).length, 1);
      assert.throws(() => expandInstallManifest({ version: 1, projections: [rule(), rule({ id: 'duplicate' })], retirements: [] }, { harness: 'claude', repoRoot, destinationRoot: { root: '' } }), /duplicate/i);
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});

test('the graph is sorted by normalized destination and rule id without foreign harness bindings', () => {
  const repoRoot = makeRepo();
   const manifest = {
    version: 1,
    projections: [
       rule({ id: 'z-rule', destination: { class: 'root', path: 'z/claude' }, recursive: false, source: 'commands/claude/zeta.md' }),
       rule({ id: 'a-rule', destination: { class: 'root', path: 'a/claude' }, recursive: false, source: 'commands/claude/alpha.md' }),
      rule({ id: 'copilot-only', harnesses: ['copilot'], recursive: false, source: 'commands/copilot/foreign.md', destination: { class: 'root', path: 'copilot/foreign.md' } }),
    ],
    retirements: [],
  };
  try {
      const projections = expandInstallManifest(manifest, { harness: 'claude', repoRoot, destinationRoot: { root: '' } });
    assert.deepEqual(projections.map(p => p.destinationPath), [
      path.resolve('', 'a/claude'),
      path.resolve('', 'z/claude'),
    ]);
    assert.ok(projections.every(p => p.harness === 'claude'));
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});

test('all supported strategies produce generic projection metadata and safeguards', () => {
  const repoRoot = makeRepo();
  try {
    const strategies = ['copy', 'tunable-seed', 'merge-jsonc', 'forwarding-manifest'];
    const manifest = {
      version: 1,
      projections: strategies.map((strategy, index) => rule({
        id: `strategy-${index}`,
       source: 'commands/claude/alpha.md',
         destination: { class: 'root', path: `strategy-${index}/claude.md` },
        recursive: false,
        strategy,
        ownership: index === 1 ? 'owned' : 'managed',
         drift: index === 2 ? 'content' : 'missing',
      })),
      retirements: [],
    };
      const projections = expandInstallManifest(manifest, { harness: 'claude', repoRoot, destinationRoot: { root: '' } });
    assert.deepEqual(projections.map(p => p.strategy), strategies);
    assert.ok(projections.every(p => p.ownership && p.drift));
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});

test('expanded projections expose missing, unexpected nested, and content drift audit targets', () => {
  const repoRoot = makeRepo();
  try {
    const manifest = { version: 1, projections: [rule({ drift: 'content' })], retirements: [] };
     const projections = expandInstallManifest(manifest, { harness: 'claude', repoRoot, destinationRoot: { root: path.join(repoRoot, 'installed') } });
    assert.ok(projections.every(p => 'sourcePath' in p && 'destinationPath' in p && 'ownership' in p && 'drift' in p));
    assert.ok(projections.some(p => p.drift === 'content'));
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});

test('retirement validation rejects malformed records, duplicate ids or destinations, and invalid hashes', () => {
  const repoRoot = makeRepo();
  try {
    const base = {
      version: 1,
      projections: [],
      retirements: [{
        id: 'retired',
        destination: { class: 'sai', path: 'old.md' },
        harnesses: ['claude', 'opencode'],
        managedHashes: ['a'.repeat(64)],
      }],
    };
    const cases = [
      [{ ...base, retirements: undefined }, /retirements array/],
      [{ ...base, projections: [rule({ id: 'retired' })] }, /duplicate retirement id/],
      [{ ...base, retirements: [{ ...base.retirements[0], destination: { class: 'root', path: 'old.md' } }] }, /destination/],
      [{ ...base, retirements: [{ ...base.retirements[0], harnesses: ['unknown'] }] }, /invalid harnesses/],
      [{ ...base, retirements: [{ ...base.retirements[0], managedHashes: ['A'.repeat(64)] }] }, /lowercase SHA-256/],
      [{ ...base, retirements: [{ ...base.retirements[0], managedHashes: ['a'.repeat(63)] }] }, /lowercase SHA-256/],
      [{ ...base, retirements: [{ ...base.retirements[0], managedHashes: ['a'.repeat(64), 'a'.repeat(64)] }] }, /duplicate managedHashes/],
      [{ ...base, retirements: [base.retirements[0], { ...base.retirements[0] }] }, /duplicate retirement id/],
      [{ ...base, retirements: [base.retirements[0], { ...base.retirements[0], id: 'other' }] }, /Duplicate retirement destination/],
    ];
    for (const [manifest, pattern] of cases) {
      assert.throws(() => expandRetirementManifest(manifest, {
        harness: 'claude',
        repoRoot,
         destinationRoot: { sai: '/dest', skills: '/skills' },
      }), pattern);
    }
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});

test('retirement expansion resolves sai and skills destination classes independently', () => {
  const repoRoot = makeRepo();
  try {
    const manifest = {
      version: 1,
      projections: [],
      retirements: [
        { id: 'retired-sai', destination: { class: 'sai', path: 'old/sai.md' }, harnesses: ['claude'], managedHashes: ['a'.repeat(64)] },
        { id: 'retired-skills', destination: { class: 'skills', path: 'old/skill.md' }, harnesses: ['claude'], managedHashes: ['b'.repeat(64)] },
      ],
    };
    let expanded;
    assert.doesNotThrow(() => {
      expanded = expandRetirementManifest(manifest, {
        harness: 'claude',
        repoRoot,
        destinationRoot: { sai: '/sai-root', skills: '/skills-root' },
      });
    });
    if (!expanded) return;
    assert.deepEqual(expanded.map(record => record.destinationPath), [
      path.resolve('/sai-root', 'old/sai.md'),
      path.resolve('/skills-root', 'old/skill.md'),
    ]);
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});

test('folded instruction templates project to their co-located and root destinations for every harness', () => {
  const repoRoot = path.join(__dirname, '..');
  const manifest = loadInstallManifest(repoRoot);
  const destinationRoot = {
    commands: path.join(os.tmpdir(), 'sai-templates-commands'),
    sai: path.join(os.tmpdir(), 'sai-templates-sai'),
    skills: path.join(os.tmpdir(), 'sai-templates-skills'),
    agents: path.join(os.tmpdir(), 'sai-templates-agents'),
    config: path.join(os.tmpdir(), 'sai-templates-config'),
    root: path.join(os.tmpdir(), 'sai-templates-config'),
  };
  const templateMap = [
    { source: 'sai/commands/accessibility/accessibility-report.template.md', destination: 'commands/accessibility/accessibility-report.template.md' },
    { source: 'sai/commands/performance/performance-report.template.md', destination: 'commands/performance/performance-report.template.md' },
    { source: 'sai/commands/review/review-report.template.md', destination: 'commands/review/review-report.template.md' },
    { source: 'sai/commands/security/security-report.template.md', destination: 'commands/security/security-report.template.md' },
    { source: 'sai/commands/implement/adr-index.template.md', destination: 'commands/implement/adr-index.template.md' },
    { source: 'sai/commands/implement/ddr-index.template.md', destination: 'commands/implement/ddr-index.template.md' },
  ];
  let projectedCount = 0;
  for (const harness of ['claude', 'opencode']) {
    const projections = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot });
    const sourceSet = new Set(projections.map(projection =>
      path.relative(repoRoot, projection.sourcePath).split(path.sep).join('/')));
    assert.equal(sourceSet.has('sai/instructions/change-overview.md'), false,
      `${harness} must not source an active projection from sai/instructions/`);
    assert.equal(projections.some(projection =>
      path.relative(destinationRoot.sai, projection.destinationPath).split(path.sep).join('/').startsWith('instructions/')), false,
      `${harness} must not land an active projection at an instructions/ destination`);
    for (const { source, destination } of templateMap) {
      const projection = projections.find(
        p => path.relative(repoRoot, p.sourcePath).split(path.sep).join('/') === source
      );
      assert.ok(projection, `${harness} should project ${source}`);
      assert.equal(
        projection.destinationPath.endsWith(path.join(...destination.split('/'))),
        true,
        `${harness} ${source} should land at ${destination}`
      );
      assert.equal(
        fs.readFileSync(projection.sourcePath, 'utf8'),
        fs.readFileSync(path.join(repoRoot, source), 'utf8'),
        `${harness} ${source} projected source should equal its repository source`
      );
      projectedCount += 1;
    }
  }
  assert.equal(projectedCount, 12, 'six folded templates across two harnesses should project to 12 paths');
});

test('matrix worker bindings and agents are the sole worker inventory per harness', () => {
  const repoRoot = path.join(__dirname, '..');
  const manifest = loadInstallManifest(repoRoot);
  const phases = ['spec', 'design', 'review', 'security', 'performance', 'accessibility', 'commit', 'archive'];
  const workers = {
    spec: 'sai-1-spec-proposal-worker',
    design: 'sai-2-design-worker',
    review: 'sai-4-review-worker',
    security: 'sai-5-security-worker',
    performance: 'sai-6-performance-worker',
    accessibility: 'sai-7-accessibility-worker',
    commit: 'sai-commit-worker',
    archive: 'sai-archive-worker',
  };
  for (const harness of ['claude', 'opencode']) {
    const destinationRoot = workerDestinationRoots(path.join(os.tmpdir(), `sai-matrix-inventory-${harness}`));
    const active = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot });
    const bindingNames = active
      .filter(projection => path.relative(destinationRoot.sai, projection.destinationPath)
        .split(path.sep).join('/').startsWith('orchestration/workers/bindings/') &&
        phases.includes(path.basename(projection.destinationPath, '-worker.md')))
      .map(projection => path.basename(projection.destinationPath));
    assert.equal(bindingNames.length, 8, `${harness} should declare exactly eight worker bindings`);
    assert.deepEqual(bindingNames.sort(), phases.map(phase => `${phase}-worker.md`).sort(),
      `${harness} worker bindings should cover exactly the eight phases`);
    assert.equal(bindingNames.includes('idea-list-render.md'), false,
      `${harness} must not declare an idea-list-render matrix binding projection`);

    const agentNames = active
      .filter(projection => projection.destinationPath.startsWith(destinationRoot.agents) &&
        Object.values(workers).includes(path.basename(projection.destinationPath, '.md')))
      .map(projection => path.basename(projection.destinationPath, '.md'));
    assert.equal(agentNames.length, 8, `${harness} should declare exactly eight managed agents`);
    assert.deepEqual(agentNames.sort(), Object.values(workers).sort(),
      `${harness} managed agents should be exactly the eight worker identities`);
    assert.equal(agentNames.some(name => ['budget', 'executor', 'explore'].includes(name)), false,
      `${harness} must not declare support agents as worker inventory`);

    const workerProjections = active.filter(projection => {
      const source = path.relative(repoRoot, projection.sourcePath).split(path.sep).join('/');
      return isRetiredPerPhaseSource(source, harness) && !source.endsWith('/idea-list-render.md');
    });
    assert.equal(workerProjections.length, 0,
      `${harness} must not project any retired per-phase worker source`);
  }
});

test('canonical manifest projects no boot adapter or command runner and the utility body cards per harness', () => {
  const repoRoot = path.join(__dirname, '..');
  const manifest = loadInstallManifest(repoRoot);
  const destinationRoot = {
    commands: path.join(os.tmpdir(), 'sai-adapter-commands'),
    sai: path.join(os.tmpdir(), 'sai-adapter-sai'),
    skills: path.join(os.tmpdir(), 'sai-adapter-skills'),
    agents: path.join(os.tmpdir(), 'sai-adapter-agents'),
    config: path.join(os.tmpdir(), 'sai-adapter-config'),
    root: path.join(os.tmpdir(), 'sai-adapter-config'),
  };
  const utilities = ['explore', 'retire-docs', 'retrospective', 'status', 'worktree'];
  const implementCards = ['coordinator.md', 'red-worker.md', 'green-worker.md', 'worker-common.md'];
  const commitCards = ['coordinator.md', 'worker.md'];
  const archiveCards = ['coordinator.md', 'worker.md'];
  const flatSources = [
    'sai/commands/sai-4-apply.md',
    'sai/commands/sai-archive.md',
    'sai/commands/sai-backfill.md',
    'sai/commands/sai-commit.md',
    'sai/commands/sai-explore.md',
    'sai/commands/sai-pr.md',
    'sai/commands/sai-status.md',
    'sai/commands/sai-worktree.md',
  ];

  for (const harness of ['claude', 'opencode']) {
    const projections = expandInstallManifest(manifest, { harness, repoRoot, destinationRoot });
    const sources = projections.map(projection => path.relative(repoRoot, projection.sourcePath).split(path.sep).join('/'));
    const sourceSet = new Set(sources);

    for (const retired of [
      'sai/adapters/claude/boot.md',
      'sai/adapters/opencode/boot.md',
      'sai/orchestration/command-runner.md',
      'sai/orchestration/worker-core.md',
    ]) {
      assert.equal(sourceSet.has(retired), false, `${harness} must not project the retired ${retired}`);
    }

    for (const utility of utilities) {
      assert.ok(sourceSet.has(`sai/commands/${utility}/body.md`),
        `${harness} should project the utility card sai/commands/${utility}/body.md`);
    }
    for (const card of commitCards) {
      assert.ok(sourceSet.has(`sai/commands/commit/${card}`),
        `${harness} should project the routed commit card sai/commands/commit/${card}`);
    }
    for (const card of archiveCards) {
      assert.ok(sourceSet.has(`sai/commands/archive/${card}`),
        `${harness} should project the routed archive card sai/commands/archive/${card}`);
    }
    assert.equal(sourceSet.has('sai/commands/commit/body.md'), false,
      `${harness} must not project the retired commit body card`);
    assert.equal(sourceSet.has('sai/commands/archive/body.md'), false,
      `${harness} must not project the retired archive body card`);
    for (const card of ['coordinator.md', 'worker.md']) {
      assert.ok(sourceSet.has(`sai/commands/backfill/${card}`),
        `${harness} should project the routed backfill card sai/commands/backfill/${card}`);
    }
    assert.equal(sourceSet.has('sai/commands/backfill/body.md'), false,
      `${harness} must not project the retired backfill body card`);
    for (const card of implementCards) {
      assert.ok(sourceSet.has(`sai/commands/implement/${card}`),
        `${harness} should project the implement card sai/commands/implement/${card}`);
    }
    assert.equal(sources.some(source => source.startsWith('sai/commands/apply/')), false,
      `${harness} must not project the retired apply card set`);
    for (const flat of flatSources) {
      assert.equal(sourceSet.has(flat), false,
        `${harness} must not project the flat utility source ${flat}`);
    }

    assert.equal(projections.some(projection =>
      projection.destinationPath.endsWith(path.join('adapters', harness, 'boot.md'))), false,
    `${harness} should land no boot adapter at sai/adapters/${harness}/boot.md`);
    for (const utility of utilities) {
      const card = projections.find(projection =>
        projection.destinationPath.endsWith(path.join('commands', utility, 'body.md')));
      assert.ok(card, `${harness} should land the ${utility} utility card at sai/commands/${utility}/body.md`);
    }
    for (const card of implementCards) {
      const implementCard = projections.find(projection =>
        projection.destinationPath.endsWith(path.join('commands', 'implement', card)));
      assert.ok(implementCard, `${harness} should land the implement card at sai/commands/implement/${card}`);
    }
    assert.equal(projections.some(projection =>
      projection.destinationPath.includes(path.join('commands', 'apply') + path.sep)), false,
    `${harness} must not land any retired apply card`);
  }
});

const STEP3_SUPERSEDED_UTILITIES = ['apply', 'archive', 'backfill', 'commit', 'explore', 'pr', 'status', 'worktree'];
const STEP3_SUPERSEDED_WORKERS = [
  'sai-1-spec-proposal-worker',
  'sai-2-design-worker',
  'sai-3-implementation-worker',
  'sai-5-review-worker',
  'sai-6-security-worker',
  'sai-7-performance-worker',
  'sai-8-accessibility-worker',
];
const flatUtilityFilename = name => (name === 'apply' ? 'sai-4-apply.md' : `sai-${name}.md`);
const STEP3_SUPERSEDED_SOURCES = [
  ...STEP3_SUPERSEDED_UTILITIES.map(name => `sai/commands/${flatUtilityFilename(name)}`),
  'sai/orchestration/coordinator-contract.md',
  'sai/orchestration/worker-lifecycle.md',
  ...STEP3_SUPERSEDED_WORKERS.map(name => `sai/orchestration/workers/${name}.md`),
];

test('STEP3_AUDIT: source audit rejects the superseded destinations while allowing historical exclusions', () => {
  const { auditActiveReferences } = require('../bin/orchestration-source-audit.js');
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-step3-manifest-audit-'));
  const referenceLines = STEP3_SUPERSEDED_SOURCES
    .map(destination => `# wrapper navigation references @${destination} directly`);
  const historicalFiles = [
    path.join('docs', 'adr', '0001-superseded-layout.md'),
    path.join('openspec', 'changes', 'archive', 'legacy-change', 'proposal.md'),
  ];
  try {
    const activeDir = path.join(fixture, 'sai', 'commands');
    fs.mkdirSync(activeDir, { recursive: true });
    fs.writeFileSync(path.join(activeDir, 'legacy.md'), `${referenceLines.join('\n')}\n`);
    for (const relative of historicalFiles) {
      const fullPath = path.join(fixture, relative);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, `${referenceLines.join('\n')}\n`);
    }

    const references = auditActiveReferences(fixture);
    const flagged = new Set(references.map(reference => reference.reference));
    for (const destination of STEP3_SUPERSEDED_SOURCES) {
      assert.equal(flagged.has(destination), true,
        `source audit should reject the superseded active path ${destination}`);
    }
    for (const relative of historicalFiles) {
      assert.equal(references.some(reference => reference.file === relative), false,
        `source audit should allow historical references in ${relative}`);
    }
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});
