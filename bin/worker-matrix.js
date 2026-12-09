'use strict';

const { assignment, translate, permissionYaml } = require('./capabilities');

const PHASE_ORDER = Object.freeze([
  'spec',
  'design',
  'security',
  'performance',
  'accessibility',
  'commit',
  'archive',
  'backfill',
  'merge',
]);

// Closed direct-build role identity appended after the canonical phase
// entries. The implementer remains an explore-owned fast-lane worker;
// Direct-build mutation execution is deliberately routed through the existing
// backfill and archive phase workers rather than a second role.
const DIRECT_BUILD_ROLES = Object.freeze([
  Object.freeze({
    phase: 'direct-build',
    workerName: 'sai-direct-build-worker',
    workerContract: 'sai/commands/explore/direct-build-worker.md',
    bindingStem: 'direct-build',
    tier: 'budget',
  }),
]);

// Closed RED, GREEN, and review role identities of the implement and review
// commands, appended after the direct-build role. Each role pins its own
// contract and binding stem; the commands live outside the shared
// orchestration, so these roles render from the standalone binding templates.
const IMPLEMENT_ROLES = Object.freeze([
  Object.freeze({
    phase: 'red',
    workerName: 'sai-3-red-worker',
    workerContract: 'sai/commands/implement/red-worker.md',
    bindingStem: 'red',
    tier: 'budget',
  }),
  Object.freeze({
    phase: 'green',
    workerName: 'sai-3-green-worker',
    workerContract: 'sai/commands/implement/green-worker.md',
    bindingStem: 'green',
    tier: 'budget',
  }),
  Object.freeze({
    phase: 'review',
    workerName: 'sai-4-review-worker',
    workerContract: 'sai/commands/review/worker.md',
    bindingStem: 'review',
  }),
]);

// Closed plan RED role identity of the design segment of `/sai-plan`, appended after the review
// role. The plan RED writes the stubs and the failing tests of the whole change
// inside the design command; it keeps its own contract, model, and binding stem
// apart from the fix RED of the implement command.
const PLAN_ROLES = Object.freeze([
  Object.freeze({
    phase: 'design-red',
    workerName: 'sai-2-red-worker',
    workerContract: 'sai/commands/design/red-worker.md',
    bindingStem: 'design-red',
    tier: 'budget',
  }),
]);

// Closed adversarial expert review role of `/sai-explore`, `/sai-plan`, and
// `/sai-build`, appended after the plan roles. The reviewer is an independent
// worker on the expert tier: it reads a product and corrects it, and its
// coordinator keeps or reverts each correction.
const EXPERT_REVIEW_ROLES = Object.freeze([
  Object.freeze({
    phase: 'expert-review',
    workerName: 'sai-adversarial-expert-review-worker',
    workerContract: 'sai/commands/adversarial-expert-review/worker.md',
    bindingStem: 'adversarial-expert-review',
    tier: 'expert',
  }),
]);

// Closed plan-coordinator role of the `/sai-explore` **Plan - Unattended** route,
// appended after the expert reviewer. The coordinator itself runs as a routed
// subagent whose contract is the plan coordinator card, so the route hands it only
// the exported change document and the answers it already resolved.
const PLAN_COORDINATOR_ROLES = Object.freeze([
  Object.freeze({
    phase: 'plan-coordinator',
    workerName: 'sai-plan-coordinator',
    workerContract: 'sai/commands/plan/coordinator.md',
    bindingStem: 'plan-coordinator',
  }),
]);

// Every role that pins its own contract and is validated by position after the
// canonical phases.
const PINNED_ROLES = Object.freeze([...DIRECT_BUILD_ROLES, ...IMPLEMENT_ROLES, ...PLAN_ROLES, ...EXPERT_REVIEW_ROLES, ...PLAN_COORDINATOR_ROLES]);
const PINNED_ROLE_BY_WORKER = Object.freeze(Object.fromEntries(
  PINNED_ROLES.map(role => [role.workerName, role]),
));
const PINNED_ROLE_BY_PHASE = Object.freeze(Object.fromEntries(
  PINNED_ROLES.map(role => [role.phase, role]),
));
const EXPECTED_ENTRY_COUNT = PHASE_ORDER.length + PINNED_ROLES.length;

const REQUIRED_FIELDS = Object.freeze([
  'phase',
  'workerName',
  'workerContract',
  'bindingStem',
  'claudeAgent',
  'opencodeAgent',
]);

const TOKEN = /\{\{([A-Za-z0-9_.-]+)\}\}/g;

const PHASE_WORKER_NAME = Object.freeze({
  spec: 'sai-1-spec-proposal-worker',
  design: 'sai-2-design-worker',
  security: 'sai-5-security-worker',
  performance: 'sai-6-performance-worker',
  accessibility: 'sai-7-accessibility-worker',
  commit: 'sai-commit-worker',
  archive: 'sai-archive-worker',
  backfill: 'sai-backfill-worker',
  merge: 'sai-merge-worker',
});

const PHASE_CONTRACT_DIR = Object.freeze({
  spec: 'spec',
  design: 'design',
  security: 'security',
  performance: 'performance',
  accessibility: 'accessibility',
  commit: 'commit',
  archive: 'archive',
  backfill: 'backfill',
  merge: 'merge',
});

const PHASE_WORKER_IDENTITY = /^sai-[12567]-[a-z-]+-worker$|^sai-commit-worker$|^sai-archive-worker$|^sai-backfill-worker$|^sai-merge-worker$/;
const INVOCATION_ENVELOPE_FIELD = 'arguments_value';
const RETIRED_INVOCATION_ENVELOPE_FIELD = ['wrapper', 'echo', 'value'].join('_');
const CUSTOMIZATION_MARKER = '<!-- User customizations below this line -->';
const READY_RETURN = 'Return event: ready now; await task disclosure in the same-worker continuation.\n\nReturn exactly:\n```yaml\nevent: ready\nchanged_files: []\n```';


function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)]));
  }
  return value;
}

function invalidEntry(index, field) {
  throw new Error(`Worker Matrix entry ${index} is missing required field: ${field}`);
}

function assertOneStringInvocationEnvelope(entry, index) {
  const serialized = JSON.stringify(entry);
  if (serialized.includes(RETIRED_INVOCATION_ENVELOPE_FIELD)) {
    throw new Error(
      `Worker Matrix entry ${index} declares retired ${RETIRED_INVOCATION_ENVELOPE_FIELD}; `
      + `the InvocationEnvelope contains only ${INVOCATION_ENVELOPE_FIELD}`
    );
  }
}

function validateEntry(entry, index) {
  if (!entry || typeof entry !== 'object') throw new Error(`Worker Matrix entry ${index} must be an object`);
  assertOneStringInvocationEnvelope(entry, index);
  const autoRole = PINNED_ROLE_BY_PHASE[entry.phase];
  if (autoRole && (!PINNED_ROLE_BY_WORKER[entry.workerName] || PINNED_ROLE_BY_WORKER[entry.workerName].phase !== entry.phase)) {
    throw new Error(`Invalid Worker Matrix worker identity for ${entry.phase}: ${entry.workerName}`);
  }
  for (const field of REQUIRED_FIELDS) {
    if (entry[field] === undefined || entry[field] === null || entry[field] === '') invalidEntry(index, field);
  }
  if (entry.selfContained !== undefined && typeof entry.selfContained !== 'boolean') {
    throw new Error(`Worker Matrix entry ${index} selfContained must be a boolean`);
  }
  if (entry.dispatchPrompt !== undefined
      && (typeof entry.dispatchPrompt !== 'string' || entry.dispatchPrompt.trim() === '')) {
    throw new Error(`Worker Matrix entry ${index} dispatchPrompt must be a non-empty string`);
  }
  if (entry.selfContained === true && entry.dispatchPrompt === undefined) {
    throw new Error(`Worker Matrix entry ${index} is self-contained and must declare a dispatchPrompt`);
  }
  if (entry.selfContained !== true && entry.dispatchPrompt !== undefined) {
    throw new Error(`Worker Matrix entry ${index} declares a dispatchPrompt without selfContained`);
  }
  if (autoRole) {
    if (entry.workerContract !== autoRole.workerContract) {
      throw new Error(`Invalid Worker Matrix contract path for ${entry.phase}: ${entry.workerContract}`);
    }
  } else {
    if (!PHASE_ORDER.includes(entry.phase)) throw new Error(`Unknown Worker Matrix phase: ${entry.phase}`);
    if (!PHASE_WORKER_IDENTITY.test(entry.workerName)) {
      throw new Error(`Invalid Worker Matrix worker identity for ${entry.phase}: ${entry.workerName}`);
    }
    if (entry.workerContract !== `sai/commands/${PHASE_CONTRACT_DIR[entry.phase]}/worker.md`) {
      throw new Error(`Invalid Worker Matrix contract path for ${entry.phase}: ${entry.workerContract}`);
    }
  }
}

// `installRoots` optionally maps a harness name to the absolute root its permission rules also name.
function defineWorkerMatrix(entries, capabilities = require('../sai/install-manifest.json').capabilities, installRoots = {}) {
  if (!Array.isArray(entries) || entries.length !== EXPECTED_ENTRY_COUNT) {
    throw new Error(`Worker Matrix requires exactly ${EXPECTED_ENTRY_COUNT} entries`);
  }
  const seenPhases = new Set();
  const seenWorkers = new Set();
  let pinnedSeen = 0;
  entries.forEach((entry, index) => {
    validateEntry(entry, index);
    if (seenWorkers.has(entry.workerName)) {
      throw new Error(`Duplicate Worker Matrix worker name: ${entry.workerName}`);
    }
    seenWorkers.add(entry.workerName);
    if (PINNED_ROLE_BY_PHASE[entry.phase]) {
      pinnedSeen += 1;
      if (pinnedSeen > PINNED_ROLES.length) {
        throw new Error(`Duplicate Worker Matrix phase: ${entry.phase}`);
      }
      const expected = PINNED_ROLES[pinnedSeen - 1];
      if (entry.workerName !== expected.workerName) {
        throw new Error(
          `Worker Matrix pinned role out of order; expected ${expected.workerName} before ${PINNED_ROLES[pinnedSeen].workerName}`
        );
      }
    } else {
      if (seenPhases.has(entry.phase)) {
        throw new Error(`Duplicate Worker Matrix phase: ${entry.phase}`);
      }
      seenPhases.add(entry.phase);
      if (entry.phase !== PHASE_ORDER[index]) {
        throw new Error(`Worker Matrix phase ${entry.phase} is out of order; expected ${PHASE_ORDER[index]}`);
      }
    }
  });
  return Object.freeze({
    phases: PHASE_ORDER,
    entries: Object.freeze(entries.map(entry => {
      const profileName = assignment(capabilities, 'agents', entry.workerName);
      const claude = translate(capabilities, profileName, 'claude', installRoots.claude);
      const opencode = translate(capabilities, profileName, 'opencode', installRoots.opencode);
      return Object.freeze({ ...clone(entry),
        capabilityProfile: profileName,
        claudeAgent: { ...clone(entry.claudeAgent), tools: claude.tools },
        opencodeAgent: { ...clone(entry.opencodeAgent), permissionBlock: permissionYaml(opencode.permissions) },
      });
    })),
  });
}

function lookup(parameters, token) {
  const value = token.split('.').reduce((current, key) => current && current[key], parameters);
  if (value === undefined || value === null) throw new Error(`Missing Worker Matrix template parameter: ${token}`);
  return Array.isArray(value) ? value.join('\n') : String(value);
}

function renderWorkerTemplate(template, parameters) {
  if (typeof template !== 'string') throw new Error('Worker Matrix template must be a string');
  if (!parameters || typeof parameters !== 'object') throw new Error('Worker Matrix template parameters must be an object');
  const rendered = template.replace(TOKEN, (_, token) => lookup(parameters, token));
  if (TOKEN.test(rendered)) throw new Error('Worker Matrix rendering left an unresolved template token');
  TOKEN.lastIndex = 0;
  if (rendered.includes(RETIRED_INVOCATION_ENVELOPE_FIELD)) {
    throw new Error(
      `Worker Matrix rendering declares retired ${RETIRED_INVOCATION_ENVELOPE_FIELD}; `
      + `the InvocationEnvelope contains only ${INVOCATION_ENVELOPE_FIELD}`
    );
  }
  return rendered;
}

function canonicalDispatchPrompt(entry) {
  return `Worker contract: Fetch \`@${entry.workerContract}\` and follow it exactly.\n\n${READY_RETURN}`;
}

// The create prompt sits inside a double-quoted dispatch argument, so its line
// breaks and quotes travel escaped; JSON's string body is exactly that form.
function escapeDispatchPrompt(prompt) {
  return JSON.stringify(prompt).slice(1, -1);
}

// A self-contained agent carries its whole contract as the body: the rendered
// template keeps the frontmatter and the user-customizations marker, and the
// worker contract replaces the canonical fetch chain between them.
function inlineSelfContainedBody(rendered, contractBody, workerName) {
  const frontmatterEnd = rendered.indexOf('\n---\n');
  const markerIndex = rendered.indexOf(CUSTOMIZATION_MARKER);
  if (frontmatterEnd === -1 || markerIndex === -1 || markerIndex < frontmatterEnd) {
    throw new Error(`Self-contained agent template for ${workerName} must carry the frontmatter and the user-customizations marker`);
  }
  const head = rendered.slice(0, frontmatterEnd + '\n---\n'.length);
  return `${head}\n${contractBody.trim()}\n\n${rendered.slice(markerIndex)}`;
}

function materializeWorkerMatrix(matrix, templates, contracts = {}) {
  if (!matrix || !Array.isArray(matrix.entries) || !templates) throw new Error('Worker Matrix and templates are required');
  const requiredTemplates = ['claudeStandaloneBinding', 'opencodeStandaloneBinding', 'claudeAgent', 'opencodeAgent'];
  for (const name of requiredTemplates) {
    if (typeof templates[name] !== 'string') throw new Error(`Missing Worker Matrix template: ${name}`);
  }
  return matrix.entries.flatMap(entry => {
    const common = {
      ...entry,
      canonicalFetch: `Fetch \`@${entry.workerContract}\` and follow it exactly.`,
      dispatchPrompt: escapeDispatchPrompt(entry.dispatchPrompt === undefined ? canonicalDispatchPrompt(entry) : entry.dispatchPrompt),
    };
    const contractBody = entry.selfContained === true ? contracts[entry.workerName] : undefined;
    if (entry.selfContained === true && (typeof contractBody !== 'string' || contractBody.trim() === '')) {
      throw new Error(`Missing Worker Matrix contract body for self-contained worker ${entry.workerName}`);
    }
    const renderAgent = (template, parameters) => {
      const rendered = renderWorkerTemplate(template, parameters);
      return entry.selfContained === true
        ? inlineSelfContainedBody(rendered, contractBody, entry.workerName)
        : rendered;
    };
    return [
      {
        kind: 'binding',
        harness: 'claude',
        phase: entry.phase,
        workerName: entry.workerName,
        destinationName: `${entry.bindingStem}-worker.md`,
        templateName: 'claudeStandaloneBinding',
        text: renderWorkerTemplate(templates.claudeStandaloneBinding, { ...common, harness: 'Claude Code' }),
      },
      {
        kind: 'binding',
        harness: 'opencode',
        phase: entry.phase,
        workerName: entry.workerName,
        destinationName: `${entry.bindingStem}-worker.md`,
        templateName: 'opencodeStandaloneBinding',
        text: renderWorkerTemplate(templates.opencodeStandaloneBinding, { ...common, harness: 'opencode' }),
      },
      {
        kind: 'agent',
        harness: 'claude',
        phase: entry.phase,
        workerName: entry.workerName,
        destinationName: `${entry.workerName}.md`,
        templateName: 'claudeAgent',
        text: renderAgent(templates.claudeAgent, { ...common, ...entry.claudeAgent }),
      },
      {
        kind: 'agent',
        harness: 'opencode',
        phase: entry.phase,
        workerName: entry.workerName,
        destinationName: `${entry.workerName}.md`,
        templateName: 'opencodeAgent',
        text: renderAgent(templates.opencodeAgent, {
          ...common,
          ...entry.opencodeAgent,
          variantLine: entry.opencodeAgent.variant ? `variant: ${entry.opencodeAgent.variant}` : '',
        }),
      },
    ];
  });
}

function assertWorkerIdentity(entry) {
  if (!entry || typeof entry !== 'object') {
    throw new Error('Worker Matrix identity requires an entry object');
  }
  const autoRole = PINNED_ROLE_BY_WORKER[entry.workerName];
  if (autoRole) {
    if (entry.phase !== autoRole.phase) {
      throw new Error(`Pinned worker ${entry.workerName} must declare its role phase ${autoRole.phase}; found ${entry.phase}`);
    }
    if (entry.workerContract !== autoRole.workerContract) {
      throw new Error(
        `Pinned worker ${entry.workerName} must pin its role contract ${autoRole.workerContract}; found ${entry.workerContract}`
      );
    }
    return;
  }
  const canonical = PHASE_WORKER_NAME[entry.phase];
  if (canonical !== undefined && entry.workerName !== canonical) {
    throw new Error(`Worker Matrix phase ${entry.phase} has misassigned worker identity ${entry.workerName}`);
  }
  const contractDir = PHASE_CONTRACT_DIR[entry.phase] || entry.phase;
  const expectedContract = `sai/commands/${contractDir}/worker.md`;
  if (entry.workerContract !== expectedContract) {
    throw new Error(`Worker Matrix phase ${entry.phase} has mismatched worker contract ${entry.workerContract}`);
  }
}

module.exports = {
  PHASE_ORDER,
  DIRECT_BUILD_ROLES,
  IMPLEMENT_ROLES,
  PLAN_ROLES,
  EXPERT_REVIEW_ROLES,
  PLAN_COORDINATOR_ROLES,
  defineWorkerMatrix,
  renderWorkerTemplate,
  materializeWorkerMatrix,
  assertWorkerIdentity,
};
