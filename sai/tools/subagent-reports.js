#!/usr/bin/env node

'use strict';

/**
 * subagent-reports — the report directories of a coordinator's workers, outside the repository.
 *
 * A coordinator opens one private report directory per worker (`open`), names in each message the file it expects
 * there, and receives that file when the worker's turn ends (`receive`). The worker saves its answer into that file
 * (`put`). A watch (`watch`) times a worker out when nothing in its directory changes for a whole window. Every
 * directory lives under the SAI temp root (`temp-root.js`), never inside the repository. Each sub-command's contract,
 * flags, and examples live in its `--help`.
 *
 * A transfer directory is recognized by its name (`sai-transfer-XXXXXX`), a `.sai-transfer` marker file written by
 * `open`, and (POSIX) ownership by the current user, so no call needs a harness flag except `open`. A directory renamed
 * away (a disposed worker's, `dispose.js`) no longer exists under its name: `put` and `live` answer `gone`.
 *
 * Exit codes: 0 = success; 1 = check failure (missing, outside, symbolic link, sha256 mismatch, invalid directory,
 * invalid report); 2 = usage error or IO failure, including a missing Linux harness root (never created or repaired).
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { makeTempDir, removeInside, TempRootError } = require('./temp-root');
const { readInputBytes } = require('./input-reader');
const usageKit = require('./usage');

const MARKER = '.sai-transfer';
const PLAN_OWNER = '.sai-plan-owner';
const IMPLEMENT_OWNER = '.sai-implement-owner';
const RESERVED = [MARKER, PLAN_OWNER, IMPLEMENT_OWNER];
/** The file a worker writes `alive` into when its coordinator pings it: never a report. */
const HEARTBEAT = 'heartbeat';
/**
 * A coordinator's message file to a cross-routed worker, `message-<n>.txt`, with the `.session` sidecar its dispatch tool
 * writes beside it (and that sidecar's temporary name): never a report, and never the worker's activity.
 */
const MESSAGE_FILE = /^message-[A-Za-z0-9_-]+\.txt(\.session(\.tmp-\d+)?)?$/;
/** The suffix `dispose.js` gives a disposed worker's directory. */
const RETIRED_SUFFIX = '.retired';
const DEFAULT_WINDOW_MS = 20 * 60 * 1000;
const GRACE_WINDOW_MS = 5 * 60 * 1000;
const DEFAULT_POLL_MS = 5 * 1000;
/** The time a saved expected report must stay unchanged before `watch --path` ends `delivered`. */
const DELIVERY_MARGIN_MS = 60 * 1000;
/** The serialized size, in characters, above which `receive` summarizes an accepted report; a field above it is read in parts of this size. */
const PAYLOAD_THRESHOLD = 8000;
const DIR_PREFIX = 'sai-transfer-';
const DIR_NAME = /^sai-transfer-[A-Za-z0-9]{6}$/;
const SHA256 = /^[0-9a-f]{64}$/;

/** A failed check on transfer content or location (exit 1). */
class CheckError extends Error {}
/** A usage error or IO failure (exit 2). */
class UsageError extends Error {}
/** A refusal because the worker's directory no longer exists: its coordinator disposed it (exit 1, `state: gone`). */
class LivenessError extends CheckError {
  constructor(state, message) {
    super(message);
    this.state = state;
  }
}
/** A draft that fails the report validator, so nothing was written (exit 1). */
class ReportInvalidError extends CheckError {
  constructor(kind, errors) {
    super(`The ${kind} report is invalid, so put wrote nothing: correct the draft and run put again`);
    this.kind = kind;
    this.errors = errors;
  }
}

const sha256Of = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function within(parent, target) {
  const relative = path.relative(parent, target);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function lstatOrNull(target, io) {
  try {
    return io.lstatSync(target);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

const AGENT = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
/**
 * The route query of each calling harness, imported from its dispatch module and never copied: a Claude Code caller asks
 * `opencode-dispatch.js` whether the agent runs through opencode, an opencode caller asks `claude-dispatch.js` whether it
 * runs through Claude Code. Loaded on use, so a plain `open` loads neither.
 */
const ROUTE_QUERIES = {
  claude: options => require('./opencode-dispatch').route(options),
  opencode: options => require('./claude-dispatch').route(options),
};

/** The route of `agent` for a caller on `harness`: `{ route, cause, notice? }`. */
function routeFor(harness, agent, cwd, { queries = ROUTE_QUERIES } = {}) {
  if (!Object.hasOwn(queries, harness ?? '')) throw new UsageError('open --agent requires --harness <claude|opencode>: the caller\'s harness selects the route query');
  if (typeof agent !== 'string' || !AGENT.test(agent)) throw new UsageError('open --agent must be the name of the agent');
  const { route, cause, notice } = queries[harness]({ agent, cwd });
  return notice === undefined ? { route, cause } : { route, cause, notice };
}

/**
 * Open the directory of one agent's creation and, with `agent`, answer its route in the same call: the route is asked
 * before the directory is created, so a refused query leaves nothing behind.
 */
function openFor(harness, options = {}, { queries } = {}) {
  const { agent, cwd = process.cwd(), ...rest } = options;
  if (agent === undefined) return open(harness, rest);
  const routed = routeFor(harness, agent, cwd, { queries });
  return { ...open(harness, rest), ...routed };
}

/**
 * Validate that `dir` is a transfer directory created by `open` and return its
 * resolved absolute path.
 */
function checkTransferDir(dir, { io = fs, uid = process.getuid?.() } = {}) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) throw new CheckError('Transfer directory must be an absolute path');
  const resolved = path.resolve(dir);
  if (!DIR_NAME.test(path.basename(resolved))) throw new CheckError('Not a transfer directory: unexpected name');
  return checkDirectory(resolved, { io, uid });
}

/** The directory, ownership, and marker checks of a transfer directory, whatever its name (the name is the caller's). */
function checkDirectory(resolved, { io, uid }) {
  const stat = lstatOrNull(resolved, io);
  if (!stat || !stat.isDirectory() || stat.isSymbolicLink()) throw new CheckError('Transfer directory must be an existing directory that is not a symbolic link');
  if (Number.isInteger(uid) && stat.uid !== uid) throw new CheckError('Transfer directory is not owned by the current user');
  const marker = lstatOrNull(path.join(resolved, MARKER), io);
  if (!marker || !marker.isFile()) throw new CheckError('Not a transfer directory: marker file missing');
  return resolved;
}

/**
 * The source of `open --like`: the named run directory, or, when that original is gone, its `.retired` sibling that a
 * dispose left. The original name is validated first; an existing original is checked alone, with no fallback. The
 * retired copy gets the same checks and is only read for its owner records, never opened for worker operations.
 */
function checkLikeSource(like, { io = fs, uid = process.getuid?.() } = {}) {
  if (typeof like !== 'string' || !path.isAbsolute(like)) throw new CheckError('Transfer directory must be an absolute path');
  const resolved = path.resolve(like);
  if (!DIR_NAME.test(path.basename(resolved))) throw new CheckError('Not a transfer directory: unexpected name');
  const retired = `${resolved}${RETIRED_SUFFIX}`;
  if (!lstatOrNull(resolved, io) && lstatOrNull(retired, io)) return checkDirectory(retired, { io, uid });
  return checkDirectory(resolved, { io, uid });
}

/** Write the marker (and the Plan owner) of a new transfer directory; remove it again when that fails. */
function markDir(dir, { io, planRunDir, cleanup }) {
  try {
    io.writeFileSync(path.join(dir, MARKER), '', { mode: 0o600, flag: 'wx' });
    if (planRunDir !== undefined) {
      const owner = typeof planRunDir === 'string' && path.isAbsolute(planRunDir) &&
        path.resolve(planRunDir) === planRunDir && path.dirname(planRunDir) === path.dirname(dir) &&
        /^plan-[a-z0-9-]+-[A-Za-z0-9]{6}$/.test(path.basename(planRunDir)) && lstatOrNull(planRunDir, io);
      if (!owner || !owner.isDirectory() || (process.getuid && (owner.uid !== process.getuid() || owner.mode & 0o077))) {
        throw new UsageError('--plan-run-dir must name a private Plan run in this harness temp root');
      }
      io.writeFileSync(path.join(dir, PLAN_OWNER), `${planRunDir}\n`, { mode: 0o600, flag: 'wx' });
    }
  } catch (error) {
    try { cleanup(); } catch (cleanupError) {
      error.message += `; could not remove ${dir}: ${cleanupError.message}`;
    }
    throw error;
  }
}

/**
 * Create one unique private transfer directory: under the SAI temp root, or, with `parent`, nested inside an existing
 * transfer directory (a worker's helper directory, whose writes then count as the worker's activity).
 */
function open(harness, options = {}) {
  const { io = fs, planRunDir, parent, like } = options;
  if (like !== undefined) {
    // A sibling of a run's report directory: the same owner records, so the run's open and close recognize it.
    const sibling = checkLikeSource(like, { io });
    const opened = open(harness, { ...options, like: undefined });
    for (const name of [PLAN_OWNER, IMPLEMENT_OWNER]) {
      const file = path.join(sibling, name);
      if (lstatOrNull(file, io)?.isFile()) io.writeFileSync(path.join(opened.dir, name), io.readFileSync(file), { mode: 0o600, flag: 'wx' });
    }
    return opened;
  }
  if (parent !== undefined) {
    const root = checkTransferDir(parent, { io });
    const dir = io.mkdtempSync(path.join(root, DIR_PREFIX));
    io.chmodSync(dir, 0o700);
    markDir(dir, { io, planRunDir: undefined, cleanup: () => io.rmSync(dir, { recursive: true, force: true }) });
    return { dir };
  }
  if (!harness) throw new UsageError('open requires --harness <claude|opencode>, or --parent <dir> for a helper directory');
  let dir;
  try {
    dir = makeTempDir(harness, DIR_PREFIX, options);
  } catch (error) {
    throw error instanceof TempRootError ? new UsageError(error.message) : error;
  }
  markDir(dir, { io, planRunDir, cleanup: () => removeInside(harness, dir, options) });
  return { dir };
}

function assertPlanOwner(dir, planRunDir, { io = fs, allowLegacy = false } = {}) {
  const file = path.join(checkTransferDir(dir, { io }), PLAN_OWNER);
  const owner = lstatOrNull(file, io);
  if (!owner && allowLegacy) return;
  if (!owner?.isFile() || io.readFileSync(file, 'utf8') !== `${planRunDir}\n`) {
    throw new CheckError('The transfer directory does not prove ownership by this Plan run.');
  }
}

/** Normalize a relative path inside a transfer directory; reject anything that escapes or uses a reserved name. */
function relativeSegments(value) {
  if (typeof value !== 'string' || value === '' || path.isAbsolute(value) || /[\\:\0]/.test(value)) {
    throw new UsageError('put requires --path as a relative path with forward slashes');
  }
  const segments = value.split('/');
  if (segments.some(segment => segment === '' || segment === '.' || segment === '..')) {
    throw new UsageError('put --path must not contain empty, "." or ".." segments');
  }
  if (RESERVED.includes(segments[0])) throw new UsageError(`put --path must not use the reserved name ${segments[0]}`);
  const name = segments[segments.length - 1];
  if (name === HEARTBEAT || name.includes('.draft.')) throw new UsageError(`put --path must not name a heartbeat or a draft: ${name}`);
  if (MESSAGE_FILE.test(name)) throw new UsageError(`put --path must not name a coordinator message file: ${name}`);
  return segments;
}

/** A missing directory is a disposed worker's: answer `gone` before any other check. */
/**
 * Whether a disposed worker's directory is gone: absent, or present again without its marker (recreated by a revived
 * worker's own file write after the dispose renamed the original).
 */
function isGone(dir, io) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) return false;
  const resolved = path.resolve(dir);
  const stat = lstatOrNull(resolved, io);
  if (!stat) return true;
  return stat.isDirectory() && !stat.isSymbolicLink() && !lstatOrNull(path.join(resolved, MARKER), io);
}

function assertNotGone(dir, io) {
  if (isGone(dir, io)) {
    throw new LivenessError('gone', 'The report directory no longer exists: the worker was disposed, so put writes nothing');
  }
}

/**
 * Write bytes to a relative path inside the transfer directory. With `exclusive` the bytes are written to a private
 * `*.draft.put-*` name beside the target and then hard-linked to it, so a reader never sees a partial report and an
 * existing name (a file, a symbolic link, anything) fails atomically and nothing is replaced. A missing directory
 * answers `gone` first. With `command`, the draft is validated before anything is written, its kind read from its
 * content (`event` → progress, `status` → that command's terminal report); an invalid draft writes nothing. Without
 * `command` (a budget agent's result, a block export), the bytes are written as given.
 */
function put(dir, relative, bytes, { io = fs, exclusive = false, command = null } = {}) {
  assertNotGone(dir, io);
  const root = checkTransferDir(dir, { io });
  const segments = relativeSegments(relative);
  if (command) {
    // Loaded here, never at the top: the validator loads this module back to read a report.
    const validator = require('./worker-report-validator');
    if (!Object.hasOwn(validator.COMMAND_OUTCOMES, command)) {
      throw new UsageError(`put --command must be one of: ${Object.keys(validator.COMMAND_OUTCOMES).join(', ')}`);
    }
    const verdict = validator.validateBytes(bytes, 'auto', { command, source: 'the draft' });
    if (!verdict.ok) throw new ReportInvalidError(verdict.kind, verdict.errors);
  }
  let current = root;
  for (const segment of segments.slice(0, -1)) {
    current = path.join(current, segment);
    const stat = lstatOrNull(current, io);
    if (!stat) io.mkdirSync(current, { mode: 0o700 });
    else if (!stat.isDirectory() || stat.isSymbolicLink()) throw new CheckError(`Not a plain directory inside the transfer directory: ${segment}`);
  }
  const target = path.join(current, segments[segments.length - 1]);
  const existing = lstatOrNull(target, io);
  if (existing && (!existing.isFile() || existing.isSymbolicLink())) throw new CheckError('Target inside the transfer directory is not a regular file');
  if (exclusive) {
    if (existing) throw new CheckError('Target already exists: put --exclusive never replaces a file');
    // The bytes go to a private draft name (which no scan reads) and appear under the final name complete, in one link.
    const draft = path.join(current, `${segments[segments.length - 1]}.draft.put-${process.pid}-${crypto.randomBytes(6).toString('hex')}`);
    const fd = io.openSync(draft, 'wx', 0o600);
    try {
      try {
        io.writeFileSync(fd, bytes);
      } finally {
        io.closeSync(fd);
      }
      publishExclusive(draft, target, io);
    } finally {
      try { io.unlinkSync(draft); } catch (unlinkError) { /* already gone: renamed into place */ }
    }
  } else {
    io.writeFileSync(target, bytes, { mode: 0o600 });
  }
  return { path: target, sha256: sha256Of(bytes) };
}

/**
 * Give the complete `draft` the name `target` only when no file holds that name: a hard link fails atomically with
 * EEXIST. A file system without hard links falls back to a rename after an existence check.
 */
function publishExclusive(draft, target, io) {
  try {
    io.linkSync(draft, target);
    return;
  } catch (error) {
    if (error.code === 'EEXIST') throw new CheckError('Target already exists: put --exclusive never replaces a file');
    if (!['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EXDEV'].includes(error.code)) throw error;
  }
  if (lstatOrNull(target, io)) throw new CheckError('Target already exists: put --exclusive never replaces a file');
  io.renameSync(draft, target);
}

/**
 * Verify a reference and return the verified bytes. The caller must use those
 * bytes, never re-read the file, so content cannot change between check and use.
 */
function verify(dir, reference, { io = fs } = {}) {
  const root = checkTransferDir(dir, { io });
  const { path: target, sha256 } = reference;
  if (typeof target !== 'string' || !path.isAbsolute(target)) throw new CheckError('Reference path must be an absolute path');
  if (typeof sha256 !== 'string' || !SHA256.test(sha256)) throw new CheckError('Reference sha256 must be 64 lowercase hex characters');
  const resolved = path.resolve(target);
  if (!within(root, resolved) || RESERVED.includes(path.relative(root, resolved).split(path.sep)[0])) {
    throw new CheckError('Reference path lies outside the transfer directory');
  }
  let current = root;
  for (const segment of path.relative(root, resolved).split(path.sep)) {
    current = path.join(current, segment);
    const stat = lstatOrNull(current, io);
    if (!stat) throw new CheckError('Referenced transfer file is missing');
    if (stat.isSymbolicLink()) throw new CheckError('Reference path passes through a symbolic link');
  }
  if (!io.lstatSync(resolved).isFile()) throw new CheckError('Referenced transfer file is not a regular file');
  let bytes;
  try {
    bytes = io.readFileSync(resolved);
  } catch (error) {
    throw new CheckError(`Referenced transfer file is unreadable: ${error.code || error.message}`);
  }
  if (sha256Of(bytes) !== sha256) throw new CheckError('Referenced transfer file sha256 differs from the reference');
  return { path: resolved, sha256, bytes };
}

/**
 * A reference path written relative to the report directory resolves against it. The result goes
 * through the containment and hash checks unchanged, so a path that escapes the directory is refused there.
 */
function resolveReferencePath(dir, target) {
  if (typeof target !== 'string' || target === '' || path.isAbsolute(target)) return target;
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) return target;
  return path.resolve(dir, target);
}

/**
 * Read a report file the coordinator named, inside the transfer directory, with no hash: the containment, symbolic-link,
 * and regular-file checks of `verify`. Returns the bytes read once; the caller uses them and never reads the file again.
 */
function readReport(dir, target, { io = fs } = {}) {
  const root = checkTransferDir(dir, { io });
  const resolvedTarget = resolveReferencePath(root, target);
  if (typeof resolvedTarget !== 'string' || !path.isAbsolute(resolvedTarget)) throw new CheckError('Report path must lie inside the report directory');
  const resolved = path.resolve(resolvedTarget);
  if (!within(root, resolved) || RESERVED.includes(path.relative(root, resolved).split(path.sep)[0])) {
    throw new CheckError('Report path lies outside the report directory');
  }
  let current = root;
  for (const segment of path.relative(root, resolved).split(path.sep)) {
    current = path.join(current, segment);
    const stat = lstatOrNull(current, io);
    if (!stat) throw new CheckError('The expected report file is missing');
    if (stat.isSymbolicLink()) throw new CheckError('Report path passes through a symbolic link');
  }
  if (!io.lstatSync(resolved).isFile()) throw new CheckError('The expected report file is not a regular file');
  try {
    return { path: resolved, bytes: io.readFileSync(resolved) };
  } catch (error) {
    throw new CheckError(`The expected report file is unreadable: ${error.code || error.message}`);
  }
}

/**
 * Receive the report file a coordinator named for one message, in one call: read it once inside the directory, read its
 * kind from its content, and validate it (`worker-report-validator.js`, the closed shape of `command` for a terminal
 * report). A missing or unreadable file, a file outside the directory, and a payload that fails the schema all answer
 * `outcome: report-invalid`. The answer carries `ok`, `path`, `kind` (`terminal`, `progress`, or `null` when the
 * content names neither or both), `outcome` (`accepted` or `report-invalid`), and `validation`, the validator's verdict
 * with the parsed `payload` of an accepted report.
 */
function validateReport(dir, target, { command, io = fs } = {}) {
  const root = checkTransferDir(dir, { io });
  // Loaded here, never at the top: the validator loads this module back to read a report.
  const validator = require('./worker-report-validator');
  if (!command || !Object.hasOwn(validator.COMMAND_OUTCOMES, command)) {
    throw new UsageError(`receive requires --command with one of: ${Object.keys(validator.COMMAND_OUTCOMES).join(', ')}`);
  }
  let read;
  try {
    read = readReport(root, target, { io });
  } catch (error) {
    if (!(error instanceof CheckError)) throw error;
    const shown = typeof target === 'string' ? resolveReferencePath(root, target) : target;
    const validation = { ok: false, action: 'validate', kind: null, outcome: 'report-invalid', errors: [error.message] };
    return { ok: false, path: shown, kind: null, outcome: 'report-invalid', validation };
  }
  const validation = validator.validateBytes(read.bytes, 'auto', { command, source: 'the report file' });
  const kind = validation.kind === 'auto' ? null : validation.kind;
  return { ok: validation.ok, path: read.path, kind, outcome: validation.outcome, validation };
}

/** The text a field's value stands for: a string as it is, any other value as its JSON. Its length is the field's size. */
function fieldText(value) {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** The fields `receive` keeps when it summarizes: the terminal status and summary, the progress event, and a needs_input question and options. */
const SUMMARY_KEEP = ['status', 'summary', 'event', 'question', 'options'];

/** The exact call that reads one field of a report, the first part by default. */
function fieldCall(dir, reportPath, command, name, part = null) {
  const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
  return `node ${quote(__filename)} field --dir ${quote(dir)} --path ${quote(reportPath)} --command ${command} --name ${name}${part === null ? '' : ` --part ${part}`}`;
}

/**
 * Print an accepted report whole when its serialized payload is at or below the threshold; above it, keep the verdict, the
 * kind, and the kept fields whole, and list each other field with its size and the call that reads it.
 */
function summarizeAccepted(received, dir, command) {
  const payload = received.validation.payload;
  const size = JSON.stringify(payload).length;
  if (size <= PAYLOAD_THRESHOLD) return received;
  const retained = {};
  const omitted = [];
  for (const [name, value] of Object.entries(payload)) {
    if (SUMMARY_KEEP.includes(name)) retained[name] = value;
    else omitted.push({ field: name, size: fieldText(value).length, read: fieldCall(dir, received.path, command, name) });
  }
  const verdict = { ...received.validation, payload: retained, summarized: { threshold: PAYLOAD_THRESHOLD, size, omitted } };
  return { ...received, validation: verdict };
}

/**
 * Receive the report file a coordinator named for one message, in one call: read it once inside the directory, read its
 * kind from its content, and validate it (`worker-report-validator.js`, the closed shape of `command` for a terminal
 * report). A missing or unreadable file, a file outside the directory, and a payload that fails the schema all answer
 * `outcome: report-invalid` with every validation error. The answer carries `ok`, `path`, `kind` (`terminal`, `progress`,
 * or `null` when the content names neither or both), `outcome` (`accepted` or `report-invalid`), and `validation`, the
 * validator's verdict with the parsed `payload` of an accepted report. An accepted payload above `PAYLOAD_THRESHOLD`
 * answers with the kept fields only and `validation.summarized`, which lists each omitted field's size and read call.
 */
function receive(dir, target, { command, io = fs } = {}) {
  const received = validateReport(dir, target, { command, io });
  if (!received.ok) return withoutRepeats(received);
  const answer = summarizeAccepted(received, checkTransferDir(dir, { io }), command);
  return withoutRepeats(receiptsAbsent(received, command) ? { ...answer, receipts: 'absent' } : answer);
}

/** The Plan producers whose completed reports carry proof receipts (`plan/validation.md`). */
const RECEIPT_PRODUCERS = ['spec', 'design', 'implement', 'expert'];

/**
 * True when an accepted report of a Plan producer completed without any receipt. It reads the full payload, before
 * `summarizeAccepted` drops a field above the threshold, so a long report with receipts is never marked.
 */
function receiptsAbsent(received, command) {
  const payload = received.validation.payload;
  if (!RECEIPT_PRODUCERS.includes(command) || payload.status !== 'completed') return false;
  return !Array.isArray(payload.verification_receipts) || payload.verification_receipts.length === 0;
}

/**
 * The validator's `ok`, `kind`, and `outcome` repeat the answer's own fields of the same names, which `receive` sets at the top
 * of its reply; no reader takes them from `validation`, so the reply keeps them once.
 */
function withoutRepeats(received) {
  const validation = { ...received.validation };
  for (const repeated of ['ok', 'kind', 'outcome']) delete validation[repeated];
  return { ...received, validation };
}

/**
 * Read one field of an accepted report, validating the report again first. A text field is delivered as its characters
 * and any other field as its JSON; a value above the threshold is delivered in parts of `PAYLOAD_THRESHOLD` characters,
 * and `next` names the call of the following part. The parts concatenate to the field's text.
 */
function field(dir, target, { command, name, part = 1, io = fs } = {}) {
  const received = validateReport(dir, target, { command, io });
  if (!received.ok) return received;
  if (!name || !Object.hasOwn(received.validation.payload, name)) {
    return { ok: false, path: received.path, field: name || null, error: `the report has no field "${name}"` };
  }
  const text = fieldText(received.validation.payload[name]);
  const parts = Math.max(1, Math.ceil(text.length / PAYLOAD_THRESHOLD));
  const index = Number(part);
  if (!Number.isInteger(index) || index < 1 || index > parts) {
    return { ok: false, path: received.path, field: name, error: `--part must be a whole number from 1 to ${parts}` };
  }
  const chunk = text.slice((index - 1) * PAYLOAD_THRESHOLD, index * PAYLOAD_THRESHOLD);
  const dirPath = checkTransferDir(dir, { io });
  return {
    ok: true,
    path: received.path,
    field: name,
    encoding: typeof received.validation.payload[name] === 'string' ? 'text' : 'json',
    size: text.length,
    part: index,
    parts,
    text: chunk,
    next: index < parts ? fieldCall(dirPath, received.path, command, name, index + 1) : null,
  };
}

/** The absolute path and sha256 of one file inside a transfer directory, for a hashed shared artifact. */
function hash(dir, target, { io = fs } = {}) {
  const read = readReport(dir, target, { io });
  return { path: read.path, sha256: sha256Of(read.bytes) };
}

/** Whether the worker's directory still exists: `gone` once its coordinator disposed it (renamed or closed, or recreated without its marker), `live` otherwise. */
function live(dir, { io = fs } = {}) {
  if (isGone(dir, io)) return { state: 'gone' };
  checkTransferDir(dir, { io });
  return { state: 'live' };
}

/** Parse a duration written as a whole number and a unit (ms, s, m, h); a bare 0 is 0 ms. */
function parseDuration(value, flag) {
  const match = /^(\d+)(ms|s|m|h)?$/.exec(String(value));
  if (!match || (match[2] === undefined && match[1] !== '0')) throw new UsageError(`${flag} must be a whole number followed by ms, s, m, or h`);
  const unit = { ms: 1, s: 1000, m: 60 * 1000, h: 60 * 60 * 1000 }[match[2] || 'ms'];
  return Number(match[1]) * unit;
}

const defaultSleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

/**
 * The newest modification time (ms) of any file or directory below `root`, nested helper directories included, with
 * its path; the reserved files of the top directory and the coordinator's message files are skipped. A path that
 * disappears mid-walk is skipped.
 */
function latestActivity(root, io) {
  let newest = 0;
  let newestPath = null;
  const walk = (current, top) => {
    const stat = lstatOrNull(current, io);
    if (!stat || stat.isSymbolicLink()) return;
    if (!top && stat.mtimeMs >= newest) { newest = stat.mtimeMs; newestPath = current; }
    if (!stat.isDirectory()) return;
    let entries;
    try {
      entries = io.readdirSync(current);
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return;
      throw error;
    }
    for (const name of entries) {
      if (RESERVED.includes(name) || MESSAGE_FILE.test(name)) continue;
      walk(path.join(current, name), false);
    }
  };
  walk(root, true);
  return { newest, path: newestPath };
}

/**
 * The absolute path of the report a coordinator expects in the directory, or a CheckError when it lies outside the
 * directory or on a reserved name.
 */
function expectedReportPath(root, reportPath) {
  const resolved = path.resolve(root, reportPath);
  if (!within(root, resolved) || RESERVED.includes(path.relative(root, resolved).split(path.sep)[0])) {
    throw new CheckError('Report path lies outside the report directory');
  }
  return resolved;
}

/** The modification time (ms) of a regular file the coordinator expects, or null while it does not exist. */
function savedAt(file, io) {
  const stat = lstatOrNull(file, io);
  return stat?.isFile() ? stat.mtimeMs : null;
}

/**
 * Time a worker out. The process polls the directory itself, so no model turn runs while nothing happens. Default mode:
 * any file created or changed under the directory (nested helper directories included) restarts the window, and the
 * watch ends only with `ended: timeout` once a whole window passes with no activity. `grace` mode (a 5-minute window by
 * default) ends with `ended: active` at the first activity after its start, and with `ended: timeout` otherwise. A
 * directory that disappears ends it with `ended: closed`. A stopped watch prints nothing.
 *
 * With `reportPath`, the expected report, once it exists, ends the watch with `ended: delivered` and its path after the
 * file has stayed unchanged for DELIVERY_MARGIN_MS. Existence alone decides it: no `active` or `timeout` ends the watch
 * from then on. The check says only that the file was saved; `receive` validates it.
 */
async function watch(dir, { windowMs = DEFAULT_WINDOW_MS, grace = false, reportPath = null, pollMs = DEFAULT_POLL_MS, io = fs, now = Date.now, sleep = defaultSleep } = {}) {
  const root = checkTransferDir(dir, { io });
  const expected = reportPath === null ? null : expectedReportPath(root, reportPath);
  const started = now();
  for (;;) {
    let activity;
    try {
      checkTransferDir(root, { io });
      activity = latestActivity(root, io);
    } catch (error) {
      if (error instanceof CheckError || error.code === 'ENOENT' || error.code === 'ENOTDIR') return { ended: 'closed' };
      throw error;
    }
    const current = now();
    const savedMs = expected === null ? null : savedAt(expected, io);
    if (savedMs !== null) {
      const unchangedFor = current - savedMs;
      if (unchangedFor >= DELIVERY_MARGIN_MS) return { ended: 'delivered', path: expected };
      await sleep(Math.min(pollMs, DELIVERY_MARGIN_MS - unchangedFor));
      continue;
    }
    if (grace && activity.newest > started) return { ended: 'active', path: activity.path };
    const quietFor = current - Math.max(started, grace ? started : activity.newest);
    if (quietFor >= windowMs) return { ended: 'timeout', quiet_for_ms: quietFor };
    await sleep(Math.min(pollMs, windowMs - quietFor));
  }
}

/** `12s`, `3m`, `1h5m`: a short age for the activity line. */
function formatAge(milliseconds) {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 === 0 ? `${hours}h` : `${hours}h${minutes % 60}m`;
}

/** An instant given as an ISO 8601 date-time or as epoch milliseconds, in milliseconds; `null` when `value` is absent. */
function parseInstant(value, flag = '--since') {
  if (value === undefined || value === null) return null;
  const milliseconds = /^\d{10,}$/.test(String(value)) ? Number(value) : Date.parse(String(value));
  if (!Number.isFinite(milliseconds)) throw new UsageError(`${flag} must be an ISO 8601 date-time or epoch milliseconds`);
  return milliseconds;
}

/**
 * One-shot answer to "is the worker I wait on still working?": the newest activity under its directory (the measure of
 * `watch`) and its state (`gone` for a directory that no longer exists). `since` is the time its message was sent:
 * older activity does not count. `line` is the activity line to print; `role` names the worker in it.
 */
function status(dir, { since = null, role = null, io = fs, now = Date.now } = {}) {
  const who = role ? `${role} worker` : 'worker';
  if (typeof dir === 'string' && path.isAbsolute(dir) && !lstatOrNull(path.resolve(dir), io)) {
    return { dir: path.resolve(dir), state: 'gone', active: false, last_activity: null, line: `${who}: its report directory no longer exists, so it was disposed` };
  }
  const root = checkTransferDir(dir, { io });
  const at = now();
  const activity = latestActivity(root, io);
  const last = activity.newest > 0 ? { at: new Date(activity.newest).toISOString(), path: activity.path, age_ms: Math.max(0, Math.round(at - activity.newest)) } : null;
  const active = last !== null && (since === null || activity.newest >= since);
  let line;
  if (active) line = `${who}: active, last activity ${formatAge(last.age_ms)} ago in ${path.relative(root, last.path)}`;
  else if (since !== null) line = `${who}: no activity since its message was sent at ${new Date(since).toISOString()}`;
  else line = `${who}: no activity recorded yet`;
  return { dir: root, state: 'live', active, since: since === null ? null : new Date(since).toISOString(), last_activity: last, line };
}

/** The absolute target of a destination inside `cwd`, or a CheckError when `materialize` would refuse to write it. */
function checkDestination(destination, { io = fs, cwd = process.cwd() } = {}) {
  if (typeof destination !== 'string' || destination === '' || destination.includes('\0')) throw new UsageError('materialize requires --destination');
  const base = io.realpathSync(path.resolve(cwd));
  const target = path.resolve(base, destination);
  if (!within(base, target)) throw new CheckError('Destination lies outside the project root');
  let ancestor = path.dirname(target);
  while (!lstatOrNull(ancestor, io)) ancestor = path.dirname(ancestor);
  const real = io.realpathSync(ancestor);
  if (real !== base && !within(base, real)) throw new CheckError('Destination passes through a path outside the project root');
  if (!io.statSync(ancestor).isDirectory()) throw new CheckError('Destination passes through a path that is not a directory');
  const existing = lstatOrNull(target, io);
  if (existing && (!existing.isFile() || existing.isSymbolicLink())) throw new CheckError('Destination exists and is not a regular file');
  return target;
}

/** Copy verified bytes to a destination inside `cwd`. */
function materialize(dir, reference, destination, { io = fs, cwd = process.cwd() } = {}) {
  const verified = verify(dir, reference, { io });
  const target = checkDestination(destination, { io, cwd });
  io.mkdirSync(path.dirname(target), { recursive: true });
  io.writeFileSync(target, verified.bytes);
  return { destination: target, sha256: verified.sha256 };
}

/**
 * Remove only the transfer directory, and the `<dir>.retired` copy a dispose left of it. A directory already gone is not
 * an error.
 */
function close(dir, { io = fs } = {}) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) throw new CheckError('Transfer directory must be an absolute path');
  const resolved = path.resolve(dir);
  if (!DIR_NAME.test(path.basename(resolved))) throw new CheckError('Not a transfer directory: unexpected name');
  let removedRetired = false;
  const retired = `${resolved}${RETIRED_SUFFIX}`;
  const retiredStat = lstatOrNull(retired, io);
  if (retiredStat && retiredStat.isDirectory() && !retiredStat.isSymbolicLink() && lstatOrNull(path.join(retired, MARKER), io)) {
    io.rmSync(retired, { recursive: true, force: true });
    removedRetired = true;
  }
  if (!lstatOrNull(resolved, io)) return { dir: resolved, removed: false, removed_retired: removedRetired };
  const root = checkTransferDir(resolved, { io });
  io.rmSync(root, { recursive: true, force: true });
  return { dir: root, removed: true, removed_retired: removedRetired };
}

const TR = 'node sai/tools/subagent-reports.js';
const ONCE = { once: true };
const NOTE = { once: true };
const HARNESS = { values: ['claude', 'opencode'], once: true };
const SHA256_FLAGS = { '--dir': ONCE, '--path': ONCE, '--sha256': ONCE, '--note': NOTE };
const REPORT_EXAMPLE = JSON.stringify({ status: 'completed', summary: 'The greeting banner is implemented.', changed_files: ['src/banner.js'], test_command: 'node --test test/banner.test.js', notes: 'None.' }, null, 2);

const USAGE = {
  subcommands: {
    open: {
      usage: [
        `${TR} open [--note <text>] --harness <claude|opencode> [--agent <name> [--cwd <project-root>]] [--plan-run-dir <dir>] [--like <dir>]`,
        `${TR} open [--note <text>] --parent <dir> [--harness <claude|opencode> --agent <name> [--cwd <project-root>]]`,
      ],
      notes: [
        'Creates one private report directory (mode 0700) and prints its absolute path as dir. A coordinator opens one per worker, and one per replacement.',
        'With --agent, it also answers the route of that agent\'s creation, asked before the directory is created: route (claude or opencode), cause, and notice when the agent was set to run on the other harness but cannot. --harness is the caller\'s harness: claude asks opencode-dispatch.js route, opencode asks claude-dispatch.js route. --cwd is the project root whose agent files they read (default: the working directory).',
        'With --parent, the directory is created inside an existing report directory: a worker\'s helper directory, whose files count as the worker\'s activity for watch. --parent takes --agent only with --harness, the dispatcher\'s own harness, which then selects the route query and nothing else.',
        'With --plan-run-dir, bind the new directory to the named private Plan run for later cleanup. With --like, copy the run owner records of an existing report directory of the same run (Plan, Implement), so the run\'s own open and close recognize the new one. When that directory was retired by a dispose, its <dir>.retired copy is the source.',
      ],
      examples: [
        `${TR} open --note "open the green report directory" --harness claude --agent sai-3-green-worker --cwd /path/to/project`,
        `${TR} open --note "open the worker report directory" --harness claude`,
        `${TR} open --note "open the replacement report directory" --harness claude --like /path/to/sai-transfer-AbC123`,
        `${TR} open --note "open the helper directory" --parent /path/to/sai-transfer-AbC123 --harness claude --agent budget-explorer --cwd /path/to/project`,
      ],
      flags: { '--harness': HARNESS, '--note': NOTE, '--agent': ONCE, '--cwd': ONCE, '--plan-run-dir': ONCE, '--parent': ONCE, '--like': ONCE },
    },
    put: {
      usage: [`${TR} put [--note <text>] --dir <dir> --path <relative> [--exclusive] [--command <name>] [--input-file <path>]`],
      notes: [
        'The content comes from the input file, else from stdin. --path is the file the dispatcher named, relative to --dir. --exclusive writes once: an existing name fails and nothing is replaced. --note is display-only.',
        'A missing directory answers state "gone", exit 1, nothing written: the worker was disposed.',
        'With --command (a command of worker-report-validator.js), the draft is validated before it is written, its kind read from its content: event makes a progress report, status that command\'s terminal report.',
        'An invalid draft answers outcome "report-invalid" with the validator errors, exit 1, nothing written: correct the draft and run put again with the same --path.',
        'Without --command (a budget agent\'s result), the bytes are written as given. The names heartbeat, *.draft.*, and message-<n>.txt (with its .session sidecar) are reserved.',
      ],
      examples: [
        `${TR} put --note "save the worker report" --dir /path/to/report-dir --path implement-1.json --exclusive --command implement --input-file report.draft.json`,
        `${TR} put --note "save the helper result" --dir /path/to/helper-dir --path explorer-1.md --exclusive --input-file result.draft.md`,
      ],
      content: [{
        invocation: `${TR} put --note "save the worker report" --dir /path/to/report-dir --path implement-1.json --exclusive --command implement --input-file report.draft.json`,
        text: REPORT_EXAMPLE,
      }],
      flags: { '--note': NOTE, '--dir': ONCE, '--path': ONCE, '--exclusive': false, '--command': ONCE, '--input-file': ONCE },
      required: ['--dir', '--path'],
    },
    receive: {
      usage: [`${TR} receive [--note <text>] --dir <dir> --path <expected> --command <name>`],
      notes: [
        'Reads the file the coordinator named for the message (relative to --dir, or absolute inside it) once, reads its kind from its content, and validates it as worker-report-validator.js does (--command names the command of a terminal report).',
        'Answers ok, path, kind (terminal, progress, or null), outcome (accepted or report-invalid), and validation with the parsed payload of an accepted report (its ok, kind, and outcome are the top-level ones). A missing file is report-invalid. Exit 1 when the report is not usable.',
        'An accepted report whose serialized payload exceeds 8,000 characters answers with validation.payload holding only status, summary, event, question, and options, and validation.summarized listing each other field with its size and its read call (field). Read those fields with that call, never with receive again.',
        'An accepted completed report of spec, design, implement, or expert that carries no verification_receipts (missing or empty) also answers receipts: "absent". The key is absent otherwise; it marks the omission and never rejects the report.',
      ],
      examples: [`${TR} receive --note "receive the worker report" --dir /path/to/report-dir --path implement-1.json --command implement`],
      flags: { '--note': NOTE, '--dir': ONCE, '--path': ONCE, '--command': ONCE },
      required: ['--dir', '--path', '--command'],
    },
    field: {
      usage: [`${TR} field [--note <text>] --dir <dir> --path <expected> --command <name> --name <field> [--part <n>]`],
      notes: [
        'Reads one field of an accepted report: validates the report as receive does, then prints the field. A text field arrives as its characters, any other field as its JSON; the parts of a field above 8,000 characters concatenate to its text.',
        'Answers ok, path, field, encoding (text or json), size, part, parts, text, and next (the call of the following part, or null). Exit 1 when the report is not usable or has no such field.',
      ],
      examples: [`${TR} field --note "read the changed files" --dir /path/to/report-dir --path implement-1.json --command implement --name changed_files`],
      flags: { '--note': NOTE, '--dir': ONCE, '--path': ONCE, '--command': ONCE, '--name': ONCE, '--part': ONCE },
      required: ['--dir', '--path', '--command', '--name'],
    },
    watch: {
      usage: [`${TR} watch [--note <text>] --dir <dir> [--path <expected>] [--grace] [--window <duration>] [--poll <duration>]`],
      notes: [
        'Polls the worker\'s directory (nested helper directories included) every --poll (default 5s) and prints one JSON object when it ends. A duration is a whole number followed by ms, s, m, or h.',
        'Default: any file created or changed under the directory, a coordinator message file and its .session sidecar excepted, restarts the window (default 20m); ends with ended "timeout" (and quiet_for_ms) only after a whole window with no activity.',
        'With --grace (window default 5m): ends with ended "active" (and the path) at the first activity after its start, else with ended "timeout".',
        'With --path <expected> (the report file the coordinator named): once that file exists, the watch ends with ended "delivered" (and the path) after the file has stayed unchanged for 60s; from then on it never ends "active" or "timeout". Other activity still applies until the file exists.',
        'A directory that disappears ends it with ended "closed". A stopped watch prints nothing.',
      ],
      examples: [`${TR} watch --note "watch the worker" --dir /path/to/report-dir`, `${TR} watch --note "grace for the worker" --dir /path/to/report-dir --grace`, `${TR} watch --note "watch for the report" --dir /path/to/report-dir --path implement-1.json`],
      flags: { '--note': NOTE, '--dir': ONCE, '--path': ONCE, '--grace': false, '--window': ONCE, '--poll': ONCE },
      required: ['--dir'],
    },
    status: {
      usage: [`${TR} status [--note <text>] --dir <dir> [--since <time>] [--role <name>]`],
      notes: ['One-shot activity of a worker the caller waits on: the newest activity under its directory and its state (live or gone). --since is the time its message was sent (ISO 8601 or epoch milliseconds); line is the activity line to print.'],
      examples: [`${TR} status --note "show the worker activity" --dir /path/to/report-dir --role design`],
      flags: { '--note': NOTE, '--dir': ONCE, '--since': ONCE, '--role': ONCE },
      required: ['--dir'],
    },
    live: {
      usage: [`${TR} live [--note <text>] --dir <dir>`],
      notes: ['Answers state "gone" when the directory no longer exists (the worker was disposed) and "live" otherwise. Exit 0 for both.'],
      examples: [`${TR} live --note "check the worker is live" --dir /path/to/report-dir`],
      flags: { '--note': NOTE, '--dir': ONCE },
      required: ['--dir'],
    },
    hash: {
      usage: [`${TR} hash [--note <text>] --dir <dir> --path <path>`],
      notes: ['Prints the absolute path and sha256 of a file inside --dir (relative to it, or absolute inside it), such as a helper result that becomes a hashed shared artifact.'],
      examples: [`${TR} hash --note "hash the explorer result" --dir /path/to/helper-dir --path explorer-1.md`],
      flags: { '--note': NOTE, '--dir': ONCE, '--path': ONCE },
      required: ['--dir', '--path'],
    },
    verify: {
      usage: [`${TR} verify [--note <text>] --dir <dir> --path <absolute> --sha256 <hex>`],
      notes: ['For a hashed shared artifact: confirms the path lies inside --dir, is a regular file reached through no symbolic link, and matches the sha256.'],
      examples: [`${TR} verify --note "check a saved draft" --dir /path/to/transfer-dir --path /path/to/transfer-dir/proposal.md --sha256 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef`],
      flags: SHA256_FLAGS,
      required: ['--dir', '--path', '--sha256'],
    },
    materialize: {
      usage: [`${TR} materialize [--note <text>] --dir <dir> --path <absolute> --sha256 <hex> --destination <path> [--cwd <root>]`],
      examples: [`${TR} materialize --note "write the validated draft" --dir /path/to/transfer-dir --path /path/to/transfer-dir/proposal.md --sha256 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef --destination openspec/changes/my-change/proposal.md`],
      flags: { ...SHA256_FLAGS, '--destination': ONCE, '--cwd': ONCE },
      required: ['--dir', '--path', '--sha256', '--destination'],
    },
    close: {
      usage: [`${TR} close [--note <text>] --dir <dir>`],
      notes: ['Removes the directory and the <dir>.retired copy a dispose left of it. A directory already gone is not an error.'],
      examples: [`${TR} close --note "close the report directory" --dir /path/to/report-dir`],
      flags: { '--note': NOTE, '--dir': ONCE },
      required: ['--dir'],
    },
  },
};

// A usage answer keeps the `ok` and `error` keys of every transfer answer and adds the usage block.
function usageResponse(found) {
  const content = found.content && found.content.length ? { content: found.content } : {};
  return found.help
    ? { ok: true, command: found.subcommand, usage: found.usage, ...(found.notes.length ? { notes: found.notes } : {}), examples: found.examples, ...content }
    : { ok: false, command: null, error: found.cause, usage: found.usage, examples: found.examples, ...content };
}

const FLAGS = { '--harness': 'harness', '--dir': 'dir', '--path': 'path', '--sha256': 'sha256', '--destination': 'destination', '--cwd': 'cwd', '--input-file': 'inputFile', '--window': 'window', '--poll': 'poll', '--command': 'workerCommand', '--since': 'since', '--role': 'role', '--note': 'note', '--plan-run-dir': 'planRunDir', '--parent': 'parent', '--like': 'like', '--agent': 'agent', '--name': 'name', '--part': 'part' };
const SWITCHES = { '--exclusive': 'exclusive', '--grace': 'grace' };

function parseArgs(argv) {
  const opts = { command: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') return { help: true };
    if (SWITCHES[arg]) {
      opts[SWITCHES[arg]] = true;
      continue;
    }
    if (arg === '--note') {
      // The note is display-only, but a note that swallowed the next flag would hide a real usage error.
      if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) return { error: 'missing value for --note' };
      if (opts.note !== undefined) return { error: '--note accepts one value' };
      opts.note = argv[++i];
      continue;
    }
    if (FLAGS[arg]) {
      if (i + 1 >= argv.length) return { error: `missing value for ${arg}` };
      if (opts[FLAGS[arg]] !== undefined) return { error: `${arg} accepts one value` };
      opts[FLAGS[arg]] = argv[++i];
    } else if (arg.startsWith('--')) return { error: `unknown flag: ${arg}` };
    else if (opts.command === null) opts.command = arg;
    else return { error: `unexpected argument: ${arg}` };
  }
  return { opts };
}

function require_(opts, names) {
  for (const name of names) if (!opts[name]) throw new UsageError(`missing required flag --${name}`);
}

function readStdin() {
  try {
    return fs.readFileSync(0);
  } catch (error) {
    if (error.code === 'EAGAIN' || error.code === 'EOF') return Buffer.alloc(0);
    throw error;
  }
}

function execute(opts) {
  switch (opts.command) {
    case 'open':
      return openFor(opts.harness, { planRunDir: opts.planRunDir, parent: opts.parent, like: opts.like, agent: opts.agent, cwd: opts.cwd });
    case 'put':
      require_(opts, ['dir', 'path']);
      assertNotGone(opts.dir, fs);
      return put(opts.dir, opts.path, opts.inputFile ? readInputBytes(opts.inputFile) : readStdin(), { exclusive: opts.exclusive === true, command: opts.workerCommand || null });
    case 'receive':
      require_(opts, ['dir', 'path']);
      return receive(opts.dir, opts.path, { command: opts.workerCommand });
    case 'field':
      require_(opts, ['dir', 'path', 'name']);
      return field(opts.dir, opts.path, { command: opts.workerCommand, name: opts.name, part: opts.part === undefined ? 1 : opts.part });
    case 'status':
      require_(opts, ['dir']);
      return status(opts.dir, { since: parseInstant(opts.since), role: opts.role || null });
    case 'live':
      require_(opts, ['dir']);
      return live(opts.dir);
    case 'hash':
      require_(opts, ['dir', 'path']);
      return hash(opts.dir, opts.path);
    case 'verify': {
      require_(opts, ['dir', 'path', 'sha256']);
      const { path: verified, sha256 } = verify(opts.dir, { path: opts.path, sha256: opts.sha256 });
      return { path: verified, sha256 };
    }
    case 'materialize':
      require_(opts, ['dir', 'path', 'sha256', 'destination']);
      return materialize(opts.dir, { path: opts.path, sha256: opts.sha256 }, opts.destination, { cwd: opts.cwd || process.cwd() });
    case 'close':
      require_(opts, ['dir']);
      return close(opts.dir);
    default:
      throw new UsageError(opts.command ? `unknown sub-command: ${opts.command}` : 'missing sub-command');
  }
}

function main(argv) {
  const respond = (payload, code) => {
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    return code;
  };
  const found = usageKit.preflight(USAGE, argv);
  if (found) return respond(usageResponse(found), found.help ? 0 : 2);
  const parsed = parseArgs(argv);
  if (parsed.error) return respond({ ok: false, command: null, error: parsed.error }, 2);
  try {
    const result = execute(parsed.opts);
    return respond({ ok: true, command: parsed.opts.command, ...result }, result.ok === false ? 1 : 0);
  } catch (error) {
    if (error instanceof CheckError) {
      const detail = error instanceof LivenessError ? { state: error.state }
        : error instanceof ReportInvalidError ? { outcome: 'report-invalid', kind: error.kind, errors: error.errors } : {};
      return respond({ ok: false, command: parsed.opts.command, check: 'failed', ...detail, error: error.message }, 1);
    }
    return respond({ ok: false, command: parsed.opts.command, error: error.message }, 2);
  }
}

/** Run any sub-command; `watch` is the only one that waits. */
async function run(argv) {
  if (usageKit.preflight(USAGE, argv)) return main(argv);
  const parsed = parseArgs(argv);
  if (parsed.help || parsed.error || !parsed.opts || parsed.opts.command !== 'watch') return main(argv);
  const { opts } = parsed;
  const respond = (payload, code) => {
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    return code;
  };
  try {
    require_(opts, ['dir']);
    const grace = opts.grace === true;
    const result = await watch(opts.dir, {
      grace,
      reportPath: opts.path === undefined ? null : opts.path,
      windowMs: opts.window === undefined ? (grace ? GRACE_WINDOW_MS : DEFAULT_WINDOW_MS) : Math.max(1, parseDuration(opts.window, '--window')),
      pollMs: opts.poll === undefined ? DEFAULT_POLL_MS : Math.max(1, parseDuration(opts.poll, '--poll')),
    });
    return respond({ ok: true, command: 'watch', ...result }, 0);
  } catch (error) {
    if (error instanceof CheckError) return respond({ ok: false, command: 'watch', check: 'failed', error: error.message }, 1);
    return respond({ ok: false, command: 'watch', error: error.message }, 2);
  }
}

module.exports = { MARKER, HEARTBEAT, MESSAGE_FILE, RETIRED_SUFFIX, IMPLEMENT_OWNER, DEFAULT_WINDOW_MS, GRACE_WINDOW_MS, PAYLOAD_THRESHOLD, CheckError, UsageError, LivenessError, ReportInvalidError, assertPlanOwner, checkTransferDir, open, openFor, routeFor, put, verify, readReport, hash, resolveReferencePath, receive, field, status, live, watch, parseDuration, checkDestination, materialize, close, isGone, parseArgs, main, run, USAGE };

if (require.main === module) run(process.argv.slice(2)).then(code => { process.exitCode = code; });
