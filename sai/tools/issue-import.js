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

const CLOSED_STATES = ['CLOSED', 'Closed', 'Done', 'Removed'];
// A text part above this many characters is split, so each part fits one tool response (E8).
const PART_LIMIT = 20000;
const PLAN_NOT_ISSUE = 'Cannot start /sai-plan: pass a change document (paste it, or use --document-file and --document-hash), or the name of a change that already has proposal.md and specs/.';

const IM = 'node sai/tools/issue-import.js';

const USAGE = {
  subcommands: Object.fromEntries([
    ['explore', 'Imports one issue URL for /sai-explore: the issue and its direct children as complete text parts in the transfer directory.'],
    ['plan', 'Imports one issue URL for /sai-plan: refuses unready, closed, or parent issues, and composes the change document in the transfer directory.'],
  ].map(([mode, what]) => [mode, {
    usage: [`${IM} ${mode} <registry.json> --input-file <path> --dir <transfer-dir> [--cwd <project-root>]`],
    notes: [`${what} The request JSON {"reference": ...} is the input file; the JSON result is printed on stdout.`],
    examples: [`${IM} ${mode} skills/from-backlog/providers/registry.json --input-file request.json --dir transfer-dir`],
    content: [{
      invocation: `${IM} ${mode} skills/from-backlog/providers/registry.json --input-file request.json --dir transfer-dir`,
      text: JSON.stringify({ reference: 'https://github.com/owner/repo/issues/7' }, null, 2),
    }],
    flags: { '--input-file': { once: true }, '--dir': { once: true }, '--cwd': { once: true } },
    positionals: { min: 1, max: 1, names: ['registry.json'] },
    required: ['--input-file', '--dir'],
  }])),
};

function refusal(status, reason, message, extra = {}) {
  return Object.assign({ status, reason, message }, extra);
}

function issueMarkdown(item) {
  return `# ${item.title}\n\n${item.description ?? ''}`;
}

// The stored text of one source: its title and description, then every comment with its author, unchanged.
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

  const sources = read.sources?.length ? read.sources : [{ role: 'selected', item: read.item, comments: read.comments || [] }];
  const selected = sources.find(source => source.role === 'selected') || sources[0];
  const delivered = sources.map((source, index) => ({
    role: source.role || 'selected',
    url: source.item.url,
    title: source.item.title,
    state: source.item.state ?? null,
    closed: CLOSED_STATES.includes(source.item.state),
    description_missing: !(source.item.description ?? '').trim(),
    parent: source.item.parent ?? null,
    children: source.item.children ?? [],
    files: writeParts(io.dir, `issue-${index + 1}`, sourceText(source)),
  }));

  // The intake file: the selected issue's title and description alone, the input of the intake's precheck and compose.
  const intakeText = issueMarkdown(selected.item);
  const intakeFile = path.join(io.dir, 'intake.md');
  fs.writeFileSync(intakeFile, intakeText, 'utf8');

  let reading = null;
  let readingError = null;
  try {
    reading = changeDocument.readIssue(intakeText, { origin: selected.item.url });
  } catch (error) {
    readingError = error.message;
  }

  return {
    status: 'imported',
    provider: read.provider ?? null,
    url: selected.item.url,
    closed: CLOSED_STATES.includes(selected.item.state),
    description_missing: delivered[0].description_missing,
    sources: delivered,
    intake_file: intakeFile,
    reading,
    reading_error: readingError,
    warnings: [...(read.warnings || []), ...readingWarnings(reading)],
    notices: read.notices || [],
  };
}

async function plan(request, registry, io) {
  const notices = [];
  let detected;
  try {
    detected = fromBacklog.detect(request.reference, registry, io);
  } catch (error) {
    return refusal('refused', 'detect-failed', PLAN_NOT_ISSUE, { cause: error.message });
  }
  if (detected.verdict !== 'issue') return refusal('refused', 'not-issue', PLAN_NOT_ISSUE);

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

  const text = issueMarkdown(item);
  fs.writeFileSync(path.join(io.dir, 'issue.md'), text, 'utf8');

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
    return refusal('refused', 'missing-references', `Cannot start /sai-plan: referenced symbols are missing from the project: ${listed}.`, { missing: precheck.missing, warnings, notices });
  }
  if (precheck.unchecked > 0) {
    return refusal('refused', 'unchecked-references', `Cannot start /sai-plan: ${precheck.unchecked} symbols could not be checked, because git could not search the working tree.`, { warnings, notices });
  }

  const origin = reading.backlog_origin?.value || item.url;
  let document;
  try {
    document = changeDocument.composeChangeDocument(text, { backlogOrigin: origin, specs: reading.change?.specs ?? null, changeName: name });
  } catch (error) {
    return refusal('refused', 'compose-failed', error.message, { warnings, notices });
  }
  const documentFile = path.join(io.dir, 'document.md');
  fs.writeFileSync(documentFile, document, 'utf8');

  const check = changeDocument.checkDocument(document);
  if (!check.ok) return refusal('refused', 'document-invalid', 'The composed change document failed its structural check.', { violations: check.violations, warnings, notices });

  return {
    status: 'composed',
    change_name: name,
    document_file: documentFile,
    hash: changeDocument.hashDocument(document),
    dir: io.dir,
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

async function main(rawArgv, io = {}) {
  const guarded = usageKit.handle(USAGE, rawArgv, {
    json: info => (info.help ? { usage: info.usage, examples: info.examples, ...(info.content.length ? { content: info.content } : {}) }
      : { status: 'error', reason: 'usage', message: info.cause, usage: info.usage, examples: info.examples, ...(info.content.length ? { content: info.content } : {}) }),
  });
  if (guarded !== null) return guarded;
  const argv = [...rawArgv];
  try {
    const inputFile = takeFlag(argv, '--input-file');
    const dir = takeFlag(argv, '--dir');
    const cwd = takeFlag(argv, '--cwd');
    const [mode, registryPath] = argv;
    if (!['explore', 'plan'].includes(mode) || !registryPath || argv.length !== 2 || !inputFile || !dir) {
      throw Object.assign(new Error('Usage: node issue-import.js explore|plan <registry.json> --input-file <path> --dir <transfer-dir> [--cwd <project-root>]'), { reason: 'usage' });
    }
    if (!fs.statSync(dir).isDirectory()) throw Object.assign(new Error(`--dir is not a directory: ${dir}`), { reason: 'usage' });
    const request = parseRequest(fs.readFileSync(inputFile, 'utf8'));
    const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    const context = { ...io, dir, cwd: cwd || io.cwd || process.cwd() };
    const result = mode === 'explore' ? await explore(request, registry, context) : await plan(request, registry, context);
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return ['imported', 'composed'].includes(result.status) ? 0 : 1;
  } catch (error) {
    process.stdout.write(`${JSON.stringify({ status: 'error', reason: error.reason || 'retrieval-failed', message: error.message })}\n`);
    return 2;
  }
}

if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { main, explore, plan, splitParts, parseRequest, USAGE, PART_LIMIT };
