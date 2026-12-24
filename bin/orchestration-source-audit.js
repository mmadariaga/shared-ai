'use strict';

const fs = require('fs');
const path = require('path');
const { loadInstallManifest, matrixRenderFor } = require('./install-manifest');

const ACTIVE_REFERENCE_EXCLUSIONS = [
  path.join('openspec', 'changes'),
  path.join('docs', 'adr'),
  path.join('sai', 'commands', 'explore', 'instructions.md'),
];
const RETIRED_SOURCES = [
  'sai/commands/sai-2-design.md',
  'sai/commands/sai-3-implement.md',
  'sai/compat/sai-2-design-core.md',
  'sai/compat/sai-3-implementation-core.md',
  'sai/compat/implement-invocation.md',
  'sai/commands/implement/invocation.md',
  'sai/commands/sai-2-design-inline.md',
  'sai/commands/design/invocation.md',
  'sai/commands/design/instructions.md',
  'sai/commands/sai-3-implement-inline.md',
  'sai/orchestration/inline-invocation.md',
  'sai/commands/sai-1-spec.md',
  'sai/commands/spec/invocation.md',
  'sai/commands/review/invocation.md',
  'sai/commands/review/instructions.md',
  'sai/commands/security/invocation.md',
  'sai/commands/security/instructions.md',
  'sai/commands/performance/invocation.md',
  'sai/commands/performance/instructions.md',
  'sai/commands/accessibility/invocation.md',
  'sai/commands/accessibility/instructions.md',
  'sai/commands/sai-5-review.md',
  'sai/commands/sai-6-security.md',
  'sai/commands/sai-7-performance.md',
  'sai/commands/sai-8-accessibility.md',
  'sai/commands/sai-4-apply.md',
  'sai/commands/apply/coordinator.md',
  'sai/commands/implement/worker.md',
  'sai/commands/meta-build/coordinator.md',
  'sai/commands/meta-review/coordinator.md',
  'sai/commands/implement-new/coordinator.md',
  'sai/commands/review-new/coordinator.md',
  'sai/commands/build-new/coordinator.md',
  'sai/commands/sai-archive.md',
  'sai/commands/sai-backfill.md',
  'sai/commands/sai-commit.md',
  'sai/commands/sai-explore.md',
  'sai/commands/sai-pr.md',
  'sai/commands/sai-status.md',
  'sai/commands/sai-worktree.md',
  'sai/orchestration/coordinator-contract.md',
  'sai/orchestration/worker-lifecycle.md',
  'sai/orchestration/workers/sai-1-spec-proposal-worker.md',
  'sai/orchestration/workers/sai-2-design-worker.md',
  'sai/orchestration/workers/sai-3-implementation-worker.md',
  'sai/orchestration/workers/sai-5-review-worker.md',
  'sai/orchestration/workers/sai-6-security-worker.md',
  'sai/orchestration/workers/sai-7-performance-worker.md',
  'sai/orchestration/workers/sai-8-accessibility-worker.md',
];
const TEST_REFERENCE_ALIASES = ['claude-loader.md', 'opencode-loader.md'];
const MAINTAINED_ROOTS = [
  'sai',
  'fixtures',
  'docs/glossary',
];
const MAINTAINED_ROOT_FILES = [
  'AGENTS.md',
  'README.md',
];
const FIXED_LIVE_CONTRACT_INVENTORY = [
  path.join('openspec', 'specs', 'design-coordinator', 'spec.md'),
  path.join('openspec', 'specs', 'implementation-harness-bindings', 'spec.md'),
  path.join('openspec', 'specs', 'implementation-coordinator', 'spec.md'),
  path.join('openspec', 'specs', 'coordinator-instruction-loading', 'spec.md'),
  path.join('openspec', 'specs', 'review-phase-worker', 'spec.md'),
  path.join('openspec', 'specs', 'security-phase-worker', 'spec.md'),
  path.join('openspec', 'specs', 'accessibility-phase-worker', 'spec.md'),
  path.join('openspec', 'specs', 'accessibility-worker-bindings', 'spec.md'),
  path.join('openspec', 'specs', 'accessibility-worker-installation', 'spec.md'),
  path.join('openspec', 'specs', 'deduplicate-sai-2-design', 'spec.md'),
];
const RETIRED_PARTY_PATTERNS = [
  { reference: 'Copilot', pattern: /\b(?:GitHub\s+)?Copilot\b/i },
  { reference: 'Inline Coordinator Adapter', pattern: /\bInline Coordinator Adapter\b/i },
  { reference: 'sai/orchestration/inline-invocation.md', pattern: /sai\/orchestration\/inline-invocation\.md/i },
  { reference: 'inline caller', pattern: /\binline caller\b/i },
];
const RETIRED_PARTY_NEGATIVE_MARKERS = /\b(?:absent|exclude(?:d)?|historical|retired|removed|cleanup|former|unsupported|unavailable|not\s+available|no|not|without|never|does\s+not|do\s+not|no\s+longer)\b/i;

function isHistoricalReference(relativePath) {
  return ACTIVE_REFERENCE_EXCLUSIONS.some(prefix => relativePath === prefix || relativePath.startsWith(`${prefix}${path.sep}`));
}

// Transient materialization scratch written (and unlinked) by concurrent
// opencode binding validation; never an audited source.
const TRANSIENT_BINDING_SCRATCH = /\.\d+\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.tmp$/;

function isTransientBindingScratch(relativePath) {
  return TRANSIENT_BINDING_SCRATCH.test(path.basename(relativePath));
}

function isRetirementEvidence(relativePath, line) {
  if (relativePath === path.join('sai', 'install-manifest.json')) return true;
  if (relativePath.startsWith(`${path.join('openspec', 'changes', 'remove-legacy-inline-command-loaders')}${path.sep}`)) return true;
  if (relativePath.startsWith(`${path.join('openspec', 'changes', 'group-phase-command-assets')}${path.sep}`)) return true;
  return /absent|exclude|historical|retir|removed|cleanup|former|not\s+(?:an?\s+)?available|doesnotmatch/i.test(line);
}

function filesUnder(root, relativeRoot) {
  if (!fs.existsSync(root)) return [];
  const stat = fs.statSync(root);
  if (stat.isFile()) return [relativeRoot];
  return fs.readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const relativePath = path.join(relativeRoot, entry.name);
    return entry.isDirectory() ? filesUnder(path.join(root, entry.name), relativePath) : [relativePath];
  });
}

function validatedOpencodeGeneratedSourcePaths(repoRoot) {
  const manifestPath = path.join(repoRoot, 'sai', 'install-manifest.json');
  if (!fs.existsSync(manifestPath)) return new Set();
  const manifest = loadInstallManifest(repoRoot);
  return new Set(matrixRenderFor(manifest, 'opencode', repoRoot)
    .filter(item => item.kind === 'binding')
    .map(item => toPosix(path.join(
      'sai',
      'orchestration',
      'workers',
      'bindings',
      'opencode',
      item.destinationName,
    ))));
}

function toPosix(relativePath) {
  return relativePath.split(path.sep).join('/');
}

function activeInvocationCorePaths(repoRoot) {
  return filesUnder(path.join(repoRoot, 'sai', 'commands'), path.join('sai', 'commands'))
    .filter(relativePath => /^sai\/commands\/[^/]+\/invocation\.md$/.test(toPosix(relativePath)));
}

function isRetiredPartyEvidence(line) {
  return RETIRED_PARTY_NEGATIVE_MARKERS.test(line);
}

function auditRetiredPartyReferences(repoRoot) {
  const inventory = [
    ...activeInvocationCorePaths(repoRoot),
    ...FIXED_LIVE_CONTRACT_INVENTORY.filter(relativePath => fs.existsSync(path.join(repoRoot, relativePath))),
  ];
  const references = [];
  for (const relativePath of [...new Set(inventory)].sort()) {
    const content = fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
    const lines = content.split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      for (const { reference, pattern } of RETIRED_PARTY_PATTERNS) {
        if (pattern.test(line) && !isRetiredPartyEvidence(line)) {
          references.push({ file: toPosix(relativePath), reference, line: index + 1 });
        }
      }
    }
  }
  return references;
}

function auditActiveReferences(repoRoot) {
  const relativePaths = [
    ...MAINTAINED_ROOT_FILES.filter(relativePath => fs.existsSync(path.join(repoRoot, relativePath))),
    ...MAINTAINED_ROOTS.flatMap(relativeRoot => filesUnder(path.join(repoRoot, relativeRoot), relativeRoot)),
  ];
  const validatedGeneratedSources = validatedOpencodeGeneratedSourcePaths(repoRoot);
  const references = [];
  for (const relativePath of [...new Set(relativePaths)].sort()) {
    if (isHistoricalReference(relativePath)) continue;
    if (isTransientBindingScratch(relativePath)) continue;
    let content;
    try {
      content = fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
    } catch (error) {
      // Matrix rendering validated the generated source before this audit.
      // A transient source that vanishes between inventory and read is absent,
      // not an active reference; all other read failures remain fatal.
      if (error.code === 'ENOENT' && validatedGeneratedSources.has(toPosix(relativePath))) continue;
      throw error;
    }
    const lines = content.split(/\r?\n/);
    const researchDocumentation = relativePath.startsWith(`openspec${path.sep}changes${path.sep}`)
      ? lines.findIndex(line => /Proposal Research Documentation/i.test(line))
      : -1;
    for (const [index, line] of lines.entries()) {
      if (isRetirementEvidence(relativePath, line)) continue;
      if (researchDocumentation >= 0 && index > researchDocumentation) continue;
      const nearby = lines.slice(Math.max(0, index - 3), index + 4).join('\n');
      if (relativePath.startsWith(`test${path.sep}`) && /doesNotMatch|existsSync|should be (?:absent|removed)/i.test(nearby)) continue;
      const retiredSources = [...RETIRED_SOURCES];
      if (!fs.existsSync(path.join(repoRoot, 'test'))) retiredSources.push(...TEST_REFERENCE_ALIASES);
      for (const reference of retiredSources) {
        if (line.includes(reference)) references.push({ file: relativePath, reference });
      }
    }
  }
  return [...references, ...auditRetiredPartyReferences(repoRoot)];
}

module.exports = { auditActiveReferences };
