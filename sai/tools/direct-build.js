#!/usr/bin/env node

'use strict';

// direct-build — the deterministic mechanics of the Direct Build implementer start, in two calls around the steps that
// need model judgment (sai/commands/direct-build/run.md § Start and Step 1).
//
//   prepare  verifies the change document, opens the run directory, and reads `expert.build`. The model then resolves the
//            expert question.
//   launch   takes the slice snapshot and the dirty baseline, opens the implementer report directory, keeps the attempt facts,
//            writes the creation message, and takes the no-commit-guard snapshot as its last action.
//
// The backfill worker start (Step 3 of the card) is the same pair around the interview answers the coordinator keeps:
//
//   backfill-prepare  validates the implementer's owned paths against the
//                     slice snapshot and the dirty baseline, stages exactly those paths, opens the transfer directory, and
//                     decides `backfill_route` (`no-specs` or `worker`) with `backfill-no-specs.js compose`.
//   backfill-launch   on the worker route, opens the backfill report directory, keeps it, writes the creation message,
//                     and takes the no-commit-guard snapshot as its last action.
//
// The caller is `/sai-direct-build`: it names `document_file` and `document_hash`, and the attempt facts live in the run directory.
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
// shared steps
// ---------------------------------------------------------------------------

function requireDocument(input) {
  if (input.document_file === undefined && input.document_hash === undefined) throw new UsageError('the input needs `document_file` and `document_hash`');
  if (typeof input.document_file !== 'string' || !SHA256.test(input.document_hash ?? '')) throw new UsageError('`document_file` and a sha256 `document_hash` come together');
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
  requireDocument(input);
  return { harness, cwd };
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

// Keep completed references with its dirty baseline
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

function prepare(input) {
  const { harness, cwd } = commonInput(input);
  const documentFile = input.document_file;
  const documentHash = input.document_hash;
  const document = verifyDocument(documentFile, documentHash);
  const changeName = document.changeName;
  if (!changeName) throw new Refusal('DOCUMENT_VERIFICATION_FAILED', 'verify-file', 'the document names no change', { force_majeure: true });

  let runDir = input.run_dir;
  let reused = false;
  if (runDir !== undefined && !fs.existsSync(runDir)) {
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
  standaloneAttempt(runDir, documentHash, cwd, harness, !reused);

  const settings = input.expert ? { value: null, warnings: [] } : expertFromSettings(cwd);
  const expert = input.expert ?? settings.value;
  const source = input.expert ? 'input' : settings.value ? 'setting' : null;
  return {
    ok: true,
    change_name: changeName,
    document_file: documentFile,
    document_hash: documentHash,
    run_dir: runDir,
    run_reused: reused,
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
  const { harness, cwd } = commonInput(input);
  const documentFile = requireString(input, 'document_file');
  const documentHash = requireString(input, 'document_hash');
  if (!EXPERT_ANSWERS.includes(input.expert)) throw new UsageError(`launch needs \`expert\`: ${EXPERT_ANSWERS.join(', ')}`);

  const runDir = input.run_dir;
  if (typeof runDir !== 'string' || !fs.existsSync(runDir)) throw new UsageError('launch needs the `run_dir` of prepare');
  verifyDocument(documentFile, documentHash);
  const attempt = standaloneAttempt(runDir, documentHash, cwd, harness);
  const facts = attempt.facts;
  for (const key of ['slice_snapshot', 'base_sha', 'report_dir']) {
    if (input[key] !== undefined && input[key] !== facts[key]) throw new UsageError(`${key} does not belong to this attempt`);
  }
  const open = deps.open ?? ((options) => transfer.openFor(harness, options));
  const slice = deps.sliceSnapshot ?? ((root) => sliceScope.snapshot(root));
  const guard = deps.guardSnapshot ?? ((root) => noCommitGuard.snapshot(root));

  const sliceSnapshot = facts.slice_snapshot || slice(cwd).snapshot;
  if (!facts.slice_snapshot) attempt.save('slice_snapshot', sliceSnapshot);

  const baseline = path.join(runDir, BASELINE_FILE);
  if (!fs.existsSync(baseline)) fs.writeFileSync(baseline, git(['status', '--porcelain'], cwd), { mode: 0o600 });

  let reportDir = facts.report_dir;
  let route;
  let notice;
  if (reportDir === undefined) {
    const opened = open({ agent: AGENT, cwd });
    reportDir = opened.dir;
    attempt.save('report_dir', reportDir);
    route = opened.route;
    notice = opened.notice;
  } else {
    const routed = transfer.routeFor(harness, AGENT, cwd);
    route = routed.route;
    notice = routed.notice;
  }

  const baseSha = facts.base_sha || input.base_sha || guard(cwd).head;
  if (!facts.base_sha && baseSha) attempt.save('base_sha', baseSha);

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

/** The run the backfill start belongs to: its directory and the facts the implementer's `launch` left in the attempt file. */
function backfillRun(input, cwd, harness, who) {
  const runDir = input.run_dir;
  if (typeof runDir !== 'string' || !fs.existsSync(runDir)) throw new UsageError(`${who} needs the \`run_dir\` of prepare`);
  if (!fs.existsSync(path.join(runDir, 'attempt.json'))) throw new UsageError('run_dir holds no attempt: run prepare and launch first');
  const attempt = standaloneAttempt(runDir, input.document_hash, cwd, harness);
  return { attempt, runDir, facts: attempt.facts };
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
  const { harness, cwd } = commonInput(input);
  const { attempt, runDir, facts } = backfillRun(input, cwd, harness, 'backfill-prepare');
  const document = verifyDocument(input.document_file, input.document_hash);
  const changeName = document.changeName;
  if (!changeName) throw new Refusal('DOCUMENT_VERIFICATION_FAILED', 'verify-file', 'the document names no change', { force_majeure: true });
  const sliceSnapshot = facts.slice_snapshot;
  if (!sliceSnapshot || !fs.existsSync(path.join(runDir, BASELINE_FILE))) throw new Refusal('launch-pending', 'store', 'the implementer start recorded no slice snapshot and dirty baseline: run launch first');

  let transferDir = facts.transfer_dir;
  if (transferDir) checkPreparedTransfer(transferDir);
  const listed = validateOwnedPaths(input, runDir, sliceSnapshot, cwd);
  const staged = (deps.stage ?? directBuildCommit.stagePaths)(cwd, listed);
  const diff = staged.paths.length ? git(['diff', '--cached', '--name-only', '-z', '--no-renames', 'HEAD', '--', ...staged.paths], cwd, 'staging').split('\0').filter(Boolean) : [];
  if (!diff.length) throw new Refusal('nothing-staged', 'staging', 'none of the owned paths differs from HEAD once staged, so the backfill has no diff to describe', { omitted_ignored_paths: staged.omitted_ignored_paths });

  // A retry keeps the transfer directory and the decision it already made.
  let backfillRoute = facts.backfill_route;
  const route = BACKFILL_ROUTES.includes(backfillRoute) ? backfillRoute : null;
  if (!transferDir) {
    transferDir = (deps.openTransfer ?? ((options) => transfer.open(harness, options)))({ cwd }).dir;
    attempt.save('transfer_dir', transferDir);
  }

  let composed = null;
  if (route !== 'worker') {
    try {
      composed = backfillNoSpecs.compose({
        'document-file': input.document_file,
        'document-hash': input.document_hash,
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
  if (facts.backfill_route !== backfillRoute) attempt.save('backfill_route', backfillRoute);

  return {
    ok: true,
    change_name: changeName,
    document_file: input.document_file,
    document_hash: input.document_hash,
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

function backfillLaunch(input, deps = {}) {
  const { harness, cwd } = commonInput(input);
  const documentFile = requireString(input, 'document_file');
  const documentHash = requireString(input, 'document_hash');

  // Refuse before any side effect: the worker route must have been prepared.
  const { attempt, runDir, facts } = backfillRun(input, cwd, harness, 'backfill-launch');
  const stored = facts.backfill_route;
  const transferDir = facts.transfer_dir;
  if (!BACKFILL_ROUTES.includes(stored) || !transferDir) throw new Refusal('backfill-not-prepared', 'store', 'backfill-prepare has not succeeded for this run: run it first');
  if (stored === 'no-specs') throw new Refusal('no-specs-route', 'store', 'the stored backfill_route is no-specs: no backfill worker is created');
  checkPreparedTransfer(transferDir);
  verifyDocument(documentFile, documentHash);

  const open = deps.open ?? ((options) => transfer.openFor(harness, options));
  const guard = deps.guardSnapshot ?? ((root) => noCommitGuard.snapshot(root));
  let reportDir = facts.backfill_report_dir;
  let route;
  let notice;
  if (!reportDir) {
    const opened = open({ agent: BACKFILL_AGENT, cwd });
    reportDir = opened.dir;
    attempt.save('backfill_report_dir', reportDir);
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

const INPUT_FLAGS = ['harness', 'cwd', 'document-file', 'document-hash', 'run-dir', 'expert', 'chat-language', 'report-dir', 'slice-snapshot', 'base-sha'];
const BACKFILL_FLAGS = INPUT_FLAGS.filter((name) => !['expert', 'report-dir', 'slice-snapshot', 'base-sha'].includes(name));
const ALL_FLAGS = [...INPUT_FLAGS, 'paths-file', 'backlog-origin'];
const flagFields = (names) => Object.fromEntries(names.map((name) => [`--${name}`, { once: true }]));
const CALLER_FLAGS = '--harness <claude|opencode> [--cwd <root>]';
const DOCUMENT_CALLER = '--document-file <path> --document-hash <sha256>';

const COMMON_NOTES = [
  'The caller is /sai-direct-build: it names `--document-file` and `--document-hash`, and the attempt facts live in the attempt file of `--run-dir`.',
  '`--harness` is required; `--cwd` is the project root (default: the working directory); `--expert` (no, auto, or ask) is an answer already resolved. Every flag is also a key of the JSON object that `--input-file` reads (a dash becomes an underscore: `document_file`); a flag wins over the file.',
  'Exit 0: the JSON result. Exit 1: {ok: false, reason, step, message}, with the machine\'s own words; a document that cannot be verified adds force_majeure: true. Exit 2: usage or tooling error.',
];

const USAGE = {
  subcommands: {
    prepare: {
      usage: [
        `${DB} prepare ${CALLER_FLAGS} ${DOCUMENT_CALLER} [--expert <no|auto|ask>] [--run-dir <dir>]`,
        `${DB} prepare --input-file <file>`,
      ],
      notes: [
        ...COMMON_NOTES,
        'Verifies the change document, opens the run directory, and reads `expert.build`.',
        'Result: {ok, change_name, document_file, document_hash, run_dir, run_reused, expert, expert_source?, needs?, warnings}. `needs: "expert-question"` means the setting is absent or invalid and no answer was given: ask the expert question, then pass the answer to launch. Print `warnings` verbatim.',
        'A second call after a partial failure is safe: carry `--run-dir` across retries.',
      ],
      examples: [
        `${DB} prepare --harness claude --document-file /path/to/sai-transfer-AbC123/document.md --document-hash 0000000000000000000000000000000000000000000000000000000000000000 --expert auto`,
        `${DB} prepare --input-file /path/to/run/prepare.json`,
      ],
      content: [{ invocation: `${DB} prepare --input-file /path/to/run/prepare.json`, text: '{\n  "harness": "claude",\n  "cwd": "/path/to/project",\n  "document_file": "/path/to/sai-transfer-AbC123/document.md",\n  "document_hash": "0000000000000000000000000000000000000000000000000000000000000000"\n}' }],
      flags: { '--input-file': { once: true }, ...flagFields(INPUT_FLAGS) },
    },
    launch: {
      usage: [
        `${DB} launch ${CALLER_FLAGS} ${DOCUMENT_CALLER} --run-dir <dir> --expert <no|auto|ask> [--chat-language <language>] [--slice-snapshot <ref>] [--base-sha <sha>] [--report-dir <dir>]`,
        `${DB} launch --input-file <file>`,
      ],
      notes: [
        ...COMMON_NOTES,
        'Takes the `document_file` and `document_hash` of prepare, the resolved `expert` answer, and the optional `chat_language` of the creation message.',
        'Takes the slice snapshot and the dirty baseline, opens the implementer report directory, keeps the attempt facts, writes the creation message to message-1.txt in the report directory, and takes the no-commit-guard snapshot last.',
        'Result: {ok, run_dir, report_dir, report_file, route, notice?, slice_snapshot, base_sha, guard_base, baseline_file, message_file, message}. Send `message` to the worker created on `route`. The message ends with the warming switch only on a native route with warming on.',
        'A retry keeps the stored `base_sha`, `slice_snapshot`, report directory, and baseline, and retakes only the guard snapshot. /sai-direct-build carries `--run-dir` across retries; any explicit references must match that attempt.',
      ],
      examples: [
        `${DB} launch --harness claude --document-file /path/to/sai-transfer-AbC123/document.md --document-hash 0000000000000000000000000000000000000000000000000000000000000000 --run-dir /path/to/direct-build-my-change-AbC123 --expert auto`,
        `${DB} launch --input-file /path/to/run/launch.json`,
      ],
      content: [{ invocation: `${DB} launch --input-file /path/to/run/launch.json`, text: '{\n  "harness": "claude",\n  "cwd": "/path/to/project",\n  "document_file": "/path/to/sai-transfer-AbC123/document.md",\n  "document_hash": "0000000000000000000000000000000000000000000000000000000000000000",\n  "run_dir": "/path/to/direct-build-my-change-AbC123",\n  "expert": "auto",\n  "chat_language": "Spanish"\n}' }],
      flags: { '--input-file': { once: true }, ...flagFields(INPUT_FLAGS) },
    },
    'backfill-prepare': {
      usage: [
        `${DB} backfill-prepare ${CALLER_FLAGS} ${DOCUMENT_CALLER} --run-dir <dir> --paths-file <file> [--backlog-origin <url>]`,
        `${DB} backfill-prepare --input-file <file>`,
      ],
      notes: [
        ...COMMON_NOTES,
        'Runs after the implementer converged and `launch` ran. `--paths-file` is written by the coordinator: the implementer\'s owned paths, one repository-relative path per line (deletions included).',
        'Verifies the change document, validates the whole path list against the slice snapshot and `baseline-dirty.txt` before any `git add` (a path that is dirty in the baseline, or did not change since the snapshot, refuses the whole list with `reason` and stages nothing), stages exactly those paths, opens the transfer directory, and runs `backfill-no-specs.js compose`; `--backlog-origin` goes to `compose` only when given.',
        'Result: {ok, change_name, document_file, document_hash, run_dir, backfill_route, transfer_dir, staged_paths, omitted_ignored_paths?, draft_references?, warnings?}. `backfill_route` is `no-specs` (then `draft_references` and `warnings` are the draft set and the notices, no `backfill-launch` runs, and no worker is created) or `worker`. The route and the transfer directory stay in the attempt state of `--run-dir`. Send `document_file` and `document_hash` to `backfill-launch`.',
        'A retry stages the same paths again, reuses the transfer directory, and on the worker route the stored `backfill_route`, opening nothing new.',
      ],
      examples: [
        `${DB} backfill-prepare --harness claude --document-file /path/to/sai-transfer-AbC123/document.md --document-hash 0000000000000000000000000000000000000000000000000000000000000000 --run-dir /path/to/direct-build-my-change-AbC123 --paths-file /path/to/run/owned-paths.txt`,
        `${DB} backfill-prepare --input-file /path/to/run/backfill-prepare.json`,
      ],
      content: [{ invocation: `${DB} backfill-prepare --input-file /path/to/run/backfill-prepare.json`, text: '{\n  "harness": "claude",\n  "cwd": "/path/to/project",\n  "document_file": "/path/to/sai-transfer-AbC123/document.md",\n  "document_hash": "0000000000000000000000000000000000000000000000000000000000000000",\n  "run_dir": "/path/to/direct-build-my-change-AbC123",\n  "paths_file": "/path/to/run/owned-paths.txt"\n}' }],
      flags: { '--input-file': { once: true }, ...flagFields([...BACKFILL_FLAGS, 'paths-file', 'backlog-origin']) },
    },
    'backfill-launch': {
      usage: [
        `${DB} backfill-launch ${CALLER_FLAGS} ${DOCUMENT_CALLER} --run-dir <dir> [--chat-language <language>]`,
        `${DB} backfill-launch --input-file <file>`,
      ],
      notes: [
        ...COMMON_NOTES,
        'Takes the `document_file` and `document_hash` that `backfill-prepare` returned. Refused (`backfill-not-prepared`) until `backfill-prepare` succeeded, and refused (`no-specs-route`) when the stored `backfill_route` is `no-specs`: nothing is opened on either refusal.',
        'Opens the backfill report directory, keeps it in the attempt state, writes the creation message to message-1.txt in that directory, and takes the no-commit-guard snapshot last.',
        'Result: {ok, run_dir, report_dir, report_file, route, notice?, transfer_dir, guard_base, message_file, message}. `route` is the dispatch route, as in `launch`. Send `message` to the worker created on `route`. The message ends with the warming switch only on a native route with warming on.',
        'A retry keeps the backfill report directory and retakes only the guard snapshot. /sai-direct-build carries `--run-dir` across retries.',
      ],
      examples: [
        `${DB} backfill-launch --harness claude --document-file /path/to/sai-transfer-AbC123/document.md --document-hash 0000000000000000000000000000000000000000000000000000000000000000 --run-dir /path/to/direct-build-my-change-AbC123`,
        `${DB} backfill-launch --input-file /path/to/run/backfill-launch.json`,
      ],
      content: [{ invocation: `${DB} backfill-launch --input-file /path/to/run/backfill-launch.json`, text: '{\n  "harness": "claude",\n  "cwd": "/path/to/project",\n  "document_file": "/path/to/sai-transfer-AbC123/document.md",\n  "document_hash": "0000000000000000000000000000000000000000000000000000000000000000",\n  "run_dir": "/path/to/direct-build-my-change-AbC123"\n}' }],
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
