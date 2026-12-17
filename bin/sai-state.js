#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const registry = require('../sai-state/registry.js');
const envelope = require('../sai-state/envelope.js');
const { ID_PATTERN } = require('../sai-state/machines/run-core.js');

// The worker-report validator is resolved relative to this file. The installed
// layout is `sai/{bin,tools}` and the source layout is `{bin,sai/tools}`; in each
// layout exactly one candidate exists. Loaded only by the progress emit and the
// block emit (`requireValidator`); the other verbs run without it.
const VALIDATOR_CANDIDATES = [
  path.join(__dirname, '..', 'tools', 'worker-report-validator.js'),
  path.join(__dirname, '..', 'sai', 'tools', 'worker-report-validator.js'),
];

// The change document tool, resolved the same way. Loaded only by the document
// emit (`emit --document-file`) and the document export (`block --export`).
const DETECTOR_CANDIDATES = [
  path.join(__dirname, '..', 'tools', 'change-document.js'),
  path.join(__dirname, '..', 'sai', 'tools', 'change-document.js'),
];

// Installed and source layouts both put temp-root beside the detector.
const TEMP_ROOT_CANDIDATES = DETECTOR_CANDIDATES.map(candidate => path.join(path.dirname(candidate), 'temp-root.js'));

// The `received_at` clock, resolved the same way. Loaded by every verb: it is the
// single source of `received_at` and does not depend on the validator.
const RECEIVED_AT_CANDIDATES = DETECTOR_CANDIDATES.map(candidate => path.join(path.dirname(candidate), 'received-at.js'));

// The shared input reader, resolved the same way. Reads `--input-file` or stdin.
const INPUT_READER_CANDIDATES = DETECTOR_CANDIDATES.map(candidate => path.join(path.dirname(candidate), 'input-reader.js'));

// The shared usage renderer, resolved the same way. Loaded by every invocation: it answers `--help`
// and a wrong invocation before any other work, and without it the tool exits 2 naming the paths tried.
let usageKit = null;
const USAGE_CANDIDATES = DETECTOR_CANDIDATES.map(candidate => path.join(path.dirname(candidate), 'usage.js'));

function loadUsage() {
  for (const candidate of USAGE_CANDIDATES) {
    if (fs.existsSync(candidate)) return require(candidate);
  }
  return null;
}

let receivedAt = null;

const CORRUPT_WARNING = 'SESSION_FILE_CORRUPT';

// The unparseable session file this process renamed aside, if any: `{ file }` with
// the path of the preserved copy, or null for none. Any verb that reads the store
// can trigger it, and the response of that verb reports it whichever read it was,
// so it is process state rather than a per-read result.
let corruption = null;

// Every stdout JSON response goes through here so `received_at` is its first key.
// A corrupt session file renamed aside by this verb is reported on its response.
function writeResponse(payload) {
  let body = payload;
  if (corruption) {
    body = Object.assign({}, payload);
    const warnings = Array.isArray(body.warnings) ? body.warnings.slice() : [];
    if (!warnings.includes(CORRUPT_WARNING)) warnings.unshift(CORRUPT_WARNING);
    body.warnings = warnings;
    body.corrupt_file = corruption.file;
  }
  process.stdout.write(JSON.stringify(Object.assign({ received_at: receivedAt }, body)) + '\n');
}

function loadValidator() {
  for (const candidate of VALIDATOR_CANDIDATES) {
    if (fs.existsSync(candidate)) return require(candidate);
  }
  return null;
}

// The progress emit and the block emit need the validator module; without it they
// exit 2 naming the paths tried and change nothing. Returns the module, or null
// after reporting.
function requireValidator() {
  const validator = loadValidator();
  if (!validator || typeof validator.validateText !== 'function') {
    process.stderr.write('sai-state could not load the worker-report validator; tried: ' + VALIDATOR_CANDIDATES.join(', ') + '\n');
    process.exitCode = 2;
    return null;
  }
  return validator;
}

function loadReceivedAt() {
  for (const candidate of RECEIVED_AT_CANDIDATES) {
    if (fs.existsSync(candidate)) return require(candidate);
  }
  return null;
}

function loadTempRoot() {
  for (const candidate of TEMP_ROOT_CANDIDATES) {
    if (fs.existsSync(candidate)) return require(candidate);
  }
  throw new Error('sai-state could not load temp-root.js; tried: ' + TEMP_ROOT_CANDIDATES.join(', '));
}

function loadInputReader() {
  for (const candidate of INPUT_READER_CANDIDATES) {
    if (fs.existsSync(candidate)) return require(candidate);
  }
  throw new Error('sai-state could not load input-reader.js; tried: ' + INPUT_READER_CANDIDATES.join(', '));
}

function loadDetector() {
  for (const candidate of DETECTOR_CANDIDATES) {
    if (fs.existsSync(candidate)) return require(candidate);
  }
  return null;
}

// A usage error keeps the message of the verb parser exactly, then shows the usage block of the verb, so the
// message that states that no transition occurred and shows the canonical form is still the first line.
function usageFailure(verb, message) {
  process.stderr.write(usageKit.render(USAGE, verb, message.replace(/\n$/, '')) + '\n');
  process.exitCode = 2;
}

const STATE_VERSION = '2.0.0';
const sessions = new Map();

function getSession(id) {
  let s = sessions.get(id);
  if (!s) {
    s = { stateByMachine: new Map(), lastPointer: { follow: 'sai/commands/explore/steps/common.md', hint: 'fetch the current step' } };
    sessions.set(id, s);
  }
  return s;
}

function pointerFor(session, machineId) {
  try {
    if (machineId) {
      const mod = registry.get(machineId);
      if (mod) {
        const cur = session.stateByMachine.has(machineId) ? session.stateByMachine.get(machineId) : mod.initialState;
        try {
          const projected = mod.project(cur);
          if (projected && projected.next && typeof projected.next.follow === 'string' && typeof projected.next.hint === 'string') {
            return projected.next;
          }
        } catch (err) {}
      }
    }
  } catch (err) {}
  return session.lastPointer;
}

function machineLookupError(machineId) {
  const parsed = envelope.parseTarget(machineId);
  if (!parsed) return 'INVALID_EVENT';
  let mod = null;
  try { mod = registry.get(parsed.key); } catch (err) { mod = null; }
  if (mod) return null;
  try {
    const keys = registry.machines();
    for (const k of keys) {
      const kat = k.lastIndexOf('@');
      const kbase = kat === -1 ? null : k.slice(0, kat);
      if (kbase === parsed.machineId) return 'VERSION_MISMATCH';
    }
  } catch (err) {}
  return 'UNKNOWN_MACHINE';
}

// Sessions live in the SAI temp root of the harness this copy is installed
// under (`temp-root.js` resolves and checks it); a source checkout counts as
// Claude Code.
function sessionDir({ create = true } = {}) {
  const tempRoot = loadTempRoot();
  const root = tempRoot.resolveTempRoot(tempRoot.harnessFromInstalledPath(__filename), { create });
  return root ? path.join(root, 'sai-state') : null;
}

const EMIT_STDIN_FORM = "node <tool-path> emit <id> <machineId> --input-file <path> (event JSON in the input file; stdin `-` is still accepted)";
const EMIT_PROGRESS_FORM = "node <tool-path> emit <id> <machineId> --progress --report-dir <dir> --report-file <path> (the progress report the coordinator received, read and validated here), or --progress --input-file <path> (worker progress payload JSON in the input file; stdin `-` is still accepted)";
const EMIT_DOCUMENTS_FORM = "node <tool-path> emit <id> explore-slice@1 --document-file <path> [--verdicts-file <path>] [--document-file <path> [--verdicts-file <path>] ...] (one change document file per change; the verdicts file after a document is the JSON array of its hygiene judgment verdicts)";

const EMIT_AMEND_FORM = "node <tool-path> emit <id> explore-slice@1 --amend <change-name> --document-file <path> [--verdicts-file <path>] [--change-verdicts-file <path>] (the one amended change document; the change verdicts file judges the hunks a previous answer returned)";

// The explore slice machine is the only one that accepts the document emit.
const READY_TO_PROPOSE_MACHINE = 'explore-slice@1';

// The Direct Build run state of the explore route follows the slice cursor of
// `explore-slice@1`: its `goto` is judged against the run state the store holds
// (the event carries the view), and the effect an accepted outcome has on that
// state lands in the same session-file write as the slice outcome.
const RUN_STATE_MACHINE = 'direct-build-run@1';

// The block emit is accepted only while this machine sits at its final stage.
const BLOCK_STAGE_MACHINE = 'explore-idea@1';
const BLOCK_STAGE = 'crystallize';

// The route intents of `explore-slice@1`: they stay locked while any stored
// block may be stale. `staleBlocks` is the list of stale change names in the
// session file: an accepted backward `goto` from `crystallize` after the blocks
// were registered lists every stored name; an accepted amendment removes its own
// name; a block emit (re-registration) empties the list.
const ROUTE_INTENTS = new Set(['route-choice', 'direct-build', 'plan', 'auto-continue', 'resume-direct-build']);

// Reads the structured input: the input file when given, otherwise stdin. A
// stdin failure yields ''; an input file failure is reported and changes no state.
function readEmitInput(inputFile) {
  const reader = loadInputReader();
  if (inputFile) return { text: reader.readInputFile(inputFile) };
  try { return { text: reader.readStdinSync() }; } catch (err) { return { text: '' }; }
}

function inputFileFailure(error) {
  usageFailure('emit', 'emit: ' + error.message + '; no transition occurred');
  process.exitCode = 2;
}

// Strips a leading BOM and surrounding whitespace/line breaks (Windows
// PowerShell 5.1 adds both when piping a string to a native command).
function normalizeEventText(raw) {
  let t = typeof raw === 'string' ? raw : '';
  if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1);
  return t.trim();
}

function parseEventText(text) {
  return JSON.parse(normalizeEventText(text));
}

// A session id is the lowercase UUID that `spawn` derives from a key, so it holds no
// path separator and no `..`. Every verb checks it before its first file operation.
const SESSION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function isSessionId(id) { return typeof id === 'string' && SESSION_ID_PATTERN.test(id); }

class SessionIdError extends Error {
  constructor(id) {
    super('session id must be a lowercase UUID, got ' + JSON.stringify(String(id)));
    this.code = 'SESSION_ID_INVALID';
  }
}

function sessionFile(id) {
  if (!isSessionId(id)) throw new SessionIdError(id);
  return path.join(sessionDir(), id + '.json');
}

function isUuidv4(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || '');
}

function ensureSessionDir() { fs.mkdirSync(sessionDir(), { recursive: true, mode: 0o700 }); }

// Another writer changed the session file between this verb's read and its write.
class StoreConflictError extends Error {
  constructor(message) {
    super(message);
    this.code = 'STORE_CONFLICT';
  }
}

// Mutating shared Implement operations hold a claim across worktree effects
// and the store commit. A dead process's claim does not block retry. Separate
// claim files mean one process never has to remove another process's lock.
const claimed = new Set();
function withSessionClaim(id, action) {
  if (claimed.has(id)) return action();
  ensureSessionDir();
  const directory = sessionDir();
  const prefix = `${id}.claim-`;
  const filename = `${prefix}${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  const claim = path.join(directory, filename);
  fs.writeFileSync(claim, '', { flag: 'wx', mode: 0o600 });
  try {
    for (const name of fs.readdirSync(directory)) {
      if (!name.startsWith(prefix) || name === filename) continue;
      const owner = /^([1-9]\d*)-[0-9a-f]{12}$/.exec(name.slice(prefix.length));
      const pid = owner && Number(owner[1]);
      if (!Number.isSafeInteger(pid)) throw new StoreConflictError('Invalid session claim');
      if (pid === process.pid) continue; // An earlier process reused this pid.
      try { process.kill(pid, 0); } catch (error) {
        if (error.code === 'ESRCH') continue;
        throw error;
      }
      throw new StoreConflictError('Another process is changing this session');
    }
    claimed.add(id);
    return action();
  } finally {
    claimed.delete(id);
    // A stranded claim is ignored after this process exits. Its removal must
    // not turn a committed state write into an apparent failure.
    try { fs.unlinkSync(claim); } catch {}
  }
}

// The revision counter of a session record: the integer every write raises, `0`
// for an absent record and for a file written before the counter existed.
function revisionOf(record) {
  return (record && typeof record === 'object' && !Array.isArray(record) && Number.isSafeInteger(record.revision) && record.revision >= 0) ? record.revision : 0;
}

// The revision the session file holds right now: `0` when it is absent, `-1`
// when it cannot be read or parsed (never equal to a revision a verb read).
function peekRevision(id) {
  let raw;
  try { raw = fs.readFileSync(sessionFile(id), 'utf8'); } catch (err) { return err && err.code === 'ENOENT' ? 0 : -1; }
  try {
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? revisionOf(parsed) : -1;
  } catch (err) { return -1; }
}

// Writes the session record as revision `expectedRevision + 1`, where
// `expectedRevision` is the revision this verb read at its start. Check it
// under the claim just before replacing the file.
function writeSessionFile(id, record, expectedRevision) {
  return withSessionClaim(id, () => writeClaimedSessionFile(id, record, expectedRevision));
}

function writeClaimedSessionFile(id, record, expectedRevision) {
  if (corruption && corruption.file === null) {
    throw new Error('the unparseable session file could not be set aside, so it is not overwritten');
  }
  ensureSessionDir();
  const target = sessionFile(id);
  const tmp = target + '.' + crypto.randomBytes(6).toString('hex') + '.tmp';
  const written = Object.assign({}, record, { revision: expectedRevision + 1 });
  try {
    fs.writeFileSync(tmp, JSON.stringify(written, null, 2) + '\n', { mode: 0o600 });
    try { fs.chmodSync(tmp, 0o600); } catch (err) {}
    const onDisk = peekRevision(id);
    if (onDisk !== expectedRevision) {
      throw new StoreConflictError('the session file is at revision ' + onDisk + ', this verb read revision ' + expectedRevision);
    }
    fs.renameSync(tmp, target);
    return written;
  } catch (err) {
    try { fs.unlinkSync(tmp); } catch (e) {}
    throw err;
  }
}

// Moves an unparseable session file aside as `<session-file>.corrupt`, adding a
// numeric suffix when that name is taken so an earlier copy survives, and records
// where it went for the response. When the rename fails the file stays in place
// and `corruption.file` is null, which stops any later write over it.
function setAsideCorruptFile(id) {
  const source = sessionFile(id);
  let candidate = source + '.corrupt';
  for (let n = 1; fs.existsSync(candidate) && n < 10000; n++) candidate = source + '.corrupt.' + n;
  try {
    fs.renameSync(source, candidate);
    corruption = { file: candidate };
  } catch (err) {
    corruption = { file: null };
  }
}

function readSessionRecord(id, { strict = false, create = true } = {}) {
  let raw = null;
  try {
    if (!isSessionId(id)) throw new SessionIdError(id);
    const directory = sessionDir({ create });
    if (!directory) return { record: null, warnings: null };
    const file = path.join(directory, `${id}.json`);
    if (strict) {
      const entryDir = fs.lstatSync(directory, { throwIfNoEntry: false });
      if (entryDir && (!entryDir.isDirectory() || fs.realpathSync(directory) !== directory)) {
        throw new Error('The saved session directory is not a plain directory');
      }
      const entry = fs.lstatSync(file, { throwIfNoEntry: false });
      if (entry && (!entry.isFile() || entry.nlink !== 1)) throw new Error('The saved session is not a regular file');
    }
    raw = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (strict && err.code !== 'ENOENT') throw err;
  }
  if (raw === null) return { record: null, warnings: null };
  let record = null;
  try { record = JSON.parse(raw); } catch (err) { record = null; }
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    if (strict) throw new Error('The saved session is unreadable; its file was left in place');
    setAsideCorruptFile(id);
    return { record: null, warnings: [CORRUPT_WARNING] };
  }
  return { record, warnings: null };
}

function seedFromRecord(session, record) {
  if (!record || typeof record !== 'object') return;
  const persisted = record.stateByMachine;
  if (!persisted || typeof persisted !== 'object' || Array.isArray(persisted)) return;
  for (const mid of Object.keys(persisted)) {
    if (session.stateByMachine.has(mid)) continue;
    const entry = persisted[mid];
    if (!entry || typeof entry !== 'object') continue;
    let mod = null;
    try { mod = registry.get(mid); } catch (err) { mod = null; }
    if (!mod) continue;
    session.stateByMachine.set(mid, entry.state && typeof entry.state === 'object' ? entry.state : mod.initialState);
  }
}

function withWarnings(payload, warnings) {
  if (!warnings || warnings.length === 0) return payload;
  const machineWarnings = Array.isArray(payload.warnings) ? payload.warnings : [];
  return Object.assign({}, payload, { warnings: warnings.concat(machineWarnings.filter((entry) => !warnings.includes(entry))) });
}

// Machine-authored observability fields carried verbatim onto the emit wire.
// The set is closed: budget tallies, the name of the exhausted budget, scope
// entry outcomes, the apply-only authorized retry grant/history, and the
// apply-only worker veto record/override outcomes, the implement segment
// run view (identifiers and paths only), the unknown step ids of a rejected
// step report, the absent sections and the stage to resume at of a rejected
// `goto` (`missing`, `resume_at`), and the machine warnings (`warnings`, a list of identifiers such
// as WORKER_HANDLE_CHANGED, which the response merges with the store warnings).
const OBSERVABILITY_FIELDS = ['budgets', 'exhausted', 'step_entry', 'retry_grant', 'retry_cycle', 'attempt_history', 'veto', 'veto_override', 'run', 'unknown_ids', 'warnings', 'missing', 'resume_at', 'continuation'];

function attachObservabilityFields(target, source) {
  if (!target || !source) return target;
  for (const field of OBSERVABILITY_FIELDS) {
    if (source[field] !== undefined) target[field] = source[field];
  }
  return target;
}

function entryRev(entry) {
  return (entry && typeof entry === 'object' && !Array.isArray(entry) && typeof entry.rev === 'number') ? entry.rev : 0;
}

function stateByMachineMap(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return {};
  const m = record.stateByMachine;
  if (!m || typeof m !== 'object' || Array.isArray(m)) return {};
  return m;
}

function unionDoneInCanonicalOrder(mod, ...lists) {
  const seen = new Set();
  const flat = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const v of list) {
      if (typeof v !== 'string') continue;
      if (!seen.has(v)) { seen.add(v); flat.push(v); }
    }
  }
  let steps = null;
  try { steps = (mod && Array.isArray(mod.STEPS)) ? mod.STEPS : null; } catch (err) { steps = null; }
  if (steps) {
    const order = new Map();
    for (let i = 0; i < steps.length; i++) { if (!order.has(steps[i])) order.set(steps[i], i); }
    flat.sort((a, b) => {
      const ai = order.has(a) ? order.get(a) : Number.MAX_SAFE_INTEGER;
      const bi = order.has(b) ? order.get(b) : Number.MAX_SAFE_INTEGER;
      if (ai !== bi) return ai - bi;
      return 0;
    });
  }
  return flat;
}

function canonicalizeMergedState(mod, mergedState) {
  try {
    if (!mod || typeof mod.project !== 'function' || !mergedState) return mergedState;
    const proj = mod.project(mergedState);
    if (proj && proj.snapshot && proj.snapshot.state && typeof proj.snapshot.state.stage === 'string') {
      mergedState.stage = proj.snapshot.state.stage;
    }
    if (proj && proj.snapshot && proj.snapshot.state && ('active' in proj.snapshot.state)) {
      mergedState.active = proj.snapshot.state.active;
    }
  } catch (err) {}
  return mergedState;
}

// Writes one machine's outcome into the session record in a single session-file
// write: the machine's new state, the siblings of the record the verb read at its
// start, and `extras`, top-level session-record fields that must land with the
// state (the block emit's inventory and its stored blocks). The write raises the
// record's revision and fails with `STORE_CONFLICT` when another writer got in
// between (`writeSessionFile`); it throws on any write failure and writes nothing
// then. The target `done[]` is unioned with the stored one in canonical order
// unless the machine declares that this transition replaces a versioned inventory.
// One file per session, never one per machine.
// `siblings` is an optional object of other machines' next states, written in the
// same session-file write as the target machine's state.
function persistMachineOutcome(id, record, machineId, nextState, eventId, wire, extras, siblings) {
  const staleMap = stateByMachineMap(record);
  const baseForMeta = (record && typeof record === 'object' && !Array.isArray(record)) ? record : {};
  const createdAt = (typeof baseForMeta.createdAt === 'number') ? baseForMeta.createdAt : Date.now();

  let mod = null;
  try { mod = registry.get(machineId); } catch (err) { mod = null; }

  const staleEntry = (staleMap[machineId] && typeof staleMap[machineId] === 'object' && !Array.isArray(staleMap[machineId])) ? staleMap[machineId] : {};
  const newRev = entryRev(staleEntry) + 1;
  const resetDone = !!(
    mod
    && typeof mod.shouldResetDone === 'function'
    && mod.shouldResetDone(nextState, [staleEntry.state])
  );

  let mergedState = nextState;
  const nextHasDone = !!(nextState && Array.isArray(nextState.done));
  const staleHasDone = !!(staleEntry.state && Array.isArray(staleEntry.state.done));
  if (nextHasDone || staleHasDone) {
    const nextDone = nextHasDone ? nextState.done : [];
    const staleDone = staleHasDone ? staleEntry.state.done : [];
    const united = resetDone
      ? nextDone.slice()
      : unionDoneInCanonicalOrder(mod, nextDone, staleDone);
    mergedState = Object.assign({}, nextState);
    mergedState.done = united;
    mergedState = canonicalizeMergedState(mod, mergedState);
  }

  let mergedStage = (mergedState && typeof mergedState.stage === 'string') ? mergedState.stage : wire.stage;
  let mergedNext = wire.next;
  try {
    // A rejection answers with the machine's own stage and pointer; every other
    // outcome re-derives them from the merged state.
    if (!wire.rejected && mod && typeof mod.project === 'function' && mergedState) {
      const proj = mod.project(mergedState);
      if (proj && proj.next && typeof proj.next.follow === 'string' && typeof proj.next.hint === 'string') {
        mergedNext = proj.next;
        if (proj.snapshot && proj.snapshot.state && typeof proj.snapshot.state.stage === 'string') {
          mergedStage = proj.snapshot.state.stage;
        }
      }
    }
  } catch (err) {}
  if (wire.rejected && typeof wire.stage === 'string') mergedStage = wire.stage;
  const mergedWire = { stage: mergedStage, next: mergedNext };
  if (wire.rejected !== undefined) mergedWire.rejected = wire.rejected;
  attachObservabilityFields(mergedWire, wire);

  const merged = Object.assign({}, baseForMeta);
  merged.createdAt = createdAt;
  merged.stateVersion = STATE_VERSION;
  if (extras) Object.assign(merged, extras);
  merged.stateByMachine = {};
  for (const key of Object.keys(staleMap)) {
    const entry = staleMap[key];
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) merged.stateByMachine[key] = entry;
  }
  const lastOutcome = { stage: mergedWire.stage, next: mergedWire.next };
  if (mergedWire.rejected !== undefined) lastOutcome.rejected = mergedWire.rejected;
  attachObservabilityFields(lastOutcome, mergedWire);
  merged.stateByMachine[machineId] = {
    state: mergedState,
    rev: newRev,
    lastEventId: eventId,
    lastOutcome,
  };
  for (const siblingId of Object.keys(siblings || {})) {
    const previous = (staleMap[siblingId] && typeof staleMap[siblingId] === 'object' && !Array.isArray(staleMap[siblingId])) ? staleMap[siblingId] : {};
    merged.stateByMachine[siblingId] = {
      state: siblings[siblingId],
      rev: entryRev(previous) + 1,
      lastEventId: '',
      lastOutcome: previous.lastOutcome === undefined ? null : previous.lastOutcome,
    };
  }
  const saved = writeSessionFile(id, merged, revisionOf(record));
  return { mergedState, mergedWire, newRev, saved };
}

// Flags that never take a value, so a following `-` stays positional.
const BOOLEAN_FLAGS = new Set(['progress', 'export', 'autostash']);

// Document flags: `--document-file` is repeatable and each `--verdicts-file`
// belongs to the document file named before it. They are collected in order in
// `out.documents` as `{ file, verdictsFile }`; a verdicts file with no document
// before it is kept in `out.orphanVerdicts`.
const DOCUMENT_FLAGS = new Set(['document-file', 'verdicts-file']);

// Event-building flags: repeatable, each carrying one `<field>=<value>` argument.
// They are collected in order in `out.eventFlags` (a flag without its argument
// records the value `null`) and validated by `buildFlagEvent`.
const EVENT_FLAGS = new Set(['set', 'add', 'set-path']);

function parseArgs(argv) {
  const out = { command: null, positional: [], named: {}, resets: [], eventFlags: [], documents: [], orphanVerdicts: false, flagError: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const eqIdx = arg.indexOf('=');
      const flagName = eqIdx > 0 ? arg.slice(2, eqIdx) : arg.slice(2);
      if (flagName === 'note') {
        let value = null;
        if (eqIdx > 0) value = arg.slice(eqIdx + 1);
        else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) value = argv[++i];
        if (out.named.note !== undefined) {
          out.flagError = '--note accepts one value';
          return out;
        }
        if (value === null || value === '' || value.startsWith('--')) {
          out.flagError = '--note requires a value that does not start with --';
          return out;
        }
        out.named.note = value;
        continue;
      }
      if (flagName === 'reset') {
        let value = null;
        if (eqIdx > 0) value = arg.slice(eqIdx + 1);
        else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) value = argv[++i];
        if (value === null || value === '') {
          out.flagError = '--reset requires a machine id';
          return out;
        }
        out.resets.push(value);
        continue;
      }
      if (DOCUMENT_FLAGS.has(flagName)) {
        let value = null;
        if (eqIdx > 0) value = arg.slice(eqIdx + 1);
        else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) value = argv[++i];
        if (flagName === 'document-file') out.documents.push({ file: value, verdictsFile: undefined });
        else if (out.documents.length === 0 || out.documents[out.documents.length - 1].verdictsFile !== undefined) out.orphanVerdicts = true;
        else out.documents[out.documents.length - 1].verdictsFile = value;
        continue;
      }
      if (EVENT_FLAGS.has(flagName)) {
        let value = null;
        if (eqIdx > 0) value = arg.slice(eqIdx + 1);
        else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) value = argv[++i];
        out.eventFlags.push({ flag: flagName, value });
        continue;
      }
      if (eqIdx > 0) {
        out.named[arg.slice(2, eqIdx)] = arg.slice(eqIdx + 1);
      } else {
        out.named[arg.slice(2)] = true;
        if (!BOOLEAN_FLAGS.has(arg.slice(2)) && i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
          out.named[arg.slice(2)] = argv[++i];
        }
      }
    } else if (out.command === null) {
      out.command = arg;
    } else {
      out.positional.push(arg);
    }
  }
  return out;
}

function deriveUuidFromKey(key) {
  const hash = crypto.createHash('sha256').update(key).digest();
  let uuid = '';
  for (let i = 0; i < 16; i++) {
    uuid += ('0' + hash[i].toString(16)).slice(-2);
  }
  // Set version to 4 (bits 12-15 of time_hi_and_version)
  uuid = uuid.substring(0, 12) + '4' + uuid.substring(13);
  // Set variant to RFC 4122 (bits 6-7 of clock_seq_hi_and_reserved to 10)
  const variantSet = ((parseInt(uuid.substring(16, 17), 16) & 0x3) | 0x8).toString(16);
  uuid = uuid.substring(0, 16) + variantSet + uuid.substring(17);
  return uuid.match(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/).slice(1).join('-').toLowerCase();
}

// Maps a thrown store write error to its wire literal: a crossed write is
// `STORE_CONFLICT`, any other failure `STORE_WRITE_FAILED`. The response carries
// the error text as `detail` and no `stage` or `next`.
function storeFailure(err, loadWarnings) {
  const error = err && err.code === 'STORE_CONFLICT' ? 'STORE_CONFLICT' : 'STORE_WRITE_FAILED';
  return withWarnings({ error, detail: err && err.message ? err.message : String(err) }, loadWarnings);
}

// Resolves the machine ids a `spawn --reset` names, before anything is written.
// Returns the registry modules in order, or the error literal of the first bad id.
function resolveResetTargets(machineIds) {
  const targets = [];
  for (const machineIdArg of machineIds) {
    const parsed = typeof machineIdArg === 'string' ? envelope.parseTarget(machineIdArg) : null;
    if (!parsed) return { error: 'INVALID_EVENT' };
    let mod = null;
    try { mod = registry.get(parsed.key); } catch (err) { mod = null; }
    if (!mod) return { error: 'UNKNOWN_MACHINE' };
    targets.push({ key: parsed.key, mod });
  }
  return { targets };
}

// The record with each target machine back at its initial state; every other
// machine stays as read.
function recordWithResets(record, targets) {
  const base = (record && typeof record === 'object' && !Array.isArray(record)) ? record : {};
  const siblings = stateByMachineMap(record);
  const merged = Object.assign({}, base);
  merged.createdAt = (typeof base.createdAt === 'number') ? base.createdAt : Date.now();
  merged.stateVersion = STATE_VERSION;
  merged.stateByMachine = {};
  const resetKeys = new Set(targets.map(target => target.key));
  for (const key of Object.keys(siblings)) {
    if (resetKeys.has(key)) continue;
    const entry = siblings[key];
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) merged.stateByMachine[key] = entry;
  }
  for (const { key, mod } of targets) {
    const prior = (siblings[key] && typeof siblings[key] === 'object' && !Array.isArray(siblings[key])) ? siblings[key] : {};
    merged.stateByMachine[key] = { state: mod.initialState, rev: entryRev(prior) + 1, lastEventId: '', lastOutcome: null };
  }
  return merged;
}

function commandSpawn(key, resetIds = []) {
  if (typeof key !== 'string' || !key) {
    usageFailure('spawn', 'spawn requires --key <stable-key>');
    process.exitCode = 2;
    return;
  }
  const resolved = resolveResetTargets(resetIds);
  if (resolved.error) {
    writeResponse({ error: resolved.error });
    process.exitCode = 1;
    return;
  }
  const id = deriveUuidFromKey(key);
  const loaded = readSessionRecord(id);
  const record = loaded.record;
  const loadWarnings = loaded.warnings;
  const response = resetIds.length > 0 ? { id, reset: [...resetIds] } : { id };

  if (record && record.stateVersion === STATE_VERSION && resolved.targets.length === 0) {
    writeResponse(withWarnings(response, loadWarnings));
    process.exitCode = 0;
    return;
  }

  const previous = (record && typeof record === 'object' && !Array.isArray(record)) ? record : null;
  const carriedState = (previous && previous.stateByMachine && typeof previous.stateByMachine === 'object' && !Array.isArray(previous.stateByMachine)) ? previous.stateByMachine : {};
  const opened = {
    createdAt: (previous && typeof previous.createdAt === 'number') ? previous.createdAt : Date.now(),
    stateVersion: STATE_VERSION,
    stateByMachine: carriedState,
  };
  // A current record keeps every top-level field (stored blocks included), as the separate `reset` calls did.
  const base = record && record.stateVersion === STATE_VERSION ? record : opened;
  const newRecord = resolved.targets.length > 0 ? recordWithResets(base, resolved.targets) : opened;
  try {
    writeSessionFile(id, newRecord, revisionOf(record));
  } catch (err) {
    writeResponse(storeFailure(err, loadWarnings));
    process.exitCode = 1;
    return;
  }
  sessions.delete(id);
  writeResponse(withWarnings(response, loadWarnings));
  process.exitCode = 0;
}

// The view of the Direct Build run state the store holds, for `explore-slice@1`
// to judge a rewind against: the slice it belongs to, the route items it holds,
// and any hold on a rewind. A session that never wrote one has none.
function runStateView(session) {
  const stored = session.stateByMachine.get(RUN_STATE_MACHINE);
  return registry.get(RUN_STATE_MACHINE).rewindView(stored === undefined ? registry.get(RUN_STATE_MACHINE).initialState : stored);
}

// The run state after the effect of an accepted slice outcome, keyed for the
// session-file write; null when the session holds no run state or the effect
// leaves it as it is.
function runStateAfter(session, effect) {
  const stored = session.stateByMachine.get(RUN_STATE_MACHINE);
  if (!stored || !effect) return null;
  const mod = registry.get(RUN_STATE_MACHINE);
  const events = (effect.drop || []).map((change) => ({ kind: 'discard', change }));
  if (effect.rewind) events.push({ kind: 'rewind', change: effect.rewind.slice, item: effect.rewind.item });
  let state = stored;
  for (const event of events) {
    const result = mod.transition(state, event);
    if (result && result.state && !result.rejected) state = result.state;
  }
  return JSON.stringify(state) === JSON.stringify(mod.project(stored).snapshot.state) ? null : { [RUN_STATE_MACHINE]: state };
}

// Shared emit core. `obtainEvent(session, loadWarnings)` returns either
// `{ event }` or `{ payload }` (an INVALID_EVENT outcome whose stderr notice, if
// any, it already wrote). `extras` is an object of top-level session-record fields
// written together with the machine state, or a function of the machine's wire
// outcome and the record the verb read that returns such an object or null. A failed or conflicting write
// answers `STORE_WRITE_FAILED` or `STORE_CONFLICT` (exit 1) with no `stage` or
// `next`, leaves the session file as it was, and advances neither the in-memory
// session nor the pointer. Returns `{ payload, code }` and writes no stdout.
function runEmit(id, machineIdArg, obtainEvent, extras, expectedRevision) {
  const loaded = readSessionRecord(id, { strict: expectedRevision !== undefined });
  const record = loaded.record;
  const loadWarnings = loaded.warnings;
  if (expectedRevision !== undefined && revisionOf(record) !== expectedRevision) {
    return { payload: storeFailure(new StoreConflictError('The session changed during Plan opening')), code: 1 };
  }
  const session = getSession(id);

  seedFromRecord(session, record);

  const parsed = envelope.parseTarget(machineIdArg);
  if (!parsed) {
    const payload = withWarnings({ error: 'INVALID_EVENT', next: pointerFor(session, null) }, loadWarnings);
    return { payload, code: 1 };
  }

  const lookup = machineLookupError(machineIdArg);
  if (lookup) {
    const payload = withWarnings({ error: lookup, next: pointerFor(session, null) }, loadWarnings);
    return { payload, code: 1 };
  }

  const targetId = parsed.key;
  const obtained = obtainEvent(session, loadWarnings);
  if (obtained.payload) return { payload: obtained.payload, code: 1 };
  const event = obtained.event;

  let mod = null;
  try { mod = registry.get(targetId); } catch (err) { mod = null; }
  if (!mod) {
    const payload = withWarnings({ error: 'UNKNOWN_MACHINE', next: pointerFor(session, null) }, loadWarnings);
    return { payload, code: 1 };
  }

  const cur = session.stateByMachine.has(targetId) ? session.stateByMachine.get(targetId) : mod.initialState;
  const staleBlocks = targetId === READY_TO_PROPOSE_MACHINE && record && Array.isArray(record.staleBlocks) && record.staleBlocks.length > 0
    && event && typeof event === 'object' && ROUTE_INTENTS.has(event.intent);
  // The reception time of an accepted `goto` is the response's `received_at`; a
  // slice `goto` also carries the view of the Direct Build run state in the store.
  const isGoto = event && typeof event === 'object' && !Array.isArray(event) && event.intent === 'goto';
  const machineEvent = isGoto
    ? Object.assign({}, event, { received_at: receivedAt }, targetId === READY_TO_PROPOSE_MACHINE ? { run_state: runStateView(session) } : {})
    : event;
  let result = null;
  try {
    result = mod.transition(cur, machineEvent);
    if (staleBlocks && result && result.state) result = Object.assign({}, mod.transition(cur, {}), { rejected: 'BLOCKS_STALE' });
  } catch (err) {
    result = null;
  }

  if (!result || !result.state || typeof result.state !== 'object') {
    let failNext = session.lastPointer;
    try {
      const projected = mod.project(cur);
      if (projected && projected.next && typeof projected.next.follow === 'string' && typeof projected.next.hint === 'string') {
        failNext = projected.next;
      }
    } catch (e) {}
    const payload = withWarnings({ error: 'INVALID_EVENT', next: failNext }, loadWarnings);
    return { payload, code: 1 };
  }

  const nextState = result.state;
  let nxt = session.lastPointer;
  if (result.next && typeof result.next.follow === 'string' && typeof result.next.hint === 'string') {
    nxt = result.next;
  }

  // A machine may answer with a stage of its own besides its state (a rejection
  // that re-steers to a pointer the stored state does not derive).
  const answeredStage = typeof result.stage === 'string' ? result.stage : nextState.stage;
  const wire = { stage: typeof answeredStage === 'string' ? answeredStage : undefined, next: nxt };
  if (result.rejected) wire.rejected = result.rejected;
  attachObservabilityFields(wire, result);

  let emitWire = wire;
  let persistedState = nextState;
  let siblings = null;
  try {
    let recordExtras = typeof extras === 'function' ? extras(wire, record) : extras;
    // Moving back from `crystallize` after the blocks were registered leaves
    // every stored block stale until it is registered again or amended.
    if (targetId === BLOCK_STAGE_MACHINE && machineEvent && machineEvent.intent === 'goto' && !wire.rejected
      && cur && cur.stage === BLOCK_STAGE && nextState.stage !== BLOCK_STAGE
      && record && record.blocks && typeof record.blocks === 'object' && Object.keys(record.blocks).length > 0) {
      recordExtras = Object.assign({}, recordExtras || {}, { staleBlocks: Object.keys(record.blocks) });
    }
    siblings = targetId === READY_TO_PROPOSE_MACHINE && !wire.rejected ? runStateAfter(session, result.run_effect) : null;
    const merged = persistMachineOutcome(id, record, targetId, nextState, '', wire, recordExtras || null, siblings);
    if (merged && merged.mergedWire) emitWire = merged.mergedWire;
    if (merged && merged.mergedState) persistedState = merged.mergedState;
  } catch (err) {
    return { payload: storeFailure(err, loadWarnings), code: 1 };
  }

  session.stateByMachine.set(targetId, persistedState);
  if (siblings) for (const siblingId of Object.keys(siblings)) session.stateByMachine.set(siblingId, siblings[siblingId]);
  session.lastPointer = emitWire.next;

  const payload = withWarnings(emitWire, loadWarnings);
  return { payload, code: 0 };
}

// True when the structured input comes from stdin: the `-` marker, no input file.
function usesStdin(inputFile, eventSource) {
  return !inputFile && eventSource === '-';
}

const EMIT_FLAGS_FORM = "node <tool-path> emit <id> <machineId> --set <field>=<id> [--add <field>=<id> ...] [--set-path <field>=\"<path>\"] (an identifier event built from flags, no input file)";

// A field name starts with a letter and holds letters, digits, or `_`.
const FLAG_FIELD_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;
// A `--set-path` value must survive a double-quoted argument in Bash and PowerShell 7.
const FLAG_PATH_FORBIDDEN = /["$`\u0000-\u001f\u007f]/;

// Builds the identifier event of the flag form: `--set <field>=<id>` sets one
// value, repeatable `--add <field>=<id>` appends to a list (`--add <field>=`
// records an empty list), `--set-path <field>=<path>` sets a path. Returns
// `{ event }`, or `{ error }` naming the first violation; nothing else is read.
function buildFlagEvent(flags) {
  const event = {};
  const scalars = new Set();
  const lists = new Map();
  for (const entry of flags) {
    const flag = '--' + entry.flag;
    if (typeof entry.value !== 'string' || entry.value.indexOf('=') < 1) {
      return { error: flag + ' requires <field>=<value>' };
    }
    const eq = entry.value.indexOf('=');
    const field = entry.value.slice(0, eq);
    const value = entry.value.slice(eq + 1);
    if (!FLAG_FIELD_PATTERN.test(field)) {
      return { error: flag + ' field "' + field + '" must start with a letter and hold only letters, digits, or _' };
    }
    if (entry.flag === 'add') {
      if (scalars.has(field)) return { error: 'field "' + field + '" is named by --add and by --set or --set-path' };
      if (!lists.has(field)) lists.set(field, []);
      if (value !== '') {
        if (!ID_PATTERN.test(value)) return { error: '--add value for "' + field + '" is not an identifier (' + ID_PATTERN + ')' };
        lists.get(field).push(value);
      }
      continue;
    }
    if (lists.has(field)) return { error: 'field "' + field + '" is named by --add and by --set or --set-path' };
    if (scalars.has(field)) return { error: 'field "' + field + '" is set more than once' };
    if (entry.flag === 'set') {
      if (!ID_PATTERN.test(value)) {
        return { error: '--set value for "' + field + '" is not an identifier (' + ID_PATTERN + '); use --set-path ' + field + '="<value>"' };
      }
    } else if (value === '' || FLAG_PATH_FORBIDDEN.test(value)) {
      return { error: '--set-path value for "' + field + '" is empty or holds a double quote, $, a backtick, or a control character; send this event with --input-file instead' };
    }
    scalars.add(field);
    event[field] = value;
  }
  for (const [field, items] of lists) event[field] = items;
  if (Object.keys(event).length === 0) return { error: 'the flag form needs at least one --set, --add, or --set-path' };
  return { event };
}

function flagUsageError(message) {
  usageFailure('emit', 'emit: ' + message + '; no transition occurred. Send it as: ' + EMIT_FLAGS_FORM);
  process.exitCode = 2;
}

// Flag-form emit: the event is built from `--set`, `--add`, and `--set-path`,
// so no input file or stdin is read. Combining the flags with any other event
// source is a usage error that changes nothing.
function commandEmitFlags(parsed) {
  const [id, machineIdArg, ...extra] = parsed.positional;
  if (parsed.named['input-file'] !== undefined || parsed.named.progress !== undefined || parsed.documents.length > 0 || extra.length > 0) {
    flagUsageError('--set, --add, and --set-path cannot be combined with --input-file, stdin "-", --progress, or --document-file');
    return;
  }
  if (!id || !machineIdArg) {
    flagUsageError('emit requires <id> <machineId>');
    return;
  }
  const built = buildFlagEvent(parsed.eventFlags);
  if (built.error) {
    flagUsageError(built.error);
    return;
  }
  const outcome = runEmit(id, machineIdArg, () => ({ event: built.event }));
  writeResponse(outcome.payload);
  process.exitCode = outcome.code;
}

function commandEmit(id, machineIdArg, eventSource, extraArgs, inputFile) {
  if (!id || !machineIdArg || !(inputFile ? eventSource === undefined || eventSource === '-' : eventSource === '-') || (extraArgs && extraArgs.length > 0) || (usesStdin(inputFile, eventSource) && process.stdin.isTTY)) {
    usageFailure('emit', 'emit requires <id> <machineId> and reads the event JSON from an input file: ' + EMIT_STDIN_FORM);
    process.exitCode = 2;
    return;
  }

  let input;
  try { input = readEmitInput(inputFile); } catch (error) { inputFileFailure(error); return; }

  const outcome = runEmit(id, machineIdArg, (session, loadWarnings) => {
    const eventText = input.text;
    try {
      return { event: parseEventText(eventText) };
    } catch (err) {
      const payload = withWarnings({ error: 'INVALID_EVENT', reason: 'EVENT_UNPARSEABLE', next: pointerFor(session, null) }, loadWarnings);
      process.stderr.write('emit could not parse the event JSON it read; no transition occurred. Send it as: ' + EMIT_STDIN_FORM + '\n');
      return { payload };
    }
  });
  writeResponse(outcome.payload);
  process.exitCode = outcome.code;
}

// Progress emit: validates the worker progress payload through the validator
// module BEFORE any session, machine, or registry read, then derives the machine
// event `{ step_ids }` from the valid payload and advances the machine. Two input
// modes:
//   - reference mode (`--report-dir` and `--report-file`): the report file the
//     coordinator named is read once inside the directory (containment, no symbolic
//     link) and the machine advances from those same bytes, never from a second read
//     of the file. `--report-hash`, when given, adds a sha256 check.
//   - input mode (`--input-file`, or stdin `-`): the raw text goes to the validator
//     unmodified, with no hash check.
// Output is always an object carrying `validation` (the verdict); a valid verdict
// adds the ordinary emit fields unchanged. Exit 1 covers both an invalid verdict
// and a machine error; callers discriminate by `validation.ok`.
const PROGRESS_REFERENCE_FLAGS = ['report-dir', 'report-file', 'report-hash'];
const PROGRESS_REFERENCE_REQUIRED = ['report-dir', 'report-file'];

function commandEmitProgress(id, machineIdArg, eventSource, extraArgs, inputFile, reference = {}) {
  const referenceMode = PROGRESS_REFERENCE_FLAGS.some((flag) => reference[flag] !== undefined);
  const referenceComplete = PROGRESS_REFERENCE_REQUIRED.every((flag) => typeof reference[flag] === 'string' && reference[flag] !== '' && !reference[flag].startsWith('--'))
    && (reference['report-hash'] === undefined || (typeof reference['report-hash'] === 'string' && reference['report-hash'] !== '' && !reference['report-hash'].startsWith('--')));
  if (referenceMode) {
    if (!referenceComplete || inputFile || eventSource !== undefined || (extraArgs && extraArgs.length > 0)) {
      usageFailure('emit', 'emit --progress takes either a report reference (--report-dir and --report-file, with no --input-file) or an input file: ' + EMIT_PROGRESS_FORM);
      process.exitCode = 2;
      return;
    }
  } else if (!id || !machineIdArg || !(inputFile ? eventSource === undefined || eventSource === '-' : eventSource === '-') || (extraArgs && extraArgs.length > 0) || (usesStdin(inputFile, eventSource) && process.stdin.isTTY)) {
    usageFailure('emit', 'emit --progress requires <id> <machineId> --progress and reads the worker progress payload JSON from an input file: ' + EMIT_PROGRESS_FORM);
    process.exitCode = 2;
    return;
  }
  if (!id || !machineIdArg) {
    usageFailure('emit', 'emit --progress requires <id> <machineId>: ' + EMIT_PROGRESS_FORM);
    process.exitCode = 2;
    return;
  }

  const validator = requireValidator();
  if (!validator) return;

  let validation;
  let progress;
  if (referenceMode) {
    // Read once: the validator reads the bytes through `subagent-reports.js`
    // (report directory, containment, symbolic links, and the sha256 when given) and
    // validates exactly those bytes, so the step ids below come from the bytes that were checked.
    const verdict = validator.validateFile(reference['report-dir'], { path: reference['report-file'], sha256: reference['report-hash'] }, 'progress');
    const { payload, ...rest } = verdict;
    validation = rest;
    progress = payload;
  } else {
    // The raw text goes to the validator unmodified, so the verdict is
    // byte-identical to `worker-report-validator.js validate --kind progress`.
    let text = '';
    try { text = readEmitInput(inputFile).text; } catch (error) { inputFileFailure(error); return; }
    validation = validator.validateText(text, 'progress');
    if (validation.ok) progress = validator.parsePayloadText(text).payload;
  }
  if (!validation.ok) {
    writeResponse({ validation });
    process.exitCode = 1;
    return;
  }

  const event = { step_ids: progress.step_ids };

  const outcome = runEmit(id, machineIdArg, () => ({ event }));
  writeResponse(Object.assign({ validation }, outcome.payload));
  process.exitCode = outcome.code;
}

// Document emit: validates the change document set named by the repeatable
// `--document-file` flags with the change-document tool BEFORE any session,
// machine, or registry read, then derives `{ recordedList: [...] }` from the
// documents' change names in dependency order and advances the explore slice
// machine. Each document may be followed by its own `--verdicts-file`, the JSON
// array of its bounded-judgment verdicts (see sai/policies/block-hygiene-judgment.md),
// with each `line` counted in the document file. The whole set is validated as
// one unit: a set with a structural violation, a repeated change name, a
// dependency that is absent or forms a cycle, a flagged line without a `context`
// verdict, or a `violation` verdict records nothing. Output always carries
// `validation`; the verdict is projected without change names (only the `pending`
// list of the `run` view of `explore-slice@1` carries them). A delivery failure (`EVENT_UNPARSEABLE`) is an empty
// set or a file that is not one change document; a `Ready to Propose` block is
// the retired format (`RETIRED_FORMAT`) and is never converted.
function projectDocumentVerdict(setResult, checks) {
  const judgment = { ok: true, pending: [], violations: [], unknown: [], invalid: [] };
  const flagged = [];
  checks.forEach((check, index) => {
    if (!check.judgment.ok) judgment.ok = false;
    for (const key of ['pending', 'violations', 'unknown', 'invalid']) {
      for (const entry of check.judgment[key]) judgment[key].push(Object.assign({ document: index }, entry));
    }
    for (const entry of check.flagged) flagged.push(Object.assign({ document: index }, entry));
  });
  return {
    ok: setResult.ok === true && judgment.ok,
    structural_ok: setResult.ok === true,
    profile: 'document',
    documents: checks.map((check, index) => ({ index, violations: check.violations, flagged: check.flagged })),
    violations: setResult.violations,
    flagged,
    judgment,
  };
}

// Builds, per change name, each recorded document's text and sha256 hash: the
// session file's top-level `blocks` map. The hygiene verdicts are validated at
// emit and never stored: no reader needs them once the document is dispatchable.
// It travels in the same session-file write as the inventory, and a later
// successful document emit replaces the whole map exactly as it replaces the
// inventory.
function buildRecordedDocuments(texts, checks) {
  const documents = {};
  checks.forEach((check, i) => {
    documents[check.name] = { text: texts[i], hash: check.hash };
  });
  return documents;
}

// The `explore-idea@1` stage recorded for this session; the machine's initial
// stage when the session holds no state for it.
function ideaStageOf(id) {
  const session = getSession(id);
  seedFromRecord(session, readSessionRecord(id).record);
  const mod = registry.get(BLOCK_STAGE_MACHINE);
  const state = session.stateByMachine.has(BLOCK_STAGE_MACHINE) ? session.stateByMachine.get(BLOCK_STAGE_MACHINE) : mod.initialState;
  return state && typeof state.stage === 'string' ? state.stage : mod.initialState.stage;
}

function commandEmitDocuments(id, machineIdArg, eventSource, extraArgs, amendName, documents, orphanVerdicts, inputFile, changeVerdictsFile) {
  const amending = amendName !== undefined;
  const form = amending ? EMIT_AMEND_FORM : EMIT_DOCUMENTS_FORM;
  if (changeVerdictsFile !== undefined && (!amending || typeof changeVerdictsFile !== 'string' || changeVerdictsFile === '')) {
    usageFailure('emit', '--change-verdicts-file takes a path and is accepted only with --amend: ' + EMIT_AMEND_FORM);
    process.exitCode = 2;
    return;
  }
  if (!id || !machineIdArg || eventSource !== undefined || (extraArgs && extraArgs.length > 0) || inputFile !== undefined || orphanVerdicts
    || documents.length === 0 || documents.some((entry) => typeof entry.file !== 'string' || entry.file === '' || (entry.verdictsFile !== undefined && (typeof entry.verdictsFile !== 'string' || entry.verdictsFile === '')))
    || (amending && (typeof amendName !== 'string' || amendName === ''))) {
    usageFailure('emit', 'emit --document-file requires <id> explore-slice@1 and reads the documents from files: ' + form);
    process.exitCode = 2;
    return;
  }
  const target = envelope.parseTarget(machineIdArg);
  if (!target || target.key !== READY_TO_PROPOSE_MACHINE) {
    usageFailure('emit', '--document-file is accepted only on ' + READY_TO_PROPOSE_MACHINE + ', got ' + machineIdArg);
    process.exitCode = 2;
    return;
  }

  if (!requireValidator()) return;

  const detector = loadDetector();
  if (!detector || typeof detector.checkDocument !== 'function') {
    process.stderr.write('sai-state could not load the change document tool; tried: ' + DETECTOR_CANDIDATES.join(', ') + '\n');
    process.exitCode = 2;
    return;
  }

  let texts;
  let verdictLists;
  try {
    texts = documents.map((entry) => fs.readFileSync(entry.file, 'utf8'));
    verdictLists = documents.map((entry) => (entry.verdictsFile === undefined ? [] : JSON.parse(fs.readFileSync(entry.verdictsFile, 'utf8'))));
    if (verdictLists.some((list) => !Array.isArray(list))) throw new Error('the verdicts of a document must be a JSON array');
  } catch (error) {
    writeResponse({ error: 'INVALID_EVENT', reason: 'DOCUMENT_READ_FAILED', detail: error.message });
    process.exitCode = 1;
    return;
  }

  const shapeFailure = texts.map((text) => detector.documentShape(text)).find((shape) => shape !== null);
  if (shapeFailure !== undefined) {
    const session = getSession(id);
    seedFromRecord(session, readSessionRecord(id).record);
    const retired = texts.some((text) => detector.isRetiredBlockFormat(text));
    process.stderr.write('emit --document-file read ' + (retired ? 'a retired Ready to Propose block' : 'a file that is not one change document') + '; no transition occurred. Send it as: ' + form + '\n');
    writeResponse({ error: 'INVALID_EVENT', reason: retired ? 'RETIRED_FORMAT' : 'EVENT_UNPARSEABLE', detail: shapeFailure, next: pointerFor(session, READY_TO_PROPOSE_MACHINE) });
    process.exitCode = 1;
    return;
  }

  if (amending) {
    if (documents.length !== 1) {
      const session = getSession(id);
      seedFromRecord(session, readSessionRecord(id).record);
      usageFailure('emit', 'emit --amend takes exactly one document; no transition occurred. Send it as: ' + EMIT_AMEND_FORM);
      writeResponse({ error: 'INVALID_EVENT', reason: 'AMEND_DOCUMENT_COUNT', next: pointerFor(session, READY_TO_PROPOSE_MACHINE) });
      process.exitCode = 1;
      return;
    }
    let changeVerdicts;
    if (changeVerdictsFile !== undefined) {
      let raw;
      try {
        raw = fs.readFileSync(changeVerdictsFile, 'utf8');
      } catch (error) {
        writeResponse({ error: 'INVALID_EVENT', reason: 'DOCUMENT_READ_FAILED', detail: error.message });
        process.exitCode = 1;
        return;
      }
      try {
        changeVerdicts = JSON.parse(raw);
      } catch (error) {
        writeResponse({ error: 'INVALID_EVENT', reason: 'AMEND_CHANGE_VERDICTS_INVALID', detail: 'the change verdicts file is not JSON: ' + error.message });
        process.exitCode = 1;
        return;
      }
    }
    commandAmendDocument(id, machineIdArg, detector, texts[0], verdictLists[0], amendName, changeVerdicts);
    return;
  }

  const sliced = texts.length > 1;
  const checks = texts.map((text, index) => detector.checkDocument(text, { verdicts: verdictLists[index], sliced }));
  // The same set rules as `change-document.js check-set`, the implementation-item coverage of a slice set included.
  const set = detector.checkSet(texts, new Map(), { coverage: true });
  const validation = projectDocumentVerdict(set, checks);
  if (!validation.ok) {
    writeResponse({ validation });
    process.exitCode = 1;
    return;
  }

  const stage = ideaStageOf(id);
  if (stage !== BLOCK_STAGE) {
    const session = getSession(id);
    seedFromRecord(session, readSessionRecord(id).record);
    process.stderr.write('emit --document-file is accepted only at the ' + BLOCK_STAGE + ' stage of ' + BLOCK_STAGE_MACHINE + ', found ' + stage + '; no transition occurred. Advance the exploration to ' + BLOCK_STAGE + ' first.\n');
    writeResponse({ validation, error: 'INVALID_EVENT', reason: 'STAGE_NOT_CRYSTALLIZE', stage, next: pointerFor(session, BLOCK_STAGE_MACHINE) });
    process.exitCode = 1;
    return;
  }

  const recordedDocuments = buildRecordedDocuments(texts, checks);
  // A slice whose document hash equals the stored one keeps its completion and
  // its parked cursor through the re-registration.
  const previousDocuments = (readSessionRecord(id).record || {}).blocks || {};
  const unchanged = set.order.filter((name) => Object.prototype.hasOwnProperty.call(previousDocuments, name)
    && previousDocuments[name] && previousDocuments[name].hash === recordedDocuments[name].hash);
  const event = { recordedList: set.order, unchanged };
  // The inventory and the documents land in one session-file write; when it
  // fails the response is the store failure and the earlier inventory and
  // documents stay.
  const outcome = runEmit(id, machineIdArg, () => ({ event }), { blocks: recordedDocuments, staleBlocks: [] });
  writeResponse(Object.assign({ validation }, outcome.payload));
  process.exitCode = outcome.code;
}

// Single-slice amendment (`emit --amend <change-name> --document-file <path>`):
// the one document must be dispatchable and carry the amended change name; the
// machine then accepts the amendment for a pending or stopped slice only, and
// only an accepted amendment replaces that slice's stored text and hash (its
// verdicts are validated, never stored).
function commandAmendDocument(id, machineIdArg, detector, text, verdicts, amendName, changeVerdicts) {
  const recorded = (readSessionRecord(id).record || {}).blocks || {};
  const check = detector.checkDocument(text, { verdicts, sliced: Object.keys(recorded).length > 1 });
  const validation = projectDocumentVerdict({ ok: check.ok, violations: [] }, [check]);
  if (!validation.ok) {
    writeResponse({ validation });
    process.exitCode = 1;
    return;
  }
  if (check.name !== amendName) {
    const session = getSession(id);
    seedFromRecord(session, readSessionRecord(id).record);
    process.stderr.write('emit --amend read a document whose change name differs from the amended slice; no transition occurred.\n');
    writeResponse({ validation, error: 'INVALID_EVENT', reason: 'AMEND_NAME_MISMATCH', next: pointerFor(session, READY_TO_PROPOSE_MACHINE) });
    process.exitCode = 1;
    return;
  }

  if (!Object.prototype.hasOwnProperty.call(recorded, amendName)) {
    const outcome = runEmit(id, machineIdArg, () => ({ event: { amend: amendName, amend_kind: 'content' } }));
    writeResponse(Object.assign({ validation }, outcome.payload));
    process.exitCode = outcome.code;
    return;
  }
  // The amended document alone reads as one change, so the resulting set is
  // validated: every slice keeps an in-scope `I`, no `I` is duplicated or left
  // without a slice, and the names and dependencies stay consistent.
  const resulting = Object.entries(recorded).map(([name, entry]) => (name === amendName ? text : entry.text));
  const set = detector.checkSet(resulting);
  if (!set.ok) {
    const dependencyProblem = set.violations.some((entry) => entry.problem === 'MISSING_DEPENDENCY' || entry.problem === 'DEPENDENCY_CYCLE');
    const setValidation = Object.assign({}, validation, { ok: false, structural_ok: false, violations: validation.violations.concat(set.violations) });
    writeResponse(Object.assign({ validation: setValidation }, dependencyProblem ? { error: 'INVALID_EVENT', reason: 'AMEND_DEPENDENCIES_INVALID' } : {}));
    process.exitCode = 1;
    return;
  }
  // Inventory order cannot be changed underneath running or completed work.
  const previous = detector.checkSet(Object.values(recorded).map((entry) => entry.text));
  if (JSON.stringify(previous.order) !== JSON.stringify(set.order)) {
    writeResponse({ validation, error: 'INVALID_EVENT', reason: 'AMEND_REQUIRES_SET_REEMISSION' });
    process.exitCode = 1;
    return;
  }
  // An accepted amendment replaces only that slice's entry, in the same
  // session-file write as the machine outcome; a rejected one stores nothing.
  const entry = buildRecordedDocuments([text], [check])[amendName];
  // The hybrid comparison decides whether the route authorization stays: the tool
  // reports the word-level hunks, and the caller's change verdicts judge them.
  let comparison;
  try {
    comparison = detector.compareDocuments(recorded[amendName].text, text, changeVerdicts);
  } catch (error) {
    writeResponse({ validation, error: 'INVALID_EVENT', reason: 'AMEND_CHANGE_VERDICTS_INVALID', detail: error.message });
    process.exitCode = 1;
    return;
  }
  if (comparison.amend_kind === null) {
    writeResponse({ validation, error: 'INVALID_EVENT', reason: 'AMEND_CHANGE_VERDICTS_REQUIRED', hunks: comparison.hunks, comparison_hash: comparison.comparison_hash });
    process.exitCode = 1;
    return;
  }
  const amendKind = comparison.amend_kind;
  const outcome = runEmit(id, machineIdArg, () => ({ event: { amend: amendName, amend_kind: amendKind } }), (wire, current) => (wire.rejected ? null : { blocks: Object.assign({}, (current && current.blocks) || {}, { [amendName]: entry }), staleBlocks: ((current && Array.isArray(current.staleBlocks)) ? current.staleBlocks : []).filter((name) => name !== amendName) }));
  writeResponse(Object.assign({ validation, amend_kind: amendKind }, outcome.payload));
  process.exitCode = outcome.code;
}

// `sai-state block <id> <change-name>`: returns the stored change document text
// and hash of one recorded slice, or with `--export` writes the text to a private
// transfer file and returns its path. A missing record, session, or entry is
// BLOCK_NOT_FOUND (exit 1) with no text; the caller dispatches nothing.
function commandBlock(id, name, exportFile, harness) {
  if (!id || !name) {
    usageFailure('block', 'block requires <id> <change-name>');
    process.exitCode = 2;
    return;
  }
  let entry = null;
  try {
    const blocks = (readSessionRecord(id).record || {}).blocks;
    if (blocks && typeof blocks === 'object' && !Array.isArray(blocks) && Object.prototype.hasOwnProperty.call(blocks, name)) {
      entry = blocks[name];
    }
  } catch (err) { entry = null; }
  if (!entry || typeof entry.text !== 'string' || entry.text === '' || typeof entry.hash !== 'string' || entry.hash === '') {
    writeResponse({ error: 'BLOCK_NOT_FOUND' });
    process.exitCode = 1;
    return;
  }
  if (exportFile) {
    try {
      const detector = loadDetector();
      if (detector.documentShape(entry.text) !== null || detector.hashDocument(entry.text) !== entry.hash) throw new Error('Stored document does not match its hash');
      // Both installed and source layouts put transfer beside the document tool.
      const detectorPath = DETECTOR_CANDIDATES.find(candidate => fs.existsSync(candidate));
      const transfer = require(path.join(path.dirname(detectorPath), 'subagent-reports.js'));
      const { dir } = transfer.open(harness);
      const reference = transfer.put(dir, 'document.md', Buffer.from(entry.text, 'utf8'));
      writeResponse({ hash: entry.hash, document_file: reference.path, transfer_dir: dir });
    } catch (error) {
      writeResponse({ error: 'BLOCK_EXPORT_FAILED', reason: error.message });
      process.exitCode = 1;
      return;
    }
  } else writeResponse({ hash: entry.hash, text: entry.text });
  process.exitCode = 0;
}

function implementInput(verb, args, readInput = file => loadInputReader().readInputFile(file)) {
  const { caller, phase, expert, publication } = args;
  const source = args['publication-source'];
  const token = args.inspection || args.generation;
  if (token && !/^[0-9a-f]{64}$/.test(token)) throw new Error('Expected the held inspection token or generation');
  if (verb === 'implement-inspect' && args.generation && (expert || publication)) {
    throw new Error('A generation check takes no answer flags');
  }
  if (verb !== 'build-open') {
    if (caller === 'deep-review' && publication) throw new Error('Deep Review takes no publication answer');
    return {};
  }
  const build = caller === 'build';
  const fix = phase === 'fix';
  if (build !== (phase === 'build') || (fix ? !args.generation || args.inspection : !args.inspection || args.generation)) {
    throw new Error('Use Build or Deep Review prepare with the inspection token; use Deep Review fix with the prepared generation');
  }
  if (build ? !publication || !source : publication || source) {
    throw new Error('Only Build opening takes a publication value and source');
  }
  const file = args['input-file'];
  let structured = {};
  const field = fix ? 'reports' : 'authorized_target';
  if (file) {
    try { structured = parseEventText(readInput(file)); } catch (error) {
      throw new Error(`Cannot read Build opening input ${file}: ${error.message}`);
    }
    if (!structured || typeof structured !== 'object' || Object.keys(structured).length !== 1 || !Object.hasOwn(structured, field)) {
      throw new Error(`Expected ${file} to hold an object containing only ${field}`);
    }
  }
  const target = build ? structured.authorized_target ?? null : null;
  const { validTarget } = require('../sai-state/implement-open.js');
  if (file && !fix && (!build || !validTarget(target) || source !== 'fresh' || !['yes', 'draft'].includes(publication))) {
    throw new Error('A target must be exact evidence for a fresh positive publication answer');
  }
  const reports = fix ? structured.reports : [];
  const allowed = ['review', 'security', 'performance', 'accessibility']
    .map(report => `openspec/changes/${args.name}/${report}.md`);
  if (!Array.isArray(reports) || (fix && !reports.includes(allowed[0])) ||
      reports.some(report => !allowed.includes(report)) || new Set(reports).size !== reports.length) {
    throw new Error('Only Deep Review fix takes a JSON array of unique, scoped report paths');
  }
  return { expert, publication, publicationSource: source, target, reports };
}

function commandImplement(verb, args) {
  const api = require('../sai-state/implement-open.js');
  const detectorPath = DETECTOR_CANDIDATES.find(candidate => fs.existsSync(candidate));
  if (!detectorPath) throw new Error('sai-state could not load change-document.js; tried: ' + DETECTOR_CANDIDATES.join(', '));
  const tool = file => require(path.join(path.dirname(detectorPath), file));
  const tempRoot = loadTempRoot();
  let input;
  try {
    if (!require(detectorPath).isChangeName(args.name)) throw new Error('Expected a kebab-case change name');
    if (tempRoot.harnessFromInstalledPath(__filename) !== args.harness) throw new Error('--harness must match this CLI layout');
    input = implementInput(verb, args);
  } catch (error) {
    usageFailure(verb, `${verb}: ${error.message}`);
    process.exitCode = 2;
    return;
  }
  const id = deriveUuidFromKey(`implement-${args.name}`);
  try {
    if (args.id && args.id !== id) throw new StoreConflictError('The held id does not match the change');
    const machine = registry.get('implement-run@1');
    const root = tempRoot.resolveTempRoot(args.harness, { create: false });
    const readSettings = options => {
      try { return tool('project-settings.js').readSettings(options); } catch (error) {
        return { values: {}, warnings: [error.message] };
      }
    };
    const identity = api.gitIdentity(args.cwd);
    const load = () => {
      try { return readSessionRecord(id, { strict: true, create: false }).record; } catch (error) {
        throw error.code === 'STORE_CONFLICT' ? error : api.preservedRefusal(error.message);
      }
    };
    const tokenFor = record => api.digest(JSON.stringify([id, identity, record]));

    function inspect(record, resolve) {
      const machines = stateByMachineMap(record);
      const entry = machines[machine.machineId];
      if ((record && (record.stateByMachine !== machines || record.stateVersion !== STATE_VERSION)) ||
          (Object.hasOwn(machines, machine.machineId) &&
            (!['idle', 'running', 'escalated', 'completed', 'stopped'].includes(entry?.state?.stage) ||
             Object.entries(machine.initialState).some(([field, initial]) => {
               const value = entry.state[field];
               if (value === undefined) return false;
               if (Array.isArray(initial)) return !Array.isArray(value) || value.some(item => typeof item !== 'string');
               return typeof initial === 'string' && typeof value !== 'string';
             })))) {
        throw api.preservedRefusal('The saved Implement state is unreadable; its file was left in place');
      }
      const state = machine.project(entry ? entry.state : machine.initialState);
      const inspected = api.inspectImplement({ args, identity, record, state, root, readSettings: resolve ? readSettings : null });
      if (args.generation && (inspected.result.generation !== args.generation ||
        inspected.result.run.build_owner !== args.caller || record.implementBinding.branch !== identity.branch)) {
        throw new StoreConflictError('The held run generation, owner, or branch changed');
      }
      if (verb === 'implement-inspect' && args.generation) {
        api.verifyReportDirectory(inspected, root, tool('subagent-reports.js'));
      }
      return { state, inspected };
    }

    const initial = load();
    const inspection = tokenFor(initial);
    if (args.inspection && args.inspection !== inspection) throw new StoreConflictError('The inspected session or Git checkout changed');
    const { state, inspected } = inspect(initial, verb === 'implement-inspect' && !args.generation);
    if (verb === 'implement-inspect') {
      writeResponse({ ok: true, id, inspection, ...inspected.result });
      process.exitCode = 0;
      return;
    }
    const payload = withSessionClaim(id, () => {
      function assertCurrent() {
        const now = api.gitIdentity(args.cwd);
        if (JSON.stringify(now) !== JSON.stringify(identity) || tokenFor(load()) !== inspection) {
          throw new StoreConflictError('The inspected session or Git checkout changed');
        }
      }
      assertCurrent();
      const context = {
        args, input, machine, root: tempRoot.resolveTempRoot(args.harness, { create: false }),
        identity, state, inspected, record: initial, tempRoot, transfer: tool('subagent-reports.js'),
        runRestore: tool('test-select.js').runRestore, assertCurrent,
        commit(nextState, binding, { resetSteps }) {
          assertCurrent();
          const current = resetSteps ? recordWithResets(initial, ['red-steps@1', 'green-steps@1']
            .map(key => ({ key, mod: registry.get(key) }))) : initial;
          const next = machine.project(nextState);
          return persistMachineOutcome(id, current, machine.machineId, nextState, '', {
            stage: next.run.status, next: next.next, run: next.run, budgets: next.budgets,
          }, { implementBinding: binding }).saved;
        },
      };
      if (verb === 'implement-discard') {
        const retired = api.discardImplement(context);
        return {
          ...inspect(retired.saved, true).inspected.result, inspection: tokenFor(retired.saved),
          unsquashed: retired.commits, cleanup_warnings: retired.warnings,
        };
      }
      const { saved, ...opening } = api.openImplement(context);
      const next = machine.project(stateByMachineMap(saved)[machine.machineId].state);
      return { ...opening, generation: saved.implementBinding.invocation, run: next.run, budgets: next.budgets };
    });
    writeResponse({ ok: true, id, ...payload });
    process.exitCode = 0;
  } catch (error) {
    let directory = null;
    if (error.preserved) { try { directory = sessionDir({ create: false }); } catch { directory = null; } }
    const detail = directory
      ? `${error.message}. Preserved session file: ${path.join(directory, `${id}.json`)}. Finish the run from the worktree that owns it, or, after checking it, move or delete that file and rerun.`
      : error.message;
    writeResponse({ ok: false, error: error.code === 'STORE_CONFLICT' ? error.code : 'IMPLEMENT_START_FAILED', detail });
    process.exitCode = 1;
  }
}

function commandPlanOpen({ name, harness, cwd }) {
  try {
    // Both layouts put the transfer API beside the document tool.
    const detectorPath = DETECTOR_CANDIDATES.find(candidate => fs.existsSync(candidate));
    if (!detectorPath) throw new Error('sai-state could not load change-document.js; tried: ' + DETECTOR_CANDIDATES.join(', '));
    if (!require(detectorPath).isChangeName(name)) {
      usageFailure('plan-open', 'plan-open requires a kebab-case change name');
      process.exitCode = 2;
      return;
    }
    const tempRoot = loadTempRoot();
    if (detectorPath === DETECTOR_CANDIDATES[0] && tempRoot.harnessFromInstalledPath(__filename) !== harness) {
      usageFailure('plan-open', 'plan-open --harness must match this installed CLI');
      process.exitCode = 2;
      return;
    }
    const transfer = require(path.join(path.dirname(detectorPath), 'subagent-reports.js'));
    const machine = registry.get('plan-run@1');
    const id = deriveUuidFromKey(`plan-${name}`);
    const { record } = readSessionRecord(id, { strict: true });
    const machines = stateByMachineMap(record);
    const entry = machines[machine.machineId];
    if ((record?.stateByMachine !== undefined && record.stateByMachine !== machines) ||
        (Object.hasOwn(machines, machine.machineId) && !['idle', 'running', 'escalated', 'completed', 'stopped'].includes(entry?.state?.stage))) {
      throw new Error('The saved Plan state is unreadable; its file was left in place');
    }
    let revision = revisionOf(record);
    const opened = require('../sai-state/plan-open.js').openPlan({
      name, harness, cwd, tempRoot, transfer,
      state: machine.project(entry ? entry.state : machine.initialState),
      assertCurrent() {
        if (peekRevision(id) !== revision) throw new StoreConflictError('The session changed during Plan opening');
      },
      emit(event) {
        const { payload, code } = runEmit(id, machine.machineId, () => ({ event }), null, revision);
        if (code !== 0 || payload.rejected) {
          throw Object.assign(new Error(payload.detail || payload.rejected || payload.error), { code: payload.error });
        }
        revision += 1;
        return payload;
      },
    });
    writeResponse({ ok: true, id, ...opened });
    process.exitCode = 0;
  } catch (error) {
    writeResponse({ ok: false, error: error.code === 'STORE_CONFLICT' ? error.code : 'PLAN_OPEN_FAILED', detail: error.message });
    process.exitCode = 1;
  }
}

function commandPlanClose({ name, harness, cwd, 'run-dir': runDir, outcome }) {
  try {
    // Both layouts put the transfer API beside the document tool.
    const detectorPath = DETECTOR_CANDIDATES.find(candidate => fs.existsSync(candidate));
    if (!detectorPath) throw new Error('sai-state could not load change-document.js; tried: ' + DETECTOR_CANDIDATES.join(', '));
    if (!require(detectorPath).isChangeName(name)) {
      usageFailure('plan-close', 'plan-close requires a kebab-case change name');
      process.exitCode = 2;
      return;
    }
    const tempRoot = loadTempRoot();
    if (detectorPath === DETECTOR_CANDIDATES[0] && tempRoot.harnessFromInstalledPath(__filename) !== harness) {
      usageFailure('plan-close', 'plan-close --harness must match this installed CLI');
      process.exitCode = 2;
      return;
    }
    const transfer = require(path.join(path.dirname(detectorPath), 'subagent-reports.js'));
    const { PlanCloseError, closePlan } = require('../sai-state/plan-close.js');
    const machine = registry.get('plan-run@1');
    const id = deriveUuidFromKey(`plan-${name}`);
    const loaded = readSessionRecord(id, { strict: true });
    const record = loaded.record;
    // An opening failure writes no session and closes none: a close never reaches
    // a run this change name did not open.
    if (!record) throw new PlanCloseError('No plan session exists for this change; an opening failure leaves nothing to close.');
    const machines = stateByMachineMap(record);
    const entry = machines[machine.machineId];
    if ((record.stateByMachine !== undefined && record.stateByMachine !== machines) ||
        (Object.hasOwn(machines, machine.machineId) && !['idle', 'running', 'escalated', 'completed', 'stopped'].includes(entry?.state?.stage))) {
      throw new Error('The saved Plan state is unreadable; its file was left in place');
    }
    let revision = revisionOf(record);
    const projected = machine.project(entry ? entry.state : machine.initialState);
    const closed = closePlan({
      run: projected.run,
      budgets: projected.budgets,
      name, harness, cwd, runDir, outcome, tempRoot, transfer,
      importMarker: require(path.join(path.dirname(detectorPath), 'issue-import.js')).PROVENANCE,
      sessionPath: sessionFile(id),
      assertCurrent() {
        if (peekRevision(id) !== revision) throw new StoreConflictError('The session changed during Plan closing');
      },
      emit(event) {
        const { payload, code } = runEmit(id, machine.machineId, () => ({ event }), null, revision);
        if (code !== 0 || payload.rejected) {
          throw new PlanCloseError(payload.detail || payload.rejected || payload.error,
            payload.error === 'STORE_CONFLICT' ? 'STORE_CONFLICT' : 'PLAN_CLOSE_REFUSED');
        }
        revision += 1;
        return payload;
      },
      resetStepMachines() {
        const current = readSessionRecord(id, { strict: true }).record;
        const targets = [];
        for (const key of Object.keys(stateByMachineMap(current))) {
          if (!['spec-steps@1', 'design-steps@1', 'red-steps@1'].includes(key)) continue;
          let mod = null;
          try { mod = registry.get(key); } catch (error) { mod = null; }
          if (mod && mod.initialState) targets.push({ key, mod });
        }
        if (targets.length === 0) return [];
        writeSessionFile(id, recordWithResets(current, targets), revision);
        revision += 1;
        sessions.delete(id);
        return targets.map(target => target.key);
      },
      closeSession() {
        return withSessionClaim(id, () => {
          if (peekRevision(id) !== revision) throw new StoreConflictError('The session changed during Plan closing');
          fs.unlinkSync(sessionFile(id));
          sessions.delete(id);
          return true;
        });
      },
    });
    writeResponse({ ok: true, id, ...closed });
    process.exitCode = 0;
  } catch (error) {
    const { PlanCloseError } = require('../sai-state/plan-close.js');
    const code = error.code === 'STORE_CONFLICT' ? 'STORE_CONFLICT' : (error instanceof PlanCloseError ? 'PLAN_CLOSE_REFUSED' : 'PLAN_CLOSE_FAILED');
    writeResponse({ ok: false, error: code, detail: error.message });
    process.exitCode = 1;
  }
}

// The installed copy and the source checkout both put the transfer API beside the document tool;
// a merge verb run from an installed copy must name the harness that installed it.
function mergeTools(verb, harness) {
  const detectorPath = DETECTOR_CANDIDATES.find(candidate => fs.existsSync(candidate));
  if (!detectorPath) throw new Error('sai-state could not load change-document.js; tried: ' + DETECTOR_CANDIDATES.join(', '));
  const tempRoot = loadTempRoot();
  if (detectorPath === DETECTOR_CANDIDATES[0] && tempRoot.harnessFromInstalledPath(__filename) !== harness) {
    usageFailure(verb, `${verb} --harness must match this installed CLI`);
    process.exitCode = 2;
    return null;
  }
  return { tempRoot, transfer: require(path.join(path.dirname(detectorPath), 'subagent-reports.js')) };
}

// The merge-run@1 session of one key: its id, the projected run view, and the revision a write must match.
function mergeSession(key) {
  const machine = registry.get('merge-run@1');
  const id = deriveUuidFromKey(key);
  const { record } = readSessionRecord(id, { strict: true });
  const machines = stateByMachineMap(record);
  const entry = machines[machine.machineId];
  if ((record?.stateByMachine !== undefined && record.stateByMachine !== machines) ||
      (Object.hasOwn(machines, machine.machineId) && !['idle', 'running', 'escalated', 'completed', 'stopped'].includes(entry?.state?.stage))) {
    throw new Error('The saved merge state is unreadable; its file was left in place');
  }
  return { id, record, run: machine.project(entry ? entry.state : machine.initialState).run, revision: revisionOf(record) };
}

function mergeEmit(session, event) {
  const { payload, code } = runEmit(session.id, 'merge-run@1', () => ({ event }), null, session.revision);
  if (code !== 0 || payload.rejected) throw Object.assign(new Error(payload.detail || payload.rejected || payload.error), { code: payload.error });
  session.revision += 1;
  return payload;
}

function commandMergeOpen(named) {
  try {
    const worktreeId = named['worktree-id'];
    if (typeof worktreeId !== 'string' || !/^[0-9a-f]{16}$/.test(worktreeId)) {
      usageFailure('merge-open', 'merge-open requires the --worktree-id of merge.js preflight (16 hex characters)');
      process.exitCode = 2;
      return;
    }
    const branch = typeof named.branch === 'string' && named.branch.trim() ? named.branch.trim() : null;
    if (branch && /[\r\n\0]/.test(branch)) {
      usageFailure('merge-open', 'merge-open --branch must be one line');
      process.exitCode = 2;
      return;
    }
    const tools = mergeTools('merge-open', named.harness);
    if (!tools) return;
    const opened = require('../sai-state/merge-open.js').openMerge({
      branch, worktreeId, harness: named.harness, cwd: named.cwd, simulation: typeof named.simulation === 'string' ? named.simulation : null,
      autostash: named.autostash === true, tempRoot: tools.tempRoot,
      sessionOf: name => mergeSession(`merge-${worktreeId}-${name}`),
      emit: mergeEmit,
    });
    writeResponse({ ok: true, ...opened });
    process.exitCode = 0;
  } catch (error) {
    writeResponse({ ok: false, error: error.code === 'STORE_CONFLICT' ? error.code : 'MERGE_OPEN_FAILED', detail: error.message });
    process.exitCode = 1;
  }
}

function commandMergeClose(named) {
  try {
    if (!isSessionId(named.id)) {
      usageFailure('merge-close', `merge-close: ${new SessionIdError(named.id).message}`);
      process.exitCode = 2;
      return;
    }
    const tools = mergeTools('merge-close', named.harness);
    if (!tools) return;
    const machine = registry.get('merge-run@1');
    const loaded = readSessionRecord(named.id, { strict: true });
    if (!loaded.record) throw new Error('No merge session exists under this id: use the run-state.md fallback');
    const machines = stateByMachineMap(loaded.record);
    const entry = machines[machine.machineId];
    if (!entry) throw new Error('The session holds no merge-run@1 state');
    const session = { id: named.id, revision: revisionOf(loaded.record) };
    const closed = require('../sai-state/merge-close.js').closeMerge({
      outcome: named.outcome, harness: named.harness, run: machine.project(entry.state).run,
      tempRoot: tools.tempRoot, transfer: tools.transfer,
      emit: event => mergeEmit(session, event),
      closeSession() {
        return withSessionClaim(named.id, () => {
          if (peekRevision(named.id) !== session.revision) throw new StoreConflictError('The session changed during merge closing');
          fs.unlinkSync(sessionFile(named.id));
          sessions.delete(named.id);
          return true;
        });
      },
    });
    writeResponse({ ok: true, id: named.id, ...closed });
    process.exitCode = 0;
  } catch (error) {
    writeResponse({ ok: false, error: error.code === 'STORE_CONFLICT' ? error.code : 'MERGE_CLOSE_FAILED', detail: error.message });
    process.exitCode = 1;
  }
}

function commandReset(id, machineIdArg) {
  if (!id || !machineIdArg) {
    usageFailure('reset', 'reset requires <id> <machineId>');
    process.exitCode = 2;
    return;
  }

  const loaded = readSessionRecord(id);
  const record = loaded.record;
  const loadWarnings = loaded.warnings;

  const parsed = envelope.parseTarget(machineIdArg);
  if (!parsed) {
    const payload = withWarnings({ error: 'INVALID_EVENT' }, loadWarnings);
    writeResponse(payload);
    process.exitCode = 1;
    return;
  }

  const targetId = parsed.key;
  let mod = null;
  try { mod = registry.get(targetId); } catch (err) { mod = null; }
  if (!mod) {
    const payload = withWarnings({ error: 'UNKNOWN_MACHINE' }, loadWarnings);
    writeResponse(payload);
    process.exitCode = 1;
    return;
  }

  // Reset just this machine to its initial state; siblings stay as read.
  const merged = recordWithResets(record, [{ key: targetId, mod }]);

  try {
    writeSessionFile(id, merged, revisionOf(record));
  } catch (err) {
    writeResponse(storeFailure(err, loadWarnings));
    process.exitCode = 1;
    return;
  }

  // Clear from in-memory cache as well
  sessions.delete(id);

  // Step machines also return the pointer for their first filed step, so the
  // coordinator can send it with the task in the creation message and the worker
  // reports the fileless first step and that step in one progress event.
  // Additive: machines without `firstFiled` keep the `{reset}` response.
  const response = { reset: machineIdArg };
  if (typeof mod.firstFiled === 'function') {
    try {
      const first = mod.firstFiled();
      if (first && typeof first.stage === 'string' && first.next && typeof first.next.follow === 'string' && typeof first.next.hint === 'string') {
        response.stage = first.stage;
        response.next = { follow: first.next.follow, hint: first.next.hint };
      }
    } catch (err) {}
  }

  const payload = withWarnings(response, loadWarnings);
  writeResponse(payload);
  process.exitCode = 0;
}

function commandClose(id) {
  if (!id) {
    usageFailure('close', 'close requires <id>');
    process.exitCode = 2;
    return;
  }

  const target = sessionFile(id);
  try {
    if (fs.existsSync(target)) withSessionClaim(id, () => fs.unlinkSync(target));
  } catch (err) {
    if (err.code !== 'ENOENT') {
      process.stderr.write('close failed: ' + err.message + '\n');
      process.exitCode = 2;
      return;
    }
  }

  sessions.delete(id);
  writeResponse({ closed: id });
  process.exitCode = 0;
}

const SS = 'node bin/sai-state.js';
const EXAMPLE_SESSION_ID = '11111111-1111-4111-8111-111111111111';
const EMIT_EVENT_EXAMPLE = `${SS} emit --note "start the implementation run" ${EXAMPLE_SESSION_ID} implement-run@1 --input-file event.json`;
const EMIT_PROGRESS_EXAMPLE = `${SS} emit --note "advance the review step" ${EXAMPLE_SESSION_ID} review-steps@1 --progress --input-file progress.json`;
const NOTE_FLAG = '--note <text> is optional and display-only: it changes no event, report reference, or state.';
const EMIT_SOURCES = { '--note': { once: true }, '--input-file': { once: true }, '--set': true, '--add': true, '--set-path': true, '--progress': false,
  '--report-dir': { once: true }, '--report-file': { once: true }, '--report-hash': { once: true },
  '--document-file': true, '--verdicts-file': true, '--amend': { once: true }, '--change-verdicts-file': { once: true },
  '--ready-to-propose': true, '--block-file': true };

const IMPLEMENT_REQUIRED = ['--name', '--harness', '--cwd', '--caller'];
const IMPLEMENT_ARGS = '--name <change-name> --harness <claude|opencode> --cwd <project-root> --caller <build|deep-review>';
const IMPLEMENT_FLAGS = {
  '--note': { once: true }, '--name': { once: true }, '--harness': { once: true, values: ['claude', 'opencode'] },
  '--cwd': { once: true }, '--caller': { once: true, values: ['build', 'deep-review'] },
};
const IMPLEMENT_ANSWERS = {
  '--publication': { once: true, values: ['yes', 'no', 'draft'] }, '--expert': { once: true, values: ['no', 'auto', 'ask'] },
};
const EXAMPLE_INSPECTION = 'a'.repeat(64);
const BUILD_AUTHORIZATION_EXAMPLE = `${SS} build-open --note "open with held publication target" --name my-change --harness claude --cwd . --caller build --id ${EXAMPLE_SESSION_ID} --phase build --inspection ${EXAMPLE_INSPECTION} --expert no --publication draft --publication-source fresh --input-file authorization.json`;
const REVIEW_FIX_EXAMPLE = `${SS} build-open --note "open scoped fixes" --name my-change --harness opencode --cwd . --caller deep-review --id ${EXAMPLE_SESSION_ID} --phase fix --generation ${EXAMPLE_INSPECTION} --expert auto --input-file reports.json`;

const USAGE = {
  notes: [
    'Run --help <machineId> (for example --help explore-idea@1) for a machine\'s intents, events, and rejections.',
    'Every stdout JSON response carries received_at as its first key. A usage error exits 2 and changes no state.',
    'A machine error exits 1 with {error, next}: INVALID_EVENT (a missing @version or a transition the machine refuses; reason EVENT_UNPARSEABLE',
    '  when the input cannot be parsed, DOCUMENT_READ_FAILED for an unreadable document file), UNKNOWN_MACHINE, or VERSION_MISMATCH.',
    'A store write that does not complete exits 1 with no stage or next: STORE_WRITE_FAILED (detail carries the error; the file keeps its',
    '  previous state) or STORE_CONFLICT (another writer changed the session file between this verb\'s read and its write; nothing written).',
    'An unparseable session file is renamed to <session-file>.corrupt (.corrupt.1 … when taken) and the verb continues from the initial',
    '  state; its response carries warnings [SESSION_FILE_CORRUPT] and corrupt_file.',
  ],
  subcommands: {
    'implement-inspect': {
      usage: [`${SS} implement-inspect [--note <text>] ${IMPLEMENT_ARGS} [--publication <yes|no|draft>] [--expert <no|auto|ask>] [--generation <held-generation>]`],
      notes: ['Read-only. Returns the stable implement-{name} id, inspection token, run, budgets, generation and continuity (new, retry, start-over or conflict). An absent session gives the initial view; invalid or foreign state is left in place, and the refusal detail names the preserved session file.',
        'Forward parsed answer flags when present: Build takes --publication and --expert, Deep Review takes --expert only. For a non-conflict it returns answers with value and source (flag, recorded on a retry, or setting; setting includes key: pr.publishAfterRun and expert.build for Build, expert.deepReview for Deep Review), the questions still pending in order, differing flag replacements (previous and value), and settings warnings/notices. A recorded publication answer includes its matching authorized_target or null.',
        'Use --generation without answer flags to verify the held run on resumption; this skips answer resolution.', NOTE_FLAG],
      examples: [`${SS} implement-inspect --note "inspect build ownership" --name my-change --harness claude --cwd . --caller build --publication no`,
        `${SS} implement-inspect --note "inspect the deep review run" --name my-change --harness opencode --cwd . --caller deep-review --expert ask`],
      flags: { ...IMPLEMENT_FLAGS, ...IMPLEMENT_ANSWERS, '--generation': { once: true } },
      required: IMPLEMENT_REQUIRED, positionals: { max: 0 },
    },
    'implement-discard': {
      usage: [`${SS} implement-discard [--note <text>] ${IMPLEMENT_ARGS} --id <held-id> --inspection <held-inspection> --confirm discard [--publication <yes|no|draft>] [--expert <no|auto|ask>]`],
      notes: ['Only after explicit native discard consent. Restores swaps and retires the inspected conflict before removing verified owned resources. Does not change branch history.',
        'On success reuse the returned inspection and answers as for implement-inspect. Report unsquashed and cleanup_warnings. A restore failure names the record and stops retirement.', NOTE_FLAG],
      examples: [`${SS} implement-discard --note "retire the conflicting build" --name my-change --harness claude --cwd . --caller deep-review --id ${EXAMPLE_SESSION_ID} --inspection ${EXAMPLE_INSPECTION} --confirm discard`],
      flags: { ...IMPLEMENT_FLAGS, ...IMPLEMENT_ANSWERS, '--id': { once: true }, '--inspection': { once: true }, '--confirm': { once: true, values: ['discard'] } },
      required: [...IMPLEMENT_REQUIRED, '--id', '--inspection', '--confirm'], positionals: { max: 0 },
    },
    'build-open': {
      usage: [`${SS} build-open [--note <text>] ${IMPLEMENT_ARGS} --id <held-id> --phase <build|prepare|fix> --expert <no|auto|ask> [--inspection <held-inspection>] [--generation <held-generation>] [--publication <yes|no|draft|skip> --publication-source <fresh|recorded>] [--input-file <path>]`],
      notes: ['Build uses phase build and the held inspection, with its settled publication and expert choices. skip leaves publication unrecorded (unreadable or detached HEAD with publication pending). A recorded answer can only reuse saved evidence: --publication-source recorded only when implement-inspect\'s publication source is recorded; a flag, setting or question answer is fresh. For a fresh positive choice with evidence, the input file contains only {"authorized_target": <held object from to-pr.js authorization-target>}.',
        'Deep Review uses phase prepare with the held inspection to bind its ownership and base before review commits; no input file. Phase fix takes that prepared generation and an input file like {"reports":["openspec/changes/my-change/review.md"]}; include the review and any other scoped report paths, relative to the project root. Neither phase takes publication.',
        'Success returns id, generation, run (including both directory references), budgets, continuity, mode (fresh or recovered), report_dir, authorized_target, unsquashed and, for Build, answers_file: answers.txt in the build directory, rewritten on every opening with one `field: previous → new (flag)` line per flag that replaced an answer the same run recorded, and empty when none did (null with a warning when it could not be written). Stop before dispatch on failure; no partial opening becomes ready.', NOTE_FLAG],
      examples: [`${SS} build-open --note "open build and implementation" --name my-change --harness claude --cwd . --caller build --id ${EXAMPLE_SESSION_ID} --phase build --inspection ${EXAMPLE_INSPECTION} --expert no --publication no --publication-source fresh`,
        BUILD_AUTHORIZATION_EXAMPLE,
        `${SS} build-open --note "bind the review run" --name my-change --harness opencode --cwd . --caller deep-review --id ${EXAMPLE_SESSION_ID} --phase prepare --inspection ${EXAMPLE_INSPECTION} --expert auto`,
        REVIEW_FIX_EXAMPLE],
      content: [
        { invocation: BUILD_AUTHORIZATION_EXAMPLE, text: JSON.stringify({ authorized_target: {
          provider: 'github', host: 'github.com', repository_id: 42, source: 'topic', base: 'main', remote: 'origin',
          push_url: 'git@github.com:example/repo.git',
        } }, null, 2) },
        { invocation: REVIEW_FIX_EXAMPLE, text: JSON.stringify({ reports: ['openspec/changes/my-change/review.md'] }, null, 2) },
      ],
      flags: {
        ...IMPLEMENT_FLAGS, ...IMPLEMENT_ANSWERS, '--id': { once: true }, '--inspection': { once: true }, '--generation': { once: true },
        '--phase': { once: true, values: ['build', 'prepare', 'fix'] }, '--input-file': { once: true },
        '--publication': { once: true, values: ['yes', 'no', 'draft', 'skip'] },
        '--publication-source': { once: true, values: ['fresh', 'recorded'] },
      },
      required: [...IMPLEMENT_REQUIRED, '--id', '--phase', '--expert'], positionals: { max: 0 },
    },
    'plan-open': {
      usage: [`${SS} plan-open [--note <text>] --name <change-name> --harness <claude|opencode> --cwd <project-root>`],
      notes: ['With one writer per change, opens or recovers the stable plan-{name} session. Run once per invocation.',
        'Success: {ok, id, mode: fresh|recovered, stage, run, budgets, report_dir, research_dir, research_warning}.',
        'research_dir and research_warning are each a string or null. A recovered escalation stays pending.',
        'Failure exits 1 with {ok: false, error, detail}. If active state cannot be recovered safely, it is left in place.', NOTE_FLAG],
      examples: [`${SS} plan-open --note "open the plan run" --name my-change --harness claude --cwd .`,
        `${SS} plan-open --name my-change --harness opencode --cwd .`],
      flags: { '--note': { once: true }, '--name': { once: true }, '--harness': { once: true, values: ['claude', 'opencode'] }, '--cwd': { once: true } },
      required: ['--name', '--harness', '--cwd'],
      positionals: { max: 0 },
    },
    'plan-close': {
      usage: [`${SS} plan-close [--note <text>] --name <change-name> --harness <claude|opencode> --cwd <project-root> --run-dir <run-dir> --outcome <completed|stopped|escalated|document-rejected>`],
      notes: ['Closes the run plan-open opened: emits the machine close, then follows the outcome matrix. Run once per invocation, after the reports, telemetry, and any authorized publication.',
        'Completed close requires both segment completions and the Plan stage checkpoint in the session.',
        'completed removes the run-owned run, report, and research directories; stopped keeps them. Both reset the step machines and close the session.',
        'escalated keeps the directories and the session, so a pending question can be asked again.',
        'document-rejected behaves as stopped, and removes the directories only when this invocation opened fresh and nothing was dispatched.',
        'It removes only directories the run recorded. An issue-import directory is released with issue-import.js release, and a caller-provided document is never touched.',
        'Success: {ok, id, outcome, state_outcome, cleanup: {removed, retained, residue}, machines_reset, session_closed}. Cleanup and session failures are residue in that success.',
        'A refusal, a crossed write, or an unreadable session exits 1 with {ok: false, error, detail}; nothing is removed then.', NOTE_FLAG],
      examples: [`${SS} plan-close --note "close the plan run" --name my-change --harness claude --cwd . --run-dir /tmp/claude-1000/sai/plan-my-change-abc123 --outcome completed`,
        `${SS} plan-close --name my-change --harness opencode --cwd . --run-dir /tmp/opencode/sai/plan-my-change-abc123 --outcome escalated`],
      flags: { '--note': { once: true }, '--name': { once: true }, '--harness': { once: true, values: ['claude', 'opencode'] }, '--cwd': { once: true }, '--run-dir': { once: true }, '--outcome': { once: true, values: ['completed', 'stopped', 'escalated', 'document-rejected'] } },
      required: ['--name', '--harness', '--cwd', '--run-dir', '--outcome'],
      positionals: { max: 0 },
    },
    'merge-open': {
      usage: [`${SS} merge-open [--note <text>] --worktree-id <id> --harness <claude|opencode> --cwd <project-root> [--branch <branch>] [--simulation <file>] [--autostash]`],
      notes: ['Opens the /sai-merge run of the session keyed merge-{worktree_id}-{branch} (worktree_id from merge.js preflight), once per invocation.',
        'With a merge or rebase in progress it creates nothing: it finds the branches pointing at the integrated commit (MERGE_HEAD, or the rebase onto) and answers',
        '  resumed {id, branch, store: present, run, run_dir, run_dir_status: present|gone} for a running or escalated run of --branch, owned {owner_branch, id} for another branch\'s run,',
        '  resumed {store: lost, run_dir} when no session holds it but the newest merge-* run directory of the temp root holds a provenance.json of --branch in this worktree',
        '  whose source_sha is the integrated commit, and no closed.txt (a run that merge-close or a stale close ended is never resumed), or foreign {branches}.',
        'Otherwise --branch is required. A running or escalated run is closed stopped (verdict stale-closed {id, run_dir, residue}; its run directory gets closed.txt, the simulation directory is removed).',
        'Any other stage opens fresh {id, run_dir, baseline, stash_base, simulation}: a temp-root run directory (prefix merge-), start, record simulation when given,',
        '  stash-base.txt (refs/stash or none) with --autostash, and baseline-dirty.txt (git status --porcelain), the dirty git state.',
        'It owns the simulation directory: an opening failure removes it and the run directory, closes a started run stopped, and exits 1 with {ok: false, error, detail}.', NOTE_FLAG],
      examples: [`${SS} merge-open --note "open the merge run" --worktree-id 0123456789abcdef --harness claude --cwd . --branch feature --simulation /tmp/claude-1000/sai/merge-simulation-abc123/simulation.json --autostash`,
        `${SS} merge-open --worktree-id 0123456789abcdef --harness opencode --cwd .`],
      flags: { '--note': { once: true }, '--worktree-id': { once: true }, '--harness': { once: true, values: ['claude', 'opencode'] }, '--cwd': { once: true },
        '--branch': { once: true }, '--simulation': { once: true }, '--autostash': false },
      required: ['--worktree-id', '--harness', '--cwd'],
      positionals: { max: 0 },
    },
    'merge-close': {
      usage: [`${SS} merge-close [--note <text>] --id <session-id> --outcome <completed|stopped|escalated> --harness <claude|opencode> --cwd <project-root>`],
      notes: ['Closes the run merge-open opened: emits close with the outcome, then closes the session.',
        'completed removes the run directory, the directory of each recorded simulation, and each recorded report directory with its .retired copy;',
        '  stopped and escalated keep them and write the outcome to <run-dir>/closed.txt, so merge-open never resumes the run.',
        'It removes no other directory of the SAI temp root. Success: {ok, id, outcome, cleanup: {removed, retained, residue}, session_closed}; a failed removal is residue, never a failure.',
        'A missing or unreadable session, or a refused close, exits 1 with {ok: false, error, detail} and removes nothing.', NOTE_FLAG],
      examples: [`${SS} merge-close --note "close the merge run" --id ${EXAMPLE_SESSION_ID} --outcome completed --harness claude --cwd .`,
        `${SS} merge-close --id ${EXAMPLE_SESSION_ID} --outcome escalated --harness opencode --cwd .`],
      flags: { '--note': { once: true }, '--id': { once: true }, '--outcome': { once: true, values: ['completed', 'stopped', 'escalated'] },
        '--harness': { once: true, values: ['claude', 'opencode'] }, '--cwd': { once: true } },
      required: ['--id', '--outcome', '--harness', '--cwd'],
      positionals: { max: 0 },
    },
    spawn: {
      usage: [`${SS} spawn [--note <text>] --key <stable-key> [--reset <machineId> ...]`],
      notes: ['Opens (or finds) the store session of the stable key and returns {received_at, id}; the same key always yields the same id.',
        'Each --reset puts that machine back at its initial state in the same write; the response lists them under reset.', NOTE_FLAG],
      examples: [`${SS} spawn --note "open the implement session" --key implement-my-change`,
        `${SS} spawn --note "open the exploration session" --key explore-my-chat --reset explore-idea@1 --reset explore-slice@1`],
      flags: { '--key': { once: true }, '--note': { once: true }, '--reset': true },
      lenient: true,
    },
    emit: {
      usage: [
        `${SS} emit [--note <text>] <id> <machineId> --input-file <path>`,
        `${SS} emit [--note <text>] <id> <machineId> --set <field>=<id> [--add <field>=<id> ...] [--set-path <field>="<path>"]`,
        `${SS} emit [--note <text>] <id> <machineId> --progress --report-dir <dir> --report-file <path>`,
        `${SS} emit [--note <text>] <id> <machineId> --progress --input-file <path>`,
        `${SS} emit [--note <text>] <id> explore-slice@1 --document-file <path> [--verdicts-file <path>] [--document-file <path> ...]`,
        `${SS} emit [--note <text>] <id> explore-slice@1 --amend <change-name> --document-file <path> [--verdicts-file <path>] [--change-verdicts-file <path>]`,
      ],
      notes: [
        'Each line is one shape of emit, and the shapes do not combine:',
        'Use the session ID returned by spawn and a payload that matches the selected machine.',
        '  --input-file: the event JSON is in the input file (`-` as a third argument reads stdin).',
        '  --set, --add, --set-path: an identifier event built from flags, with no input file.',
        '  --progress --report-dir --report-file: the progress report the coordinator received, read inside the directory and validated here.',
        '  --progress --input-file: the worker progress payload JSON is in the input file.',
        '  --document-file: one change document file per change, each optionally followed by its --verdicts-file.',
        '  --amend: the one amended change document of the named change; --change-verdicts-file (with --amend only) judges its hunks.',
        'A field name is a letter followed by letters, digits, or _; a --set or --add value matches [A-Za-z0-9][A-Za-z0-9._:-]*; a --set-path',
        '  value holds no ", $, backtick, or control character. A field named twice, or flags combined with --input-file, -, --progress, or',
        '  --document-file, is a usage error. Free text travels in an input file, read as UTF-8 with a leading BOM and surrounding whitespace',
        '  stripped; a missing, unreadable, or empty input file exits 2.',
        'An identifier emit returns {received_at, stage, next: {follow, hint}, rejected?, warnings?}, plus run when the machine has a run view.',
        'The progress emit returns validation {ok, action, kind, errors} (outcome in the reference form); exit 1 covers an invalid verdict',
        '  and a machine error alike: discriminate by validation.ok.',
        'The document emit and --amend return validation {ok, structural_ok, profile, documents: [{index, violations, flagged}], violations,',
        '  flagged, judgment: {ok, pending, violations, unknown, invalid}} (judgment.pending lists the flagged lines awaiting a verdict), plus the',
        '  dependency order on a dispatchable set. A non-dispatchable set exits 1 and records nothing; a Ready to Propose block answers',
        '  reason RETIRED_FORMAT; event JSON passed as an argument is a usage error.',
        '--amend of a stored document compares it with the stored text as change-document.js compare does (its --help holds the hunk and',
        '  change verdicts formats). Hunks without --change-verdicts-file exit 1 and record nothing, with reason AMEND_CHANGE_VERDICTS_REQUIRED,',
        '  hunks, and comparison_hash: judge each hunk and emit again with the verdicts file. An invalid verdicts file exits 1 with reason',
        '  AMEND_CHANGE_VERDICTS_INVALID and detail. An accepted amendment returns amend_kind: metadata (no hunks, or every hunk typographic)',
        '  or content.',
        NOTE_FLAG,
      ],
      examples: [
        EMIT_EVENT_EXAMPLE,
        `${SS} emit --note "record the green stage" implement-my-change implement-run@1 --set stage=green --add done=step-1`,
        `${SS} emit --note "advance the review step" review-my-change review-steps@1 --progress --report-dir /path/to/report-dir --report-file review-2.yaml`,
        EMIT_PROGRESS_EXAMPLE,
        `${SS} emit --note "register the change document" explore-session explore-slice@1 --document-file document.md --verdicts-file verdicts.json`,
        `${SS} emit --note "amend the change document" explore-session explore-slice@1 --amend my-change --document-file document.md`,
        `${SS} emit --note "amend the change document" explore-session explore-slice@1 --amend my-change --document-file document.md --change-verdicts-file change-verdicts.json`,
      ],
      content: [
        {
          invocation: EMIT_EVENT_EXAMPLE,
          text: JSON.stringify({ kind: 'start', dir: '/path/to/run-dir' }, null, 2),
        },
        {
          invocation: EMIT_PROGRESS_EXAMPLE,
          text: JSON.stringify({ event: 'progress', step_ids: ['review-intake'], changed_files: ['src/banner.js'] }, null, 2),
        },
      ],
      flags: EMIT_SOURCES,
      lenient: true,
    },
    block: {
      usage: [`${SS} block [--note <text>] <id> <change-name> [--export --harness <claude|opencode>]`],
      notes: ['Reads the stored change document of the change: {received_at, hash, text}. --export writes it to a private file for the named',
        '  harness (--harness required) and returns {received_at, hash, document_file, transfer_dir} without text.',
        'BLOCK_NOT_FOUND (exit 1) when the session, the stored documents, or that change name is absent; BLOCK_EXPORT_FAILED and its reason',
        '  when the export fails.', NOTE_FLAG],
      examples: [`${SS} block --note "export the change document" explore-session my-change --export --harness claude`],
      flags: { '--export': false, '--harness': true, '--note': { once: true } },
      lenient: true,
    },
    reset: {
      usage: [`${SS} reset [--note <text>] <id> <machineId>`],
      notes: ['Resets one machine of the session to its initial state and returns {received_at, reset}; a step machine also returns {stage, next}',
        '  for its first filed step.', NOTE_FLAG],
      examples: [`${SS} reset --note "reset the review step machine" review-my-change review-steps@1`],
      flags: { '--note': { once: true } },
      lenient: true,
    },
    close: {
      usage: [`${SS} close [--note <text>] <id>`],
      notes: ['Removes the session file and returns {received_at, closed}; the same id then starts from the initial state.', NOTE_FLAG],
      examples: [`${SS} close --note "close the implement session" implement-my-change`],
      flags: { '--note': { once: true } },
      lenient: true,
    },
  },
};

// `--help <machineId>`: the help of one machine, from the `HELP` descriptor its
// module exports beside its code (`sai-state/help.js` renders it). Any other
// `--help` is the usage block of `usage.js`.
function machineHelpOf(argv) {
  if (!argv.some((token) => token === '--help' || token === '-h')) return null;
  const machineId = argv.find((token) => registry.has(token));
  if (machineId === undefined) return null;
  const mod = registry.get(machineId);
  if (!mod.HELP) return null;
  return require('../sai-state/help.js').render(machineId, mod.HELP);
}

function main(argv) {
  usageKit = loadUsage();
  if (!usageKit) {
    process.stderr.write('sai-state could not load usage.js; tried: ' + USAGE_CANDIDATES.join(', ') + '\n');
    process.exitCode = 2;
    return;
  }
  const machineHelp = machineHelpOf(argv);
  if (machineHelp !== null) {
    process.stdout.write(machineHelp + '\n');
    return;
  }
  const guarded = usageKit.handle(USAGE, argv);
  if (guarded !== null) {
    process.exitCode = guarded;
    return;
  }
  const parsed = parseArgs(argv);
  if (parsed.flagError) {
    usageFailure(parsed.command !== null && Object.hasOwn(USAGE.subcommands, parsed.command) ? parsed.command : null, parsed.flagError);
    process.exitCode = 2;
    return;
  }
  if (parsed.command === 'spawn' && parsed.positional.length > 0) {
    usageFailure('spawn', 'spawn takes --key <stable-key> and no positional argument');
    process.exitCode = 2;
    return;
  }
  if (parsed.command === 'reset' && parsed.positional.length > 2) {
    usageFailure('reset', 'reset takes <id> <machineId> and no other argument');
    process.exitCode = 2;
    return;
  }
  if (parsed.command === 'close' && parsed.positional.length > 1) {
    usageFailure('close', 'close takes <id> and no other argument');
    process.exitCode = 2;
    return;
  }
  if (parsed.command === 'block' && parsed.positional.length > 2) {
    usageFailure('block', 'block takes <id> <change-name> and no other argument');
    process.exitCode = 2;
    return;
  }
  const implementCommands = ['implement-inspect', 'implement-discard', 'build-open'];
  if (['spawn', 'emit', 'reset', 'close', 'block', 'plan-open', 'plan-close', 'merge-open', 'merge-close', ...implementCommands].includes(parsed.command)) {
    const clock = loadReceivedAt();
    if (!clock || typeof clock.generateReceivedAt !== 'function') {
      process.stderr.write('sai-state could not load the received_at clock; tried: ' + RECEIVED_AT_CANDIDATES.join(', ') + '\n');
      process.exitCode = 2;
      return;
    }
    receivedAt = clock.generateReceivedAt();
  }
  if (['emit', 'reset', 'close', 'block'].includes(parsed.command)) {
    const sessionId = parsed.positional[0];
    if (sessionId !== undefined && !isSessionId(sessionId)) {
      usageFailure(parsed.command, parsed.command + ': ' + new SessionIdError(sessionId).message);
      process.exitCode = 2;
      return;
    }
  }
  if (parsed.command === 'spawn') {
    commandSpawn(parsed.named.key, parsed.resets);
    return;
  }
  if (implementCommands.includes(parsed.command)) {
    if (parsed.named.id !== undefined && !isSessionId(parsed.named.id)) {
      usageFailure(parsed.command, `${parsed.command}: ${new SessionIdError(parsed.named.id).message}`);
      process.exitCode = 2;
      return;
    }
    commandImplement(parsed.command, parsed.named);
    return;
  }
  if (parsed.command === 'plan-open') {
    commandPlanOpen(parsed.named);
    return;
  }
  if (parsed.command === 'plan-close') {
    commandPlanClose(parsed.named);
    return;
  }
  if (parsed.command === 'merge-open') {
    commandMergeOpen(parsed.named);
    return;
  }
  if (parsed.command === 'merge-close') {
    commandMergeClose(parsed.named);
    return;
  }
  if (parsed.command === 'emit' && parsed.eventFlags.length > 0) {
    commandEmitFlags(parsed);
    return;
  }
  if (parsed.command === 'emit' && (parsed.named['ready-to-propose'] !== undefined || parsed.named['block-file'] !== undefined)) {
    usageFailure('emit', 'emit --ready-to-propose and --block-file are retired: the Ready to Propose block is a retired format. Send the change documents as: ' + EMIT_DOCUMENTS_FORM);
    process.exitCode = 2;
    return;
  }
  if (parsed.command === 'emit' && parsed.named['change-verdicts-file'] !== undefined && parsed.documents.length === 0) {
    usageFailure('emit', '--change-verdicts-file is accepted only with --amend: ' + EMIT_AMEND_FORM);
    process.exitCode = 2;
    return;
  }
  if (parsed.command === 'emit' && (parsed.documents.length > 0 || parsed.orphanVerdicts)) {
    if (parsed.named.progress !== undefined) {
      usageFailure('emit', '--document-file cannot be combined with --progress');
      process.exitCode = 2;
      return;
    }
    commandEmitDocuments(parsed.positional[0], parsed.positional[1], parsed.positional[2], parsed.positional.slice(3), parsed.named.amend, parsed.documents, parsed.orphanVerdicts, parsed.named['input-file'], parsed.named['change-verdicts-file']);
    return;
  }
  if (parsed.command === 'emit' && parsed.named.progress === true) {
    commandEmitProgress(parsed.positional[0], parsed.positional[1], parsed.positional[2], parsed.positional.slice(3), parsed.named['input-file'], {
      'report-dir': parsed.named['report-dir'],
      'report-file': parsed.named['report-file'],
      'report-hash': parsed.named['report-hash'],
    });
    return;
  }
  if (parsed.command === 'emit') {
    commandEmit(parsed.positional[0], parsed.positional[1], parsed.positional[2], parsed.positional.slice(3), parsed.named['input-file']);
    return;
  }
  if (parsed.command === 'reset') {
    commandReset(parsed.positional[0], parsed.positional[1]);
    return;
  }
  if (parsed.command === 'close') {
    commandClose(parsed.positional[0]);
    return;
  }
  if (parsed.command === 'block') {
    if (parsed.named.export !== undefined && (parsed.named.export !== true || !['claude', 'opencode'].includes(parsed.named.harness))) {
      usageFailure('block', 'block --export requires --harness <claude|opencode>');
      process.exitCode = 2;
      return;
    }
    commandBlock(parsed.positional[0], parsed.positional[1], parsed.named.export === true, parsed.named.harness);
    return;
  }
  process.stderr.write(usageKit.render(USAGE) + '\n');
  process.exitCode = 2;
}

module.exports = { USAGE, sessionFile, sessionDir, isSessionId, isUuidv4, STATE_VERSION, entryRev, stateByMachineMap, unionDoneInCanonicalOrder, persistMachineOutcome, normalizeEventText, parseEventText, implementInput };
if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    // A missing or unsafe temp root is a blocker with its own message, not a crash.
    if (!(err && err.code && /^(TEMP_ROOT_|SESSION_ID_INVALID)/.test(err.code))) throw err;
    process.stderr.write('sai-state: ' + err.message + '\n');
    process.exitCode = 2;
  }
}
