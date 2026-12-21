#!/usr/bin/env node

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const readline = require('readline');
const childProcess = require('child_process');
const crypto = require('crypto');
const { loadInstallManifest, expandInstallManifest, expandRetirementManifest, matrixRenderFor } = require('./install-manifest');

let jsoncParser = null;
try {
  jsoncParser = require('jsonc-parser');
} catch {
  jsoncParser = null;
}

// `harness` is the hand-set routing key of `sai/policies/opencode-dispatch.md` and `sai/policies/claude-dispatch.md`:
// no template ships it, and project-level installs retain it on both harnesses.
const CLAUDE_TUNABLE_KEYS = Object.freeze(['model', 'effort', 'harness']);
const OPENCODE_TUNABLE_KEYS = Object.freeze(['model', 'variant', 'harness']);
const { splitCustomizations, preserveCustomizations } = require('./managed-customizations');
const { recognizedRetirement } = require('./retirement-identity');
const { resolveGlobalRoot, parseOpencodeConfigLine } = require('../skills/universal/fetch/harness-root');
const { CODEGRAPH_MIN_VERSION, OPENSPEC_MIN_VERSION, readVersion, compareVersions } = require('./cli-versions');

const parseOpencodeDebugPathsOutput = parseOpencodeConfigLine;

const TUNABLE_SCALAR = /^([A-Za-z0-9_-]+):\s*(.*)$/;
const INVOCATION_ENVELOPE_FIELD = 'arguments_value';
const RETIRED_INVOCATION_ENVELOPE_FIELD = ['wrapper', 'echo', 'value'].join('_');

function splitFrontmatter(text) {
  const lines = text.split(/\r?\n/);
  if (lines.length === 0 || lines[0] !== '---') return null;
  const end = lines.indexOf('---', 1);
  if (end === -1) return null;
  return { header: lines[0], frontmatter: lines.slice(1, end), rest: lines.slice(end) };
}

function extractTunableValues(text, tunableKeys) {
  const values = new Map();
  const split = splitFrontmatter(text);
  if (!split) return values;
  for (const line of split.frontmatter) {
    const match = TUNABLE_SCALAR.exec(line);
    if (match && tunableKeys.includes(match[1])) values.set(match[1], match[2]);
  }
  return values;
}

function spliceTunables(sourceText, destinationText, tunableKeys) {
  const split = splitFrontmatter(sourceText);
  if (!split) return sourceText;
  if (!splitFrontmatter(destinationText)) return sourceText;
  // Opencode agents use separate `model:` and optional `variant:` lines;
  // opencode commands keep a single-line `model: <id>#<variant>`.
  // Audit-name migration preserves the destination's tunable
  // lines in the command single-line shape and drops any residual
  // `variant:` lines so a reinstall migrates legacy command files.
  if (tunableKeys.includes('variant')) {
    const destValues = extractTunableValues(destinationText, tunableKeys);
    const destModelRaw = destValues.get('model');
    const destVariantRaw = destValues.get('variant');
    let destCombined;
    if (destModelRaw !== undefined) {
      const trimmed = String(destModelRaw).trim();
      if (trimmed.includes('#')) destCombined = trimmed;
      else if (destVariantRaw !== undefined) destCombined = `${trimmed}#${String(destVariantRaw).trim()}`;
      else destCombined = trimmed;
    }
    const fm = split.frontmatter;
    const kept = [];
    let insertionIndex = fm.length;
    let seenModel = false;
    for (let i = 0; i < fm.length; i++) {
      const line = fm[i];
      const match = TUNABLE_SCALAR.exec(line);
      if (!match) {
        if (/^\s/.test(line) && insertionIndex === fm.length) insertionIndex = kept.length - 1;
        kept.push(line);
        continue;
      }
      if (match[1] === 'variant') continue;
      if (match[1] === 'model') {
        if (destCombined !== undefined) {
          if (!seenModel) {
            kept.push(`model: ${destCombined}`);
            seenModel = true;
          }
          continue;
        }
        kept.push(line);
        seenModel = true;
        continue;
      }
      kept.push(line);
    }
    if (destCombined !== undefined && !seenModel) {
      if (insertionIndex === fm.length) insertionIndex = kept.length;
      kept.splice(insertionIndex, 0, `model: ${destCombined}`);
      if (insertionIndex === fm.length) insertionIndex = kept.length;
      return [split.header, ...kept.slice(0, insertionIndex), ...kept.slice(insertionIndex), ...split.rest].join('\n');
    }
    if (insertionIndex === fm.length) insertionIndex = kept.length;
    return [split.header, ...kept.slice(0, insertionIndex), ...kept.slice(insertionIndex), ...split.rest].join('\n');
  }
  const fm = split.frontmatter;
  const destValues = extractTunableValues(destinationText, tunableKeys);
  const sourceKeys = extractTunableValues(sourceText, tunableKeys);

  const kept = [];
  let insertionIndex = fm.length;
  for (let i = 0; i < fm.length; i++) {
    const line = fm[i];
    const match = TUNABLE_SCALAR.exec(line);
    if (!match) {
      if (/^\s/.test(line) && insertionIndex === fm.length) insertionIndex = kept.length - 1;
      kept.push(line);
      continue;
    }
    if (tunableKeys.includes(match[1])) {
      if (destValues.has(match[1])) kept.push(`${match[1]}: ${destValues.get(match[1])}`);
      continue;
    }
    kept.push(line);
  }
  const appended = [];
  for (const key of tunableKeys) {
    if (!sourceKeys.has(key) && destValues.has(key)) appended.push(`${key}: ${destValues.get(key)}`);
  }
  if (insertionIndex === fm.length) insertionIndex = kept.length;
  return [split.header, ...kept.slice(0, insertionIndex), ...appended, ...kept.slice(insertionIndex), ...split.rest].join('\n');
}

function stripTunableLines(bytes, tunableKeys) {
  // Strips `model:` (including the command single-line
  // `model: <id>#<variant>`) and `variant:` lines so body-identity
  // comparison ignores tunables in either physical shape during migration.
  const text = bytes.toString('utf8');
  const split = splitFrontmatter(text);
  if (!split) return bytes;
  const kept = frontmatterBlocks(split.frontmatter).filter(block => !tunableKeys.includes(block.key)).flatMap(block => block.lines);
  return Buffer.from([split.header, ...kept, ...split.rest].join('\n'), 'utf8');
}

function managedDefinitionBytes(bytes, tunableKeys) {
  return stripTunableLines(Buffer.from(splitCustomizations(bytes.toString('utf8')).managed), tunableKeys);
}

function deleteSidecarUnderShapeGuard(destinationPath) {
  const sidecarPath = path.join(path.dirname(destinationPath), `.${path.basename(destinationPath, '.md')}.owner.json`);
  if (!fs.existsSync(sidecarPath)) return false;
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(sidecarPath, 'utf8'));
  } catch {
    return false;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  const keys = Object.keys(parsed);
  if (keys.length !== 1 || keys[0] !== 'managedHash') return false;
  if (typeof parsed.managedHash !== 'string' || !/^[0-9a-f]{64}$/.test(parsed.managedHash)) return false;
  fs.unlinkSync(sidecarPath);
  return true;
}

// Only nonempty customizations survive a user-level reinstall.
function userLevelDefinitionText(sourceText, previousText) {
  const current = splitCustomizations(sourceText);
  const previous = splitCustomizations(previousText);
  if (!current.hasMarker || !previous.hasMarker || previous.suffix.trim() === '') return sourceText;
  return current.managed + previous.suffix;
}

// Project-level definitions keep their tunable lines (`keys`) from the installed file and the customizations below the marker.
function tunableSeedInstaller(projection, { userLevel = false } = {}) {
  const sourceBytes = projection.sourceText !== undefined
    ? Buffer.from(projection.sourceText, 'utf8')
    : fs.readFileSync(projection.sourcePath);
  const destination = projection.destinationPath;
  ensureDir(path.dirname(destination));
  let outcome;
  if (!fs.existsSync(destination)) {
    fs.writeFileSync(destination, sourceBytes);
    outcome = 'created';
  } else if (userLevel) {
    const destinationBytes = fs.readFileSync(destination);
    const next = Buffer.from(userLevelDefinitionText(sourceBytes.toString('utf8'), destinationBytes.toString('utf8')), 'utf8');
    const differs = !next.equals(destinationBytes);
    outcome = differs ? 'overwritten' : 'reused';
    if (differs) {
      fs.writeFileSync(destination, next);
      console.log(`Notice: managed agent differs from source; overwritten ${destination}`);
    }
  } else {
    const destinationBytes = fs.readFileSync(destination);
    const keys = projection.harness === 'opencode' ? OPENCODE_TUNABLE_KEYS : CLAUDE_TUNABLE_KEYS;
    const differs = !managedDefinitionBytes(sourceBytes, keys).equals(managedDefinitionBytes(destinationBytes, keys));
    outcome = differs ? 'overwritten' : 'reused';
    if (differs) {
      const source = sourceBytes.toString('utf8');
      const previous = destinationBytes.toString('utf8');
      fs.writeFileSync(destination, preserveCustomizations(preserveAgentTunables(source, previous, keys), previous));
      console.log(`Notice: managed agent differs from source; overwritten ${destination}`);
    }
  }
  deleteSidecarUnderShapeGuard(destination);
  return outcome;
}

function preserveAgentTunables(sourceText, destinationText, keys) {
  const source = splitFrontmatter(sourceText);
  const destination = splitFrontmatter(destinationText);
  if (!source || !destination) return sourceText;
  const lines = new Map();
  for (const block of frontmatterBlocks(destination.frontmatter)) {
    if (keys.includes(block.key)) lines.set(block.key, block.lines);
  }
  const kept = [];
  let insertion;
  for (const block of frontmatterBlocks(source.frontmatter)) {
    if (keys.includes(block.key)) {
      if (insertion === undefined) insertion = kept.length;
    } else kept.push(...block.lines);
  }
  // Absence of an optional tunable is also user-owned. Keep the agent's
  // separate model/variant shape; never splice command-style # suffixes.
  kept.splice(insertion ?? kept.length, 0, ...keys.filter(key => lines.has(key)).flatMap(key => lines.get(key)));
  return [source.header, ...kept, ...source.rest].join('\n');
}

function frontmatterBlocks(lines) {
  const blocks = [];
  for (const line of lines) {
    const match = TUNABLE_SCALAR.exec(line);
    if (match || blocks.length === 0) blocks.push({ key: match ? match[1] : null, lines: [line] });
    else blocks[blocks.length - 1].lines.push(line);
  }
  return blocks;
}
const REPOSITORY_ROOT = path.join(__dirname, '..');
const PACKAGE_VERSION = require(path.join(REPOSITORY_ROOT, 'package.json')).version;

const OPENCODE_BINDINGS_DIR = path.join(REPOSITORY_ROOT, 'sai', 'orchestration', 'workers', 'bindings', 'opencode');
const CLAUDE_BINDINGS_DIR = path.join(REPOSITORY_ROOT, 'sai', 'orchestration', 'workers', 'bindings', 'claude');

// The managed-worker census is no longer hand-maintained: it is derived from
// the validated Worker Matrix phase entries. The canonical key order below is
// preserved for compatibility with consumers that read MANAGED_WORKERS.
const MANAGED_WORKER_ORDER = Object.freeze([
  'sai-2-design-worker',
  'sai-4-review-worker',
  'sai-5-security-worker',
  'sai-6-performance-worker',
  'sai-7-accessibility-worker',
  'sai-1-spec-proposal-worker',
  'sai-commit-worker',
  'sai-archive-worker',
  'sai-backfill-worker',
  'sai-merge-worker',
  'sai-3-red-worker',
  'sai-3-green-worker',
  'sai-direct-build-worker',
  'sai-2-red-worker',
  'sai-expert-worker',
]);

function matrixRenderings(harness) {
  return matrixRenderFor(loadInstallManifest(REPOSITORY_ROOT), harness, REPOSITORY_ROOT);
}

function matrixBindings(harness) {
  return matrixRenderings(harness).filter(item => item.kind === 'binding');
}

function matrixWorkerRoster(harness) {
  const names = [];
  for (const binding of matrixBindings(harness)) {
    const name = binding.entry.workerName;
    if (!names.includes(name)) names.push(name);
  }
  return names;
}


const MANAGED_WORKERS = Object.freeze(Object.fromEntries(
  MANAGED_WORKER_ORDER.map(name => [name, Object.freeze({ claude: Object.freeze({ agent: `${name}.md` }) })])
));
const CLAUDE_DESIGN_WORKER_AGENT = MANAGED_WORKERS['sai-2-design-worker'].claude.agent;
const CLAUDE_SPEC_WORKER_AGENT = MANAGED_WORKERS['sai-1-spec-proposal-worker'].claude.agent;
const CLAUDE_REVIEW_WORKER_AGENT = MANAGED_WORKERS['sai-4-review-worker'].claude.agent;

// Every binding creates its worker with the caller's first message: the create call names that placeholder only.
function expectedDispatchPrompt() {
  return require('./worker-matrix').FIRST_MESSAGE;
}

function assertOneStringInvocationEnvelope(text, bindingPath) {
  if (text.includes(RETIRED_INVOCATION_ENVELOPE_FIELD)) {
    throw new Error(
      `Binding ${bindingPath} declares retired ${RETIRED_INVOCATION_ENVELOPE_FIELD}; `
      + `the InvocationEnvelope contains only ${INVOCATION_ENVELOPE_FIELD}`
    );
  }
}

function isGeneratedOpencodeBindingPath(candidatePath) {
  return path.basename(candidatePath).endsWith('-worker.md');
}

function assertBindingDirectoryUsesOneStringEnvelope(bindingsDir, { allowAbsentGenerated = false } = {}) {
  for (const name of fs.readdirSync(bindingsDir)) {
    if (!name.endsWith('.md')) continue;
    const bindingPath = path.join(bindingsDir, name);
    try {
      assertOneStringInvocationEnvelope(fs.readFileSync(bindingPath, 'utf8'), bindingPath);
    } catch (error) {
      if (allowAbsentGenerated && error.code === 'ENOENT' && isGeneratedOpencodeBindingPath(bindingPath)) continue;
      throw error;
    }
  }
}

function collectCallArguments(text, callName, bindingPath) {
  const matcher = new RegExp(`\\b${callName}\\s*\\(`, 'g');
  const calls = [];
  let match;
  while ((match = matcher.exec(text)) !== null) {
    const openIndex = matcher.lastIndex - 1;
    let depth = 1;
    let quote = null;
    let escaped = false;
    let closeIndex = -1;
    for (let index = openIndex + 1; index < text.length; index += 1) {
      const character = text[index];
      if (quote !== null) {
        if (escaped) {
          escaped = false;
        } else if (character === '\\') {
          escaped = true;
        } else if (character === quote) {
          quote = null;
        }
        continue;
      }
      if (character === '"' || character === "'") {
        quote = character;
      } else if (character === '(') {
        depth += 1;
      } else if (character === ')') {
        depth -= 1;
        if (depth === 0) {
          closeIndex = index;
          break;
        }
      }
    }
    if (closeIndex === -1 || quote !== null) {
      throw new Error(`Binding ${bindingPath} contains an unterminated ${callName} dispatch call.`);
    }
    calls.push(text.slice(openIndex + 1, closeIndex));
    matcher.lastIndex = closeIndex + 1;
  }
  return calls;
}

function quotedFieldValues(argumentsText, fieldName) {
  const matcher = new RegExp(`(?:^|,)\\s*${fieldName}\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`, 'g');
  return [...argumentsText.matchAll(matcher)].map(match => match[1]);
}

// An initial dispatch names its agent in `nameField`; a call that carries
// `continuationField` (the opencode `sessionID`) continues an existing subagent
// and is never an initial dispatch.
function parseInitialDispatches(text, callName, bindingPath, { nameField = 'subagent_type', continuationField = null } = {}) {
  assertOneStringInvocationEnvelope(text, bindingPath);
  const dispatches = [];
  for (const argumentsText of collectCallArguments(text, callName, bindingPath)) {
    if (continuationField !== null && new RegExp(`(?:^|,)\\s*${continuationField}\\s*:`).test(argumentsText)) continue;
    const names = quotedFieldValues(argumentsText, nameField);
    if (names.length === 0) continue;
    if (names.length !== 1) {
      throw new Error(`Binding ${bindingPath} must contain exactly one initial ${callName}(${nameField}: "...") declaration but found ${names.length}.`);
    }
    const prompts = quotedFieldValues(argumentsText, 'prompt');
    if (prompts.length !== 1 || prompts[0].includes('\n') || prompts[0].includes('\r')) {
      throw new Error(`Binding ${bindingPath} initial ${callName} for "${names[0]}" must contain exactly one double-quoted single-line prompt.`);
    }
    let prompt;
    try {
      prompt = JSON.parse(`"${prompts[0]}"`);
    } catch (error) {
      throw new Error(`Binding ${bindingPath} initial ${callName} for "${names[0]}" has an invalid escaped prompt: ${error.message}`);
    }
    dispatches.push({ name: names[0], prompt });
  }
  return dispatches;
}

function parseClaudeInitialDispatches(text, bindingPath) {
  assertOneStringInvocationEnvelope(text, bindingPath);
  const dispatches = [];
  for (const argumentsText of collectCallArguments(text, 'Agent', bindingPath)) {
    const names = quotedFieldValues(argumentsText, 'name');
    if (names.length === 0) continue;
    if (names.length !== 1) {
      throw new Error(`Binding ${bindingPath} must contain exactly one initial Agent(name: "...") declaration but found ${names.length}.`);
    }
    const prompts = quotedFieldValues(argumentsText, 'prompt');
    if (prompts.length !== 1 || prompts[0].includes('\n') || prompts[0].includes('\r')) {
      throw new Error(`Binding ${bindingPath} initial Agent for "${names[0]}" must contain exactly one double-quoted single-line prompt.`);
    }
    let prompt;
    try {
      prompt = JSON.parse(`"${prompts[0]}"`);
    } catch (error) {
      throw new Error(`Binding ${bindingPath} initial Agent for "${names[0]}" has an invalid escaped prompt: ${error.message}`);
    }
    dispatches.push({ name: names[0], prompt });
  }
  return dispatches;
}

function validateClaudeWorkerBindings() {
  assertBindingDirectoryUsesOneStringEnvelope(CLAUDE_BINDINGS_DIR);
  const roster = matrixWorkerRoster('claude');
  if (roster.length !== 15) {
    throw new Error('Claude worker roster cannot be derived from the validated Worker Matrix; expected the ordered fifteen-worker roster.');
  }
  const seenBy = new Map();
  for (const binding of matrixBindings('claude')) {
    const dispatches = parseClaudeInitialDispatches(binding.text, binding.destinationName);
    if (dispatches.length !== 1) {
      throw new Error(`Claude binding ${binding.destinationName} must contain exactly one initial Agent dispatch but found ${dispatches.length}.`);
    }
    const { name, prompt } = dispatches[0];
    if (!roster.includes(name)) {
      throw new Error(`Claude binding ${binding.destinationName} declares unknown worker "${name}".`);
    }
    if (seenBy.has(name)) {
      throw new Error(`Duplicate Claude worker "${name}" declared by ${seenBy.get(name)} and ${binding.destinationName}.`);
    }
    seenBy.set(name, binding.destinationName);
    if (prompt !== expectedDispatchPrompt(name)) {
      throw new Error(`Claude binding ${binding.destinationName} has the wrong initial prompt for "${name}"; expected the matrix prompt for ${binding.entry.phase}.`);
    }
  }
  for (const name of roster) {
    if (!seenBy.has(name)) {
      throw new Error(`Claude worker "${name}" has no binding with a validated initial Agent dispatch.`);
    }
  }
}

const OPENCODE_DISPATCH_FIELDS = { nameField: 'agent', continuationField: 'sessionID' };

function validateOpencodeWorkerBindings(bindingsDir = OPENCODE_BINDINGS_DIR) {
  const canonicalBindings = matrixBindings('opencode');
  const validate = () => {
    assertBindingDirectoryUsesOneStringEnvelope(bindingsDir, { allowAbsentGenerated: true });
    const allFiles = fs.readdirSync(bindingsDir);
    if (allFiles.length === 0) {
      throw new Error(`Opencode bindings directory ${bindingsDir} contains no binding files; the worker roster cannot be derived.`);
    }
    const rosterByEntry = new Map(canonicalBindings.map(binding => [binding.entry.workerName, binding]));
    const canonicalBindingText = (binding) => {
      const bindingPath = path.join(bindingsDir, binding.destinationName);
      try {
        return fs.readFileSync(bindingPath, 'utf8');
      } catch (error) {
        // Matrix rendering has already validated this generated source. The
        // canonical opencode tree intentionally need not contain materialized
        // per-worker files, so an absent entry falls back to matrix text.
        if (error.code === 'ENOENT') return binding.text;
        throw error;
      }
    };
    const bindingFiles = allFiles
    .filter(name => name.endsWith('-worker.md'))
    .map(name => path.join(bindingsDir, name))
    .sort((left, right) => left.split(path.sep).join('/').localeCompare(right.split(path.sep).join('/')));
    if (bindingFiles.length > 0) {
    const seenBy = new Map();
    for (const bindingPath of bindingFiles) {
      const text = fs.readFileSync(bindingPath, 'utf8');
      const dispatches = parseInitialDispatches(text, 'subagent', bindingPath, OPENCODE_DISPATCH_FIELDS);
      if (dispatches.length !== 1) {
        throw new Error(`Opencode binding ${bindingPath} must contain exactly one initial subagent dispatch but found ${dispatches.length}.`);
      }
      const { name, prompt } = dispatches[0];
      const binding = rosterByEntry.get(name);
      if (!binding) {
        throw new Error(`Opencode binding ${bindingPath} declares unknown worker "${name}".`);
      }
      if (seenBy.has(name)) {
        throw new Error(`Duplicate opencode worker "${name}" declared by ${seenBy.get(name)} and ${bindingPath}.`);
      }
      seenBy.set(name, bindingPath);
      if (prompt !== expectedDispatchPrompt(name)) {
        throw new Error(`Opencode binding ${bindingPath} has the wrong initial prompt for "${name}"; expected the matrix prompt for ${binding.entry.phase}.`);
      }
    }
    for (const workerName of rosterByEntry.keys()) {
      if (!seenBy.has(workerName)) {
        throw new Error(`Opencode worker "${workerName}" has no binding with a validated initial subagent dispatch.`);
      }
    }
    if (seenBy.size !== 15) {
      throw new Error('Opencode worker roster must contain exactly the ordered fifteen-worker roster.');
    }
      return [...seenBy.keys()].sort((left, right) =>
        left.split(path.sep).join('/').localeCompare(right.split(path.sep).join('/')));
    }
    const seenBy = new Map();
    for (const binding of canonicalBindings) {
    const bindingPath = path.join(bindingsDir, binding.destinationName);
    const dispatches = parseInitialDispatches(canonicalBindingText(binding), 'subagent', bindingPath, OPENCODE_DISPATCH_FIELDS);
    if (dispatches.length !== 1) {
      throw new Error(`Opencode binding ${bindingPath} must contain exactly one initial subagent dispatch but found ${dispatches.length}.`);
    }
    const { name, prompt } = dispatches[0];
    const expected = rosterByEntry.get(name);
    if (!expected) {
      throw new Error(`Opencode binding ${bindingPath} declares unknown worker "${name}".`);
    }
    if (seenBy.has(name)) {
      throw new Error(`Duplicate opencode worker "${name}" declared by ${seenBy.get(name)} and ${bindingPath}.`);
    }
    seenBy.set(name, bindingPath);
    if (prompt !== expectedDispatchPrompt(name)) {
      throw new Error(`Opencode binding ${bindingPath} has the wrong initial prompt for "${name}"; expected the matrix prompt for ${binding.entry.phase}.`);
    }
    }
    return [...seenBy.keys()];
  };
  return validate();
}

function writeVersionMarker(baseDir) {
  ensureDir(baseDir);
  fs.writeFileSync(path.join(baseDir, '.version'), PACKAGE_VERSION);
}

// The Claude Code root of this process (`CLAUDE_CONFIG_DIR`, else `~/.claude`), through the shared resolver.
const CLAUDE_BASE = resolveGlobalRoot('claude');
// The default opencode location only. The root an install uses comes from `resolveOpencodeBase`; this value
// is what `isDefaultOpencodeBase` compares against to keep the `~/.config/opencode` display form.
const OPENCODE_BASE = path.join(os.homedir(), '.config', 'opencode');
const OPENCODE_SAI_PERMISSION_PATTERN_FALLBACK = '~/.config/opencode/sai/**';

// The opencode root: the directory `opencode debug paths` reports, else `XDG_CONFIG_HOME/opencode`, else the
// default location, resolved by the shared resolver. `spawnSync` and `env` let a caller supply its own probe.
function resolveOpencodeBase({ spawnSync: spawnFn = childProcess.spawnSync, env: runEnv = process.env } = {}) {
  return resolveGlobalRoot('opencode', {
    env: runEnv,
    runOpencodePaths: probeEnv => spawnFn('opencode debug paths', { shell: true, encoding: 'utf8', env: probeEnv }),
  });
}

function toPosixOpencodePath(value) {
  return String(value).replace(/\\/g, '/');
}

function isDefaultOpencodeBase(candidate) {
  if (typeof candidate !== 'string' || candidate === '') return false;
  try {
    const normalize = (v) => {
      let n = path.normalize(v);
      if (n.length > 1 && n.endsWith(path.sep)) n = n.slice(0, -1);
      return process.platform === 'win32' ? n.toLowerCase() : n;
    };
    return normalize(candidate) === normalize(OPENCODE_BASE);
  } catch {
    return false;
  }
}

function opencodeSaiPermissionPatternFor(opencodeBase) {
  const base = opencodeBase || resolveOpencodeBase();
  if (isDefaultOpencodeBase(base)) return OPENCODE_SAI_PERMISSION_PATTERN_FALLBACK;
  const posix = toPosixOpencodePath(base).replace(/\/+$/, '');
  return `${posix}/sai/**`;
}

function opencodeSaiProbeFor(opencodeBase) {
  const pattern = opencodeSaiPermissionPatternFor(opencodeBase);
  if (pattern.endsWith('/**')) return `${pattern.slice(0, -2)}__sai_probe__`;
  return `${pattern}/__sai_probe__`;
}

function opencodeAgentsDisplayFor(opencodeBase) {
  const base = opencodeBase || resolveOpencodeBase();
  if (isDefaultOpencodeBase(base)) return '~/.config/opencode/agents/';
  const posix = toPosixOpencodePath(base).replace(/\/+$/, '');
  return `${posix}/agents/`;
}

function rewriteOpencodeConfigPrefixes(text, opencodeBase) {
  const base = opencodeBase || resolveOpencodeBase();
  if (isDefaultOpencodeBase(base)) return text;
  const posix = toPosixOpencodePath(base).replace(/\/+$/, '');
  return text.split('~/.config/opencode/').join(`${posix}/`);
}

const OPENCODE_INSTALL_CMD = 'npm i -g --allow-scripts=@opencode/cli @opencode/cli@latest';
const CODEGRAPH_CLI_INSTALL_CMD = 'npm i -g @colbymchenry/codegraph';
const CODEGRAPH_MCP_INSTALL_CMD = 'codegraph install -y -t claude,opencode';
const OPENSPEC_INSTALL_CMD = 'npm i -g @fission-ai/openspec';
const CODEGRAPH_UPGRADE_CMD = 'codegraph upgrade';
const CODEGRAPH_MANUAL_UPGRADE_CMD = 'npm i -g @colbymchenry/codegraph@latest';
const CODEGRAPH_INDEX_CMD = 'codegraph index';
const OPENSPEC_UPGRADE_CMD = 'npm i -g @fission-ai/openspec@latest';

function emitInstallerNotice(notices, line) {
  if (Array.isArray(notices)) notices.push(line);
  else console.log(line);
}

function probeOpencode() {
  const result = childProcess.spawnSync('opencode --version', { shell: true, stdio: 'ignore' });
  return !result.error && result.status === 0;
}

function probeOpenspec() {
  const result = childProcess.spawnSync('openspec --version', { shell: true, stdio: 'ignore' });
  return !result.error && result.status === 0;
}

function probeCodegraph() {
  const result = childProcess.spawnSync('codegraph --version', { shell: true, stdio: 'ignore' });
  return !result.error && result.status === 0;
}

function runOpencodeInstall() {
  const result = childProcess.spawnSync(OPENCODE_INSTALL_CMD, { shell: true, stdio: 'inherit' });
  return !result.error && result.status === 0;
}

function runCodegraphInstall() {
  const cliResult = childProcess.spawnSync(CODEGRAPH_CLI_INSTALL_CMD, { shell: true, stdio: 'inherit' });
  if (cliResult.error || cliResult.status !== 0) {
    return false;
  }
  const mcpResult = childProcess.spawnSync(CODEGRAPH_MCP_INSTALL_CMD, { shell: true, stdio: 'inherit' });
  return !mcpResult.error && mcpResult.status === 0;
}

function runOpenspecInstall() {
  const result = childProcess.spawnSync(OPENSPEC_INSTALL_CMD, { shell: true, stdio: 'inherit' });
  return !result.error && result.status === 0;
}

async function promptYesNoReadline(question) {
  prepareLineInput(process.stdin);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await new Promise(resolve => rl.question(question, resolve));
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}

async function offerOpencodeInstall({
  probe = probeOpencode,
  runInstall = runOpencodeInstall,
  promptYesNo = promptYesNoReadline,
  isTTY = process.stdin.isTTY,
  notices,
} = {}) {
  if (probe()) {
    return;
  }

  if (!isTTY) {
    emitInstallerNotice(notices, OPENCODE_INSTALL_CMD);
    return;
  }

  const answer = await promptYesNo('Install opencode now? [y/n] ');
  if (answer) {
    const success = runInstall();
    if (!success) {
      emitInstallerNotice(notices, OPENCODE_INSTALL_CMD);
    }
  } else {
    emitInstallerNotice(notices, OPENCODE_INSTALL_CMD);
  }
}

async function offerCodegraphInstall({
  probe = probeCodegraph,
  runInstall = runCodegraphInstall,
  promptYesNo = promptYesNoReadline,
  isTTY = process.stdin.isTTY,
  notices,
} = {}) {
  if (probe()) {
    return;
  }

  if (!isTTY) {
    emitInstallerNotice(notices, CODEGRAPH_CLI_INSTALL_CMD);
    emitInstallerNotice(notices, CODEGRAPH_MCP_INSTALL_CMD);
    return;
  }

  const answer = await promptYesNo('Install CodeGraph now? [y/n] ');
  if (answer) {
    const success = runInstall();
    if (!success) {
      emitInstallerNotice(notices, CODEGRAPH_CLI_INSTALL_CMD);
      emitInstallerNotice(notices, CODEGRAPH_MCP_INSTALL_CMD);
    }
  } else {
    emitInstallerNotice(notices, CODEGRAPH_CLI_INSTALL_CMD);
    emitInstallerNotice(notices, CODEGRAPH_MCP_INSTALL_CMD);
  }
}

const WRITING_FOR_AGENTS_SKILL = 'writing-for-agents';
const WRITING_FOR_AGENTS_SKILLS_ARGS = [
  'skills@latest',
  'add',
  'mattpocock/skills',
  '--skill',
  WRITING_FOR_AGENTS_SKILL,
];

// Runner candidates in fallback order. `userAgentPrefix` maps the invoking
// package manager (npm_config_user_agent) to its runner.
const SKILLS_RUNNERS = [
  { userAgentPrefix: 'npm/', command: 'npx', prefixArgs: [] },
  { userAgentPrefix: 'pnpm/', command: 'pnpm', prefixArgs: ['dlx'] },
  { userAgentPrefix: 'bun/', command: 'bunx', prefixArgs: [] },
];

// On Windows an npm-installed CLI is a `.cmd` shim that spawnSync cannot run
// without a shell. The arguments are fixed literals, so the shell hop adds no
// quoting hazard; on POSIX we spawn directly without a shell.
function spawnRunner(command, args, options) {
  if (process.platform === 'win32') {
    return childProcess.spawnSync([command, ...args].join(' '), { ...options, shell: true });
  }
  return childProcess.spawnSync(command, args, options);
}

function writingForAgentsCommandFor(runner) {
  return [runner.command, ...runner.prefixArgs, ...WRITING_FOR_AGENTS_SKILLS_ARGS].join(' ');
}

function isRunnerAvailable(runner) {
  const result = spawnRunner(runner.command, ['--version'], { stdio: 'ignore' });
  return !result.error && result.status === 0;
}

// Pure mapping from the invoking package manager to its runner; spawns nothing.
function invokingSkillsRunner(env = process.env) {
  const userAgent = typeof env.npm_config_user_agent === 'string' ? env.npm_config_user_agent : '';
  return SKILLS_RUNNERS.find(runner => userAgent.startsWith(runner.userAgentPrefix)) || null;
}

function selectSkillsRunner({ env = process.env, available = isRunnerAvailable } = {}) {
  const invoking = invokingSkillsRunner(env);
  if (invoking && available(invoking)) return invoking;
  return SKILLS_RUNNERS.find(runner => available(runner)) || null;
}

function writingForAgentsRootsFor(assistant, { claudeBase = CLAUDE_BASE, opencodeBase, homeDir = os.homedir() } = {}) {
  if (assistant === 'Claude Code') {
    return [path.join(claudeBase, 'skills')];
  }
  if (assistant === 'Opencode') {
    const base = opencodeBase || resolveOpencodeBase();
    return [
      path.join(base, 'skills'),
      path.join(claudeBase, 'skills'),
      path.join(homeDir, '.agents', 'skills'),
    ];
  }
  return [];
}

// Returns the subset of `assistants` whose user-global skills directories lack
// `writing-for-agents/SKILL.md`. statSync follows symlinks, so a dangling link
// throws and counts as absent. Presence only, no version.
function probeWritingForAgents(assistants, options = {}) {
  return assistants.filter(assistant => {
    const roots = writingForAgentsRootsFor(assistant, options);
    return !roots.some(root => {
      try {
        return fs.statSync(path.join(root, WRITING_FOR_AGENTS_SKILL, 'SKILL.md')).isFile();
      } catch {
        return false;
      }
    });
  });
}

function runWritingForAgentsInstall(runner) {
  const result = spawnRunner(
    runner.command,
    [...runner.prefixArgs, ...WRITING_FOR_AGENTS_SKILLS_ARGS],
    { stdio: 'inherit' }
  );
  return !result.error && result.status === 0;
}

async function offerWritingForAgentsInstall({
  assistants = [],
  probe = probeWritingForAgents,
  selectRunner = selectSkillsRunner,
  runInstall = runWritingForAgentsInstall,
  promptYesNo = promptYesNoReadline,
  isTTY = process.stdin.isTTY,
  env = process.env,
  opencodeBase,
  notices,
} = {}) {
  const probeOptions = opencodeBase !== undefined ? { opencodeBase } : {};
  const missing = probe(assistants, probeOptions);
  if (missing.length === 0) {
    return;
  }

  const names = missing.join(' and ');
  const manualNoticeFor = runner => {
    const command = writingForAgentsCommandFor(runner || SKILLS_RUNNERS[0]);
    return `Optional: the writing-for-agents skill is not installed for ${names} — install it with \`${command}\`.`;
  };

  // Without a TTY nothing may be spawned, not even a runner availability probe:
  // the manual command comes from the user-agent mapping alone.
  if (!isTTY) {
    emitInstallerNotice(notices, manualNoticeFor(invokingSkillsRunner(env)));
    return;
  }

  const runner = selectRunner();
  const manualNotice = manualNoticeFor(runner);
  if (!runner) {
    emitInstallerNotice(notices, manualNotice);
    return;
  }

  const answer = await promptYesNo(
    `Install the optional writing-for-agents skill for ${names} through skills.sh now? [y/n] `
  );
  if (!answer) {
    emitInstallerNotice(notices, manualNotice);
    return;
  }

  if (!runInstall(runner)) {
    emitInstallerNotice(notices, manualNotice);
    return;
  }

  const manualCommand = writingForAgentsCommandFor(runner);
  for (const assistant of probe(assistants, probeOptions)) {
    emitInstallerNotice(
      notices,
      `writing-for-agents is still not available for ${assistant} after the skills.sh install — run \`${manualCommand}\` again and choose ${assistant}.`
    );
  }
}

// openspec is REQUIRED for the SAI workflow (unlike opencode/CodeGraph, which
// are optional). Returns true when openspec is present or was just installed,
// false when the caller must abort. Never calls process.exit itself so it stays
// unit-testable — the fatal exit lives in setup.js main().
async function offerOpenspecInstall({
  probe = probeOpenspec,
  runInstall = runOpenspecInstall,
  promptYesNo = promptYesNoReadline,
  isTTY = process.stdin.isTTY,
} = {}) {
  if (probe()) {
    return true;
  }

  console.log('openspec CLI not found — it is required for the SAI workflow.');

  if (!isTTY) {
    console.log(OPENSPEC_INSTALL_CMD);
    return false;
  }

  const answer = await promptYesNo('Install openspec now? [y/n] ');
  if (answer && runInstall()) {
    return true;
  }
  console.log(OPENSPEC_INSTALL_CMD);
  return false;
}

// What setup offers for a CLI that runs but is older than the minimum SAI supports.
// `upgradeCmd` is what the offer runs and prints; `manualCmd` is printed when it fails.
const CLI_UPGRADES = {
  codegraph: {
    label: 'CodeGraph',
    min: CODEGRAPH_MIN_VERSION,
    upgradeCmd: CODEGRAPH_UPGRADE_CMD,
    manualCmd: CODEGRAPH_MANUAL_UPGRADE_CMD,
  },
  openspec: {
    label: 'OpenSpec',
    min: OPENSPEC_MIN_VERSION,
    upgradeCmd: OPENSPEC_UPGRADE_CMD,
    manualCmd: OPENSPEC_UPGRADE_CMD,
  },
};

// Reads `<cli> --version` of the binary the PATH resolves. `installed` follows the
// probe semantics (the command runs and exits 0); `version` is its first X.Y.Z or null.
function readCliVersion(cli) {
  const result = childProcess.spawnSync(`${cli} --version`, { shell: true, encoding: 'utf8' });
  if (!result || result.error || result.status !== 0) return { installed: false, version: null };
  return { installed: true, version: readVersion(`${result.stdout || ''}\n${result.stderr || ''}`) };
}

function resolveCliPath(cli) {
  const lookup = process.platform === 'win32' ? `where ${cli}` : `command -v ${cli}`;
  const result = childProcess.spawnSync(lookup, { shell: true, encoding: 'utf8' });
  if (!result || result.error || result.status !== 0) return null;
  return String(result.stdout || '').split(/\r?\n/).map(line => line.trim()).find(Boolean) || null;
}

function runCliUpgrade(cli) {
  const result = childProcess.spawnSync(CLI_UPGRADES[cli].upgradeCmd, { shell: true, stdio: 'inherit' });
  return !result.error && result.status === 0;
}

// Compares the read version of an installed CLI with its minimum and offers the upgrade.
// `current` is the read taken before the install offers, so a CLI that setup has just
// installed is never compared. Never blocks setup. Resolves to a status string:
// not-installed | unverified | current | printed (no TTY) | declined | failed | still-below | upgraded.
async function offerCliUpgrade({
  cli,
  current = readCliVersion(cli),
  readVersionAgain = readCliVersion,
  runUpgrade = runCliUpgrade,
  resolvePath = resolveCliPath,
  promptYesNo = promptYesNoReadline,
  isTTY = process.stdin.isTTY,
  notices,
} = {}) {
  const { label, min, upgradeCmd, manualCmd } = CLI_UPGRADES[cli];

  if (!current.installed) {
    return 'not-installed';
  }
  if (current.version === null) {
    emitInstallerNotice(notices, `Cannot verify the ${label} version; skipping the version check.`);
    return 'unverified';
  }
  if (compareVersions(current.version, min) >= 0) {
    return 'current';
  }

  emitInstallerNotice(notices, `${label} ${current.version} is older than the minimum ${min} that SAI supports.`);

  if (!isTTY) {
    emitInstallerNotice(notices, upgradeCmd);
    return 'printed';
  }

  const answer = await promptYesNo(`Upgrade ${label} now? [y/n] `);
  if (!answer) {
    emitInstallerNotice(notices, upgradeCmd);
    return 'declined';
  }

  if (!runUpgrade(cli)) {
    emitInstallerNotice(notices, `The ${label} upgrade failed. Run it yourself:`);
    emitInstallerNotice(notices, manualCmd);
    return 'failed';
  }

  const after = readVersionAgain(cli);
  if (after.version === null) {
    emitInstallerNotice(notices, `Cannot verify the ${label} version after the upgrade.`);
    return 'unverified';
  }
  if (compareVersions(after.version, min) < 0) {
    const where = resolvePath(cli);
    emitInstallerNotice(
      notices,
      `${label} is still ${after.version} after the upgrade: the PATH resolves another, older binary${where ? ` at ${where}` : ''}.`
    );
    return 'still-below';
  }
  return 'upgraded';
}

function runCodegraphIndex(projectPath) {
  const result = childProcess.spawnSync(CODEGRAPH_INDEX_CMD, { shell: true, cwd: projectPath, stdio: 'inherit' });
  return !result.error && result.status === 0;
}

// An index built by an older CodeGraph survives the upgrade, so an existing
// `.codegraph/` is rebuilt after a successful upgrade (TTY, on yes) and its command
// is printed when the upgrade command was only printed (no TTY). A project without
// `.codegraph/` gets nothing here: the index bootstrap builds it.
async function offerCodegraphReindex({
  projectPath,
  upgradeStatus,
  indexExists = () => fs.existsSync(path.join(projectPath, '.codegraph')),
  runIndex = runCodegraphIndex,
  promptYesNo = promptYesNoReadline,
  notices,
} = {}) {
  if (upgradeStatus !== 'upgraded' && upgradeStatus !== 'printed') {
    return;
  }
  if (!indexExists()) {
    return;
  }

  if (upgradeStatus === 'printed') {
    emitInstallerNotice(notices, CODEGRAPH_INDEX_CMD);
    return;
  }

  const answer = await promptYesNo('Rebuild the CodeGraph index now? [y/n] ');
  if (!answer) {
    emitInstallerNotice(notices, CODEGRAPH_INDEX_CMD);
    return;
  }
  if (!runIndex(projectPath)) {
    emitInstallerNotice(notices, 'The CodeGraph index rebuild failed. Run it yourself:');
    emitInstallerNotice(notices, CODEGRAPH_INDEX_CMD);
  }
}

// Sentinel resolved by promptSelect when the user steps back out of a screen.
// A distinct token from `null` (cancel) so callers can tell "go to the previous
// screen" apart from "abandon the flow".
const BACK = Symbol('BACK');
const INPUT_CLOSED = Symbol('INPUT_CLOSED');

// Blank separator rows divide the All-scope checklist into group tables.
// The value is blank so items and displayOptions stay index-aligned; the
// navigator owns the non-selectable behavior and the customizer owns grouping.
const CHECKLIST_SEPARATOR = '';
function isChecklistSeparator(value) {
  return value === CHECKLIST_SEPARATOR;
}

const ANSI_SEQUENCE = /\x1B\[[0-9;]*[A-Za-z]/g;
const DEFAULT_TERMINAL_WIDTH = 80;
const DEFAULT_SINGLE_SELECT_LEGEND = 'Up/Down move · Space/Enter confirm · ←/Esc back · q/Ctrl-C cancel';

function terminalWidth(output) {
  return typeof output.columns === 'number' && output.columns > 0
    ? output.columns
    : DEFAULT_TERMINAL_WIDTH;
}

// The style switch shared with the project settings screens: styling is on only when the output
// stream is a TTY and NO_COLOR is unset or empty. The terminal decides how it renders the attribute.
function styleEnabled(output) {
  return Boolean(output && output.isTTY) && !process.env.NO_COLOR;
}

// Physical rows one logical line occupies once the terminal wraps it. The
// frame is redrawn by moving the cursor up a row count, so a wrapped line that
// counted as 1 would drift the whole frame by one row per keypress.
function rowsFor(line, width) {
  if (line === null) return 0;
  return line.split('\n').reduce((total, part) => {
    const visible = part.replace(ANSI_SEQUENCE, '').length;
    return total + Math.max(1, Math.ceil(visible / width));
  }, 0);
}

// A help line sits one indent step below the label column of its row (seven columns: the cursor column,
// a space, the two-column marker, a space, and a two-column step). A line wider than the terminal wraps
// at word boundaries, and each continuation row starts at the same column. A single word wider than the
// room left is cut at that width. At widths of seven columns or less the indent leaves no room, so the
// line is omitted and reserves no row.
const HELP_LINE_INDENT = '       ';
function wrapHelpLine(text, width, styled = false) {
  if (width <= HELP_LINE_INDENT.length) return null;
  const available = width - HELP_LINE_INDENT.length;
  const rows = [];
  let current = '';
  const words = String(text).split(/\s+/).filter(Boolean)
    .flatMap(word => word.match(new RegExp(`.{1,${available}}`, 'g')));
  for (const word of words) {
    if (current === '') {
      current = word;
    } else if (current.length + 1 + word.length <= available) {
      current += ` ${word}`;
    } else {
      rows.push(current);
      current = word;
    }
  }
  rows.push(current);
  // Each row opens and closes its own italic style, so a continuation row and
  // the next row or the footer never inherit it.
  return rows
    .map(row => (styled ? `${HELP_LINE_INDENT}\x1b[3m${row}\x1b[23m` : `${HELP_LINE_INDENT}${row}`))
    .join('\n');
}

// An option can itself be taller than the window. Keep its arrow and leading
// text visible without allowing the remainder to scroll the frame off screen.
function clipToRows(line, width, budget) {
  const parts = [];
  for (const part of line.split('\n')) {
    if (budget <= 0) break;
    const rows = rowsFor(part, width);
    if (rows <= budget) {
      parts.push(part);
      budget -= rows;
      continue;
    }
    let visible = 0;
    let clipped = '';
    for (const token of part.match(/\x1B\[[0-9;]*[A-Za-z]|[\s\S]/g) || []) {
      if (token.startsWith('\x1B[')) clipped += token;
      else {
        if (visible >= width * budget) break;
        clipped += token;
        visible += 1;
      }
    }
    parts.push(clipped);
    break;
  }
  return parts.join('\n') + '\x1B[0m';
}

// Consecutive navigator screens share one raw-input session. Tearing raw mode
// down and back up in the same tick leaves the Windows console in line mode:
// no keypress reaches the next screen until a line completes, which the user
// experiences as a swallowed Enter. Releasing on a setImmediate lets the next
// screen — which starts in the await continuation, a microtask earlier —
// cancel the release so stdin never leaves raw mode mid-flow.
let pendingRelease = null;
let pendingReleaseInput = null;

function runRelease(input) {
  input.setRawMode(false);
  input.pause();
}

function acquireRawInput(input) {
  if (pendingRelease !== null) {
    clearImmediate(pendingRelease);
    const previous = pendingReleaseInput;
    pendingRelease = null;
    pendingReleaseInput = null;
    if (previous !== input) runRelease(previous);
  }
  readline.emitKeypressEvents(input);
  input.setRawMode(true);
  input.resume();
}

function releaseRawInput(input) {
  pendingReleaseInput = input;
  pendingRelease = setImmediate(() => {
    pendingRelease = null;
    pendingReleaseInput = null;
    runRelease(input);
  });
  if (typeof pendingRelease.unref === 'function') pendingRelease.unref();
}

function queryWaitControls(label, controller, input = process.stdin, output = process.stdout) {
  if (!input.isTTY) return () => {};
  function onKey(str, key) {
    if (key?.name === 'escape') controller.abort(BACK);
    else if (str === 'q' || key?.sequence === '\x03') controller.abort('cancelled');
  }
  function onClosed() { controller.abort('input-closed'); }
  acquireRawInput(input);
  input.on('keypress', onKey);
  for (const event of ['end', 'close', 'error']) input.on(event, onClosed);
  function cleanup() {
    input.removeListener('keypress', onKey);
    for (const event of ['end', 'close', 'error']) input.removeListener(event, onClosed);
    releaseRawInput(input);
  }
  try { output.write(`${label}… Esc back · q/Ctrl-C cancel\n`); }
  catch (error) { cleanup(); throw error; }
  return cleanup;
}

// Line-input screens (readline.question) cannot share the navigator's
// deferred raw-mode session: the pending setImmediate would pause stdin while
// the question is waiting, emptying the event loop so Node exits right after
// printing the prompt. Flush the pending release synchronously and restore
// cooked mode before creating a readline interface.
function prepareLineInput(input = process.stdin) {
  if (pendingRelease !== null) {
    clearImmediate(pendingRelease);
    const previous = pendingReleaseInput;
    pendingRelease = null;
    pendingReleaseInput = null;
    if (previous && previous !== input) runRelease(previous);
  }
  try {
    if (input && input.isTTY && typeof input.setRawMode === 'function') input.setRawMode(false);
  } catch {
    // Cooked-mode restore is best effort; readline still owns its own errors.
  }
  try {
    if (input && typeof input.resume === 'function') input.resume();
  } catch {
    // Resume is best effort; readline resumes its input on creation.
  }
}

async function runNavigator({
  mode,
  question,
  options,
  defaultSelected,
  input = process.stdin,
  output = process.stdout,
  footer,
  preventEmptyConfirm = false,
  displayOptions,
  header,
  toggleAll = false,
  groupHeaders = [],
  helpLines = [],
  initial,
}) {
  if (!input.isTTY) {
    return { status: 'non-interactive' };
  }

  // A group header is an option whose own text is shown as a non-selectable row: the cursor skips it
  // like a blank separator, and it never joins a selection.
  const isGroupHeader = option => groupHeaders.includes(option);
  // A help line is non-selectable and uses its own indent below the setting label.
  const isHelpLine = option => helpLines.includes(option);
  const isFixedRow = option => isChecklistSeparator(option) || isGroupHeader(option) || isHelpLine(option);

  return new Promise((resolve) => {
    const selected = options.map(option => !isFixedRow(option) && defaultSelected.includes(option));
    let cursor = 0;
    while (cursor < options.length && isFixedRow(options[cursor])) cursor += 1;
    if (cursor >= options.length && options.length > 0) cursor = 0;
    // `initial` names the option the cursor starts on, so a menu reopened after its submenu keeps its place.
    const initialIndex = initial === undefined ? -1 : options.indexOf(initial);
    if (initialIndex !== -1 && !isFixedRow(options[initialIndex])) cursor = initialIndex;
    let previousRows = 0;
    let viewStart = 0;
    let settled = false;

    function frameLines(width, budget) {
      let title = question ? [question] : [];
      // Header lines are decoration only: cursor and selection index into
      // `options`, so they never consume movement or toggles.
      const headers = header ? [...(Array.isArray(header) ? header : [header])] : [];
      let instructions = footer ? [footer] : [];
      const optionLines = options.map((option, i) => {
        const label = Array.isArray(displayOptions) && displayOptions[i] !== undefined
          ? displayOptions[i]
          : option;
        if (isHelpLine(option)) return wrapHelpLine(label, width, styleEnabled(output));
        if (isGroupHeader(option)) return `  ${label}`;
        if (isFixedRow(option)) {
          return '';
        }
        const marker = mode === 'multi' ? (selected[i] ? '[x]' : '[ ]') : '  ';
        const arrow = i === cursor ? '>' : ' ';
        return `${arrow} ${marker} ${label}`;
      });
      const rowCount = lines => lines.reduce((total, line) => total + rowsFor(line, width), 0);
      const complete = [...title, ...headers, ...optionLines, ...instructions];
      if (rowCount(complete) <= budget) {
        viewStart = 0;
        return complete;
      }

      const selectedRows = Math.min(budget, rowsFor(optionLines[cursor] || '', width));
      const auxiliaryRows = () => rowCount([...title, ...headers, ...instructions]);
      while (headers.length && auxiliaryRows() + selectedRows > budget) headers.pop();
      if (auxiliaryRows() + selectedRows > budget) instructions = [];
      if (auxiliaryRows() + selectedRows > budget) title = [];
      const available = budget - auxiliaryRows();

      if (cursor < viewStart) viewStart = cursor;
      while (viewStart < cursor && rowCount(optionLines.slice(viewStart, cursor + 1)) > available) {
        viewStart += 1;
      }
      // Scrolling can leave a help option at the top after its setting has moved offscreen.
      while (viewStart > 0 && viewStart < cursor && isHelpLine(options[viewStart])) {
        viewStart += 1;
      }
      const visible = [];
      let used = 0;
      for (let i = viewStart; i < optionLines.length; i += 1) {
        const rows = rowsFor(optionLines[i], width);
        if (used + rows > available) {
          if (i === cursor) visible.push(clipToRows(optionLines[i], width, available - used));
          break;
        }
        visible.push(optionLines[i]);
        used += rows;
      }
      return [...title, ...headers, ...visible, ...instructions];
    }

    function render(resized = false) {
      const width = terminalWidth(output);
      const height = Number.isFinite(output.rows) && output.rows > 0 ? Math.floor(output.rows) : Infinity;
      // Reserve the cursor's final blank row: a newline at the bottom of the
      // terminal would otherwise scroll the first row out of reach.
      const budget = Math.max(1, height - 1);
      // A help line omitted at a width too narrow to indent it carries no row.
      const lines = frameLines(width, budget).filter(line => line !== null);
      let frame = '';
      if (resized) {
        // Resize can reflow or discard old rows. Their old relative coordinates
        // are no longer safe; clear the visible screen and establish a new origin.
        frame += '\x1B[2J\x1B[H';
      } else if (previousRows > 0) {
        // Up to the first row of the previous frame, then erase everything
        // below the cursor so shorter lines leave no tail behind.
        frame += `\x1B[${previousRows}A`;
      }
      frame += (height === 1 ? '\r' : '') + '\x1B[0J';
      frame += lines.join('\n') + (height === 1 ? '\r' : '\n');
      output.write(frame);
      previousRows = height === 1 ? 0 : lines.reduce((total, line) => total + rowsFor(line, width), 0);
    }

    function onResize() {
      if (!settled) render(true);
    }

    function cleanup() {
      try {
        output.write('\x1B[?25h');
      } catch {
        // The output may have closed along with the input.
      }
      // Detaching the listener stays synchronous so a closed screen never
      // consumes a key meant for its successor; only the raw-mode teardown is
      // deferred.
      input.removeListener('keypress', onKey);
      input.removeListener('end', onInputClosed);
      input.removeListener('close', onInputClosed);
      input.removeListener('error', onInputClosed);
      if (typeof output.removeListener === 'function') output.removeListener('resize', onResize);
      releaseRawInput(input);
    }

    function finish(outcome) {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(outcome);
    }

    function onInputClosed() {
      finish({ status: 'input-closed' });
    }

    function onKey(str, key) {
      if (!key) return;
      if (key.sequence === '\x03' || str === 'q') {
        finish({ status: 'cancelled' });
        return;
      }
      if (key.name === 'left' || key.name === 'backspace' || key.name === 'escape') {
        finish({ status: 'back' });
        return;
      }
      if (toggleAll && mode === 'multi' && key.ctrl === true
          && typeof key.name === 'string' && key.name.toLowerCase() === 'a') {
        const firstSelectable = options.findIndex(option => !isFixedRow(option));
        if (firstSelectable < 0) return;
        const nextSelection = !selected[firstSelectable];
        options.forEach((option, index) => {
          if (!isFixedRow(option)) selected[index] = nextSelection;
        });
        render();
        return;
      }
      if (key.name === 'up') {
        let prev = cursor - 1;
        while (prev >= 0 && isFixedRow(options[prev])) prev -= 1;
        if (prev >= 0) cursor = prev;
        render();
      } else if (key.name === 'down') {
        let next = cursor + 1;
        while (next < options.length && isFixedRow(options[next])) next += 1;
        if (next < options.length) cursor = next;
        render();
        } else if (str === ' ') {
          if (isFixedRow(options[cursor])) return;
          if (mode === 'multi') {
            selected[cursor] = !selected[cursor];
          render();
        } else {
          finish({ status: 'confirmed', items: [options[cursor]] });
          }
        } else if (key.name === 'return') {
          if (isFixedRow(options[cursor]) && mode === 'single') return;
          if (mode === 'multi' && preventEmptyConfirm && !selected.some((marked, i) => marked && !isFixedRow(options[i]))) return;
          finish({
            status: 'confirmed',
            items: mode === 'multi' ? options.filter((_, i) => selected[i] && !isFixedRow(options[i])) : [options[cursor]],
          });
        }
      }

    acquireRawInput(input);
    input.on('keypress', onKey);
    input.on('end', onInputClosed);
    input.on('close', onInputClosed);
    input.on('error', onInputClosed);
    if (typeof output.on === 'function') output.on('resize', onResize);

    output.write('\x1B[?25l');
    render();
  });
}

function promptChecklist(items, defaultSelected, input, footer, navigatorOptions) {
  return runNavigator({
    mode: 'multi', options: items, defaultSelected, input, footer,
    preventEmptyConfirm: navigatorOptions?.preventEmptyConfirm === true,
    displayOptions: navigatorOptions?.displayOptions,
    header: navigatorOptions?.header,
    toggleAll: navigatorOptions?.toggleAll === true,
  });
}

// `navigatorOptions.groupHeaders` lists options that render as non-selectable group header rows;
// `navigatorOptions.helpLines` lists non-selectable options rendered at the help-line indent;
// `navigatorOptions.displayOptions` gives each option's visible text, index-aligned with `options`;
// `navigatorOptions.initial` names the option the cursor starts on.
async function promptSelect(question, options, input, footer = DEFAULT_SINGLE_SELECT_LEGEND, distinguishClosedInput = false, navigatorOptions = undefined) {
  const outcome = await runNavigator({
    mode: 'single', question, options, defaultSelected: [], input, footer,
    groupHeaders: navigatorOptions?.groupHeaders, helpLines: navigatorOptions?.helpLines, displayOptions: navigatorOptions?.displayOptions,
    header: navigatorOptions?.header, initial: navigatorOptions?.initial,
  });
  if (outcome.status === 'back') return BACK;
  if (outcome.status === 'input-closed') return distinguishClosedInput ? INPUT_CLOSED : null;
  return outcome.status === 'confirmed' ? outcome.items[0] : null;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copy(src, dest) {
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
}

function sha256Buffer(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function destinationRoots(harness, roots) {
  return { commands: path.join(roots.base, 'commands'), sai: path.join(roots.base, 'sai'), skills: path.join(roots.base, 'skills'), agents: path.join(roots.base, 'agents'), config: roots.base, root: roots.base };
}

// `userLevel` marks a user-level projection (the global root), which takes the repo copy whole (`userLevelDefinitionText`).
function installProjection(projection, targetPath, notices, { userLevel = false } = {}) {
  if (projection.strategy === 'merge-jsonc') {
    copyOpencodeConfig(targetPath, { notices });
    return;
  }
  if (projection.strategy === 'tunable-seed') {
    installAgentProjection(projection, notices, { userLevel });
    return;
  }
  if (projection.strategy === 'customizable-copy') {
    const source = projection.sourceText ?? fs.readFileSync(projection.sourcePath, 'utf8');
    let text = source;
    if (fs.existsSync(projection.destinationPath)) {
      const previous = fs.readFileSync(projection.destinationPath, 'utf8');
      if (userLevel) {
        text = userLevelDefinitionText(source, previous);
      } else {
        const keys = projection.harness === 'claude' ? CLAUDE_TUNABLE_KEYS : OPENCODE_TUNABLE_KEYS;
        text = preserveCustomizations(spliceTunables(source, previous, keys), previous);
      }
    }
    ensureDir(path.dirname(projection.destinationPath));
    fs.writeFileSync(projection.destinationPath, text);
    return;
  }
  if (projection.strategy === 'owned-copy') {
    throw new Error(`Projection ${projection.id} declares the retired owned-copy strategy; use tunable-seed`);
  }
  if (projection.strategy === 'copy-if-absent') {
    if (fs.existsSync(projection.destinationPath)) return;
    if (projection.sourceText !== undefined) {
      ensureDir(path.dirname(projection.destinationPath));
      fs.writeFileSync(projection.destinationPath, projection.sourceText);
      return;
    }
    copy(projection.sourcePath, projection.destinationPath);
    return;
  }
  if (projection.sourceText !== undefined) {
    ensureDir(path.dirname(projection.destinationPath));
    fs.writeFileSync(projection.destinationPath, projection.sourceText);
    return;
  }
  copy(projection.sourcePath, projection.destinationPath);
}

function installAgentProjection(projection, notices, { userLevel = false } = {}) {
  let stat;
  try { stat = fs.lstatSync(projection.destinationPath); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (stat && !stat.isFile()) {
    emitInstallerNotice(notices, `Skipped managed agent installation: ${projection.destinationPath} is a symbolic link or other non-regular destination. This destination was left unchanged. Review this path manually and provide a regular agent file or an absent destination before reinstalling.`);
    return 'skipped';
  }
  return tunableSeedInstaller(projection, { userLevel });
}

// The install root is the global directory whose absolute form the generated shell permission rules name.
// A project-local refresh writes into the project but still names the global candidates.
function globalInstallRoot(harness) {
  return harness === 'claude' ? CLAUDE_BASE : resolveOpencodeBase();
}

function expandForInstall(harness, roots, repoRoot = REPOSITORY_ROOT, installRoot = roots.base, projectScope = false) {
  const manifest = loadInstallManifest(repoRoot);
  return expandInstallManifest(manifest, {
    harness,
    repoRoot,
    destinationRoot: destinationRoots(harness, roots),
    installRoot,
    projectScope,
  });
}

function projectOverrideProjections(harness, projectPath, repoRoot = REPOSITORY_ROOT, installRoot = globalInstallRoot(harness)) {
  const base = path.resolve(projectPath, harness === 'claude' ? '.claude' : '.opencode');
  return expandForInstall(harness, { base }, repoRoot, installRoot, true)
    .filter(projection => ['customizable-copy', 'tunable-seed'].includes(projection.strategy));
}

// The projections that exist only in a project (`scope: "project"`), expanded for the given root.
function projectOnlyProjections(harness, base, repoRoot = REPOSITORY_ROOT) {
  return expandForInstall(harness, { base }, repoRoot, base, true).filter(projection => projection.scope === 'project');
}

function sameRealPath(left, right) {
  const real = (target) => {
    try { return fs.realpathSync(target); } catch { return path.resolve(target); }
  };
  return real(left) === real(right);
}

// The top-level directory of the git work tree that contains `directory`, or null outside any repository.
function gitTopLevel(directory) {
  const result = childProcess.spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: directory, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  if (result.error || result.status !== 0) return null;
  const top = result.stdout.trim();
  return top === '' ? null : top;
}

// A project-only command is removed from the user-global root: it would shadow the project wrappers.
// Claude Code commands are installed per project only; a directory or linked path is left in place with a notice.
function retireProjectOnlyUserRootFiles(targetPath, notices) {
  for (const projection of projectOnlyProjections('claude', targetPath)) {
    let stat;
    try { stat = fs.lstatSync(projection.destinationPath); } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      continue;
    }
    if (!stat.isFile() && !stat.isSymbolicLink()) {
      emitInstallerNotice(notices, `Skipped retired user-root command: ${projection.destinationPath} is a directory; no recursive deletion was performed.`);
      continue;
    }
    fs.unlinkSync(projection.destinationPath);
    emitInstallerNotice(notices, `Retired user-root command ${projection.destinationPath}: Claude Code commands are installed per project; run setup <dir> to install them in a project.`);
  }
}

// Every ancestor of `destination` below `base` must be a real directory, and the destination itself a regular file
// when it exists; anything else is reported and left unchanged. Missing ancestors are created on write.
function projectWriteIsSafe(base, destination, notices) {
  const relativeDirectories = path.relative(base, path.dirname(destination)).split(path.sep).filter(Boolean);
  let current = base;
  for (const part of relativeDirectories) {
    current = path.join(current, part);
    let stat;
    try { stat = fs.lstatSync(current); } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return true;
    }
    if (!stat.isDirectory()) {
      emitInstallerNotice(notices, `Skipped project-local definition: ${current} is a symbolic link or other non-regular path.`);
      return false;
    }
  }
  let stat;
  try { stat = fs.lstatSync(destination); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return true;
  }
  if (!stat.isFile()) {
    emitInstallerNotice(notices, `Skipped project-local definition: ${destination} is a symbolic link or other non-regular path.`);
    return false;
  }
  return true;
}

// Updating the global installation cannot refresh the local definitions that
// shadow it. Refresh the existing, manifest-owned files in the named project.
// Project-only projections (Claude Code commands) are also created when missing.
function refreshProjectOverrides(harness, projectPath, { notices, installRoot } = {}) {
  // A project that does not exist is not created by a refresh.
  if (!fs.existsSync(projectPath)) return;
  const base = path.resolve(projectPath, harness === 'claude' ? '.claude' : '.opencode');
  const userRoot = installRoot || globalInstallRoot(harness);
  // A project whose `.claude` is the user-global root would write user-root wrappers again, so nothing is written there.
  if (harness === 'claude' && sameRealPath(base, userRoot)) {
    emitInstallerNotice(notices, `Skipped project-local Claude Code commands: ${base} is the Claude Code user root, so no project wrapper is written there.`);
    return;
  }
  let baseStat;
  try { baseStat = fs.lstatSync(base); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    if (harness !== 'claude') return;
  }
  // Retirement cleanup trusts its root, so a linked project root is skipped
  // before any retired or current definition is touched.
  if (baseStat && !baseStat.isDirectory()) {
    emitInstallerNotice(notices, `Skipped project-local definitions: ${base} is a symbolic link or other non-regular path.`);
    return;
  }
  const retired = baseStat ? cleanupRetiredProjections(harness, { base }, { notices }) : [];
  for (const projection of projectOverrideProjections(harness, projectPath, REPOSITORY_ROOT, installRoot)) {
    if (projection.scope === 'project') {
      if (projectWriteIsSafe(base, projection.destinationPath, notices)) installProjection(projection, base, notices);
      continue;
    }
    let safe = true;
    for (const candidate of [path.dirname(projection.destinationPath), projection.destinationPath]) {
      let stat;
      try { stat = fs.lstatSync(candidate); } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        safe = false;
        break;
      }
      if (candidate === projection.destinationPath ? !stat.isFile() : !stat.isDirectory()) {
        emitInstallerNotice(notices, `Skipped project-local definition: ${candidate} is a symbolic link or other non-regular path.`);
        safe = false;
        break;
      }
    }
    if (!safe) continue;
    if (projection.strategy === 'tunable-seed') tunableSeedInstaller(projection);
    else installProjection(projection, base, notices);
  }
  carryRetiredCustomizations(retired, { notices });
}

function assertProjectionInputsUseOneStringEnvelope(projections, harness) {
  for (const projection of projections) {
    assertOneStringInvocationEnvelope(JSON.stringify(projection), `${harness} projection ${projection.id}`);
    const sourceText = projection.sourceText !== undefined
      ? projection.sourceText
      : fs.readFileSync(projection.sourcePath, 'utf8');
    assertOneStringInvocationEnvelope(sourceText, `${harness} projection ${projection.id}`);
  }
}

function cleanupRetiredProjections(harness, roots, { notices } = {}) {
  const manifest = loadInstallManifest(REPOSITORY_ROOT);
  const retirements = expandRetirementManifest(manifest, {
    harness,
    repoRoot: REPOSITORY_ROOT,
    destinationRoot: destinationRoots(harness, roots),
  });
  const base = path.resolve(roots.base);
  return retirements.map(retirement => {
    const destination = path.resolve(retirement.destinationPath);
    const parents = [];
    for (let directory = path.dirname(destination); directory !== base; directory = path.dirname(directory)) {
      if (path.dirname(directory) === directory) throw new Error(`Retired path ${destination} is outside ${base}`);
      parents.unshift(directory);
    }
    // The global root may itself be linked. Check it explicitly so a broken
    // root link is not mistaken for an absent ordinary directory.
    return retireOneProjection(retirement, destination, [base, ...parents], notices);
  });
}

function skipRetiredPath(notices, candidate, reason) {
  emitInstallerNotice(notices, `Skipped retired path: ${candidate} ${reason}.`);
}

function unlinkRetiredPath(destination, notices) {
  try {
    fs.unlinkSync(destination);
    return 'deleted';
  } catch (error) {
    if (error.code === 'ENOENT') return 'not-found';
    skipRetiredPath(notices, destination, `cannot be removed (${error.code || error.message})`);
    return 'skipped';
  }
}

// Each intermediate directory may be a link (the reported layout links the
// harness subdirectories to a sibling tree): follow it and require a directory.
// The destination entry itself is inspected without following it.
function retireOneProjection(retirement, destination, parents, notices) {
  for (const candidate of parents) {
    let stat;
    try { stat = fs.lstatSync(candidate); } catch (error) {
      if (error.code === 'ENOENT') return { ...retirement, action: 'not-found' };
      skipRetiredPath(notices, candidate, `is an unusable ancestor (${error.code || error.message})`);
      return { ...retirement, action: 'skipped' };
    }
    if (stat.isSymbolicLink()) {
      try {
        stat = fs.statSync(candidate);
        // A directory can be stat-able even when its entries cannot be reached.
        if (stat.isDirectory()) fs.accessSync(candidate, fs.constants.X_OK);
      } catch (error) {
        skipRetiredPath(notices, candidate, `is an unusable linked directory (${error.code || error.message})`);
        return { ...retirement, action: 'skipped' };
      }
    }
    if (!stat.isDirectory()) {
      skipRetiredPath(notices, candidate, 'is not a directory');
      return { ...retirement, action: 'skipped' };
    }
  }
  let stat;
  try { stat = fs.lstatSync(destination); } catch (error) {
    if (error.code === 'ENOENT') return { ...retirement, action: 'not-found' };
    skipRetiredPath(notices, destination, `is an unusable destination (${error.code || error.message})`);
    return { ...retirement, action: 'skipped' };
  }
  if (stat.isSymbolicLink()) {
    // A destination link is removed as a link: its target is never read or changed.
    return { ...retirement, action: unlinkRetiredPath(destination, notices) };
  }
  if (!stat.isFile()) {
    skipRetiredPath(notices, destination, 'is not a regular file or symbolic link');
    return { ...retirement, action: 'skipped' };
  }
  let bytes;
  try { bytes = fs.readFileSync(destination); } catch (error) {
    skipRetiredPath(notices, destination, `cannot be read (${error.code || error.message}) and the file is preserved`);
    return { ...retirement, action: 'skipped' };
  }
  // The content gate decides every regular-file deletion, including a file
  // reached through a linked ancestor outside the installation.
  if (!recognizedRetirement(bytes, retirement)) {
    skipRetiredPath(notices, destination, 'does not match a managed version and the file is preserved');
    return { ...retirement, action: 'skipped' };
  }
  // A retirement that names its replacement keeps the customizations below
  // the marker line: the file stays until carryRetiredCustomizations has
  // copied them into the replacement, then that function deletes it.
  const customizations = retirement.customizationsTo ? splitCustomizations(bytes.toString('utf8')).suffix : '';
  if (customizations.trim() !== '') return { ...retirement, action: 'pending-carry', customizations, retiredBytes: bytes };
  return { ...retirement, action: unlinkRetiredPath(destination, notices) };
}

// Copies the customizations of each recognized retired file still pending its
// carry into the replacement the install has just written, then deletes the
// retired file. A failed carry reports why and leaves the retired file in place.
// Runs after the projections of the same install.
function carryRetiredCustomizations(results, { notices } = {}) {
  for (const result of results) {
    if (result.action !== 'pending-carry') continue;
    const target = path.join(path.dirname(result.destinationPath), result.customizationsTo);
    const skipCarry = reason => {
      emitInstallerNotice(notices, `Customizations of retired ${result.destinationPath} were not carried: ${reason}; the retired file is preserved.`);
      result.action = 'skipped';
    };
    // Projection writes run between recognition and carry. Verify that we
    // are still carrying from, and will unlink, the same recognized content.
    try {
      if (!fs.lstatSync(result.destinationPath).isFile() || !fs.readFileSync(result.destinationPath).equals(result.retiredBytes)) {
        skipCarry('the retired destination changed since recognition');
        continue;
      }
    } catch (error) {
      skipCarry(`the retired destination cannot be verified (${error.code || error.message})`);
      continue;
    }
    let current;
    try {
      // Like agent projection, carry must not write through a successor link.
      if (!fs.lstatSync(target).isFile()) {
        skipCarry(`successor ${target} is not a regular file`);
        continue;
      }
      current = splitCustomizations(fs.readFileSync(target, 'utf8'));
    } catch (error) {
      skipCarry(error.code === 'ENOENT'
        ? `successor ${target} is missing`
        : `successor ${target} cannot be read (${error.code || error.message})`);
      continue;
    }
    if (!current.hasMarker) {
      skipCarry(`${target} has no customization marker`);
      continue;
    }
    // A previous attempt may already have copied the suffix but failed to unlink.
    if (!current.suffix.endsWith(result.customizations)) {
      const suffix = current.suffix.trim() === ''
        ? result.customizations
        : `${current.suffix.endsWith('\n') ? current.suffix : `${current.suffix}\n`}${result.customizations}`;
      try { fs.writeFileSync(target, current.managed + suffix); } catch (error) {
        skipCarry(`successor ${target} cannot be written (${error.code || error.message})`);
        continue;
      }
    }
    result.action = unlinkRetiredPath(result.destinationPath, notices);
  }
}

function listMdFiles(dir) {
  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.md'))
    .map(f => path.join(dir, f));
}

function listMdFilesRecursive(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];

  entries.forEach((entry) => {
    const entryPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...listMdFilesRecursive(entryPath));
      return;
    }

    if (entry.isFile() && entry.name.endsWith('.md')) {
      files.push(entryPath);
    }
  });

  return files;
}

const DISTRIBUTED_PRESET_PREFIX = '[sai-default]-';
const DISTRIBUTED_PRESET_SUFFIX = '.json';

function presetLibraryPath(targetPath) {
  return path.join(targetPath, 'sai', 'presets');
}

// The expanded manifest projections place every distributed preset inside the
// harness preset library, so the current destinations come from the projections
// themselves and a new distributed preset joins the cleanup with no extra list.
function distributedPresetDestinations(projections, targetPath) {
  const library = presetLibraryPath(targetPath);
  return projections
    .map(projection => path.resolve(projection.destinationPath))
    .filter(destination => {
      const relative = path.relative(library, destination);
      return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`)
        && !path.isAbsolute(relative);
    });
}

// A link at `sai`, at the library, or at any component of a current preset
// destination below the harness root may point elsewhere for the same harness,
// such as a library shared by two Claude Code roots. It must resolve, and its
// real path must lie outside the other harness's root, so neither the
// projection nor the cleanup can reach another harness library through it.
// `foreignRoot` is called only when a link is found, so an install without
// links never resolves the other harness's root.
function assertPresetPathsAreReal(targetPath, destinations, foreignRoot) {
  const root = path.resolve(targetPath);
  const candidates = new Set([
    path.join(root, 'sai'),
    presetLibraryPath(root),
  ]);
  for (const destination of destinations) {
    const components = [];
    for (let current = destination; current !== root && path.dirname(current) !== current; current = path.dirname(current)) {
      components.push(current);
    }
    for (const component of components.reverse()) candidates.add(component);
  }
  let foreign;
  for (const candidate of candidates) {
    let stat;
    try {
      stat = fs.lstatSync(candidate);
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw new Error(`Cannot inspect preset path ${candidate}: ${error.code || error.message}`);
    }
    if (!stat.isSymbolicLink()) continue;
    let real;
    try {
      real = fs.realpathSync(candidate);
    } catch (error) {
      throw new Error(`Cannot install presets: ${candidate} is a symbolic link that does not resolve (${error.code || error.message}).`);
    }
    if (foreign === undefined) foreign = realOrResolved(foreignRoot());
    if (isSameOrInside(real, foreign)) {
      throw new Error(`Cannot install presets: ${candidate} is a symbolic link into the other harness root ${foreign}.`);
    }
  }
}

function realOrResolved(target) {
  try {
    return fs.realpathSync(target);
  } catch {
    return path.resolve(target);
  }
}

function isSameOrInside(candidate, parent) {
  const relative = path.relative(parent, candidate);
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

// A regular JSON file with the reserved prefix is a distributed default that
// this install did not project, so it is stale. Nested files are covered;
// directories, symbolic links, personal presets, and non-JSON files stay.
function removeStaleDistributedPresets(targetPath, destinations) {
  const library = presetLibraryPath(targetPath);
  const visit = (directory, projectedPaths) => {
    let entries;
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch (error) {
      throw new Error(`Cannot inspect preset directory ${directory}: ${error.code || error.message}`);
    }
    const names = new Set(entries.map(entry => entry.name));
    const current = new Set();
    const projectedChildren = new Map();
    for (const [component, ...rest] of projectedPaths) {
      let actual = component;
      if (!names.has(actual)) {
        // A copy to an existing case-insensitive alias refreshes the entry
        // without changing the spelling reported by readdir.
        const projectedPath = path.join(directory, component);
        const aliases = entries.filter(entry => entry.name.toLowerCase() === component.toLowerCase());
        try {
          fs.lstatSync(projectedPath);
        } catch (error) {
          throw new Error(`Cannot inspect preset path ${projectedPath}: ${error.code || error.message}`);
        }
        if (aliases.length !== 1) throw new Error(`Cannot identify projected preset path ${projectedPath}`);
        actual = aliases[0].name;
      }
      if (rest.length === 0) current.add(actual);
      else {
        if (!projectedChildren.has(actual)) projectedChildren.set(actual, []);
        projectedChildren.get(actual).push(rest);
      }
    }
    let removed = 0;
    for (const entry of entries) {
      const full = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        removed += visit(full, projectedChildren.get(entry.name) || []);
        continue;
      }
      if (!entry.isFile()) continue;
      if (!entry.name.startsWith(DISTRIBUTED_PRESET_PREFIX) || !entry.name.endsWith(DISTRIBUTED_PRESET_SUFFIX)) continue;
      if (current.has(entry.name)) continue;
      try {
        fs.unlinkSync(full);
      } catch (error) {
        throw new Error(`Cannot remove stale preset ${full}: ${error.code || error.message}`);
      }
      removed += 1;
    }
    return removed;
  };
  return visit(library, destinations.map(destination => path.relative(library, destination).split(path.sep)));
}

function assertHarnessCommandsUseOneStringEnvelope(harness) {
  const commandsDir = path.join(REPOSITORY_ROOT, 'commands', harness);
  for (const commandPath of listMdFilesRecursive(commandsDir)) {
    assertOneStringInvocationEnvelope(fs.readFileSync(commandPath, 'utf8'), commandPath);
  }
}

function assertInstalledMarkdownSourcesUseOneStringEnvelope() {
  const sourceRoots = ['commands', 'sai', 'skills', 'agents'];
  for (const root of sourceRoots) {
    const sourceDir = path.join(REPOSITORY_ROOT, root);
    for (const sourcePath of listMdFilesRecursive(sourceDir)) {
      try {
        assertOneStringInvocationEnvelope(fs.readFileSync(sourcePath, 'utf8'), sourcePath);
      } catch (error) {
        // The worker matrix validates generated opencode binding text before
        // this census.  A source entry that vanished between directory walk
        // and read is therefore safe to skip; all other read and validation
        // errors remain fatal.
        if (error.code === 'ENOENT' && sourcePath.startsWith(OPENCODE_BINDINGS_DIR) && isGeneratedOpencodeBindingPath(sourcePath)) continue;
        throw error;
      }
    }
  }
}

function installClaude(destBase, { projectPath, notices, opencodeBase } = {}) {
  assertHarnessCommandsUseOneStringEnvelope('claude');
  validateClaudeWorkerBindings();
  assertInstalledMarkdownSourcesUseOneStringEnvelope();
  const targetPath = destBase || CLAUDE_BASE;
  const projections = expandForInstall('claude', { base: targetPath });
  const presetDestinations = distributedPresetDestinations(projections, targetPath);
  assertPresetPathsAreReal(targetPath, presetDestinations, () => opencodeBase || resolveOpencodeBase());
  require('./audit-name-migration').prepare(targetPath);
  const retired = cleanupRetiredProjections('claude', { base: targetPath }, { notices });
  for (const projection of projections) installProjection(projection, targetPath, notices, { userLevel: true });
  carryRetiredCustomizations(retired, { notices });
  retireProjectOnlyUserRootFiles(targetPath, notices);
  if (projectPath) refreshProjectOverrides('claude', projectPath, { notices, installRoot: targetPath });

  writeVersionMarker(targetPath);
  return removeStaleDistributedPresets(targetPath, presetDestinations);
}

function installOpencode(destBase, { spawnSync: spawnFn, env: runEnv, notices, projectPath, claudeBase } = {}) {
  assertHarnessCommandsUseOneStringEnvelope('opencode');
  validateOpencodeWorkerBindings();
  assertInstalledMarkdownSourcesUseOneStringEnvelope();
  const resolveOptions = {};
  if (spawnFn !== undefined) resolveOptions.spawnSync = spawnFn;
  if (runEnv !== undefined) resolveOptions.env = runEnv;
  const targetPath = destBase || (Object.keys(resolveOptions).length > 0 ? resolveOpencodeBase(resolveOptions) : resolveOpencodeBase());
  const projections = expandForInstall('opencode', { base: targetPath });
  assertProjectionInputsUseOneStringEnvelope(projections, 'Opencode');
  const presetDestinations = distributedPresetDestinations(projections, targetPath);
  assertPresetPathsAreReal(targetPath, presetDestinations, () => claudeBase || CLAUDE_BASE);
  require('./audit-name-migration').prepare(targetPath);
  const retired = cleanupRetiredProjections('opencode', { base: targetPath }, { notices });
  for (const projection of projections) installProjection(projection, targetPath, notices, { userLevel: true });
  carryRetiredCustomizations(retired, { notices });
  if (projectPath) refreshProjectOverrides('opencode', projectPath, { notices, installRoot: targetPath });

  writeVersionMarker(targetPath);
  return removeStaleDistributedPresets(targetPath, presetDestinations);
}

function printOpencodeConfigMessage(base, opencodeBaseForPattern, notices) {
  const agentsDisplay = opencodeAgentsDisplayFor(opencodeBaseForPattern);
  const examplePath = path.join(REPOSITORY_ROOT, 'configs', 'opencode.jsonc');
  const lines = [
    `Opencode config already exists at ${base}. Ensure experimental.subagent_depth is set to 2:`,
    '  "experimental": {',
    '    "subagent_depth": 2',
    '  }',
    `See ${examplePath} for a reference example.`,
    `The installer only ensures experimental.subagent_depth = 2 in an existing config and leaves everything else untouched. The generic agents (budget-explorer, budget-executor, budget-subagent) are managed agent files under ${agentsDisplay} and need no config entry.`,
  ];
  if (Array.isArray(notices)) {
    for (const line of lines) notices.push(line);
    return;
  }
  for (const line of lines) console.log(line);
}

const OPENCODE_SAI_PERMISSION_PATTERN = OPENCODE_SAI_PERMISSION_PATTERN_FALLBACK;
const PERMISSION_ACTIONS = new Set(['allow', 'ask', 'deny']);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function createPermissionMatchContext(overrides = {}) {
  return {
    homeDirectory: overrides.homeDirectory || os.homedir(),
    caseSensitive: overrides.caseSensitive ?? process.platform !== 'win32',
    separators: overrides.separators || ['/', '\\'],
  };
}

function normalizePermissionPattern(value, context) {
  let expanded = value;
  if (expanded === '~') expanded = context.homeDirectory;
  else if (expanded.startsWith('~/') || expanded.startsWith('~\\')) {
    expanded = context.homeDirectory + expanded.slice(1);
  } else if (expanded === '$HOME') expanded = context.homeDirectory;
  else if (expanded.startsWith('$HOME/') || expanded.startsWith('$HOME\\')) {
    expanded = context.homeDirectory + expanded.slice(5);
  }

  for (const separator of context.separators) {
    if (separator !== '/') expanded = expanded.split(separator).join('/');
  }

  const prefix = expanded.startsWith('/') ? '/' : '';
  const segments = [];
  for (const segment of expanded.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..' && segments.length > 0 && segments.at(-1) !== '..') {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  const normalized = prefix + segments.join('/');
  return context.caseSensitive ? normalized : normalized.toLowerCase();
}

function wildcardMatches(value, pattern) {
  const expression = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${expression}$`, 's').test(value);
}

function invalidPermissionResult(text, location, detail, opencodeBaseForPattern) {
  const pattern = opencodeSaiPermissionPatternFor(opencodeBaseForPattern);
  return {
    text,
    redundantKeys: [],
    messages: [
      `OpenCode SAI permission: no change for ${pattern}; ${location} has invalid ${detail}; expected allow, ask, deny, or a rule object.`,
    ],
  };
}

function classifySaiPermission(permission, context, opencodeBaseForPattern) {
  if (permission === undefined) return { action: 'append' };
  if (typeof permission === 'string') {
    if (!PERMISSION_ACTIONS.has(permission)) {
      return { invalid: ['permission', 'action'] };
    }
    return { action: 'preserve-scalar', value: permission, location: 'permission' };
  }
  if (Array.isArray(permission)) return { invalid: ['permission', 'array'] };
  if (!isPlainObject(permission)) return { invalid: ['permission', 'shape'] };

  const external = permission.external_directory;
  if (external === undefined) return { action: 'append' };
  if (typeof external === 'string') {
    if (!PERMISSION_ACTIONS.has(external)) {
      return { invalid: ['permission.external_directory', 'action'] };
    }
    return { action: 'preserve-scalar', value: external, location: 'permission.external_directory' };
  }
  if (!isPlainObject(external)) return { invalid: ['permission.external_directory', 'shape'] };

  const pattern = opencodeSaiPermissionPatternFor(opencodeBaseForPattern);
  const probePattern = opencodeSaiProbeFor(opencodeBaseForPattern);
  const generated = normalizePermissionPattern(pattern, context);
  const probe = normalizePermissionPattern(probePattern, context);
  let equivalent = false;
  let equivalentCandidate;
  let effective;
  for (const [candidate, action] of Object.entries(external)) {
    if (!PERMISSION_ACTIONS.has(action)) {
      return {
        invalid: [
          'permission.external_directory',
          'action',
        ],
      };
    }
    const normalized = normalizePermissionPattern(candidate, context);
    if (normalized === generated) {
      equivalent = true;
      equivalentCandidate = candidate;
    }
    if (wildcardMatches(probe, normalized)) effective = action;
  }

  if (effective === 'ask' || effective === 'deny') {
    return { action: 'restricted', value: effective, equivalentCandidate };
  }
  return { action: equivalent ? 'unchanged' : 'append' };
}

function mergeOpencodeAgents(text, permissionContext = createPermissionMatchContext(), opencodeBaseForPattern) {
  if (!jsoncParser) return null;
  const { parse, modify, applyEdits } = jsoncParser;
  const errors = [];
  const root = parse(text, errors, { allowTrailingComma: true });
  if (errors.length > 0 || !isPlainObject(root)) return null;

  const redundantKeys = isPlainObject(root.agent)
    ? ['explore', 'executor', 'budget'].filter(key => Object.prototype.hasOwnProperty.call(root.agent, key))
    : [];

  const formattingOptions = { insertSpaces: true, tabSize: 2 };
  let out = text;
  const messages = [];

  // The only ensured write in an existing config is
  // experimental.subagent_depth = 2: create the block when missing and raise
  // it when below 2. Everything else — including permission.external_directory
  // with custom values and top-level subagent_depth — is left untouched.
  const needsExperimentalWrite = (() => {
    if (root.experimental === undefined) return true;
    if (!isPlainObject(root.experimental)) return true;
    if (!Object.hasOwn(root.experimental, 'subagent_depth')) return true;
    const value = root.experimental.subagent_depth;
    return !(typeof value === 'number' && Number.isFinite(value) && value >= 2);
  })();
  if (needsExperimentalWrite) {
    out = applyEdits(out, modify(out, ['experimental', 'subagent_depth'], 2, { formattingOptions }));
  }

  return { text: out, messages, redundantKeys };
}

function copyOpencodeConfig(destBase, { opencodeBaseForPattern, spawnSync: spawnFn, env: runEnv, notices } = {}) {
  const resolveOptions = {};
  if (spawnFn !== undefined) resolveOptions.spawnSync = spawnFn;
  if (runEnv !== undefined) resolveOptions.env = runEnv;
  const hasResolveOverride = Object.keys(resolveOptions).length > 0;
  const resolved = hasResolveOverride ? resolveOpencodeBase(resolveOptions) : resolveOpencodeBase();
  const base = destBase || resolved;
  const patternBase = opencodeBaseForPattern !== undefined ? opencodeBaseForPattern : resolved;
  const hasJson = fs.existsSync(path.join(base, 'opencode.json'));
  const hasJsonc = fs.existsSync(path.join(base, 'opencode.jsonc'));

  if (!hasJson && !hasJsonc) {
    const target = path.join(base, 'opencode.jsonc');
    copy(path.join(REPOSITORY_ROOT, 'configs', 'opencode.jsonc'), target);
    let initial = fs.readFileSync(target, 'utf8');
    const rewritten = rewriteOpencodeConfigPrefixes(initial, patternBase);
    if (rewritten !== initial) fs.writeFileSync(target, rewritten);
    initial = rewritten;
    const merged = mergeOpencodeAgents(initial, createPermissionMatchContext(), patternBase);
    if (merged && merged.text !== initial) fs.writeFileSync(target, merged.text);
    emitInstallerNotice(notices, `Created Opencode config at ${target} from configs/opencode.jsonc reference example.`);
    return;
  }

  // Precedence: opencode.json is merged over opencode.jsonc when both exist (ADR 0030).
  const target = path.join(base, hasJson ? 'opencode.json' : 'opencode.jsonc');
  const merged = mergeOpencodeAgents(fs.readFileSync(target, 'utf8'), createPermissionMatchContext(), patternBase);

  if (!merged) {
    printOpencodeConfigMessage(base, patternBase, notices);
    return;
  }

  if (merged.text !== fs.readFileSync(target, 'utf8')) {
    fs.writeFileSync(target, merged.text);
  }
  if (merged.redundantKeys.length > 0) {
    const agentsDisplay = opencodeAgentsDisplayFor(patternBase);
    emitInstallerNotice(notices, `Migration notice: legacy opencode agent keys detected in ${target}: ${merged.redundantKeys.join(', ')}. SAI now uses ${agentsDisplay}{budget-explorer,budget-executor,budget-subagent}.md. Review legacy settings and migrate needed options manually; an agent.explore entry can still override OpenCode's built-in explore. Tune model and optional variant in the matching new user-level agent file; under the tunable-seed lifecycle a reinstall overwrites them with the repo values, and only the text below the customization marker is kept. The installer never edits these config keys.`);
  }
  for (const message of merged.messages) emitInstallerNotice(notices, message);
}

function readJsoncConfigAt(filePath) {
  let parser = null;
  try {
    parser = require('jsonc-parser');
  } catch {
    parser = jsoncParser;
  }
  let text;
  try {
    text = fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
  try {
    if (parser) {
      const errors = [];
      const root = parser.parse(text, errors, { allowTrailingComma: true });
      if (errors.length > 0 || !isPlainObject(root)) return null;
      return root;
    }
    const parsed = JSON.parse(text);
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

// Accepts the opencode v1 shape (`mcp.codegraph`, `enabled`) and the v2 shape
// CodeGraph writes (`mcp.servers.codegraph`, `disabled`).
function isCodegraphMcpEnabledInConfig(root) {
  if (!isPlainObject(root) || !isPlainObject(root.mcp)) return false;
  if (isPlainObject(root.mcp.servers)) {
    const server = root.mcp.servers.codegraph;
    if (isPlainObject(server) && server.disabled !== true) return true;
  }
  const entry = root.mcp.codegraph;
  if (!isPlainObject(entry)) return false;
  return entry.enabled !== false;
}

function codegraphDbPathFor(projectRoot) {
  return path.join(projectRoot, '.codegraph', 'codegraph.db');
}

function isCodegraphMcpConfigured({ globalBase, projectRoot } = {}) {
  const candidates = [];
  if (typeof globalBase === 'string' && globalBase !== '') {
    candidates.push(path.join(globalBase, 'opencode.json'));
    candidates.push(path.join(globalBase, 'opencode.jsonc'));
  }
  if (typeof projectRoot === 'string' && projectRoot !== '') {
    candidates.push(path.join(projectRoot, 'opencode.json'));
    candidates.push(path.join(projectRoot, 'opencode.jsonc'));
    candidates.push(path.join(projectRoot, '.opencode', 'opencode.json'));
    candidates.push(path.join(projectRoot, '.opencode', 'opencode.jsonc'));
  }
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    const root = readJsoncConfigAt(candidate);
    if (root && isCodegraphMcpEnabledInConfig(root)) return true;
  }
  return false;
}

// Three-layer CodeGraph state for the install output: binary → MCP → db.
// Recommend-only: the installer never runs a CodeGraph command automatically.
// Each absence recommends its own command; a stale index does not warn.
function emitCodegraphStateNotices({
  projectRoot = process.cwd(),
  opencodeBase,
  notices,
  probe = probeCodegraph,
  mcpConfigured,
  dbExists,
} = {}) {
  if (!probe()) {
    emitInstallerNotice(notices, `CodeGraph CLI not found — install it with ${CODEGRAPH_CLI_INSTALL_CMD} (system-level installation).`);
    return;
  }
  const resolvedBase = opencodeBase !== undefined ? opencodeBase : resolveOpencodeBase();
  const mcpOk = typeof mcpConfigured === 'boolean'
    ? mcpConfigured
    : isCodegraphMcpConfigured({ globalBase: resolvedBase, projectRoot });
  if (!mcpOk) {
    emitInstallerNotice(notices, `CodeGraph MCP not configured — run \`${CODEGRAPH_MCP_INSTALL_CMD}\`.`);
  }
  const dbPath = codegraphDbPathFor(projectRoot);
  const indexOk = typeof dbExists === 'boolean' ? dbExists : fs.existsSync(dbPath);
  if (!indexOk) {
    emitInstallerNotice(notices, `CodeGraph index not found at ${dbPath} — run \`codegraph init\` in ${projectRoot}.`);
  }
}

function detectInstalledEditors(overrides = {}) {
  const claudeBase = overrides.claudeBase || CLAUDE_BASE;
  let opencodeBase;
  if (overrides.opencodeBase !== undefined && overrides.opencodeBase !== null) {
    opencodeBase = overrides.opencodeBase;
  } else {
    const resolveOptions = {};
    if (overrides.spawnSync !== undefined) resolveOptions.spawnSync = overrides.spawnSync;
    if (overrides.env !== undefined) resolveOptions.env = overrides.env;
    opencodeBase = Object.keys(resolveOptions).length > 0 ? resolveOpencodeBase(resolveOptions) : resolveOpencodeBase();
  }
  const detected = [];
  if (fs.existsSync(claudeBase)) detected.push('Claude Code');
  if (fs.existsSync(opencodeBase)) detected.push('Opencode');
  return detected;
}

async function main() {
  const resolvedOpencodeBase = resolveOpencodeBase();
  const preselected = detectInstalledEditors({ opencodeBase: resolvedOpencodeBase });
  const defaults = preselected.length > 0 ? preselected : ['Opencode'];
  let outcome;
  do {
    // This is the first screen of the installer, so stepping back has nowhere
    // to go: redraw it rather than abandoning the run.
    outcome = await promptChecklist(['Claude Code', 'Opencode'], defaults);
  } while (outcome.status === 'back');

  if (outcome.status === 'non-interactive') {
    console.error('Error: interactive mode requires a TTY. Run directly in a terminal.');
    process.exit(1);
  }
  if (outcome.status === 'cancelled') {
    process.exit(0);
  }

  const choices = outcome.items;

  if (choices.length === 0) {
    console.log('Nothing selected. Exiting.');
    process.exit(0);
  }

  const notices = [];

  if (choices.includes('Claude Code')) {
    const claudeProjectRoot = gitTopLevel(process.cwd());
    const claudeRemoved = installClaude(undefined, { projectPath: claudeProjectRoot || undefined, notices, opencodeBase: resolvedOpencodeBase });
    if (claudeRemoved > 0) console.log(`Removed ${claudeRemoved} stale distributed preset(s) from the Claude Code preset library.`);
    console.log(claudeProjectRoot
      ? `Claude commands installed to: ${path.join(claudeProjectRoot, '.claude', 'commands')} (per project: run setup <dir> in each other project that needs them)`
      : 'Claude commands are installed per project: run setup <dir> in each project that needs them.');
    if (!claudeProjectRoot) {
      emitInstallerNotice(notices, 'This directory is outside a git repository, so no project wrapper was installed: run setup <dir> in each project that needs shared-ai commands.');
    }
    console.log(`Claude SAI commands/instructions installed to: ${path.join(CLAUDE_BASE, 'sai')}`);
    console.log(`Claude skills installed to: ${path.join(CLAUDE_BASE, 'skills')}`);
  }

  if (choices.includes('Opencode')) {
    if (choices.includes('Claude Code')) console.log();
    await offerOpencodeInstall({ notices });
    const opencodeRemoved = installOpencode(resolvedOpencodeBase, { notices, projectPath: process.cwd() });
    if (opencodeRemoved > 0) console.log(`Removed ${opencodeRemoved} stale distributed preset(s) from the OpenCode preset library.`);
    console.log(`Opencode commands installed to: ${path.join(resolvedOpencodeBase, 'commands')}`);
    console.log(`Opencode SAI commands/instructions installed to: ${path.join(resolvedOpencodeBase, 'sai')}`);
    console.log(`Opencode skills installed to: ${path.join(resolvedOpencodeBase, 'skills')}`);
  }

  await offerWritingForAgentsInstall({ assistants: choices, opencodeBase: resolvedOpencodeBase, notices });
  await offerCodegraphInstall({ notices });
  emitCodegraphStateNotices({ projectRoot: process.cwd(), opencodeBase: resolvedOpencodeBase, notices });

  const seenNotices = new Set();
  const uniqueNotices = [];
  for (const line of notices) {
    if (seenNotices.has(line)) continue;
    seenNotices.add(line);
    uniqueNotices.push(line);
  }
  if (uniqueNotices.length > 0) {
    console.log();
    for (const line of uniqueNotices) console.log(line);
  }

  console.log();
  console.log(
    "Reminder: run 'npx github:mmadariaga/shared-ai setup' in each project to configure the SAI workflow."
  );
}

if (require.main === module) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = {
  queryWaitControls,
  PACKAGE_VERSION,
  ensureDir,
  copy,
  listMdFiles,
  listMdFilesRecursive,
  installClaude,
  installOpencode,
  refreshProjectOverrides,
  projectOverrideProjections,
  projectOnlyProjections,
  gitTopLevel,
  copyOpencodeConfig,
  main,
  promptChecklist,
  promptSelect,
  runNavigator,
  prepareLineInput,
  styleEnabled,
  BACK,
  INPUT_CLOSED,
  CHECKLIST_SEPARATOR,
  isChecklistSeparator,
  CLAUDE_BASE,
  OPENCODE_BASE,
  OPENCODE_SAI_PERMISSION_PATTERN,
  OPENCODE_SAI_PERMISSION_PATTERN_FALLBACK,
  resolveOpencodeBase,
  parseOpencodeDebugPathsOutput,
  opencodeSaiPermissionPatternFor,
  opencodeSaiProbeFor,
  opencodeAgentsDisplayFor,
  rewriteOpencodeConfigPrefixes,
  isDefaultOpencodeBase,
  toPosixOpencodePath,
  printOpencodeConfigMessage,
  detectInstalledEditors,
  readJsoncConfigAt,
  isCodegraphMcpEnabledInConfig,
  codegraphDbPathFor,
  isCodegraphMcpConfigured,
  emitCodegraphStateNotices,
  OPENCODE_INSTALL_CMD,
  probeOpencode,
  runOpencodeInstall,
  promptYesNoReadline,
  offerOpencodeInstall,
  CODEGRAPH_CLI_INSTALL_CMD,
  CODEGRAPH_MCP_INSTALL_CMD,
  probeCodegraph,
  runCodegraphInstall,
  offerCodegraphInstall,
  WRITING_FOR_AGENTS_SKILLS_ARGS,
  SKILLS_RUNNERS,
  invokingSkillsRunner,
  selectSkillsRunner,
  writingForAgentsCommandFor,
  probeWritingForAgents,
  runWritingForAgentsInstall,
  offerWritingForAgentsInstall,
  OPENSPEC_INSTALL_CMD,
  probeOpenspec,
  runOpenspecInstall,
  offerOpenspecInstall,
  CODEGRAPH_UPGRADE_CMD,
  CODEGRAPH_MANUAL_UPGRADE_CMD,
  CODEGRAPH_INDEX_CMD,
  OPENSPEC_UPGRADE_CMD,
  readCliVersion,
  resolveCliPath,
  runCliUpgrade,
  offerCliUpgrade,
  runCodegraphIndex,
  offerCodegraphReindex,
  MANAGED_WORKERS,
  CLAUDE_DESIGN_WORKER_AGENT,
  CLAUDE_SPEC_WORKER_AGENT,
  CLAUDE_REVIEW_WORKER_AGENT,
  cleanupRetiredProjections,
  carryRetiredCustomizations,
  installProjection,
  sha256Buffer,
  CLAUDE_TUNABLE_KEYS,
  OPENCODE_TUNABLE_KEYS,
  tunableSeedInstaller,
  userLevelDefinitionText,
  deleteSidecarUnderShapeGuard,
  stripTunableLines,
  managedDefinitionBytes,
  spliceTunables,
  matrixBindings,
  matrixWorkerRoster,
  __test: {
    mergeOpencodeAgents,
    classifySaiPermission,
    invalidPermissionResult,
    expectedDispatchPrompt,
    parseInitialDispatches,
    parseClaudeInitialDispatches,
    validateClaudeWorkerBindings,
    validateOpencodeWorkerBindings,
    createPermissionMatchContext,
    normalizePermissionPattern,
    wildcardMatches,
    resolveOpencodeBase,
    parseOpencodeDebugPathsOutput,
    opencodeSaiPermissionPatternFor,
    opencodeSaiProbeFor,
  },
};
