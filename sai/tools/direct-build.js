#!/usr/bin/env node

'use strict';

// direct-build — the deterministic mechanics of the Direct Build implementer start, in two calls around the steps that
// need model judgment (sai/commands/explore/direct-build-coordinator.md § Start and Step 1).
//
//   prepare  exports the change document (explore caller), verifies it, opens the run directory, records the `start` event,
//            and reads `expert.build`. The model then resolves the expert question and the backlog assignment.
//   launch   takes the slice snapshot and the dirty baseline, opens the implementer report directory, records the run state,
//            writes the creation message, and takes the no-commit-guard snapshot as its last action.
//
// The backfill worker start (Step 3 of the card) is the same pair around the interview answers the coordinator keeps:
//
//   backfill-prepare  refreshes the change document (explore caller), validates the implementer's owned paths against the
//                     slice snapshot and the dirty baseline, stages exactly those paths, opens the transfer directory, and
//                     decides `backfill_route` (`no-specs` or `worker`) with `backfill-no-specs.js compose`.
//   backfill-launch   on the worker route, opens the backfill report directory, records it, writes the creation message,
//                     and takes the no-commit-guard snapshot as its last action.
//
// The input decides the mode: `session` and `change` select the explore caller, which keeps its run state in
// `direct-build-run@1`; `document_file` and `document_hash` without `session` select `/sai-direct-build`, which has no store.
// Exit codes: 0 = done; 1 = refused, with `reason` and the failed `step`; 2 = usage or tooling error.

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const usageKit = require('./usage');
const { readInputFile } = require('./input-reader');
const tempRoot = require('./temp-root');
const changeDocument = require('./change-document');
const projectSettings = require('./project-settings');
const sliceScope = require('./slice-path-scope');
const noCommitGuard = require('./no-commit-guard');
const transfer = require('./subagent-reports');
const backfillNoSpecs = require('./backfill-no-specs');
const directBuildCommit = require('./direct-build-commit');

const DB = 'node sai/tools/direct-build.js';
const MACHINE = 'direct-build-run@1';
const AGENT = 'sai-direct-build-worker';
const ROLE = 'direct-build';
const REPORT_FILE = `${ROLE}-1.json`;
const MESSAGE_FILE = 'message-1.txt';
const BASELINE_FILE = 'baseline-dirty.txt';
const EXPERT_ANSWERS = ['no', 'auto', 'ask'];
const HARNESSES = ['claude', 'opencode'];
const SHA256 = /^[0-9a-f]{64}$/;
const BACKFILL_AGENT = 'sai-backfill-worker';
const BACKFILL_REPORT_FILE = 'backfill-1.json';
const BACKFILL_ROUTES = ['no-specs', 'worker'];
const switchLineOf = (agent) => `Warming: on, agent ${agent}. Resolve sai/policies/cache-warming.md with the fetch tool in path mode. Read the opening Terms paragraph and § Begin as a subagent; read § Arm, wake, and window only when begin returns a chain; skip main-session-only rules.`;
const SWITCH_LINE = switchLineOf(AGENT);
const BACKFILL_SWITCH_LINE = switchLineOf(BACKFILL_AGENT);

class UsageError extends Error {}
class Refusal extends Error {
  constructor(reason, step, message, details = {}) {
    super(message);
    this.reason = reason;
    this.step = step;
    this.details = details;
  }
}

// ---------------------------------------------------------------------------
// the store (direct-build-run@1 through the sai-state CLI)
// ---------------------------------------------------------------------------

function stateTool() {
  const found = [path.join(__dirname, '..', 'bin', 'sai-state.js'), path.join(__dirname, '..', '..', 'bin', 'sai-state.js')]
    .find((candidate) => fs.existsSync(candidate));
  if (!found) throw new UsageError('sai-state.js was not found beside this tool');
  return found;
}

function runStateCli(argv, input) {
  const result = spawnSync(process.execPath, [stateTool(), ...argv], { encoding: 'utf8', input: input ?? '' });
  if (result.error) throw new UsageError(`sai-state could not run: ${result.error.message}`);
  let payload = null;
  try { payload = JSON.parse(result.stdout); } catch { /* reported below */ }
  return { status: result.status, payload, stderr: (result.stderr || '').trim() };
}

function defaultStore(session) {
  return {
    exportBlock(change, harness) {
      return runStateCli(['block', session, change, '--export', '--harness', harness]);
    },
    emit(event) {
      return runStateCli(['emit', session, MACHINE, '-'], JSON.stringify(event));
    },
  };
}

/** Emit one event; a refusal or a failed write stops the call with the machine's own words. */
function emit(store, step, event) {
  const { status, payload, stderr } = store.emit(event);
  if (status !== 0 || !payload) throw new Refusal('store-failed', step, `the ${event.kind} event was not recorded: ${stderr || `exit ${status}`}`);
  if (payload.rejected) throw new Refusal('store-rejected', step, `the ${event.kind} event was rejected: ${payload.rejected}`, { rejected: payload.rejected, missing: payload.missing });
  return payload.run;
}

// ---------------------------------------------------------------------------
// shared steps
// ---------------------------------------------------------------------------

function modeOf(input) {
  const explore = input.session !== undefined || input.change !== undefined;
  const document = input.document_file !== undefined || input.document_hash !== undefined;
  if (explore && input.session === undefined) throw new UsageError('`change` needs `session`: the explore caller names both');
  if (explore && input.session !== undefined && typeof input.change !== 'string') throw new UsageError('`session` needs `change`');
  if (explore) return 'explore';
  if (!document) throw new UsageError('the input needs `session` and `change` (explore caller) or `document_file` and `document_hash` (/sai-direct-build)');
  if (typeof input.document_file !== 'string' || !SHA256.test(input.document_hash ?? '')) throw new UsageError('`document_file` and a sha256 `document_hash` come together');
  return 'document';
}

function requireString(input, name) {
  if (typeof input[name] !== 'string' || input[name] === '') throw new UsageError(`the input needs \`${name}\``);
  return input[name];
}

function commonInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new UsageError('the input file must hold one JSON object');
  const harness = requireString(input, 'harness');
  if (!HARNESSES.includes(harness)) throw new UsageError(`harness must be ${HARNESSES.join(' or ')}`);
  const cwd = path.resolve(typeof input.cwd === 'string' && input.cwd !== '' ? input.cwd : process.cwd());
  if (input.expert !== undefined && !EXPERT_ANSWERS.includes(input.expert)) throw new UsageError(`expert must be ${EXPERT_ANSWERS.join(', ')}`);
  return { harness, cwd, mode: modeOf(input) };
}

/** The document verification the card runs today, with its failure as force majeure. */
function verifyDocument(file, hash) {
  try {
    const text = changeDocument.verifyDocumentFile(file, hash);
    return { text, changeName: changeDocument.changeNameOf(text) };
  } catch (error) {
    throw new Refusal('DOCUMENT_VERIFICATION_FAILED', 'verify-file', error.message, { force_majeure: true });
  }
}

function expertFromSettings(cwd) {
  const answer = projectSettings.get('expert.build', { cwd });
  const value = EXPERT_ANSWERS.includes(answer.value) ? answer.value : null;
  return { value, warnings: answer.warnings ?? [] };
}

function runViewOf(store, step) {
  return emit(store, step, { kind: 'status' });
}

// The standalone caller has no session. Keep completed references with its dirty baseline
// so even a failure before launch prints its result can be retried with just --run-dir.
function standaloneAttempt(dir, documentHash, cwd, harness, create = false) {
  const file = path.join(dir, 'attempt.json');
  const identity = { document_hash: documentHash, cwd, harness };
  if (create) fs.writeFileSync(file, JSON.stringify(identity), { mode: 0o600, flag: 'wx' });
  const facts = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (Object.keys(identity).some(key => facts[key] !== identity[key])) {
    throw new UsageError('run_dir belongs to another document, project, or harness');
  }
  return {
    facts,
    save(key, value) {
      facts[key] = value;
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(facts), { mode: 0o600 });
      fs.renameSync(`${file}.tmp`, file);
    },
  };
}

// ---------------------------------------------------------------------------
// prepare
// ---------------------------------------------------------------------------

function prepare(input, deps = {}) {
  const { harness, cwd, mode } = commonInput(input);
  const store = mode === 'explore' ? (deps.store ?? defaultStore(input.session)) : null;
  let documentFile = input.document_file;
  let documentHash = input.document_hash;
  if (mode === 'explore') {
    const exported = store.exportBlock(input.change, harness);
    if (exported.status !== 0 || !exported.payload?.document_file) {
      const reason = exported.payload?.error === 'BLOCK_NOT_FOUND' ? 'BLOCK_NOT_FOUND' : 'BLOCK_EXPORT_FAILED';
      throw new Refusal(reason, 'export', exported.payload?.reason ?? `the change document of ${input.change} could not be exported`, { force_majeure: true });
    }
    documentFile = exported.payload.document_file;
    documentHash = exported.payload.hash;
  }
  const document = verifyDocument(documentFile, documentHash);
  const changeName = mode === 'explore' ? input.change : document.changeName;
  if (!changeName) throw new Refusal('DOCUMENT_VERIFICATION_FAILED', 'verify-file', 'the document names no change', { force_majeure: true });

  let runDir = mode === 'document' ? input.run_dir : undefined;
  let reused = false;
  let held = null;
  if (mode === 'explore') {
    held = runViewOf(store, 'start');
    // A running run of this change is the same attempt again: its directory and `start` stay. Any other state starts afresh.
    reused = held.status === 'running' && held.change === changeName && held.dir !== '' && fs.existsSync(held.dir);
    if (reused) runDir = held.dir;
  } else if (runDir !== undefined && !fs.existsSync(runDir)) {
    throw new UsageError('run_dir does not exist: carry the run_dir of the first call, or omit it');
  } else if (runDir !== undefined) {
    reused = true;
  }
  if (!runDir) {
    try {
      runDir = tempRoot.makeTempDir(harness, `direct-build-${changeName}-`);
    } catch (error) {
      throw new Refusal('run-dir-failed', 'run-dir', error.message);
    }
  }
  if (mode === 'explore' && !reused) emit(store, 'start', { kind: 'start', dir: runDir, change: changeName });
  if (!store) standaloneAttempt(runDir, documentHash, cwd, harness, !reused);

  const stored = held && reused && EXPERT_ANSWERS.includes(held.expert_answer) ? held.expert_answer : null;
  const settings = stored || input.expert ? { value: null, warnings: [] } : expertFromSettings(cwd);
  const expert = input.expert ?? stored ?? settings.value;
  const source = input.expert ? 'input' : stored ? 'store' : settings.value ? 'setting' : null;
  return {
    ok: true,
    mode,
    change_name: changeName,
    document_file: documentFile,
    document_hash: documentHash,
    run_dir: runDir,
    run_reused: reused,
    assignment: reused && held ? held.assignment || null : null,
    expert,
    ...(source ? { expert_source: source } : {}),
    ...(expert === null ? { needs: 'expert-question' } : {}),
    warnings: settings.warnings,
  };
}

// ---------------------------------------------------------------------------
// launch
// ---------------------------------------------------------------------------

function git(args, cwd, step = 'baseline') {
  // A listed path is a literal path: `pages/[id].js` must not match as a glob.
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, GIT_LITERAL_PATHSPECS: '1' } });
  if (result.error || result.status !== 0) throw new Refusal('git-failed', step, `git ${args[0]} failed: ${(result.stderr || result.error?.message || '').trim()}`);
  return result.stdout;
}

/** Whether the worker's warming is on: its installed agent file names the model, and the settings decide. Any failure is `off`. */
function defaultWarmingOn({ harness, cwd, agent = AGENT }) {
  try {
    const candidates = [path.join(__dirname, '..', '..', 'skills', 'sai-cache-warmer', 'wait.js'), path.join(__dirname, '..', '..', 'skills', 'universal', 'sai-cache-warmer', 'wait.js')];
    const waitFile = candidates.find((candidate) => fs.existsSync(candidate));
    if (!waitFile) return false;
    const identity = require(waitFile).agentIdentity(agent, harness, { cwd });
    return projectSettings.warming({ ...identity, role: 'subagent', harness }, { cwd }).warming !== 'off';
  } catch {
    return false;
  }
}

function envelopeLines(reportDir, reportFile, chatLanguage) {
  const lines = [`--report-dir ${reportDir}`, `--report-file ${reportFile}`];
  if (chatLanguage) lines.push(`Chat language: ${chatLanguage}`, 'Write the user-facing question, message, and summary fields in this language.');
  return lines;
}

/** The creation message: the envelope lines, the Direct Build marker and document pair, and the warming switch when it applies. */
function composeMessage({ reportDir, documentFile, documentHash, chatLanguage, switchLine }) {
  const lines = envelopeLines(reportDir, REPORT_FILE, chatLanguage);
  lines.push('--direct-build', `--document-file ${documentFile}`, `--document-hash ${documentHash}`);
  if (switchLine) lines.push(SWITCH_LINE);
  return `${lines.join('\n')}\n`;
}

function launch(input, deps = {}) {
  const { harness, cwd, mode } = commonInput(input);
  const documentFile = requireString(input, 'document_file');
  const documentHash = requireString(input, 'document_hash');
  if (!EXPERT_ANSWERS.includes(input.expert)) throw new UsageError(`launch needs \`expert\`: ${EXPERT_ANSWERS.join(', ')}`);
  const store = mode === 'explore' ? (deps.store ?? defaultStore(input.session)) : null;

  // Refuse before any side effect: an explore slice starts only with its assignment recorded.
  let held = null;
  let runDir = input.run_dir;
  if (mode === 'explore') {
    held = runViewOf(store, 'store');
    if (held.status !== 'running' || held.change !== input.change) throw new Refusal('run-not-started', 'store', `no running Direct Build run is stored for ${input.change}: run prepare first`);
    if (!['done', 'skipped', 'n/a'].includes(held.assignment)) throw new Refusal('assignment-pending', 'assignment', 'the backlog assignment of this slice is not recorded: complete the assignment step, then run launch again');
    runDir = held.dir;
  }
  if (typeof runDir !== 'string' || !fs.existsSync(runDir)) throw new UsageError('launch needs the `run_dir` of prepare');
  const document = verifyDocument(documentFile, documentHash);
  if (held && document.changeName !== held.change) throw new Refusal('wrong-slice', 'verify-file', 'the document is not for the running slice');
  const attempt = store ? null : standaloneAttempt(runDir, documentHash, cwd, harness);
  const facts = held ?? attempt.facts;
  if (attempt) {
    for (const key of ['slice_snapshot', 'base_sha', 'report_dir']) {
      if (input[key] !== undefined && input[key] !== facts[key]) throw new UsageError(`${key} does not belong to this attempt`);
    }
  }
  const open = deps.open ?? ((options) => transfer.openFor(harness, options));
  const slice = deps.sliceSnapshot ?? ((root) => sliceScope.snapshot(root));
  const guard = deps.guardSnapshot ?? ((root) => noCommitGuard.snapshot(root));

  const sliceSnapshot = facts.slice_snapshot || slice(cwd).snapshot;
  if (!facts.slice_snapshot) {
    if (store) emit(store, 'slice-snapshot', { kind: 'field', field: 'slice_snapshot', value: sliceSnapshot });
    else attempt.save('slice_snapshot', sliceSnapshot);
  }

  const baseline = path.join(runDir, BASELINE_FILE);
  if (!fs.existsSync(baseline)) fs.writeFileSync(baseline, git(['status', '--porcelain'], cwd), { mode: 0o600 });

  let reportDir = held ? held.report_dirs[0] : facts.report_dir;
  let route;
  let notice;
  if (reportDir === undefined) {
    const opened = open({ agent: AGENT, cwd });
    reportDir = opened.dir;
    if (store) emit(store, 'report-dir', { kind: 'record', ref: 'report-dir', path: reportDir });
    else attempt.save('report_dir', reportDir);
    route = opened.route;
    notice = opened.notice;
  } else {
    const routed = transfer.routeFor(harness, AGENT, cwd);
    route = routed.route;
    notice = routed.notice;
  }

  const baseSha = facts.base_sha || input.base_sha || guard(cwd).head;
  if (attempt && !facts.base_sha && baseSha) attempt.save('base_sha', baseSha);
  if (mode === 'explore') {
    if (!held.baselines.includes(baseline)) emit(store, 'baseline', { kind: 'record', ref: 'baseline', path: baseline });
    if (!held.base_sha && baseSha) emit(store, 'base-sha', { kind: 'field', field: 'base_sha', value: baseSha });
    if (!held.expert_answer) emit(store, 'expert-answer', { kind: 'expert_answer', value: input.expert });
    if (!held.items.includes('build-implement')) emit(store, 'checkpoint', { kind: 'checkpoint', item: 'build-implement' });
  }

  const warmingOn = (deps.warmingOn ?? defaultWarmingOn)({ harness, cwd });
  const message = composeMessage({
    reportDir, documentFile, documentHash, chatLanguage: input.chat_language, switchLine: warmingOn && route === harness,
  });
  const messageFile = path.join(reportDir, MESSAGE_FILE);
  fs.writeFileSync(messageFile, message, { mode: 0o600 });

  // The guard window opens last: the next action is the worker creation.
  const window = guard(cwd);
  return {
    ok: true,
    mode,
    run_dir: runDir,
    report_dir: reportDir,
    report_file: REPORT_FILE,
    route,
    ...(notice ? { notice } : {}),
    slice_snapshot: sliceSnapshot,
    base_sha: baseSha ?? null,
    guard_base: window.head ?? null,
    baseline_file: baseline,
    message_file: messageFile,
    message,
  };
}

// ---------------------------------------------------------------------------
// backfill-prepare and backfill-launch
// ---------------------------------------------------------------------------

/** The run the backfill start belongs to: its directory and the facts the implementer's `launch` left (explore: the store; document: the attempt file). */
function backfillRun(input, mode, store, cwd, harness, step, who) {
  if (mode === 'explore') {
    const held = runViewOf(store, step);
    if (held.status !== 'running' || held.change !== input.change) throw new Refusal('run-not-started', step, `no running Direct Build run is stored for ${input.change}: run prepare and launch first`);
    return { held, attempt: null, runDir: held.dir, facts: held };
  }
  const runDir = input.run_dir;
  if (typeof runDir !== 'string' || !fs.existsSync(runDir)) throw new UsageError(`${who} needs the \`run_dir\` of prepare`);
  if (!fs.existsSync(path.join(runDir, 'attempt.json'))) throw new UsageError('run_dir holds no attempt: run prepare and launch first');
  const attempt = standaloneAttempt(runDir, input.document_hash, cwd, harness);
  return { held: null, attempt, runDir, facts: attempt.facts };
}

/** The document pair of this call: a fresh export for the explore caller, the verified pair for the caller that has none to refresh. */
function backfillDocument(input, mode, store, harness) {
  let documentFile = input.document_file;
  let documentHash = input.document_hash;
  if (mode === 'explore') {
    const exported = store.exportBlock(input.change, harness);
    if (exported.status !== 0 || !exported.payload?.document_file) {
      const reason = exported.payload?.error === 'BLOCK_NOT_FOUND' ? 'BLOCK_NOT_FOUND' : 'BLOCK_EXPORT_FAILED';
      throw new Refusal(reason, 'export', exported.payload?.reason ?? `the change document of ${input.change} could not be exported`, { force_majeure: true });
    }
    documentFile = exported.payload.document_file;
    documentHash = exported.payload.hash;
  }
  const document = verifyDocument(documentFile, documentHash);
  return { documentFile, documentHash, changeName: document.changeName };
}

/** The whole owned-path list, checked before any `git add`: one refusal names every path that is dirty before the run or unchanged since it. */
function validateOwnedPaths(input, runDir, sliceSnapshot, cwd) {
  const pathsFile = requireString(input, 'paths_file');
  let listed;
  let dirty;
  try {
    listed = directBuildCommit.readPathFile(pathsFile, '--paths-file');
    dirty = directBuildCommit.readDirtyBaseline(path.join(runDir, BASELINE_FILE));
  } catch (error) {
    throw new Refusal('paths-invalid', 'paths', error.message);
  }
  if (!listed.length) throw new Refusal('paths-invalid', 'paths', '--paths-file names no path: the backfill stages the implementer\'s owned paths');
  const inDirty = listed.filter((target) => dirty.some((entry) => directBuildCommit.covers(entry, target)));
  if (inDirty.length) {
    throw new Refusal('dirty-baseline', 'paths', `these owned paths were dirty before the run started, so nothing was staged: ${inDirty.join(', ')}`, { paths: inDirty });
  }
  // An empty slice reports every change as foreign. A directory must not authorize its unlisted children.
  const scan = sliceScope.verify(sliceSnapshot, '', cwd);
  if (scan.verdict === 'n/a') throw new Refusal('snapshot-unavailable', 'paths', 'cannot validate the owned paths without a slice snapshot');
  const changed = new Set(scan.foreign);
  const unchanged = listed.filter((target) => !changed.has(target));
  if (unchanged.length) {
    throw new Refusal('unchanged-paths', 'paths', `these owned paths did not change since the slice snapshot, so nothing was staged: ${unchanged.join(', ')}`, { paths: unchanged });
  }
  // A deleted file may have been replaced by a directory with unlisted files.
  const owned = new Set(listed);
  const extra = scan.foreign.filter((name) => !owned.has(name) && sliceScope.within(name, listed));
  if (extra.length) throw new Refusal('paths-invalid', 'paths', `staging would include unlisted paths: ${extra.join(', ')}`, { paths: extra });
  return listed;
}

function checkPreparedTransfer(dir) {
  try { transfer.checkTransferDir(dir); } catch (error) {
    throw new Refusal('transfer-unavailable', 'transfer-dir', error.message);
  }
}

function backfillPrepare(input, deps = {}) {
  const { harness, cwd, mode } = commonInput(input);
  const store = mode === 'explore' ? (deps.store ?? defaultStore(input.session)) : null;
  const { held, attempt, runDir, facts } = backfillRun(input, mode, store, cwd, harness, 'start', 'backfill-prepare');
  const document = backfillDocument(input, mode, store, harness);
  const changeName = mode === 'explore' ? input.change : document.changeName;
  if (!changeName) throw new Refusal('DOCUMENT_VERIFICATION_FAILED', 'verify-file', 'the document names no change', { force_majeure: true });
  const sliceSnapshot = facts.slice_snapshot;
  if (!sliceSnapshot || !fs.existsSync(path.join(runDir, BASELINE_FILE))) throw new Refusal('launch-pending', 'store', 'the implementer start recorded no slice snapshot and dirty baseline: run launch first');

  let transferDir = held ? held.transfer_dirs[0] : facts.transfer_dir;
  if (transferDir) checkPreparedTransfer(transferDir);
  const listed = validateOwnedPaths(input, runDir, sliceSnapshot, cwd);
  const staged = (deps.stage ?? directBuildCommit.stagePaths)(cwd, listed);
  const diff = staged.paths.length ? git(['diff', '--cached', '--name-only', '-z', '--no-renames', 'HEAD', '--', ...staged.paths], cwd, 'staging').split('\0').filter(Boolean) : [];
  if (!diff.length) throw new Refusal('nothing-staged', 'staging', 'none of the owned paths differs from HEAD once staged, so the backfill has no diff to describe', { omitted_ignored_paths: staged.omitted_ignored_paths });

  // A retry keeps the transfer directory and the decision it already made.
  let backfillRoute = held ? held.route : facts.backfill_route;
  const route = BACKFILL_ROUTES.includes(backfillRoute) ? backfillRoute : null;
  if (!transferDir) {
    transferDir = (deps.openTransfer ?? ((options) => transfer.open(harness, options)))({ cwd }).dir;
    if (store) emit(store, 'transfer-dir', { kind: 'record', ref: 'transfer-dir', path: transferDir });
    else attempt.save('transfer_dir', transferDir);
  }

  let composed = null;
  if (route !== 'worker') {
    try {
      composed = backfillNoSpecs.compose({
        'document-file': document.documentFile,
        'document-hash': document.documentHash,
        'change-name': changeName,
        'transfer-dir': transferDir,
        cwd,
        ...(input.backlog_origin ? { 'backlog-origin': input.backlog_origin } : {}),
      });
    } catch (error) {
      throw new Refusal('compose-failed', 'compose', error.message);
    }
    backfillRoute = composed.ok && composed.eligible ? 'no-specs' : 'worker';
  } else backfillRoute = route;
  if (held && held.route !== backfillRoute) emit(store, 'route', { kind: 'field', field: 'route', value: backfillRoute });
  if (attempt && facts.backfill_route !== backfillRoute) attempt.save('backfill_route', backfillRoute);

  return {
    ok: true,
    mode,
    change_name: changeName,
    document_file: document.documentFile,
    document_hash: document.documentHash,
    run_dir: runDir,
    backfill_route: backfillRoute,
    transfer_dir: transferDir,
    staged_paths: diff,
    ...(staged.omitted_ignored_paths.length ? { omitted_ignored_paths: staged.omitted_ignored_paths } : {}),
    ...(backfillRoute === 'no-specs' ? { draft_references: composed.draft_references, warnings: composed.warnings } : {}),
  };
}

/** The creation message of the backfill worker: the envelope lines, the prepare marker and document pair, the staged fast track, and the warming switch when it applies. */
function composeBackfillMessage({ reportDir, transferDir, documentFile, documentHash, chatLanguage, switchLine }) {
  const lines = envelopeLines(reportDir, BACKFILL_REPORT_FILE, chatLanguage);
  lines.push(`--transfer-dir ${transferDir}`, '--direct-build-prepare', `--document-file ${documentFile}`, `--document-hash ${documentHash}`, '--fast-track --staged');
  if (switchLine) lines.push(BACKFILL_SWITCH_LINE);
  return `${lines.join('\n')}\n`;
}

/** The report directory a retry already opened: the one whose message-1.txt is a backfill creation message. */
function openedBackfillDir(dirs) {
  return dirs.find((dir) => {
    try { return fs.readFileSync(path.join(dir, MESSAGE_FILE), 'utf8').split('\n').includes('--direct-build-prepare'); } catch { return false; }
  });
}

function backfillLaunch(input, deps = {}) {
  const { harness, cwd, mode } = commonInput(input);
  const store = mode === 'explore' ? (deps.store ?? defaultStore(input.session)) : null;
  const documentFile = requireString(input, 'document_file');
  const documentHash = requireString(input, 'document_hash');

  // Refuse before any side effect: the worker route must have been prepared.
  const { held, attempt, runDir, facts } = backfillRun(input, mode, store, cwd, harness, 'store', 'backfill-launch');
  const stored = held ? held.route : facts.backfill_route;
  const transferDir = held ? held.transfer_dirs[0] : facts.transfer_dir;
  if (!BACKFILL_ROUTES.includes(stored) || !transferDir) throw new Refusal('backfill-not-prepared', 'store', 'backfill-prepare has not succeeded for this run: run it first');
  if (stored === 'no-specs') throw new Refusal('no-specs-route', 'store', 'the stored backfill_route is no-specs: no backfill worker is created');
  checkPreparedTransfer(transferDir);
  const document = verifyDocument(documentFile, documentHash);
  if (held && document.changeName !== held.change) throw new Refusal('wrong-slice', 'verify-file', 'the document is not for the running slice');

  const open = deps.open ?? ((options) => transfer.openFor(harness, options));
  const guard = deps.guardSnapshot ?? ((root) => noCommitGuard.snapshot(root));
  let reportDir = held ? openedBackfillDir(held.report_dirs) : facts.backfill_report_dir;
  let route;
  let notice;
  if (!reportDir) {
    const opened = open({ agent: BACKFILL_AGENT, cwd });
    reportDir = opened.dir;
    if (store) emit(store, 'report-dir', { kind: 'record', ref: 'report-dir', path: reportDir });
    else attempt.save('backfill_report_dir', reportDir);
    route = opened.route;
    notice = opened.notice;
  } else {
    const routed = transfer.routeFor(harness, BACKFILL_AGENT, cwd);
    route = routed.route;
    notice = routed.notice;
  }

  const warmingOn = (deps.warmingOn ?? defaultWarmingOn)({ harness, cwd, agent: BACKFILL_AGENT });
  const message = composeBackfillMessage({
    reportDir, transferDir, documentFile, documentHash, chatLanguage: input.chat_language, switchLine: warmingOn && route === harness,
  });
  const messageFile = path.join(reportDir, MESSAGE_FILE);
  fs.writeFileSync(messageFile, message, { mode: 0o600 });

  // The guard window opens last: the next action is the worker creation.
  const window = guard(cwd);
  return {
    ok: true,
    mode,
    run_dir: runDir,
    report_dir: reportDir,
    report_file: BACKFILL_REPORT_FILE,
    route,
    ...(notice ? { notice } : {}),
    transfer_dir: transferDir,
    guard_base: window.head ?? null,
    message_file: messageFile,
    message,
  };
}

// ---------------------------------------------------------------------------
// usage
// ---------------------------------------------------------------------------

const INPUT_FLAGS = ['harness', 'cwd', 'session', 'change', 'document-file', 'document-hash', 'run-dir', 'expert', 'chat-language', 'report-dir', 'slice-snapshot', 'base-sha'];
const BACKFILL_FLAGS = INPUT_FLAGS.filter((name) => !['expert', 'report-dir', 'slice-snapshot', 'base-sha'].includes(name));
const ALL_FLAGS = [...INPUT_FLAGS, 'paths-file', 'backlog-origin'];
const flagFields = (names) => Object.fromEntries(names.map((name) => [`--${name}`, { once: true }]));
const CALLER_FLAGS = '--harness <claude|opencode> [--cwd <root>]';
const EXPLORE_CALLER = '--session <id> --change <name>';
const DOCUMENT_CALLER = '--document-file <path> --document-hash <sha256>';

const COMMON_NOTES = [
  'Two callers. The explore caller names `--session` (the explore session id) and `--change`: the change document is exported and the run state is kept in `direct-build-run@1`. /sai-direct-build names `--document-file` and `--document-hash` and no `--session`: nothing is exported, no event is emitted, and no assignment is required.',
  '`--harness` is required; `--cwd` is the project root (default: the working directory); `--expert` (no, auto, or ask) is an answer already resolved. Every flag is also a key of the JSON object that `--input-file` reads (a dash becomes an underscore: `document_file`); a flag wins over the file.',
  'Exit 0: the JSON result. Exit 1: {ok: false, reason, step, message}, with the machine\'s own words; a document that cannot be exported or verified adds force_majeure: true. Exit 2: usage or tooling error.',
];

const USAGE = {
  subcommands: {
    prepare: {
      usage: [
        `${DB} prepare ${CALLER_FLAGS} ${EXPLORE_CALLER} [--expert <no|auto|ask>]`,
        `${DB} prepare ${CALLER_FLAGS} ${DOCUMENT_CALLER} [--expert <no|auto|ask>] [--run-dir <dir>]`,
        `${DB} prepare --input-file <file>`,
      ],
      notes: [
        ...COMMON_NOTES,
        'Exports the change document (explore caller), verifies it, opens the run directory, records `start`, and reads `expert.build`.',
        'Result: {ok, mode, change_name, document_file, document_hash, run_dir, run_reused, assignment, expert, expert_source?, needs?, warnings}. `needs: "expert-question"` means the setting is absent or invalid and no answer was given: ask the expert question, then pass the answer to launch. Print `warnings` verbatim.',
        'A run of this change that is already running keeps its run directory and `start`, so a second call after a partial failure is safe. /sai-direct-build carries `--run-dir` across retries.',
      ],
      examples: [
        `${DB} prepare --harness claude --cwd /path/to/project --session 11111111-1111-4111-8111-111111111111 --change my-change`,
        `${DB} prepare --harness claude --document-file /path/to/sai-transfer-AbC123/document.md --document-hash 0000000000000000000000000000000000000000000000000000000000000000 --expert auto`,
        `${DB} prepare --input-file /path/to/run/prepare.json`,
      ],
      content: [{ invocation: `${DB} prepare --input-file /path/to/run/prepare.json`, text: '{\n  "harness": "claude",\n  "cwd": "/path/to/project",\n  "session": "11111111-1111-4111-8111-111111111111",\n  "change": "my-change"\n}' }],
      flags: { '--input-file': { once: true }, ...flagFields(INPUT_FLAGS) },
    },
    launch: {
      usage: [
        `${DB} launch ${CALLER_FLAGS} ${EXPLORE_CALLER} ${DOCUMENT_CALLER} --expert <no|auto|ask> [--chat-language <language>]`,
        `${DB} launch ${CALLER_FLAGS} ${DOCUMENT_CALLER} --run-dir <dir> --expert <no|auto|ask> [--chat-language <language>] [--slice-snapshot <ref>] [--base-sha <sha>] [--report-dir <dir>]`,
        `${DB} launch --input-file <file>`,
      ],
      notes: [
        ...COMMON_NOTES,
        'Takes the `document_file` and `document_hash` of prepare, the resolved `expert` answer, and the optional `chat_language` of the creation message.',
        'Takes the slice snapshot and the dirty baseline, opens the implementer report directory, records the run state and the `build-implement` checkpoint (explore caller), writes the creation message to message-1.txt in the report directory, and takes the no-commit-guard snapshot last.',
        'The explore caller is refused with reason `assignment-pending` until its `assignment` is recorded.',
        'Result: {ok, mode, run_dir, report_dir, report_file, route, notice?, slice_snapshot, base_sha, guard_base, baseline_file, message_file, message}. Send `message` to the worker created on `route`. The message ends with the warming switch only on a native route with warming on.',
        'A retry keeps the stored `base_sha`, `slice_snapshot`, report directory, and baseline, and retakes only the guard snapshot. /sai-direct-build carries `--run-dir` across retries; any explicit references must match that attempt.',
      ],
      examples: [
        `${DB} launch --harness claude --cwd /path/to/project --session 11111111-1111-4111-8111-111111111111 --change my-change --document-file /path/to/sai-transfer-AbC123/document.md --document-hash 0000000000000000000000000000000000000000000000000000000000000000 --expert auto --chat-language Spanish`,
        `${DB} launch --harness claude --document-file /path/to/sai-transfer-AbC123/document.md --document-hash 0000000000000000000000000000000000000000000000000000000000000000 --run-dir /path/to/direct-build-my-change-AbC123 --expert auto`,
        `${DB} launch --input-file /path/to/run/launch.json`,
      ],
      content: [{ invocation: `${DB} launch --input-file /path/to/run/launch.json`, text: '{\n  "harness": "claude",\n  "cwd": "/path/to/project",\n  "session": "11111111-1111-4111-8111-111111111111",\n  "change": "my-change",\n  "document_file": "/path/to/sai-transfer-AbC123/document.md",\n  "document_hash": "0000000000000000000000000000000000000000000000000000000000000000",\n  "expert": "auto",\n  "chat_language": "Spanish"\n}' }],
      flags: { '--input-file': { once: true }, ...flagFields(INPUT_FLAGS) },
    },
    'backfill-prepare': {
      usage: [
        `${DB} backfill-prepare ${CALLER_FLAGS} ${EXPLORE_CALLER} --paths-file <file> [--backlog-origin <url>]`,
        `${DB} backfill-prepare ${CALLER_FLAGS} ${DOCUMENT_CALLER} --run-dir <dir> --paths-file <file> [--backlog-origin <url>]`,
        `${DB} backfill-prepare --input-file <file>`,
      ],
      notes: [
        ...COMMON_NOTES,
        'Runs after the implementer converged and `launch` ran. `--paths-file` is written by the coordinator: the implementer\'s owned paths, one repository-relative path per line (deletions included).',
        'Refreshes the change document (explore caller: a fresh block export), validates the whole path list against the slice snapshot and `baseline-dirty.txt` before any `git add` (a path that is dirty in the baseline, or did not change since the snapshot, refuses the whole list with `reason` and stages nothing), stages exactly those paths, opens the transfer directory, and runs `backfill-no-specs.js compose`; `--backlog-origin` goes to `compose` only when given.',
        'Result: {ok, mode, change_name, document_file, document_hash, run_dir, backfill_route, transfer_dir, staged_paths, omitted_ignored_paths?, draft_references?, warnings?}. `backfill_route` is `no-specs` (then `draft_references` and `warnings` are the draft set and the notices, no `backfill-launch` runs, and no worker is created) or `worker`. The explore caller records `route` and the transfer directory in `direct-build-run@1`; /sai-direct-build keeps them in the attempt state of `--run-dir`. Send `document_file` and `document_hash` to `backfill-launch`.',
        'A retry stages the same paths again, reuses the transfer directory, and on the worker route the stored `backfill_route`, opening nothing new.',
      ],
      examples: [
        `${DB} backfill-prepare --harness claude --cwd /path/to/project --session 11111111-1111-4111-8111-111111111111 --change my-change --paths-file /path/to/run/owned-paths.txt`,
        `${DB} backfill-prepare --harness claude --document-file /path/to/sai-transfer-AbC123/document.md --document-hash 0000000000000000000000000000000000000000000000000000000000000000 --run-dir /path/to/direct-build-my-change-AbC123 --paths-file /path/to/run/owned-paths.txt`,
        `${DB} backfill-prepare --input-file /path/to/run/backfill-prepare.json`,
      ],
      content: [{ invocation: `${DB} backfill-prepare --input-file /path/to/run/backfill-prepare.json`, text: '{\n  "harness": "claude",\n  "cwd": "/path/to/project",\n  "session": "11111111-1111-4111-8111-111111111111",\n  "change": "my-change",\n  "paths_file": "/path/to/run/owned-paths.txt"\n}' }],
      flags: { '--input-file': { once: true }, ...flagFields([...BACKFILL_FLAGS, 'paths-file', 'backlog-origin']) },
    },
    'backfill-launch': {
      usage: [
        `${DB} backfill-launch ${CALLER_FLAGS} ${EXPLORE_CALLER} ${DOCUMENT_CALLER} [--chat-language <language>]`,
        `${DB} backfill-launch ${CALLER_FLAGS} ${DOCUMENT_CALLER} --run-dir <dir> [--chat-language <language>]`,
        `${DB} backfill-launch --input-file <file>`,
      ],
      notes: [
        ...COMMON_NOTES,
        'Takes the `document_file` and `document_hash` that `backfill-prepare` returned. Refused (`backfill-not-prepared`) until `backfill-prepare` succeeded, and refused (`no-specs-route`) when the stored `backfill_route` is `no-specs`: nothing is opened on either refusal.',
        'Opens the backfill report directory, records it (explore caller), writes the creation message to message-1.txt in that directory, and takes the no-commit-guard snapshot last.',
        'Result: {ok, mode, run_dir, report_dir, report_file, route, notice?, transfer_dir, guard_base, message_file, message}. `route` is the dispatch route, as in `launch`. Send `message` to the worker created on `route`. The message ends with the warming switch only on a native route with warming on. Once the worker exists, the explore caller records `ref=worker`.',
        'A retry keeps the backfill report directory and retakes only the guard snapshot. /sai-direct-build carries `--run-dir` across retries.',
      ],
      examples: [
        `${DB} backfill-launch --harness claude --cwd /path/to/project --session 11111111-1111-4111-8111-111111111111 --change my-change --document-file /path/to/sai-transfer-AbC123/document.md --document-hash 0000000000000000000000000000000000000000000000000000000000000000 --chat-language Spanish`,
        `${DB} backfill-launch --harness claude --document-file /path/to/sai-transfer-AbC123/document.md --document-hash 0000000000000000000000000000000000000000000000000000000000000000 --run-dir /path/to/direct-build-my-change-AbC123`,
        `${DB} backfill-launch --input-file /path/to/run/backfill-launch.json`,
      ],
      content: [{ invocation: `${DB} backfill-launch --input-file /path/to/run/backfill-launch.json`, text: '{\n  "harness": "claude",\n  "cwd": "/path/to/project",\n  "session": "11111111-1111-4111-8111-111111111111",\n  "change": "my-change",\n  "document_file": "/path/to/sai-transfer-AbC123/document.md",\n  "document_hash": "0000000000000000000000000000000000000000000000000000000000000000"\n}' }],
      flags: { '--input-file': { once: true }, ...flagFields(BACKFILL_FLAGS) },
    },
  },
};

/** The call's input: the JSON file first, then every flag over it (a dash in a flag name is an underscore in the key). */
function inputOf(options) {
  const input = options['input-file'] === undefined ? {} : JSON.parse(readInputFile(options['input-file']));
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new UsageError('the input file must hold one JSON object');
  for (const name of ALL_FLAGS) if (options[name] !== undefined) input[name.replace(/-/g, '_')] = options[name];
  return input;
}

function main(argv, { stdout = process.stdout, stderr = process.stderr, deps = {} } = {}) {
  const guarded = usageKit.handle(USAGE, argv, { stdout, stderr });
  if (guarded !== null) return guarded;
  const print = (payload) => stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  const { subcommand, options } = usageKit.parse(USAGE, argv);
  try {
    const input = inputOf(options);
    print({ prepare, launch, 'backfill-prepare': backfillPrepare, 'backfill-launch': backfillLaunch }[subcommand](input, deps));
    return 0;
  } catch (error) {
    if (error instanceof Refusal) {
      print({ ok: false, reason: error.reason, step: error.step, message: error.message, ...error.details });
      return 1;
    }
    print({ ok: false, error: error.message });
    return 2;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { USAGE, commonInput, prepare, launch, backfillPrepare, backfillLaunch, composeMessage, composeBackfillMessage, main, SWITCH_LINE, BACKFILL_SWITCH_LINE, REPORT_FILE, BACKFILL_REPORT_FILE, MESSAGE_FILE };
