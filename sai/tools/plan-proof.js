#!/usr/bin/env node

'use strict';

/**
 * plan-proof — approved checks, executed by a trusted issuer, bound to the exact
 * inputs they observed, and verified offline against a key the coordinator
 * holds. One mechanism serves every caller: `/sai-plan`'s producers, the
 * implement segment's fix RED and GREEN workers (`/sai-build`,
 * `/sai-deep-review`), and `/sai-build`'s expert in its final-verification
 * correction rounds. The caller names its stages and roles in the plan.
 *
 * A worker report, a worker-written file, and a bare sha256 are never proof of
 * execution: they are worker-writable, so they authenticate nothing. The proof is
 * produced by a narrow broker the coordinator starts:
 *
 *   - `broker start` loads the approved plan, generates an Ed25519 key pair whose
 *     private half stays in the broker's memory, opens a private socket (inside the
 *     proof directory, or a shortened reference under the system temp base when that
 *     path would exceed the UNIX socket limit), and prints the public-key fingerprint
 *     once. The worker's
 *     capability is execute-only: it may ask the broker to run an approved check,
 *     which is real execution, but it can obtain no signature for content of its
 *     own and cannot change the plan.
 *   - `run` sends one approved check id to the broker. The broker executes that
 *     check's approved command, writes the evidence record and its complete
 *     stdout and stderr, and signs the record. The signature and the plan digest
 *     bind the observation to the approved command and the exact inputs.
 *   - `verify --key <fingerprint>` checks each stored record against the broker's
 *     public key, so a record edited, fabricated, or signed by another broker is
 *     refused even though the proof directory is worker-writable. `--approval`
 *     pins the plan digest the coordinator approved, so an edited or re-approved
 *     plan is refused too.
 *
 * Signatures verify offline, so the broker may be stopped before verification;
 * only `run` needs it alive. A restarted broker mints a new key pair: evidence
 * signed by the previous one no longer verifies, and the checks are run again.
 *
 * A nonzero exit is not proof of an expected assertion failure. `expect` has two
 * values: `success` (the command must exit 0) and `assertion-failure` (the
 * command must exit nonzero, and the coordinator must read the full output and
 * record its own domain decision). `run` stores the complete stdout and stderr
 * beside the record and reports their digests; `verify` answers `domain-review`
 * until `--accept <check>=<output_digest>` records the coordinator's decision. A
 * generic nonzero exit never counts as success by itself.
 *
 * Binding: the record covers the plan digest, the argv, the cwd, the expectation,
 * and the content of every declared input path (a file by digest; a directory by
 * a digest over its file list). `verify` recomputes that binding against the
 * current tree, so a proof for changed, added, or missing inputs is stale, never
 * reused. A commit that changes no file content does not invalidate a proof.
 *
 * Reruns: a check whose `origin` is `rerun` is executed again by the verifier,
 * because its effect cannot be authenticated from a stored record. Use `rerun`
 * only for what a record cannot cover, never as a blanket policy.
 *
 * Report cross-check: `verify` can compare a closed worker report with the
 * evidence. The report is verified as a transfer reference and validated through
 * `worker-report-validator.js`; its terminal shape is unchanged, and its declared
 * test commands must be approved checks with accepted evidence while its
 * `changed_files` must lie inside the input surface of the selected checks that verified.
 *
 * Limits, named rather than hidden:
 *   - The fingerprint, the approval digest, and the report digests travel on the
 *     coordinator's command lines. What a worker can learn from them is not a
 *     signing key; a worker that reaches the socket can still ask for real
 *     executions of approved checks, and those are signed like any other.
 *   - A check observes; it must not modify its input surface. A command that
 *     changes a declared input during execution answers `inputs-changed` and never
 *     verifies.
 *   - Any file a command reads must be declared as an input; an undeclared file
 *     can change without making a proof stale, and that omission is the
 *     coordinator's responsibility at approval time.
 *   - A skipped input subtree (`.git`, `node_modules`) and an empty directory are
 *     not part of the binding digest.
 *   - `assertion-failure` checks always need the coordinator's domain decision;
 *     the tool never infers it from an exit code or output text.
 *
 * Sub-commands (JSON on stdout, one object per call):
 *   open --harness <claude|opencode> [--run-dir <dir>]
 *       Create one private proof directory and return its absolute path as `dir`.
 *       With --run-dir it lives inside a run directory the orchestration already
 *       owns (it must lie inside the harness SAI temp root) and closes with the run.
 *   approve --dir <dir> --input-file <plan.json>
 *       Validate the closed plan, store it with its digest, and return
 *       `{dir, approval, checks}`. A directory that already holds an approval is
 *       refused.
 *   broker start --dir <dir> --approval <digest> [--cwd <root>]
 *       Start the signing broker for that approval and project root; returns
 *       `{key, socket, pid}` once and keeps serving. `broker stop` ends it.
 *   run --dir <dir> --approval <digest> --check <id> [--timeout <duration>]
 *       Ask the broker to execute one approved check and sign its evidence. Exit 1
 *       when the observation misses the plan's mechanical expectation.
 *   verify --dir <dir> --approval <digest> [--key <fingerprint>] [--cwd <root>]
 *          [--accept <check>=<output_digest>]... [--stage <name>]...
 *          [--role <name>]... [--check <id>]... [--timeout <duration>]
 *          [--report-dir <dir> --report-path <path> [--report-sha256 <hex>] --command <name>]
 *       Verify the approval and every selected check: the signature, the closed
 *       shape, the current input binding, the output references, and the outcome.
 *       `--key` is required when a selected check has `origin: tool`. `--stage` and
 *       `--role` select the checks whose `stages` or `roles` name them; with
 *       neither, every check is required. Exit 0 only when the whole verdict is ok.
 *   close --dir <dir>
 *       Remove only that proof directory, once its broker has stopped.
 *
 * Exit codes: 0 = success; 1 = a check, binding, signature, or approval failed; 2 =
 * usage error or I/O failure, including a missing SAI temp root.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { makeTempDir, removeInside, resolveTempRoot, TempRootError } = require('./temp-root');
const { readInputBytes } = require('./input-reader');
const validator = require('./worker-report-validator');
const brokerKit = require('./plan-proof-broker');
const usageKit = require('./usage');

const { canonical, verifySignature } = brokerKit;

const MARKER = '.sai-proof';
const APPROVAL = 'approval.json';
const EVIDENCE = 'evidence';
const VERIFICATION = 'verification.json';
const DIR_PREFIX = 'sai-proof-';
const DIR_NAME = /^sai-proof-[A-Za-z0-9]{6}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const EXPECTATIONS = ['success', 'assertion-failure'];
const ORIGINS = ['tool', 'rerun'];
const VERSION = 1;
const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_BUFFER = 64 * 1024 * 1024;
const OUTPUT_TAIL = 4000;
const INPUT_WALK_LIMIT = 20000;
const INPUT_SKIPPED = new Set(['.git', 'node_modules']);
const PLAN_KEYS = ['version', 'checks'];
const CHECK_KEYS = ['id', 'stages', 'roles', 'command', 'cwd', 'inputs', 'expect', 'origin'];
const APPROVAL_KEYS = ['version', 'approved_at', 'plan_sha256', 'plan'];
const EVIDENCE_KEYS = [
  'version', 'check', 'plan_sha256', 'command', 'cwd', 'expect', 'exit_code', 'signal', 'outcome',
  'started_at', 'duration_ms', 'binding', 'binding_after', 'inputs', 'inputs_changed', 'output',
  'output_digest', 'key_fingerprint', 'signature',
];

/** A failed check on an approval, a plan, a binding, a signature, or an execution (exit 1). */
class CheckError extends Error {}
/** A usage error or an I/O failure (exit 2). */
class UsageError extends Error {}

const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

/** The digest of an output reference: what the coordinator reads and passes to --accept. */
const outputDigestOf = output => sha256(canonical({
  stdout_sha256: output.stdout.sha256,
  stdout_bytes: output.stdout.bytes,
  stderr_sha256: output.stderr.sha256,
  stderr_bytes: output.stderr.bytes,
}));

function lstatOrNull(target, io) {
  try {
    return io.lstatSync(target);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

function within(parent, target) {
  const relative = path.relative(parent, target);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/** Validate that `dir` is a proof directory created by `open` and return its resolved absolute path. */
function checkProofDir(dir, { io = fs, uid = process.getuid?.() } = {}) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) throw new CheckError('Proof directory must be an absolute path');
  const resolved = path.resolve(dir);
  if (!DIR_NAME.test(path.basename(resolved))) throw new CheckError('Not a proof directory: unexpected name');
  const stat = lstatOrNull(resolved, io);
  if (!stat || !stat.isDirectory() || stat.isSymbolicLink()) {
    throw new CheckError('Proof directory must be an existing directory that is not a symbolic link');
  }
  if (Number.isInteger(uid) && stat.uid !== uid) throw new CheckError('Proof directory is not owned by the current user');
  const marker = lstatOrNull(path.join(resolved, MARKER), io);
  if (!marker || !marker.isFile()) throw new CheckError('Not a proof directory: marker file missing');
  return resolved;
}

/**
 * Create one private proof directory inside a run directory the orchestration
 * already owns. The run directory must lie inside the harness's SAI temp root, so
 * the proof resource closes with the run and never leaks into a separate root.
 */
function openInsideRun(harness, runDir, { io = fs, uid = process.getuid?.(), ...options } = {}) {
  if (typeof runDir !== 'string' || !path.isAbsolute(runDir)) throw new CheckError('--run-dir must be an absolute path');
  const resolved = path.resolve(runDir);
  const stat = lstatOrNull(resolved, io);
  if (!stat || !stat.isDirectory() || stat.isSymbolicLink()) {
    throw new CheckError('--run-dir must be an existing directory that is not a symbolic link');
  }
  if (Number.isInteger(uid) && stat.uid !== uid) throw new CheckError('--run-dir is not owned by the current user');
  let root;
  try {
    root = resolveTempRoot(harness, { ...options, io, create: false });
  } catch (error) {
    throw error instanceof TempRootError ? new UsageError(error.message) : error;
  }
  if (!root) throw new UsageError(`the SAI temp root of ${harness} is missing, so --run-dir cannot be accepted`);
  const realRoot = io.realpathSync(root);
  const realRun = io.realpathSync(resolved);
  if (realRun !== realRoot && !within(realRoot, realRun)) {
    throw new CheckError(`--run-dir must lie inside ${realRoot}`);
  }
  const dir = io.mkdtempSync(path.join(realRun, DIR_PREFIX));
  io.writeFileSync(path.join(dir, MARKER), '', { mode: 0o600, flag: 'wx' });
  return { dir };
}

/** Create one private proof directory under the SAI temp root, or inside the run directory. */
function open(harness, options = {}) {
  const { io = fs } = options;
  if (options.runDir !== undefined) return openInsideRun(harness, options.runDir, options);
  let dir;
  try {
    dir = makeTempDir(harness, DIR_PREFIX, options);
  } catch (error) {
    throw error instanceof TempRootError ? new UsageError(error.message) : error;
  }
  try {
    io.writeFileSync(path.join(dir, MARKER), '', { mode: 0o600, flag: 'wx' });
  } catch (error) {
    try { removeInside(harness, dir, options); } catch (cleanupError) {
      error.message += `; could not remove ${dir}: ${cleanupError.message}`;
    }
    throw error;
  }
  return { dir };
}

/** A relative path with forward slashes, as its segments; anything that could escape is refused. */
function relativeSegments(value, label) {
  if (typeof value !== 'string' || value === '' || path.isAbsolute(value) || /[\\:\0]/.test(value)) {
    throw new CheckError(`${label} must be a relative path with forward slashes`);
  }
  const segments = value.split('/');
  if (segments.some(segment => segment === '' || segment === '.' || segment === '..')) {
    throw new CheckError(`${label} must not contain empty, "." or ".." segments`);
  }
  return segments;
}

/** Resolve a relative path inside `root`, refusing a missing path and a symbolic link at any segment. */
function resolveInside(root, relative, label, io) {
  if (relative === '.') return root;
  const segments = relativeSegments(relative, label);
  let current = root;
  for (const segment of segments) {
    current = path.join(current, segment);
    const stat = lstatOrNull(current, io);
    if (!stat) throw new CheckError(`${label} is missing: ${relative}`);
    if (stat.isSymbolicLink()) throw new CheckError(`${label} passes through a symbolic link: ${relative}`);
  }
  return current;
}

/**
 * One entry of an input surface: a file with its content digest, or a directory
 * with a digest over its file list. A missing or symbolic-link path is refused.
 */
function surfaceEntry(root, relative, io) {
  const segments = relativeSegments(relative, `input path "${relative}"`);
  let current = root;
  let stat = null;
  for (const segment of segments) {
    current = path.join(current, segment);
    stat = lstatOrNull(current, io);
    if (!stat) throw new CheckError(`input surface path is missing: ${relative}`);
    if (stat.isSymbolicLink()) throw new CheckError(`input surface path passes through a symbolic link: ${relative}`);
  }
  if (stat.isFile()) return { path: relative, type: 'file', sha256: sha256(io.readFileSync(current)) };
  if (!stat.isDirectory()) throw new CheckError(`input surface path is not a file or directory: ${relative}`);
  const files = [];
  const visited = { count: 0 };
  const walk = (directory, prefix) => {
    for (const entry of io.readdirSync(directory, { withFileTypes: true })) {
      if (INPUT_SKIPPED.has(entry.name)) continue;
      if (++visited.count > INPUT_WALK_LIMIT) throw new CheckError(`input surface path "${relative}" exceeds ${INPUT_WALK_LIMIT} entries`);
      const target = path.join(directory, entry.name);
      const where = `${prefix}/${entry.name}`;
      if (entry.isSymbolicLink()) throw new CheckError(`input surface path contains a symbolic link: ${where}`);
      if (entry.isDirectory()) walk(target, where);
      else if (entry.isFile()) files.push({ path: where, sha256: sha256(io.readFileSync(target)) });
      else throw new CheckError(`input surface path contains a non-file entry: ${where}`);
    }
  };
  walk(current, relative);
  files.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
  return { path: relative, type: 'directory', sha256: sha256(canonical(files)) };
}

/** The input surface of one check, in the order the plan declares it. */
const surfaceOf = (root, check, io) => check.inputs.map(relative => surfaceEntry(root, relative, io));

/** The digest that binds a check's command and expectation to the exact content it observed. */
const bindingOf = (planSha, check, entries) => sha256(canonical({
  version: VERSION,
  plan_sha256: planSha,
  check: check.id,
  command: check.command,
  cwd: check.cwd,
  expect: check.expect,
  inputs: entries,
}));

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isName = value => typeof value === 'string' && ID.test(value);
const isNameList = value => Array.isArray(value) && value.length > 0 && value.every(isName) && new Set(value).size === value.length;

/** The problems of an approved plan, closed: missing, extra, malformed, or duplicated fields are named. */
function validatePlan(plan) {
  if (!isRecord(plan)) return ['plan must be an object'];
  const errors = [];
  for (const key of Object.keys(plan)) if (!PLAN_KEYS.includes(key)) errors.push(`plan has the unknown key ${key}`);
  for (const key of PLAN_KEYS) if (!(key in plan)) errors.push(`plan.${key} is missing`);
  if (!errors.length) {
    if (plan.version !== VERSION) errors.push(`plan.version must be ${VERSION}`);
    if (!Array.isArray(plan.checks) || plan.checks.length === 0) errors.push('plan.checks must be a non-empty array');
  }
  if (!Array.isArray(plan.checks)) return errors;
  const ids = new Set();
  plan.checks.forEach((check, index) => {
    const at = `plan.checks[${index}]`;
    if (!isRecord(check)) {
      errors.push(`${at} must be an object`);
      return;
    }
    for (const key of Object.keys(check)) if (!CHECK_KEYS.includes(key)) errors.push(`${at} has the unknown key ${key}`);
    for (const key of CHECK_KEYS) if (!(key in check) && key !== 'cwd' && key !== 'origin') errors.push(`${at}.${key} is missing`);
    if ('id' in check) {
      if (!isName(check.id)) errors.push(`${at}.id must match ${ID}`);
      else if (ids.has(check.id)) errors.push(`${at}.id duplicates ${check.id}`);
      else ids.add(check.id);
    }
    if ('stages' in check && !isNameList(check.stages)) errors.push(`${at}.stages must be a non-empty list of distinct stage names`);
    if ('roles' in check && !isNameList(check.roles)) errors.push(`${at}.roles must be a non-empty list of distinct role names`);
    if ('command' in check) {
      const command = check.command;
      if (!Array.isArray(command) || command.length === 0) errors.push(`${at}.command must be a non-empty argv array`);
      else if (command.some(argument => typeof argument !== 'string' || argument === '' || argument.includes('\0'))) {
        errors.push(`${at}.command must hold non-empty strings without NUL`);
      }
    }
    if ('cwd' in check) {
      try { if (check.cwd !== '.') relativeSegments(check.cwd, `${at}.cwd`); } catch (error) { errors.push(error.message); }
    }
    if ('inputs' in check) {
      if (!Array.isArray(check.inputs)) errors.push(`${at}.inputs must be an array (an empty array is valid)`);
      else {
        const seen = new Set();
        for (const input of check.inputs) {
          try {
            relativeSegments(input, `${at}.inputs`);
            if (seen.has(input)) errors.push(`${at}.inputs lists ${input} twice`);
            seen.add(input);
          } catch (error) { errors.push(error.message); }
        }
      }
    }
    if ('expect' in check && !EXPECTATIONS.includes(check.expect)) {
      errors.push(`${at}.expect must be one of [${EXPECTATIONS.join(', ')}], got "${check.expect}"`);
    }
    if ('origin' in check && !ORIGINS.includes(check.origin)) {
      errors.push(`${at}.origin must be one of [${ORIGINS.join(', ')}], got "${check.origin}"`);
    }
    if (check.origin === 'rerun' && check.expect === 'assertion-failure') {
      errors.push(`${at} cannot combine origin rerun with expect assertion-failure: a rerun keeps no stored output to accept`);
    }
  });
  return errors;
}

/** A normalized check: `cwd` and `origin` take their defaults once, so downstream comparisons are exact. */
function normalizePlan(plan) {
  return {
    version: plan.version,
    checks: plan.checks.map(check => ({
      id: check.id,
      stages: [...check.stages],
      roles: [...check.roles],
      command: [...check.command],
      cwd: check.cwd === undefined ? '.' : check.cwd,
      inputs: [...check.inputs],
      expect: check.expect,
      origin: check.origin === undefined ? 'tool' : check.origin,
    })),
  };
}

const BRIEF_KEYS = ['version', 'stages', 'roles', 'inputs', 'expectations', 'companion_checks'];
const BRIEF_REQUIRED = ['version', 'stages', 'roles', 'inputs'];

/** The problems of the coordinator input of `build`, closed: the gate's stages, roles, shared inputs, and companion checks. */
function briefProblems(brief) {
  if (!isRecord(brief)) return ['the build input must be an object'];
  const errors = [];
  for (const key of Object.keys(brief)) if (!BRIEF_KEYS.includes(key)) errors.push(`the build input has the unknown key ${key}`);
  for (const key of BRIEF_REQUIRED) if (!(key in brief)) errors.push(`the build input is missing ${key}`);
  if ('version' in brief && brief.version !== VERSION) errors.push(`the build input version must be ${VERSION}`);
  if ('stages' in brief && !isNameList(brief.stages)) errors.push('stages must be a non-empty list of distinct stage names');
  if ('roles' in brief && !isNameList(brief.roles)) errors.push('roles must be a non-empty list of distinct role names');
  if ('inputs' in brief && !Array.isArray(brief.inputs)) errors.push('inputs must be an array (an empty array is valid)');
  if ('expectations' in brief && !isRecord(brief.expectations)) errors.push('expectations must map step numbers to expected outcomes');
  if ('companion_checks' in brief && !Array.isArray(brief.companion_checks)) errors.push('companion_checks must be an array');
  return errors;
}

/** One step check of a Plan RED report: its test command as a bash line, its tests' paths as inputs. */
function stepCheck(step, brief) {
  return {
    id: `step-${step.step}`,
    stages: brief.stages,
    roles: brief.roles,
    command: ['bash', '-c', step.test_command],
    inputs: [...new Set([...brief.inputs, ...step.tests.map(test => test.path)])],
    expect: brief.expectations[step.step],
  };
}

/**
 * Build the approvable plan of one gate from a completed Plan RED report. Its `plan_tests` steps become step
 * checks; a closure-only report (`plan_tests: []`) becomes one manifest check from its `test_command`. The result
 * is a plan for `approve`, never an approval: it is validated here, and the coordinator reviews it before approve.
 */
function buildPlan(reportBytes, brief) {
  const problems = briefProblems(brief);
  if (problems.length !== 0) throw new CheckError(`invalid build input: ${problems.join('; ')}`);
  const verdict = validator.validateBytes(reportBytes, 'terminal', { command: 'implement', source: 'the report file' });
  if (!verdict.ok) throw new CheckError(`invalid implement report: ${verdict.errors.join('; ')}`);
  const report = verdict.payload;
  if (report.status !== 'completed') throw new CheckError(`the report status is ${report.status}: only a completed Plan RED report builds a plan`);
  if (!('plan_tests' in report)) throw new CheckError('the report has no plan_tests: send plan_tests [] for a closure-only plan, or the steps of the plan');
  const steps = report.plan_tests.map(step => step.step);
  const duplicated = steps.filter((step, index) => steps.indexOf(step) !== index);
  if (duplicated.length !== 0) throw new CheckError(`the report plan_tests repeats step ${duplicated[0]}`);
  const expectedSteps = new Set(steps.map(String));
  for (const key of Object.keys(brief.expectations || {})) {
    if (!expectedSteps.delete(key)) throw new CheckError(`invalid build input: expectations names unknown step ${key}`);
  }
  if (expectedSteps.size) throw new CheckError(`invalid build input: missing expectations for steps ${[...expectedSteps].join(', ')}`);
  const checks = report.plan_tests.length === 0
    ? [{ id: 'manifest-verify', stages: brief.stages, roles: brief.roles, command: ['bash', '-c', report.test_command], inputs: brief.inputs, expect: 'success' }]
    : report.plan_tests.map(step => stepCheck(step, brief));
  const plan = { version: VERSION, checks: [...(brief.companion_checks || []), ...checks] };
  const errors = validatePlan(plan);
  if (errors.length !== 0) throw new CheckError(`the built plan is invalid: ${errors.join('; ')}`);
  return { plan, checks: plan.checks.map(check => check.id) };
}

/** Parse the coordinator input of `build`; a text that is not JSON is a usage error. */
function parseBrief(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new UsageError(`build requires a JSON input: ${error.message}`);
  }
}

/** Approve one plan in a proof directory and return its digest. A second approval is refused. */
function approve(dir, text, { io = fs, now = () => new Date().toISOString() } = {}) {
  const root = checkProofDir(dir, { io });
  const target = path.join(root, APPROVAL);
  if (lstatOrNull(target, io)) throw new CheckError('an approved plan already exists in this proof directory');
  let plan;
  try {
    plan = JSON.parse(text);
  } catch (error) {
    throw new UsageError(`approve requires a JSON plan: ${error.message}`);
  }
  const errors = validatePlan(plan);
  if (errors.length !== 0) throw new CheckError(`invalid approved plan: ${errors.join('; ')}`);
  const normalized = normalizePlan(plan);
  const planSha = sha256(canonical(normalized));
  io.writeFileSync(target, `${JSON.stringify({ version: VERSION, approved_at: now(), plan_sha256: planSha, plan: normalized }, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
  const warnings = chainWarnings(normalized.checks);
  return { dir: root, approval: planSha, checks: normalized.checks.map(check => check.id), ...(warnings.length ? { warnings } : {}) };
}

/** Segments of an `&&` chain that run tests; a `cd` segment is navigation, never a test run. */
const TEST_RUN = /\b(test|tests|pytest|unittest|jest|vitest|mocha|rspec|phpunit|ctest|runtests)\b/i;

/**
 * A warning, never a rejection, for an assertion-failure check whose shell script chains
 * several test runs with `&&`: the first expected failure stops the chain, so later tests never run.
 */
function chainWarnings(checks) {
  const warnings = [];
  for (const check of checks) {
    if (check.expect !== 'assertion-failure') continue;
    const [executable, flag, script] = check.command;
    if (SHELL_COMMANDS.get(path.basename(executable)) !== flag || typeof script !== 'string') continue;
    if (script === null || !script.includes('&&')) continue;
    const runs = script.split('&&').map(segment => segment.trim()).filter(segment => !/^cd\s/.test(segment) && TEST_RUN.test(segment));
    if (runs.length >= 2) {
      warnings.push({
        check: check.id,
        detail: `the expected assertion failure stops the && chain at its first failing test run, so the ${runs.length} chained test runs may not all run; give each test run its own check`,
      });
    }
  }
  return warnings;
}

/** Load the approval and compare it with the digest the coordinator holds. Any broken link is a CheckError. */
function loadApproval(root, approval, io) {
  if (typeof approval !== 'string' || !SHA256.test(approval)) {
    throw new UsageError('--approval must be the 64-hex digest approve printed');
  }
  let raw;
  try {
    raw = io.readFileSync(path.join(root, APPROVAL), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') throw new CheckError('no approved plan in this proof directory');
    throw error;
  }
  let record;
  try {
    record = JSON.parse(raw);
  } catch (error) {
    throw new CheckError('approval.json is not valid JSON');
  }
  if (!isRecord(record)) throw new CheckError('approval.json must hold one object');
  const extra = Object.keys(record).find(key => !APPROVAL_KEYS.includes(key));
  if (extra) throw new CheckError(`approval.json has the unknown key ${extra}`);
  for (const key of APPROVAL_KEYS) if (!(key in record)) throw new CheckError(`approval.json is missing ${key}`);
  if (record.version !== VERSION) throw new CheckError(`approval.json.version must be ${VERSION}`);
  const errors = validatePlan(record.plan);
  if (errors.length !== 0) throw new CheckError(`the approved plan is invalid: ${errors.join('; ')}`);
  const plan = normalizePlan(record.plan);
  if (sha256(canonical(plan)) !== record.plan_sha256) throw new CheckError('the stored plan does not match its recorded digest');
  if (record.plan_sha256 !== approval) {
    throw new CheckError('the stored approval does not match the digest the coordinator holds (the plan was edited or re-approved)');
  }
  return { plan, plan_sha256: record.plan_sha256 };
}

/** Parse a duration written as a whole number and a unit (ms, s, m, h). */
function parseTimeout(value) {
  const match = /^(\d+)(ms|s|m|h)?$/.exec(String(value));
  if (!match) throw new UsageError('--timeout must be a whole number followed by ms, s, m, or h');
  return Number(match[1]) * { ms: 1, s: 1000, m: 60 * 1000, h: 60 * 60 * 1000 }[match[2] || 'ms'];
}

/** The project root a check runs in: an existing real directory, resolved once. */
function projectRoot(value, io) {
  const resolved = path.resolve(value === undefined ? process.cwd() : value);
  let real;
  try {
    real = io.realpathSync(resolved);
  } catch (error) {
    throw new UsageError(`--cwd must name an existing project root: ${error.message}`);
  }
  if (!io.lstatSync(real).isDirectory()) throw new UsageError('--cwd must name a directory');
  return real;
}

/** The child environment: the caller's, without the test runner's context marker. */
function childEnvironment(env) {
  const { NODE_TEST_CONTEXT, ...rest } = env;
  return rest;
}

/** The bounded tail of one stream, for the coordinator's immediate message. */
const tailOf = bytes => (bytes.length <= OUTPUT_TAIL ? bytes.toString('utf8') : bytes.subarray(bytes.length - OUTPUT_TAIL).toString('utf8'));

/**
 * Execute one approved check. The binding is computed before and after the run, so
 * a command that changes its own input surface is visible as `inputs-changed`.
 */
function executeCheck(check, planSha, { root, timeoutMs = DEFAULT_TIMEOUT_MS, io = fs, env = process.env, spawn = spawnSync } = {}) {
  const before = surfaceOf(root, check, io);
  const binding = bindingOf(planSha, check, before);
  const cwd = resolveInside(root, check.cwd, 'the approved cwd', io);
  const started = Date.now();
  const startedAt = new Date(started).toISOString();
  const result = spawn(check.command[0], check.command.slice(1), {
    cwd,
    timeout: timeoutMs,
    maxBuffer: MAX_BUFFER,
    encoding: 'buffer',
    env: childEnvironment(env),
  });
  const durationMs = Date.now() - started;
  const stdout = Buffer.isBuffer(result.stdout) ? result.stdout : Buffer.from(result.stdout || '');
  const stderr = Buffer.isBuffer(result.stderr) ? result.stderr : Buffer.from(result.stderr || '');
  const signal = result.signal || null;
  const timedOut = Boolean(result.error && result.error.code === 'ETIMEDOUT');
  const exitCode = Number.isInteger(result.status) ? result.status : null;
  let outcome;
  if (result.error && !timedOut) outcome = 'spawn-failed';
  else if (timedOut) outcome = 'timed-out';
  else if (exitCode === 0) outcome = check.expect === 'success' ? 'passed' : 'unexpected-success';
  else outcome = check.expect === 'success' ? 'failed' : 'nonzero';
  let bindingAfter = null;
  let inputsChanged = false;
  try {
    bindingAfter = bindingOf(planSha, check, surfaceOf(root, check, io));
    inputsChanged = bindingAfter !== binding;
  } catch (error) {
    inputsChanged = true;
  }
  return {
    record: {
      version: VERSION,
      check: check.id,
      plan_sha256: planSha,
      command: [...check.command],
      cwd: check.cwd,
      expect: check.expect,
      exit_code: exitCode,
      signal,
      outcome,
      started_at: startedAt,
      duration_ms: durationMs,
      binding,
      binding_after: bindingAfter,
      inputs: before,
      inputs_changed: inputsChanged,
    },
    stdout,
    stderr,
  };
}

/** Whether an outcome meets the plan's mechanical expectation (a domain decision is still owed on `nonzero`). */
const expectedOutcome = (check, outcome) => (check.expect === 'success' ? outcome === 'passed' : outcome === 'nonzero');

/**
 * Write the evidence record and its complete output, signed by the broker. The
 * signature covers every field but itself, so the record cannot be edited after
 * the broker issued it.
 */
function writeSignedEvidence(root, check, record, stdout, stderr, { sign, key }, io) {
  const directory = path.join(root, EVIDENCE);
  const stat = lstatOrNull(directory, io);
  if (stat && (!stat.isDirectory() || stat.isSymbolicLink())) throw new CheckError('the evidence path is not a plain directory');
  if (!stat) io.mkdirSync(directory, { mode: 0o700 });
  const output = {
    stdout: { path: `${EVIDENCE}/${check.id}.stdout`, sha256: sha256(stdout), bytes: stdout.length },
    stderr: { path: `${EVIDENCE}/${check.id}.stderr`, sha256: sha256(stderr), bytes: stderr.length },
  };
  const body = { ...record, output, output_digest: outputDigestOf(output), key_fingerprint: key };
  const complete = { ...body, signature: sign(body) };
  const bytes = Buffer.from(`${JSON.stringify(complete, null, 2)}\n`);
  io.writeFileSync(path.join(root, output.stdout.path), stdout, { mode: 0o600 });
  io.writeFileSync(path.join(root, output.stderr.path), stderr, { mode: 0o600 });
  const draft = path.join(directory, `.${check.id}.draft-${process.pid}-${crypto.randomBytes(4).toString('hex')}`);
  io.writeFileSync(draft, bytes, { mode: 0o600, flag: 'wx' });
  io.renameSync(draft, path.join(directory, `${check.id}.json`));
  return {
    record: complete,
    bytes,
    output,
    output_digest: complete.output_digest,
    expected: expectedOutcome(check, record.outcome) && !record.inputs_changed,
  };
}

/** Ask the broker to run one approved check; the broker executes, signs, and writes the evidence. */
async function run(dir, approval, id, options = {}) {
  const { io = fs, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const root = checkProofDir(dir, { io });
  const { plan, plan_sha256 } = loadApproval(root, approval, io);
  const check = plan.checks.find(candidate => candidate.id === id);
  if (!check) throw new CheckError(`not an approved check: ${id} (approved: ${plan.checks.map(candidate => candidate.id).join(', ')})`);
  let broker;
  try {
    broker = brokerKit.loadBroker(root, null, { io });
  } catch (error) {
    throw new CheckError(error.message);
  }
  if (broker.record.approval !== plan_sha256) throw new CheckError('the broker record was issued for another approved plan');
  let answer;
  try {
    answer = await brokerKit.request(root, { op: 'run', check: check.id, timeout: timeoutMs }, { io, timeoutMs: timeoutMs + 60000 });
  } catch (error) {
    throw new CheckError(error.message);
  }
  if (!answer.ok && answer.error) throw new CheckError(answer.error);
  return { ...answer, dir: root, approval: plan_sha256 };
}

/** The output files of a record, read back and compared with the digests the record carries. */
function readOutput(proofRoot, check, record, io, streams = null) {
  const output = {};
  for (const stream of ['stdout', 'stderr']) {
    const reference = record.output && record.output[stream];
    if (!isRecord(reference)) return { error: `the evidence record is missing output.${stream}` };
    if (reference.path !== `${EVIDENCE}/${check.id}.${stream}`) return { error: `the evidence record names an unexpected ${stream} path` };
    const target = path.join(proofRoot, EVIDENCE, `${check.id}.${stream}`);
    let bytes;
    try {
      bytes = io.readFileSync(target);
    } catch (error) {
      return { error: `the ${stream} output file is unreadable: ${error.code || error.message}` };
    }
    if (bytes.length !== reference.bytes || sha256(bytes) !== reference.sha256) {
      return { error: `the ${stream} output file does not match the evidence record` };
    }
    output[stream] = { path: reference.path, sha256: reference.sha256, bytes: reference.bytes };
    if (streams) streams.push({ stream, path: reference.path, text: bytes.toString('utf8') });
  }
  return { output };
}

function authenticatedStreams(root, result, io) {
  const streams = [];
  const { error } = readOutput(root, { id: result.check }, result, io, streams);
  if (error) throw new CheckError(`${result.check}: ${error}`);
  return streams;
}

/**
 * Read one evidence record, authenticate its signature with the broker public key,
 * and compare it with the approved check and the current tree. A `nonzero`
 * assertion-failure record needs the coordinator's `--accept` decision.
 */
function evaluateToolCheck(check, planSha, { proofRoot, root, key, publicKey, accept, io }) {
  const target = path.join(proofRoot, EVIDENCE, `${check.id}.json`);
  let bytes;
  try {
    bytes = io.readFileSync(target);
  } catch (error) {
    if (error.code === 'ENOENT') return { check: check.id, status: 'missing', detail: `no evidence record at ${path.join(EVIDENCE, `${check.id}.json`)}` };
    throw error;
  }
  let record;
  try {
    record = JSON.parse(bytes.toString('utf8'));
  } catch (error) {
    return { check: check.id, status: 'invalid', detail: 'the evidence record is not valid JSON' };
  }
  if (!isRecord(record)) return { check: check.id, status: 'invalid', detail: 'the evidence record must be one object' };
  const extra = Object.keys(record).find(name => !EVIDENCE_KEYS.includes(name));
  if (extra) return { check: check.id, status: 'invalid', detail: `the evidence record has the unknown key ${extra}` };
  for (const name of EVIDENCE_KEYS) if (!(name in record)) return { check: check.id, status: 'invalid', detail: `the evidence record is missing ${name}` };
  if (record.version !== VERSION) return { check: check.id, status: 'invalid', detail: `the evidence record version must be ${VERSION}` };
  if (record.key_fingerprint !== key) {
    return { check: check.id, status: 'invalid', detail: 'the evidence record was issued by another broker, not the one whose key the coordinator holds' };
  }
  if (!verifySignature(record, publicKey)) {
    return { check: check.id, status: 'invalid', detail: 'the evidence signature does not hold (the record was edited or fabricated)' };
  }
  const disagreement = record.check !== check.id ? 'check'
    : record.plan_sha256 !== planSha ? 'plan_sha256'
      : canonical(record.command) !== canonical(check.command) ? 'command'
        : record.cwd !== check.cwd ? 'cwd'
          : record.expect !== check.expect ? 'expect' : null;
  if (disagreement) return { check: check.id, status: 'invalid', detail: `the evidence record disagrees with the approved check on ${disagreement}` };
  if (record.inputs_changed) return { check: check.id, status: 'invalid', detail: 'the command changed its own input surface during execution' };
  if (record.outcome === 'timed-out' || record.outcome === 'spawn-failed') {
    return { check: check.id, status: 'invalid', detail: `the command ended as ${record.outcome}` };
  }
  const published = readOutput(proofRoot, check, record, io);
  if (published.error) return { check: check.id, status: 'invalid', detail: published.error };
  const outputDigest = outputDigestOf(published.output);
  if (record.output_digest !== outputDigest) {
    return { check: check.id, status: 'invalid', detail: 'the output digest does not match the evidence record' };
  }
  let current;
  try {
    current = surfaceOf(root, check, io);
  } catch (error) {
    return { check: check.id, status: 'stale', detail: error.message };
  }
  const currentBinding = bindingOf(planSha, check, current);
  if (currentBinding !== record.binding) {
    return { check: check.id, status: 'stale', binding: record.binding, current_binding: currentBinding, detail: 'the input surface changed after this proof was recorded' };
  }
  const common = {
    check: check.id,
    outcome: record.outcome,
    exit_code: record.exit_code,
    duration_ms: record.duration_ms,
    binding: record.binding,
    output: published.output,
    output_digest: outputDigest,
    key_fingerprint: key,
  };
  if (check.expect === 'assertion-failure' && record.outcome === 'nonzero') {
    if (accept === undefined) {
      return {
        ...common,
        status: 'domain-review',
        detail: 'the command exited nonzero; read the output and pass --accept <check>=<output_digest> to record the coordinator domain decision',
      };
    }
    if (accept !== outputDigest) {
      return { ...common, status: 'domain-mismatch', detail: 'the accepted output digest does not name this evidence' };
    }
    return { ...common, status: 'ok', accepted: 'domain' };
  }
  if (!expectedOutcome(check, record.outcome)) {
    return { ...common, status: 'unexpected-result', detail: `the outcome ${record.outcome} does not meet the expectation ${check.expect}` };
  }
  return { ...common, status: 'ok', accepted: 'mechanical' };
}

/**
 * Execute a `rerun` check now, because a stored record cannot authenticate its
 * effect. A rerun cannot prove an expected assertion failure (it keeps no output
 * for a domain decision), so the plan rule refuses that combination and this
 * guard refuses it again rather than reporting an acceptance it cannot support.
 */
function evaluateRerunCheck(check, planSha, { root, io, env, timeoutMs }) {
  if (check.expect !== 'success') {
    return { check: check.id, status: 'unsupported', detail: 'a rerun check cannot prove an assertion failure; use origin tool so the broker exposes the output' };
  }
  const { record, stdout, stderr } = executeCheck(check, planSha, { root, timeoutMs, io, env });
  if (record.inputs_changed) {
    return { check: check.id, status: 'invalid', outcome: record.outcome, detail: 'the command changed its own input surface during execution' };
  }
  if (record.outcome === 'timed-out' || record.outcome === 'spawn-failed') {
    return { check: check.id, status: 'invalid', outcome: record.outcome, detail: `the command ended as ${record.outcome}` };
  }
  const output = {
    stdout: { path: null, sha256: sha256(stdout), bytes: stdout.length },
    stderr: { path: null, sha256: sha256(stderr), bytes: stderr.length },
  };
  const common = {
    check: check.id, outcome: record.outcome, exit_code: record.exit_code, duration_ms: record.duration_ms,
    binding: record.binding, output, output_digest: outputDigestOf(output), rerun: true,
  };
  if (record.outcome !== 'passed') {
    return { ...common, status: 'unexpected-result', detail: `the outcome ${record.outcome} does not meet the expectation success` };
  }
  return { ...common, status: 'ok', accepted: 'mechanical' };
}

/** A relative path as the repository spells it: forward slashes, no leading `./`. */
const repoPath = value => String(value).replace(/\\/g, '/').replace(/^\.\//, '');

/** Whether an approved input path contains a repository path. */
const coversInput = (input, target) => target === input || target.startsWith(`${input}/`);

/**
 * The shell forms the report comparison understands. A check whose whole command
 * is `[<shell>, <flag>, <raw>]` is bound by the raw script, exactly as approved.
 */
const SHELL_COMMANDS = new Map([
  ['sh', '-c'], ['bash', '-c'], ['dash', '-c'], ['zsh', '-c'],
  ['cmd', '/c'], ['cmd.exe', '/c'], ['powershell', '-Command'], ['pwsh', '-Command'],
]);
/** Arguments a single-space join renders without ambiguity, a Windows path's backslashes included. */
const PLAIN_ARGUMENT = /^[A-Za-z0-9_@%+=:,.\\/-]+$/;

/** The raw script of an approved shell command, or null. */
function shellScriptOf(command) {
  if (!Array.isArray(command) || command.length !== 3) return null;
  const flag = SHELL_COMMANDS.get(command[0]);
  return flag !== undefined && command[1] === flag ? command[2] : null;
}

/** A lossless single-line form of a direct argv, or null when a join would be ambiguous. */
function directFormOf(command) {
  if (!Array.isArray(command) || command.length === 0) return null;
  return command.every(argument => typeof argument === 'string' && PLAIN_ARGUMENT.test(argument)) ? command.join(' ') : null;
}

/**
 * Whether a report's declared command string names this approved check exactly.
 * A shell script compares with the raw script; a direct argv compares with its
 * lossless join, and only when every argument is a plain token. No whitespace is
 * normalized: a quoted selector that a join cannot reproduce matches nothing, and
 * the shell form is the way to declare it.
 */
function declaredMatches(command, declared) {
  if (typeof declared !== 'string' || declared === '') return false;
  const script = shellScriptOf(command);
  if (script !== null) return declared === script;
  const direct = directFormOf(command);
  return direct !== null && declared === direct;
}

const IDENTIFIER_CHAR = /[\p{L}\p{N}_$]/u;

function namePosition(line, name, declaredPath) {
  if (!name) return -1;
  const searchable = declaredPath ? line.replaceAll(declaredPath, ' '.repeat(declaredPath.length)) : line;
  let at = searchable.indexOf(name);
  while (at >= 0) {
    const end = at + name.length;
    if (!IDENTIFIER_CHAR.test(searchable[at - 1] || '') && !IDENTIFIER_CHAR.test(searchable[end] || '')) return at;
    at = searchable.indexOf(name, at + 1);
  }
  return -1;
}

const ignoredLine = (line, name) => IGNORED_LINE.test(line.replaceAll(name, ' '));

/**
 * The lines of one stream that name a test as a whole word. An ignored line, and a line on which
 * a longer plan test name also occurs, names no test unambiguously, so it is not a match.
 */
function namedLines(text, name, longer, declaredPath) {
  const lines = [];
  text.split('\n').forEach((line, index) => {
    const at = namePosition(line, name, declaredPath);
    if (at < 0 || ignoredLine(line, name) || longer.some(other => line.includes(other))) return;
    lines.push({ line: index + 1, text: clipAround(line, at, name.length) });
  });
  return lines;
}

/**
 * The evidence a completed report's plan_tests needs before acceptance. Each test runs under its
 * step command, which must be an approved check of the expected outcome (an assertion failure, or a
 * pass for an accepted regression guard), with an accepted result, and the test's name must name it
 * unambiguously in that check's authenticated output. Each match is labeled with the declared path.
 */
function planTestEvidence(items, { plan, results, proofRoot, io }) {
  const problems = [];
  const labeled = [];
  const list = Array.isArray(items) ? items : [];
  const outputs = new Map();
  const allNames = list.flatMap(item => (Array.isArray(item.tests) ? item.tests : []).map(test => test.name));
  for (const item of list) {
    for (const test of Array.isArray(item.tests) ? item.tests : []) {
      const at = `${test.path}::${test.name}`;
      const guard = test.regression_guard === true;
      // One command can run both a passing guard and an expected failing test.
      const expect = item.tests.every(entry => entry.regression_guard === true) ? 'success' : 'assertion-failure';
      const candidates = plan.checks.filter(candidate => candidate.expect === expect && declaredMatches(candidate.command, item.test_command));
      const check = candidates.find(candidate => results.some(result => result.check === candidate.id && result.status === 'ok' && !result.rerun)) || candidates[0];
      if (!check) {
        problems.push(`${at} has no approved ${expect} check for its step command`);
        continue;
      }
      const result = results.find(candidate => candidate.check === check.id && candidate.rerun !== true);
      if (!result || result.status !== 'ok') {
        problems.push(`${at} has no accepted evidence in check ${check.id}`);
        continue;
      }
      const accepted = expect === 'success' ? 'mechanical' : 'domain';
      if (result.accepted !== accepted) {
        problems.push(`${at} needs ${guard ? 'a pass' : 'an assertion failure'}, which check ${check.id} does not show`);
        continue;
      }
      if (!outputs.has(check.id)) outputs.set(check.id, authenticatedStreams(proofRoot, result, io));
      const streams = outputs.get(check.id);
      const longer = allNames.filter(other => other !== test.name && other.includes(test.name));
      const duplicate = list.some(step => step.test_command === item.test_command
        && step.tests.some(other => other.name === test.name && other.path !== test.path));
      const matches = streams.flatMap(({ stream, text }) => namedLines(text, test.name, longer, test.path)
        .filter(found => !duplicate || found.text.includes(test.path)).map(found => ({ stream, ...found })));
      if (matches.length === 0) {
        problems.push(`${at} is not named unambiguously in the output of check ${check.id}`);
        continue;
      }
      labeled.push({ path: test.path, name: test.name, check: check.id, outcome: guard ? 'pass' : 'assertion-failure', matches });
    }
  }
  return { problems, labeled };
}

/**
 * Cross-check a closed worker report against the approved plan and its verified
 * checks. The report is verified as a transfer reference and validated through
 * `worker-report-validator.js`; its shape is unchanged and no claim in it is
 * trusted as execution proof. Its closed `verification_receipts` are pointers to
 * the evidence the producer ran: each one must match the signed record the
 * coordinator verifies, and every selected tool check must be represented.
 */
function evaluateReport(spec, { plan, results, io, proofRoot }) {
  const transfer = require('./subagent-reports');
  const reportRoot = transfer.checkTransferDir(spec.dir, { io });
  const target = transfer.resolveReferencePath(reportRoot, spec.path);
  // The report file the coordinator named is read inside its directory; an older caller's sha256 is still checked.
  const verified = spec.sha256 ? transfer.verify(reportRoot, { path: target, sha256: spec.sha256 }, { io }) : transfer.readReport(reportRoot, target, { io });
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(verified.bytes);
  } catch (error) {
    return { ok: false, status: 'invalid', detail: error.message };
  }
  const verdict = validator.validateText(text, 'terminal', { command: spec.command, source: 'the report file' });
  if (!verdict.ok) return { ok: false, status: 'invalid', command: spec.command, errors: verdict.errors };
  const payload = validator.parsePayloadText(text).payload;
  if (payload.status !== 'completed') {
    return { ok: false, status: 'not-completed', command: spec.command, detail: 'a proof cross-check needs a completed report' };
  }
  const declared = validator.declaredTestCommands(payload);
  const unproven = declared.filter(command => !plan.checks.some(check => declaredMatches(check.command, command)));
  const unaccepted = declared.filter(command => !plan.checks.some(check => declaredMatches(check.command, command)
    && results.some(result => result.check === check.id && result.status === 'ok')));
  // Only the inputs of a selected check that verified here can cover a changed path: an
  // approved check this call did not verify proves nothing about the files it reads.
  const surface = plan.checks
    .filter(check => results.some(result => result.check === check.id && result.status === 'ok'))
    .flatMap(check => check.inputs);
  const uncovered = (Array.isArray(payload.changed_files) ? payload.changed_files : [])
    .map(repoPath)
    .filter(changed => !surface.some(input => coversInput(input, changed)));
  const receipts = Array.isArray(payload.verification_receipts) ? payload.verification_receipts : [];
  const toolResults = results.filter(result => result.rerun !== true);
  const matched = new Set();
  const unmatched = [];
  for (const receipt of receipts) {
    const result = toolResults.find(candidate => candidate.check === receipt.check);
    const agrees = result
      && result.status === 'ok'
      && result.key_fingerprint === receipt.key_fingerprint
      && result.binding === receipt.binding
      && result.output_digest === receipt.output_digest
      && result.outcome === receipt.outcome
      && result.exit_code === receipt.exit_code;
    if (agrees) matched.add(receipt.check);
    else unmatched.push({ check: receipt.check, reason: result ? 'receipt-disagrees-with-evidence' : 'not-a-verified-tool-check' });
  }
  const missing = toolResults.map(result => result.check).filter(check => !matched.has(check));
  const problems = [];
  if (unproven.length !== 0) problems.push(`declared commands that no approved check names: ${unproven.join('; ')}`);
  if (unaccepted.length !== 0) problems.push(`declared commands without accepted evidence: ${unaccepted.join('; ')}`);
  if (uncovered.length !== 0) problems.push(`changed files outside the input surface of the verified checks: ${uncovered.join(', ')}`);
  if (unmatched.length !== 0) problems.push(`verification receipts that name no matching evidence: ${unmatched.map(item => `${item.check} (${item.reason})`).join('; ')}`);
  if (missing.length !== 0) problems.push(`selected tool checks with no verification receipt: ${missing.join(', ')}`);
  const planEvidence = planTestEvidence(payload.plan_tests, { plan, results, proofRoot, io });
  if (planEvidence.problems.length !== 0) problems.push(`plan tests without evidence: ${planEvidence.problems.join('; ')}`);
  return {
    ok: problems.length === 0,
    status: problems.length === 0 ? 'ok' : 'mismatch',
    command: spec.command,
    declared_commands: declared,
    unproven_commands: unproven,
    unaccepted_commands: unaccepted,
    uncovered_paths: uncovered,
    receipts,
    unmatched_receipts: unmatched,
    missing_receipts: missing,
    plan_test_evidence: planEvidence.labeled,
    ...(problems.length === 0 ? {} : { errors: problems }),
  };
}

/** The checks a verify call requires: those whose stages or roles name the requested ones, or every check. */
function selectChecks(plan, { stages = [], roles = [], checks = [] }) {
  const unknown = checks.filter(id => !plan.checks.some(check => check.id === id));
  if (unknown.length !== 0) throw new CheckError(`not approved: ${unknown.join(', ')}`);
  const selected = plan.checks.filter(check =>
    (checks.length === 0 || checks.includes(check.id))
    && (stages.length === 0 || check.stages.some(stage => stages.includes(stage)))
    && (roles.length === 0 || check.roles.some(role => roles.includes(role))));
  if (selected.length === 0) {
    throw new CheckError(`no approved check matches stages [${stages.join(', ')}], roles [${roles.join(', ')}], checks [${checks.join(', ')}]`);
  }
  return selected;
}

/** A `<check>=<64-hex>` acceptance list, as the map the verifier reads. */
function parseBindings(values, flag) {
  const map = new Map();
  for (const value of values) {
    const match = /^([a-z0-9][a-z0-9-]{0,63})=([0-9a-f]{64})$/.exec(String(value));
    if (!match) throw new UsageError(`${flag} must be <check>=<64 lowercase hex characters>`);
    if (map.has(match[1])) throw new UsageError(`${flag} names ${match[1]} twice`);
    map.set(match[1], match[2]);
  }
  return map;
}

/**
 * Verify the approval and every selected check against the current tree. A `tool`
 * check is authenticated by its broker signature; a `rerun` check is executed here.
 * An `assertion-failure` check needs the coordinator's `--accept` decision. The
 * optional report cross-check closes the verdict.
 */
function verify(dir, approval, options = {}) {
  const {
    io = fs, env = process.env, timeoutMs = DEFAULT_TIMEOUT_MS, stages = [], roles = [], checks = [],
    key = null, accepts = new Map(), report = null,
  } = options;
  const root = checkProofDir(dir, { io });
  const { plan, plan_sha256 } = loadApproval(root, approval, io);
  const selected = selectChecks(plan, { stages, roles, checks });
  if (options.readOnly && selected.some(check => check.origin === 'rerun')) {
    throw new CheckError(`${selected[0].id} is a rerun check, which keeps no output file to read`);
  }
  for (const id of accepts.keys()) {
    const check = plan.checks.find(candidate => candidate.id === id);
    if (!check) throw new CheckError(`not approved: ${id}`);
    if (check.expect !== 'assertion-failure') throw new CheckError(`--accept ${id} names a check that expects success, so it needs no domain decision`);
    if (check.origin === 'rerun') throw new CheckError(`--accept ${id} names a rerun check, which keeps no output a decision could accept`);
  }
  const needsBroker = selected.some(check => check.origin === 'tool');
  let broker = null;
  if (needsBroker) {
    if (typeof key !== 'string' || !SHA256.test(key)) {
      throw new UsageError('verify requires --key <fingerprint> for a tool check: the public-key fingerprint broker start printed');
    }
    try {
      broker = brokerKit.loadBroker(root, key, { io });
    } catch (error) {
      throw new CheckError(error.message);
    }
    if (broker.record.approval !== plan_sha256) throw new CheckError('the broker record was issued for another approved plan');
  }
  const project = projectRoot(options.root === undefined ? (broker ? broker.record.project_root : undefined) : options.root, io);
  const results = selected.map(check => (check.origin === 'rerun'
    ? evaluateRerunCheck(check, plan_sha256, { root: project, timeoutMs, io, env })
    : evaluateToolCheck(check, plan_sha256, {
      proofRoot: root, root: project, key, publicKey: broker.publicKey, accept: accepts.get(check.id), io,
    })));
  let reportVerdict = null;
  if (report) {
    try {
      reportVerdict = evaluateReport(report, { plan, results, io, proofRoot: root });
    } catch (error) {
      // A missing, escaping, or mismatched report reference is a verdict of this verification, not a crash.
      reportVerdict = { ok: false, status: 'delivery-failed', command: report.command, detail: error.message };
    }
  }
  return {
    ok: results.every(result => result.status === 'ok') && (reportVerdict === null || reportVerdict.ok),
    dir: root,
    approval: plan_sha256,
    key: needsBroker ? key : null,
    project_root: project,
    stages,
    roles,
    required: selected.map(check => check.id),
    checks: results,
    report: reportVerdict,
  };
}

const RED_LINE_WIDTH = 240;
const RED_DEFAULT_LIMIT = 1200;
const IGNORED_LINE = /\b(ignored|skipped|skip|todo)\b/i;
/** Verdict statuses whose output file is authenticated by the broker signature and the output digest. */
const AUTHENTICATED = ['ok', 'domain-review', 'unexpected-result'];

/** The line around a match, clipped to RED_LINE_WIDTH characters so that the match stays visible. */
function clipAround(line, at, length, limit = RED_LINE_WIDTH) {
  if (line.length <= limit) return line;
  const marker = limit >= length + 6 ? '...' : '';
  const width = limit - 2 * marker.length;
  const start = Math.max(0, Math.min(at - Math.max(0, Math.floor((width - length) / 2)), line.length - width));
  const end = start + width;
  return `${start > 0 ? marker : ''}${line.slice(start, end)}${end < line.length ? marker : ''}`;
}

/**
 * The bounded view of one named test over the streams of a check: its matching lines,
 * kept within `limit` characters, the total, the ignored count, and where paging resumes.
 * A test name that matches nothing is `not-found`; a match on an ignored line is `ignored`.
 * Neither counts as RED evidence; the coordinator decides whether a `found` line is an assertion failure.
 */
function testView(name, streams, { limit, offset, declaredPath }) {
  const matches = [];
  for (const { stream, text } of streams) {
    text.split('\n').forEach((line, index) => {
      const at = namePosition(line, name, declaredPath);
      if (at < 0) return;
      matches.push({
        stream, line: index + 1, ignored: ignoredLine(line, name), clip: clipAround(line, at, name.length, Math.min(limit, RED_LINE_WIDTH)),
      });
    });
  }
  // Promote the first ignored match once, before paging, so no displaced match is lost.
  const firstIgnored = matches.findIndex(match => match.ignored);
  if (firstIgnored > 0) matches.unshift(...matches.splice(firstIgnored, 1));
  const pool = matches.slice(offset);
  const shown = [];
  let size = 0;
  for (const match of pool) {
    if (size + match.clip.length > limit) break;
    shown.push(match);
    size += match.clip.length;
  }
  const next = offset + shown.length;
  const ignoredCount = matches.filter(match => match.ignored).length;
  return {
    test: name,
    ...(declaredPath ? { path: declaredPath } : {}),
    status: matches.length === 0 ? 'not-found' : (ignoredCount > 0 ? 'ignored' : 'found'),
    total: matches.length,
    ignored: ignoredCount,
    shown: shown.map(match => ({ stream: match.stream, line: match.line, text: match.clip })),
    next_offset: next < matches.length ? next : null,
  };
}

/**
 * Read the named tests of one verified check from its authenticated output: the broker
 * signature and the output digest must hold first, so the view never shows edited logs.
 */
function evidence(dir, approval, options = {}) {
  const {
    checks = [], tests = [], limit = RED_DEFAULT_LIMIT, offset = 0, io = fs,
  } = options;
  if (checks.length !== 1) throw new UsageError('evidence reads exactly one --check');
  if (tests.length === 0) throw new UsageError('evidence needs at least one --test');
  if (!Number.isInteger(limit) || limit < 1) throw new UsageError('--limit must be a positive integer');
  if (!Number.isInteger(offset) || offset < 0) throw new UsageError('--offset must be a non-negative integer');
  const verdict = verify(dir, approval, {
    root: options.root, key: options.key, checks, readOnly: true, io,
  });
  const result = verdict.checks[0];
  if (!result || !AUTHENTICATED.includes(result.status)) {
    throw new CheckError(`no authenticated output for ${checks[0]}: ${result ? result.status : 'not verified'}${result && result.detail ? ` (${result.detail})` : ''}`);
  }
  const streams = authenticatedStreams(verdict.dir, result, io);
  return {
    ok: true,
    dir: verdict.dir,
    approval: verdict.approval,
    check: checks[0],
    status: result.status,
    output_digest: result.output_digest,
    logs: Object.fromEntries(streams.map(({ stream, path: logPath }) => [stream, logPath])),
    limit,
    tests: tests.map(name => testView(name, streams, { limit, offset, declaredPath: options.testPath })),
  };
}

/** The report causes a compact answer shows: at most this many, each cut to the width below. */
const COMPACT_CAUSES = 10;
const COMPACT_CAUSE_WIDTH = 240;

/** The bounded causes of a failed report, with the count of causes left out when there are more. */
function compactCauses(errors) {
  const shown = errors.slice(0, COMPACT_CAUSES).map(cause => (
    cause.length > COMPACT_CAUSE_WIDTH ? `${cause.slice(0, COMPACT_CAUSE_WIDTH - 3)}...` : cause
  ));
  const omitted = errors.length - shown.length;
  return { errors: shown, ...(omitted > 0 ? { errors_omitted: omitted } : {}) };
}

/**
 * The compact answer of a verify call: the overall result, the report verdict, the failed
 * checks with their reasons, and the path of the full verdict, which is written to the proof directory.
 */
function compactVerdict(verdict, io = fs) {
  const detail = path.join(verdict.dir, VERIFICATION);
  const temporary = `${detail}.${crypto.randomUUID()}`;
  io.writeFileSync(temporary, `${JSON.stringify(verdict, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
  io.renameSync(temporary, detail);
  const failed = verdict.checks
    .filter(check => check.status !== 'ok')
    .map(check => ({ check: check.check, status: check.status, detail: check.detail }));
  const causesHeld = verdict.report !== null
    && ['mismatch', 'invalid'].includes(verdict.report.status)
    && Array.isArray(verdict.report.errors) && verdict.report.errors.length !== 0;
  const report = verdict.report === null ? null : {
    ok: verdict.report.ok, status: verdict.report.status, command: verdict.report.command,
    ...(verdict.report.detail ? { detail: verdict.report.detail.slice(0, RED_LINE_WIDTH) } : {}),
    ...(causesHeld ? compactCauses(verdict.report.errors) : {}),
  };
  return {
    ok: verdict.ok,
    dir: verdict.dir,
    approval: verdict.approval,
    key: verdict.key,
    project_root: verdict.project_root,
    stages: verdict.stages,
    roles: verdict.roles,
    passed: verdict.checks.length - failed.length,
    failed,
    report,
    detail,
  };
}

/**
 * Whether the broker of `root` still runs. On POSIX its socket is a file entry; a Windows named pipe has none, so
 * there the process recorded in broker.json is probed instead.
 */
function brokerRunning(root, io) {
  if (process.platform !== 'win32') return brokerKit.isOwnSocket(lstatOrNull(brokerKit.socketReferenceFor(root, { io }), io));
  let pid;
  try {
    pid = JSON.parse(io.readFileSync(path.join(root, brokerKit.BROKER), 'utf8')).pid;
  } catch {
    return false;
  }
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

/** Remove only the proof directory, once its broker has stopped. */
function close(dir, { io = fs } = {}) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) throw new CheckError('Proof directory must be an absolute path');
  const resolved = path.resolve(dir);
  if (DIR_NAME.test(path.basename(resolved)) && !lstatOrNull(resolved, io)) return { dir: resolved, removed: false };
  const root = checkProofDir(resolved, { io });
  if (brokerRunning(root, io)) {
    throw new CheckError('the broker of this proof directory is still running: run broker stop before close');
  }
  io.rmSync(root, { recursive: true, force: true });
  return { dir: root, removed: true };
}

const PP = 'node sai/tools/plan-proof.js';
const ONCE = { once: true };
const HARNESS = { values: ['claude', 'opencode'], once: true };
const HEX = { pattern: /^[0-9a-f]{64}$/, expect: '64 lowercase hex characters', once: true };
/** The digests a help example shows: 64 lowercase hex characters, the shape the tool prints. */
const EXAMPLE_APPROVAL = 'a'.repeat(64);
const EXAMPLE_KEY = 'b'.repeat(64);
const PLAN_CONTENT = JSON.stringify({
  version: 1,
  checks: [{
    id: 'unit-tests',
    stages: ['design-close', 'final'],
    roles: ['design', 'expert'],
    command: ['node', '--test', 'test/example.test.js'],
    inputs: ['test/example.test.js'],
    expect: 'success',
    origin: 'tool',
  }],
}, null, 2);

const BRIEF_CONTENT = JSON.stringify({
  version: 1,
  stages: ['plan-red'],
  roles: ['red'],
  inputs: ['openspec/changes/demo', 'src/a.js'],
  expectations: { 1: 'assertion-failure', 2: 'success' },
  companion_checks: [{
    id: 'openspec-validate',
    stages: ['plan-red'],
    roles: ['red'],
    command: ['openspec', 'validate', 'demo'],
    inputs: ['openspec/changes/demo'],
    expect: 'success',
  }],
}, null, 2);

const USAGE = {
  notes: [
    'One proof channel serves Plan producers, Implement fix RED and GREEN workers, and the Build expert: the coordinator approves the checks with its own stages and roles, the worker runs them, and the coordinator verifies the receipts of its report.',
    'The broker signs the evidence it produces; a report, a worker artifact, and a bare sha256 are never proof of execution.',
    'A check runs without a shell, in the project root, and its proof binds the exact content of every declared input path.',
    'A nonzero exit is never accepted as a successful assertion failure: read the output and pass --accept to record the domain decision.',
    'Exit codes: 0 = success; 1 = a check, binding, signature, or approval failed; 2 = usage or I/O error.',
  ],
  subcommands: {
    open: {
      usage: [`${PP} open --harness <claude|opencode> [--run-dir <dir>]`],
      notes: ['--run-dir places the proof directory inside a run directory the orchestration already owns; it must lie inside the harness SAI temp root.'],
      examples: [`${PP} open --harness claude`, `${PP} open --harness claude --run-dir /path/to/plan-run`, `${PP} open --harness opencode --run-dir /path/to/implement-run`],
      flags: { '--harness': HARNESS, '--run-dir': ONCE },
      required: ['--harness'],
    },
    approve: {
      usage: [`${PP} approve --dir <dir> [--input-file <plan.json>] [--harness <claude|opencode>]`],
      notes: [
        'The plan is closed: exactly {version, checks}; each check exactly {id, stages, roles, command, inputs, expect, cwd?, origin?}.',
        'expect is success or assertion-failure. The answer carries the approval digest the coordinator keeps.',
        'inputs accepts files and directories; a directory is digested over its files, and its .git and node_modules entries are skipped.',
        'stages and roles are non-empty lists of distinct names: lowercase letters, digits, and hyphens, starting with a letter or digit, up to 64 characters.',
        'A check runs without a shell. For a shell line, use command ["bash", "-c", "<line>"] (or sh, dash, or zsh with -c), so the line runs as written.',
      ],
      examples: [`${PP} approve --dir /path/to/proof-dir --input-file plan.json`],
      content: [{ invocation: `${PP} approve --dir /path/to/proof-dir --input-file plan.json`, text: `${PLAN_CONTENT}\n` }],
      flags: { '--dir': ONCE, '--input-file': ONCE, '--harness': HARNESS },
      required: ['--dir'],
    },
    build: {
      usage: [`${PP} build --report <report.json> --input-file <brief.json> --out <plan.json>`],
      notes: [
        'Builds the plan of one gate from a completed Plan RED report (command implement): one check per plan_tests step, its test_command wrapped as ["bash", "-c", <line>]. A step check takes its test paths and the shared inputs.',
        'Supply expectations keyed by step number for exactly the reported steps: assertion-failure or success per the coordinator’s gate decision. Omit expectations for closure-only.',
        'A closure-only report (plan_tests: []) builds one manifest-verify check from its test_command, which expects success.',
        'The input names the gate: stages, roles, shared inputs (the artifacts and runner configuration the checks read), and companion_checks (closed plan checks such as openspec validate). The coordinator supplies it per its validation card.',
        'The output is a plan file, not an approval: review it, then run approve on it. A missing or invalid report value is named in the error, and --out is never overwritten.',
      ],
      examples: [`${PP} build --report /path/to/report.json --input-file brief.json --out plan.json`],
      content: [{ invocation: `${PP} build --report /path/to/report.json --input-file brief.json --out plan.json`, text: `${BRIEF_CONTENT}\n` }],
      flags: { '--report': ONCE, '--input-file': ONCE, '--out': ONCE },
      required: ['--report', '--input-file', '--out'],
    },
    broker: {
      usage: [
        `${PP} broker start --dir <dir> --approval <digest> [--cwd <root>]`,
        `${PP} broker stop --dir <dir>`,
      ],
      notes: [
        'start holds the signing key in memory and serves only approved checks; it prints the key fingerprint once and keeps running.',
        'The worker capability is execute-only: a request can run an approved check, never sign content of its own. stop leaves the public record so evidence still verifies offline.',
      ],
      examples: [`${PP} broker start --dir /path/to/proof-dir --approval ${EXAMPLE_APPROVAL} --cwd /path/to/project`],
      flags: { '--dir': ONCE, '--approval': HEX, '--cwd': ONCE },
      positionals: { min: 1, max: 1, names: ['action'], values: ['start', 'stop'] },
      required: ['--dir'],
    },
    run: {
      usage: [`${PP} run --dir <dir> --approval <digest> --check <id> [--timeout <duration>]`],
      notes: [
        'Asks the broker to execute one approved check and sign its evidence; evidence/<id>.json holds the record and its complete stdout and stderr.',
        'The receipt is {check, key_fingerprint, binding, output_digest, outcome, exit_code}: copy those fields unchanged into a completed report verification_receipts.',
        'A command that changes its own input surface is reported as inputs-changed and never verifies.',
      ],
      examples: [
        `${PP} run --dir /path/to/proof-dir --approval ${EXAMPLE_APPROVAL} --check unit-tests`,
        `${PP} run --dir /path/to/proof-dir --approval ${EXAMPLE_APPROVAL} --check step-2`,
      ],
      flags: { '--dir': ONCE, '--approval': HEX, '--check': ONCE, '--timeout': ONCE },
      required: ['--dir', '--approval', '--check'],
    },
    verify: {
      usage: [
        `${PP} verify --dir <dir> --approval <digest> --key <fingerprint> [--accept <check>=<output_digest>]... [--cwd <root>] [--stage <name>]... [--role <name>]... [--check <id>]... [--timeout <duration>]`,
        `${PP} verify --dir <dir> --approval <digest> --key <fingerprint> [--accept <check>=<output_digest>]... [--cwd <root>] [--stage <name>]... [--role <name>]... [--check <id>]... --report-dir <dir> --report-path <path> [--report-sha256 <hex>] --command <name>`,
      ],
      notes: [
        '--key is the fingerprint broker start printed and is required for a tool check; a rerun check is executed again here.',
        '--cwd is the project root: the broker root for a tool check, else the caller cwd. An explicit --cwd overrides it.',
        '--stage and --role select the checks whose stages or roles name them; with neither and no --check, every check is required.',
        '--accept records the coordinator domain decision for an assertion-failure check. The four report flags verify a closed worker report: its verification_receipts must match the signed evidence and cover every selected tool check.',
        'The answer is ok only when every selected check and the report cross-check pass. It lists the failed checks with their reasons and the path of the full verdict, verification.json in the proof directory.',
        'A report that is mismatch or invalid with causes lists them in report.errors: at most 10 causes of at most 240 characters, a cut cause ending in "...", and report.errors_omitted counts the causes left out. verification.json keeps every cause in full.',
      ],
      examples: [
        `${PP} verify --dir /path/to/proof-dir --approval ${EXAMPLE_APPROVAL} --key ${EXAMPLE_KEY} --stage final --cwd /path/to/project`,
        `${PP} verify --dir /path/to/proof-dir --approval ${EXAMPLE_APPROVAL} --key ${EXAMPLE_KEY} --role design --cwd /path/to/project --report-dir /path/to/report-dir --report-path design-1.json --command design`,
        `${PP} verify --dir /path/to/proof-dir --approval ${EXAMPLE_APPROVAL} --key ${EXAMPLE_KEY} --check step-2 --cwd /path/to/project --report-dir /path/to/report-dir --report-path green-2.json --command implement`,
      ],
      flags: {
        '--dir': ONCE, '--approval': HEX, '--key': HEX, '--cwd': ONCE, '--stage': true, '--role': true,
        '--check': true, '--accept': true, '--timeout': ONCE, '--report-dir': ONCE, '--report-path': ONCE,
        '--report-sha256': { pattern: /^[0-9a-f]{64}$/, expect: '64 lowercase hex characters', once: true },
        '--command': { values: Object.keys(validator.COMMAND_OUTCOMES), once: true },
      },
      required: ['--dir', '--approval'],
    },
    evidence: {
      usage: [`${PP} evidence --dir <dir> --approval <digest> --key <fingerprint> --check <id> --test <name>... [--test-path <path>] [--limit <chars>] [--offset <n>] [--cwd <root>]`],
      notes: [
        'Reads the authenticated stdout and stderr of one verified check and shows, for each named test, its matching lines clipped to --limit characters (default 1200), with the total and next_offset: pass next_offset as --offset to page on.',
        '--test-path labels each test with its declared path and excludes the path itself from name matches. Confirm the path and outcome before accepting <check>=<output_digest>.',
        'status is not-found when no line names the test, and ignored when a matching line says the test was skipped or ignored. Neither counts as RED evidence; the coordinator decides whether a found line is an assertion failure.',
        'A rerun check keeps no output file and cannot be read here; a check that did not verify is refused with its status.',
      ],
      examples: [`${PP} evidence --dir /path/to/proof-dir --approval ${EXAMPLE_APPROVAL} --key ${EXAMPLE_KEY} --check step-2-red --test "adds the row" --cwd /path/to/project`],
      flags: {
        '--dir': ONCE, '--approval': HEX, '--key': HEX, '--check': true, '--test': true, '--cwd': ONCE,
        '--limit': { pattern: /^[1-9][0-9]*$/, expect: 'a positive integer', once: true },
        '--offset': { pattern: /^(0|[1-9][0-9]*)$/, expect: 'a non-negative integer', once: true },
        '--test-path': ONCE,
      },
      required: ['--dir', '--approval', '--key', '--check', '--test'],
    },
    close: {
      usage: [`${PP} close --dir <dir>`],
      examples: [`${PP} close --dir /path/to/proof-dir`],
      flags: { '--dir': ONCE },
      required: ['--dir'],
    },
  },
};

function usage() {
  return usageKit.render(USAGE);
}

const VALUE_FLAGS = {
  '--harness': 'harness', '--run-dir': 'runDir', '--dir': 'dir', '--input-file': 'inputFile', '--approval': 'approval',
  '--key': 'key', '--cwd': 'cwd', '--timeout': 'timeout', '--report-dir': 'reportDir',
  '--report-path': 'reportPath', '--report-sha256': 'reportSha', '--command': 'workerCommand',
  '--limit': 'limit', '--offset': 'offset', '--test-path': 'testPath', '--report': 'report', '--out': 'out',
};
const MULTI_FLAGS = { '--check': 'checks', '--stage': 'stages', '--role': 'roles', '--accept': 'accepts', '--test': 'tests' };

function parseArgs(argv) {
  const opts = { checks: [], stages: [], roles: [], accepts: [], tests: [], positionals: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    let value = null;
    let key = arg;
    if (arg.startsWith('--') && arg.includes('=')) {
      key = arg.slice(0, arg.indexOf('='));
      value = arg.slice(arg.indexOf('=') + 1);
    }
    if (MULTI_FLAGS[key]) {
      if (value === null) {
        value = argv[index + 1];
        if (value === undefined || value.startsWith('--')) return { error: `missing value for ${key}` };
        index += 1;
      }
      opts[MULTI_FLAGS[key]].push(value);
      continue;
    }
    if (VALUE_FLAGS[key]) {
      if (value === null) {
        value = argv[index + 1];
        if (value === undefined) return { error: `missing value for ${key}` };
        index += 1;
      }
      opts[VALUE_FLAGS[key]] = value;
      continue;
    }
    if (arg.startsWith('--')) return { error: `unknown flag: ${arg}` };
    if (opts.command === undefined) opts.command = arg;
    else opts.positionals.push(arg);
  }
  return { opts };
}

function require_(opts, flags) {
  for (const flag of flags) if (opts[VALUE_FLAGS[flag]] === undefined || opts[VALUE_FLAGS[flag]] === '') {
    throw new UsageError(`missing required flag ${flag}`);
  }
}

function reportSpecOf(opts) {
  const present = [opts.reportDir, opts.reportPath, opts.workerCommand].filter(value => value !== undefined);
  if (present.length === 0 && opts.reportSha === undefined) return null;
  if (present.length !== 3) {
    throw new UsageError('the report cross-check needs --report-dir, --report-path, and --command together (--report-sha256 optional)');
  }
  return { dir: opts.reportDir, path: opts.reportPath, sha256: opts.reportSha, command: opts.workerCommand };
}

/** Start the broker and keep this process serving until it is stopped or interrupted. */
async function brokerStart(opts) {
  require_(opts, ['--dir', '--approval']);
  const io = fs;
  const root = checkProofDir(opts.dir, { io });
  const { plan, plan_sha256 } = loadApproval(root, opts.approval, io);
  const project = projectRoot(opts.cwd, io);
  const started = await brokerKit.startBroker({
    root,
    plan,
    plan_sha256,
    project,
    io,
    execute: (check, timeoutMs) => executeCheck(check, plan_sha256, {
      root: project,
      timeoutMs: timeoutMs === undefined || timeoutMs === null ? DEFAULT_TIMEOUT_MS : timeoutMs,
      io,
    }),
    write: (record, check, stdout, stderr, { sign, key }) => writeSignedEvidence(root, check, record, stdout, stderr, { sign, key }, io),
  });
  process.stdout.write(`${JSON.stringify({
    ok: true,
    command: 'broker',
    action: 'start',
    dir: root,
    key: started.record.key_fingerprint,
    socket: started.record.socket,
    project_root: project,
    pid: process.pid,
  })}\n`);
  const stop = () => { started.close().then(() => { process.exitCode = 0; process.exit(0); }); };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  await started.closed;
  return 0;
}

async function execute(opts) {
  switch (opts.command) {
    case 'open':
      require_(opts, ['--harness']);
      return open(opts.harness, { runDir: opts.runDir });
    case 'approve':
      require_(opts, ['--dir']);
      return approve(opts.dir, opts.inputFile ? readInputBytes(opts.inputFile).toString('utf8') : fs.readFileSync(0, 'utf8'));
    case 'broker': {
      const action = opts.positionals[0];
      require_(opts, ['--dir']);
      if (action === 'start') return brokerStart(opts);
      if (action === 'stop') return brokerKit.stopBroker(checkProofDir(opts.dir), {}).then(result => ({ ...result, dir: opts.dir }));
      throw new UsageError('broker needs start or stop');
    }
    case 'run': {
      require_(opts, ['--dir', '--approval']);
      if (opts.checks.length === 0) throw new UsageError('missing required flag --check');
      if (opts.checks.length !== 1) throw new UsageError('run executes exactly one --check');
      return run(opts.dir, opts.approval, opts.checks[0], {
        timeoutMs: opts.timeout === undefined ? DEFAULT_TIMEOUT_MS : parseTimeout(opts.timeout),
      });
    }
    case 'verify':
      require_(opts, ['--dir', '--approval']);
      return compactVerdict(verify(opts.dir, opts.approval, {
        root: opts.cwd,
        key: opts.key,
        stages: opts.stages,
        roles: opts.roles,
        checks: opts.checks,
        accepts: parseBindings(opts.accepts, '--accept'),
        timeoutMs: opts.timeout === undefined ? DEFAULT_TIMEOUT_MS : parseTimeout(opts.timeout),
        report: reportSpecOf(opts),
      }));
    case 'evidence':
      require_(opts, ['--dir', '--approval', '--key']);
      return evidence(opts.dir, opts.approval, {
        root: opts.cwd,
        key: opts.key,
        checks: opts.checks,
        tests: opts.tests,
        testPath: opts.testPath,
        limit: opts.limit === undefined ? RED_DEFAULT_LIMIT : Number(opts.limit),
        offset: opts.offset === undefined ? 0 : Number(opts.offset),
      });
    case 'build': {
      require_(opts, ['--report', '--input-file', '--out']);
      const brief = parseBrief(readInputBytes(opts.inputFile).toString('utf8'));
      const built = buildPlan(readInputBytes(opts.report), brief);
      const out = path.resolve(opts.out);
      if (lstatOrNull(out, fs)) throw new UsageError(`--out already exists: ${out}`);
      fs.writeFileSync(out, `${JSON.stringify(built.plan, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
      return { plan: out, checks: built.checks };
    }
    case 'close':
      require_(opts, ['--dir']);
      return close(opts.dir);
    default:
      throw new UsageError(opts.command ? `unknown sub-command: ${opts.command}` : 'missing sub-command');
  }
}

async function main(argv) {
  const respond = (payload, code) => {
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    return code;
  };
  const found = usageKit.preflight(USAGE, argv);
  if (found) {
    const content = found.content || [];
    return respond({
      ok: found.help,
      command: found.subcommand,
      usage: found.usage,
      ...(found.help && found.notes.length ? { notes: found.notes } : {}),
      examples: found.examples,
      ...(content.length ? { content } : {}),
      ...(found.help ? {} : { error: found.cause }),
    }, found.help ? 0 : 2);
  }
  const parsed = parseArgs(argv);
  if (parsed.error) return respond({ ok: false, command: null, error: parsed.error }, 2);
  try {
    const result = await execute(parsed.opts);
    if (typeof result === 'number') return result;
    return respond({ ok: result.ok === undefined ? true : result.ok, command: parsed.opts.command, ...result }, result.ok === false ? 1 : 0);
  } catch (error) {
    if (error instanceof CheckError || (error && error.name === 'BrokerError')) {
      return respond({ ok: false, command: parsed.opts.command, check: 'failed', error: error.message }, 1);
    }
    if (error instanceof UsageError) return respond({ ok: false, command: parsed.opts.command, error: error.message }, 2);
    return respond({ ok: false, command: parsed.opts.command, error: error.message }, 2);
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).then(code => {
    if (code !== undefined) process.exitCode = code;
  });
}

module.exports = {
  MARKER,
  APPROVAL,
  EVIDENCE,
  DIR_NAME,
  VERSION,
  EXAMPLE_APPROVAL,
  EXAMPLE_KEY,
  CheckError,
  UsageError,
  open,
  approve,
  run,
  verify,
  close,
  validatePlan,
  normalizePlan,
  buildPlan,
  briefProblems,
  chainWarnings,
  testView,
  evidence,
  compactVerdict,
  surfaceOf,
  bindingOf,
  executeCheck,
  writeSignedEvidence,
  selectChecks,
  parseBindings,
  declaredMatches,
  shellScriptOf,
  directFormOf,
  canonical,
  sha256,
  outputDigestOf,
  tailOf,
  parseArgs,
  main,
  usage,
  USAGE,
};
