'use strict';

// Dead-reference detection for the instruction files of this repository: a prompt
// (card, policy, step file, wrapper, agent, or skill) names a repository path, a tool
// file, a tool subcommand, a tool option, or a setting id that no longer exists.
//
// The check reads two things only, outside fenced code blocks: `Fetch` directives and
// inline code spans. Prose outside a code span is not checked, and a fenced code block
// is content for another agent. References are found with regular expressions; no
// Markdown parser is involved.
//
// A path reference is a token containing `/` that begins at the repository: its first
// segment names an entry of the repository root, or the token carries the installed
// layout of a harness root. A token that begins elsewhere (`n/a`, `steps/common.md`,
// `https://…`, a slash command, an absolute path) names no repository path and is
// outside the check.
//
// Sources of truth load as modules: a tool's `USAGE` declaration supplies its
// subcommands and options, and `CATALOGUE` in `sai/tools/project-settings.js` supplies
// the known setting ids. The installation correspondence in `sai/install-manifest.json`
// resolves a path written in the installed layout to its repository source.

const fs = require('node:fs');
const path = require('node:path');

// The roots whose Markdown files are instruction files. Documentation, decision records,
// and published specifications are outside the check.
const ROOTS = ['sai', 'skills', 'commands', 'agents'];

// A template marker or a wildcard names no literal target (E4): `{name}`, `<slug>`, `*`.
const TEMPLATE_MARKER = /[<>{}*]/;
// Paths to artifacts of the target project rather than of this repository (E4).
const TARGET_PROJECT_PATH = /^(?:openspec|\.sai)\//;
// The installed layout of an instruction reference, project-local or user-global.
const INSTALL_PREFIX = /^(?:\.opencode|\.claude|~\/\.config\/opencode|~\/\.claude)\//;
const FENCE = /^\s*(```+|~~~+)/;
const DIRECTIVE = /\b(?:Also fetch|Fetch)\??[ \t]+`?@([^\s`]+)`?/g;
const SETTING_ID = /^[A-Za-z][\w-]*(?:\.[A-Za-z][\w-]*)+$/;
// The extensions that make a dotted token a bare file name rather than a setting id (E11):
// `explore.md` or `archive.json` names a file even though its first segment is a setting family.
const FILE_EXTENSIONS = new Set(['md', 'json', 'jsonc', 'yaml', 'yml', 'js', 'cjs', 'mjs', 'ts', 'tsx', 'jsx', 'txt', 'sh', 'toml', 'xml', 'html', 'css', 'lock', 'log', 'gradle', 'py', 'csv']);
// A trailing `:<line>` or `:<start>-<end>` locates a line inside the named file (E4).
const LINE_SUFFIX = /:\d+(?:-\d+)?$/;
const MARKDOWN_EDGE = /^[\[("'`\u201c]+|[\]"'\u201d`),;:.]+$/g;

// The dead references the check found when it was introduced (E10): the suite passes with
// them in place, so a stale rule can be removed later without fixing every prompt at once.
// Each entry names its file and the reference as the file writes it. Removing a stale rule
// removes its entry; an entry that starts resolving fails the suite until it is deleted.
const KNOWN_DEAD = [
  { file: 'sai/commands/explore/steps/poc-lane.md', reference: '@sai/orchestration/workers/bindings/direct-build-worker.md' },
  { file: 'sai/commands/archive/coordinator.md', reference: '@sai/orchestration/workers/bindings/archive-worker.md' },
  { file: 'sai/commands/archive/coordinator.md', reference: '@sai/orchestration/workers/bindings/backfill-worker.md' },
  { file: 'sai/commands/backfill/coordinator.md', reference: '@sai/orchestration/workers/bindings/backfill-worker.md' },
  { file: 'sai/commands/build/expert-checkpoint.md', reference: '@sai/orchestration/workers/bindings/green-worker.md' },
  { file: 'sai/commands/build/expert-checkpoint.md', reference: '@sai/orchestration/workers/bindings/review-worker.md' },
  { file: 'sai/commands/commit/coordinator.md', reference: '@sai/orchestration/workers/bindings/commit-worker.md' },
  { file: 'sai/commands/deep-review/coordinator.md', reference: '@sai/orchestration/workers/bindings/expert-worker.md' },
  { file: 'sai/commands/deep-review/coordinator.md', reference: 'sai/commands/X/options.md' },
  { file: 'sai/commands/design/coordinator.md', reference: '@sai/orchestration/workers/bindings/design-red-worker.md' },
  { file: 'sai/commands/design/coordinator.md', reference: '@sai/orchestration/workers/bindings/design-worker.md' },
  { file: 'sai/commands/explore/direct-build-coordinator.md', reference: '@sai/orchestration/workers/bindings/archive-worker.md' },
  { file: 'sai/commands/explore/direct-build-coordinator.md', reference: '@sai/orchestration/workers/bindings/backfill-worker.md' },
  { file: 'sai/commands/explore/direct-build-coordinator.md', reference: '@sai/orchestration/workers/bindings/direct-build-worker.md' },
  { file: 'sai/commands/explore/direct-build-coordinator.md', reference: 'fetch.js' },
  { file: 'sai/commands/explore/direct-build-expert.md', reference: '@sai/orchestration/workers/bindings/expert-worker.md' },
  { file: 'sai/commands/explore/steps/handoff-warming.md', reference: 'wait.js' },
  { file: 'sai/commands/explore/steps/pipeline-plan-unattended.md', reference: '@sai/orchestration/workers/bindings/plan-coordinator-worker.md' },
  { file: 'sai/commands/explore/steps/pipeline-plan-unattended.md', reference: 'experimental.subagent_depth' },
  { file: 'sai/commands/implement/coordinator.md', reference: '@sai/orchestration/workers/bindings/green-worker.md' },
  { file: 'sai/commands/implement/coordinator.md', reference: '@sai/orchestration/workers/bindings/red-worker.md' },
  { file: 'sai/commands/merge/coordinator.md', reference: '@sai/orchestration/workers/bindings/merge-worker.md' },
  { file: 'sai/commands/review/coordinator.md', reference: '@sai/orchestration/workers/bindings/review-worker.md' },
  { file: 'sai/commands/spec/coordinator.md', reference: '@sai/orchestration/workers/bindings/spec-worker.md' },
  { file: 'sai/orchestration/workers/bindings/opencode/standalone-worker-template.md', reference: 'wait.js' },
  { file: 'sai/policies/cache-warming.md', reference: 'wait.js' },
  { file: 'sai/policies/change-telemetry.md', reference: 'wait.js' },
  { file: 'sai/policies/expert.md', reference: '@sai/orchestration/workers/bindings/expert-worker.md' },
  { file: 'sai/policies/explore-agent.md', reference: 'wait.js' },
  { file: 'sai/policies/tool-execution-permissions.md', reference: 'sai/capability-requirements.json' },
  { file: 'sai/policies/worker-lifecycle.md', reference: 'wait.js' },
  { file: 'skills/claude/fetch/SKILL.md', reference: '.claude/commands/X.md' },
  { file: 'skills/claude/fetch/SKILL.md', reference: '.claude/sai/commands/X.md' },
  { file: 'skills/claude/fetch/SKILL.md', reference: '@commands/X.md' },
  { file: 'skills/claude/fetch/SKILL.md', reference: '@sai/commands/X.md' },
  { file: 'skills/claude/fetch/SKILL.md', reference: '~/.claude/commands/X.md' },
  { file: 'skills/claude/fetch/SKILL.md', reference: '~/.claude/sai/commands/X.md' },
  { file: 'skills/claude/fetch/SKILL.md', reference: 'fetch.js' },
  { file: 'skills/opencode/fetch/SKILL.md', reference: '.opencode/commands/X.md' },
  { file: 'skills/opencode/fetch/SKILL.md', reference: '.opencode/sai/commands/X.md' },
  { file: 'skills/opencode/fetch/SKILL.md', reference: '@commands/X.md' },
  { file: 'skills/opencode/fetch/SKILL.md', reference: '@sai/commands/X.md' },
  { file: 'skills/opencode/fetch/SKILL.md', reference: '~/.config/opencode/commands/X.md' },
  { file: 'skills/opencode/fetch/SKILL.md', reference: '~/.config/opencode/sai/commands/X.md' },
  { file: 'skills/opencode/fetch/SKILL.md', reference: 'fetch.js' },
  { file: 'skills/universal/sai-cache-warmer/SKILL.md', reference: 'wait.js' },
  { file: 'skills/universal/sai-context-cache-ttl-benchmark/measurement.md', reference: 'cache_ttl.js' },
  { file: 'skills/universal/sai-context-cache-ttl-benchmark/measurement.md', reference: 'warming_override.js' },
  { file: 'skills/universal/sai-context-cache-ttl-benchmark/SKILL.md', reference: 'adapters.js' },
  { file: 'skills/universal/sai-context-cache-ttl-benchmark/SKILL.md', reference: 'cache_ttl.js' },
  { file: 'skills/universal/sai-context-cache-ttl-benchmark/SKILL.md', reference: 'engine.js' },
  { file: 'skills/universal/sai-context-cache-ttl-benchmark/SKILL.md', reference: 'warming_override.js' },
];

function listMarkdown(repoRoot) {
  const files = [];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((left, right) => left.name.localeCompare(right.name))) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(absolute);
      else if (entry.isFile() && entry.name.endsWith('.md')) files.push(path.relative(repoRoot, absolute).split(path.sep).join('/'));
    }
  };
  for (const root of ROOTS) {
    const directory = path.join(repoRoot, root);
    if (fs.existsSync(directory)) walk(directory);
  }
  return files.sort();
}

// Blank every fenced code block, keeping offsets and line numbers: a fence opens with
// ``` or ~~~ and closes with a run of the same character.
function maskFencedBlocks(content) {
  let fence = null;
  return content.split('\n').map((line) => {
    const marker = FENCE.exec(line);
    if (fence) {
      if (marker && marker[1][0] === fence) fence = null;
      return ' '.repeat(line.length);
    }
    if (marker) {
      fence = marker[1][0];
      return ' '.repeat(line.length);
    }
    return line;
  }).join('\n');
}

// The inline code spans of a text: a backtick run closes at the next run of the same length.
function inlineCodeSpans(text) {
  const spans = [];
  let index = 0;
  while (index < text.length) {
    if (text[index] !== '`') { index += 1; continue; }
    let runEnd = index;
    while (text[runEnd] === '`') runEnd += 1;
    const runLength = runEnd - index;
    let close = runEnd;
    let closeEnd = -1;
    while (close < text.length) {
      if (text[close] !== '`') { close += 1; continue; }
      let candidateEnd = close;
      while (text[candidateEnd] === '`') candidateEnd += 1;
      if (candidateEnd - close === runLength) { closeEnd = candidateEnd; break; }
      close = candidateEnd;
    }
    if (closeEnd === -1) { index = runEnd; continue; }
    spans.push({ start: runEnd, body: text.slice(runEnd, closeEnd - runLength) });
    index = closeEnd;
  }
  return spans;
}

function lineAt(text, offset) {
  return text.slice(0, offset).split('\n').length;
}

// A token with the Markdown and sentence punctuation around it removed, never part of the
// reference itself, and the `@` of a reference.
function tokenText(raw) {
  return raw.replace(MARKDOWN_EDGE, '').replace(/^@/, '');
}

// The same token as a path: a location suffix and a leading `./` dropped (E4).
function pathText(raw) {
  return tokenText(raw).replace(LINE_SUFFIX, '').replace(/^\.\//, '');
}

function tokensOf(body) {
  const tokens = [];
  const pattern = /\S+/g;
  let match;
  while ((match = pattern.exec(body)) !== null) {
    const text = tokenText(match[0]);
    if (text !== '') tokens.push({ offset: match.index, raw: match[0], text });
  }
  return tokens;
}

// The position of the tool token of a span (E11): the first token when it is a tool file
// name, or the token after `node` when that token names a file.
function toolTokenIndex(tokens) {
  const first = tokens[0];
  if (first && !first.text.includes('/') && first.text.endsWith('.js') && !TEMPLATE_MARKER.test(first.text)) return 0;
  const node = tokens.findIndex(token => token.text === 'node');
  if (node === -1) return -1;
  const next = tokens[node + 1];
  if (!next || next.text.includes('/') || next.text.startsWith('-') || TEMPLATE_MARKER.test(next.text)) return -1;
  return node + 1;
}

// The subcommand position after the tool token, as `usage.js` locates it: the first token
// that is neither a flag nor the value of a flag that takes one, or null when none follows.
function subcommandToken(rest, subcommands) {
  const valueFlags = new Set();
  for (const entry of Object.values(subcommands)) {
    for (const [flag, raw] of Object.entries(entry.flags || {})) if (raw !== false) valueFlags.add(flag);
  }
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (token.text.startsWith('-')) {
      if (!token.text.includes('=') && valueFlags.has(token.text)) index += 1;
      continue;
    }
    return token;
  }
  return null;
}

// The installation correspondence: every projection of `sai/install-manifest.json` maps an
// installed path under the harness root to its repository source. `installedSources(relative)`
// answers the repository sources an installed path may resolve to.
function installedSources(repoRoot) {
  const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'sai', 'install-manifest.json'), 'utf8'));
  const classBase = { commands: 'commands', sai: 'sai', skills: 'skills', agents: 'agents', config: '', root: '' };
  const projections = manifest.projections.map((rule) => ({
    source: rule.source,
    installed: path.posix.normalize([classBase[rule.destination.class], rule.destination.path].filter(Boolean).join('/') || '.'),
    recursive: Boolean(rule.recursive),
  }));
  return (installedPath) => {
    const sources = [];
    for (const projection of projections) {
      if (!projection.recursive) {
        if (installedPath === projection.installed) sources.push(projection.source);
        continue;
      }
      const prefix = projection.installed === '.' ? '' : `${projection.installed}/`;
      if (prefix && !installedPath.startsWith(prefix)) continue;
      sources.push(path.posix.normalize(path.posix.join(projection.source, installedPath.slice(prefix.length))));
    }
    return sources;
  };
}

function repositoryDeps(repoRoot) {
  const catalogue = require(path.join(repoRoot, 'sai', 'tools', 'project-settings.js')).CATALOGUE;
  const usageCache = new Map();
  return {
    repoRoot,
    installedSources: installedSources(repoRoot),
    topLevel: new Set(fs.readdirSync(repoRoot)),
    catalogue,
    firstSegments: new Set(Object.keys(catalogue).map(id => id.split('.')[0])),
    exists: relative => fs.existsSync(path.join(repoRoot, relative)),
    usageOf: (relative) => {
      if (usageCache.has(relative)) return usageCache.get(relative);
      let usage = null;
      try { usage = require(path.join(repoRoot, relative)).USAGE || null; } catch { usage = null; }
      usageCache.set(relative, usage);
      return usage;
    },
  };
}

// `dead`, `live`, or `skip`, for a path reference (E4).
function resolvePath(raw, deps) {
  const token = pathText(raw);
  if (token === '' || TEMPLATE_MARKER.test(token)) return 'skip';
  if (TARGET_PROJECT_PATH.test(token)) return 'skip';
  const prefixed = INSTALL_PREFIX.test(token);
  const relative = prefixed ? token.replace(INSTALL_PREFIX, '') : token;
  if (relative === '' || relative.split('/').includes('..')) return 'skip';
  if (!prefixed && !deps.topLevel.has(relative.split('/')[0])) return 'skip';
  if (deps.exists(relative)) return 'live';
  for (const source of deps.installedSources(relative)) if (deps.exists(source)) return 'live';
  return 'dead';
}

// The module that holds a tool's `USAGE`, or null when the tool file is dead (E12): a tool
// resolves as `sai/tools/<name>.js` or as the installed `sai/bin/<name>.js` of the manifest.
function resolveTool(name, deps) {
  if (deps.exists(`sai/tools/${name}.js`)) return { status: 'live', module: `sai/tools/${name}.js` };
  for (const source of deps.installedSources(`sai/bin/${name}.js`)) {
    if (deps.exists(source)) return { status: 'live', module: source };
  }
  return { status: 'dead', module: null };
}

function resolveSetting(id, deps) {
  return Object.hasOwn(deps.catalogue, id) ? 'live' : 'dead';
}

// A dotted identifier whose first segment is a setting family and that is not a bare file
// name (E11): only such a token is checked against `CATALOGUE`.
function isSettingId(token, deps) {
  if (!SETTING_ID.test(token) || !deps.firstSegments.has(token.split('.')[0])) return false;
  if (Object.hasOwn(deps.catalogue, token)) return true;
  return !FILE_EXTENSIONS.has(token.split('.').pop().toLowerCase());
}

// `dead`, `live`, or `skip` for one reference written as text (the known-dead check).
function resolveReference(raw, deps) {
  const token = tokenText(raw);
  if (token === '' || TEMPLATE_MARKER.test(token)) return 'skip';
  if (token.includes('/')) return resolvePath(raw, deps);
  if (token.endsWith('.js')) return resolveTool(token.slice(0, -'.js'.length), deps).status;
  if (isSettingId(token, deps)) return resolveSetting(token, deps);
  return 'skip';
}

// The findings of one file: dead references (`file`, `line`, `reference`, `kind`) and the
// diagnostics of a tool that exists but declares no `USAGE` (E7).
function referencesInFile(file, content, deps) {
  const dead = [];
  const unverifiable = [];
  const masked = maskFencedBlocks(content);
  const record = (offset, raw, kind) => dead.push({ file, line: lineAt(masked, offset), reference: raw, kind });
  const diagnose = (offset, raw) => unverifiable.push({ file, line: lineAt(masked, offset), reference: raw, tool: tokenText(raw) });

  for (const span of inlineCodeSpans(masked)) {
    const tokens = tokensOf(span.body).map(token => ({ ...token, absolute: span.start + token.offset, line: lineAt(masked, span.start + token.offset) }));

    for (const token of tokens) {
      if (TEMPLATE_MARKER.test(token.text)) continue;
      if (token.text.includes('/')) {
        if (resolvePath(token.raw, deps) === 'dead') record(token.absolute, token.raw, 'path');
        continue;
      }
      if (token.text.endsWith('.js')) {
        const resolved = resolveTool(token.text.slice(0, -'.js'.length), deps);
        if (resolved.status === 'dead') record(token.absolute, token.raw, 'tool');
        else if (!deps.usageOf(resolved.module)) diagnose(token.absolute, token.raw);
        continue;
      }
      if (!isSettingId(token.text, deps)) continue;
      if (resolveSetting(token.text, deps) === 'dead') record(token.absolute, token.raw, 'setting');
    }

    // A tool subcommand or option is checked only when the span names the tool with it (E5).
    const toolIndex = toolTokenIndex(tokens);
    if (toolIndex === -1) continue;
    const tool = tokens[toolIndex];
    const resolved = resolveTool(tool.text.slice(0, -'.js'.length), deps);
    if (resolved.status === 'dead') continue;
    const usage = deps.usageOf(resolved.module);
    if (!usage) continue;
    const rest = tokens.slice(toolIndex + 1);
    // The flags a named option may belong to: the entry of the named subcommand, the general
    // entry of a tool without subcommands, or every subcommand when the span names none.
    let flags = usage.general ? usage.general.flags || {} : null;
    const subcommands = usage.subcommands || null;
    if (subcommands) {
      const named = subcommandToken(rest, subcommands);
      if (named && !TEMPLATE_MARKER.test(named.text)) {
        if (!Object.hasOwn(subcommands, named.text)) {
          record(named.absolute, named.raw, 'subcommand');
          continue;
        }
        flags = subcommands[named.text].flags || {};
      } else {
        flags = Object.assign({}, ...Object.values(subcommands).map(entry => entry.flags || {}));
      }
    }
    if (!flags) continue;
    for (const token of rest) {
      if (!token.text.startsWith('--') || token.text === '--') continue;
      const flag = token.text.split('=')[0];
      if (flag === '--help') continue;
      if (!Object.hasOwn(flags, flag)) record(token.absolute, token.raw, 'option');
    }
  }

  for (const match of masked.matchAll(DIRECTIVE)) {
    const target = match[1];
    if (resolvePath(target, deps) !== 'dead') continue;
    dead.push({ file, line: lineAt(masked, match.index), reference: `@${target}`, kind: 'path' });
  }

  return { dead: sortFindings(dedupe(dead)), unverifiable: sortFindings(dedupe(unverifiable)) };
}

// One finding per reference of a line, whatever wrote it: an inline code span and a
// directive naming the same dead target are one reference.
function dedupe(dead) {
  const seen = new Set();
  return dead.filter((finding) => {
    const key = `${finding.file}\u0000${finding.line}\u0000${finding.reference}\u0000${finding.kind}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Every dead reference of the repository and every unverifiable tool reference.
function scanRepository(deps) {
  const repoRoot = deps.repoRoot;
  const dead = [];
  const unverifiable = [];
  for (const file of listMarkdown(repoRoot)) {
    const found = referencesInFile(file, fs.readFileSync(path.join(repoRoot, file), 'utf8'), deps);
    dead.push(...found.dead);
    unverifiable.push(...found.unverifiable);
  }
  return { dead: sortFindings(dead), unverifiable: sortFindings(unverifiable) };
}

function sortFindings(findings) {
  return findings.sort((left, right) => left.file.localeCompare(right.file)
    || left.line - right.line
    || left.reference.localeCompare(right.reference)
    || (left.kind || '').localeCompare(right.kind || ''));
}

function knownDeadKey(entry) {
  return `${entry.file}\u0000${entry.reference}`;
}

// The dead references that are absent from the known-dead list: the suite fails on them (E1).
function unlistedDead(dead, knownDead) {
  const known = new Set(knownDead.map(knownDeadKey));
  return dead.filter(finding => !known.has(`${finding.file}\u0000${finding.reference}`));
}

// The known-dead entries that now resolve: the suite fails on them until they are removed (E1).
function resolvedKnownDead(knownDead, deps) {
  return knownDead.filter(entry => resolveReference(entry.reference, deps) === 'live');
}

module.exports = {
  ROOTS,
  KNOWN_DEAD,
  listMarkdown,
  maskFencedBlocks,
  inlineCodeSpans,
  tokensOf,
  toolTokenIndex,
  installedSources,
  repositoryDeps,
  resolvePath,
  resolveTool,
  resolveSetting,
  resolveReference,
  referencesInFile,
  scanRepository,
  unlistedDead,
  resolvedKnownDead,
};
