#!/usr/bin/env node

'use strict';

/**
 * plan-git — the shared deterministic local Git operations of `/sai-plan`, the
 * implement segment (`/sai-build` segment 1 and the `/sai-deep-review` fix
 * segment), and `/sai-build`'s stages and final commit.
 *
 * The coordinator owns Git: it records what the tree looked like before the
 * run, makes temporary commits (Plan's checkpoint T1, Implement's step commits,
 * Build's stage and decision-record commits), separates a worker's attributable
 * changes from foreign work, and makes the one final local commit. This tool
 * turns those operations into closed sub-commands so the coordinator consumes
 * verdicts instead of assembling Git procedures.
 *
 * Two run modes, chosen by the directory flag:
 *   --run-dir <dir>    Plan: the base and the worktree come from the open Plan run:
 *     <run-dir>/base.txt         the commit the run started from
 *     <run-dir>/worktree.txt     the repository the run belongs to
 *     <run-dir>/baseline-dirty.txt   legacy status baseline, when the run already
 *                                    recorded one before this tool existed
 *   --build-dir <dir>  Implement and Build: the build directory of the open
 *     `implement-run@1` run. `baseline --base <sha>` records the chain base once
 *     (later calls read it), the protected paths come from the run's
 *     `baseline-dirty.txt` (`git status --porcelain`, an untracked directory
 *     standing for everything beneath it), and the worktree is the repository
 *     of `--cwd`. Its records live in the build directory, so they survive the
 *     removal of the implement run directory and a retried build.
 * The tool writes only inside that directory: the baseline record, the
 * snapshot record, the temporary-commit provenance record, the pending record
 * of a write in flight, the final result record, and the private index
 * directory of one call.
 *
 * Safety rules every mutation follows:
 *   - every Git pathspec is literal (`--literal-pathspecs`), so a name holding
 *     `*`, `?`, `[` or `:` is one path and never a pattern;
 *   - no commit is built in the real index. The tree of a commit is built in a
 *     private index seeded from the commit it is based on, so a failing Git
 *     step (a hook that rejects the commit included) leaves the working tree,
 *     HEAD and the staging area exactly as they were, and unrelated staged
 *     work stays staged byte for byte;
 *   - a candidate path whose staged entry differs from both its committed entry
 *     and its working-tree content is refused instead of overwritten;
 *   - a detached private HEAD lets ordinary `git commit` run the repository's
 *     hooks before making any change to the checked-out ref;
 *   - no operation resets the branch: the index entries of the committed paths
 *     are restored from HEAD (`git restore --staged`), never by a reset;
 *   - a ref moves only through `git update-ref` with its expected old value;
 *   - the pending record identifies the exact commit before the ref moves, so
 *     recovery does not repeat the commit or adopt someone else's.
 *   - the root SAI_LEARNINGS.md is the one exception to the dirty baseline, and
 *     only in `finalize` and `snapshot --candidate`: its pending change (an edit,
 *     a creation, or a deletion) joins the final commit even when the baseline
 *     protects it, so a learning travels with the change that proved it. The
 *     checkpoints, scope, and restore keep the protection.
 *
 * Sub-commands (`baseline`, `checkpoint`, `snapshot`, `scope`, `finalize`), their
 * verdicts and exit codes are declared once in `USAGE` below and printed by
 * `--help`, the single source of the tool's contract. `snapshot` and `scope`
 * bound one worker intervention (plan RED, fix RED, GREEN, expert, or review
 * patch).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const usageKit = require('./usage');

const SP = 'node sai/tools/plan-git.js';

const BASE_FILE = 'base.txt';
const WORKTREE_FILE = 'worktree.txt';
const BASELINE_FILE = 'plan-git-baseline.json';
// The root learnings file: the final commits of Plan and Build carry its pending change even when the
// dirty baseline protects it (see learningsCandidates). No other command or path gets this exception.
const LEARNINGS_FILE = 'SAI_LEARNINGS.md';
const SNAPSHOT_FILE = 'plan-git-snapshot.json';
const CHECKPOINTS_FILE = 'plan-git-checkpoints.json';
const PENDING_FILE = 'plan-git-pending.json';
const FINAL_FILE = 'plan-git-final.json';
const LEGACY_DIRTY_FILE = 'baseline-dirty.txt';
const ACCEPTED_FILE = 'plan-git-accepted.json';
// The run identity `sai-state build-open` writes into the build directory it owns.
const OWNER_FILE = '.sai-implement-owner';
const LEDGER_DIR = 'sai-plan-git';

const TEMPORARY_MESSAGE = 'docs(plan): temporary commit of the plan';

const SHA_RE = /^[0-9a-f]{40}$|^[0-9a-f]{64}$/;
const TOKEN_RE = /^[0-9a-f]{16}$/;

/** Usage error / tooling failure. Carries the exit code the caller sees. */
class ToolError extends Error {
  constructor(message, code = 2) {
    super(message);
    this.code = code;
  }
}

/** A safety refusal: a verdict the caller reads, nothing mutated. */
class Refusal extends Error {
  constructor(reason, details = {}) {
    super(reason);
    this.reason = reason;
    this.details = details;
  }
}

/** One Git call with a literal pathspec, optionally against a private index. */
function git(args, cwd, env) {
  const result = spawnSync('git', ['--literal-pathspecs', ...args], {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 256 * 1024 * 1024,
    env: env ? { ...process.env, ...env } : process.env,
  });
  if (result.error) return { available: false, status: null, stdout: '', stderr: result.error.message };
  return { available: true, status: result.status, stdout: result.stdout || '', stderr: result.stderr || '' };
}

function gitOutput(args, cwd, label, env) {
  const result = git(args, cwd, env);
  if (!result.available) throw new ToolError('git is not available');
  if (result.status !== 0) throw new ToolError(`${label} failed: ${(result.stderr || '').trim() || `git exited ${result.status}`}`);
  return result.stdout;
}

function isDirectory(target) {
  try {
    return fs.statSync(target).isDirectory();
  } catch (err) {
    return false;
  }
}

function headOf(root) {
  const result = git(['rev-parse', '--verify', 'HEAD'], root);
  return result.status === 0 ? result.stdout.trim().split('\n')[0] : null;
}

/** The repository root and HEAD, or the reason no Git operation is possible. */
function repoState(cwd) {
  const top = git(['rev-parse', '--show-toplevel'], cwd);
  if (!top.available) return { root: null, head: null, reason: 'git-unavailable' };
  if (top.status !== 0) return { root: null, head: null, reason: 'not-a-git-repository' };
  const root = fs.realpathSync(top.stdout.trim().split('\n')[0]);
  const head = headOf(root);
  return { root, head, reason: null };
}

/** Content identity of one working-tree path: a hash, `link:<target>`, `dir`, or null. */
function contentIdentity(root, relative) {
  const target = path.join(root, relative);
  let stat;
  try {
    stat = fs.lstatSync(target);
  } catch (err) {
    return null;
  }
  if (stat.isSymbolicLink()) return `link:${fs.readlinkSync(target)}`;
  if (stat.isDirectory()) return 'dir';
  return crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
}

/** Every path `git status` reports, keyed by repository-relative path. */
function scanStatus(root) {
  const out = gitOutput(['status', '--porcelain=v1', '-z', '--untracked-files=all'], root, 'git status');
  const entries = {};
  const fields = out.split('\0');
  for (let i = 0; i < fields.length; i += 1) {
    const field = fields[i];
    if (field.length < 4) continue;
    const status = field.slice(0, 2);
    const relative = field.slice(3).replace(/\/+$/, '');
    entries[relative] = { status, hash: contentIdentity(root, relative) };
    if (status[0] === 'R' || status[0] === 'C') {
      const original = fields[(i += 1)];
      if (original) entries[original] = { status: `${status}<`, hash: contentIdentity(root, original) };
    }
  }
  return entries;
}

/** The staged identity of every index entry, keyed by path: stage and blob. */
function scanIndex(root) {
  const out = gitOutput(['ls-files', '--stage', '-z'], root, 'git ls-files --stage');
  const entries = {};
  for (const field of out.split('\0')) {
    if (!field) continue;
    const tab = field.indexOf('\t');
    if (tab < 0) continue;
    const parts = field.slice(0, tab).split(' ');
    entries[field.slice(tab + 1)] = `${parts[2] || '0'}:${parts[1] || ''}`;
  }
  return entries;
}

/** The paths whose status, content or staged identity differs between two maps. */
function changedPaths(before, after) {
  const changed = new Set();
  for (const key of new Set([...Object.keys(before || {}), ...Object.keys(after || {})])) {
    if (JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key])) changed.add(key);
  }
  return changed;
}

/** One repository-relative path in forward-slash form, without `./` or a trailing slash. */
function normalizePath(line) {
  const value = String(line || '').trim().replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/\/+$/, '');
  if (!value) return null;
  if (path.isAbsolute(value) || /^[A-Za-z]:/.test(value) || value.split('/').includes('..')) {
    throw new ToolError(`path must be repository-relative: ${line}`.trim());
  }
  return value;
}

function unique(list) {
  const out = [];
  for (const item of list) if (!out.includes(item)) out.push(item);
  return out;
}

/** True when `candidate` is one of `list` or lies beneath one of its directories. */
function within(candidate, list) {
  return list.some((entry) => candidate === entry || candidate.startsWith(`${entry}/`));
}

/** The candidates Git ignores, resolved in one call over literal pathspecs. */
function ignoredSet(root, candidates) {
  const paths = unique(candidates);
  if (paths.length === 0) return new Set();
  const out = gitOutput(['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--', ...paths], root, 'git ls-files --ignored');
  return new Set(out.split('\0').filter(Boolean));
}

/** The candidates of `list` that are ignored, a candidate directory standing for what lies beneath it. */
function ignoredCandidates(root, list) {
  const candidates = unique(list);
  const ignored = ignoredSet(root, candidates);
  return candidates.filter((candidate) => ignored.has(candidate) || [...ignored].some((relative) => relative.startsWith(`${candidate}/`)));
}

function readLinesFile(file, label) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    throw new ToolError(`${label} not found: ${file}`);
  }
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const value = normalizePath(line);
    if (value !== null) out.push(value);
  }
  return out;
}

/** The plan paths and new-test paths of a call, repeats and files combined. */
function collectPaths(opts) {
  const planPaths = [];
  const tests = [];
  if (opts['paths-file']) planPaths.push(...readLinesFile(opts['paths-file'], '--paths-file'));
  for (const value of opts['plan-path'] || []) {
    const normalized = normalizePath(value);
    if (normalized !== null) planPaths.push(normalized);
  }
  if (opts['tests-file']) tests.push(...readLinesFile(opts['tests-file'], '--tests-file'));
  for (const value of opts.test || []) {
    const normalized = normalizePath(value);
    if (normalized !== null) tests.push(normalized);
  }
  return { planPaths: unique(planPaths), tests: unique(tests) };
}

/**
 * The `changed_files` and the declared `out_of_scope_fixes` paths of an accepted terminal report, read from its path and
 * validated with the expected worker command (`worker-report-validator.js`). An invalid, missing, or non-terminal report
 * fails the call; an explicit empty list is an empty claim, never a failure.
 */
function readChangesReport(file, command) {
  if (typeof file !== 'string' || file === '') throw new ToolError('--changes-report needs a report path');
  if (typeof command !== 'string' || command === '') throw new ToolError('--changes-report needs --report-command with the worker command that wrote it');
  // Loaded here, never at the top: the validator is a sibling tool with no dependency back on this file.
  const validator = require('./worker-report-validator');
  let bytes;
  try {
    bytes = fs.readFileSync(file);
  } catch (err) {
    throw new ToolError(`--changes-report not found: ${file}`);
  }
  const verdict = validator.validateBytes(bytes, 'auto', { command, source: 'the report file' });
  if (!verdict.ok) throw new ToolError(`--changes-report is not a valid ${command} report: ${(verdict.errors || []).join('; ')}`);
  if (verdict.kind !== 'terminal' || !Array.isArray(verdict.payload.changed_files)) {
    throw new ToolError('--changes-report needs a terminal report that carries changed_files');
  }
  const changed = verdict.payload.changed_files.map(item => {
    const relative = normalizePath(item);
    if (!relative) throw new ToolError('--changes-report contains an empty path in changed_files');
    return relative;
  });
  const declared = (Array.isArray(verdict.payload.out_of_scope_fixes) ? verdict.payload.out_of_scope_fixes : [])
    .map(fix => normalizePath(fix.path))
    .filter(relative => relative !== null);
  return { changed, declared };
}

/**
 * The paths a worker reported as changed, and whether a claim was given at all:
 * a named claim file that cannot be read is an error, while a claim file with no
 * path is a closed empty claim ("the worker reported no change") that `scope`
 * checks against the observed delta.
 */
function collectClaims(opts) {
  const claimed = [];
  const declared = [];
  let reported = false;
  if (opts['changes-file'] !== undefined && opts['changes-file'] !== true) {
    reported = true;
    claimed.push(...readLinesFile(opts['changes-file'], '--changes-file'));
  }
  if (opts['changes-report'] !== undefined) {
    reported = true;
    const report = readChangesReport(opts['changes-report'], opts['report-command']);
    claimed.push(...report.changed);
    declared.push(...report.declared);
  }
  for (const value of opts['changed-file'] || []) {
    reported = true;
    const normalized = normalizePath(value);
    if (normalized !== null) claimed.push(normalized);
  }
  return { claimed: unique(claimed).sort(), declared: unique(declared).sort(), reported };
}

/** What `classifyFiles` does not call a test: fixture directories (a `package.json` inside one included) and two name forms. */
const FIXTURE_LIKE = /(^|\/)(tests?|__tests__|fixtures?|__fixtures__|__mocks__|__snapshots__|testdata)\/|_spec\.[^/.]+$|(^|\/)conftest\.py$/i;
const AUDIT_REPORT = /(^|\/)openspec\/changes\/.+\/(review|security|performance|accessibility)\.md$/;
/** The artifacts of a change, which the coordinator also edits (checkboxes, plan corrections) after a worker's fix. */
const CHANGE_ARTIFACT = /(^|\/)openspec\/changes\//;

/** True for a test or fixture path, which a declared out-of-scope fix reaches only for a RED worker (`--test-fixes`). */
function isTestLike(relative) {
  // Loaded here, like the report validator: only a declared fix needs it.
  return FIXTURE_LIKE.test(relative) || require('./test-select').classifyFiles([relative]).verdict === 'test';
}

/** The legacy `baseline-dirty.txt` paths, if the run recorded that file. */
function readLegacyDirty(dir) {
  const file = path.join(dir, LEGACY_DIRTY_FILE);
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    return [];
  }
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const raw = line.replace(/\r$/, '');
    if (raw.trim() === '') continue;
    // `git status --porcelain` output: two status columns, one space, the path.
    const pathPart = raw.length > 3 && raw[2] === ' ' ? raw.slice(3) : raw;
    const renamed = pathPart.includes(' -> ') ? pathPart.split(' -> ').pop() : pathPart;
    const value = normalizePath(renamed);
    if (value !== null) out.push(value);
  }
  return out;
}

/** One C-quoted `git status --porcelain` path, unquoted; a plain path is returned as is. */
function unquotePorcelain(value) {
  if (!(value.length >= 2 && value.startsWith('"') && value.endsWith('"'))) return value;
  const bytes = [];
  const body = value.slice(1, -1);
  const simple = { n: 10, t: 9, r: 13, b: 8, f: 12, v: 11, a: 7, '"': 34, '\\': 92 };
  for (let i = 0; i < body.length; i += 1) {
    const char = body[i];
    if (char !== '\\') {
      bytes.push(...Buffer.from(char, 'utf8'));
      continue;
    }
    const next = body[i + 1];
    if (/[0-7]/.test(next || '')) {
      bytes.push(parseInt(body.slice(i + 1, i + 4), 8));
      i += 3;
    } else {
      bytes.push(simple[next] ?? next.charCodeAt(0));
      i += 1;
    }
  }
  return Buffer.from(bytes).toString('utf8');
}

/**
 * The paths of an Implement or Build `baseline-dirty.txt` (`git status --porcelain`):
 * both sides of a rename, unquoted, an untracked directory kept as the directory.
 */
function readDirtyBaseline(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    throw new ToolError(`dirty baseline not found: ${file}`);
  }
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '') continue;
    const pathPart = line.length > 3 && line[2] === ' ' ? line.slice(3) : line;
    for (const side of pathPart.split(' -> ')) {
      const value = normalizePath(unquotePorcelain(side));
      if (value !== null) out.push(value);
    }
  }
  return unique(out).sort();
}

/** A directory the tool may write its records into: absolute, real, owned, not a link. */
function ownedDirectory(arg, flag, label) {
  if (!path.isAbsolute(arg)) throw new ToolError(`${flag} must be an absolute path`);
  const dir = path.resolve(arg);
  let stat;
  try {
    stat = fs.lstatSync(dir);
  } catch (err) {
    throw new ToolError(`${label} not found: ${dir}`);
  }
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new ToolError(`${label} must be a directory that is not a symbolic link: ${dir}`);
  }
  if (process.getuid && stat.uid !== process.getuid()) {
    throw new ToolError(`${label} belongs to another user: ${dir}`);
  }
  return dir;
}

/**
 * The open Implement or Build run: its build directory, the chain base recorded
 * by `baseline` (or the `--base` of the first `baseline` call), and the worktree
 * of `--cwd`.
 */
function readBuildRun(opts) {
  const dir = ownedDirectory(opts['build-dir'], '--build-dir', 'build directory');
  const state = repoState(path.resolve(typeof opts.cwd === 'string' ? opts.cwd : process.cwd()));
  if (opts.base !== undefined && !SHA_RE.test(String(opts.base))) throw new ToolError('--base must be a full commit id');
  const given = opts.base === undefined ? null : String(opts.base).toLowerCase();
  const record = readJson(path.join(dir, BASELINE_FILE), 'baseline record');
  if (record && record.mode !== 'build') throw new ToolError(`the baseline record of ${dir} is not a build-mode record`);
  if (record && state.root && record.worktree !== state.root) {
    throw new ToolError(`--cwd is not the worktree of this build run: ${state.root} (recorded ${record.worktree})`);
  }
  const run = { dir, mode: 'build', base: record ? record.base : given, given, worktree: state.root };
  return { run, state };
}

/** True when the baseline record protects `relative`: exact in Plan, a directory covering its files in build mode. */
function isProtected(record, relative) {
  const list = record.protected || [];
  return record.mode === 'build' ? within(relative, list) : list.includes(relative);
}

/** The open run: its directory, recorded base and worktree. */
function readRun(runDirArg, cwdArg) {
  if (!runDirArg) throw new ToolError('--run-dir or --build-dir is required');
  const dir = ownedDirectory(runDirArg, '--run-dir', 'run directory');

  const baseFile = path.join(dir, BASE_FILE);
  let base;
  try {
    base = fs.readFileSync(baseFile, 'utf8').trim();
  } catch (err) {
    throw new ToolError(`recorded Plan base is missing: ${baseFile}`);
  }
  if (!SHA_RE.test(base)) throw new ToolError(`recorded Plan base is invalid: ${baseFile}`);

  const worktreeFile = path.join(dir, WORKTREE_FILE);
  let recorded;
  try {
    recorded = fs.readFileSync(worktreeFile, 'utf8').trim();
  } catch (err) {
    throw new ToolError(`recorded Plan worktree is missing: ${worktreeFile}`);
  }
  if (!path.isAbsolute(recorded) || !isDirectory(recorded)) {
    throw new ToolError(`recorded Plan worktree is not a directory: ${worktreeFile}`);
  }
  const worktree = fs.realpathSync(recorded);

  if (cwdArg) {
    const state = repoState(path.resolve(cwdArg));
    if (!state.root) throw new ToolError(`no Git repository at --cwd ${path.resolve(cwdArg)}`);
    if (state.root !== worktree) {
      throw new ToolError(`--cwd is not the worktree of this Plan run: ${state.root} (recorded ${worktree})`);
    }
  }
  return { dir, mode: 'plan', base: base.toLowerCase(), worktree };
}

/** The run, the repository and git availability for one call. */
function context(opts) {
  if (opts['build-dir'] !== undefined) {
    if (opts['run-dir'] !== undefined) throw new ToolError('--run-dir and --build-dir are exclusive');
    return readBuildRun(opts);
  }
  if (opts.base !== undefined || opts['dirty-baseline'] !== undefined) {
    throw new ToolError('--base and --dirty-baseline belong to --build-dir runs');
  }
  const run = readRun(opts['run-dir'], opts.cwd);
  const state = repoState(run.worktree);
  if (state.root && state.root !== run.worktree) {
    throw new ToolError(`recorded Plan worktree is not the repository root: ${run.worktree}`);
  }
  return { run, state };
}

function nA(action, reason) {
  return { action, verdict: 'n/a', reason };
}

function writeJson(file, body) {
  const tmp = `${file}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmp, `${JSON.stringify(body, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
    fs.renameSync(tmp, file);
  } finally { removeFile(tmp); }
}

function removeFile(file) {
  if (fs.lstatSync(file, { throwIfNoEntry: false })) fs.rmSync(file);
}

function readJson(file, label) {
  let record;
  try {
    record = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw new ToolError(`${label} is not readable: ${file}`);
  }
  if (!record || typeof record !== 'object') throw new ToolError(`${label} is not valid: ${file}`);
  return record;
}

/**
 * The run's commit ledger: the temporary commits it made, kept in the worktree's
 * Git directory so it outlives a replaced build directory. It is keyed by the run
 * identity of the build directory and the chain base; without that identity a
 * build directory keeps no ledger and adopts nothing.
 */
function ledgerFile(run) {
  if (run.mode !== 'build' || !run.base) return null;
  let owner;
  try {
    owner = fs.readFileSync(path.join(run.dir, OWNER_FILE), 'utf8').trim();
  } catch (err) {
    return null;
  }
  if (!/^[0-9a-f]{64}$/.test(owner)) return null;
  const key = crypto.createHash('sha256').update(`${owner}\0${run.base}`).digest('hex').slice(0, 32);
  const relative = gitOutput(['rev-parse', '--git-path', `${LEDGER_DIR}/${key}.json`], run.worktree, 'git rev-parse --git-path').trim();
  return path.resolve(run.worktree, relative);
}

function readLedger(run) {
  const file = ledgerFile(run);
  if (!file) return { file: null, record: null };
  const record = readJson(file, 'commit ledger');
  if (record && (record.base !== run.base || record.worktree !== run.worktree || !Array.isArray(record.commits))) {
    throw new Refusal('provenance', { detail: 'the commit ledger belongs to another base or worktree', ledger: file });
  }
  return { file, record };
}

/** Record a prepared temporary commit before the ref moves, dropping entries a reached HEAD no longer contains. */
function ledgerAppend(run, entry) {
  const { file, record } = readLedger(run);
  if (!file) return;
  const commits = (record ? record.commits : []).filter((item) => item.commit === entry.parent
    || git(['merge-base', '--is-ancestor', item.commit, entry.parent], run.worktree).status === 0);
  if (!commits.some((item) => item.commit === entry.commit)) commits.push({ commit: entry.commit, parent: entry.parent, tree: entry.tree });
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeJson(file, { version: 1, base: run.base, worktree: run.worktree, commits });
}

function retireLedger(run) {
  const file = ledgerFile(run);
  if (file) removeFile(file);
}

function readBaseline(run) {
  const file = path.join(run.dir, BASELINE_FILE);
  const record = readJson(file, 'baseline record');
  if (!record) throw new Refusal('baseline-missing', { baseline: file });
  return { file, record };
}

/**
 * Baseline: record the status and content of every dirty path once per run, and
 * the paths no commit of the run may stage. Every path dirty before the run is
 * protected, including paths that only become candidates later in the run.
 */
function baseline({ run, planPaths, dirtyFiles = [], adoptHead = false }) {
  if (run.mode === 'build') return buildBaseline({ run, dirtyFiles, adoptHead });
  if (planPaths.length === 0) throw new ToolError('baseline needs at least one plan path (--plan-path or --paths-file)');
  const file = path.join(run.dir, BASELINE_FILE);
  if (fs.lstatSync(file, { throwIfNoEntry: false })) {
    const { record } = readBaseline(run);
    return {
      action: 'baseline',
      verdict: 'existing',
      baseline: file,
      base: record.base,
      plan_paths: record.plan_paths || [],
      dirty: record.dirty || [],
      protected: record.protected || [],
      ignored: record.ignored || [],
    };
  }

  const worktree = run.worktree;
  // The whole dirty tree, not only the plan paths: a RED test or a fixture that
  // is named as a candidate only after this record exists must stay protected.
  const entries = scanStatus(worktree);
  const legacy = readLegacyDirty(run.dir);
  for (const relative of legacy) {
    if (!entries[relative]) entries[relative] = { status: 'legacy', hash: contentIdentity(worktree, relative) };
  }
  const dirty = Object.keys(entries).sort();
  const index = scanIndex(worktree);
  const staged = {};
  for (const relative of dirty) if (index[relative]) staged[relative] = index[relative].split(':')[1];
  const protectedPaths = unique([...dirty, ...legacy]).sort();
  const ignored = ignoredCandidates(worktree, [...planPaths, ...legacy]).sort();

  const record = {
    version: 1,
    base: run.base,
    head: headOf(worktree),
    worktree,
    plan_paths: planPaths,
    entries,
    dirty,
    protected: protectedPaths,
    staged,
    ignored,
    legacy,
  };
  writeJson(file, record);
  return {
    action: 'baseline',
    verdict: 'recorded',
    baseline: file,
    base: run.base,
    plan_paths: planPaths,
    dirty,
    protected: protectedPaths,
    ignored,
  };
}

/**
 * Build-mode baseline: record the chain base and the protected paths of the
 * run's dirty baseline once per build directory. A later call, a retried build
 * included, reports the recorded base and changes nothing.
 */
function buildBaseline({ run, dirtyFiles, adoptHead }) {
  const file = path.join(run.dir, BASELINE_FILE);
  const existing = readJson(file, 'baseline record');
  if (existing) {
    return {
      action: 'baseline', verdict: 'existing', baseline: file, base: existing.base,
      plan_paths: [], dirty: existing.dirty || [], protected: existing.protected || [], ignored: [],
    };
  }
  if (!run.given) throw new ToolError('baseline of a --build-dir run needs --base <commit> the first time');
  const commit = git(['cat-file', '-t', run.given], run.worktree);
  if (commit.status !== 0 || commit.stdout.trim() !== 'commit') throw new ToolError(`--base is not a commit: ${run.given}`);
  const files = dirtyFiles.length > 0 ? dirtyFiles : [path.join(run.dir, LEGACY_DIRTY_FILE)];
  const protectedPaths = unique(files.flatMap((name) => readDirtyBaseline(name))).sort();
  const record = {
    version: 1,
    mode: 'build',
    base: run.given,
    head: headOf(run.worktree),
    worktree: run.worktree,
    plan_paths: [],
    entries: {},
    dirty: protectedPaths,
    protected: protectedPaths,
    staged: {},
    ignored: [],
    legacy: [],
  };
  const adopted = adoptHead ? adoptableChain(run) : [];
  if (adopted.length > 0) writeJson(path.join(run.dir, CHECKPOINTS_FILE), { version: 1, base: run.given, checkpoints: adopted });
  writeJson(file, record);
  return {
    action: 'baseline', verdict: 'recorded', baseline: file, base: run.given,
    plan_paths: [], dirty: protectedPaths, protected: protectedPaths, ignored: [],
    adopted: adopted.map((entry) => entry.commit),
  };
}

/**
 * The linear chain base..HEAD that a retried build's own run state proves (the
 * caller passes --adopt-head only on a same-run retry whose build directory was
 * recreated): recorded as owned temporary commits so `finalize` squashes them,
 * as the soft reset it replaces did. A merge commit, or a base that is not an
 * ancestor of HEAD, is refused.
 */
function adoptableChain(run) {
  const root = run.worktree;
  const head = headOf(root);
  if (!head || head === run.given) return [];
  if (git(['merge-base', '--is-ancestor', run.given, head], root).status !== 0) {
    throw new Refusal('head-moved', { base: run.given, head, detail: 'the base is not an ancestor of HEAD' });
  }
  const lines = gitOutput(['rev-list', '--reverse', '--parents', `${run.given}..${head}`], root, 'git rev-list').split('\n').filter(Boolean);
  // Ancestry proves nothing about who made a commit: each one must be the ledger's entry at its position.
  const { record: ledger } = readLedger({ ...run, base: run.given });
  if (!ledger) throw new Refusal('provenance', { base: run.given, head, detail: 'no commit ledger of this run proves the commits from the base to HEAD' });
  const entries = [];
  let parent = run.given;
  for (const [position, line] of lines.entries()) {
    const [commit, ...parents] = line.trim().split(' ');
    if (parents.length !== 1 || parents[0] !== parent) {
      throw new Refusal('provenance', { commit, detail: 'the chain from the base to HEAD is not linear' });
    }
    const tree = treeOf(root, commit);
    const recorded = ledger.commits[position];
    if (!recorded || recorded.commit !== commit || recorded.parent !== parent || recorded.tree !== tree) {
      throw new Refusal('provenance', { commit, detail: 'the commit is not the one this run recorded at its position' });
    }
    entries.push({
      commit, parent, tree,
      message: gitOutput(['log', '-1', '--format=%s', commit], root, 'git log').trim(),
      paths: treeDelta(root, treeOf(root, parent), tree),
    });
    parent = commit;
  }
  return entries;
}

/** The files a candidate stands for: itself, or everything tracked or untracked beneath it. */
function expandCandidate(root, candidate) {
  const target = path.join(root, candidate);
  let stat = null;
  try {
    stat = fs.lstatSync(target);
  } catch (err) {
    stat = null;
  }
  if (stat && !stat.isDirectory() && !stat.isSymbolicLink()) return [candidate];
  if (stat && stat.isSymbolicLink()) return [candidate];
  if (stat && stat.isDirectory()) {
    const tracked = gitOutput(['ls-files', '-z', '--', candidate], root, 'git ls-files').split('\0').filter(Boolean);
    const untracked = gitOutput(['ls-files', '-z', '--others', '--exclude-standard', '--', candidate], root, 'git ls-files --others')
      .split('\0').filter(Boolean);
    // Ignored paths are listed too, so that the report can name them; stageableFiles excludes them.
    const ignored = gitOutput(['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--', candidate], root, 'git ls-files --ignored')
      .split('\0').filter(Boolean);
    return unique([...tracked, ...untracked, ...ignored]);
  }
  return gitOutput(['ls-files', '-z', '--', candidate], root, 'git ls-files').split('\0').filter(Boolean);
}

/** The `{ mode, oid }` entry of `relative` in `commit`, or null when the commit does not hold it. */
function committedEntry(root, commit, relative) {
  const result = git(['ls-tree', '-z', commit, '--', relative], root);
  if (result.status !== 0) return null;
  const field = result.stdout.split('\0').find(Boolean);
  if (!field) return null;
  const tab = field.indexOf('\t');
  const [mode, , oid] = field.slice(0, tab).split(' ');
  return { mode, oid };
}

/**
 * The root learnings file as a candidate of `finalize` and of the build candidate
 * tree: it counts only when its working-tree or index identity differs from HEAD.
 * A file the project ignores never counts, even force-added or just untracked with
 * its content kept on disk; only a tracked file, or its deletion, escapes the rule.
 */
function learningsCandidates(root) {
  const head = headIdentity(root, [LEARNINGS_FILE]).get(LEARNINGS_FILE) ?? null;
  const staged = stagedIdentity(root, [LEARNINGS_FILE]).get(LEARNINGS_FILE) ?? null;
  const working = workingIdentity(root, [LEARNINGS_FILE]).get(LEARNINGS_FILE) ?? null;
  if (staged === head && working === head) return [];
  const untracked = head === null || (staged === null && working !== null);
  // Called without git(): check-ignore rejects --literal-pathspecs, and this fixed name holds no magic.
  if (untracked && spawnSync('git', ['check-ignore', '-q', '--no-index', '--', LEARNINGS_FILE], { cwd: root, windowsHide: true }).status === 0) return [];
  return [LEARNINGS_FILE];
}

/**
 * The files of the given candidates that the run may stage: not protected by
 * the baseline (except the `exempt` paths), not ignored by the project, and
 * present, tracked, or a staged deletion of a path HEAD holds.
 */
function stageableFiles(root, candidates, record, exempt = []) {
  const absent = [];
  const expanded = [];
  for (const candidate of candidates) {
    let files = expandCandidate(root, candidate);
    if (files.length === 0 && exempt.includes(candidate) && headIdentity(root, [candidate]).has(candidate)) files = [candidate];
    if (files.length === 0) {
      absent.push(candidate);
      continue;
    }
    expanded.push(...files);
  }
  const paths = unique(expanded);
  const ignored = ignoredSet(root, paths);
  const files = [];
  const ignoredPaths = [];
  const protectedPaths = [];
  for (const relative of paths) {
    if (ignored.has(relative)) {
      ignoredPaths.push(relative);
      continue;
    }
    if (isProtected(record, relative) && !exempt.includes(relative)) {
      protectedPaths.push(relative);
      continue;
    }
    files.push(relative);
  }
  return {
    files,
    skipped: { ignored: ignoredPaths.sort(), protected: protectedPaths.sort(), absent: unique(absent).sort() },
  };
}

/** The staged identity (`mode oid`, or `unmerged`) of the index entries of `paths`. */
function stagedIdentity(root, paths) {
  const entries = new Map();
  if (paths.length === 0) return entries;
  for (const field of gitOutput(['ls-files', '--stage', '-z', '--', ...paths], root, 'git ls-files --stage').split('\0')) {
    if (!field) continue;
    const tab = field.indexOf('\t');
    if (tab < 0) continue;
    const [mode, oid, stage] = field.slice(0, tab).split(' ');
    entries.set(field.slice(tab + 1), stage === '0' ? `${mode} ${oid}` : 'unmerged');
  }
  return entries;
}

/** The committed identity of `paths` in HEAD, keyed by path. */
function headIdentity(root, paths) {
  const entries = new Map();
  if (paths.length === 0) return entries;
  const result = git(['ls-tree', '-r', '-z', 'HEAD', '--', ...paths], root);
  if (!result.available || result.status !== 0) return entries;
  for (const field of result.stdout.split('\0')) {
    if (!field) continue;
    const tab = field.indexOf('\t');
    if (tab < 0) continue;
    const [mode, , oid] = field.slice(0, tab).split(' ');
    entries.set(field.slice(tab + 1), `${mode} ${oid}`);
  }
  return entries;
}

/** The working-tree identity of `paths`, keyed by path: mode and blob of its content. */
function workingIdentity(root, paths) {
  const entries = new Map();
  const present = paths.filter((relative) => {
    const stat = fs.lstatSync(path.join(root, relative), { throwIfNoEntry: false });
    return Boolean(stat && !stat.isDirectory());
  });
  if (present.length === 0) return entries;
  const blobs = gitOutput(['hash-object', '--', ...present], root, 'git hash-object').split('\n').map((line) => line.trim());
  present.forEach((relative, position) => {
    const stat = fs.lstatSync(path.join(root, relative));
    entries.set(relative, `${stat.mode & 0o111 ? '100755' : '100644'} ${blobs[position] || ''}`);
  });
  return entries;
}

/**
 * The candidate paths whose staged bytes a commit would drop, and the ones whose
 * staged entry changed after the baseline. A staged entry that matches neither
 * HEAD nor the working tree is content the private index cannot carry and the
 * later index synchronization would discard, so the call is refused instead.
 */
function inspectCandidates(root, files, record) {
  const paths = unique(files).sort();
  if (paths.length === 0) return { conflicts: [], staged_since_baseline: [] };
  const staged = stagedIdentity(root, paths);
  const head = headIdentity(root, paths);
  const working = workingIdentity(root, paths);
  const baselineStaged = record.staged || {};
  const conflicts = [];
  const changed = [];
  for (const relative of paths) {
    const entry = staged.get(relative) ?? null;
    // The baseline records the staged blob of a dirty path; any other blob was staged after it.
    const blob = entry === null || entry === 'unmerged' ? null : entry.split(' ')[1];
    if ((baselineStaged[relative] ?? null) !== blob) changed.push(relative);
    if (entry !== (head.get(relative) ?? null) && entry !== (working.get(relative) ?? null)) conflicts.push(relative);
  }
  return { conflicts, staged_since_baseline: changed };
}

/** The tree of one commit. */
function treeOf(root, commit) {
  return gitOutput(['rev-parse', '--verify', `${commit}^{tree}`], root, 'git rev-parse').trim();
}

/** The paths whose tree entry differs between two trees. */
function treeDelta(root, beforeTree, afterTree) {
  if (beforeTree === afterTree) return [];
  return gitOutput(['diff-tree', '-r', '--name-only', '-z', '--no-commit-id', '--no-renames', beforeTree, afterTree], root, 'git diff-tree')
    .split('\0').filter(Boolean).sort();
}

/**
 * The tree of `parent` with the working-tree content of `files` applied, built
 * in a private index under the run directory: the real index and the working
 * tree are never written by this call. The private index lives until the
 * callback ends, so a commit created inside it runs the repository's hooks.
 * `pins` sets paths to a given index entry (`{ path, entry }`, entry null for
 * an absent path) after the working-tree files, so a recorded tree can be
 * rebuilt with a path held at its committed content.
 */
function withPrivateIndex(run, parent, files, callback, pins = []) {
  const root = run.worktree;
  const directory = fs.mkdtempSync(path.join(run.dir, 'index-'));
  try {
    const env = { GIT_INDEX_FILE: path.join(directory, 'index') };
    gitOutput(['read-tree', parent], root, 'git read-tree', env);
    for (const relative of files) {
      const present = fs.lstatSync(path.join(root, relative), { throwIfNoEntry: false });
      if (present) gitOutput(['add', '-A', '--', relative], root, 'git add', env);
      else gitOutput(['update-index', '--force-remove', '--', relative], root, 'git update-index', env);
    }
    for (const { path: relative, entry } of pins) {
      if (entry) gitOutput(['update-index', '--add', '--cacheinfo', entry.mode, entry.oid, relative], root, 'git update-index', env);
      else gitOutput(['update-index', '--force-remove', '--', relative], root, 'git update-index', env);
    }
    const tree = gitOutput(['write-tree'], root, 'git write-tree', env).trim();
    return callback({ env, tree });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

/**
 * Run ordinary `git commit` (including repository hooks) against a private
 * detached HEAD sharing the repository's objects, config and hooks. Only move
 * the original ref after the resulting commit matches the prepared tree.
 */
function prepareCommit(run, parent, { env, tree }, message) {
  const root = run.worktree;
  const metadata = path.join(path.dirname(env.GIT_INDEX_FILE), 'git');
  const common = path.resolve(root, gitOutput(['rev-parse', '--git-common-dir'], root, 'git rev-parse').trim());
  fs.mkdirSync(metadata, { mode: 0o700 });
  fs.writeFileSync(path.join(metadata, 'commondir'), `${common}\n`);
  fs.writeFileSync(path.join(metadata, 'HEAD'), `${parent}\n`);
  const privateEnv = { ...env, GIT_DIR: metadata, GIT_WORK_TREE: root };
  const result = git(['commit', '-m', message], root, privateEnv);
  if (result.status !== 0) {
    throw new Refusal('commit-failed', { detail: (result.stderr || result.stdout || '').trim() || `git commit exited ${result.status}` });
  }
  const commit = gitOutput(['rev-parse', 'HEAD'], root, 'git rev-parse', privateEnv).trim();
  const ancestry = gitOutput(['rev-list', '--parents', '-1', commit], root, 'git rev-list').trim();
  if (ancestry !== `${commit} ${parent}` || treeOf(root, commit) !== tree) {
    throw new Refusal('commit-failed', { detail: 'The prepared commit changed the verified tree or parent.' });
  }
  return commit;
}

function currentRef(root) {
  const result = git(['symbolic-ref', '--quiet', 'HEAD'], root);
  if (result.status === 0) return result.stdout.trim();
  if (result.status === 1) return 'HEAD';
  throw new ToolError(`Cannot identify the Plan Git ref: ${result.stderr}`);
}

function moveHead(root, ref, commit, expected) {
  if (currentRef(root) !== ref) throw new Refusal('head-moved', { expected, head: headOf(root), detail: 'The checked-out ref changed.' });
  const result = git(['update-ref', ...(ref === 'HEAD' ? ['--no-deref'] : []), '-m', 'plan-git: local plan commit', ref, commit, expected], root);
  if (result.status !== 0) {
    throw new Refusal('head-moved', { head: headOf(root), expected, detail: (result.stderr || '').trim() });
  }
}

/** Synchronize only the selected real index entries after a confirmed ref move. */
function restoreIndex(root, paths, commit, priorIndex = {}) {
  if (headOf(root) !== commit) return false;
  if (paths.length === 0) return true;
  const dirty = stagedDiff(root, paths);
  if (dirty.length === 0) return true;
  const current = stagedIdentity(root, dirty);
  if (dirty.some(file => !Object.hasOwn(priorIndex, file) || (current.get(file) ?? null) !== priorIndex[file])) return false;
  const result = git(['restore', '--staged', '--source', commit, '--', ...dirty], root);
  return result.available && result.status === 0;
}

function indexSnapshot(root, paths) {
  const index = stagedIdentity(root, paths);
  return Object.fromEntries(paths.map(file => [file, index.get(file) ?? null]));
}

/** The staged paths among `files`, or every staged path when `files` is omitted. */
function stagedDiff(root, files) {
  const pathspec = files && files.length > 0 ? ['--', ...files] : [];
  return gitOutput(['diff', '--cached', '--name-only', '-z', ...pathspec], root, 'git diff --cached')
    .split('\0').filter(Boolean);
}

/**
 * The accepted content of a build run: the working-tree identity (`mode oid`, or
 * null for a removal) of every path a `scope` call accepted for a worker, until a
 * commit takes it. A checkpoint or final commit refuses a path whose content
 * moved since it was accepted; a path with no accepted entry is the caller's own edit.
 */
function readAccepted(run) {
  const file = path.join(run.dir, ACCEPTED_FILE);
  const record = readJson(file, 'accepted-content record');
  return { file, paths: record && record.paths && typeof record.paths === 'object' ? record.paths : {} };
}

function recordAccepted(run, paths) {
  if (run.mode !== 'build' || paths.length === 0) return;
  const { file, paths: accepted } = readAccepted(run);
  const working = workingIdentity(run.worktree, paths);
  for (const relative of paths) accepted[relative] = working.get(relative) ?? null;
  writeJson(file, { version: 1, paths: accepted });
}

function forgetAccepted(run, paths) {
  if (run.mode !== 'build' || paths.length === 0) return;
  const { file, paths: accepted } = readAccepted(run);
  if (!paths.some((relative) => Object.hasOwn(accepted, relative))) return;
  for (const relative of paths) delete accepted[relative];
  writeJson(file, { version: 1, paths: accepted });
}

function assertAccepted(run, files) {
  if (run.mode !== 'build') return;
  const { paths: accepted } = readAccepted(run);
  const bound = files.filter((relative) => Object.hasOwn(accepted, relative));
  const working = workingIdentity(run.worktree, bound);
  const moved = bound.filter((relative) => (working.get(relative) ?? null) !== accepted[relative]);
  if (moved.length > 0) {
    throw new Refusal('unaccepted-content', { changed: moved, detail: 'the content changed after its scope check accepted it' });
  }
}

function readCheckpoints(run) {
  const file = path.join(run.dir, CHECKPOINTS_FILE);
  const record = readJson(file, 'checkpoint record');
  if (!record) return { file, record: { version: 1, base: run.base, checkpoints: [] } };
  if (!Array.isArray(record.checkpoints)) throw new ToolError(`checkpoint record is not valid: ${file}`);
  return { file, record };
}

/** The pending record of a write in flight, or null. */
function readPending(run) {
  const file = path.join(run.dir, PENDING_FILE);
  return { file, record: readJson(file, 'pending record') };
}

/**
 * The exact commit the interrupted call prepared before moving the ref.
 */
function pendingHead(run, pending) {
  if (!pending) return null;
  const root = run.worktree;
  const head = headOf(root);
  if (!head || head !== pending.commit) return null;
  const tree = git(['rev-parse', '--verify', `${head}^{tree}`], root);
  if (tree.status !== 0 || tree.stdout.trim() !== pending.tree) return null;
  const parent = git(['rev-parse', '--verify', `${head}^`], root);
  const actualParent = parent.status === 0 ? parent.stdout.trim() : null;
  return actualParent === pending.parent ? head : null;
}

/** The commits in `from..to`, reported only: none of them is ever adopted. */
function commitsBetween(root, from, to) {
  if (!from || !to || from === to) return [];
  const result = git(['log', '--format=%H%x09%s', `${from}..${to}`], root);
  if (!result.available || result.status !== 0) return [];
  return result.stdout.split('\n').filter(Boolean).slice(0, 10).map((line) => {
    const [commit, ...subject] = line.split('\t');
    return { commit, subject: subject.join('\t') };
  });
}

/**
 * Conditional T1: commit the eligible plan paths when anything differs from the
 * parent tree. HEAD must be the last commit this run owns.
 */
function checkpoint({ run, planPaths, tests, message }) {
  const { record } = readBaseline(run);
  const { file: provenanceFile, record: provenance } = readCheckpoints(run);
  if (provenance.base !== run.base) {
    throw new Refusal('base-mismatch', { base: run.base, recorded: provenance.base });
  }
  const plan = planPaths.length > 0 ? planPaths : record.plan_paths || [];
  const candidates = unique([...plan, ...tests]);
  const root = run.worktree;

  const pending = readPending(run);
  if (pending.record && pending.record.action === 'checkpoint') {
    const adopted = pendingHead(run, pending.record);
    if (adopted) {
      // The interrupted call already moved HEAD: finish its record instead of committing again.
      const commitTreeSha = treeOf(root, adopted);
      const entry = {
        commit: adopted,
        parent: pending.record.parent,
        tree: commitTreeSha,
        message: pending.record.message,
        paths: treeDelta(root, treeOf(root, pending.record.parent), commitTreeSha),
      };
      if (!provenance.checkpoints.some((item) => item && item.commit === adopted)) provenance.checkpoints.push(entry);
      writeJson(provenanceFile, provenance);
      ledgerAppend(run, entry);
      forgetAccepted(run, entry.paths);
      const synced = restoreIndex(root, entry.paths, adopted, pending.record.index_before);
      if (synced) removeFile(pending.file);
      return {
        action: 'checkpoint',
        verdict: 'committed',
        recovered: true,
        skipped: { ignored: [], protected: [], absent: [] },
        message: entry.message,
        paths: entry.paths,
        checkpoint: entry.commit,
        parent: entry.parent,
        index_synced: synced,
      };
    }
    removeFile(pending.file);
  }

  const owned = ownedCheckpoints(run);
  const expected = owned.length > 0 ? owned[owned.length - 1].commit : run.base;
  const head = headOf(root);
  if (head !== expected) {
    throw new Refusal('head-moved', { base: run.base, head, expected, unproven: commitsBetween(root, expected, head) });
  }
  const ref = currentRef(root);

  const { files, skipped } = stageableFiles(root, candidates, record);
  const base = { action: 'checkpoint', skipped, message };
  if (files.length === 0) {
    return { ...base, verdict: 'empty', checkpoint: expected, reason: 'nothing eligible to stage' };
  }

  assertAccepted(run, files);
  const inspected = inspectCandidates(root, files, record);
  if (inspected.conflicts.length > 0) {
    throw new Refusal('staged-conflict', {
      staged_conflict: inspected.conflicts,
      detail: 'staged content differs from both HEAD and the working tree; committing would drop it',
    });
  }

  const parentTree = treeOf(root, expected);
  return withPrivateIndex(run, expected, files, ({ env, tree }) => {
    if (tree === parentTree) {
      return { ...base, paths: [], verdict: 'empty', checkpoint: expected, reason: 'nothing staged for the plan paths' };
    }
    const paths = treeDelta(root, parentTree, tree);
    const priorIndex = indexSnapshot(root, paths);
    const commit = prepareCommit(run, expected, { env, tree }, message);
    const recordedMessage = gitOutput(['log', '-1', '--format=%s', commit], root, 'git log').trim();
    writeJson(pending.file, { version: 1, action: 'checkpoint', commit, parent: expected, tree, message: recordedMessage, paths, index_before: priorIndex });
    ledgerAppend(run, { commit, parent: expected, tree });
    moveHead(root, ref, commit, expected);
    forgetAccepted(run, paths);
    provenance.checkpoints.push({ commit, parent: expected, tree, message: recordedMessage, paths });
    writeJson(provenanceFile, provenance);
    const synced = restoreIndex(root, paths, commit, priorIndex);
    if (synced) removeFile(pending.file);
    return {
      ...base,
      paths,
      verdict: 'committed',
      staged_since_baseline: inspected.staged_since_baseline,
      checkpoint: commit,
      parent: expected,
      index_synced: synced,
    };
  });
}

/**
 * The exact working-tree bytes of the regular files among `paths` as blob identities
 * (`mode oid`), with no clean filter, written to the object store when `write` is set;
 * any other existing entry (a symbolic link, a directory) is `unsupported`.
 */
function storeContent(root, paths, write = true) {
  const entries = new Map();
  const present = paths.filter((relative) => {
    const stat = fs.lstatSync(path.join(root, relative), { throwIfNoEntry: false });
    if (stat && !stat.isFile()) entries.set(relative, 'unsupported');
    return Boolean(stat && stat.isFile());
  });
  if (present.length === 0) return entries;
  const blobs = gitOutput(['hash-object', '--no-filters', ...(write ? ['-w'] : []), '--', ...present], root, 'git hash-object').split('\n').map((line) => line.trim());
  present.forEach((relative, position) => {
    const stat = fs.lstatSync(path.join(root, relative));
    entries.set(relative, `${stat.mode & 0o111 ? '100755' : '100644'} ${blobs[position] || ''}`);
  });
  return entries;
}

/**
 * Build mode: the tree `finalize` would commit (the last owned temporary commit
 * plus the working-tree content of `paths`), refused when any non-ignored path
 * outside the dirty baseline differs between it and the working tree, so the
 * verification that follows runs on exactly that candidate.
 */
function candidateTree(run, paths) {
  const root = run.worktree;
  const { record } = readBaseline(run);
  const owned = ownedCheckpoints(run);
  const last = owned.length > 0 ? owned[owned.length - 1].commit : run.base;
  const head = headOf(root);
  if (head !== last) throw new Refusal('head-moved', { base: run.base, head, expected: last, unproven: commitsBetween(root, last, head) });
  const learnings = learningsCandidates(root);
  const staged = stageableFiles(root, unique([...paths, ...learnings]), record, learnings);
  assertAccepted(run, staged.files.filter((relative) => !learnings.includes(relative)));
  const tree = withPrivateIndex(run, last, staged.files, ({ tree: built }) => built);
  const inTree = new Set(gitOutput(['ls-tree', '-r', '--name-only', '-z', tree], root, 'git ls-tree').split('\0').filter(Boolean));
  // Tracked paths and the candidate's own files only: an untracked file the commit never
  // holds (a test byproduct, an unknown path the stages reported) does not change the candidate.
  const suspects = unique([
    ...gitOutput(['diff', '--name-only', '-z', '--no-renames', tree, '--'], root, 'git diff').split('\0').filter(Boolean),
    ...gitOutput(['ls-files', '-z', '--others', '--exclude-standard'], root, 'git ls-files --others').split('\0').filter((relative) => relative && inTree.has(relative)),
  ]).filter((relative) => (relative === LEARNINGS_FILE ? learnings.includes(relative) : !isProtected(record, relative)));
  const committed = new Map();
  if (suspects.length > 0) {
    for (const field of gitOutput(['ls-tree', '-r', '-z', tree, '--', ...suspects], root, 'git ls-tree').split('\0')) {
      const tab = field.indexOf('\t');
      if (tab < 0) continue;
      const [mode, , oid] = field.slice(0, tab).split(' ');
      committed.set(field.slice(tab + 1), `${mode} ${oid}`);
    }
  }
  const working = workingIdentity(root, suspects);
  const differing = suspects.filter((relative) => (working.get(relative) ?? null) !== (committed.get(relative) ?? null)
    && (inTree.has(relative) || working.has(relative))).sort();
  if (differing.length > 0) {
    throw new Refusal('candidate-mismatch', { changed: differing, detail: 'the working tree differs from the tree finalize would commit' });
  }
  return tree;
}

/**
 * Record the working tree before one intervention. --preserve-file stores the
 * content and index identity of the paths the caller may need to restore;
 * --keep-preserved carries the earlier preserved and observed entries forward so
 * a multi-pass stage restores its pre-stage state. --candidate binds the record
 * to the tree finalize would commit.
 */
function snapshot({ run, preserve = [], keepPreserved = false, candidate = null }) {
  const root = run.worktree;
  const head = headOf(root);
  const ref = currentRef(root);
  const entries = scanStatus(root);
  const index = scanIndex(root);
  const token = crypto.createHash('sha256').update(JSON.stringify({ head, ref, entries, index })).digest('hex').slice(0, 16);
  const previous = keepPreserved ? readJson(path.join(run.dir, SNAPSHOT_FILE), 'snapshot record') : null;
  const preserved = { ...(previous && previous.preserved) };
  const observed = { ...(previous && previous.observed) };
  const files = unique(preserve.flatMap((candidatePath) => {
    const expanded = expandCandidate(root, candidatePath);
    return expanded.length > 0 ? expanded : [candidatePath];
  })).filter((relative) => !Object.hasOwn(preserved, relative));
  const stored = storeContent(root, files);
  for (const relative of files) preserved[relative] = { content: stored.get(relative) ?? null, index: index[relative] ?? null };
  const tree = candidate ? candidateTree(run, candidate) : null;
  writeJson(path.join(run.dir, SNAPSHOT_FILE), { version: 1, token, head, ref, entries, index, preserved, observed, candidate: tree });
  return {
    action: 'snapshot',
    verdict: 'recorded',
    snapshot: token,
    head,
    modified: Object.keys(entries).sort(),
    preserved: Object.keys(preserved).sort(),
    ...(tree ? { candidate: tree } : {}),
  };
}

/**
 * Restore preserved paths to their content before the intervention: only a path
 * the snapshot preserved, that a scope call attributed to the worker and that has
 * not changed since, whose index entry is as it was, and that the baseline does
 * not protect. Any doubt refuses the whole call and writes nothing.
 */
function restore({ run, token, paths }) {
  const { record } = readBaseline(run);
  const snap = readSnapshot(run, token);
  const root = run.worktree;
  const preserved = snap.preserved || {};
  const observed = snap.observed || {};
  const index = scanIndex(root);
  const working = workingIdentity(root, paths);
  const exact = storeContent(root, paths, false);
  const realRoot = fs.realpathSync(root);
  const uncertain = [];
  for (const relative of paths) {
    let reason = null;
    let parent = null;
    try { parent = fs.realpathSync(path.dirname(path.join(root, relative))); } catch { parent = null; }
    if (!Object.hasOwn(preserved, relative)) reason = 'not-preserved';
    // Already holding its preserved bytes: an earlier, interrupted restore wrote it.
    else if ((exact.get(relative) ?? null) === preserved[relative].content && preserved[relative].content !== 'unsupported') continue;
    else if (preserved[relative].content === 'unsupported' || exact.get(relative) === 'unsupported') reason = 'not-a-regular-file';
    else if (parent !== null && parent !== realRoot && !parent.startsWith(`${realRoot}${path.sep}`)) reason = 'outside-the-worktree';
    else if (isProtected(record, relative)) reason = 'protected';
    else if ((index[relative] ?? null) !== preserved[relative].index) reason = 'index-changed';
    else if (!Object.hasOwn(observed, relative)) reason = 'not-attributed';
    else if ((working.get(relative) ?? null) !== observed[relative]) reason = 'changed-after-scope';
    if (reason) uncertain.push(`${relative} (${reason})`);
  }
  if (uncertain.length > 0) throw new Refusal('restore-uncertain', { uncertain, detail: 'nothing was restored' });
  const restored = [];
  for (const relative of paths) {
    const content = preserved[relative].content;
    if ((exact.get(relative) ?? null) === content) continue;
    const target = path.join(root, relative);
    if (content === null) {
      fs.rmSync(target, { force: true });
    } else {
      const [mode, oid] = content.split(' ');
      const blob = spawnSync('git', ['cat-file', 'blob', oid], { cwd: root, maxBuffer: 256 * 1024 * 1024, windowsHide: true });
      if (blob.status !== 0) throw new ToolError(`git cat-file failed for ${relative}`);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.rmSync(target, { force: true });
      fs.writeFileSync(target, blob.stdout, { mode: mode === '100755' ? 0o755 : 0o644 });
    }
    observed[relative] = content;
    restored.push(relative);
  }
  forgetAccepted(run, restored);
  writeJson(path.join(run.dir, SNAPSHOT_FILE), { ...snap, observed });
  return { action: 'restore', verdict: 'restored', snapshot: token, restored, unchanged: paths.filter((relative) => !restored.includes(relative)) };
}

function readSnapshot(run, token) {
  const file = path.join(run.dir, SNAPSHOT_FILE);
  const record = readJson(file, 'snapshot record');
  if (!record) throw new Refusal('snapshot-missing', { snapshot: token });
  if (record.token !== token) throw new Refusal('snapshot-stale', { snapshot: token, recorded: record.token });
  return record;
}

function assertVerifiedSnapshot(run, snapshot) {
  const { worktree: root } = run;
  const head = headOf(root);
  const changed = turnDelta(root, snapshot);
  if (snapshot.head !== head || snapshot.ref !== currentRef(root) || changed.length > 0) {
    throw new Refusal('verified-tree-changed', { changed, head, snapshot: snapshot.token });
  }
}

/** The paths that changed since the snapshot: status, content, index, or the commits made. */
function turnDelta(root, snap) {
  const changed = changedPaths(snap.entries, scanStatus(root));
  for (const relative of changedPaths(snap.index, scanIndex(root))) changed.add(relative);
  const head = headOf(root);
  if (snap.head && head && snap.head !== head) {
    for (const name of gitOutput(['diff', '--name-only', '-z', snap.head, head], root, 'git diff').split('\0')) {
      if (name) changed.add(name);
    }
  }
  return [...changed].sort();
}

/**
 * Classify the turn's change since one snapshot: the worker's claims, the
 * eligible paths, the paths dirty before the run, and the paths nothing
 * explains (a stop, never an undo order).
 */
function scope({ run, planPaths, tests, token, claimed, reported, declared = [], testFixes = false, guards = [], adopt = false, admitNew = false, pathsFile = null }) {
  const { record } = readBaseline(run);
  const snap = readSnapshot(run, token);
  const root = run.worktree;
  const plan = planPaths.length > 0 ? planPaths : record.plan_paths || [];
  const allowed = unique([...plan, ...tests]);

  const delta = turnDelta(root, snap);
  const claimedSet = new Set(claimed);
  const deltaSet = new Set(delta);
  const inScope = [];
  const outOfScope = [];
  const protectedPaths = [];
  const unknown = [];
  const unreported = [];
  const unverified = [];
  const adopted = [];
  const guarded = [];
  const admitted = [];
  const declaredSet = new Set(declared);
  const fixed = [];
  const productDirs = new Set(allowed.map((relative) => path.posix.dirname(relative)).filter((dir) => dir !== '.'));
  // A declared new file beside a product file joins the product (Build's expert): new, present and claimed only.
  const admissible = (relative) => admitNew && claimedSet.has(relative) && productDirs.has(path.posix.dirname(relative))
    && !snap.entries[relative] && fs.lstatSync(path.join(root, relative), { throwIfNoEntry: false })?.isFile()
    && !(snap.head && git(['cat-file', '-e', `${snap.head}:${relative}`], root).status === 0);

  for (const relative of delta) {
    if (isProtected(record, relative)) {
      protectedPaths.push(relative);
      continue;
    }
    // A guarded path (a test, fixture or stub the worker may not change) goes back
    // to the caller's restore rule, claimed or not.
    if (within(relative, guards)) {
      guarded.push(relative);
      continue;
    }
    let allowedPath = within(relative, allowed);
    if (!allowedPath && admissible(relative)) {
      admitted.push(relative);
      allowedPath = true;
    }
    // A declared out-of-scope fix is an allowed change, never in an audit report, and in a test or fixture only for RED.
    if (!allowedPath && declaredSet.has(relative) && !AUDIT_REPORT.test(relative) && (testFixes || !isTestLike(relative))) {
      fixed.push(relative);
      allowedPath = true;
    }
    if (reported && !claimedSet.has(relative)) {
      // The caller adopts an unreported change inside the write surface as the worker's.
      if (adopt && allowedPath) adopted.push(relative);
      else unreported.push(relative);
    }
    if (allowedPath) inScope.push(relative);
    else if (claimedSet.has(relative)) outOfScope.push(relative);
    // No claim and no eligible path: the change cannot be attributed to this
    // intervention, so the run stops instead of ordering an undo of it.
    else unknown.push(relative);
  }
  for (const relative of claimed) if (!deltaSet.has(relative)) unverified.push(relative);

  let verdict = 'clean';
  if (unknown.length > 0) verdict = 'unknown';
  else if (outOfScope.length > 0 || unreported.length > 0 || unverified.length > 0 || guarded.length > 0) verdict = 'mismatch';

  if (run.mode === 'build') {
    if (admitted.length > 0 && pathsFile) {
      const text = fs.readFileSync(pathsFile, 'utf8');
      fs.appendFileSync(pathsFile, `${text === '' || text.endsWith('\n') ? '' : '\n'}${admitted.join('\n')}\n`);
    }
    // The content each attributed path holds now, so a restore or commit can tell a later edit apart.
    const attributed = unique([...inScope, ...guarded, ...outOfScope]);
    const observedNow = workingIdentity(root, attributed);
    const preserved = { ...snap.preserved };
    for (const relative of admitted) if (!Object.hasOwn(preserved, relative)) preserved[relative] = { content: null, index: null };
    const observed = { ...snap.observed };
    for (const relative of attributed) observed[relative] = observedNow.get(relative) ?? null;
    writeJson(path.join(run.dir, SNAPSHOT_FILE), { ...snap, preserved, observed });
    // A declared fix of a change artifact is not bound: the coordinator still edits that file before the step commit.
    recordAccepted(run, inScope.filter((relative) => !(fixed.includes(relative) && CHANGE_ARTIFACT.test(relative))));
  }

  return {
    action: 'scope',
    verdict,
    snapshot: token,
    attribution: reported ? 'reported' : 'absent',
    changed: delta,
    claimed,
    in_scope: inScope,
    out_of_scope: outOfScope,
    protected: protectedPaths,
    unknown,
    unreported,
    unverified,
    adopted,
    guarded,
    admitted,
    fixed,
  };
}

/**
 * The temporary commits this run owns: each one recorded, with the recorded
 * parent, message, tree and exact paths matching the commit. Nothing is adopted
 * by message or by position, so a commit made before this tool existed stays
 * unproven.
 */
function ownedCheckpoints(run, allowed = null) {
  const { record } = readCheckpoints(run);
  if (record.base !== run.base) throw new Refusal('base-mismatch', { base: run.base, recorded: record.base });
  const root = run.worktree;
  let parent = run.base;
  const owned = [];
  for (const entry of record.checkpoints) {
    const commit = entry && entry.commit;
    if (!SHA_RE.test(String(commit || ''))) throw new Refusal('provenance', { commit: commit || '(missing)' });
    if (entry.parent !== parent) throw new Refusal('provenance', { commit, detail: 'recorded parent is not the previous checkpoint' });
    const type = git(['cat-file', '-t', commit], root);
    if (type.status !== 0 || type.stdout.trim() !== 'commit') throw new Refusal('provenance', { commit, detail: 'not a commit' });
    const subject = gitOutput(['log', '-1', '--format=%s', commit], root, 'git log').trim();
    if (subject !== entry.message) throw new Refusal('provenance', { commit, detail: 'commit message changed' });
    const actualParent = git(['rev-parse', '--verify', `${commit}^`], root);
    if (actualParent.status !== 0 || actualParent.stdout.trim() !== parent) {
      throw new Refusal('provenance', { commit, detail: 'git parent is not the recorded parent' });
    }
    const tree = treeOf(root, commit);
    if (entry.tree && entry.tree !== tree) throw new Refusal('provenance', { commit, detail: 'commit tree changed' });
    const actual = treeDelta(root, treeOf(root, parent), tree);
    const recorded = unique(Array.isArray(entry.paths) ? entry.paths : []).sort();
    if (actual.join('\n') !== recorded.join('\n')) {
      throw new Refusal('provenance', { commit, detail: 'commit paths differ from the recorded paths', actual, recorded });
    }
    if (allowed) {
      const outside = recorded.filter((relative) => !within(relative, allowed));
      if (outside.length > 0) {
        throw new Refusal('provenance', { commit, detail: 'a recorded checkpoint path is not eligible now', path: outside });
      }
    }
    if (git(['merge-base', '--is-ancestor', commit, 'HEAD'], root).status !== 0) {
      throw new Refusal('provenance', { commit, detail: 'commit is not an ancestor of HEAD' });
    }
    owned.push(entry);
    parent = commit;
  }
  return owned;
}

function readFinal(run) {
  return readJson(path.join(run.dir, FINAL_FILE), 'final record');
}

function finishEmptyConsolidation(run, pendingFile, record) {
  const { worktree: root, base } = run;
  const synced = restoreIndex(root, record.index_paths, base, record.index_before);
  if (!synced) return { action: 'finalize', verdict: 'uncertain', reason: 'index-sync', base, commit: null };
  writeJson(path.join(run.dir, CHECKPOINTS_FILE), { version: 1, base, checkpoints: [] });
  retireLedger(run);
  writeJson(path.join(run.dir, FINAL_FILE), { ...record, verdict: 'empty' });
  removeFile(pendingFile);
  return { action: 'finalize', verdict: 'empty', base, paths: [], squashed: record.squashed, reason: 'nothing to commit' };
}

/** The final local commit: direct with no temporary commit, consolidated with proven ones. */
function finalize({ run, planPaths, tests, message, token }) {
  const { record } = readBaseline(run);
  const root = run.worktree;
  const build = run.mode === 'build';
  const plan = planPaths.length > 0 ? planPaths : record.plan_paths || [];
  const given = unique([...plan, ...tests]);
  const finalFile = path.join(run.dir, FINAL_FILE);
  const checkpointsFile = path.join(run.dir, CHECKPOINTS_FILE);
  const pending = readPending(run);

  // Build mode keeps the committed content of its temporary commits, as a soft
  // reset would, and applies the working-tree content of the given paths only.
  const ownedPaths = build ? unique((readCheckpoints(run).record.checkpoints || []).flatMap((entry) => (entry && entry.paths) || [])) : [];
  const learnings = learningsCandidates(root);
  const allowed = unique([...given, ...ownedPaths, ...learnings]);
  const staged = stageableFiles(root, build ? unique([...given, ...learnings]) : allowed, record, learnings);
  const parentTree = treeOf(root, run.base);
  const head = headOf(root);

  // A recorded final commit still in place, over the same tree, is the answer to a repeated call.
  // The learnings file is held at its recorded content, so a later edit of it does not move the tree.
  const recorded = readFinal(run);
  if (recorded && recorded.commit && head === recorded.commit) {
    const pins = [{ path: LEARNINGS_FILE, entry: committedEntry(root, recorded.commit, LEARNINGS_FILE) }];
    const eligible = staged.files.filter((relative) => !learnings.includes(relative));
    const recordedTree = build
      ? withPrivateIndex(run, recorded.commit, eligible, ({ tree }) => tree, pins)
      : withPrivateIndex(run, run.base, unique([...eligible, ...(recorded.paths || []).filter((relative) => relative !== LEARNINGS_FILE)]), ({ tree }) => tree, pins);
    if (recordedTree !== recorded.tree) {
      throw new Refusal('head-moved', { head, recorded: recorded.commit, base: run.base, detail: 'the recorded final commit is in place and the eligible tree moved since' });
    }
    let synced = recorded.index_synced === true;
    if (!synced) {
      synced = restoreIndex(root, recorded.index_paths || recorded.paths || [], recorded.commit, recorded.index_before);
      if (synced) writeJson(finalFile, { ...recorded, index_synced: true });
    }
    if (!synced) {
      return { action: 'finalize', verdict: 'uncertain', reason: 'index-sync', commit: recorded.commit, paths: recorded.paths || [], base: run.base };
    }
    removeFile(pending.file);
    return {
      action: 'finalize',
      verdict: 'existing',
      base: run.base,
      skipped: staged.skipped,
      staged_outside: stagedDiff(root).filter((relative) => !within(relative, allowed)).sort(),
      paths: recorded.paths || [],
      commit: recorded.commit,
      parent: recorded.parent,
      squashed: recorded.squashed || [],
      message: recorded.message,
    };
  }

  if (pending.record?.action === 'finalize-empty' && pending.record.base === run.base && head === run.base) {
    return finishEmptyConsolidation(run, pending.file, pending.record);
  }

  // The interrupted previous call already moved HEAD: complete its result instead of committing again.
  if (pending.record && pending.record.action === 'finalize') {
    const adopted = pendingHead(run, pending.record);
    if (adopted) {
      const commitTreeSha = treeOf(root, adopted);
      const result = {
        version: 1,
        action: 'finalize',
        base: run.base,
        parent: pending.record.parent,
        tree: commitTreeSha,
        message: pending.record.message,
        paths: treeDelta(root, treeOf(root, pending.record.parent), commitTreeSha),
        index_paths: pending.record.index_paths || pending.record.paths,
        squashed: Array.isArray(pending.record.squashed) ? pending.record.squashed : [],
        commit: adopted,
        index_synced: false,
        index_before: pending.record.index_before,
      };
      writeJson(finalFile, result);
      writeJson(checkpointsFile, { version: 1, base: run.base, checkpoints: [] });
      retireLedger(run);
      const synced = restoreIndex(root, result.index_paths, adopted, result.index_before);
      if (synced) writeJson(finalFile, { ...result, index_synced: true });
      if (synced) removeFile(pending.file);
      if (!synced) {
        return { action: 'finalize', verdict: 'uncertain', recovered: true, reason: 'index-sync', commit: adopted, paths: result.paths, base: run.base };
      }
      return {
        action: 'finalize',
        verdict: 'committed',
        recovered: true,
        base: run.base,
        skipped: staged.skipped,
        staged_outside: [],
        paths: result.paths,
        commit: adopted,
        parent: result.parent,
        squashed: result.squashed,
        index_synced: true,
      };
    }
    removeFile(pending.file);
  }

  const owned = ownedCheckpoints(run, build ? null : allowed);
  const last = owned.length > 0 ? owned[owned.length - 1].commit : run.base;
  if (head !== last) {
    throw new Refusal('head-moved', { base: run.base, head, expected: last, unproven: commitsBetween(root, last, head) });
  }
  const ref = currentRef(root);
  const verified = token ? readSnapshot(run, token) : null;
  if (verified) assertVerifiedSnapshot(run, verified);

  if (build) assertAccepted(run, staged.files.filter((relative) => !learnings.includes(relative)));
  const inspected = inspectCandidates(root, staged.files, record);
  if (inspected.conflicts.length > 0) {
    throw new Refusal('staged-conflict', {
      staged_conflict: inspected.conflicts,
      detail: 'staged content differs from both HEAD and the working tree; committing would drop it',
    });
  }

  return withPrivateIndex(run, build ? last : run.base, staged.files, ({ env, tree }) => {
    if (verified && verified.candidate && verified.candidate !== tree) {
      throw new Refusal('candidate-mismatch', { candidate: verified.candidate, tree, detail: 'the tree to commit is not the candidate the verification ran on' });
    }
    const paths = treeDelta(root, parentTree, tree);
    const body = {
      action: 'finalize',
      base: run.base,
      skipped: staged.skipped,
      staged_outside: stagedDiff(root).filter((relative) => !within(relative, allowed)).sort(),
      staged_since_baseline: inspected.staged_since_baseline,
      squashed: owned.map((entry) => entry.commit),
      parent: run.base,
    };

    if (paths.length === 0) {
      if (owned.length === 0) return { ...body, paths: [], verdict: 'empty', reason: 'nothing to commit' };
      const indexPaths = unique(owned.flatMap(entry => entry.paths));
      const conflicts = inspectCandidates(root, indexPaths, record).conflicts;
      if (conflicts.length > 0) throw new Refusal('staged-conflict', { staged_conflict: conflicts });
      const result = {
        version: 1, action: 'finalize-empty', base: run.base, squashed: body.squashed,
        index_paths: indexPaths, index_before: indexSnapshot(root, indexPaths),
      };
      if (verified) assertVerifiedSnapshot(run, verified);
      writeJson(pending.file, result);
      moveHead(root, ref, run.base, last);
      return { ...body, ...finishEmptyConsolidation(run, pending.file, result) };
    }

    const indexPaths = unique([...paths, ...owned.flatMap(entry => entry.paths)]);
    const priorIndex = indexSnapshot(root, indexPaths);
    const commit = prepareCommit(run, run.base, { env, tree }, message);
    if (verified) assertVerifiedSnapshot(run, verified);
    const result = {
      version: 1,
      action: 'finalize',
      base: run.base,
      parent: run.base,
      tree,
      message,
      paths,
      index_paths: indexPaths,
      index_before: priorIndex,
      squashed: body.squashed,
      commit,
      index_synced: false,
    };
    writeJson(pending.file, result);
    moveHead(root, ref, commit, last);
    writeJson(finalFile, result);
    writeJson(checkpointsFile, { version: 1, base: run.base, checkpoints: [] });
    retireLedger(run);
    const synced = restoreIndex(root, indexPaths, commit, priorIndex);
    if (synced) writeJson(finalFile, { ...result, index_synced: true });
    if (synced) removeFile(pending.file);
    if (!synced) {
      return { ...body, paths, verdict: 'uncertain', reason: 'index-sync', commit };
    }
    return { ...body, paths, verdict: 'committed', commit, index_synced: true };
  });
}

// Example directories under the harness SAI temp roots of the help.
const PLAN_RUN = path.posix.join('/', 'tmp', 'opencode', 'sai', 'plan-demo-AbC123');
const BUILD_DIR = path.posix.join('/', 'tmp', 'claude', 'sai', 'build-demo-Q1w2E3');
const IMPLEMENT_RUN = path.posix.join('/', 'tmp', 'claude', 'sai', 'implement-demo-R4t5Y6');
const BASE_EXAMPLE = '0123456789abcdef0123456789abcdef01234567';

/** The content rule of a --paths-file, shared by the general note and by every subcommand that takes the file. */
const PATH_FILE_RULE = 'Path files such as --paths-file hold one repository-relative path per line; blank lines are skipped. A directory stands for everything beneath it, except in restore and in --changes-file, which take file paths only.';

const USAGE = {
  notes: [
    'Sub-commands: baseline records the run\'s protected paths once; checkpoint makes one temporary commit (Plan\'s T1, an Implement step commit, a Build stage or decision-record commit); snapshot and scope bound one worker intervention (plan RED, fix RED, GREEN, expert, or review patch); restore brings preserved paths back to their content before an intervention (build mode); finalize makes the one final local commit.',
    'Verdicts (closed vocabulary), each with its exit code and the caller\'s action:',
    '  recorded   0  continue: the baseline or snapshot is recorded.',
    '  restored   0  continue: the named paths hold their preserved content again (restored, or already unchanged).',
    '  existing   0  continue: the baseline or the final commit was already recorded and is still in place; nothing was rewritten.',
    '  committed  0  continue: a local commit was made, or completed after an interruption; the payload names it.',
    '  empty      0  continue: nothing eligible to commit, and no empty commit was made.',
    '  clean      0  continue: the intervention left no out-of-scope, unreported, unverified or guarded change.',
    '  n/a        0  continue: no Git operation was possible (no repository, or git missing).',
    '  mismatch   1  route the claimed out_of_scope paths back to the worker to undo by editing, and give guarded paths to the caller\'s restore rule; unreported and unverified paths mean the report and the tree disagree, so resolve them with the worker before accepting the delta.',
    '  unknown    1  commit nothing of the unknown paths and undo nothing: a changed path belongs to no claim and no eligible path. Plan stops, Implement escalates it as force majeure, Build\'s stages name it in the closing report and go on.',
    '  uncertain  1  stop: a commit exists but a later step did not finish; check what the payload names and never repeat the commit.',
    '  refused    1  stop: a safety check failed and the repository was left as it was; the reason names it. unaccepted-content: a path changed after scope accepted it; commit none of it and treat the change as an obstacle of the step or stage. candidate-mismatch: the working tree is not the tree finalize would commit; name the changed paths and stop. restore-uncertain: nothing was restored because a path was not preserved, not attributed, changed since its scope, or its index entry moved; stop without overwriting.',
    'Exit codes: 0 = recorded, restored, existing, committed, empty, clean or n/a; 1 = mismatch, unknown, uncertain or refused; 2 = usage or IO error.',
    'Plan passes --run-dir, which holds base.txt and worktree.txt written when Plan opened the run. Implement and Build pass --build-dir, the run\'s build directory: baseline --base records the chain base once and the protected paths of baseline-dirty.txt, and every later call reads them. Directories are absolute.',
    PATH_FILE_RULE,
    'Paths are literal. Ordinary Git commits run hooks with the private index and a private detached HEAD. Only a verified candidate moves the original ref by compare-and-swap. Sync touches eligible index entries only and refuses an unexpected staged change. A recorded commit is never made twice. No sub-command pushes.',
  ],
  subcommands: {
    baseline: {
      usage: [
        `${SP} baseline --run-dir <dir> --paths-file <file> [--plan-path <path>]... [--json] [--cwd <dir>]`,
        `${SP} baseline --build-dir <dir> --base <commit> [--dirty-baseline <file>]... [--adopt-head] [--json] [--cwd <dir>]`,
      ],
      notes: [
        PATH_FILE_RULE,
        'Plan: --paths-file and --plan-path name the plan paths of the run, which a later checkpoint, scope or finalize call uses when it names none. Naming a path here does not protect it; the next notes say what is protected.',
        'Plan: records the status and content of every dirty path once per run and reports recorded; a second call reports existing and writes nothing.',
        'Plan: every path already dirty before the run, and every ignored path, becomes protected: no commit of the run may stage it, even when it becomes a candidate later in the run. The one exception, in every mode, is the root SAI_LEARNINGS.md in finalize and snapshot --candidate (see finalize --help).',
        'Plan: reads a legacy baseline-dirty.txt already present in the run directory, so a recovered run keeps its protection.',
        'Implement and Build: records --base as the commit the temporary commits chain from, and protects every path of the --dirty-baseline files (default: baseline-dirty.txt of the build directory). A later call, a retried build included, reports existing with the recorded base and ignores its own --base and --adopt-head.',
        '--adopt-head (Build) records the commits from --base to HEAD as owned temporary commits when the record is new (a same-run retry whose build directory was recreated). Each commit must be the entry at its position in the run\'s commit ledger, which checkpoint keeps in the worktree\'s Git directory under the run identity of the build directory; a missing ledger, a foreign or reordered commit, or a merge is refused and nothing is rewritten.',
      ],
      examples: [
        `${SP} baseline --run-dir ${PLAN_RUN} --paths-file ${PLAN_RUN}/plan-paths.txt --json --cwd /path/to/project`,
        `${SP} baseline --build-dir ${BUILD_DIR} --base ${BASE_EXAMPLE} --dirty-baseline ${IMPLEMENT_RUN}/baseline-dirty.txt --json --cwd /path/to/project`,
      ],
      flags: {
        '--run-dir': true, '--build-dir': true, '--base': { pattern: SHA_RE, expect: 'a full commit id' }, '--dirty-baseline': true,
        '--adopt-head': false, '--paths-file': true, '--plan-path': true, '--json': false, '--cwd': true,
      },
    },
    checkpoint: {
      usage: [
        `${SP} checkpoint --run-dir <dir> [--paths-file <file>] [--plan-path <path>]... [--tests-file <file>] [--test <path>]... [--message <text>] [--json] [--cwd <dir>]`,
        `${SP} checkpoint --build-dir <dir> --paths-file <file> --message <text> [--json] [--cwd <dir>]`,
      ],
      notes: [
        PATH_FILE_RULE,
        'Stages the eligible candidate paths (--paths-file, --plan-path, --test, --tests-file), skipping protected and ignored paths, in a private index on top of the last temporary commit this run owns, and commits them when anything differs from it. Build mode refuses with unaccepted-content a path whose content changed after a scope call accepted it; a path no scope accepted is the caller\'s own edit.',
        'Committed reports the temporary commit; empty makes no commit and reports the current one as the checkpoint. Each call chains one more commit, so Implement makes one per step (and a follow-up of the same step) and Build one per stage or decision-record set.',
        'Refuses with head-moved when HEAD is not the last temporary commit this run owns, and with staged-conflict when a candidate holds staged content the commit would drop. Over proven temporary commits inherited from an interrupted run of the same change, it adds the new commit on top of the last one.',
        'Plan: the message defaults to docs(plan): temporary commit of the plan; omit this call when no expert participates. Implement and Build: --message is the caller\'s Conventional Commits message and --paths-file is required.',
      ],
      examples: [
        `${SP} checkpoint --run-dir ${PLAN_RUN} --paths-file ${PLAN_RUN}/plan-paths.txt --tests-file ${PLAN_RUN}/plan-tests.txt --json --cwd /path/to/project`,
        `${SP} checkpoint --build-dir ${BUILD_DIR} --paths-file ${IMPLEMENT_RUN}/step-paths.txt --message "feat(cart): add the discount rule" --json --cwd /path/to/project`,
        `${SP} checkpoint --build-dir ${BUILD_DIR} --paths-file ${BUILD_DIR}/stage-paths.txt --message "chore(build): temporary commit of expert stage" --json --cwd /path/to/project`,
      ],
      flags: {
        '--run-dir': true, '--build-dir': true, '--base': { pattern: SHA_RE, expect: 'a full commit id' },
        '--paths-file': true, '--plan-path': true, '--tests-file': true, '--test': true, '--message': true, '--json': false, '--cwd': true,
      },
    },
    snapshot: {
      usage: [
        `${SP} snapshot --run-dir <dir> [--json] [--cwd <dir>]`,
        `${SP} snapshot --build-dir <dir> [--preserve-file <file>] [--keep-preserved] [--candidate [--paths-file <file>]] [--json] [--cwd <dir>]`,
      ],
      notes: [
        PATH_FILE_RULE,
        'Records the status, content and index state of the working tree before one worker intervention and reports its snapshot token; the record holds the last snapshot only. Equal tokens mean equal HEAD, index, status and dirty-path contents.',
        'Call it before every intervention, then pass the token to scope after it.',
        '--json reports modified_count and preserved_count, the number of paths each list holds, instead of the lists; the lists stay in the snapshot record on disk.',
        '--preserve-file (build mode) stores the current content and index entry of each listed path, so restore can bring it back; --keep-preserved keeps the entries of the previous snapshot, the earliest content winning, for a stage of several passes.',
        '--candidate (build mode) builds the tree finalize would commit (the last owned temporary commit plus the --paths-file paths) and refuses with candidate-mismatch when a tracked or candidate path outside the dirty baseline differs from it in the working tree (an untracked file the commit never holds does not count), and the root SAI_LEARNINGS.md is part of that candidate with its pending change, so its edit never causes the mismatch; take it right before the verification run, and pass its token to finalize.',
      ],
      examples: [
        `${SP} snapshot --run-dir ${PLAN_RUN} --json --cwd /path/to/project`,
        `${SP} snapshot --build-dir ${BUILD_DIR} --preserve-file ${IMPLEMENT_RUN}/step-tests.txt --json --cwd /path/to/project`,
        `${SP} snapshot --build-dir ${BUILD_DIR} --preserve-file ${BUILD_DIR}/product.txt --keep-preserved --json --cwd /path/to/project`,
        `${SP} snapshot --build-dir ${BUILD_DIR} --candidate --paths-file ${BUILD_DIR}/correction-paths.txt --json --cwd /path/to/project`,
      ],
      flags: {
        '--run-dir': true, '--build-dir': true, '--preserve-file': true, '--keep-preserved': false, '--candidate': false,
        '--paths-file': true, '--json': false, '--cwd': true,
      },
    },
    restore: {
      usage: [
        `${SP} restore --build-dir <dir> --snapshot <token> --paths-file <file> [--json] [--cwd <dir>]`,
      ],
      notes: [
        PATH_FILE_RULE,
        'Writes back the preserved content of each listed path (deleting a path that did not exist), so a guarded test or fixture GREEN changed, or a failed stage\'s attributed product edits, return to their state before the intervention. The index and every other path stay untouched.',
        'Refuses the whole call with restore-uncertain, writing nothing, when a path was not preserved by the snapshot, is not a regular file, lies beyond a link out of the worktree, is a dirty-baseline path, was not attributed by a scope call on that snapshot, changed after that scope, or has an index entry that moved since the snapshot. A path that already holds its preserved bytes is left as it is, so a repeated call completes an interrupted one.',
      ],
      examples: [
        `${SP} restore --build-dir ${BUILD_DIR} --snapshot 0f1e2d3c4b5a6978 --paths-file ${IMPLEMENT_RUN}/restore-paths.txt --json --cwd /path/to/project`,
      ],
      flags: {
        '--build-dir': true, '--snapshot': { pattern: TOKEN_RE, expect: 'a 16-hex snapshot token' }, '--paths-file': true, '--json': false, '--cwd': true,
      },
      required: ['--build-dir', '--snapshot', '--paths-file'],
    },
    scope: {
      usage: [
        `${SP} scope --run-dir <dir> --snapshot <token> [--paths-file <file>] [--plan-path <path>]... [--tests-file <file>] [--test <path>]... [--changes-file <file>] [--changes-report <report> --report-command <command>] [--test-fixes] [--changed-file <path>]... [--json] [--cwd <dir>]`,
        `${SP} scope --build-dir <dir> --snapshot <token> --paths-file <file> [--changes-file <file>] [--changes-report <report> --report-command <command>] [--test-fixes] [--changed-file <path>]... [--adopt-unreported] [--admit-new] [--guards-file <file>] [--guard <path>]... [--json] [--cwd <dir>]`,
      ],
      notes: [
        PATH_FILE_RULE,
        'After one worker intervention, compares the tree with the snapshot and classifies the turn delta: in_scope, out_of_scope, protected, unknown, unreported, unverified, adopted, guarded, admitted and fixed.',
        'The allowed paths are the worker\'s write surface: --paths-file and --plan-path, plus every --test and --tests-file path, so a plan RED call lists the paths its brief let it write.',
        'A claim comes from the worker report with --changes-report (the report path, validated with --report-command, its terminal changed_files read directly) or with --changes-file or --changed-file; a named claim file or report that cannot be read or validated is an error, and an empty claim file or an empty changed_files list states that the worker reported no change. A --changes-report also declares its out_of_scope_fixes: a declared path outside the write surface is in scope and listed in fixed, unless it is an audit report, or a test or fixture without --test-fixes. Pass the fixed paths to checkpoint and finalize like any other path of the run.',
        '--test-fixes also accepts a declared fix of a test or fixture: pass it for a RED worker only.',
        'out_of_scope paths are claimed and belong to no eligible path: route them back to the worker to undo by editing, none by a Git restore.',
        'unknown paths belong to no claim and no eligible path: undo nothing and commit nothing of them, because a concurrent change is not the worker\'s to revert.',
        'protected paths were dirty before the run: they are never attributed to the worker and never staged, even inside an allowed path.',
        '--adopt-unreported (Implement and Build) lists an unreported change inside the allowed paths in adopted instead of unreported: the caller takes it as the worker\'s and notes it.',
        '--guard and --guards-file name paths the worker must not change (Implement\'s tests, fixtures and stubs for GREEN): a changed guarded path, claimed or not, is listed in guarded for the caller\'s restore rule.',
        '--admit-new (Build\'s expert stage) admits a claimed file that did not exist at the snapshot, is not ignored, and lies in a non-root directory that already holds an allowed path: it is in_scope, listed in admitted, and appended to the --paths-file.',
        'Build mode records the content of every in_scope path as accepted (checkpoint and finalize refuse it after a later change), except a fixed path under openspec/changes/, which the caller also edits, and the content of every attributed path as observed (restore refuses it after a later change).',
      ],
      examples: [
        `${SP} scope --run-dir ${PLAN_RUN} --snapshot 0f1e2d3c4b5a6978 --paths-file ${PLAN_RUN}/plan-paths.txt --tests-file ${PLAN_RUN}/plan-tests.txt --changes-file ${PLAN_RUN}/expert-changed.txt --json --cwd /path/to/project`,
        `${SP} scope --build-dir ${BUILD_DIR} --snapshot 0f1e2d3c4b5a6978 --paths-file ${IMPLEMENT_RUN}/green-surface.txt --changes-file ${IMPLEMENT_RUN}/green-changed.txt --adopt-unreported --guards-file ${IMPLEMENT_RUN}/step-tests.txt --json --cwd /path/to/project`,
        `${SP} scope --build-dir ${BUILD_DIR} --snapshot 0f1e2d3c4b5a6978 --paths-file ${BUILD_DIR}/product.txt --changes-file ${BUILD_DIR}/expert-changed.txt --adopt-unreported --admit-new --json --cwd /path/to/project`,
      ],
      flags: {
        '--run-dir': true,
        '--build-dir': true,
        '--base': { pattern: SHA_RE, expect: 'a full commit id' },
        '--snapshot': { pattern: TOKEN_RE, expect: 'a 16-hex snapshot token' },
        '--paths-file': true,
        '--plan-path': true,
        '--tests-file': true,
        '--test': true,
        '--changes-file': true,
        '--changes-report': true,
        '--report-command': true,
        '--changed-file': true,
        '--test-fixes': false,
        '--adopt-unreported': false,
        '--admit-new': false,
        '--guards-file': true,
        '--guard': true,
        '--json': false,
        '--cwd': true,
      },
      required: ['--snapshot'],
    },
    finalize: {
      usage: [
        `${SP} finalize --run-dir <dir> --message <text> [--snapshot <token>] [--paths-file <file>] [--plan-path <path>]... [--tests-file <file>] [--test <path>]... [--json] [--cwd <dir>]`,
        `${SP} finalize --build-dir <dir> --message <text> [--base <commit>] [--snapshot <token>] [--paths-file <file>] [--json] [--cwd <dir>]`,
      ],
      notes: [
        PATH_FILE_RULE,
        'Use --snapshot with the token taken before final verification to refuse any later tree or index change; in build mode take it with --candidate, so finalize refuses a tree other than the verified candidate.',
        'Plan: include checkpoint paths and any approved new tests. With proven temporary commits it consolidates them onto the recorded base; with none it commits directly.',
        'Implement and Build: squashes every proven temporary commit of the build directory onto the recorded base, keeping their committed content, and adds the working-tree content of the --paths-file paths (the correction paths left uncommitted). --base, when given, must equal the recorded base.',
        'Refuses with head-moved, provenance, staged-conflict or base-mismatch when a safety check fails, leaving the repository as it was. Unrelated staged work stays staged.',
        'The root SAI_LEARNINGS.md joins the commit with its pending change (an edit, a creation or a deletion) even when the dirty baseline protects it, in Plan and Build alike; a learning travels with the change that proved it. Every other protected path stays out. A SAI_LEARNINGS.md the project ignores stays out too, and an edit made after the final commit waits for the next run: a repeated call still reports existing.',
        'Makes no empty commit. If the eligible final tree equals the base, any proven owned temporary chain is retired without a new commit.',
        'Reports existing when the recorded final commit is still in place over the same tree, and uncertain when a commit exists but its index synchronization did not finish; a repeated call answers from the recorded result.',
      ],
      examples: [
        `${SP} finalize --run-dir ${PLAN_RUN} --message "docs(plan): add the plan for demo" --paths-file ${PLAN_RUN}/plan-paths.txt --tests-file ${PLAN_RUN}/plan-tests.txt --json --cwd /path/to/project`,
        `${SP} finalize --build-dir ${BUILD_DIR} --message "feat(cart): add discount rules" --base ${BASE_EXAMPLE} --snapshot 0f1e2d3c4b5a6978 --paths-file ${BUILD_DIR}/correction-paths.txt --json --cwd /path/to/project`,
      ],
      flags: {
        '--run-dir': true,
        '--build-dir': true,
        '--base': { pattern: SHA_RE, expect: 'a full commit id' },
        '--message': true,
        '--snapshot': true,
        '--paths-file': true,
        '--plan-path': true,
        '--tests-file': true,
        '--test': true,
        '--json': false,
        '--cwd': true,
      },
      required: ['--message'],
    },
  },
};

const REPEATABLE = ['--plan-path', '--test', '--changed-file', '--guard', '--dirty-baseline'];

/** The parsed options of a call that the guard accepted, repeatable flags kept. */
function parseArgs(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('-') || token === '-') continue;
    const equals = token.startsWith('--') ? token.indexOf('=') : -1;
    const key = equals > 0 ? token.slice(0, equals) : token;
    let value = true;
    if (equals > 0) value = token.slice(equals + 1);
    else {
      const declaresValue = USAGE.subcommands[commandOf(argv)]?.flags?.[key];
      const takesValue = declaresValue === true || (declaresValue && typeof declaresValue === 'object' && declaresValue.value !== false);
      if (takesValue) {
        value = argv[i + 1];
        i += 1;
      }
    }
    if (REPEATABLE.includes(key)) {
      const name = key.replace(/^-+/, '');
      options[name] = options[name] || [];
      options[name].push(value);
    } else {
      options[key.replace(/^-+/, '')] = value;
    }
  }
  return { subcommand: commandOf(argv), options };
}

/** The subcommand token of a call. */
function commandOf(argv) {
  const valueFlags = new Set();
  for (const entry of Object.values(USAGE.subcommands)) {
    for (const [flag, raw] of Object.entries(entry.flags)) {
      if (raw === true || (raw && typeof raw === 'object' && raw.value !== false)) valueFlags.add(flag);
    }
  }
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('-') && token.length > 1) {
      if (!token.includes('=') && valueFlags.has(token)) i += 1;
      continue;
    }
    return token;
  }
  return null;
}

function renderText(payload) {
  if (payload.verdict === 'n/a') return `n/a (${payload.reason}): no Git operation possible.`;
  const skipped = payload.skipped
    ? Object.entries(payload.skipped).filter(([, list]) => list.length > 0).map(([name, list]) => `${name} ${list.join(' ')}`)
    : [];
  switch (payload.action) {
    case 'baseline':
      return [
        `${payload.verdict}: ${payload.plan_paths.length} plan path(s), ${payload.protected.length} protected, ${payload.ignored.length} ignored.`,
        `baseline ${payload.baseline}`,
        ...payload.protected.map((name) => `protected ${name}`),
        ...payload.ignored.map((name) => `ignored ${name}`),
      ].join('\n');
    case 'checkpoint':
      if (payload.verdict === 'committed') {
        const recovered = payload.recovered ? ' (completed after an interruption)' : '';
        return `committed: checkpoint ${payload.checkpoint} on ${payload.parent}${recovered}.`;
      }
      return [`empty: ${payload.reason}; checkpoint is ${payload.checkpoint}.`, ...skipped].join('\n');
    case 'snapshot':
      return `recorded: snapshot ${payload.snapshot} over ${payload.modified.length} modified path(s)${payload.candidate ? `, candidate ${payload.candidate}` : ''}.`;
    case 'restore':
      return [`restored: ${payload.restored.length} path(s).`, ...payload.restored.map((name) => `restored ${name}`)].join('\n');
    case 'scope': {
      const lines = [
        `${payload.verdict}: ${payload.in_scope.length} in scope, ${payload.out_of_scope.length} out of scope, ${payload.unknown.length} unknown, ${payload.protected.length} protected.`,
      ];
      for (const name of payload.out_of_scope) lines.push(`out-of-scope ${name}`);
      for (const name of payload.unknown) lines.push(`unknown ${name}`);
      for (const name of payload.protected) lines.push(`protected ${name}`);
      for (const name of payload.unreported) lines.push(`unreported ${name}`);
      for (const name of payload.unverified) lines.push(`unverified ${name}`);
      for (const name of payload.adopted) lines.push(`adopted ${name}`);
      for (const name of payload.guarded) lines.push(`guarded ${name}`);
      for (const name of payload.admitted || []) lines.push(`admitted ${name}`);
      if (payload.attribution === 'absent') lines.push('attribution absent: no worker claim was checked.');
      return lines.join('\n');
    }
    case 'finalize': {
      if (payload.verdict === 'committed') {
        const squash = payload.squashed.length > 0 ? ` consolidation of ${payload.squashed.length} temporary commit(s)` : ' direct commit';
        const recovered = payload.recovered ? ' (completed after an interruption)' : '';
        return `committed: ${payload.commit}${squash}${recovered}.`;
      }
      if (payload.verdict === 'existing') return `existing: the recorded final commit ${payload.commit} is in place.`;
      if (payload.verdict === 'uncertain') {
        return `uncertain (${payload.reason}): commit ${payload.commit} exists; check git status before continuing, the commit is not repeated.`;
      }
      return [`empty: ${payload.reason}.`, ...skipped].join('\n');
    }
    default:
      return `${payload.verdict}.`;
  }
}

/**
 * The JSON reply of `snapshot`: the counts of the modified and preserved paths in place of the two lists. The lists stay in
 * the snapshot record the tool saves (`plan-git-snapshot.json`), where `restore` and `scope` read them.
 */
function snapshotCounts(payload) {
  if (!Array.isArray(payload.modified)) return payload;
  const { modified, preserved, ...rest } = payload;
  return { ...rest, modified_count: modified.length, preserved_count: preserved.length };
}

function renderRefusal(refusal) {
  const lines = [`refused (${refusal.reason}): no change was made.`];
  const details = refusal.details || {};
  for (const [name, value] of Object.entries(details)) {
    if (Array.isArray(value)) for (const item of value) lines.push(`${name} ${typeof item === 'string' ? item : JSON.stringify(item)}`);
    else if (value !== undefined && value !== null) lines.push(`${name} ${value}`);
  }
  return lines.join('\n');
}

function run(argv) {
  const guarded = usageKit.handle(USAGE, argv);
  if (guarded !== null) return guarded;
  const { subcommand, options } = parseArgs(argv);
  if (!subcommand) {
    process.stderr.write(`${usageKit.render(USAGE)}\n`);
    return 2;
  }
  const json = options.json === true;
  const write = (payload, code) => {
    const shown = json && payload.action === 'snapshot' ? snapshotCounts(payload) : payload;
    process.stdout.write(json ? `${JSON.stringify(shown, null, 2)}\n` : `${renderText(payload)}\n`);
    return code;
  };

  try {
    const { run: open, state } = context(options);
    if (!state.root) return write(nA(subcommand, state.reason), 0);
    const paths = collectPaths(options);
    const build = open.mode === 'build';
    if (build && subcommand !== 'baseline' && open.given && open.base && open.given !== open.base) {
      throw new Refusal('base-mismatch', { base: open.given, recorded: open.base });
    }
    if (!build && (options['adopt-unreported'] !== undefined || options['admit-new'] !== undefined || options.guard !== undefined || options['guards-file'] !== undefined)) {
      throw new ToolError('--adopt-unreported, --admit-new, --guard and --guards-file belong to --build-dir runs');
    }

    switch (subcommand) {
      case 'baseline': {
        const dirtyFiles = (options['dirty-baseline'] || []).map((file) => {
          if (typeof file !== 'string' || !path.isAbsolute(file)) throw new ToolError('--dirty-baseline must be an absolute path');
          return file;
        });
        if (!build && options['adopt-head'] !== undefined) throw new ToolError('--adopt-head belongs to --build-dir runs');
        return write(baseline({ run: open, planPaths: paths.planPaths, dirtyFiles, adoptHead: options['adopt-head'] === true }), 0);
      }
      case 'checkpoint': {
        if (build && (typeof options.message !== 'string' || options.message.trim() === '')) {
          throw new ToolError('checkpoint of a --build-dir run needs --message <text>');
        }
        if (build && paths.planPaths.length + paths.tests.length === 0) {
          throw new ToolError('checkpoint of a --build-dir run needs --paths-file with the paths to commit');
        }
        const message = options.message === undefined || options.message === true ? TEMPORARY_MESSAGE : options.message;
        return write(checkpoint({ run: open, planPaths: paths.planPaths, tests: paths.tests, message }), 0);
      }
      case 'snapshot': {
        const buildOnly = ['preserve-file', 'keep-preserved', 'candidate'].filter((flag) => options[flag] !== undefined);
        if (!build && buildOnly.length > 0) throw new ToolError(`--${buildOnly[0]} belongs to --build-dir runs`);
        if (options['paths-file'] !== undefined && options.candidate !== true) throw new ToolError('snapshot takes --paths-file only with --candidate');
        const preserve = options['preserve-file'] ? readLinesFile(options['preserve-file'], '--preserve-file') : [];
        return write(snapshot({
          run: open, preserve, keepPreserved: options['keep-preserved'] === true,
          candidate: options.candidate === true ? paths.planPaths : null,
        }), 0);
      }
      case 'restore': {
        if (!build) throw new ToolError('restore belongs to --build-dir runs');
        return write(restore({ run: open, token: options.snapshot, paths: paths.planPaths }), 0);
      }
      case 'scope': {
        if (build && paths.planPaths.length + paths.tests.length === 0) {
          throw new ToolError('scope of a --build-dir run needs --paths-file with the write surface');
        }
        const claims = collectClaims(options);
        const guards = [];
        if (options['guards-file']) guards.push(...readLinesFile(options['guards-file'], '--guards-file'));
        for (const value of options.guard || []) {
          const normalized = normalizePath(value);
          if (normalized !== null) guards.push(normalized);
        }
        const payload = scope({
          run: open,
          planPaths: paths.planPaths,
          tests: paths.tests,
          token: options.snapshot,
          claimed: claims.claimed,
          reported: claims.reported,
          declared: claims.declared,
          testFixes: options['test-fixes'] === true,
          guards: unique(guards),
          adopt: options['adopt-unreported'] === true,
          admitNew: options['admit-new'] === true,
          pathsFile: options['paths-file'] || null,
        });
        return write(payload, payload.verdict === 'clean' ? 0 : 1);
      }
      case 'finalize': {
        const payload = finalize({ run: open, planPaths: paths.planPaths, tests: paths.tests, message: options.message, token: options.snapshot });
        return write(payload, payload.verdict === 'committed' || payload.verdict === 'empty' || payload.verdict === 'existing' ? 0 : 1);
      }
      default:
        process.stderr.write(`unknown sub-command: ${subcommand}\n`);
        return 2;
    }
  } catch (err) {
    if (err instanceof Refusal) {
      const payload = { action: subcommand, ...err.details, verdict: 'refused', reason: err.reason };
      process.stdout.write(json ? `${JSON.stringify(payload, null, 2)}\n` : `${renderRefusal(err)}\n`);
      return 1;
    }
    process.stderr.write(`${err.message}\n`);
    return err instanceof ToolError ? err.code : 2;
  }
}

if (require.main === module) {
  process.exitCode = run(process.argv.slice(2));
}

module.exports = {
  run,
  baseline,
  checkpoint,
  snapshot,
  scope,
  restore,
  finalize,
  ownedCheckpoints,
  within,
  normalizePath,
  USAGE,
  TEMPORARY_MESSAGE,
  BASELINE_FILE,
  SNAPSHOT_FILE,
  CHECKPOINTS_FILE,
  PENDING_FILE,
  FINAL_FILE,
  ACCEPTED_FILE,
  OWNER_FILE,
  LEGACY_DIRTY_FILE,
  TOKEN_RE,
  readDirtyBaseline,
};
