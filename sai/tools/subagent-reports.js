#!/usr/bin/env node

'use strict';

/**
 * subagent-reports — worker-to-coordinator transfer files outside the repository.
 *
 * A worker hands a large document to its coordinator as a reference
 * `{path, sha256, destination}` to a transfer file instead of a message body.
 * This CLI creates, writes, verifies, materializes, and removes those files.
 * Every transfer file lives in one private per-invocation directory under the
 * SAI temp root (`temp-root.js`), never inside the repository.
 *
 * Sub-commands (JSON on stdout, one object per call):
 *   open --harness <claude|opencode>
 *       Create one unique private directory (mode 0700 on POSIX) under the SAI
 *       temp root and return its absolute path as `dir`.
 *   put --dir <dir> --path <relative> [--exclusive] [--input-file <path>]   (content in the input file, else on stdin)
 *       Write the input file's bytes (else stdin) to `<relative>` inside `<dir>`; return {path, sha256} with
 *       the absolute path. Writing the same path again replaces the file, unless
 *       `--exclusive` is given: then the file is created with an exclusive-create open,
 *       an existing name fails (exit 1) and leaves the existing file and its sha256
 *       unchanged. The bytes are written to a `*.draft.put-*` name first and appear under
 *       the final name complete. Every worker report is saved with `--exclusive`; block export and
 *       backfill drafts keep the replacing default.
 *   verify --dir <dir> --path <absolute> --sha256 <hex>
 *       Confirm the path lies inside `<dir>`, is a regular file reached
 *       through no symbolic link, and matches the sha256.
 *   materialize --dir <dir> --path <absolute> --sha256 <hex> --destination <path> [--cwd <root>]
 *       Verify, then copy the verified bytes to the destination (resolved
 *       against --cwd, default cwd, and required to stay inside it), creating
 *       missing parent directories.
 *   accept --dir <dir> --path <path> --sha256 <hex> [--check]
 *       Record a reference the coordinator has dealt with in the ledger `.sai-accepted`
 *       inside `<dir>`, after verifying it like `verify`. A relative `--path` resolves
 *       against `<dir>` first; the containment and hash checks are unchanged, so a path
 *       that escapes `<dir>` is refused. Recording an already
 *       recorded reference changes nothing. Returns `already` (it was recorded
 *       before) and `recorded` (this call recorded it). With `--check` the call only
 *       looks the reference up in the ledger: it reads no report, records nothing,
 *       and answers `already`.
 *   watch --dir <dir> [--settle <duration>] [--max <duration>] [--poll <duration>]
 *         [--silent-after <minutes>] --input-file <paths> [--cwd <root>]
 *       Poll `<dir>` inside this process (every `--poll`, default 5s) until it holds
 *       a report that is not in the ledger and has been on disk for at least the
 *       settle delay (default 60s), then print those references (`reports`, each
 *       `{path, sha256}` with the hash computed here) in creation order and
 *       exit, or print an empty `reports` list at `--max` (default 30m). A
 *       duration is a whole number followed by ms, s, m, or h. Draft files
 *       (`*.draft.*`), the marker, and the ledger are never reports.
 *       The watch also ends with `ended: silent` (an empty `reports` list and
 *       `silent_for_ms`) when, for `--silent-after` (default 20; a bare number is
 *       minutes, units are accepted), no file of `<dir>` (the marker and the ledger
 *       aside) was created or changed and no file of the paths named by `--input-file`
 *       changed (`mtime`). `--input-file` is required, so a forgotten list fails at launch
 *       (exit 2, naming the flag) instead of producing a false `silent` end; `[]` is valid
 *       and leaves the report directory as the only activity source. The input file is
 *       JSON: an array of strings, or an object with a `paths` array, each path absolute
 *       or relative to `--cwd` (default cwd); a directory counts every file below it, up
 *       to ACTIVITY_WALK_LIMIT entries per listed path. A path that does not exist yet is
 *       never an error: it counts from the moment it appears. The window starts when the
 *       watch starts, so a path untouched before the watch is not silent at once. When
 *       the walk of a listed path stopped at the limit, the result carries `walk_limited`,
 *       the list of those paths, so a `silent` end that may have missed activity is visible.
 *   receive --dir <dir> --path <path> --sha256 <hex> --kind <terminal|progress> [--command <name>]
 *           [--paths-file <paths>] [--cwd <root>]
 *       Receive one worker report reference in one call: look it up in the ledger, validate a terminal
 *       report (`worker-report-validator.js`, the closed shape of `--command`) from the bytes read once, and
 *       record it in the ledger before the caller acts on it. Answers `already: true` for a reference
 *       already in the ledger, validating and recording nothing. A progress report is verified and recorded
 *       without validation (`sai-state emit --progress` validates it). An invalid report and a report whose
 *       claimed hash differs from its bytes are recorded too, so the watch never offers them again; a
 *       reference that names no file inside `<dir>` records nothing. The answer carries `outcome`
 *       (`duplicate`, `accepted`, `recorded`, `report-invalid`, `delivery-failed`), the validator's
 *       `validation` with the parsed `payload` of an accepted report, and `watch`, the command that watches
 *       `<dir>` (`--paths-file` and `--cwd` fill its two placeholders). Exit 1 when the report is not usable.
 *       `accept` stays for the budget agents, which have no validator.
 *   status --dir <dir> --input-file <paths> [--cwd <root>] [--since <time>] [--handle <id>] [--role <name>]
 *       One-shot activity query of a worker the caller waits on: the newest file created or changed in
 *       `<dir>` or below the writable paths of `--input-file` (the measure of `watch`), the reports of
 *       `<dir>` the ledger does not list, and the worker's state (`live`, `retired` for a recorded
 *       `--handle`, `gone` for a missing directory). `--since` is the time the message was sent (ISO 8601 or
 *       epoch milliseconds): older activity does not count. `line` is the activity line to print.
 *   retire-handle --dir <dir> --handle <id>
 *       Record a worker handle (the agent ID on Claude Code, the sessionID on opencode) as retired in the
 *       reserved file `.sai-retired` inside `<dir>`, beside the ledger. Recording a recorded handle changes
 *       nothing. Returns `already` and `recorded`. A coordinator runs it at every replacement and dispose of
 *       a worker that holds the directory.
 *   live --dir <dir> [--harness <claude|opencode>]
 *       Report whether the caller's run is still live: `state` is `gone` when the directory no longer exists,
 *       `retired` when the caller's own harness session (`harness-session.js`) is recorded as retired, and
 *       `live` otherwise, also when the session cannot be read. Exit 0 for every state.
 *   close --dir <dir>
 *       Remove only that transfer directory. A directory already gone is not
 *       an error.
 *
 * A transfer directory is recognized by its name (`sai-transfer-XXXXXX`), a
 * `.sai-transfer` marker file written by `open`, and (POSIX) ownership by the
 * current user, so `verify`, `materialize`, and `close` need no harness flag
 * and refuse any other directory.
 *
 * `put` refuses a write from a handle recorded as retired (exit 1, nothing written); when the caller's session
 * cannot be read, the check is skipped.
 *
 * Exit codes: 0 = success; 1 = check failure (missing, outside, symbolic
 * link, sha256 mismatch, invalid directory); 2 = usage error or IO failure,
 * including a missing Linux harness root (never created or repaired).
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { makeTempDir, removeInside, TempRootError } = require('./temp-root');
const { readInputBytes } = require('./input-reader');
const { agentSession, SESSION } = require('./harness-session');
const usageKit = require('./usage');

const MARKER = '.sai-transfer';
const LEDGER = '.sai-accepted';
const RETIRED = '.sai-retired';
const PLAN_OWNER = '.sai-plan-owner';
const IMPLEMENT_OWNER = '.sai-implement-owner';
const RESERVED = [MARKER, LEDGER, RETIRED, PLAN_OWNER, IMPLEMENT_OWNER];
const DEFAULT_SETTLE_MS = 60 * 1000;
const DEFAULT_MAX_MS = 30 * 60 * 1000;
const DEFAULT_POLL_MS = 5 * 1000;
const DEFAULT_SILENT_MS = 20 * 60 * 1000;
const ACTIVITY_WALK_LIMIT = 5000;
const ACTIVITY_SKIPPED_DIRS = new Set(['.git', 'node_modules']);
const DIR_PREFIX = 'sai-transfer-';
const DIR_NAME = /^sai-transfer-[A-Za-z0-9]{6}$/;
const SHA256 = /^[0-9a-f]{64}$/;

/** A failed check on transfer content or location (exit 1). */
class CheckError extends Error {}
/** A usage error or IO failure (exit 2). */
class UsageError extends Error {}
/** A refusal because the caller's run is over: `state` is `retired` or `gone`, as `live` answers (exit 1). */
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

/**
 * Validate that `dir` is a transfer directory created by `open` and return its
 * resolved absolute path.
 */
function checkTransferDir(dir, { io = fs, uid = process.getuid?.() } = {}) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) throw new CheckError('Transfer directory must be an absolute path');
  const resolved = path.resolve(dir);
  if (!DIR_NAME.test(path.basename(resolved))) throw new CheckError('Not a transfer directory: unexpected name');
  const stat = lstatOrNull(resolved, io);
  if (!stat || !stat.isDirectory() || stat.isSymbolicLink()) throw new CheckError('Transfer directory must be an existing directory that is not a symbolic link');
  if (Number.isInteger(uid) && stat.uid !== uid) throw new CheckError('Transfer directory is not owned by the current user');
  const marker = lstatOrNull(path.join(resolved, MARKER), io);
  if (!marker || !marker.isFile()) throw new CheckError('Not a transfer directory: marker file missing');
  return resolved;
}

/** Create one unique private transfer directory under the SAI temp root. */
function open(harness, options = {}) {
  const { io = fs, planRunDir } = options;
  let dir;
  try {
    dir = makeTempDir(harness, DIR_PREFIX, options);
  } catch (error) {
    throw error instanceof TempRootError ? new UsageError(error.message) : error;
  }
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
    try { removeInside(harness, dir, options); } catch (cleanupError) {
      error.message += `; could not remove ${dir}: ${cleanupError.message}`;
    }
    throw error;
  }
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

/** Normalize a worker-supplied relative path; reject anything that escapes. */
function relativeSegments(value) {
  if (typeof value !== 'string' || value === '' || path.isAbsolute(value) || /[\\:\0]/.test(value)) {
    throw new UsageError('put requires --path as a relative path with forward slashes');
  }
  const segments = value.split('/');
  if (segments.some(segment => segment === '' || segment === '.' || segment === '..')) {
    throw new UsageError('put --path must not contain empty, "." or ".." segments');
  }
  if (RESERVED.includes(segments[0])) throw new UsageError(`put --path must not use the reserved name ${segments[0]}`);
  return segments;
}

/**
 * Write bytes to a relative path inside the transfer directory. With `exclusive`
 * the bytes are written to a private `*.draft.put-*` name beside the target and then
 * hard-linked to it, so a scan never reads a partial report and an existing name (a
 * file, a symbolic link, anything) fails atomically and nothing is replaced.
 * The liveness refusal comes first (`gone`, then `retired`), so a worker whose run is over never gets errors to fix.
 * A target named `progress-*` is then validated as a progress report; with `command`, any other target is validated as
 * that command's terminal report. An invalid draft writes nothing. Without `command`, other targets are written as given.
 */
function put(dir, relative, bytes, { io = fs, exclusive = false, session = null, command = null } = {}) {
  if (typeof dir === 'string' && path.isAbsolute(dir) && !lstatOrNull(path.resolve(dir), io)) {
    throw new LivenessError('gone', 'The report directory no longer exists: the run is over, so put writes nothing');
  }
  const root = checkTransferDir(dir, { io });
  if (session && readRetired(root, { io }).has(session)) throw new LivenessError('retired', 'The calling worker is retired: its coordinator replaced or ended it, so put writes nothing');
  const segments = relativeSegments(relative);
  const kind = segments[segments.length - 1].startsWith('progress-') ? 'progress' : command ? 'terminal' : null;
  if (kind) {
    // Loaded here, never at the top: the validator loads this module back to verify a report.
    const validator = require('./worker-report-validator');
    if (kind === 'terminal' && !Object.hasOwn(validator.COMMAND_OUTCOMES, command)) {
      throw new UsageError(`put --command must be one of: ${Object.keys(validator.COMMAND_OUTCOMES).join(', ')}`);
    }
    const verdict = validator.validateBytes(bytes, kind, { command: kind === 'terminal' ? command : undefined, source: 'the draft' });
    if (!verdict.ok) throw new ReportInvalidError(kind, verdict.errors);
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

const referenceKey = (target, sha256) => `${path.resolve(target)}\n${sha256}`;

/** The references recorded in the ledger of a transfer directory, as a set of keys. */
function readLedger(root, { io = fs } = {}) {
  let text;
  try {
    text = io.readFileSync(path.join(root, LEDGER), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return new Set();
    throw error;
  }
  const keys = new Set();
  for (const line of text.split('\n')) {
    if (line === '') continue;
    try {
      const entry = JSON.parse(line);
      if (typeof entry.path === 'string' && typeof entry.sha256 === 'string') keys.add(referenceKey(entry.path, entry.sha256));
    } catch (error) { /* a torn line is not a reference */ }
  }
  return keys;
}

/**
 * Record a reference in the ledger of the transfer directory. The reference is verified first
 * (inside the directory, a regular file, matching sha256). With `check` nothing is read or
 * recorded: the call answers whether the reference is already in the ledger.
 */
function accept(dir, reference, { io = fs, check = false } = {}) {
  const root = checkTransferDir(dir, { io });
  const { sha256 } = reference;
  const target = resolveReferencePath(root, reference.path);
  if (check) {
    if (typeof target !== 'string' || !path.isAbsolute(target)) throw new CheckError('Reference path must be an absolute path');
    if (typeof sha256 !== 'string' || !SHA256.test(sha256)) throw new CheckError('Reference sha256 must be 64 lowercase hex characters');
    return { path: path.resolve(target), sha256, already: readLedger(root, { io }).has(referenceKey(target, sha256)), recorded: false };
  }
  const verified = verify(dir, { path: target, sha256 }, { io });
  const recorded = recordReference(root, verified.path, sha256, { io });
  return { path: verified.path, sha256, already: !recorded, recorded };
}

/** Append one reference to the ledger unless it is there already; whether this call recorded it. */
function recordReference(root, target, sha256, { io = fs } = {}) {
  if (readLedger(root, { io }).has(referenceKey(target, sha256))) return false;
  io.appendFileSync(path.join(root, LEDGER), `${JSON.stringify({ path: path.resolve(target), sha256 })}\n`, { mode: 0o600 });
  return true;
}

/**
 * The sha256 of the file a reference names when it is a readable regular file inside the directory reached through
 * no symbolic link and not a reserved name, else `null`. It serves a report whose claimed hash differs from its bytes:
 * only a reference to a file that exists is recorded, under its claimed hash.
 */
function storedHash(root, target, { io = fs } = {}) {
  const resolved = path.resolve(target);
  if (!within(root, resolved) || RESERVED.includes(path.relative(root, resolved).split(path.sep)[0])) return null;
  let current = root;
  for (const segment of path.relative(root, resolved).split(path.sep)) {
    current = path.join(current, segment);
    const stat = lstatOrNull(current, io);
    if (!stat || stat.isSymbolicLink()) return null;
  }
  try {
    if (!io.lstatSync(resolved).isFile()) return null;
    return sha256Of(io.readFileSync(resolved));
  } catch (error) {
    return null;
  }
}

/** The command that watches one report directory; the two values only the coordinator knows stay placeholders until it names them. */
function watchCommand(root, { pathsFile = null, cwd = null } = {}) {
  const tool = __filename.replace(/\\/g, '/');
  return `node "${tool}" watch --dir "${root}" --input-file ${pathsFile ? `"${pathsFile}"` : '<paths-file>'} --cwd ${cwd ? `"${cwd}"` : '<project-root>'}`;
}

/**
 * Receive one worker report reference in one call: the duplicate check, the validation of a terminal report, and the
 * ledger record. A reference already in the ledger answers `already` and changes nothing. Otherwise a terminal report is
 * verified and validated once (`worker-report-validator.js` `validateFile`, the closed shape of `command`), and a progress
 * report is verified and recorded without validation, because `sai-state emit --progress` validates it. The record comes
 * before the caller acts on the report, for every verdict that reached the file: an accepted report, an invalid one
 * (returned to its author, so the watch never offers it again), and a report whose claimed hash differs from its bytes,
 * recorded under the claimed hash only, so a later reference to the bytes on disk is still validated.
 * A reference that names no file inside the directory records nothing, since a later correct delivery must not read as a
 * duplicate. The answer carries `ok` (false when the report is not usable), `outcome` (`duplicate`, `accepted`, `recorded`
 * for a progress report, `report-invalid`, or `delivery-failed`), the validator's `validation` verdict with the parsed
 * `payload` of an accepted report, and the `watch` command of the directory.
 */
function receive(dir, reference, { kind, command, pathsFile = null, cwd = null, io = fs } = {}) {
  const root = checkTransferDir(dir, { io });
  if (kind !== 'terminal' && kind !== 'progress') throw new UsageError('receive requires --kind terminal or progress');
  if (kind === 'terminal' && !command) throw new UsageError('receive --kind terminal requires --command <name>');
  // Loaded here, never at the top: the validator loads this module back to verify a report.
  const validator = require('./worker-report-validator');
  if (kind === 'terminal' && !Object.hasOwn(validator.COMMAND_OUTCOMES, command)) {
    throw new UsageError(`receive --command must be one of: ${Object.keys(validator.COMMAND_OUTCOMES).join(', ')}`);
  }
  const { sha256 } = reference;
  const target = resolveReferencePath(root, reference.path);
  if (typeof target !== 'string' || !path.isAbsolute(target)) throw new CheckError('Reference path must be an absolute path');
  if (typeof sha256 !== 'string' || !SHA256.test(sha256)) throw new CheckError('Reference sha256 must be 64 lowercase hex characters');
  const resolved = path.resolve(target);
  const base = { path: resolved, sha256, kind, watch: watchCommand(root, { pathsFile, cwd }) };
  if (readLedger(root, { io }).has(referenceKey(resolved, sha256))) {
    return { ok: true, ...base, already: true, recorded: false, outcome: 'duplicate', validation: null };
  }
  let verdict;
  if (kind === 'terminal') {
    verdict = validator.validateFile(root, { path: resolved, sha256 }, 'terminal', { command, io });
  } else {
    try {
      verify(root, { path: resolved, sha256 }, { io });
      verdict = { ok: true, outcome: 'recorded', errors: [] };
    } catch (error) {
      if (!(error instanceof CheckError)) throw error;
      verdict = { ok: false, outcome: 'delivery-failed', errors: [error.message] };
    }
  }
  let recorded = false;
  if (verdict.outcome === 'delivery-failed') {
    // Only the claimed hash: the bytes on disk stay unrecorded, so a later reference to them is validated, never a duplicate.
    if (storedHash(root, resolved, { io }) !== null) recorded = recordReference(root, resolved, sha256, { io });
  } else {
    recorded = recordReference(root, resolved, sha256, { io });
  }
  return { ok: verdict.ok, ...base, already: false, recorded, outcome: verdict.outcome, validation: kind === 'terminal' ? verdict : null, ...(kind === 'progress' && !verdict.ok ? { errors: verdict.errors } : {}) };
}

/** The handles recorded as retired in a transfer directory. */
function readRetired(root, { io = fs } = {}) {
  let text;
  try {
    text = io.readFileSync(path.join(root, RETIRED), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return new Set();
    throw error;
  }
  return new Set(text.split('\n').filter(line => line !== ''));
}

/** Record a worker handle as retired. The handle is the id its coordinator captured when it created the worker. */
function retireHandle(dir, handle, { io = fs } = {}) {
  const root = checkTransferDir(dir, { io });
  if (typeof handle !== 'string' || !SESSION.test(handle)) throw new UsageError('retire-handle requires --handle as the agent ID or sessionID of the worker');
  const already = readRetired(root, { io }).has(handle);
  if (!already) io.appendFileSync(path.join(root, RETIRED), `${handle}\n`, { mode: 0o600 });
  return { handle, already, recorded: !already };
}

/**
 * Whether the caller's run is live: `gone` when the transfer directory does not exist (or is no longer one), `retired`
 * when the caller's own session is recorded as retired, `live` otherwise (an unreadable session is never refused).
 */
function live(dir, { io = fs, session = null } = {}) {
  let root;
  try {
    root = checkTransferDir(dir, { io });
  } catch (error) {
    if (error instanceof CheckError && typeof dir === 'string' && path.isAbsolute(dir) && !lstatOrNull(path.resolve(dir), io)) return { state: 'gone' };
    throw error;
  }
  return { state: session && readRetired(root, { io }).has(session) ? 'retired' : 'live' };
}

/** The harness this tool serves: `--harness` first, else the install root it runs from; `null` when neither names one. */
function callerHarness(flag) {
  if (flag !== undefined) return flag;
  try {
    const { harnessFromInstalledPath } = require('./temp-root');
    return harnessFromInstalledPath(__filename);
  } catch (error) {
    return null;
  }
}

/** The caller's own harness session, or `null` when it cannot be read. */
const callerSession = (flag, env = process.env) => agentSession(callerHarness(flag), env);

/** Parse a duration written as a whole number and a unit (ms, s, m, h); a bare 0 is 0 ms. */
function parseDuration(value, flag) {
  const match = /^(\d+)(ms|s|m|h)?$/.exec(String(value));
  if (!match || (match[2] === undefined && match[1] !== '0')) throw new UsageError(`${flag} must be a whole number followed by ms, s, m, or h`);
  const unit = { ms: 1, s: 1000, m: 60 * 1000, h: 60 * 60 * 1000 }[match[2] || 'ms'];
  return Number(match[1]) * unit;
}

/**
 * Parse the silence window: a whole number of minutes (a bare number), or a whole number followed by
 * ms, s, m, or h. It must be positive.
 */
function parseSilentAfter(value, flag = '--silent-after') {
  const match = /^(\d+)(ms|s|m|h)?$/.exec(String(value));
  const milliseconds = match ? Number(match[1]) * { ms: 1, s: 1000, m: 60 * 1000, h: 60 * 60 * 1000 }[match[2] || 'm'] : 0;
  if (!match || milliseconds <= 0) throw new UsageError(`${flag} must be a positive whole number of minutes, or a whole number followed by ms, s, m, or h`);
  return milliseconds;
}

/**
 * Read the writable paths of a worker's brief from the bytes of a watch input file: a JSON array of
 * strings, or an object with a `paths` array. Relative paths resolve against `cwd`.
 */
function parseWritablePaths(bytes, cwd = process.cwd()) {
  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(bytes).toString('utf8'));
  } catch (error) {
    throw new UsageError('watch --input-file must hold JSON: an array of paths, or an object with a paths array');
  }
  const list = Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' && Array.isArray(parsed.paths) ? parsed.paths : null;
  if (!list || list.some(entry => typeof entry !== 'string' || entry === '' || entry.includes('\0'))) {
    throw new UsageError('watch --input-file must hold JSON: an array of paths, or an object with a paths array');
  }
  return list.map(entry => path.resolve(cwd, entry));
}

/** Regular files of the directory (any depth) that can be reports, in creation order. */
function candidateReports(root, io) {
  const found = [];
  const walk = current => {
    for (const entry of io.readdirSync(current, { withFileTypes: true })) {
      const target = path.join(current, entry.name);
      if (current === root && RESERVED.includes(entry.name)) continue;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) walk(target);
      else if (entry.isFile() && !entry.name.includes('.draft.')) {
        const stat = lstatOrNull(target, io);
        if (stat && stat.isFile()) found.push({ target, name: path.relative(root, target), created: stat.birthtimeMs > 0 ? stat.birthtimeMs : stat.mtimeMs, modified: stat.mtimeMs });
      }
    }
  };
  walk(root);
  return found.sort((a, b) => a.created - b.created || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** The references of the reports that are not in the ledger and have been on disk for the settle delay. */
function undelivered(root, settleMs, io, at) {
  const ledger = readLedger(root, { io });
  const references = [];
  for (const candidate of candidateReports(root, io)) {
    if (at - candidate.modified < settleMs) continue;
    let bytes;
    try {
      bytes = io.readFileSync(candidate.target);
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    const sha256 = sha256Of(bytes);
    if (!ledger.has(referenceKey(candidate.target, sha256))) references.push({ path: candidate.target, sha256 });
  }
  return references;
}

const defaultSleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

/**
 * The newest modification time (ms) of a regular file below `start` (0 when none), and whether the
 * walk stopped at ACTIVITY_WALK_LIMIT (`limited`); a path that is gone is skipped.
 */
function newestMtime(start, io, { top = null } = {}) {
  let newest = 0;
  let newestPath = null;
  let visited = 0;
  let limited = false;
  const walk = current => {
    if (visited++ >= ACTIVITY_WALK_LIMIT) {
      limited = true;
      return;
    }
    const stat = lstatOrNull(current, io);
    if (!stat || stat.isSymbolicLink()) return;
    if (stat.isFile()) {
      if (stat.mtimeMs >= newest) { newest = stat.mtimeMs; newestPath = current; }
      return;
    }
    if (!stat.isDirectory()) return;
    if (current !== top && stat.mtimeMs > newest) { newest = stat.mtimeMs; newestPath = current; }
    let entries;
    try {
      entries = io.readdirSync(current, { withFileTypes: true });
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return;
      throw error;
    }
    for (const entry of entries) {
      if (current === top && RESERVED.includes(entry.name)) continue;
      if (ACTIVITY_SKIPPED_DIRS.has(entry.name)) continue;
      walk(path.join(current, entry.name));
    }
  };
  walk(start);
  return { newest, limited, path: newestPath };
}

/**
 * The newest sign of life of a worker: a file created or changed in the report directory (a draft
 * included, the marker and the ledger aside), or a file changed below one of the writable paths. The
 * writable paths whose walk stopped at ACTIVITY_WALK_LIMIT come back as `limited`, so a `silent` end that
 * may have missed activity can be named.
 */
function latestActivity(root, writablePaths, io) {
  const own = newestMtime(root, io, { top: root });
  let { newest, path: newestPath } = own;
  const limited = [];
  for (const target of writablePaths) {
    const walked = newestMtime(target, io);
    if (walked.newest > newest) { newest = walked.newest; newestPath = walked.path; }
    if (walked.limited) limited.push(target);
  }
  return { newest, limited, path: newestPath };
}

/**
 * Wait until the directory holds an undelivered report, the worker has been silent for `silentMs`,
 * or `maxMs` has passed. The process owns the polling, so the caller spends no model turn while
 * nothing happens. A directory that disappears ends the watch with an empty list. Silence is measured
 * from the later of the watch start and the newest activity (`latestActivity`). A `silent` or `max` result
 * carries `walk_limited`, the writable paths whose walk stopped at ACTIVITY_WALK_LIMIT, when there are any.
 */
async function watch(dir, { settleMs = DEFAULT_SETTLE_MS, maxMs = DEFAULT_MAX_MS, pollMs = DEFAULT_POLL_MS, silentMs = DEFAULT_SILENT_MS, writablePaths = [], io = fs, now = Date.now, sleep = defaultSleep } = {}) {
  const root = checkTransferDir(dir, { io });
  const started = now();
  const deadline = started + maxMs;
  for (;;) {
    let reports;
    let activity = { newest: 0, limited: [], path: null };
    try {
      reports = undelivered(root, settleMs, io, now());
      if (reports.length === 0) activity = latestActivity(root, writablePaths, io);
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return { reports: [], ended: 'closed' };
      throw error;
    }
    if (reports.length > 0) return { reports, ended: 'found' };
    const limited = activity.limited.length > 0 ? { walk_limited: activity.limited } : {};
    const current = now();
    const silentFor = current - Math.max(started, activity.newest);
    if (silentFor >= silentMs) return { reports: [], ended: 'silent', silent_for_ms: silentFor, ...limited };
    const remaining = deadline - current;
    if (remaining <= 0) return { reports: [], ended: 'max', ...limited };
    await sleep(Math.min(pollMs, remaining, silentMs - silentFor));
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
 * One-shot answer to "is the worker I wait on still working?": the newest sign of life of its report directory and its
 * writable paths (`latestActivity`, the measure `watch` uses), the reports saved there that the ledger does not list, and
 * the worker's state. `since` is the time the coordinator sent the worker its message: activity older than it does not
 * count, so a worker with no activity since the send reports `active: false`. `handle` is the worker's handle: a handle
 * recorded as retired reports `retired`; a directory that no longer exists reports `gone`. `line` is the activity line the
 * coordinator prints (without the public-chat marker); `role` names the worker in it.
 */
function status(dir, { writablePaths = [], since = null, handle = null, role = null, cwd = process.cwd(), io = fs, now = Date.now } = {}) {
  const who = role ? `${role} worker` : 'worker';
  let root;
  try {
    root = checkTransferDir(dir, { io });
  } catch (error) {
    if (error instanceof CheckError && typeof dir === 'string' && path.isAbsolute(dir) && !lstatOrNull(path.resolve(dir), io)) {
      return { dir: path.resolve(dir), state: 'gone', active: false, last_activity: null, unledgered: [], line: `${who}: its report directory no longer exists, so the run has ended` };
    }
    throw error;
  }
  const at = now();
  const state = handle && readRetired(root, { io }).has(handle) ? 'retired' : 'live';
  const activity = latestActivity(root, writablePaths, io);
  const unledgered = undelivered(root, 0, io, at);
  const last = activity.newest > 0 ? { at: new Date(activity.newest).toISOString(), path: activity.path, age_ms: Math.max(0, Math.round(at - activity.newest)) } : null;
  const active = last !== null && (since === null || activity.newest >= since);
  const shown = last === null ? null : path.relative(cwd, last.path).startsWith('..') ? last.path : path.relative(cwd, last.path) || last.path;
  let line;
  if (state === 'retired') line = `${who}: retired, its coordinator replaced or ended it`;
  else if (unledgered.length > 0) line = `${who}: ${unledgered.length} saved report${unledgered.length === 1 ? '' : 's'} not yet received, receive ${unledgered.length === 1 ? 'it' : 'them'} now`;
  else if (active) line = `${who}: active, last activity ${formatAge(last.age_ms)} ago in ${shown}`;
  else if (since !== null) line = `${who}: no activity since its message was sent at ${new Date(since).toISOString()}`;
  else line = `${who}: no activity recorded yet`;
  return {
    dir: root, state, active, since: since === null ? null : new Date(since).toISOString(), last_activity: last,
    unledgered, ...(activity.limited.length > 0 ? { walk_limited: activity.limited } : {}), line,
  };
}

/** Copy verified bytes to a destination inside `cwd`. */
function materialize(dir, reference, destination, { io = fs, cwd = process.cwd() } = {}) {
  const verified = verify(dir, reference, { io });
  if (typeof destination !== 'string' || destination === '' || destination.includes('\0')) throw new UsageError('materialize requires --destination');
  const base = io.realpathSync(path.resolve(cwd));
  const target = path.resolve(base, destination);
  if (!within(base, target)) throw new CheckError('Destination lies outside the project root');
  let ancestor = path.dirname(target);
  while (!lstatOrNull(ancestor, io)) ancestor = path.dirname(ancestor);
  const real = io.realpathSync(ancestor);
  if (real !== base && !within(base, real)) throw new CheckError('Destination passes through a path outside the project root');
  const existing = lstatOrNull(target, io);
  if (existing && (!existing.isFile() || existing.isSymbolicLink())) throw new CheckError('Destination exists and is not a regular file');
  io.mkdirSync(path.dirname(target), { recursive: true });
  io.writeFileSync(target, verified.bytes);
  return { destination: target, sha256: verified.sha256 };
}

/** Remove only the transfer directory. */
function close(dir, { io = fs } = {}) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) throw new CheckError('Transfer directory must be an absolute path');
  const resolved = path.resolve(dir);
  if (DIR_NAME.test(path.basename(resolved)) && !lstatOrNull(resolved, io)) return { dir: resolved, removed: false };
  const root = checkTransferDir(resolved, { io });
  io.rmSync(root, { recursive: true, force: true });
  return { dir: root, removed: true };
}

const TR = 'node sai/tools/subagent-reports.js';
const ONCE = { once: true };
const NOTE = { once: true };
const HARNESS = { values: ['claude', 'opencode'], once: true };
const SHA256_FLAGS = { '--dir': ONCE, '--path': ONCE, '--sha256': ONCE, '--note': NOTE };

const USAGE = {
  subcommands: {
    open: {
      usage: [`${TR} open [--note <text>] --harness <claude|opencode> [--plan-run-dir <dir>]`],
      notes: ['With --plan-run-dir, bind the new transfer to the named private Plan run for later cleanup.'],
      examples: [`${TR} open --note "open the report directory" --harness claude`],
      flags: { '--harness': HARNESS, '--note': NOTE, '--plan-run-dir': ONCE },
      required: ['--harness'],
    },
    put: {
      usage: [`${TR} put [--note <text>] --dir <dir> --path <relative> [--exclusive] [--command <name>] [--input-file <path>] [--harness <claude|opencode>]`],
      notes: [
        'The content comes from the input file, else from stdin. --exclusive refuses an existing name. --note is display-only.',
        'Liveness comes first: a missing directory answers state "gone" and a retired caller answers state "retired", exit 1, nothing written.',
        'With --command (a command of worker-report-validator.js), the draft is validated as that command\'s terminal report before it is written. A target named progress-* is always validated as a progress report, and --command is then ignored.',
        'An invalid draft answers outcome "report-invalid" with the validator errors, exit 1, nothing written: correct the draft and run put again with the same --path.',
        'Without --command, any target not named progress-* is written as given.',
      ],
      examples: [
        `${TR} put --note "save the worker report" --dir /path/to/report-dir --path report.json --exclusive --command implement --input-file report.draft.json`,
        `${TR} put --note "save a progress report" --dir /path/to/report-dir --path progress-1.json --exclusive --input-file progress.draft.json`,
      ],
      content: [{
        invocation: `${TR} put --note "save the worker report" --dir /path/to/report-dir --path report.json --exclusive --command implement --input-file report.draft.json`,
        text: JSON.stringify({ status: 'completed', summary: 'The greeting banner is implemented.', changed_files: ['src/banner.js'], test_command: 'node --test test/banner.test.js', notes: 'None.' }, null, 2),
      }],
      flags: { '--note': NOTE, '--dir': ONCE, '--path': ONCE, '--exclusive': false, '--command': ONCE, '--input-file': ONCE, '--harness': HARNESS },
      required: ['--dir', '--path'],
    },
    verify: {
      usage: [`${TR} verify [--note <text>] --dir <dir> --path <absolute> --sha256 <hex>`],
      examples: [`${TR} verify --note "check a saved report" --dir /path/to/report-dir --path /path/to/report-dir/report.json --sha256 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef`],
      flags: SHA256_FLAGS,
      required: ['--dir', '--path', '--sha256'],
    },
    materialize: {
      usage: [`${TR} materialize [--note <text>] --dir <dir> --path <absolute> --sha256 <hex> --destination <path> [--cwd <root>]`],
      examples: [`${TR} materialize --note "write the validated draft" --dir /path/to/transfer-dir --path /path/to/transfer-dir/proposal.md --sha256 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef --destination openspec/changes/my-change/proposal.md`],
      flags: { ...SHA256_FLAGS, '--destination': ONCE, '--cwd': ONCE },
      required: ['--dir', '--path', '--sha256', '--destination'],
    },
    accept: {
      usage: [`${TR} accept [--note <text>] --dir <dir> --path <path> --sha256 <hex> [--check]`],
      notes: ['A relative --path resolves against --dir.'],
      examples: [`${TR} accept --note "accept the helper report" --check --dir /path/to/report-dir --path report.json --sha256 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef`],
      flags: { ...SHA256_FLAGS, '--check': false },
      required: ['--dir', '--path', '--sha256'],
    },
    receive: {
      usage: [`${TR} receive [--note <text>] --dir <dir> --path <path> --sha256 <hex> --kind <terminal|progress> [--command <name>] [--paths-file <paths>] [--cwd <root>]`],
      notes: [
        'Checks the ledger, validates a terminal report, and records the reference in one call. --command is required for --kind terminal and names a command of worker-report-validator.js.',
        'A relative --path resolves against --dir. The answer names the watch command of --dir; --paths-file and --cwd fill its placeholders.',
        'Exit 1 when the report is invalid or its delivery failed.',
      ],
      examples: [`${TR} receive --note "receive the worker report" --dir /path/to/report-dir --path report.json --sha256 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef --kind terminal --command implement`],
      flags: { ...SHA256_FLAGS, '--kind': { values: ['terminal', 'progress'], once: true }, '--command': ONCE, '--paths-file': ONCE, '--cwd': ONCE },
      required: ['--dir', '--path', '--sha256', '--kind'],
    },
    status: {
      usage: [`${TR} status [--note <text>] --dir <dir> --input-file <paths> [--cwd <root>] [--since <time>] [--handle <id>] [--role <name>]`],
      notes: [
        '--input-file is required, as for watch: a JSON array of the paths the worker may write ([] is valid).',
        '--since is the time the worker was sent its message (ISO 8601 or epoch milliseconds); `line` is the activity line to print.',
      ],
      examples: [`${TR} status --note "show the worker activity" --dir /path/to/report-dir --input-file writable-paths.json --cwd /path/to/project --role design`],
      content: [{ invocation: `${TR} status --note "show the worker activity" --dir /path/to/report-dir --input-file writable-paths.json --cwd /path/to/project --role design`, text: JSON.stringify(['src/banner.js'], null, 2) }],
      flags: { '--note': NOTE, '--dir': ONCE, '--input-file': ONCE, '--cwd': ONCE, '--since': ONCE, '--handle': ONCE, '--role': ONCE },
      required: ['--dir', '--input-file'],
    },
    watch: {
      usage: [`${TR} watch [--note <text>] --dir <dir> --input-file <paths> [--settle <duration>] [--max <duration>] [--poll <duration>] [--silent-after <minutes>] [--cwd <root>]`],
      notes: ['--input-file is required: a JSON array of the paths the worker may write ([] is valid).'],
      examples: [`${TR} watch --note "watch for undelivered reports" --dir /path/to/report-dir --input-file writable-paths.json --cwd /path/to/project`],
      content: [{ invocation: `${TR} watch --note "watch for undelivered reports" --dir /path/to/report-dir --input-file writable-paths.json --cwd /path/to/project`, text: JSON.stringify(['src/banner.js'], null, 2) }],
      flags: { '--note': NOTE, '--dir': ONCE, '--input-file': ONCE, '--settle': ONCE, '--max': ONCE, '--poll': ONCE, '--silent-after': ONCE, '--cwd': ONCE },
      required: ['--dir', '--input-file'],
    },
    'retire-handle': {
      usage: [`${TR} retire-handle [--note <text>] --dir <dir> --handle <id>`],
      examples: [`${TR} retire-handle --note "retire the worker handle" --dir /path/to/report-dir --handle agent-0123456789`],
      flags: { '--note': NOTE, '--dir': ONCE, '--handle': ONCE },
      required: ['--dir', '--handle'],
    },
    live: {
      usage: [`${TR} live [--note <text>] --dir <dir> [--harness <claude|opencode>]`],
      examples: [`${TR} live --note "check the worker is live" --dir /path/to/report-dir`],
      flags: { '--note': NOTE, '--dir': ONCE, '--harness': HARNESS },
      required: ['--dir'],
    },
    close: {
      usage: [`${TR} close [--note <text>] --dir <dir>`],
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

const FLAGS = { '--harness': 'harness', '--dir': 'dir', '--path': 'path', '--sha256': 'sha256', '--destination': 'destination', '--cwd': 'cwd', '--input-file': 'inputFile', '--handle': 'handle', '--settle': 'settle', '--max': 'max', '--poll': 'poll', '--silent-after': 'silentAfter', '--kind': 'kind', '--command': 'workerCommand', '--paths-file': 'pathsFile', '--since': 'since', '--role': 'role', '--note': 'note', '--plan-run-dir': 'planRunDir' };

function parseArgs(argv) {
  const opts = { command: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') return { help: true };
    if (arg === '--exclusive') {
      opts.exclusive = true;
      continue;
    }
    if (arg === '--check') {
      opts.check = true;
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
      require_(opts, ['harness']);
      return open(opts.harness, { planRunDir: opts.planRunDir });
    case 'put':
      require_(opts, ['dir', 'path']);
      return put(opts.dir, opts.path, opts.inputFile ? readInputBytes(opts.inputFile) : readStdin(), { exclusive: opts.exclusive === true, session: callerSession(opts.harness), command: opts.workerCommand || null });
    case 'verify': {
      require_(opts, ['dir', 'path', 'sha256']);
      const { path: verified, sha256 } = verify(opts.dir, { path: opts.path, sha256: opts.sha256 });
      return { path: verified, sha256 };
    }
    case 'materialize':
      require_(opts, ['dir', 'path', 'sha256', 'destination']);
      return materialize(opts.dir, { path: opts.path, sha256: opts.sha256 }, opts.destination, { cwd: opts.cwd || process.cwd() });
    case 'accept':
      require_(opts, ['dir', 'path', 'sha256']);
      return accept(opts.dir, { path: opts.path, sha256: opts.sha256 }, { check: opts.check === true });
    case 'receive':
      require_(opts, ['dir', 'path', 'sha256', 'kind']);
      return receive(opts.dir, { path: opts.path, sha256: opts.sha256 }, { kind: opts.kind, command: opts.workerCommand, pathsFile: opts.pathsFile, cwd: opts.cwd });
    case 'status':
      require_(opts, ['dir']);
      if (!opts.inputFile) throw new UsageError('status requires --input-file <paths>: a JSON array of the paths the worker may write ([] when the report directory is the only activity source)');
      return status(opts.dir, {
        writablePaths: parseWritablePaths(readInputBytes(opts.inputFile), opts.cwd || process.cwd()),
        since: parseInstant(opts.since), handle: opts.handle || null, role: opts.role || null, cwd: opts.cwd || process.cwd(),
      });
    case 'retire-handle':
      require_(opts, ['dir', 'handle']);
      return retireHandle(opts.dir, opts.handle);
    case 'live':
      require_(opts, ['dir']);
      return live(opts.dir, { session: callerSession(opts.harness) });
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
    if (!opts.inputFile) throw new UsageError('watch requires --input-file <paths>: a JSON array of the paths the worker may write ([] when the report directory is the only activity source)');
    const result = await watch(opts.dir, {
      settleMs: opts.settle === undefined ? DEFAULT_SETTLE_MS : parseDuration(opts.settle, '--settle'),
      maxMs: opts.max === undefined ? DEFAULT_MAX_MS : parseDuration(opts.max, '--max'),
      pollMs: opts.poll === undefined ? DEFAULT_POLL_MS : Math.max(1, parseDuration(opts.poll, '--poll')),
      silentMs: opts.silentAfter === undefined ? DEFAULT_SILENT_MS : parseSilentAfter(opts.silentAfter),
      writablePaths: parseWritablePaths(readInputBytes(opts.inputFile), opts.cwd || process.cwd()),
    });
    return respond({ ok: true, command: 'watch', ...result }, 0);
  } catch (error) {
    if (error instanceof CheckError) return respond({ ok: false, command: 'watch', check: 'failed', error: error.message }, 1);
    return respond({ ok: false, command: 'watch', error: error.message }, 2);
  }
}

module.exports = { MARKER, LEDGER, RETIRED, IMPLEMENT_OWNER, CheckError, UsageError, LivenessError, ReportInvalidError, assertPlanOwner, checkTransferDir, open, put, verify, resolveReferencePath, accept, receive, status, retireHandle, live, watch, parseDuration, parseSilentAfter, parseWritablePaths, materialize, close, parseArgs, main, run, USAGE };

if (require.main === module) run(process.argv.slice(2)).then(code => { process.exitCode = code; });
