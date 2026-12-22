'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const childProcess = require('child_process');
const { loadInstallManifest } = require('./install-manifest.js');
const { isClaudeSessionCoordinator, SESSION_INHERITED_LABEL } = require('./claude-coordinators.js');
const { resolveGlobalRoot } = require('../skills/universal/fetch/harness-root');
const { createSettingsEditor, LANGUAGE_IDS, BACKLOG_PR_IDS, EXPERT_IDS, TELEMETRY_ID } = require('./project-settings-screen.js');
const { runWarmingSetup, HARNESS_OPTIONS } = require('./warming-setup.js');
const opencodeDispatch = require('../sai/tools/opencode-dispatch.js');
const claudeDispatch = require('../sai/tools/claude-dispatch.js');
const {
  promptSelect,
  promptChecklist: installFlowPromptChecklist,
  prepareLineInput,
  queryWaitControls,
  OPENCODE_TUNABLE_KEYS,
  BACK,
  INPUT_CLOSED,
  CHECKLIST_SEPARATOR,
} = require('./install-flow.js');

// The main menu lists one entry per topic; the `Telemetry` row shows its current value, so the list is
// built each time the menu is drawn. Each entry has a key that survives a change of its text.
const MAIN_MENU_TITLE = 'Post-setup customization:';
const MODEL_CUSTOMIZATION_ENTRY = 'Model customization';
const LANGUAGE_SETTINGS_ENTRY = 'Language settings';
const BACKLOG_PR_SETTINGS_ENTRY = 'Backlog and PR settings';
const EXPERT_AGENT_SETTINGS_ENTRY = 'Expert agent';
const CACHE_WARMING_ENTRY = 'Cache warming';
const EXIT_ENTRY = 'Exit';
// The submenu of `Model customization`; each action keeps its own harness flow.
const MODEL_MENU_OPTIONS = Object.freeze(['Customize models', 'Reset to default models', 'Save preset', 'Load preset']);
const MODEL_ACTION_MODES = Object.freeze({
  'Customize models': 'customize',
  'Reset to default models': 'reset',
  'Save preset': 'save-preset',
  'Load preset': 'load-preset',
});

function mainMenuOptions(telemetryRow) {
  return [MODEL_CUSTOMIZATION_ENTRY, LANGUAGE_SETTINGS_ENTRY, BACKLOG_PR_SETTINGS_ENTRY, EXPERT_AGENT_SETTINGS_ENTRY, telemetryRow, CACHE_WARMING_ENTRY, EXIT_ENTRY];
}
const CANCELLED = Symbol('CANCELLED');
const OPENCODE_QUERY_TIMEOUT_MS = 30_000;
const OPENCODE_CLEANUP_TIMEOUT_MS = 1_000;
const SCOPE_OPTIONS = Object.freeze(['All', 'Agents', 'Orchestrators', 'Workers', 'Utilities']);
const MODEL_CHECKLIST_LEGEND = 'Up/Down move · Space toggle · Ctrl+A toggle all · Enter confirm · ←/Esc back · q/Ctrl-C cancel';
const MODEL_TABLE_INDENT = '      ';
const MODEL_TABLE_GUTTER = '  ';
const MODEL_TABLE_TYPE_WIDTH = 12;
const MODEL_TABLE_CONTEXT_HEADER = 'CONTEXT';
const MODEL_TABLE_CONTEXT_WIDTH = MODEL_TABLE_CONTEXT_HEADER.length;
const MODEL_TABLE_DIFFICULTY_HEADER = 'DIFFICULTY';
const MODEL_TABLE_DIFFICULTY_WIDTH = MODEL_TABLE_DIFFICULTY_HEADER.length;
const COMBINED_ENTRY_DELIMITER = ' | ';
const TARGET_PREFIXES = Object.freeze({ worker: 'worker:', agent: 'agent:', command: 'command:', utility: 'utility:' });
const UTILITY_NAMES = Object.freeze(['sai-retire-docs', 'sai-retrospective', 'sai-status', 'sai-worktree']);
// Wrappers that only load a skill into the current conversation have no model role
// of their own: they inherit the session model, so no surface offers them a model.
const SKILL_LAUNCHER_NAMES = Object.freeze(['sai-cache-warmer', 'sai-context-cache-ttl-benchmark']);
// Display-only profile per family-qualified target. `context` estimates typical task
// context (instructions, documents, results, history), not model context-window size;
// fresh per-Step workers carry less than their supervisor. `difficulty` is reasoning demand.
const TARGET_PROFILE = Object.freeze({
  'worker:sai-1-spec-proposal-worker':   { context: 'Medium',  difficulty: '↑↑' },
  'worker:sai-2-design-worker':          { context: 'Large',   difficulty: '↑↑↑' },
  'worker:sai-2-red-worker':             { context: 'Medium',  difficulty: '↑↑' },
  'worker:sai-5-security-worker':        { context: 'Large',   difficulty: '↑↑↑' },
  'worker:sai-6-performance-worker':     { context: 'Large',   difficulty: '↑↑' },
  'worker:sai-7-accessibility-worker':   { context: 'Large',   difficulty: '↑↑' },
  'worker:sai-archive-worker':           { context: 'Medium',  difficulty: '↑' },
  'worker:sai-backfill-worker':          { context: 'Large',   difficulty: '↑↑' },
  'worker:sai-commit-worker':            { context: 'Small',   difficulty: '↑' },
  'worker:sai-direct-build-worker':      { context: 'Large',   difficulty: '↑↑' },
  'worker:sai-merge-worker':             { context: 'Large',   difficulty: '↑↑' },
  'worker:sai-3-red-worker':             { context: 'Medium',  difficulty: '↑' },
  'worker:sai-3-green-worker':           { context: 'Medium',  difficulty: '↑↑' },
  'worker:sai-4-review-worker':          { context: 'Large',   difficulty: '↑↑' },
  'worker:sai-expert-worker': { context: 'Medium', difficulty: '↑↑↑' },
  'agent:budget-explorer':               { context: 'Medium',  difficulty: '↑' },
  'agent:budget-executor':               { context: 'Small',   difficulty: '↑' },
  'agent:budget-subagent':               { context: 'Medium',  difficulty: '↑' },
  'command:sai-plan':                    { context: 'Large',   difficulty: '↑↑↑' },
  'command:sai-archive':                 { context: 'Medium',  difficulty: '↑↑' },
  'command:sai-backfill':                { context: 'Medium',  difficulty: '↑↑' },
  'command:sai-build':                   { context: 'Large',   difficulty: '↑↑↑' },
  'command:sai-direct-build':            { context: 'Large',   difficulty: '↑↑↑' },
  'command:sai-explore':                 { context: 'Large',   difficulty: '↑↑↑' },
  'command:sai-merge':                   { context: 'Large',   difficulty: '↑↑↑' },
  'command:sai-deep-review':             { context: 'Large',   difficulty: '↑↑' },
  'command:sai-commit':                  { context: 'Small',   difficulty: '↑' },
  'utility:sai-retire-docs':             { context: 'Large',   difficulty: '↑↑' },
  'utility:sai-retrospective':           { context: 'Large',   difficulty: '↑↑' },
  'utility:sai-status':                  { context: 'Small',   difficulty: '↑' },
  'utility:sai-worktree':                { context: 'Small',   difficulty: '↑' },
});
const UNKNOWN_PROFILE_VALUE = 'Unknown';
const DEFAULT_PACKAGE_ROOT = path.join(__dirname, '..');
// The Claude Code global roots follow the shared resolver (`CLAUDE_CONFIG_DIR`, else `~/.claude`).
const DEFAULT_CLAUDE_GLOBAL_AGENT_ROOT = path.join(resolveGlobalRoot('claude'), 'agents');
// Claude Code commands have no user-global copy: their source and factory settings are the package source.
const DEFAULT_CLAUDE_COMMAND_SOURCE_ROOT = path.join(DEFAULT_PACKAGE_ROOT, 'commands', 'claude');

function resolveOpencodeBaseForCustomization() {
  try {
    const flow = require('./install-flow.js');
    if (flow && typeof flow.resolveOpencodeBase === 'function') return flow.resolveOpencodeBase();
  } catch {
    // Fall through to the shared resolver when the installer's wrapper is unavailable.
  }
  return resolveGlobalRoot('opencode');
}

function defaultOpencodeGlobalAgentRoot() {
  return path.join(resolveOpencodeBaseForCustomization(), 'agents');
}

function defaultOpencodeGlobalCommandRoot() {
  return path.join(resolveOpencodeBaseForCustomization(), 'commands');
}

const CLAUDE_SETTINGS_CATALOG = Object.freeze({
  models: Object.freeze([
    Object.freeze({ model: 'opus', efforts: Object.freeze(['low', 'medium', 'high', 'xhigh', 'max']) }),
    Object.freeze({ model: 'sonnet', efforts: Object.freeze(['low', 'medium', 'high', 'xhigh', 'max']) }),
    Object.freeze({ model: 'fable', efforts: Object.freeze(['low', 'medium', 'high', 'xhigh', 'max']) }),
    Object.freeze({ model: 'haiku', efforts: Object.freeze(['low', 'medium', 'high', 'xhigh', 'max']) }),
  ]),
  // Existing saved settings may still omit Haiku effort. Keep this accepted
  // configuration separate from the selectable menu catalog above.
  legacySettings: Object.freeze([
    Object.freeze({ model: 'haiku' }),
  ]),
});

// The routed agent file keeps its routing in the user-owned `harness:` line; on Claude Code the `model` and `effort`
// lines stay beside it as the fallback model of the runtime, and on opencode the `model` and `variant` lines are inert
// while the worker runs through Claude Code.
const OPENCODE_PASSTHROUGH_LABEL = 'OpenCode passthrough';
const CLAUDE_PASSTHROUGH_LABEL = 'Claude Code passthrough';
const PASSTHROUGH_HARNESS = 'opencode';
const CLAUDE_PASSTHROUGH_HARNESS = 'claude';
// The harness a routed row runs in, keyed by the harness whose agent file carries the route line.
const PASSTHROUGH_TARGET = Object.freeze({ claude: PASSTHROUGH_HARNESS, opencode: CLAUDE_PASSTHROUGH_HARNESS });
const CLAUDE_MODEL_KEYS = Object.freeze(['model', 'effort']);
const CLAUDE_TUNABLE_KEYS = Object.freeze([...CLAUDE_MODEL_KEYS, 'harness']);
// Claude Code agent files (AGENT and WORKER rows) can be routed through opencode; only opencode WORKER files can be
// routed through Claude Code, because the Generic Agents keep their opencode dispatch.
const PASSTHROUGH_FAMILIES = Object.freeze({
  claude: Object.freeze(['agent', 'worker']),
  opencode: Object.freeze(['worker']),
});

// Only agent files can be routed: command wrappers run as the main session.
function isPassthroughEligible(targetEntry, harnessKey = 'claude') {
  const family = typeof targetEntry === 'string' ? 'worker' : targetEntry && targetEntry.family;
  return (PASSTHROUGH_FAMILIES[harnessKey] || PASSTHROUGH_FAMILIES.claude).includes(family);
}

const NO_VARIANT = Symbol('NO_VARIANT');
const NO_VARIANT_LABEL = 'Default (no variant)';
const TOP_LEVEL_SCALAR = /^([A-Za-z0-9_-]+):[ \t]*(.*)$/;

function target(family, name, label = name) {
  return { value: `${TARGET_PREFIXES[family]}${name}`, family, name, label };
}

function displayFamily(family) {
  return family === 'command' ? 'ORCHESTRATOR' : family.toUpperCase();
}

const COMMAND_WORKER_ORDER = Object.freeze({
  'sai-explore': Object.freeze(['sai-direct-build-worker']),
  'sai-plan': Object.freeze(['sai-1-spec-proposal-worker', 'sai-2-design-worker', 'sai-2-red-worker']),
  'sai-build': Object.freeze(['sai-3-red-worker', 'sai-3-green-worker', 'sai-4-review-worker']),
  'sai-deep-review': Object.freeze(['sai-5-security-worker', 'sai-6-performance-worker', 'sai-7-accessibility-worker']),
  'sai-archive': Object.freeze(['sai-archive-worker']),
  'sai-backfill': Object.freeze(['sai-backfill-worker']),
  'sai-merge': Object.freeze(['sai-merge-worker']),
  'sai-commit': Object.freeze(['sai-commit-worker']),
});

// Logical pipeline order for the grouped `All` table only. Filtered scope
// views keep today's alphabetical order. Phase 4 keeps `backfill` before
// `archive` as the explicit alphabetical exception.
const ALL_PHASE_ORDER = Object.freeze([
  Object.freeze(['sai-explore', 'sai-plan']),
  Object.freeze(['sai-build', 'sai-direct-build']),
  Object.freeze(['sai-deep-review']),
  Object.freeze(['sai-backfill', 'sai-archive', 'sai-merge', 'sai-commit']),
]);

function entryName(entry) {
  return typeof entry === 'string' ? entry : entry.name;
}

function toTarget(family, entry) {
  return typeof entry === 'string' ? target(family, entry) : entry;
}

function sortedByName(entries) {
  return entries.slice().sort((left, right) => {
    const leftName = entryName(left);
    const rightName = entryName(right);
    return leftName < rightName ? -1 : leftName > rightName ? 1 : 0;
  });
}

function buildBaseChecklistTargets(scope, families) {
  if (scope === 'All') {
    const agents = sortedByName(families.agent || []).map(entry => toTarget('agent', entry));
    const workerByName = new Map();
    for (const entry of (families.worker || [])) {
      workerByName.set(entryName(entry), toTarget('worker', entry));
    }
    const commandByName = new Map();
    for (const entry of (families.command || [])) {
      const name = entryName(entry);
      if (!commandByName.has(name)) commandByName.set(name, toTarget('command', entry));
    }
    const takeCommandBlock = (cmdName) => {
      if (!commandByName.has(cmdName)) return [];
      const rows = [commandByName.get(cmdName)];
      commandByName.delete(cmdName);
      const expected = COMMAND_WORKER_ORDER[cmdName] || [];
      for (const workerName of expected) {
        if (workerByName.has(workerName)) {
          rows.push(workerByName.get(workerName));
          workerByName.delete(workerName);
        }
      }
      return rows;
    };
    const phases = ALL_PHASE_ORDER.map(phase => phase.flatMap(takeCommandBlock));
    // Future commands outside the fixed phases stay alphabetical and join the
    // close phase so the four fixed groups never gain a fifth separator.
    const leftoverRows = [...commandByName.entries()]
      .sort((left, right) => (left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0))
      .flatMap(([cmdName, cmdTarget]) => {
        const rows = [cmdTarget];
        const expected = COMMAND_WORKER_ORDER[cmdName] || [];
        for (const workerName of expected) {
          if (workerByName.has(workerName)) {
            rows.push(workerByName.get(workerName));
            workerByName.delete(workerName);
          }
        }
        return rows;
      });
    const orphanWorkers = [...workerByName.entries()]
      .sort((left, right) => (left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0))
      .map(([, entry]) => entry);
    if (phases.length > 0) {
      phases[phases.length - 1].push(...leftoverRows, ...orphanWorkers);
    }
    const nonEmptyPhases = phases.filter(phase => phase.length > 0);
    const middle = [];
    nonEmptyPhases.forEach((phase, index) => {
      if (index > 0) middle.push({ value: CHECKLIST_SEPARATOR, separator: true, family: 'separator', name: '', label: '' });
      middle.push(...phase);
    });
    const utilities = sortedByName(families.utility || []).map(entry => toTarget('utility', entry));
    // Grouped All table: agents | phased middle block | utilities.
    // Join non-empty groups with a single blank separator row so there is
    // never a leading, trailing, or doubled blank.
    const groups = [agents, middle, utilities].filter(group => group.length > 0);
    if (groups.length <= 1) return groups.length === 0 ? [] : groups[0];
    const result = [];
    groups.forEach((group, index) => {
      if (index > 0) result.push({ value: CHECKLIST_SEPARATOR, separator: true, family: 'separator', name: '', label: '' });
      result.push(...group);
    });
    return result;
  }
  const selectedFamilies = ({ Workers: ['worker'], Agents: ['agent'], Commands: ['command'], Orchestrators: ['command'], Utilities: ['utility'] }[scope] || []);
  return selectedFamilies.flatMap(family => (families[family] || []).slice().sort()
    .map(entry => typeof entry === 'string' ? target(family, entry) : entry));
}

// A Claude Code coordinator row is fixed: it shows as inherited and the navigator never selects it.
function isClaudeCoordinatorTarget(entry) {
  return Boolean(entry) && entry.family === 'command' && isClaudeSessionCoordinator(entry.name);
}

function buildChecklistTargets(scope, families, { harness = 'claude' } = {}) {
  const entries = buildBaseChecklistTargets(scope, families);
  if (harness !== 'claude') return entries;
  return entries.map(entry => (isClaudeCoordinatorTarget(entry) ? { ...entry, fixed: true } : entry));
}

const isSelectableTarget = entry => !entry.separator && !entry.fixed;

function fixedTargetValues(entries) {
  return entries.filter(entry => entry.fixed).map(entry => entry.value);
}

function parseTarget(value) {
  if (value === CHECKLIST_SEPARATOR) return null;
  for (const [family, prefix] of Object.entries(TARGET_PREFIXES)) {
    if (value.startsWith(prefix)) return target(family, value.slice(prefix.length), value);
  }
  return null;
}

function taskContextFor(targetEntry) {
  return TARGET_PROFILE[targetEntry.value]?.context || UNKNOWN_PROFILE_VALUE;
}

function taskDifficultyFor(targetEntry) {
  return TARGET_PROFILE[targetEntry.value]?.difficulty || UNKNOWN_PROFILE_VALUE;
}

function splitFrontmatter(text) {
  const firstLineEnding = text.match(/\r\n|\n|\r/);
  const lineEnding = firstLineEnding === null ? '\n' : firstLineEnding[0];
  const lines = text.split(/\r\n|\n|\r/);
  const trailingLineEnding = lines.at(-1) === '';
  if (trailingLineEnding) lines.pop();
  if (lines[0] !== '---') return null;
  const endIndex = lines.indexOf('---', 1);
  if (endIndex === -1) return null;
  return { lines, endIndex, lineEnding, trailingLineEnding };
}

function patchFrontmatter(text, tunableKeys, settings, { separateVariant = false, passthroughHarness = PASSTHROUGH_HARNESS } = {}) {
  const split = splitFrontmatter(text);
  if (split === null) return null;

  // The `harness:` line is routing, not a model value: a passthrough setting writes it, a model setting removes it, and
  // `keepHarness` or a setting that names no model leaves it as it is.
  const managesHarness = tunableKeys.includes('harness');
  let harnessAction = 'keep';
  if (managesHarness && !settings.keepHarness) {
    if (settings.harness === passthroughHarness) harnessAction = 'write';
    else if (settings.harness === null || settings.model !== undefined) harnessAction = 'remove';
  }

  // OpenCode commands keep their combined model#variant frontmatter. Agents
  // use separate model and variant fields; both accept legacy combined input.
  if (tunableKeys.includes('variant') && separateVariant) {
    const rawModel = settings.model === undefined ? undefined : String(settings.model);
    const hashIndex = rawModel === undefined ? -1 : rawModel.indexOf('#');
    const model = hashIndex === -1 ? rawModel : rawModel.slice(0, hashIndex);
    const variant = settings.variant !== undefined && settings.variant !== ''
      ? String(settings.variant)
      : hashIndex === -1 ? undefined : rawModel.slice(hashIndex + 1) || undefined;
    const kept = [];
    let wroteModel = false;
    let wroteHarness = false;
    // A routing-only setting names no model and no variant: the file keeps both lines as they are.
    const keepsTuning = settings.model === undefined && settings.variant === undefined;
    for (const line of split.lines.slice(1, split.endIndex)) {
      const match = TOP_LEVEL_SCALAR.exec(line);
      if (match && match[1] === 'variant') {
        if (keepsTuning) kept.push(line);
        continue;
      }
      if (match && match[1] === 'harness') {
        if (harnessAction === 'keep') kept.push(line);
        else if (harnessAction === 'write' && !wroteHarness) {
          kept.push(`harness: ${passthroughHarness}`);
          wroteHarness = true;
        }
        continue;
      }
      if (match && match[1] === 'model') {
        if (wroteModel) continue;
        if (keepsTuning) {
          kept.push(line);
          wroteModel = true;
          continue;
        }
        kept.push(`model: ${model === undefined ? match[2].trim().split('#')[0] : model}`);
        if (variant) kept.push(`variant: ${variant}`);
        wroteModel = true;
      } else {
        kept.push(line);
      }
    }
    if (!wroteModel && model !== undefined) {
      kept.push(`model: ${model}`);
      if (variant) kept.push(`variant: ${variant}`);
    }
    if (harnessAction === 'write' && !wroteHarness) kept.push(`harness: ${passthroughHarness}`);
    return [split.lines[0], ...kept, ...split.lines.slice(split.endIndex)]
      .join(split.lineEnding) + (split.trailingLineEnding ? split.lineEnding : '');
  }
  if (tunableKeys.includes('variant')) {
    const selectedModelRaw = settings['model'] !== undefined ? String(settings['model']) : undefined;
    const selectedVariantRaw = settings['variant'] !== undefined ? String(settings['variant']) : undefined;
    let desiredModelValue;
    if (selectedModelRaw !== undefined) {
      if (selectedModelRaw.includes('#')) {
        desiredModelValue = selectedModelRaw;
      } else if (selectedVariantRaw !== undefined && selectedVariantRaw !== '') {
        desiredModelValue = `${selectedModelRaw}#${selectedVariantRaw}`;
      } else {
        desiredModelValue = selectedModelRaw;
      }
    } else {
      let origModel;
      let origVariant;
      for (const line of split.lines.slice(1, split.endIndex)) {
        const m = TOP_LEVEL_SCALAR.exec(line);
        if (!m) continue;
        if (m[1] === 'model' && origModel === undefined) origModel = m[2].trim();
        else if (m[1] === 'variant' && origVariant === undefined) origVariant = m[2].trim();
      }
      if (origModel !== undefined) {
        if (origModel.includes('#')) desiredModelValue = origModel;
        else if (origVariant) desiredModelValue = `${origModel}#${origVariant}`;
        else desiredModelValue = origModel;
      }
    }
    const seen = new Set();
    const patchedFrontmatter = [];
    for (const line of split.lines.slice(1, split.endIndex)) {
      const match = TOP_LEVEL_SCALAR.exec(line);
      if (!match) {
        patchedFrontmatter.push(line);
        continue;
      }
      const key = match[1];
      if (key === 'variant') continue;
      if (key !== 'model') {
        patchedFrontmatter.push(line);
        continue;
      }
      if (desiredModelValue === undefined) {
        patchedFrontmatter.push(line);
        continue;
      }
      if (seen.has('model')) continue;
      patchedFrontmatter.push(`model: ${desiredModelValue}`);
      seen.add('model');
    }
    if (desiredModelValue !== undefined && !seen.has('model')) {
      patchedFrontmatter.push(`model: ${desiredModelValue}`);
    }
    const lines = [
      split.lines[0],
      ...patchedFrontmatter,
      split.lines[split.endIndex],
      ...split.lines.slice(split.endIndex + 1),
    ];
    return lines.join(split.lineEnding) + (split.trailingLineEnding ? split.lineEnding : '');
  }

  const valueKeys = tunableKeys.filter(key => key !== 'harness');
  const selected = new Map(
    valueKeys
      .filter(key => settings[key] !== undefined)
      .map(key => [key, String(settings[key])])
  );
  const seen = new Set();
  const patchedFrontmatter = [];

  for (const line of split.lines.slice(1, split.endIndex)) {
    const match = TOP_LEVEL_SCALAR.exec(line);
    if (!match || !tunableKeys.includes(match[1])) {
      patchedFrontmatter.push(line);
      continue;
    }

    const key = match[1];
    if (key === 'harness') {
      if (harnessAction === 'keep') patchedFrontmatter.push(line);
      else if (harnessAction === 'write' && !seen.has(key)) {
        patchedFrontmatter.push(`harness: ${passthroughHarness}`);
        seen.add(key);
      }
      continue;
    }
    if (!selected.has(key)) {
      if ((key === 'effort' || key === 'variant') && settings.model !== undefined && settings[key] === undefined) continue;
      patchedFrontmatter.push(line);
      continue;
    }
    if (seen.has(key)) continue;
    patchedFrontmatter.push(`${key}: ${selected.get(key)}`);
    seen.add(key);
  }

  for (const key of valueKeys) {
    if (selected.has(key) && !seen.has(key)) {
      patchedFrontmatter.push(`${key}: ${selected.get(key)}`);
    }
  }
  if (harnessAction === 'write' && !seen.has('harness')) patchedFrontmatter.push(`harness: ${passthroughHarness}`);

  const lines = [
    split.lines[0],
    ...patchedFrontmatter,
    split.lines[split.endIndex],
    ...split.lines.slice(split.endIndex + 1),
  ];
  return lines.join(split.lineEnding) + (split.trailingLineEnding ? split.lineEnding : '');
}

function temporarySiblingPath(destination) {
  const suffix = `${process.pid}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  return `${destination}.tmp.${suffix}`;
}

function atomicReplace(destination, content) {
  const temporary = temporarySiblingPath(destination);
  try {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(temporary, content, 'utf8');
    fs.renameSync(temporary, destination);
    return null;
  } catch (error) {
    try {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    } catch {
      // Temporary cleanup is best effort; the original destination is never removed.
    }
    return error;
  }
}

function materializationFailure(agentName, diagnostic) {
  return { status: 'persistence-failed', agent: agentName, diagnostic };
}

function materializeLocalOverride({
  agentName,
  settings,
  projectPath,
  globalAgentRoot,
  globalCommandRoot,
  harness,
  family = 'worker',
}) {
  const familyDirectory = family === 'command' || family === 'utility' ? 'commands' : 'agents';
  const localDirectory = harness === 'claude'
    ? path.join(projectPath, '.claude', familyDirectory)
    : path.join(projectPath, '.opencode', familyDirectory);
  const destination = path.join(localDirectory, `${agentName}.md`);
  const tunableKeys = harness === 'claude' ? CLAUDE_TUNABLE_KEYS : OPENCODE_TUNABLE_KEYS;
  const destinationExists = fs.existsSync(destination);

  let currentText;
  try {
    if (destinationExists) {
      currentText = fs.readFileSync(destination, 'utf8');
    } else {
      // A Claude Code command has no installed copy to start from: its source carries unrendered placeholders, so
      // the project wrapper must exist (created by `setup <dir>`) before a setting can be written to it.
      if (harness === 'claude' && familyDirectory === 'commands') {
        return {
          status: 'skipped',
          agent: agentName,
          reason: 'missing-project-wrapper',
          diagnostic: `Skipped ${agentName}: its project wrapper is missing; run setup for this project first.`,
        };
      }
      const sourceRoot = family === 'command' || family === 'utility' ? globalCommandRoot : globalAgentRoot;
      const source = path.join(sourceRoot, `${agentName}.md`);
      if (!fs.existsSync(source)) {
        return {
          status: 'skipped',
          agent: agentName,
          reason: 'missing-source',
          diagnostic: `Skipped ${agentName}: installed source is unavailable.`,
        };
      }
      currentText = fs.readFileSync(source, 'utf8');
    }
  } catch (error) {
    return materializationFailure(
      agentName,
      `Unable to read the ${destinationExists ? 'project-local target' : 'installed target'} for ${agentName}: ${error.message}`
    );
  }

  const patchedText = patchFrontmatter(currentText, tunableKeys, settings, {
    separateVariant: harness === 'opencode' && familyDirectory === 'agents',
    passthroughHarness: PASSTHROUGH_TARGET[harness],
  });
  if (patchedText === null) {
    return materializationFailure(agentName, `Target ${agentName} has no valid frontmatter block.`);
  }

  const writeError = atomicReplace(destination, patchedText);
  if (writeError !== null) {
    return materializationFailure(
      agentName,
      `Unable to persist ${destination}: ${writeError.message}`
    );
  }

  return { status: 'persisted', agent: agentName, destination };
}

function enumerateProjectionTargets(packageRoot, loadManifest, harness) {
  const manifest = loadManifest(packageRoot);
  const families = { worker: [], agent: [], command: [], utility: [] };
  for (const projection of manifest.projections) {
    if (!projection.harnesses.includes(harness)) continue;
    const name = path.basename(projection.destination.path, '.md');
    if (projection.destination.class === 'agents') {
      families[projection.matrix && projection.matrix.kind === 'agent' ? 'worker' : 'agent'].push(name);
    }
  }
  for (const name of enumerateCommands(packageRoot, loadManifest, harness)) {
    if (SKILL_LAUNCHER_NAMES.includes(name)) continue;
    families[UTILITY_NAMES.includes(name) ? 'utility' : 'command'].push(name);
  }
  for (const family of Object.keys(families)) families[family] = [...new Set(families[family])].sort();
  return families;
}

function enumerateWorkers(packageRoot, loadManifest, harness) {
  return enumerateProjectionTargets(packageRoot, loadManifest, harness).worker;
}

function readFrontmatterSettings(filePath, harness) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const split = splitFrontmatter(fs.readFileSync(filePath, 'utf8'));
    if (!split) return null;
    const values = {};
    for (const line of split.lines.slice(1, split.endIndex)) {
      const match = TOP_LEVEL_SCALAR.exec(line);
      if (match && ['model', 'effort', 'variant'].includes(match[1])) values[match[1]] = match[2].trim();
    }
    if (!values.model) return null;
    if (harness === 'claude') {
      const tuning = values['effort'];
      return `anthropic/${values.model}${tuning ? ` (${tuning})` : ''}`;
    }
    // OpenCode agents use separate fields; commands use a combined model value.
    // Read both shapes to show the effective setting of older local overrides.
    let baseModel = values.model;
    let variant;
    const hashIndex = baseModel.indexOf('#');
    if (hashIndex !== -1) {
      variant = baseModel.slice(hashIndex + 1).trim();
      baseModel = baseModel.slice(0, hashIndex).trim();
      if (variant === '') variant = undefined;
    } else if (values.variant) {
      variant = values.variant;
    }
    return `${baseModel}${variant ? ` (${variant})` : ''}`;
  } catch {
    return null;
  }
}

// The value of the top-level `harness:` key in the frontmatter of a Claude Code agent file, or null when there is none.
function readHarnessLine(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const split = splitFrontmatter(fs.readFileSync(filePath, 'utf8'));
    if (!split) return null;
    for (const line of split.lines.slice(1, split.endIndex)) {
      const match = TOP_LEVEL_SCALAR.exec(line);
      if (match && match[1] === 'harness') return match[2].trim().replace(/^(['"])(.*)\1$/, '$2');
    }
    return null;
  } catch {
    return null;
  }
}

// Whether the agent file the harness resolves for an eligible row (the project file first, then the user-global one)
// routes the agent to the other harness.
function isPassthroughRow(targetEntry, projectPath, globalAgentRoot, { harnessKey = 'claude' } = {}) {
  if (!isPassthroughEligible(targetEntry, harnessKey)) return false;
  const local = path.join(projectPath, `.${harnessKey}`, 'agents', `${targetEntry.name}.md`);
  const file = fs.existsSync(local) ? local : (globalAgentRoot ? path.join(globalAgentRoot, `${targetEntry.name}.md`) : null);
  return file !== null && readHarnessLine(file) === PASSTHROUGH_TARGET[harnessKey];
}

// The SETTING of a passthrough row: the model and variant of the same-named OpenCode agent, read when the menu draws.
function passthroughSetting(targetEntry, projectPath, opencodeAgentRoot) {
  const setting = readFrontmatterSettings(path.join(projectPath, '.opencode', 'agents', `${targetEntry.name}.md`), 'opencode')
    || (opencodeAgentRoot ? readFrontmatterSettings(path.join(opencodeAgentRoot, `${targetEntry.name}.md`), 'opencode') : null);
  return `-> opencode: ${setting || '(unresolved)'}`;
}

// The SETTING of a Claude Code passthrough row: the model and effort of the same-named Claude Code agent.
function claudePassthroughSetting(targetEntry, projectPath, claudeAgentRoot) {
  const setting = readFrontmatterSettings(path.join(projectPath, '.claude', 'agents', `${targetEntry.name}.md`), 'claude')
    || (claudeAgentRoot ? readFrontmatterSettings(path.join(claudeAgentRoot, `${targetEntry.name}.md`), 'claude') : null);
  return `-> claude: ${setting || '(unresolved)'}`;
}

function effectiveSetting(targetEntry, projectPath, globalAgentRoot, globalCommandRoot, harness, opencodeAgentRoot, claudeAgentRoot) {
  if (harness === 'claude' && opencodeAgentRoot !== undefined && isPassthroughRow(targetEntry, projectPath, globalAgentRoot)) {
    // The OpenCode root is resolved only when a passthrough row needs it; a function defers that resolution.
    return passthroughSetting(targetEntry, projectPath, typeof opencodeAgentRoot === 'function' ? opencodeAgentRoot() : opencodeAgentRoot);
  }
  if (harness === 'opencode' && claudeAgentRoot !== undefined && isPassthroughRow(targetEntry, projectPath, globalAgentRoot, { harnessKey: 'opencode' })) {
    return claudePassthroughSetting(targetEntry, projectPath, typeof claudeAgentRoot === 'function' ? claudeAgentRoot() : claudeAgentRoot);
  }
  const directory = targetEntry.family === 'command' || targetEntry.family === 'utility' ? 'commands' : 'agents';
  const localRoot = harness === 'claude' ? path.join(projectPath, '.claude', directory) : path.join(projectPath, '.opencode', directory);
  const globalRoot = directory === 'commands' ? globalCommandRoot : globalAgentRoot;
  return readFrontmatterSettings(path.join(localRoot, `${targetEntry.name}.md`), harness)
    || readFrontmatterSettings(path.join(globalRoot, `${targetEntry.name}.md`), harness)
    || 'unavailable';
}

// The (provider, model) of an effective setting such as `anthropic/opus (xhigh)` or `opencode-go/model`: the
// effort or variant suffix is removed and the value splits at the first `/`. `unavailable` has no pair.
function warmingPairFromSetting(setting) {
  const value = setting.replace(/ \([^)]*\)$/, '').replace(/#.*$/, '').trim();
  const slash = value.indexOf('/');
  return slash <= 0 || slash === value.length - 1 ? null : { provider: value.slice(0, slash), model: value.slice(slash + 1) };
}

// The guided warming pairs, grouped by harness and deduplicated within each: the `agent` role takes the commands
// and utilities of that harness, the `subagent` role its workers and helpers (agents), from the effective
// `model` frontmatter. A pair used by both harnesses appears in both groups.
function guidedWarmingPairs({ projectPath, packageRoot, loadManifest = loadInstallManifest, roots }) {
  const found = {};
  const sources = { agent: ['command', 'utility'], subagent: ['worker', 'agent'] };
  for (const [harness, agentRoot, commandRoot] of roots) {
    const byRole = { agent: new Map(), subagent: new Map() };
    const families = enumerateProjectionTargets(packageRoot, loadManifest, harness);
    for (const [role, roleFamilies] of Object.entries(sources)) {
      for (const family of roleFamilies) {
        for (const name of families[family]) {
          // Claude Code coordinators run on the session model and declare no model, so only utilities seed the warming pair.
          if (harness === 'claude' && family === 'command') continue;
          const pair = warmingPairFromSetting(effectiveSetting(target(family, name), projectPath, agentRoot, commandRoot, harness));
          if (pair) byRole[role].set(`${pair.provider}/${pair.model}`, pair);
        }
      }
    }
    found[harness] = Object.fromEntries(Object.entries(byRole).map(([role, pairs]) => [role, [...pairs.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, pair]) => pair)]));
  }
  return found;
}

function localOverridePath(targetEntry, projectPath, harness) {
  const family = typeof targetEntry === 'string' ? 'worker' : (targetEntry.family || 'worker');
  const name = typeof targetEntry === 'string' ? targetEntry : targetEntry.name;
  const directory = family === 'command' || family === 'utility' ? 'commands' : 'agents';
  const base = harness === 'claude'
    ? path.join(projectPath, '.claude', directory)
    : path.join(projectPath, '.opencode', directory);
  return path.join(base, `${name}.md`);
}

function localOverrideExists(targetEntry, projectPath, harness) {
  try {
    return fs.existsSync(localOverridePath(targetEntry, projectPath, harness));
  } catch {
    return false;
  }
}

function factorySetting(targetEntry, projectPath, globalAgentRoot, globalCommandRoot, harness) {
  const directory = targetEntry.family === 'command' || targetEntry.family === 'utility' ? 'commands' : 'agents';
  const globalRoot = directory === 'commands' ? globalCommandRoot : globalAgentRoot;
  if (!globalRoot) return 'unavailable';
  return readFrontmatterSettings(path.join(globalRoot, `${targetEntry.name}.md`), harness)
    || 'unavailable';
}

function resetLocalOverrideToFactory({
  agentName,
  projectPath,
  globalAgentRoot,
  globalCommandRoot,
  harness,
  family = 'worker',
}) {
  const familyDirectory = family === 'command' || family === 'utility' ? 'commands' : 'agents';
  const localDirectory = harness === 'claude'
    ? path.join(projectPath, '.claude', familyDirectory)
    : path.join(projectPath, '.opencode', familyDirectory);
  const destination = path.join(localDirectory, `${agentName}.md`);
  const sourceRoot = family === 'command' || family === 'utility' ? globalCommandRoot : globalAgentRoot;
  const source = sourceRoot ? path.join(sourceRoot, `${agentName}.md`) : null;
  const tunableKeys = harness === 'claude' ? CLAUDE_TUNABLE_KEYS : OPENCODE_TUNABLE_KEYS;
  const factoryKeys = harness === 'claude' ? CLAUDE_MODEL_KEYS : ['model', 'variant'];

  if (!fs.existsSync(destination)) {
    return {
      status: 'skipped',
      agent: agentName,
      reason: 'missing-local',
      diagnostic: `Skipped ${agentName}: project-local override is unavailable.`,
    };
  }

  if (!source || !fs.existsSync(source)) {
    return {
      status: 'skipped',
      agent: agentName,
      reason: 'missing-source',
      diagnostic: `Skipped ${agentName}: installed source is unavailable.`,
    };
  }

  let globalText;
  try {
    globalText = fs.readFileSync(source, 'utf8');
  } catch {
    return {
      status: 'skipped',
      agent: agentName,
      reason: 'missing-source',
      diagnostic: `Skipped ${agentName}: installed source is unavailable.`,
    };
  }

  let localText;
  try {
    localText = fs.readFileSync(destination, 'utf8');
  } catch (error) {
    return materializationFailure(
      agentName,
      `Unable to read the project-local target for ${agentName}: ${error.message}`
    );
  }

  const globalSplit = splitFrontmatter(globalText);
  if (globalSplit === null) {
    return {
      status: 'skipped',
      agent: agentName,
      reason: 'missing-source',
      diagnostic: `Skipped ${agentName}: installed source is unavailable.`,
    };
  }

  const factorySettings = {};
  for (const line of globalSplit.lines.slice(1, globalSplit.endIndex)) {
    const match = TOP_LEVEL_SCALAR.exec(line);
    if (match && factoryKeys.includes(match[1]) && !(match[1] in factorySettings)) {
      const value = match[2].trim();
      if (value !== '') factorySettings[match[1]] = value;
    }
  }

  if (!factorySettings.model) {
    return {
      status: 'skipped',
      agent: agentName,
      reason: 'missing-source',
      diagnostic: `Skipped ${agentName}: installed source is unavailable.`,
    };
  }

  // The factory definition carries no `harness:` line, so a reset removes the user-owned routing line too.
  const patchedText = patchFrontmatter(localText, tunableKeys, factorySettings, {
    separateVariant: harness === 'opencode' && familyDirectory === 'agents',
    passthroughHarness: PASSTHROUGH_TARGET[harness],
  });
  if (patchedText === null) {
    return materializationFailure(agentName, `Target ${agentName} has no valid frontmatter block.`);
  }

  const writeError = atomicReplace(destination, patchedText);
  if (writeError !== null) {
    return materializationFailure(
      agentName,
      `Unable to persist ${destination}: ${writeError.message}`
    );
  }

  return { status: 'persisted', agent: agentName, destination };
}

function isConcreteClaudeCatalogValue(value) {
  return typeof value === 'string'
    && value !== ''
    && !/^<[^>]+>$/.test(value);
}

function matchesIncludePattern(fileName, include) {
  if (!Array.isArray(include) || include.length === 0) return true;
  return include.some(pattern => {
    const expression = pattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    return new RegExp(`^${expression}$`).test(fileName);
  });
}

function enumerateCommands(packageRoot, loadManifest, harness) {
  const names = [];
  const seen = new Set();
  const commandSources = loadManifest(packageRoot).projections
    .filter(projection => projection.destination.class === 'commands' && projection.harnesses.includes(harness))
    .map(projection => ({ source: projection.source, include: projection.include }));
  for (const { source, include } of commandSources) {
    const sourceDir = path.join(packageRoot, source);
    if (!fs.existsSync(sourceDir)) continue;
    for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
      if (!entry.isFile() || !matchesIncludePattern(entry.name, include)) continue;
      const name = path.basename(entry.name, '.md');
      if (!name.startsWith('sai-')) continue;
      if (!seen.has(name)) {
        seen.add(name);
        names.push(name);
      }
    }
  }
  return names.sort();
}

function buildClaudeSettingsEntries(settingsCatalog) {
  if (settingsCatalog === null || !Array.isArray(settingsCatalog.models)) return [];
  const entries = [];
  for (const modelEntry of settingsCatalog.models) {
    if (!modelEntry || !isConcreteClaudeCatalogValue(modelEntry.model)) continue;

    if (modelEntry.efforts === undefined) {
      entries.push({ display: modelEntry.model, model: modelEntry.model });
      continue;
    }

    if (!Array.isArray(modelEntry.efforts)) continue;
    for (const effort of modelEntry.efforts) {
      if (!isConcreteClaudeCatalogValue(effort)) continue;
      entries.push({
        display: `${modelEntry.model}${COMBINED_ENTRY_DELIMITER}${effort}`,
        model: modelEntry.model,
        effort,
      });
    }
  }
  return entries;
}

function isClaudeSettingsPair(settingsCatalog, settings) {
  if (!settings || typeof settings.model !== 'string') return false;
  const hasEffort = Object.prototype.hasOwnProperty.call(settings, 'effort');
  const isSelectable = buildClaudeSettingsEntries(settingsCatalog)
    .some(entry => entry.model === settings.model
      && (entry.effort === undefined
        ? !hasEffort
        : hasEffort && entry.effort === settings.effort));
  if (isSelectable) return true;

  const legacySettings = settingsCatalog && Array.isArray(settingsCatalog.legacySettings)
    ? settingsCatalog.legacySettings
    : [];
  return !hasEffort && legacySettings.some(entry => entry
    && entry.model === settings.model
    && !Object.prototype.hasOwnProperty.call(entry, 'effort'));
}

// A routing-only setting: it writes the `harness:` line and no model value.
function isPassthroughSetting(settings, target = PASSTHROUGH_HARNESS) {
  return Boolean(settings) && settings.harness === target && settings.model === undefined;
}

async function selectClaudeSettings(subsetLabel, promptChoice, settingsCatalog, { offerPassthrough = false } = {}) {
  const entries = buildClaudeSettingsEntries(settingsCatalog);
  if (entries.length === 0) return null;
  const models = [...new Set(entries.map(entry => entry.model))];
  const options = offerPassthrough ? [OPENCODE_PASSTHROUGH_LABEL, ...models] : models;
  for (;;) {
    const model = await promptChoice(`Model for ${subsetLabel}:`, options);
    if (model === BACK) return BACK;
    if (model === null) return CANCELLED;
    if (offerPassthrough && model === OPENCODE_PASSTHROUGH_LABEL) return { harness: PASSTHROUGH_HARNESS };
    if (!models.includes(model)) return null;

    const modelEntries = entries.filter(entry => entry.model === model);
    const efforts = modelEntries.map(entry => entry.effort === undefined
      ? 'Default (no effort)' : entry.effort);
    const effort = await promptChoice(`Effort for ${subsetLabel}:`, efforts);
    if (effort === BACK) continue;
    if (effort === null) return CANCELLED;
    const selected = modelEntries[efforts.indexOf(effort)];
    if (selected === undefined) return null;
    return selected.effort === undefined
      ? { model: selected.model }
      : { model: selected.model, effort: selected.effort };
  }
}

function buildVariantDisplayOptions(variants) {
  const options = [{ display: NO_VARIANT_LABEL, value: NO_VARIANT }];
  for (const variant of variants) {
    let display = variant;
    let attempt = 0;
    while (options.some(option => option.display === display)) {
      attempt += 1;
      display = attempt === 1 ? `${variant} (variant)` : `${variant} (variant ${attempt})`;
    }
    options.push({ display, value: variant });
  }
  return options;
}

function defaultRunCommand(executable, args, {
  platform = process.platform,
  spawn = childProcess.spawn,
  env = process.env,
  signal,
  cleanupTimeoutMs = OPENCODE_CLEANUP_TIMEOUT_MS,
  kill = process.kill,
} = {}) {
  let command = executable;
  let commandArgs = args;
  const options = { env, detached: platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true };
  if (platform === 'win32') {
    const script = '$commandArgs = @((ConvertFrom-Json -InputObject $env:SAI_COMMAND_ARGS)); '
      + '& $env:SAI_COMMAND_EXECUTABLE @commandArgs; exit $LASTEXITCODE';
    command = 'powershell.exe';
    commandArgs = [
      '-NoLogo',
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      script,
    ];
    options.env = {
      ...env,
      SAI_COMMAND_EXECUTABLE: executable,
      SAI_COMMAND_ARGS: JSON.stringify(args),
    };
  }
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new Error('Query cancelled.')); return; }
    let child;
    try { child = spawn(command, commandArgs, options); } catch (error) { reject(error); return; }
    let stdout = '';
    let stderr = '';
    let settled = false;
    let rootExited = false;
    function finish(error, status) {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', abort);
      if (error) reject(error);
      else resolve({ stdout, stderr, status });
    }
    function abort() {
      // The PID/group belongs to this query only; never search for OpenCode by name.
      let cleanup;
      let completed = false;
      let failing = false;
      let treeTerminated = false;
      let poll;
      const timer = setTimeout(() => {
        fail('termination deadline expired');
      }, cleanupTimeoutMs);
      function done(failure) {
        if (completed) return;
        completed = true;
        clearTimeout(timer);
        clearTimeout(poll);
        child.removeListener('exit', onRootExit);
        cleanup?.removeListener('close', onCleanupClose);
        cleanup?.removeListener('error', onCleanupError);
        // A stopped helper may still emit an error. It must not run cleanup again.
        cleanup?.on('error', () => {});
        cleanup?.unref();
        child.stdout?.destroy();
        child.stderr?.destroy();
        child.unref();
        const error = new Error(failure ? `OpenCode query cleanup failed: ${failure}. Owned descendants may still be running.` : 'Query cancelled.');
        if (failure) error.cleanupFailure = error.message;
        finish(error);
      }
      function onRootExit() {
        if (treeTerminated) done();
      }
      function confirmTermination() {
        treeTerminated = true;
        // A successful termination helper can close before Node delivers the
        // root's exit event. Keep its handle and the cleanup deadline until then.
        if (rootExited || !child.pid) done();
      }
      function fail(reason) {
        if (completed || failing) return;
        failing = true;
        try { cleanup?.kill('SIGKILL'); } catch { /* The helper itself may have exited. */ }
        // ChildProcess tracks exit state; never send a fallback to an exited root.
        if (!rootExited) {
          try { child.kill('SIGKILL'); } catch { /* Tree failure is still reported. */ }
        }
        done(reason);
      }
      function onCleanupClose(code) {
        if (completed || failing) return;
        if (code === 0) confirmTermination();
        else fail(`taskkill exited with status ${code}`);
      }
      function onCleanupError(error) { fail(`taskkill could not run: ${error.message}`); }
      function checkGroup() {
        if (completed) return;
        try { kill(-child.pid, 0); }
        catch (error) {
          if (error.code === 'ESRCH') { confirmTermination(); return; }
          fail(`cannot confirm owned process group termination: ${error.message}`);
          return;
        }
        poll = setTimeout(checkGroup, Math.min(20, cleanupTimeoutMs));
      }
      child.once('exit', onRootExit);
      if (!child.pid) { confirmTermination(); return; }
      if (platform === 'win32') {
        try {
          cleanup = spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
          cleanup.once('close', onCleanupClose);
          cleanup.once('error', onCleanupError);
        } catch (error) { onCleanupError(error); }
      } else {
        try { kill(-child.pid, 'SIGKILL'); }
        catch (error) {
          if (error.code === 'ESRCH') { confirmTermination(); return; }
          fail(`cannot terminate owned process group: ${error.message}`);
          return;
        }
        checkGroup();
      }
    }
    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', chunk => { if (!settled) stdout += chunk; });
    child.stderr?.on('data', chunk => { if (!settled) stderr += chunk; });
    child.once('exit', () => { rootExited = true; });
    child.once('error', error => { if (!signal?.aborted) finish(error); });
    child.once('close', status => { rootExited = true; if (!signal?.aborted) finish(null, status); });
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
  });
}

async function queryOpencode(args, label, runCommand, {
  queryTimeoutMs = OPENCODE_QUERY_TIMEOUT_MS,
  cleanupTimeoutMs = OPENCODE_CLEANUP_TIMEOUT_MS,
  waitControls = queryWaitControls,
} = {}) {
  const controller = new AbortController();
  const stopControls = waitControls(label, controller);
  let timer;
  let cleanupTimer;
  let onAbort;
  let closed = false;
  try {
    const pending = Promise.resolve().then(() => runCommand('opencode', args, { signal: controller.signal, cleanupTimeoutMs }));
    const cancelled = new Promise(resolve => {
      onAbort = () => {
        // Injected runners may ignore AbortSignal. Ignore their late result and
        // cap their cleanup wait as well as the native runner's process cleanup.
        const done = (failure) => {
          if (closed) return;
          closed = true;
          const detail = failure ? ` ${failure}` : '';
          if (controller.signal.reason === 'timeout') {
            resolve({ status: 'failed', diagnostic: `${label} timed out after ${queryTimeoutMs} ms.${detail}` });
          } else if (controller.signal.reason === 'input-closed') {
            resolve({ status: 'failed', diagnostic: `Terminal input closed during OpenCode discovery.${detail}` });
          } else {
            if (failure) console.error(`Post-setup customization: ${failure}`);
            resolve(controller.signal.reason === BACK ? BACK : CANCELLED);
          }
        };
        // The native runner has its own bounded cleanup. Leave one scheduler
        // turn for its outcome before reporting an uncooperative injected runner.
        cleanupTimer = setTimeout(() => {
          cleanupTimer = setTimeout(() => done('OpenCode query cleanup failed: termination could not be confirmed before the cleanup deadline. Owned descendants may still be running.'), 0);
        }, cleanupTimeoutMs);
        pending.then(() => done(), error => done(error.cleanupFailure || 'OpenCode query cleanup failed: runner did not confirm process termination.'));
      };
      controller.signal.addEventListener('abort', onAbort, { once: true });
      if (controller.signal.aborted) onAbort();
    });
    timer = setTimeout(() => controller.abort('timeout'), queryTimeoutMs);
    return await Promise.race([
      pending.then(value => controller.signal.aborted ? cancelled : value,
        error => { if (controller.signal.aborted) return cancelled; throw error; }),
      cancelled,
    ]);
  } finally {
    closed = true;
    clearTimeout(timer);
    clearTimeout(cleanupTimer);
    controller.signal.removeEventListener('abort', onAbort);
    stopControls();
  }
}

function parseModelCatalog(stdout) {
  const entries = [];
  for (const rawLine of stdout.split('\n')) {
    const line = rawLine.trim();
    if (line === '') continue;
    const slashIndex = line.indexOf('/');
    if (slashIndex === -1) throw new Error(`Malformed model catalog line (missing '/'): ${line}`);
    const provider = line.slice(0, slashIndex);
    const model = line.slice(slashIndex + 1);
    if (provider === '' || model === '') {
      throw new Error(`Malformed model catalog line (empty provider or model side): ${line}`);
    }
    entries.push({ provider, model });
  }
  return entries;
}

function parseApiModelList(stdout) {
  if (typeof stdout !== 'string') {
    throw new Error('Model list output is not a string');
  }
  let text = stdout.includes('\0') ? stdout.replace(/\0/g, '') : stdout;
  text = text.trim();
  if (text.length > 0 && text.charCodeAt(0) === 0xFEFF) {
    text = text.slice(1);
  }
  if (text.startsWith('ï»¿')) {
    text = text.slice(3);
  }
  text = text.trim();
  if (text === '') {
    throw new Error('Empty model list output');
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`Unparseable model list output: ${error.message}`);
  }
  const list = Array.isArray(parsed)
    ? parsed
    : (parsed !== null && typeof parsed === 'object' && Array.isArray(parsed.data) ? parsed.data : null);
  if (list === null) {
    throw new Error('Model list output has no data array');
  }
  return list;
}

function extractApiVariants(modelList, provider, model) {
  if (!Array.isArray(modelList)) return null;
  const entry = modelList.find(item => item !== null
    && typeof item === 'object'
    && item.providerID === provider
    && item.id === model);
  if (!entry) return null;
  const variants = entry.variants;
  if (!Array.isArray(variants)) return [];
  const ids = [];
  for (const variant of variants) {
    if (variant !== null && typeof variant === 'object' && typeof variant.id === 'string' && variant.id !== '') {
      ids.push(variant.id);
    } else if (typeof variant === 'string' && variant !== '') {
      ids.push(variant);
    }
  }
  return ids;
}

async function opencodeSelectSettings(subsetLabel, promptChoice, runCommand, queryOptions, { offerPassthrough = false } = {}) {
  let catalogOutcome;
  try {
    catalogOutcome = await queryOpencode(['models'], 'Querying OpenCode models', runCommand, queryOptions);
  } catch (error) {
    return { status: 'failed', diagnostic: `Unable to query OpenCode models: ${error.message}` };
  }
  if (catalogOutcome === BACK || catalogOutcome === CANCELLED || catalogOutcome?.status === 'failed') return catalogOutcome;
  if (catalogOutcome.status !== 0) {
    const detail = typeof catalogOutcome.stderr === 'string' ? catalogOutcome.stderr.trim() : '';
    return { status: 'failed', diagnostic: `Unable to query OpenCode models: ${detail || `exit status ${catalogOutcome.status}`}` };
  }

  let catalog;
  try {
    catalog = parseModelCatalog(catalogOutcome.stdout);
  } catch (error) {
    return { status: 'failed', diagnostic: `Invalid OpenCode model catalog: ${error.message}` };
  }
  if (catalog.length === 0) return { status: 'failed', diagnostic: 'OpenCode model catalog is empty.' };

  const providers = [];
  for (const entry of catalog) {
    if (!providers.includes(entry.provider)) providers.push(entry.provider);
  }

  // Provider, model and variant form a dependent chain: stepping back from one
  // screen re-opens the previous one with the catalog already in hand, and
  // stepping back off the provider screen hands control to the caller.
  // Variants come from a single cached `opencode api model.list` source,
  // fetched once per setup run and reused for every selected model.
  let screen = 'provider';
  let provider = null;
  let model = null;
  let cachedModelList = null;
  let cachedAvailable = null;

  for (;;) {
    if (screen === 'provider') {
      const options = offerPassthrough ? [CLAUDE_PASSTHROUGH_LABEL, ...providers] : providers;
      const chosen = await promptChoice(`Provider for ${subsetLabel}:`, options);
      if (chosen === BACK) return BACK;
      if (chosen === null) return CANCELLED;
      if (offerPassthrough && chosen === CLAUDE_PASSTHROUGH_LABEL) return { harness: CLAUDE_PASSTHROUGH_HARNESS };
      if (!providers.includes(chosen)) return null;
      provider = chosen;
      screen = 'model';
      continue;
    }

    if (screen === 'model') {
      const models = catalog.filter(entry => entry.provider === provider).map(entry => entry.model);
      const chosen = await promptChoice(`Model for ${subsetLabel}:`, models);
      if (chosen === BACK) {
        screen = 'provider';
        continue;
      }
      if (chosen === null) return CANCELLED;
      if (!models.includes(chosen)) return null;
      model = chosen;
      screen = 'variant';
      continue;
    }

    const identity = `${provider}/${model}`;

    if (cachedAvailable === null) {
      let apiOutcome;
      try {
        apiOutcome = await queryOpencode(['api', 'model.list'], 'Querying OpenCode model variants', runCommand, queryOptions);
      } catch (error) {
        return { status: 'failed', diagnostic: `Unable to query OpenCode model variants: ${error.message}` };
      }
      if (apiOutcome === BACK) { screen = 'model'; continue; }
      if (apiOutcome === CANCELLED || apiOutcome?.status === 'failed') return apiOutcome;
      if (apiOutcome.status !== 0) {
        const detail = typeof apiOutcome.stderr === 'string' ? apiOutcome.stderr.trim() : '';
        return { status: 'failed', diagnostic: `Unable to query OpenCode model variants: ${detail || `exit status ${apiOutcome.status}`}` };
      }
      try {
        cachedModelList = parseApiModelList(apiOutcome.stdout);
        cachedAvailable = true;
      } catch (error) {
        return { status: 'failed', diagnostic: `Invalid OpenCode model variant list: ${error.message}` };
      }
    }

    let variants = [];
    if (cachedAvailable === true) {
      try {
        const extracted = extractApiVariants(cachedModelList, provider, model);
        variants = extracted === null ? [] : extracted;
      } catch {
        variants = [];
      }
    } else {
      variants = [];
    }
    if (variants.length === 0) return { model: identity };

    const variantOptions = buildVariantDisplayOptions(variants);
    const selectedDisplay = await promptChoice(
      `Variant for ${identity}:`,
      variantOptions.map(option => option.display)
    );
    if (selectedDisplay === BACK) {
      screen = 'model';
      continue;
    }
    if (selectedDisplay === null) return CANCELLED;
    const selected = variantOptions.find(option => option.display === selectedDisplay);
    if (selected === undefined || selected.value === NO_VARIANT) {
      return selected === undefined ? null : { model: identity };
    }
    return { model: identity, variant: selected.value };
  }
}

function createClaudeAdapter({
  projectPath = process.cwd(),
  packageRoot = DEFAULT_PACKAGE_ROOT,
  globalAgentRoot = DEFAULT_CLAUDE_GLOBAL_AGENT_ROOT,
  globalCommandRoot = DEFAULT_CLAUDE_COMMAND_SOURCE_ROOT,
  loadManifest: loadManifestOverride = loadInstallManifest,
  promptChoice = promptSelect,
  settingsCatalog = CLAUDE_SETTINGS_CATALOG,
  opencodeGlobalAgentRoot,
  checkOpencodeAgents = opencodeDispatch.checkAgents,
} = {}) {
  // The OpenCode agent root is resolved once, and only when a passthrough row or an apply needs it.
  let opencodeAgentRootValue;
  const opencodeAgentRoot = () => {
    if (opencodeAgentRootValue === undefined) {
      opencodeAgentRootValue = opencodeGlobalAgentRoot !== undefined ? opencodeGlobalAgentRoot : defaultOpencodeGlobalAgentRoot();
    }
    return opencodeAgentRootValue;
  };
  return {
    enumerateWorkers: () => enumerateWorkers(packageRoot, loadManifestOverride, 'claude'),
    enumerateCommands: () => enumerateCommands(packageRoot, loadManifestOverride, 'claude'),
    enumerateTargets: () => enumerateProjectionTargets(packageRoot, loadManifestOverride, 'claude'),
    effectiveSetting: (targetEntry) => (isClaudeCoordinatorTarget(targetEntry)
      ? SESSION_INHERITED_LABEL
      : effectiveSetting(targetEntry, projectPath, globalAgentRoot, globalCommandRoot, 'claude', opencodeAgentRoot)),
    // Whether the agent file of an eligible row routes through opencode today; the preset save records it.
    isPassthrough: (targetEntry) => isPassthroughRow(targetEntry, projectPath, globalAgentRoot),
    // One opencode probe for every named agent: `{ [agent]: cause | null }` (see `opencode-dispatch.js` `checkAgents`).
    checkPassthrough: (agentNames) => checkOpencodeAgents(agentNames, { cwd: projectPath }),
    factorySetting: (targetEntry) => (isClaudeCoordinatorTarget(targetEntry)
      ? SESSION_INHERITED_LABEL
      : factorySetting(targetEntry, projectPath, globalAgentRoot, globalCommandRoot, 'claude')),
    localOverrideExists: (targetEntry) => localOverrideExists(targetEntry, projectPath, 'claude'),
    resetLocalOverride: (target) => {
      const family = typeof target === 'string' ? 'worker' : (target.family || 'worker');
      const targetName = typeof target === 'string' ? target : target.name;
      return resetLocalOverrideToFactory({
        agentName: targetName,
        projectPath,
        globalAgentRoot,
        globalCommandRoot,
        harness: 'claude',
        family,
      });
    },
    selectSettings: (subsetLabel, { offerPassthrough = false } = {}) => selectClaudeSettings(subsetLabel, promptChoice, settingsCatalog, { offerPassthrough }),
    createLocalOverride: (target, settings) => {
      const family = typeof target === 'string' ? 'worker' : target.family;
      const targetName = typeof target === 'string' ? target : target.name;
      if (settings && settings.harness === PASSTHROUGH_HARNESS && !isPassthroughEligible(target)) {
        return materializationFailure(targetName, `${OPENCODE_PASSTHROUGH_LABEL} applies only to agent files; ${targetName} is not eligible.`);
      }
      if (!isPassthroughSetting(settings) && !isClaudeSettingsPair(settingsCatalog, settings)) {
        return materializationFailure(targetName, 'Selected Claude settings are not present in the settings catalog.');
      }
      return materializeLocalOverride({
        agentName: targetName,
        settings,
        projectPath,
        globalAgentRoot,
        globalCommandRoot,
        harness: 'claude',
        family,
      });
    },
  };
}

function createOpencodeAdapter({
  projectPath = process.cwd(),
  packageRoot = DEFAULT_PACKAGE_ROOT,
  globalAgentRoot,
  globalCommandRoot,
  claudeGlobalAgentRoot,
  loadManifest: loadManifestOverride = loadInstallManifest,
  promptChoice = promptSelect,
  runCommand = defaultRunCommand,
  queryTimeoutMs = OPENCODE_QUERY_TIMEOUT_MS,
  cleanupTimeoutMs = OPENCODE_CLEANUP_TIMEOUT_MS,
  waitControls = queryWaitControls,
  checkClaudeAgents = claudeDispatch.checkAgents,
} = {}) {
  const effectiveAgentRoot = globalAgentRoot !== undefined ? globalAgentRoot : defaultOpencodeGlobalAgentRoot();
  const effectiveCommandRoot = globalCommandRoot !== undefined ? globalCommandRoot : defaultOpencodeGlobalCommandRoot();
  // The Claude Code agent root is resolved once, and only when a passthrough row or an apply needs it.
  let claudeAgentRootValue;
  const claudeAgentRoot = () => {
    if (claudeAgentRootValue === undefined) {
      claudeAgentRootValue = claudeGlobalAgentRoot !== undefined ? claudeGlobalAgentRoot : path.join(resolveGlobalRoot('claude'), 'agents');
    }
    return claudeAgentRootValue;
  };
  return {
    enumerateWorkers: () => enumerateWorkers(packageRoot, loadManifestOverride, 'opencode'),
    enumerateCommands: () => enumerateCommands(packageRoot, loadManifestOverride, 'opencode'),
    enumerateTargets: () => enumerateProjectionTargets(packageRoot, loadManifestOverride, 'opencode'),
    effectiveSetting: (targetEntry) => effectiveSetting(targetEntry, projectPath, effectiveAgentRoot, effectiveCommandRoot, 'opencode', undefined, claudeAgentRoot),
    // Whether the worker file of an eligible row routes through Claude Code today; the preset save records it.
    isPassthrough: (targetEntry) => isPassthroughRow(targetEntry, projectPath, effectiveAgentRoot, { harnessKey: 'opencode' }),
    // One Claude Code probe for every named worker: `{ [agent]: cause | null }` (see `claude-dispatch.js` `checkAgents`).
    // The probe reads `<harness root>/agents/<name>.md`, so the agents directory configured here is converted back.
    checkPassthrough: (agentNames) => checkClaudeAgents(agentNames, { cwd: projectPath, harnessRoot: path.dirname(claudeAgentRoot()) }),
    factorySetting: (targetEntry) => factorySetting(targetEntry, projectPath, effectiveAgentRoot, effectiveCommandRoot, 'opencode'),
    localOverrideExists: (targetEntry) => localOverrideExists(targetEntry, projectPath, 'opencode'),
    resetLocalOverride: (target) => {
      const family = typeof target === 'string' ? 'worker' : (target.family || 'worker');
      const targetName = typeof target === 'string' ? target : target.name;
      return resetLocalOverrideToFactory({
        agentName: targetName,
        projectPath,
        globalAgentRoot: effectiveAgentRoot,
        globalCommandRoot: effectiveCommandRoot,
        harness: 'opencode',
        family,
      });
    },
    selectSettings: (subsetLabel, { offerPassthrough = false } = {}) => opencodeSelectSettings(subsetLabel, promptChoice, runCommand, { queryTimeoutMs, cleanupTimeoutMs, waitControls }, { offerPassthrough }),
    createLocalOverride: (target, settings) => {
      const family = typeof target === 'string' ? 'worker' : target.family;
      const targetName = typeof target === 'string' ? target : target.name;
      if (isPassthroughSetting(settings, CLAUDE_PASSTHROUGH_HARNESS) && !isPassthroughEligible(target, 'opencode')) {
        return materializationFailure(targetName, `${CLAUDE_PASSTHROUGH_LABEL} applies only to worker files; ${targetName} is not eligible.`);
      }
      if (!isPassthroughSetting(settings, CLAUDE_PASSTHROUGH_HARNESS)
          && (!settings || typeof settings.model !== 'string' || settings.model === ''
            || (settings.variant !== undefined && typeof settings.variant !== 'string'))) {
        return materializationFailure(targetName, 'Selected OpenCode settings are invalid.');
      }
      return materializeLocalOverride({
        agentName: targetName,
        settings,
        projectPath,
        globalAgentRoot: effectiveAgentRoot,
        globalCommandRoot: effectiveCommandRoot,
        harness: 'opencode',
        family,
      });
    },
  };
}

function defaultPromptInput(question) {
  const readline = require('readline');
  try {
    if (typeof prepareLineInput === 'function') prepareLineInput(process.stdin);
  } catch {
    // Cooked-mode restore is best effort; readline still owns its own errors.
  }
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function resolvePresetPath(presetDir, name) {
  if (typeof name !== 'string') return { ok: false, error: 'Preset name must be text.' };
  const trimmed = name.trim();
  if (trimmed === '') return { ok: false, error: 'Preset name is required.' };
  let candidate;
  try {
    candidate = path.resolve(presetDir, `${trimmed}.json`);
  } catch (error) {
    return { ok: false, error: error && error.message ? error.message : 'Invalid preset name.' };
  }
  const resolvedDir = path.resolve(presetDir);
  if (candidate !== resolvedDir && !candidate.startsWith(resolvedDir + path.sep)) {
    return { ok: false, error: `Invalid preset name "${trimmed}": stays inside presets/ with no directory escape.` };
  }
  return { ok: true, name: trimmed, path: candidate };
}

function listPresetNames(presetDir) {
  const names = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith('.json')) {
        try {
          const rel = path.relative(presetDir, full);
          if (rel === '' || rel.startsWith('..')) continue;
          const withoutExt = rel.slice(0, -'.json'.length).split(path.sep).join('/');
          if (withoutExt !== '') names.push(withoutExt);
        } catch {
          continue;
        }
      }
    }
  };
  try {
    if (!fs.existsSync(presetDir)) return [];
    walk(presetDir);
  } catch {
    return [];
  }
  return names.sort();
}

function isPlainPresetObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isValidPresetEntry(entry, harnessKey) {
  if (!isPlainPresetObject(entry)) return false;
  if (typeof entry.model !== 'string' || entry.model.trim() === '') return false;
  if (harnessKey === 'claude') {
    if ('effort' in entry && (typeof entry.effort !== 'string' || entry.effort.trim() === '')) return false;
    // `harness` is the passthrough state of the agent: `"opencode"` routes it, `null` does not.
    if ('harness' in entry && entry.harness !== PASSTHROUGH_HARNESS && entry.harness !== null) return false;
    return true;
  }
  if ('variant' in entry && (typeof entry.variant !== 'string' || entry.variant.trim() === '')) return false;
  // The opencode form records the inverse route: `"claude"` routes the worker, `null` does not.
  if ('harness' in entry && entry.harness !== CLAUDE_PASSTHROUGH_HARNESS && entry.harness !== null) return false;
  return true;
}

function effectiveRawSetting(targetEntry, projectPath, globalAgentRoot, globalCommandRoot, harnessKey) {
  const directory = targetEntry.family === 'command' || targetEntry.family === 'utility' ? 'commands' : 'agents';
  const localRoot = harnessKey === 'claude'
    ? path.join(projectPath, '.claude', directory)
    : path.join(projectPath, '.opencode', directory);
  const globalRoot = directory === 'commands' ? globalCommandRoot : globalAgentRoot;
  const tunableKeys = harnessKey === 'claude' ? ['model', 'effort'] : ['model', 'variant', 'harness'];
  const tryRead = (filePath) => {
    try {
      if (!filePath || !fs.existsSync(filePath)) return null;
      const text = fs.readFileSync(filePath, 'utf8');
      const split = splitFrontmatter(text);
      if (!split) return null;
      const values = {};
      for (const line of split.lines.slice(1, split.endIndex)) {
        const match = TOP_LEVEL_SCALAR.exec(line);
        if (match && tunableKeys.includes(match[1]) && !(match[1] in values)) {
          const value = match[2].trim();
          if (value !== '') values[match[1]] = value;
        }
      }
      if (!values.model) return null;
      if (harnessKey === 'opencode') {
        // Split the canonical single-line `model: <id>#<variant>` back into the
        // logical `{model, variant}` pair so preset JSON keeps the separate form.
        // Legacy separated `variant:` lines are accepted for migration.
        const hashIndex = values.model.indexOf('#');
        if (hashIndex !== -1) {
          const base = values.model.slice(0, hashIndex).trim();
          const hashVariant = values.model.slice(hashIndex + 1).trim();
          if (!base) return null;
          const out = { model: base };
          if (hashVariant !== '') out.variant = hashVariant;
          return out;
        }
      }
      return values;
    } catch {
      return null;
    }
  };
  return tryRead(path.join(localRoot, `${targetEntry.name}.md`))
    || tryRead(globalRoot ? path.join(globalRoot, `${targetEntry.name}.md`) : null)
    || null;
}

function formatRawSetting(raw, harnessKey) {
  if (!raw || typeof raw.model !== 'string' || raw.model === '') return 'unavailable';
  if (harnessKey === 'claude') {
    return `anthropic/${raw.model}${raw.effort ? ` (${raw.effort})` : ''}${raw.harness === PASSTHROUGH_HARNESS ? ' -> opencode' : ''}`;
  }
  return `${raw.model}${raw.variant ? ` (${raw.variant})` : ''}${raw.harness === CLAUDE_PASSTHROUGH_HARNESS ? ' -> claude' : ''}`;
}

function allTableHeader(nameWidth) {
  return [
    `${MODEL_TABLE_INDENT}${'TYPE'.padEnd(MODEL_TABLE_TYPE_WIDTH)}${MODEL_TABLE_GUTTER}${'TARGET'.padEnd(nameWidth)}${MODEL_TABLE_GUTTER}${MODEL_TABLE_CONTEXT_HEADER}${MODEL_TABLE_GUTTER}${MODEL_TABLE_DIFFICULTY_HEADER}${MODEL_TABLE_GUTTER}SETTING`,
    `${MODEL_TABLE_INDENT}${'─'.repeat(MODEL_TABLE_TYPE_WIDTH)}${MODEL_TABLE_GUTTER}${'─'.repeat(nameWidth)}${MODEL_TABLE_GUTTER}${'─'.repeat(MODEL_TABLE_CONTEXT_WIDTH)}${MODEL_TABLE_GUTTER}${'─'.repeat(MODEL_TABLE_DIFFICULTY_WIDTH)}${MODEL_TABLE_GUTTER}${'─'.repeat('SETTING'.length)}`,
  ];
}

function modelTableRow(entry, nameWidth, setting) {
  return `${displayFamily(entry.family).padEnd(MODEL_TABLE_TYPE_WIDTH)}${MODEL_TABLE_GUTTER}${entry.name.padEnd(nameWidth)}${MODEL_TABLE_GUTTER}${taskContextFor(entry).padEnd(MODEL_TABLE_CONTEXT_WIDTH)}${MODEL_TABLE_GUTTER}${taskDifficultyFor(entry).padEnd(MODEL_TABLE_DIFFICULTY_WIDTH)}${MODEL_TABLE_GUTTER}${setting}`;
}

function skippedOutcome(reason, diagnostics = []) {
  return { status: 'skipped', reason, skippedAgents: [], diagnostics };
}

async function runPostSetupMenuInternal({
  projectPath = process.cwd(),
  packageRoot = DEFAULT_PACKAGE_ROOT,
  claudeGlobalAgentRoot = DEFAULT_CLAUDE_GLOBAL_AGENT_ROOT,
  opencodeGlobalAgentRoot,
  claudeGlobalCommandRoot = DEFAULT_CLAUDE_COMMAND_SOURCE_ROOT,
  opencodeGlobalCommandRoot,
  claudePresetDir,
  opencodePresetDir,
  isTTY = process.stdin.isTTY,
  promptChoice: selectChoice = promptSelect,
  promptChecklist: selectChecklist = installFlowPromptChecklist,
  promptInput = defaultPromptInput,
} = {}) {
  const effectiveOpencodeAgentRoot = opencodeGlobalAgentRoot !== undefined ? opencodeGlobalAgentRoot : defaultOpencodeGlobalAgentRoot();
  const effectiveOpencodeCommandRoot = opencodeGlobalCommandRoot !== undefined ? opencodeGlobalCommandRoot : defaultOpencodeGlobalCommandRoot();
  const effectiveClaudePresetDir = claudePresetDir !== undefined
    ? claudePresetDir
    : path.join(path.dirname(claudeGlobalAgentRoot), 'sai', 'presets');
  const effectiveOpencodePresetDir = opencodePresetDir !== undefined
    ? opencodePresetDir
    : path.join(path.dirname(effectiveOpencodeAgentRoot), 'sai', 'presets');
  if (!isTTY) return skippedOutcome('non-tty');
  const promptChoice = async (...args) => {
    const choice = selectChoice === promptSelect
      ? await promptSelect(args[0], args[1], args[2], args[3], true, args[4])
      : await selectChoice(...args);
    if (choice === INPUT_CLOSED) throw new Error('Terminal input closed while waiting for a menu selection.');
    return choice;
  };
  const promptChecklist = async (...args) => {
    const outcome = await selectChecklist(...args);
    if (outcome && outcome.status === 'input-closed') throw new Error('Terminal input closed while waiting for a menu selection.');
    return outcome;
  };

  const settingsEditor = createSettingsEditor({ projectPath, packageRoot, promptChoice, promptInput });
  // The entry the cursor returns to when a topic hands control back to the menu that opened it.
  let mainMenuCursor;
  let modelMenuCursor;
  const retainedTargets = new Map();
  for (;;) {
    let screen = 'menu';
    let adapter = null;
    let harness = null;
    let scope = null;
    let selectedTargets = null;
    let settings = null;
    let mode = null;

    for (;;) {
      if (screen === 'menu') {
        // The options are computed on each draw: the `Telemetry` row shows the value on disk.
        const options = mainMenuOptions(settingsEditor.rowText(TELEMETRY_ID));
        const action = await promptChoice(
          MAIN_MENU_TITLE,
          options,
          undefined,
          null,
          { initial: mainMenuCursor === undefined ? undefined : options[mainMenuCursor] },
        );
        if (action === BACK) continue;
        if (action === null || action === EXIT_ENTRY) return skippedOutcome('cancelled');
        // Coming back from a topic, the cursor returns to its entry.
        mainMenuCursor = options.indexOf(action);
        if (action === MODEL_CUSTOMIZATION_ENTRY) {
          screen = 'model-menu';
          continue;
        }
        const section = { [LANGUAGE_SETTINGS_ENTRY]: LANGUAGE_IDS, [BACKLOG_PR_SETTINGS_ENTRY]: BACKLOG_PR_IDS, [EXPERT_AGENT_SETTINGS_ENTRY]: EXPERT_IDS }[action];
        if (section) {
          const outcome = await settingsEditor.runSection({ title: `${action}:`, ids: section });
          if (outcome.status === 'interrupted') return skippedOutcome('cancelled');
          continue;
        }
        if (typeof action === 'string' && action.startsWith('Telemetry')) {
          const outcome = await settingsEditor.editSetting(TELEMETRY_ID);
          if (outcome.status === 'interrupted') return skippedOutcome('cancelled');
          continue;
        }
        if (action === CACHE_WARMING_ENTRY) {
          const outcome = await runWarmingSetup({
            projectPath,
            pairs: guidedWarmingPairs({
              projectPath,
              packageRoot,
              roots: [
                ['claude', claudeGlobalAgentRoot, claudeGlobalCommandRoot],
                ['opencode', effectiveOpencodeAgentRoot, effectiveOpencodeCommandRoot],
              ],
            }),
            promptChoice,
            promptInput,
          });
          if (outcome.status === 'discarded') return skippedOutcome('cancelled');
          continue;
        }
        return skippedOutcome('cancelled');
      }

      if (screen === 'model-menu') {
        const modelAction = await promptChoice('Model customization:', [...MODEL_MENU_OPTIONS], undefined, undefined, { initial: modelMenuCursor });
        if (modelAction === BACK) {
          screen = 'menu';
          continue;
        }
        if (modelAction === null || !Object.hasOwn(MODEL_ACTION_MODES, modelAction)) return skippedOutcome('cancelled');
        modelMenuCursor = modelAction;
        mode = MODEL_ACTION_MODES[modelAction];
        screen = 'harness';
        continue;
      }

      if (screen === 'harness') {
        const chosen = await promptChoice('Choose a harness:', HARNESS_OPTIONS);
        if (chosen === BACK) {
          screen = 'model-menu';
          continue;
        }
        if (chosen === null) return skippedOutcome('cancelled');
        if (chosen !== 'OpenCode' && chosen !== 'Claude Code') return skippedOutcome('cancelled');
        harness = chosen;
        if (mode === 'reset') screen = 'reset-targets';
        else if (mode === 'save-preset') screen = 'save-preset';
        else if (mode === 'load-preset') screen = 'load-preset';
        else screen = 'scope';
        continue;
      }

      if (screen === 'save-preset') {
        adapter = harness === 'OpenCode'
          ? module.exports.createOpencodeAdapter({
            projectPath,
            packageRoot,
            globalAgentRoot: effectiveOpencodeAgentRoot,
            globalCommandRoot: effectiveOpencodeCommandRoot,
            claudeGlobalAgentRoot,
            promptChoice,
          })
          : module.exports.createClaudeAdapter({
            projectPath,
            packageRoot,
            globalAgentRoot: claudeGlobalAgentRoot,
            globalCommandRoot: claudeGlobalCommandRoot,
            promptChoice,
          });
        const harnessKey = harness === 'OpenCode' ? 'opencode' : 'claude';
        const presetDir = harness === 'OpenCode' ? effectiveOpencodePresetDir : effectiveClaudePresetDir;
        const presetGlobalAgentRoot = harness === 'OpenCode' ? effectiveOpencodeAgentRoot : claudeGlobalAgentRoot;
        const presetGlobalCommandRoot = harness === 'OpenCode' ? effectiveOpencodeCommandRoot : claudeGlobalCommandRoot;
        const presetFamilies = typeof adapter.enumerateTargets === 'function'
          ? adapter.enumerateTargets()
          : {
            worker: typeof adapter.enumerateWorkers === 'function' ? adapter.enumerateWorkers() : [],
            agent: [],
            command: typeof adapter.enumerateCommands === 'function' ? adapter.enumerateCommands() : [],
            utility: [],
          };
        const presetAllEntries = buildChecklistTargets('All', presetFamilies, { harness: harnessKey });
        const presetSelectable = presetAllEntries.filter(isSelectableTarget);
        if (presetSelectable.length === 0) {
          console.log('No customization targets are available for the selected scope.');
          screen = 'harness';
          continue;
        }
        const rawName = await promptInput('Preset name: ');
        if (rawName === BACK) {
          screen = 'harness';
          continue;
        }
        if (rawName === null || rawName === undefined) return skippedOutcome('cancelled');
        const trimmedName = typeof rawName === 'string' ? rawName.trim() : '';
        if (trimmedName === '') {
          console.log('Preset name is required.');
          screen = 'harness';
          continue;
        }
        const resolved = resolvePresetPath(presetDir, trimmedName);
        if (!resolved.ok) {
          console.error(`Invalid preset name: ${resolved.error}`);
          screen = 'harness';
          continue;
        }
        const presetNameWidth = Math.max(...presetAllEntries.map(entry => entry.name.length));
        if (/^\[sai-default\]-/i.test(path.basename(resolved.path))) {
          console.error('The prefix "[sai-default]-" is reserved for SAI defaults, which are replaced on every installation. Enter another name for your personal preset.');
          continue;
        }
        const presetHeader = allTableHeader(presetNameWidth);
        const presetLabels = presetAllEntries.map((entry) => {
          if (entry.separator) return '';
          let setting = 'unavailable';
          try {
            if (typeof adapter.effectiveSetting === 'function') {
              setting = adapter.effectiveSetting(entry) || 'unavailable';
            }
          } catch {
            setting = 'unavailable';
          }
          if (typeof setting !== 'string' || setting === '') setting = 'unavailable';
          return modelTableRow(entry, presetNameWidth, setting);
        });
        console.log(`Preset "${resolved.name}" will capture ${presetSelectable.length} models:`);
        for (const line of presetHeader) console.log(line);
        for (const label of presetLabels) {
          if (label === '') console.log('');
          else console.log(`${MODEL_TABLE_INDENT}${label}`);
        }
        const saveConfirm = await promptChoice(`Save preset "${resolved.name}" with the above models?`, ['Yes', 'No']);
        if (saveConfirm === BACK) {
          screen = 'harness';
          continue;
        }
        if (saveConfirm === null) return skippedOutcome('cancelled');
        if (saveConfirm !== 'Yes') {
          screen = 'menu';
          mode = null;
          harness = null;
          adapter = null;
          continue;
        }
        let presetExists = false;
        try {
          presetExists = fs.existsSync(resolved.path);
        } catch {
          presetExists = false;
        }
        if (presetExists) {
          const overwriteConfirm = await promptChoice(`Preset "${resolved.name}" already exists. Overwrite?`, ['Yes', 'No']);
          if (overwriteConfirm === BACK) {
            screen = 'harness';
            continue;
          }
          if (overwriteConfirm === null) return skippedOutcome('cancelled');
          if (overwriteConfirm !== 'Yes') {
            screen = 'menu';
            mode = null;
            harness = null;
            adapter = null;
            continue;
          }
        }
        const presetData = {};
        for (const entry of presetSelectable) {
          const raw = effectiveRawSetting(entry, projectPath, presetGlobalAgentRoot, presetGlobalCommandRoot, harnessKey);
          if (raw === null) continue;
          if (harnessKey === 'claude') {
            const filtered = { model: raw.model };
            if (raw.effort) filtered.effort = raw.effort;
            // Every new Claude Code entry records whether the agent routes through opencode.
            filtered.harness = typeof adapter.isPassthrough === 'function' && adapter.isPassthrough(entry) ? PASSTHROUGH_HARNESS : null;
            presetData[entry.value] = filtered;
          } else {
            const filtered = { model: raw.model };
            if (raw.variant) filtered.variant = raw.variant;
            // Every new opencode entry records whether the worker routes through Claude Code.
            filtered.harness = typeof adapter.isPassthrough === 'function' && adapter.isPassthrough(entry) ? CLAUDE_PASSTHROUGH_HARNESS : null;
            presetData[entry.value] = filtered;
          }
        }
        const presetText = `${JSON.stringify(presetData, null, 2)}\n`;
        const presetWriteError = atomicReplace(resolved.path, presetText);
        if (presetWriteError !== null) {
          const diagnostic = `Unable to save preset "${resolved.name}": ${presetWriteError.message}`;
          console.error(`Post-setup customization: ${diagnostic}`);
          return { status: 'persistence-failed', failedAgents: [], diagnostics: [diagnostic] };
        }
        console.log(`Saved preset "${resolved.name}" (${Object.keys(presetData).length} models).`);
        screen = 'menu';
        mode = null;
        harness = null;
        adapter = null;
        continue;
      }

      if (screen === 'load-preset') {
        adapter = harness === 'OpenCode'
          ? module.exports.createOpencodeAdapter({
            projectPath,
            packageRoot,
            globalAgentRoot: effectiveOpencodeAgentRoot,
            globalCommandRoot: effectiveOpencodeCommandRoot,
            claudeGlobalAgentRoot,
            promptChoice,
          })
          : module.exports.createClaudeAdapter({
            projectPath,
            packageRoot,
            globalAgentRoot: claudeGlobalAgentRoot,
            globalCommandRoot: claudeGlobalCommandRoot,
            promptChoice,
          });
        const harnessKey = harness === 'OpenCode' ? 'opencode' : 'claude';
        const presetDir = harness === 'OpenCode' ? effectiveOpencodePresetDir : effectiveClaudePresetDir;
        const presetGlobalAgentRoot = harness === 'OpenCode' ? effectiveOpencodeAgentRoot : claudeGlobalAgentRoot;
        const presetGlobalCommandRoot = harness === 'OpenCode' ? effectiveOpencodeCommandRoot : claudeGlobalCommandRoot;
        const presetNames = listPresetNames(presetDir);
        if (presetNames.length === 0) {
          console.log(harness === 'OpenCode' ? 'No presets saved for OpenCode.' : 'No presets saved for Claude Code.');
          screen = 'harness';
          continue;
        }
        const chosenPreset = await promptChoice('Choose a preset:', presetNames);
        if (chosenPreset === BACK) {
          screen = 'harness';
          continue;
        }
        if (chosenPreset === null) return skippedOutcome('cancelled');
        if (!presetNames.includes(chosenPreset)) return skippedOutcome('cancelled');
        const resolved = resolvePresetPath(presetDir, chosenPreset);
        if (!resolved.ok) {
          console.error(`Invalid preset name: ${resolved.error}`);
          screen = 'harness';
          continue;
        }
        let parsedPreset;
        try {
          parsedPreset = require('./audit-name-migration').migratePreset(JSON.parse(fs.readFileSync(resolved.path, 'utf8')));
        } catch (error) {
          console.error(`Unable to load preset "${chosenPreset}": corrupt or invalid preset JSON reports an error and applies nothing partial.${error && error.message ? ` (${error.message})` : ''}`);
          screen = 'menu';
          mode = null;
          harness = null;
          adapter = null;
          continue;
        }
        if (parsedPreset === null || typeof parsedPreset !== 'object' || Array.isArray(parsedPreset)) {
          console.error(`Unable to load preset "${chosenPreset}": corrupt preset (expected an object) and applies nothing partial.`);
          screen = 'menu';
          mode = null;
          harness = null;
          adapter = null;
          continue;
        }
        const loadFamilies = typeof adapter.enumerateTargets === 'function'
          ? adapter.enumerateTargets()
          : {
            worker: typeof adapter.enumerateWorkers === 'function' ? adapter.enumerateWorkers() : [],
            agent: [],
            command: typeof adapter.enumerateCommands === 'function' ? adapter.enumerateCommands() : [],
            utility: [],
          };
        const loadAllEntries = buildChecklistTargets('All', loadFamilies, { harness: harnessKey });
        // Fixed Claude Code coordinator keys are not known values: an older preset's entries for them are ignored.
        const loadSelectable = loadAllEntries.filter(isSelectableTarget);
        if (loadSelectable.length === 0) {
          console.log('No customization targets are available for the selected scope.');
          screen = 'harness';
          continue;
        }
        const knownValues = new Set(loadSelectable.map(entry => entry.value));
        let presetCorruptEntry = null;
        for (const [key, value] of Object.entries(parsedPreset)) {
          if (!knownValues.has(key)) continue;
          if (!isValidPresetEntry(value, harnessKey)) {
            presetCorruptEntry = key;
            break;
          }
        }
        if (presetCorruptEntry !== null) {
          console.error(`Unable to load preset "${chosenPreset}": corrupt preset entry for "${presetCorruptEntry}" and applies nothing partial.`);
          screen = 'menu';
          mode = null;
          harness = null;
          adapter = null;
          continue;
        }
        const presetKnown = {};
        for (const [key, value] of Object.entries(parsedPreset)) {
          if (!knownValues.has(key)) continue;
          if (harnessKey === 'claude') {
            const filtered = { model: value.model };
            if (typeof value.effort === 'string' && value.effort !== '') filtered.effort = value.effort;
            // A saved passthrough state writes or removes the `harness:` line; an older entry without it leaves the line
            // as it is. Only agent files can be routed, so the state of a command row is not applied.
            const loadEntry = loadSelectable.find(candidate => candidate.value === key);
            if (!('harness' in value) || !isPassthroughEligible(loadEntry)) filtered.keepHarness = true;
            else filtered.harness = value.harness;
            presetKnown[key] = filtered;
          } else {
            const filtered = { model: value.model };
            if (typeof value.variant === 'string' && value.variant !== '') filtered.variant = value.variant;
            // The opencode form applies the same rule on its worker rows.
            const loadEntry = loadSelectable.find(candidate => candidate.value === key);
            if (!('harness' in value) || !isPassthroughEligible(loadEntry, 'opencode')) filtered.keepHarness = true;
            else filtered.harness = value.harness;
            presetKnown[key] = filtered;
          }
        }
        const loadNameWidth = Math.max(...loadAllEntries.map(entry => entry.name.length));
        const loadHeader = allTableHeader(loadNameWidth);
        const loadLabels = loadAllEntries.map((entry) => {
          if (entry.separator) return '';
          if (entry.fixed) return modelTableRow(entry, loadNameWidth, SESSION_INHERITED_LABEL);
          let raw = presetKnown[entry.value] || null;
          if (!raw) {
            try {
              raw = effectiveRawSetting(entry, projectPath, presetGlobalAgentRoot, presetGlobalCommandRoot, harnessKey);
            } catch {
              raw = null;
            }
          }
          const setting = formatRawSetting(raw, harnessKey);
          return modelTableRow(entry, loadNameWidth, setting);
        });
        console.log(`Preset "${chosenPreset}" will apply to current project (${Object.keys(presetKnown).length} models):`);
        for (const line of loadHeader) console.log(line);
        for (const label of loadLabels) {
          if (label === '') console.log('');
          else console.log(`${MODEL_TABLE_INDENT}${label}`);
        }
        const applyConfirm = await promptChoice(`Apply preset "${chosenPreset}" to current project?`, ['Yes', 'No']);
        if (applyConfirm === BACK) {
          screen = 'harness';
          continue;
        }
        if (applyConfirm === null) return skippedOutcome('cancelled');
        if (applyConfirm !== 'Yes') {
          screen = 'menu';
          mode = null;
          harness = null;
          adapter = null;
          continue;
        }
        const loadFailed = [];
        const loadDiagnostics = [];
        for (const entry of loadSelectable) {
          const presetEntry = presetKnown[entry.value];
          if (!presetEntry) continue;
          let loadResult;
          try {
            loadResult = adapter.createLocalOverride(entry, presetEntry);
          } catch (error) {
            loadResult = {
              status: 'persistence-failed',
              agent: entry.name,
              diagnostic: error && error.message ? error.message : `Target ${entry.name} has no valid frontmatter block.`,
            };
          }
          if (loadResult.status === 'persisted') continue;
          if (loadResult.status === 'skipped') {
            loadDiagnostics.push(loadResult.diagnostic || `Skipped ${entry.name}: installed source is unavailable.`);
            continue;
          }
          if (loadResult.status !== 'persistence-failed') {
            throw new Error(`Unexpected local override outcome for ${entry.name}: ${loadResult.status}`);
          }
          if (typeof loadResult.diagnostic !== 'string' || loadResult.diagnostic === '') {
            throw new Error(`Persistence failure for ${entry.name} did not include a diagnostic.`);
          }
          loadFailed.push(entry.name);
          loadDiagnostics.push(loadResult.diagnostic);
        }
        const loadHarnessKey = harness === 'OpenCode' ? 'opencode' : 'claude';
        warnPassthroughUnavailable(adapter, loadSelectable.filter(entry => presetKnown[entry.value]
          && presetKnown[entry.value].harness === PASSTHROUGH_TARGET[loadHarnessKey]
          && !loadFailed.includes(entry.name)), loadHarnessKey);
        for (const diagnostic of loadDiagnostics) {
          console.error(`Post-setup customization: ${diagnostic}`);
        }
        if (loadFailed.length > 0) {
          return { status: 'persistence-failed', failedAgents: loadFailed, diagnostics: loadDiagnostics };
        }
        console.log(`Applied preset "${chosenPreset}" to current project.`);
        screen = 'menu';
        mode = null;
        harness = null;
        adapter = null;
        continue;
      }

      if (screen === 'scope') {
        const chosen = await promptChoice('Choose a customization scope:', SCOPE_OPTIONS);
        if (chosen === BACK) {
          screen = 'harness';
          continue;
        }
        if (chosen === null) return skippedOutcome('cancelled');
        if (!SCOPE_OPTIONS.includes(chosen)) return skippedOutcome('cancelled');
        scope = chosen;
        screen = 'targets';
        continue;
      }

      if (screen === 'reset-targets') {
        adapter = harness === 'OpenCode'
          ? module.exports.createOpencodeAdapter({
            projectPath,
            packageRoot,
            globalAgentRoot: effectiveOpencodeAgentRoot,
            globalCommandRoot: effectiveOpencodeCommandRoot,
            claudeGlobalAgentRoot,
            promptChoice,
          })
          : module.exports.createClaudeAdapter({
            projectPath,
            packageRoot,
            globalAgentRoot: claudeGlobalAgentRoot,
            globalCommandRoot: claudeGlobalCommandRoot,
            promptChoice,
          });
        const resetFamilies = typeof adapter.enumerateTargets === 'function'
          ? adapter.enumerateTargets()
          : {
            worker: typeof adapter.enumerateWorkers === 'function' ? adapter.enumerateWorkers() : [],
            agent: [],
            command: typeof adapter.enumerateCommands === 'function' ? adapter.enumerateCommands() : [],
            utility: [],
          };
        const allResetEntries = buildChecklistTargets('All', resetFamilies, { harness: harness === 'OpenCode' ? 'opencode' : 'claude' });
        let resetEntries = allResetEntries;
        if (typeof adapter.localOverrideExists === 'function') {
          const kept = [];
          for (const entry of allResetEntries) {
            if (entry.separator || entry.fixed) {
              kept.push(entry);
              continue;
            }
            let exists = false;
            try {
              exists = adapter.localOverrideExists(entry);
            } catch {
              exists = false;
            }
            if (exists) kept.push(entry);
          }
          const pruned = [];
          for (const entry of kept) {
            if (entry.separator) {
              if (pruned.length === 0) continue;
              if (pruned[pruned.length - 1].separator) continue;
              pruned.push(entry);
            } else {
              pruned.push(entry);
            }
          }
          while (pruned.length > 0 && pruned[pruned.length - 1].separator) pruned.pop();
          resetEntries = pruned;
        }
        const selectableReset = resetEntries.filter(isSelectableTarget);
        if (selectableReset.length === 0) {
          console.log('No project-local model overrides exist for the selected harness.');
          screen = 'harness';
          continue;
        }
        const resetNameWidth = Math.max(...resetEntries.map(entry => entry.name.length));
        const resetHeader = allTableHeader(resetNameWidth);
        const resetLabels = resetEntries.map((entry) => {
          if (entry.separator) return '';
          let setting = 'unavailable';
          try {
            if (typeof adapter.factorySetting === 'function') {
              setting = adapter.factorySetting(entry) || 'unavailable';
            } else if (typeof adapter.effectiveSetting === 'function') {
              setting = adapter.effectiveSetting(entry) || 'unavailable';
            }
          } catch {
            setting = 'unavailable';
          }
          if (typeof setting !== 'string' || setting === '') setting = 'unavailable';
          return modelTableRow(entry, resetNameWidth, setting);
        });
        const resetTargets = resetEntries.map(entry => entry.value);
        const resetSelection = await promptChecklist(
          resetTargets,
          selectableReset.map(entry => entry.value),
          undefined,
          MODEL_CHECKLIST_LEGEND,
          { preventEmptyConfirm: true, displayOptions: resetLabels, header: resetHeader, toggleAll: true, groupHeaders: fixedTargetValues(resetEntries) },
        );
        if (!resetSelection || resetSelection.status === 'cancelled') return skippedOutcome('cancelled');
        if (resetSelection.status === 'non-interactive') return skippedOutcome('non-tty');
        if (resetSelection.status === 'back') {
          screen = 'harness';
          continue;
        }
        if (resetSelection.status !== 'confirmed') return skippedOutcome('cancelled');
        selectedTargets = Array.isArray(resetSelection.items)
          ? resetSelection.items.map(value => parseTarget(value)).filter(Boolean)
          : [];
        if (selectedTargets.length === 0) {
          screen = 'reset-targets';
          continue;
        }
        break;
      }

      if (screen === 'targets') {
        adapter = harness === 'OpenCode'
          ? module.exports.createOpencodeAdapter({
            projectPath,
            packageRoot,
            globalAgentRoot: effectiveOpencodeAgentRoot,
            globalCommandRoot: effectiveOpencodeCommandRoot,
            claudeGlobalAgentRoot,
            promptChoice,
          })
          : module.exports.createClaudeAdapter({
            projectPath,
            packageRoot,
            globalAgentRoot: claudeGlobalAgentRoot,
            globalCommandRoot: claudeGlobalCommandRoot,
            promptChoice,
          });
        const families = typeof adapter.enumerateTargets === 'function'
          ? adapter.enumerateTargets()
          : {
            worker: typeof adapter.enumerateWorkers === 'function' ? adapter.enumerateWorkers() : [],
            agent: [],
            command: typeof adapter.enumerateCommands === 'function' ? adapter.enumerateCommands() : [],
            utility: [],
          };
        const targetEntries = buildChecklistTargets(scope, families, { harness: harness === 'OpenCode' ? 'opencode' : 'claude' });
        const targets = targetEntries.map(entry => entry.value);
        if (targets.length === 0) {
          console.log('No customization targets are available for the selected scope.');
          screen = 'scope';
          continue;
        }
        const selectableEntries = targetEntries.filter(isSelectableTarget);
        const nameWidth = Math.max(...targetEntries.map(entry => entry.name.length));
        const header = allTableHeader(nameWidth);
        const labels = targetEntries.map((entry) => {
          if (entry.separator) return '';
          const setting = typeof adapter.effectiveSetting === 'function'
            ? adapter.effectiveSetting(entry)
            : 'unavailable';
          return modelTableRow(entry, nameWidth, setting);
        });

        const selection = await promptChecklist(
          targets,
          retainedTargets.get(`${harness}:${scope}`) || selectableEntries.map(entry => entry.value),
          undefined,
          selectableEntries.length ? MODEL_CHECKLIST_LEGEND : '←/Esc back · q/Ctrl-C cancel',
          { preventEmptyConfirm: true, displayOptions: labels, header, toggleAll: true, groupHeaders: fixedTargetValues(targetEntries) },
        );
        if (!selection || selection.status === 'cancelled') return skippedOutcome('cancelled');
        if (selection.status === 'non-interactive') return skippedOutcome('non-tty');
        if (selection.status === 'back') {
          screen = 'scope';
          continue;
        }
        if (selection.status !== 'confirmed') return skippedOutcome('cancelled');

        selectedTargets = Array.isArray(selection.items)
          ? selection.items.map(value => parseTarget(value)).filter(Boolean)
          : [];
        if (selectedTargets.length === 0) {
          screen = 'targets';
          continue;
        }
        if (harness === 'OpenCode') retainedTargets.set(`${harness}:${scope}`, selectedTargets.map(target => target.value));
        screen = 'settings';
        continue;
      }

      // The passthrough option is a routing choice: Claude Code agent rows route to opencode, and opencode worker
      // rows route to Claude Code.
      const offerPassthrough = harness === 'Claude Code'
        ? selectedTargets.some(entry => isPassthroughEligible(entry))
        : selectedTargets.some(entry => isPassthroughEligible(entry, 'opencode'));
      settings = await adapter.selectSettings(selectedTargets.map(target => target.value).join(', '), { offerPassthrough });
      if (settings === BACK) {
        screen = 'targets';
        continue;
      }
      if (settings && settings.status === 'failed') {
        if (harness === 'OpenCode') {
          console.error(`Post-setup customization: ${settings.diagnostic}`);
          screen = 'menu';
          continue;
        }
        return failedCustomization(settings.diagnostic);
      }
      if (settings === CANCELLED) {
        if (harness === 'OpenCode') { screen = 'menu'; continue; }
        return skippedOutcome('cancelled');
      }
      if (!isPassthroughSetting(settings, harness === 'OpenCode' ? CLAUDE_PASSTHROUGH_HARNESS : PASSTHROUGH_HARNESS)
          && (!settings || typeof settings.model !== 'string' || settings.model === '')) {
        return failedCustomization('No valid model setting was returned for the selected targets.');
      }
      retainedTargets.delete(`${harness}:${scope}`);
      break;
    }

    if (mode === 'reset') {
      const resetSkipped = [];
      const resetFailed = [];
      const resetDiagnostics = [];
      for (const target of selectedTargets) {
        let resetResult;
        try {
          resetResult = typeof adapter.resetLocalOverride === 'function'
            ? adapter.resetLocalOverride(target)
            : {
              status: 'skipped',
              agent: target.name,
              reason: 'missing-source',
              diagnostic: `Skipped ${target.name}: installed source is unavailable.`,
            };
        } catch (error) {
          resetResult = {
            status: 'persistence-failed',
            agent: target.name,
            diagnostic: error && error.message ? error.message : `Target ${target.name} has no valid frontmatter block.`,
          };
        }
        if (resetResult.status === 'persisted') continue;
        if (resetResult.status === 'skipped') {
          resetSkipped.push(target.name);
          resetDiagnostics.push(resetResult.diagnostic || `Skipped ${target.name}: installed source is unavailable.`);
          continue;
        }
        if (resetResult.status !== 'persistence-failed') {
          throw new Error(`Unexpected local override outcome for ${target.name}: ${resetResult.status}`);
        }
        if (typeof resetResult.diagnostic !== 'string' || resetResult.diagnostic === '') {
          throw new Error(`Persistence failure for ${target.name} did not include a diagnostic.`);
        }
        resetFailed.push(target.name);
        resetDiagnostics.push(resetResult.diagnostic);
      }

      for (const diagnostic of resetDiagnostics) {
        console.error(`Post-setup customization: ${diagnostic}`);
      }

      if (resetFailed.length > 0) {
        return { status: 'persistence-failed', failedAgents: resetFailed, diagnostics: resetDiagnostics };
      }
      continue;
    }

    const skippedAgents = [];
    const failedAgents = [];
    const diagnostics = [];
    const passthroughHarnessKey = harness === 'OpenCode' ? 'opencode' : 'claude';
    const passthroughTarget = PASSTHROUGH_TARGET[passthroughHarnessKey];
    const passthroughLabel = passthroughHarnessKey === 'claude' ? OPENCODE_PASSTHROUGH_LABEL : CLAUDE_PASSTHROUGH_LABEL;
    const routedSetting = isPassthroughSetting(settings, passthroughTarget);
    // Passthrough applies only to the harness's agent files; the other selected rows keep their setting and a warning
    // names them.
    let applyTargets = selectedTargets;
    if (routedSetting) {
      applyTargets = selectedTargets.filter(entry => isPassthroughEligible(entry, passthroughHarnessKey));
      const notRouted = selectedTargets.filter(entry => !isPassthroughEligible(entry, passthroughHarnessKey)).map(entry => entry.name);
      if (notRouted.length > 0) {
        const scopeName = passthroughHarnessKey === 'claude' ? 'agent files' : 'worker files';
        console.warn(`Post-setup customization: ${passthroughLabel} applies only to ${scopeName}, so ${notRouted.join(', ')} keep${notRouted.length === 1 ? 's' : ''} the current setting.`);
      }
    }
    const routedApplied = [];
    for (const target of applyTargets) {
      const result = adapter.createLocalOverride(target, settings);
      if (result.status === 'persisted') {
        if (routedSetting) routedApplied.push(target);
        continue;
      }
      if (result.status === 'skipped') {
        skippedAgents.push(target.name);
        diagnostics.push(result.diagnostic || `Skipped ${target.name}: installed source is unavailable.`);
        continue;
      }
      if (result.status !== 'persistence-failed') {
        throw new Error(`Unexpected local override outcome for ${target.name}: ${result.status}`);
      }
      if (typeof result.diagnostic !== 'string' || result.diagnostic === '') {
        throw new Error(`Persistence failure for ${target.name} did not include a diagnostic.`);
      }
      failedAgents.push(target.name);
      diagnostics.push(result.diagnostic);
    }

    if (routedSetting) {
      warnPassthroughUnavailable(adapter, applyTargets.filter(entry => !failedAgents.includes(entry.name) && !skippedAgents.includes(entry.name)), passthroughHarnessKey);
      if (passthroughHarnessKey === 'opencode') {
        for (const entry of routedApplied) {
          console.log(`Post-setup customization: ${entry.name} runs through Claude Code; its opencode model and variant are inert, and the model and effort of its Claude Code agent file apply.`);
        }
      }
    }

    for (const diagnostic of diagnostics) {
      console.error(`Post-setup customization: ${diagnostic}`);
    }

    if (failedAgents.length > 0) {
      return { status: 'persistence-failed', failedAgents, diagnostics };
    }
  }
}

// One probe for every agent a passthrough apply wrote. The line is already written: the runtime falls back to the
// harness's own model while the other harness or its same-named agent file is missing, so a missing piece only warns.
function warnPassthroughUnavailable(adapter, targets, harnessKey = 'claude') {
  if (targets.length === 0 || typeof adapter.checkPassthrough !== 'function') return;
  let causes;
  try {
    causes = adapter.checkPassthrough(targets.map(entry => entry.name));
  } catch {
    return;
  }
  if (!causes || typeof causes !== 'object') return;
  const dispatch = harnessKey === 'claude' ? opencodeDispatch : claudeDispatch;
  const routed = harnessKey === 'claude' ? 'opencode' : 'Claude Code';
  const native = harnessKey === 'claude' ? 'Claude Code' : 'opencode';
  for (const entry of targets) {
    const cause = causes[entry.name];
    if (cause === null || cause === undefined) continue;
    const missing = dispatch.FALLBACK_CAUSES[cause] || cause;
    console.warn(`Post-setup customization: ${entry.name} is set to run through ${routed}, but ${missing}. It runs through ${native} with the model of its ${native} agent file until ${routed} can run it.`);
  }
}

function failedCustomization(diagnostic) {
  console.error(`Post-setup customization: ${diagnostic}`);
  return { status: 'failed', diagnostics: [diagnostic] };
}

async function runPostSetupMenu(options) {
  try {
    return await runPostSetupMenuInternal(options);
  } catch (error) {
    return failedCustomization(error && error.message ? error.message : String(error));
  }
}

module.exports = {
  queryOpencode,
  OPENCODE_QUERY_TIMEOUT_MS,
  runPostSetupMenu,
  CLAUDE_SETTINGS_CATALOG,
  SCOPE_OPTIONS,
  TARGET_PREFIXES,
  MODEL_CHECKLIST_LEGEND,
  NO_VARIANT,
  BACK,
  MODEL_MENU_OPTIONS,
  mainMenuOptions,
  HARNESS_OPTIONS,
  createOpencodeAdapter,
  createClaudeAdapter,
  buildClaudeSettingsEntries,
  isClaudeSettingsPair,
  selectClaudeSettings,
  defaultRunCommand,
  parseModelCatalog,
  parseApiModelList,
  extractApiVariants,
  buildVariantDisplayOptions,
  buildChecklistTargets,
  parseTarget,
  TARGET_PROFILE,
  taskContextFor,
  taskDifficultyFor,
  enumerateProjectionTargets,
  guidedWarmingPairs,
  effectiveSetting,
  factorySetting,
  localOverrideExists,
  localOverridePath,
  resetLocalOverrideToFactory,
  patchFrontmatter,
  materializeLocalOverride,
  atomicReplace,
  defaultPromptInput,
  resolvePresetPath,
  listPresetNames,
  isValidPresetEntry,
  effectiveRawSetting,
  formatRawSetting,
  allTableHeader,
  OPENCODE_PASSTHROUGH_LABEL,
  CLAUDE_PASSTHROUGH_LABEL,
  PASSTHROUGH_HARNESS,
  CLAUDE_PASSTHROUGH_HARNESS,
  PASSTHROUGH_TARGET,
  isPassthroughEligible,
  isPassthroughRow,
  isPassthroughSetting,
  readHarnessLine,
};
