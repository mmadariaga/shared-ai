'use strict';

// One deterministic import per command: `explore` for /sai-explore and `plan` for /sai-plan.
// The script reads one issue URL through from-backlog.js, writes the issue text into the transfer
// directory the caller opened, and prints one JSON result. No model writes or re-emits the issue text.

const fs = require('node:fs');
const path = require('node:path');
const fromBacklog = require('./from-backlog');
const changeDocument = require('./change-document');
const { checkIssue } = require('./issue-precheck');
const usageKit = require('./usage');
const transfer = require('./subagent-reports');
const { PLAN_INVALID_INPUT, DIRECT_BUILD_INVALID_INPUT } = require('./invocation');

const CLOSED_STATES = ['CLOSED', 'Closed', 'Done', 'Removed'];
// A text part above this many characters is split, so each part fits one tool response (E8).
const PART_LIMIT = 20000;
// The ownership record the import writes only in the directory it opened itself.
// `release` refuses every directory without it, so a caller-provided --dir is never removed.
const PROVENANCE = '.sai-import';

const IM = 'node sai/tools/issue-import.js';
const RELEASE_EXAMPLE = `${IM} release --dir /path/to/transfer-dir --harness claude`;
// The registry installed beside the tool, in an install root and in a checkout.
const REGISTRY_CANDIDATES = [
  path.join(__dirname, '..', '..', 'skills', 'from-backlog', 'providers', 'registry.json'),
  path.join(__dirname, '..', '..', 'skills', 'universal', 'from-backlog', 'providers', 'registry.json'),
];
const EXPLORE_EXAMPLE = `${IM} explore --reference "https://github.com/owner/repo/issues/7" --harness claude`;
const PLAN_EXAMPLE = `${IM} plan --reference "https://github.com/owner/repo/issues/7" --harness claude --cwd /path/to/project`;

/** Which issue texts count as references: `classifyReference` and `declaredCreations` of issue-precheck.js, in words. */
const REFERENCE_RULE = 'References are the backticked paths, path:line, and symbols of the issue sections, outside code fences and the Change section. '
  + 'A path holds a slash, or is a bare filename with a known source, document, or configuration extension (package.json). '
  + 'A symbol is an identifier with an underscore, a dot, a lowercase letter before an uppercase one (fooBar), or two leading capitals (API). '
  + 'Text with a space, commands, options, URLs, placeholders, globs, slash commands (/sai-plan), web routes (/zone/pantry), plain words (explore), and the paths and symbols the Creates: line of the Change section declares are not references. '
  + 'issue-precheck.js checks each reference against the working tree under --cwd; its check --help says when one is missing or unchecked.';

const USAGE = {
  subcommands: {
    explore: {
      usage: [
        `${IM} explore --reference <url> --harness <claude|opencode> [--cwd <project-root>]`,
        `${IM} explore [<registry.json>] --input-file <path> --dir <transfer-dir> [--cwd <project-root>]`,
      ],
      notes: ['Imports one issue URL for /sai-explore: the issue and its direct children as complete text parts in a transfer directory. '
        + 'With --reference and no --dir the tool opens its own transfer directory and returns it as dir; the registry defaults to the one installed beside the tool. '
        + 'Its own failures print status detect-failed; closed and missing-description notices are part of notices. '
        + 'explore checks no reference itself: the rules of the reference note apply when issue-precheck.js check runs on the file it returns as intake_file.',
        REFERENCE_RULE],
      examples: [EXPLORE_EXAMPLE, `${IM} explore skills/from-backlog/providers/registry.json --input-file request.json --dir transfer-dir`],
      content: [{
        invocation: `${IM} explore skills/from-backlog/providers/registry.json --input-file request.json --dir transfer-dir`,
        text: JSON.stringify({ reference: 'https://github.com/owner/repo/issues/7' }, null, 2),
      }],
      flags: { '--reference': { once: true }, '--harness': ['claude', 'opencode'], '--input-file': { once: true }, '--dir': { once: true }, '--cwd': { once: true } },
      positionals: { min: 0, max: 1, names: ['registry.json'] },
    },
    plan: {
      usage: [
        `${IM} plan --reference <url> --harness <claude|opencode> [--command <plan|direct-build>] [--cwd <project-root>]`,
        `${IM} plan [<registry.json>] --input-file <path> --dir <transfer-dir> [--command <plan|direct-build>] [--cwd <project-root>]`,
      ],
      notes: ['Imports one issue URL for /sai-plan, or for /sai-direct-build with --command direct-build (it only changes the command the refusal lines name): refuses unready, closed, or parent issues, and composes the change document in a transfer directory. '
        + 'With --reference and no --dir the tool opens its own transfer directory, returns it as dir on status composed, and removes it on every other outcome; '
        + 'a --dir the caller passes is never removed. The registry defaults to the one installed beside the tool. '
        + 'Every result carries display_lines, the lines to print in order: warnings, notices, the cause, the message, then one line per violation. '
        + 'A composed result (exit 0) is {status: "composed", change_name, document_file, hash, dir, owned, provider, display_lines}, plus backlog_origin, warnings, and notices; '
        + 'owned is true only for a directory the tool opened itself, and provider is the registered provider id the read resolved. '
        + 'A missing or unchecked reference refuses the import (refusal reasons missing-references and unchecked-references).',
        REFERENCE_RULE],
      examples: [PLAN_EXAMPLE, `${IM} plan skills/from-backlog/providers/registry.json --input-file request.json --dir transfer-dir`],
      content: [{
        invocation: `${IM} plan skills/from-backlog/providers/registry.json --input-file request.json --dir transfer-dir`,
        text: JSON.stringify({ reference: 'https://github.com/owner/repo/issues/7' }, null, 2),
      }],
      flags: { '--reference': { once: true }, '--harness': ['claude', 'opencode'], '--input-file': { once: true }, '--dir': { once: true }, '--cwd': { once: true }, '--command': ['plan', 'direct-build'] },
      positionals: { min: 0, max: 1, names: ['registry.json'] },
    },
    release: {
      usage: [`${IM} release --dir <transfer-dir> --harness <claude|opencode> [--reference <url>]`],
      notes: ['Removes the transfer directory an import opened itself, after the last consumer of its document. '
        + 'Only a directory that holds the import provenance file is removed; a caller-provided --dir, any other directory, and a mismatched --reference or --harness are refused and left as they are. '
        + 'A directory already gone is not an error. Issue import owns this directory alone; a Plan run directory is closed by sai-state plan-close.'],
      examples: [RELEASE_EXAMPLE],
      flags: { '--dir': { once: true }, '--harness': { once: true, values: ['claude', 'opencode'] }, '--reference': { once: true } },
      required: ['--dir', '--harness'],
      positionals: { max: 0 },
    },
  },
};

function refusal(status, reason, message, extra = {}) {
  return Object.assign({ status, reason, message }, extra);
}

// The title heading, then the description as Markdown: an HTML description is converted, any other is used as stored.
// The conversion runs on the description alone, so the heading cannot hide its HTML from the detection.
function issueMarkdown(item) {
  const description = item.description ?? '';
  const body = changeDocument.isHtmlDescription(description) ? changeDocument.issueToMarkdown(description) : description;
  return `# ${item.title}\n\n${body}`;
}

// The item whose text the intake reads and composes from: a Description that holds a change document (recognized by
// its Maturity section) stands alone, without the Repro Steps a titled description adds.
function intakeItemOf(item) {
  const own = item.description_field;
  return own && changeDocument.parseIssueSections(changeDocument.issueToMarkdown(own.text), { lenient: true }).first('maturity')
    ? { ...item, description: own.text, description_format: own.format }
    : item;
}

// The stored text of one source: its title and description as Markdown, then every comment with its author, unchanged.
function sourceText(source) {
  const parts = [issueMarkdown(source.item)];
  (source.comments || []).forEach((comment, index) => {
    parts.push(`[Comment ${index + 1} by ${comment.author || 'unknown author'}${comment.url ? ` (${comment.url})` : ''}]\n\n${comment.body ?? ''}`);
  });
  return `${parts.join('\n\n')}\n`;
}

// Splits text at line ends into parts of at most PART_LIMIT characters, never inside a code point.
function splitParts(text) {
  if (text.length <= PART_LIMIT) return [text];
  const chunks = [];
  let current = '';
  for (const line of text.split(/(?<=\n)/)) {
    const pieces = line.length <= PART_LIMIT ? [line] : chunksOf(line);
    for (const piece of pieces) {
      if (current.length + piece.length > PART_LIMIT) {
        chunks.push(current);
        current = '';
      }
      current += piece;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function chunksOf(line) {
  const pieces = [];
  let piece = '';
  for (const character of line) {
    if (piece.length + character.length > PART_LIMIT) {
      pieces.push(piece);
      piece = '';
    }
    piece += character;
  }
  if (piece) pieces.push(piece);
  return pieces;
}

// Writes the text into the transfer directory and returns the part files in reading order.
function writeParts(dir, stem, text) {
  return splitParts(text).map((part, index, all) => {
    const name = all.length === 1 ? `${stem}.md` : `${stem}-part-${String(index + 1).padStart(3, '0')}.md`;
    const file = path.join(dir, name);
    fs.writeFileSync(file, part, 'utf8');
    return file;
  });
}

function readingWarnings(reading) {
  return reading?.backlog_origin?.warning ? [reading.backlog_origin.warning] : [];
}

async function explore(request, registry, io) {
  let detected;
  try {
    detected = fromBacklog.detect(request.reference, registry, io);
  } catch (error) {
    return refusal('detect-failed', 'detect-failed', error.message);
  }
  if (detected.verdict !== 'issue') return refusal('not-issue', 'not-issue', 'The reference is not an issue of a registered provider; it enters as ordinary idea content.');

  let read;
  try {
    read = await fromBacklog.readReference(request.reference, registry, io);
  } catch (error) {
    return refusal('read-failed', error.reason || 'read-failed', error.message, { read_status: 'error', warnings: [], notices: [] });
  }
  if (read.status !== 'complete') {
    return refusal('read-failed', read.reason ?? 'read-failed', read.message || 'The issue could not be read completely; no text was delivered.', {
      read_status: read.status,
      warnings: read.warnings || [],
      notices: read.notices || [],
    });
  }

  const dir = io.dir || io.openDir();
  io = { ...io, dir };
  const sources = read.sources?.length ? read.sources : [{ role: 'selected', item: read.item, comments: read.comments || [] }];
  const selected = sources.find(source => source.role === 'selected') || sources[0];
  const delivered = sources.map((source, index) => ({
    role: source.role || 'selected',
    url: source.item.url,
    title: source.item.title,
    state: source.item.state ?? null,
    closed: CLOSED_STATES.includes(source.item.state),
    description_missing: source.item.description_missing ?? !(source.item.description ?? '').trim(),
    parent: source.item.parent ?? null,
    children: source.item.children ?? [],
    files: writeParts(io.dir, `issue-${index + 1}`, sourceText(source)),
  }));

  // The intake file: the selected issue's title and description alone, the input of the intake's precheck and compose.
  const intakeText = issueMarkdown(intakeItemOf(selected.item));
  const intakeFile = path.join(io.dir, 'intake.md');
  fs.writeFileSync(intakeFile, intakeText, 'utf8');

  let reading = null;
  let readingError = null;
  try {
    reading = changeDocument.readIssue(intakeText, { origin: selected.item.url });
  } catch (error) {
    readingError = error.message;
  }

  const closed = CLOSED_STATES.includes(selected.item.state);
  const descriptionMissing = delivered[0].description_missing;
  return {
    status: 'imported',
    dir: io.dir,
    provider: read.provider ?? null,
    url: selected.item.url,
    closed,
    description_missing: descriptionMissing,
    sources: delivered,
    intake_file: intakeFile,
    reading,
    reading_error: readingError,
    warnings: [...(read.warnings || []), ...readingWarnings(reading)],
    notices: [...(read.notices || []), ...(closed ? [`Issue ${selected.item.url} is closed.`] : []), ...(descriptionMissing ? ['**Description missing**'] : [])],
  };
}

async function plan(request, registry, io) {
  const notices = [];
  let detected;
  try {
    detected = fromBacklog.detect(request.reference, registry, io);
  } catch (error) {
    return refusal('refused', 'detect-failed', PLAN_INVALID_INPUT, { cause: error.message });
  }
  if (detected.verdict !== 'issue') return refusal('refused', 'not-issue', PLAN_INVALID_INPUT);

  let read;
  try {
    read = await fromBacklog.readReference(request.reference, registry, io);
  } catch (error) {
    return refusal('refused', error.reason || 'read-failed', error.message, { warnings: [], notices });
  }
  const warnings = [...(read.warnings || [])];
  notices.push(...(read.notices || []));
  if (read.status !== 'complete') return refusal('refused', read.reason ?? 'read-failed', read.message || 'The issue could not be read completely.', { warnings, notices });

  const item = read.item;
  if (CLOSED_STATES.includes(item.state)) return refusal('refused', 'closed', `Cannot start /sai-plan: issue ${item.url} is closed.`, { warnings, notices });
  if (item.correspondence?.role === 'parent') {
    const children = item.children || [];
    return refusal('refused', 'parent', `Cannot start /sai-plan: issue ${item.url} is a parent issue. Child issues: ${children.join(', ')}. Each slice is planned on its own.`, { children, warnings, notices });
  }

  const text = issueMarkdown(intakeItemOf(item));
  const dir = io.dir || io.openDir();
  fs.writeFileSync(path.join(dir, 'issue.md'), text, 'utf8');

  let reading;
  try {
    reading = changeDocument.readIssue(text, { origin: item.url });
  } catch (error) {
    return refusal('refused', 'sections-failed', error.message, { warnings, notices });
  }
  warnings.push(...readingWarnings(reading));
  if (reading.ready_to_propose_form !== true) {
    return refusal('refused', 'not-ready', `Cannot start /sai-plan: issue ${item.url} reads Maturity "${reading.maturity ?? 'no Maturity'}", not "Ready to propose". Run /sai-explore ${item.url} to mature it.`, { warnings, notices });
  }
  const name = reading.change?.name || reading.proposed_change_name;
  if (!name) return refusal('refused', 'no-change-name', `Cannot start /sai-plan: issue ${item.url} names no change. Add a Change name line, then run /sai-plan ${item.url} again.`, { warnings, notices });

  const precheck = checkIssue(text, { cwd: io.cwd });
  if (precheck.missing.length > 0) {
    const listed = precheck.missing.map(entry => `${entry.ref} (${entry.section})`).join(', ');
    return refusal('refused', 'missing-references', `Cannot start /sai-plan: referenced items are missing from the project: ${listed}.`, { missing: precheck.missing, warnings, notices });
  }
  if (precheck.unchecked > 0) {
    return refusal('refused', 'unchecked-references', `Cannot start /sai-plan: ${precheck.unchecked} references could not be checked, because git could not search the working tree.`, { warnings, notices });
  }

  const origin = reading.backlog_origin?.value || item.url;
  let document;
  try {
    document = changeDocument.composeChangeDocument(text, { backlogOrigin: origin, specs: reading.change?.specs ?? null, changeName: name });
  } catch (error) {
    return refusal('refused', 'compose-failed', error.message, { warnings, notices });
  }
  const documentFile = path.join(dir, 'document.md');
  fs.writeFileSync(documentFile, document, 'utf8');

  const check = changeDocument.checkDocument(document);
  if (!check.ok) return refusal('refused', 'document-invalid', 'The composed change document failed its structural check.', { violations: check.violations, warnings, notices });

  return {
    status: 'composed',
    change_name: name,
    document_file: documentFile,
    hash: changeDocument.hashDocument(document),
    dir,
    provider: read.provider ?? detected.provider,
    backlog_origin: origin,
    warnings,
    notices,
  };
}

function takeFlag(argv, name) {
  const index = argv.indexOf(name);
  if (index === -1) return null;
  const value = argv[index + 1];
  argv.splice(index, 2);
  return value ?? null;
}

/** The production request parse and payload check of both modes: the CLI and the help-example test share it. */
function parseRequest(text) {
  const request = JSON.parse(text);
  if (typeof request.reference !== 'string' || !request.reference.trim()) throw Object.assign(new Error('The request needs a reference string'), { reason: 'usage' });
  return request;
}

/**
 * The lines a /sai-plan import prints, in order: warnings, notices, the cause, the message (omitted on success),
 * then one line per violation. Every Plan result carries them, a usage error included.
 */
function displayLines(result) {
  const lines = [...(result.warnings || []), ...(result.notices || [])];
  if (result.status === 'composed') return lines;
  if (result.cause) lines.push(`Cause: ${result.cause}`);
  if (result.message) lines.push(result.message);
  for (const entry of result.violations || []) lines.push(`Line ${entry.line}: ${entry.problem} — ${entry.detail}`);
  return lines;
}

/** The refusal lines of the import name /sai-plan; a /sai-direct-build import names its own command instead. */
function relabel(result, command) {
  if (command !== 'direct-build') return result;
  if (result.message === PLAN_INVALID_INPUT) return { ...result, message: DIRECT_BUILD_INVALID_INPUT };
  if (!result.message?.startsWith('Cannot start /sai-plan:')) return result;
  // Keep URLs, references and other issue data verbatim, even when they contain /sai-plan.
  const message = result.message.replace(/^Cannot start \/sai-plan:/, 'Cannot start /sai-direct-build:')
    .replace('Add a Change name line, then run /sai-plan ', 'Add a Change name line, then run /sai-direct-build ')
    .replace(/Each slice is planned on its own\.$/, 'Each slice is built on its own.');
  return { ...result, message };
}

function withDisplay(mode, result) {
  return mode === 'plan' ? { ...result, display_lines: displayLines(result) } : result;
}

// The ownership record of a directory the import opened itself. Writing one in a
// caller-provided --dir would claim a directory that is not ours, so only `openDir`
// calls it; a failure aborts the import, which then removes the directory it opened.
function writeProvenance(dir, { reference, harness }) {
  const body = JSON.stringify({ tool: 'issue-import', version: 1, mode: 'plan', reference, harness });
  fs.writeFileSync(path.join(dir, PROVENANCE), `${body}\n`, { mode: 0o600, flag: 'wx' });
}

function readProvenance(dir) {
  const file = path.join(dir, PROVENANCE);
  let stat;
  try { stat = fs.lstatSync(file); } catch (error) {
    throw Object.assign(new Error('The directory was not opened by issue-import: a caller-provided --dir is never removed.'), { reason: 'not-owned' });
  }
  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw Object.assign(new Error('The issue-import provenance is not a regular file, so ownership cannot be confirmed.'), { reason: 'changed' });
  }
  let record;
  try { record = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) {
    throw Object.assign(new Error('The issue-import provenance is unreadable, so ownership cannot be confirmed.'), { reason: 'changed' });
  }
  if (!record || typeof record !== 'object' || Array.isArray(record) || Object.keys(record).length !== 5 ||
      record.tool !== 'issue-import' || record.version !== 1 || record.mode !== 'plan' ||
      typeof record.reference !== 'string' || !['claude', 'opencode'].includes(record.harness)) {
    throw Object.assign(new Error('The issue-import provenance does not describe an issue-import directory.'), { reason: 'changed' });
  }
  return record;
}

// Release one import-owned transfer directory after its last consumer. Independent
// of Plan's close: an opening failure still releases the imported document. Returns
// the exit code; the one JSON answer goes to `stdout`.
function release(argv, { stdout = process.stdout } = {}) {
  const reference = takeFlag(argv, '--reference');
  const harness = takeFlag(argv, '--harness');
  const dir = takeFlag(argv, '--dir');
  const answer = (result, code) => {
    stdout.write(`${JSON.stringify(result)}\n`);
    return code;
  };
  try {
    if (argv.length !== 1 || !dir || !path.isAbsolute(dir) || !['claude', 'opencode'].includes(harness)) {
      throw Object.assign(new Error(`Usage: ${IM} release --dir <transfer-dir> --harness <claude|opencode> [--reference <url>]`), { reason: 'usage' });
    }
    const tempRoot = require('./temp-root');
    // A directory already gone is a completed earlier release; the temp-root check
    // still refuses a path outside the authorized root.
    if (!fs.existsSync(dir)) {
      tempRoot.removeInside(harness, dir);
      return answer({ status: 'released', dir, removed: false, display_lines: [] }, 0);
    }
    transfer.checkTransferDir(dir);
    const provenance = readProvenance(dir);
    if (provenance.harness !== harness) {
      throw Object.assign(new Error(`The directory was opened for ${provenance.harness}, not ${harness}; nothing was removed.`), { reason: 'changed' });
    }
    if (reference && provenance.reference !== reference) {
      throw Object.assign(new Error('The directory was imported from a different reference; nothing was removed.'), { reason: 'changed' });
    }
    const removed = tempRoot.removeInside(harness, dir);
    return answer({
      status: 'released',
      dir,
      removed,
      provenance: { mode: provenance.mode, reference: provenance.reference, harness: provenance.harness },
      display_lines: [],
    }, 0);
  } catch (error) {
    return answer({
      status: 'refused',
      dir: dir || null,
      reason: error.reason || 'release-failed',
      message: error.message,
      display_lines: [error.message],
    }, error.reason === 'usage' ? 2 : 1);
  }
}

async function main(rawArgv, io = {}) {
  const mode = rawArgv[0];
  const guarded = usageKit.handle(USAGE, rawArgv, {
    json: info => (info.help ? { usage: info.usage, ...(info.notes.length ? { notes: info.notes } : {}), examples: info.examples, ...(info.content.length ? { content: info.content } : {}) }
      : withDisplay(mode, { status: mode === 'explore' ? 'detect-failed' : 'error', reason: 'usage', message: info.cause, usage: info.usage, examples: info.examples, ...(info.content.length ? { content: info.content } : {}) })),
  });
  if (guarded !== null) return guarded;
  if (rawArgv[0] === 'release') return release([...rawArgv]);
  const argv = [...rawArgv];
  let openedDir = null;
  // A directory this call opened holds no usable import unless the import succeeded: remove it, so no outcome leaves
  // one behind. A directory the caller passed with --dir is the caller's, and stays.
  const removeOpened = () => {
    if (openedDir) fs.rmSync(openedDir, { recursive: true, force: true });
  };
  try {
    const inputFile = takeFlag(argv, '--input-file');
    const reference = takeFlag(argv, '--reference');
    const harness = takeFlag(argv, '--harness');
    const dir = takeFlag(argv, '--dir');
    const cwd = takeFlag(argv, '--cwd');
    const command = takeFlag(argv, '--command');
    const registryPath = argv[1] ?? REGISTRY_CANDIDATES.find(candidate => fs.existsSync(candidate));
    const sourced = Number(Boolean(inputFile)) + Number(Boolean(reference));
    if (!['explore', 'plan'].includes(mode) || !registryPath || argv.length > 2 || sourced !== 1 || (inputFile && !dir) || (!dir && !harness)) {
      throw Object.assign(new Error('Usage: node issue-import.js explore|plan --reference <url> --harness <claude|opencode> | explore|plan <registry.json> --input-file <path> --dir <transfer-dir> [--cwd <project-root>]'), { reason: 'usage' });
    }
    if (dir && !fs.statSync(dir).isDirectory()) throw Object.assign(new Error(`--dir is not a directory: ${dir}`), { reason: 'usage' });
    const request = reference ? parseRequest(JSON.stringify({ reference })) : parseRequest(fs.readFileSync(inputFile, 'utf8'));
    const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    // The tool opens its own transfer directory only once an issue was read and has text to store.
    const context = { ...io, dir, harness, openDir: () => {
      openedDir = transfer.open(harness).dir;
      if (mode === 'plan') writeProvenance(openedDir, { reference: request.reference, harness });
      return openedDir;
    }, cwd: cwd || io.cwd || process.cwd() };
    const result = mode === 'explore' ? await explore(request, registry, context) : await plan(request, registry, context);
    const succeeded = ['imported', 'composed'].includes(result.status);
    if (!succeeded) removeOpened();
    // Ownership travels with the result so the close step releases only what this
    // import opened, never a caller-provided --dir.
    const owned = succeeded && openedDir !== null;
    const answer = mode === 'plan' ? { ...relabel(result, command), owned } : result;
    process.stdout.write(`${JSON.stringify(withDisplay(mode, answer))}\n`);
    return succeeded ? 0 : 1;
  } catch (error) {
    removeOpened();
    // Explore treats a failure of the tool itself like a detection that could not run: one retry-or-continue question.
    const status = mode === 'explore' ? 'detect-failed' : 'error';
    process.stdout.write(`${JSON.stringify(withDisplay(mode, { status, reason: error.reason || 'retrieval-failed', message: error.message }))}\n`);
    return 2;
  }
}

if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { main, explore, plan, release, readProvenance, writeProvenance, displayLines, splitParts, parseRequest, USAGE, PART_LIMIT, PROVENANCE, REGISTRY_CANDIDATES };
