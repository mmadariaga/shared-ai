#!/usr/bin/env node

'use strict';

/**
 * test-select — which tests a step must run, and the base check of the Close
 * suite of the implement segment.
 *
 * Terms.
 * - selection: the test files `codegraph affected` reports for the files a step
 *   changed, one call per file at a fixed depth of 2. The coordinator runs it
 *   together with the step's own test command.
 * - test file: a changed file that codegraph classifies as a test, that is, a
 *   file its own single-file `affected` call lists in `affectedTests`.
 * - no dependents: a single-file `affected` call that reports
 *   `totalDependentsTraversed: 0`; the graph cannot vouch for that file.
 * - full: the answer when the selection cannot be trusted; the coordinator runs
 *   the project's full unit and integration suites once and records the reason.
 * - indexed type: a file extension that appears in `codegraph files --json`. A
 *   changed file of any other type (documentation, configuration, assets) is left
 *   out of the selection; only a file of an indexed type that the listing lacks
 *   makes the selection untrustworthy.
 * - scoping idiom: the way the project's test command takes a list of test files.
 * - classification base: the revision a failing test is checked against, given to
 *   `swap` as the change base of the run (`--parent-branch`, or the default parent),
 *   or as `--base <sha>`.
 * - change base: the merge-base of HEAD with the parent branch, computed by
 *   `change-base.js`, the same computation `scenario-coverage.js` uses.
 * - dirty baseline: the uncommitted paths present before the run started, as
 *   `git status --porcelain` printed them. The run never owns them.
 *
 * Usage:
 *   node sai/tools/test-select.js select --input-file <path> [--change <name>] [--base <sha>] [--timeout-ms <n>] [--index-timeout-ms <n>] [--cwd <project-root>]
 *   node sai/tools/test-select.js swap --record <path> --dirty-baseline <path> [--parent-branch <branch> | --base <sha>] [--paths-file <path>] [--cwd <project-root>]
 *   node sai/tools/test-select.js restore --record <path> [--cwd <project-root>]
 *   node sai/tools/test-select.js command [--change <name>] [--cwd <project-root>]
 *
 * `select` reads a JSON list of the files a step changed and prints one JSON
 * object: `verdict` (`selected` or `full`), `tests` (the selected test files,
 * empty on `full`), `groups` (the same tests grouped by the workspace package
 * that holds them, `dir` among them, with the package's own `command`,
 * `scoping_idiom`, `cache_bypass`, and paths relative to `dir`; tests outside
 * every package form the root group, `dir: "."`, so a project with no workspace
 * declaration yields that one root group and behaves as before; a package that
 * resolves no command of its own carries the root group's `command` and
 * `cache_bypass` with a null idiom, so a group never yields an unrunnable line
 * unless the whole project resolved `none`; a package whose own answer is
 * `ambiguous` takes the same fallback and its group adds that answer's
 * `candidates` and `reason`), and `reason`:
 * null on `selected`, else one of `no-binary`
 * (no `codegraph` on PATH), `no-index` (no `.codegraph/` or an uninitialized
 * one), `sync-failed` (`codegraph sync` exited non-zero), `stale-index`
 * (`codegraph status --json` reports pending changes, or its `index` block shows
 * an index that an older extractor built, that is still rebuilding, or that needs
 * a reindex), `unindexed-file` (a changed file of an indexed type is not in `codegraph files --json`;
 * `files` lists them), `codegraph-error` (a call failed), `timeout` (the calls
 * exceeded `--timeout-ms`, 60000 by default), `invalid-output` (a call printed
 * JSON the tool cannot read), `no-dependents` (a changed non-test file has no
 * dependents in the graph, here or at the base; `files` lists them),
 * `deleted-file` (a deletion without `--base`; `files` lists them), or
 * `base-index-failed` (the base could not be written or indexed). `sync`,
 * `status`, and `files` each get `--timeout-ms`; the work after them (the base's
 * export, index, and calls, then the per-file calls, at most 4 at a time) shares
 * one more `--timeout-ms` deadline. It uses only the public codegraph CLI and
 * never opens `.codegraph/codegraph.db`. Paths under `openspec/` are plan
 * artifacts, not code, and are left out of the list.
 *
 * Recovery. A transient fallback (`sync-failed`, `codegraph-error`, `timeout`,
 * `invalid-output`, `unindexed-file`) is attempted once more, the whole selection
 * again with its own `--timeout-ms` deadline; the result then carries `retried:
 * true` and `first_reason`. A `stale-index` verdict is remedied by its cause,
 * only when `.codegraph/` exists: a rebuild in progress is waited out, an index
 * that needs a rebuild (an older extractor, a reindex, incomplete files, a state
 * other than complete) is rebuilt with `codegraph index`, and pending changes are
 * synced. The `index` and the wait share one budget, `--index-timeout-ms`
 * (600000 by default). The selection then runs once more, and the result carries
 * `remediation: {action, outcome}`, outcome `done` or the reason the remedy failed.
 * A remedy that does not finish leaves the selection `full`, with the first run's
 * degraded set. A selection runs at most twice: a run after a retry or a remedy
 * reports its own result. No index is ever created.
 *
 * A file the run deleted (absent from the working tree and from the codegraph
 * index) lost its place in the graph at the sync, so its tests come from the
 * graph of `--base <sha>`, the revision before the deletion: the tool writes the
 * project's files at that revision to a private directory under the SAI temp root
 * through a temporary git index (no worktree, no smudge filter, the project's
 * working tree, git index, and refs untouched), runs `codegraph init` there, asks
 * `affected` per deleted file of a type the base indexes, keeps the tests that
 * still exist, and removes the directory. A deleted file whose type is gone from
 * the current listing is still a candidate unless its type is never code
 * (documentation, configuration, images). Without `--base` a deletion is
 * `deleted-file`; a failed export or index is `base-index-failed`, and running
 * out of time is `timeout`; a deleted file the base does not hold is left out,
 * since it was created inside the run.

 * `swap` restores to the change base, in the working tree only, the files the
 * change modified or deleted, and removes the files it added, so the coordinator
 * can run a failing test against the base with the installed dependencies. It
 * saves the paths in the record file first, never touches the git index or a
 * dirty-baseline path, and refuses (`verdict: refused`, exit 1) when a changed
 * path is part of the dirty baseline or has uncommitted work. `restore` brings
 * the recorded paths back to HEAD, is idempotent, and prints `clean` when the
 * working tree already matched HEAD. `--base <sha>` names the classification base
 * directly and excludes `--parent-branch`.
 *
 * `swap --paths-file <path>` serves a run whose changes are not committed at HEAD
 * (Direct Build before its commit, `/sai-merge` with the resolution staged). The
 * file is a JSON list of the repository paths the run changed, which also tells
 * the tool which of them the dirty baseline overlaps; it requires `--base`. The
 * tool copies the current content of each path that differs from the base into a
 * private directory beside the record, puts the base version in the working tree,
 * and `restore` writes the copies back, since no commit holds them.
 *
 * `command` resolves the project's test command and its scoping idiom and prints
 * `verdict` (`found`, `none`, or `ambiguous`), `command`, `scoping_idiom` (the
 * parameterised command, a note on how to append the test files, or null when the
 * command takes no list of files), `cache_bypass` (`--force` when the command or
 * the `package.json` script it runs invokes `turbo`, `--skip-nx-cache` when it
 * invokes `nx`, and null otherwise), `source`, and, when ambiguous, `candidates`.
 * The sources, in order: the `**Test Command**` of `## Implementation Context` in
 * `openspec/changes/<name>/tasks.md` (only with `--change`), the `## Test Command`
 * of `SAI_LEARNINGS.md`, `AGENTS.md`, `README.md`, then the project markers. A
 * source at one level that names several commands, none of which is a prefix of all
 * the others, is `ambiguous`; the sentinel `None — no test runner in this project`
 * is `none`. `command` is always runnable: a source that gives a parameterised
 * form (`<TestName>`, `<test files>`, `{file}`, `$TEST`) gives it as
 * `scoping_idiom`, and `command` is the runnable command the source names beside
 * it, else that form with each placeholder argument (and the flag that takes it)
 * dropped. A `package.json` test script runs through its package manager, bun
 * included (`bun run test`); a manager the tool does not know is `ambiguous`,
 * never `none`.
 *
 * Exit codes: 0 = a verdict (`selected`, `full`, `swapped`, `restored`,
 * `clean`); 1 = `refused` or a `failed` restore; 2 = usage or I/O error (a
 * message on stderr, never a verdict).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');
const { InputFileError, extractInputFile, readInputFile } = require('./input-reader.js');
const { UsageError, git, resolveChangeBase } = require('./change-base.js');
const usageKit = require('./usage');
const { makeTempDir, removeInside, TempRootError, harnessFromInstalledPath } = require('./temp-root.js');

const DEFAULT_TIMEOUT_MS = 60000;
const DEFAULT_INDEX_TIMEOUT_MS = 600000;
const REMEDY_POLL_MS = 2000;
const AFFECTED_DEPTH = 2;
// The reasons one internal retry recovers from; the other fallbacks are final.
const TRANSIENT_REASONS = new Set(['sync-failed', 'codegraph-error', 'timeout', 'invalid-output', 'unindexed-file']);
const AFFECTED_CONCURRENCY = 4;
const RECORD_VERSION = 1;

class Fallback extends Error {
  constructor(reason, extra) {
    super(reason);
    this.reason = reason;
    this.extra = extra || {};
  }
}

const USAGE = {
  subcommands: {
    select: {
      usage: ['node sai/tools/test-select.js select --input-file <path> [--change <name>] [--base <sha>] [--timeout-ms <n>] [--index-timeout-ms <n>] [--cwd <project-root>]'],
      examples: ['node sai/tools/test-select.js select --input-file changed-files.json --cwd /path/to/project'],
      content: [{
        invocation: 'node sai/tools/test-select.js select --input-file changed-files.json --cwd /path/to/project',
        text: JSON.stringify(['src/app.js', 'test/app.test.js'], null, 2),
      }],
      flags: { '--input-file': true, '--change': true, '--base': true, '--timeout-ms': true, '--index-timeout-ms': true, '--cwd': true },
      required: ['--input-file'],
    },
    swap: {
      usage: ['node sai/tools/test-select.js swap --record <path> --dirty-baseline <path> [--parent-branch <branch> | --base <sha>] [--paths-file <path>] [--cwd <project-root>]'],
      examples: ['node sai/tools/test-select.js swap --record swap-record.json --dirty-baseline baseline-dirty.txt --parent-branch main --cwd /path/to/project'],
      flags: { '--record': true, '--dirty-baseline': true, '--parent-branch': true, '--base': true, '--paths-file': true, '--cwd': true },
      required: ['--record', '--dirty-baseline'],
    },
    restore: {
      usage: ['node sai/tools/test-select.js restore --record <path> [--cwd <project-root>]'],
      examples: ['node sai/tools/test-select.js restore --record swap-record.json --cwd /path/to/project'],
      flags: { '--record': true, '--cwd': true },
      required: ['--record'],
    },
    command: {
      usage: ['node sai/tools/test-select.js command [--change <name>] [--cwd <project-root>]'],
      notes: [
        'Resolves the project test command once. verdict: found, none (no test runner), or ambiguous (with candidates); command: the runnable command or null;',
        'scoping_idiom: how to append test files, or null when the command takes none; cache_bypass: the option that skips a runner cache (--force for turbo, --skip-nx-cache for nx) or null;',
        'build_command: the build line a degraded set runs first, or null; source: where the command came from.',
      ],
      examples: ['node sai/tools/test-select.js command --change my-change --cwd /path/to/project'],
      flags: { '--change': true, '--cwd': true },
    },
    classify: {
      usage: ['node sai/tools/test-select.js classify --input-file <path>'],
      examples: ['node sai/tools/test-select.js classify --input-file conflicted-files.json'],
      content: [{
        invocation: 'node sai/tools/test-select.js classify --input-file conflicted-files.json',
        text: JSON.stringify(['src/app.js'], null, 2),
      }],
      flags: { '--input-file': true },
      required: ['--input-file'],
    },
  },
};

// ---- select ---------------------------------------------------------------

/** The `codegraph` executable on PATH (with PATHEXT on Windows), or null. */
function findCodegraph() {
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const names = process.platform === 'win32'
    ? ['codegraph', ...(process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean).map((ext) => `codegraph${ext.toLowerCase()}`)]
    : ['codegraph'];
  for (const dir of dirs) {
    for (const name of names) {
      const file = path.join(dir, name);
      try {
        if (!fs.statSync(file).isFile()) continue;
        if (process.platform !== 'win32') fs.accessSync(file, fs.constants.X_OK);
        return file;
      } catch (error) { /* not here */ }
    }
  }
  return null;
}

// The Windows CodeGraph shim is a batch file, which only the command interpreter runs. Only fixed arguments are
// passed on the command line; the file list travels on stdin. A timeout that killed only the interpreter would leave
// CodeGraph running, so on Windows a supervisor runs the interpreter and kills its whole process tree at the timeout,
// writing TIMEOUT_MARK on its stderr.
const TIMEOUT_MARK = 'test-select:timeout';
const SUPERVISOR = `
const { spawn, spawnSync } = require('child_process');
const path = require('path');
const [timeoutMs, shell, ...args] = process.argv.slice(1);
const taskkill = path.join(process.env.SystemRoot || 'C:\\\\Windows', 'System32', 'taskkill.exe');
const child = spawn(shell, ['/d', '/s', '/c', 'codegraph', ...args], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
process.stdin.pipe(child.stdin);
child.stdin.on('error', () => {});
child.stdout.pipe(process.stdout);
const timer = setTimeout(() => {
  spawnSync(taskkill, ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore', windowsHide: true });
  process.stderr.write(${JSON.stringify(TIMEOUT_MARK)});
  process.exit(1);
}, Number(timeoutMs));
child.on('error', () => { clearTimeout(timer); process.exit(1); });
child.on('close', (code) => { clearTimeout(timer); process.exitCode = code === null ? 1 : code; });
`;

function invocation(args, timeoutMs) {
  return process.platform === 'win32'
    ? [process.execPath, ['-e', SUPERVISOR, String(timeoutMs), process.env.ComSpec || 'cmd.exe', ...args]]
    : ['codegraph', args];
}

function codegraph(args, { cwd, timeoutMs, input, failure }) {
  const windows = process.platform === 'win32';
  const [file, argv] = invocation(args, timeoutMs);
  const result = spawnSync(file, argv, {
    cwd,
    encoding: 'utf8',
    // The supervisor enforces the timeout on Windows; this one only bounds a supervisor that never ends.
    timeout: windows ? timeoutMs + 30000 : timeoutMs,
    input,
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['pipe', 'pipe', windows ? 'pipe' : 'ignore'],
  });
  if (result.error) throw new Fallback(result.error.code === 'ETIMEDOUT' ? 'timeout' : failure);
  if (windows && (result.stderr || '').includes(TIMEOUT_MARK)) throw new Fallback('timeout');
  if (result.status !== 0) throw new Fallback(failure);
  return result.stdout;
}

/** The asynchronous variant of `codegraph`: the same call, ended at `deadline` (a time in ms) instead of after a timeout. */
function codegraphAsync(args, { cwd, input, failure, deadline }) {
  return new Promise((resolve, reject) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      reject(new Fallback('timeout'));
      return;
    }
    const windows = process.platform === 'win32';
    const [file, argv] = invocation(args, remaining);
    const child = spawn(file, argv, { cwd, stdio: ['pipe', 'pipe', windows ? 'pipe' : 'ignore'], windowsHide: true });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    // The supervisor enforces the deadline on Windows; this timer only bounds a supervisor that never ends.
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      settle(reject, new Fallback('timeout'));
    }, windows ? remaining + 30000 : remaining);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    if (windows) {
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (chunk) => { stderr += chunk; });
    }
    child.stdin.on('error', () => {});
    child.on('error', () => settle(reject, new Fallback(failure)));
    child.on('close', (code) => {
      if (windows && stderr.includes(TIMEOUT_MARK)) settle(reject, new Fallback('timeout'));
      else if (code !== 0) settle(reject, new Fallback(failure));
      else settle(resolve, stdout);
    });
    child.stdin.end(input);
  });
}

function codegraphJson(args, options) {
  try {
    return JSON.parse(codegraph(args, { ...options, failure: 'codegraph-error' }));
  } catch (error) {
    if (error instanceof Fallback) throw error;
    throw new Fallback('invalid-output');
  }
}

const normalizePath = (file) => file.replace(/\\/g, '/').replace(/^\.\//, '');
const isPlanArtifact = (file) => file === 'openspec' || file.startsWith('openspec/');

/** The production payload check of the changed-file list, shared by the CLI and the help-example test. */
function parseFileList(text) {
  const files = JSON.parse(text);
  if (!Array.isArray(files) || files.some((file) => typeof file !== 'string' || !file.trim())) {
    throw new UsageError('expected a JSON list of non-empty file paths');
  }
  return [...new Set(files.map(normalizePath))].filter((file) => !isPlanArtifact(file));
}

function readFileList(inputFile) {
  if (!inputFile) throw new UsageError('select requires --input-file <path>');
  try {
    return parseFileList(readInputFile(inputFile));
  } catch (error) {
    if (error instanceof InputFileError) throw new UsageError(error.message);
    if (error instanceof SyntaxError) throw new UsageError(`${inputFile}: not valid JSON: ${error.message}`);
    throw new UsageError(`${inputFile}: ${error.message}`);
  }
}

function stringList(value, what) {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) throw new Fallback('invalid-output', { detail: what });
  return value;
}

/** The `index` signals of `codegraph status --json` that show an index the tool cannot trust; none when the block is absent. */
function staleIndex(status) {
  const index = status.index;
  if (!index || typeof index !== 'object') return false;
  return index.reindexRecommended === true
    || index.builtWithExtractionVersion !== index.currentExtractionVersion
    || index.state !== 'complete'
    || Number(index.filesNeedingReindex) > 0
    || status.rebuildInProgress === true;
}

/** What one single-file `affected` call reports: its tests and whether the graph has dependents for the file. */
function readAffected(text) {
  let affected;
  try {
    affected = JSON.parse(text);
  } catch (error) {
    throw new Fallback('invalid-output');
  }
  if (!affected || typeof affected !== 'object') throw new Fallback('invalid-output');
  const traversed = affected.totalDependentsTraversed;
  if (typeof traversed !== 'number' || !Number.isFinite(traversed)) throw new Fallback('invalid-output', { detail: 'totalDependentsTraversed' });
  return { tests: stringList(affected.affectedTests, 'affectedTests').map(normalizePath), noDependents: traversed === 0 };
}

/**
 * One `affected --depth` call per file, each file alone on stdin, at most AFFECTED_CONCURRENCY at a time, ended at
 * `deadline` (a time in ms) that the caller shares with its other work. Every call runs to its end, so the results,
 * kept in file order, do not depend on which call finishes first.
 */
async function affectedPerFile(files, { cwd, deadline }) {
  const results = new Array(files.length);
  let next = 0;
  const lane = async () => {
    while (next < files.length) {
      const i = next;
      next += 1;
      try {
        const text = await codegraphAsync(['affected', '--json', '--stdin', '--depth', String(AFFECTED_DEPTH)], {
          cwd, deadline, input: `${files[i]}\n`, failure: 'codegraph-error',
        });
        results[i] = { ...readAffected(text), file: files[i] };
      } catch (error) {
        if (!(error instanceof Fallback)) throw error;
        results[i] = { error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(AFFECTED_CONCURRENCY, files.length) }, lane));
  return results;
}

/** The lower-cased extension of a path, with its dot, or the empty string when it has none. */
const extensionOf = (file) => path.extname(file).toLowerCase();

/** Whether the working tree holds `file` (a symbolic link counts, even a dangling one). */
const present = (cwd, file) => fs.lstatSync(path.join(cwd, file), { throwIfNoEntry: false }) !== undefined;

// The types that are never code, so a deleted file of one of them never asks for the graph of the base.
const NEVER_CODE = new Set(['', '.md', '.markdown', '.mdx', '.txt', '.rst', '.adoc', '.json', '.jsonc', '.yaml', '.yml', '.toml',
  '.ini', '.cfg', '.lock', '.log', '.csv', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico', '.webp', '.pdf']);

// The export never runs a smudge filter: a Git LFS checkout would fetch objects over the network, and the graph needs
// no object content, only the pointers' paths.
const NO_SMUDGE = ['-c', 'filter.lfs.smudge=', '-c', 'filter.lfs.process=', '-c', 'filter.lfs.required=false'];

/** The time left before `deadline`, or the fallback `timeout` once it has passed. */
function remaining(deadline) {
  const left = deadline - Date.now();
  if (left <= 0) throw new Fallback('timeout');
  return left;
}

/** Run git for the base index before `deadline`; a timeout is `timeout`, any other failure `base-index-failed`. */
function baseGit(args, { cwd, env = {}, input, deadline }) {
  const result = spawnSync('git', args, {
    cwd, encoding: 'utf8', input, env: { ...process.env, ...env }, maxBuffer: 256 * 1024 * 1024, timeout: remaining(deadline),
  });
  if (result.error && result.error.code === 'ETIMEDOUT') throw new Fallback('timeout');
  if (result.error || result.status !== 0) throw new Fallback('base-index-failed');
  return result.stdout;
}

/**
 * The tests that depended on the files the run deleted, read from the graph of `base` (the revision before the
 * deletion), because the current graph lost those files at the sync. The project's files at the base are written to a
 * private directory under the SAI temp root through a temporary git index (`read-tree`, `ls-files`, then
 * `checkout-index` of the project's paths alone, with no smudge filter), so the project's working tree, git index, and
 * refs stay untouched, and indexed there with `codegraph init`; the directory is removed whatever happens. A deleted
 * file the base does not hold was created and deleted inside the run: whatever used it changed with it. A deleted file
 * of a type the base's graph does not index is no code. A deleted file whose base call finds no dependents, and is no
 * test itself, cannot be vouched for, as a present one. Only tests that still exist are returned. Everything here runs
 * before `deadline`.
 */
async function deletedFileTests(deleted, { cwd, base, deadline }) {
  if (!base) throw new Fallback('deleted-file', { files: deleted });
  const atBase = deleted.filter((file) => inBase(cwd, base, file));
  if (atBase.length === 0) return [];
  const harness = harnessFromInstalledPath(__filename);
  let dir;
  try {
    dir = makeTempDir(harness, 'test-select-base-');
  } catch (error) {
    if (error instanceof TempRootError) throw new Fallback('base-index-failed');
    throw error;
  }
  try {
    const tree = path.join(dir, 'tree');
    const env = { GIT_INDEX_FILE: path.join(dir, 'index') };
    baseGit(['read-tree', base], { cwd, env, deadline });
    // Only the project's own paths: `ls-files` from the project root lists them, and `checkout-index` writes each one
    // at its repository path below the prefix, so the project root sits at its own prefix inside the tree.
    const paths = baseGit(['ls-files', '-z'], { cwd, env, deadline });
    baseGit([...NO_SMUDGE, 'checkout-index', '-f', '-z', '--stdin', `--prefix=${tree.split(path.sep).join('/')}/`], { cwd, env, input: paths, deadline });
    const project = path.join(tree, baseGit(['rev-parse', '--show-prefix'], { cwd, deadline }).trim());
    fs.mkdirSync(project, { recursive: true });
    codegraph(['init', '-y'], { cwd: project, timeoutMs: remaining(deadline), failure: 'base-index-failed' });
    const listing = codegraphJson(['files', '--json'], { cwd: project, timeoutMs: remaining(deadline) });
    if (!Array.isArray(listing) || listing.some((entry) => !entry || typeof entry.path !== 'string')) throw new Fallback('invalid-output');
    const baseIndexed = new Set(listing.map((entry) => normalizePath(entry.path)));
    const code = atBase.filter((file) => baseIndexed.has(file));
    const results = await affectedPerFile(code, { cwd: project, deadline });
    const failed = results.find((result) => result.error);
    if (failed) throw failed.error;
    const bare = results.filter((result) => result.noDependents && !result.tests.includes(result.file)).map((result) => result.file);
    if (bare.length) throw new Fallback('no-dependents', { files: bare });
    return results.flatMap((result) => result.tests).filter((test) => present(cwd, test));
  } finally {
    try {
      removeInside(harness, dir);
    } catch (error) {
      if (!(error instanceof TempRootError)) throw error;
    }
  }
}

// ---- workspace groups ------------------------------------------------------

/** The `packages` globs of `pnpm-workspace.yaml`, its inline list included; null when the file or the list is absent. */
function pnpmWorkspacePatterns(cwd) {
  const text = readIfFile(path.join(cwd, 'pnpm-workspace.yaml'));
  if (text === null) return null;
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => /^packages\s*:/.test(line));
  if (start === -1) return null;
  const patterns = [];
  const inline = lines[start].slice(lines[start].indexOf(':') + 1).trim();
  if (inline) {
    const quoted = [...inline.matchAll(/['"]([^'"]+)['"]/g)].map((match) => match[1]);
    patterns.push(...(quoted.length ? quoted : inline.replace(/^\[|\]$/g, '').split(',').map((entry) => entry.trim()).filter(Boolean)));
  }
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\S/.test(line)) break;
    const entry = /^\s*-\s*['"]?([^'"#]+?)['"]?\s*(?:#.*)?$/.exec(line);
    if (entry) patterns.push(entry[1].trim());
  }
  return patterns.length ? patterns : null;
}

/** The root workspace declaration's globs: `pnpm-workspace.yaml` first, then `workspaces` in the root `package.json`; null without one. */
function workspacePatterns(cwd) {
  const pnpm = pnpmWorkspacePatterns(cwd);
  if (pnpm) return pnpm;
  const declared = packageJson(cwd)?.workspaces;
  const list = Array.isArray(declared) ? declared : Array.isArray(declared?.packages) ? declared.packages : [];
  const patterns = list.filter((entry) => typeof entry === 'string' && entry.trim());
  return patterns.length ? patterns : null;
}

/** One workspace glob as a regular expression: `**` crosses directories, `*` and `?` stay inside one. */
function globRegExp(glob) {
  let source = '';
  for (let i = 0; i < glob.length; i += 1) {
    const char = glob[i];
    if (char === '*') {
      if (glob[i + 1] === '*') {
        i += 1;
        if (glob[i + 1] === '/') {
          i += 1;
          source += '(?:.*/)?';
        } else {
          source += '.*';
        }
      } else {
        source += '[^/]*';
      }
    } else if (char === '?') {
      source += '[^/]';
    } else if ('\\^$.|+()[]{}'.includes(char)) {
      source += `\\${char}`;
    } else {
      source += char;
    }
  }
  return new RegExp(`^${source}$`);
}

/** Whether the root workspace declaration lists the directory `dir`; a `!` entry excludes. */
function workspaceMatcher(patterns) {
  const positive = [];
  const negative = [];
  for (const raw of patterns) {
    const negated = raw.startsWith('!');
    const glob = (negated ? raw.slice(1) : raw).replace(/^\.\//, '').replace(/\/+$/, '');
    if (!glob) continue;
    (negated ? negative : positive).push(globRegExp(glob));
  }
  return (dir) => positive.some((pattern) => pattern.test(dir)) && !negative.some((pattern) => pattern.test(dir));
}

/**
 * The nearest ancestor directory of `file` that holds a `package.json` the root workspace declaration lists, or null
 * when the file lies outside every package. The nearest listed one wins, so a nested package the declaration does not
 * name stays with the package that holds it.
 */
function workspacePackageDir(cwd, file, listed) {
  let dir = path.posix.dirname(file);
  while (dir && dir !== '.' && dir !== '/' && !dir.startsWith('..')) {
    if (listed(dir) && fs.existsSync(path.join(cwd, dir, 'package.json'))) return dir;
    const parent = path.posix.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** The package's own test command, resolved from its `package.json` as the root resolver does, with the root manager as the fallback. */
function packageCommand(cwd, dir) {
  return fromMarkers(path.join(cwd, dir), cwd);
}

/** The selected tests grouped by the workspace package that holds them, the root group included. */
function selectGroups(cwd, tests, change = null) {
  if (tests.length === 0) return [];
  const patterns = workspacePatterns(cwd);
  const root = cacheBypassOf(resolveCommandBase(cwd, change), cwd);
  if (!patterns) return [{ dir: '.', command: root.command, scoping_idiom: root.scoping_idiom, cache_bypass: root.cache_bypass, tests: [...tests] }];
  const listed = workspaceMatcher(patterns);
  const groups = new Map();
  for (const file of tests) {
    const dir = workspacePackageDir(cwd, file, listed);
    const key = dir || '.';
    if (!groups.has(key)) {
      const resolved = dir ? cacheBypassOf(packageCommand(cwd, dir), path.join(cwd, dir)) : root;
      // E3: a package with no test script and no recognised marker runs its suite once from its own directory. It
      // carries the root command and its cache bypass, with no idiom, so the group never yields an unrunnable line
      // unless the whole project resolved `none`.
      // A package whose own answer is `ambiguous` takes the same root fallback, and its group keeps the package's
      // `candidates` and `reason`, so the substitution is visible instead of silent.
      const answer = resolved.command === null
        ? { command: root.command, scoping_idiom: null, cache_bypass: root.cache_bypass }
        : resolved;
      const group = { dir: key, command: answer.command, scoping_idiom: answer.scoping_idiom, cache_bypass: answer.cache_bypass, tests: [] };
      if (resolved.verdict === 'ambiguous') Object.assign(group, { candidates: resolved.candidates || [], reason: resolved.reason || 'the package test command is ambiguous' });
      groups.set(key, group);
    }
    groups.get(key).tests.push(dir ? path.posix.relative(dir, file) : file);
  }
  return [...groups.values()]
    .sort((a, b) => (a.dir < b.dir ? -1 : a.dir > b.dir ? 1 : 0))
    .map((group) => ({ ...group, tests: group.tests.sort() }));
}

/** The tests the per-file calls name for the files that resolved: a bare file (no dependents, not a test) names none. */
function resolvedTests(results) {
  return results
    .filter((result) => !result.error && !(result.noDependents && !result.tests.includes(result.file)))
    .flatMap((result) => result.tests);
}

/**
 * The remedy a `stale-index` status calls for, by its cause, or null when none applies. A rebuild in progress is waited
 * out; an index that needs a rebuild (an older extractor, a reindex, incomplete files, a non-complete state) is rebuilt;
 * pending changes are synced.
 */
function remedyOf(status) {
  if (status.rebuildInProgress === true) return 'wait';
  const index = status.index && typeof status.index === 'object' ? status.index : null;
  if (index && (index.reindexRecommended === true || index.builtWithExtractionVersion !== index.currentExtractionVersion
    || index.state !== 'complete' || Number(index.filesNeedingReindex) > 0)) return 'index';
  if (Object.values(status.pendingChanges || {}).some((count) => Number(count) > 0)) return 'sync';
  return null;
}

/**
 * Remedies a `stale-index` selection by its cause. `codegraph index` and the rebuild wait share one budget of
 * `indexTimeoutMs`; the sync keeps `timeoutMs`. Only a `.codegraph/` that already exists reaches this (the first run
 * checked it before its `stale-index` verdict), so no index is ever created. Returns `{action, outcome}`, outcome `done` or the reason the remedy failed.
 */
async function remediate(status, cwd, { timeoutMs, indexTimeoutMs }) {
  const action = remedyOf(status);
  if (!action) return null;
  const deadline = Date.now() + indexTimeoutMs;
  try {
    if (action === 'sync') {
      codegraph(['sync'], { cwd, timeoutMs, failure: 'sync-failed' });
    } else if (action === 'index') {
      codegraph(['index'], { cwd, timeoutMs: indexTimeoutMs, failure: 'index-failed' });
    } else {
      for (;;) {
        const current = codegraphJson(['status', '--json'], { cwd, timeoutMs: remaining(deadline) });
        if (!current || typeof current !== 'object') throw new Fallback('invalid-output');
        if (current.rebuildInProgress !== true) break;
        await new Promise((resolve) => setTimeout(resolve, Math.min(REMEDY_POLL_MS, Math.max(0, deadline - Date.now()))));
      }
    }
  } catch (error) {
    if (!(error instanceof Fallback)) throw error;
    return { action, outcome: error.reason };
  }
  return { action, outcome: 'done' };
}

/**
 * The selection with its recovery: one retry for a transient fallback, and one remedy for a `stale-index` one. The run
 * after a retry or a remedy reports its own result and triggers nothing further.
 */
async function selectTests(allFiles, cwd, timeoutMs, base = null, change = null, indexTimeoutMs = DEFAULT_INDEX_TIMEOUT_MS) {
  if (allFiles.length === 0) return { verdict: 'selected', tests: [], groups: [], reason: null };
  const probe = {};
  const first = await runSelection(allFiles, cwd, timeoutMs, base, change, probe);
  if (first.verdict === 'selected') return first;
  if (TRANSIENT_REASONS.has(first.reason)) {
    const second = await runSelection(allFiles, cwd, timeoutMs, base, change, {});
    return { ...second, retried: true, first_reason: first.reason };
  }
  if (first.reason !== 'stale-index' || !probe.status) return first;
  const remediation = await remediate(probe.status, cwd, { timeoutMs, indexTimeoutMs });
  if (!remediation) return first;
  // A remedy that does not finish within its budget leaves the selection untrusted, with the degraded set of the first run.
  if (remediation.outcome !== 'done') return { ...first, remediation };
  return { ...(await runSelection(allFiles, cwd, timeoutMs, base, change, {})), remediation };
}

/** One selection run: `codegraph sync`, then the graph's answer, or the fallback that makes the verdict `full`. */
async function runSelection(allFiles, cwd, timeoutMs, base, change, probe) {
  const options = { cwd, timeoutMs };
  let files = allFiles;
  // The degraded set of a `full` verdict (I3): the tests of the files that resolved before the fallback.
  let resolved = [];
  try {
    if (!findCodegraph()) throw new Fallback('no-binary');
    if (!fs.existsSync(path.join(cwd, '.codegraph'))) throw new Fallback('no-index');
    codegraph(['sync'], { ...options, failure: 'sync-failed' });

    const status = codegraphJson(['status', '--json'], options);
    if (!status || typeof status !== 'object') throw new Fallback('invalid-output');
    probe.status = status;
    if (status.initialized === false) throw new Fallback('no-index');
    const pending = status.pendingChanges;
    if (!pending || typeof pending !== 'object') throw new Fallback('invalid-output');
    if (Object.values(pending).some((count) => Number(count) > 0)) throw new Fallback('stale-index');
    if (staleIndex(status)) throw new Fallback('stale-index');

    const listing = codegraphJson(['files', '--json'], options);
    if (!Array.isArray(listing) || listing.some((entry) => !entry || typeof entry.path !== 'string')) throw new Fallback('invalid-output');
    const indexed = new Set(listing.map((entry) => normalizePath(entry.path)));
    // The indexed types are the extensions the listing holds: a file of any other type is outside the graph by kind
    // (documentation, configuration, assets) and stays out of the selection; only a file of an indexed type that the
    // listing lacks cannot be trusted.
    const indexedTypes = new Set([...indexed].map(extensionOf));
    // A file the run deleted is gone from the working tree and, after `sync`, from the codegraph index, so its former
    // dependents come from the graph of the base (`deletedFileTests`). Its type may be gone from the listing with it
    // (the project's only `.ts` file), so any deleted file whose type can be code is a candidate; the base's own
    // listing then tells. Only a file that exists and that the listing lacks is unindexed.
    const deleted = allFiles.filter((file) => !indexed.has(file) && !present(cwd, file)
      && (indexedTypes.has(extensionOf(file)) || !NEVER_CODE.has(extensionOf(file))));
    files = allFiles.filter((file) => indexedTypes.has(extensionOf(file)) && (indexed.has(file) || present(cwd, file)));
    const unindexed = files.filter((file) => /[\r\n]/.test(file) || !indexed.has(file));
    // One deadline for the work that follows: the base's export, index, and calls, then the per-file calls here.
    const deadline = Date.now() + timeoutMs;
    if (unindexed.length) {
      const indexedFiles = files.filter((file) => !unindexed.includes(file));
      try {
        if (indexedFiles.length) resolved = resolvedTests(await affectedPerFile(indexedFiles, { cwd, deadline }));
      } catch (error) {
        resolved = []; // a failed per-file call leaves no resolved set: the degraded run names no test of it
      }
      throw new Fallback('unindexed-file', { files: unindexed });
    }
    const fromBase = deleted.length ? await deletedFileTests(deleted, { cwd, base, deadline }) : [];
    if (files.length === 0) {
      const tests = [...new Set(fromBase)].sort();
      return { verdict: 'selected', tests, groups: selectGroups(cwd, tests, change), reason: null };
    }

    const results = await affectedPerFile(files, { cwd, deadline });
    const failed = results.find((result) => result.error);
    if (failed) throw failed.error;
    // A test file is one whose own call lists it; every other file, fixtures and mocks included, is code.
    const bare = results.filter((result) => result.noDependents && !result.tests.includes(result.file)).map((result) => result.file);
    if (bare.length) {
      resolved = [...resolvedTests(results), ...fromBase];
      throw new Fallback('no-dependents', { files: bare });
    }
    const tests = [...new Set([...resolvedTests(results), ...fromBase])].sort();
    return { verdict: 'selected', tests, groups: selectGroups(cwd, tests, change), reason: null };
  } catch (error) {
    if (!(error instanceof Fallback)) throw error;
    // The verdict stays `full` with its reason; the tests of the resolved files are the degraded set the policy runs.
    const degraded = [...new Set(resolved)].sort();
    return { verdict: 'full', tests: degraded, groups: selectGroups(cwd, degraded, change), reason: error.reason, ...(error.extra.files ? { files: error.extra.files } : {}) };
  }
}

// ---- swap and restore -----------------------------------------------------

function gitOk(args, cwd, input) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024 });
  if (result.error) throw new UsageError(`cannot run git: ${result.error.message}`);
  if (result.status !== 0) throw new UsageError(`git ${args.join(' ')} failed: ${result.stderr.trim()}`);
  return result.stdout;
}

const nulList = (text) => text.split('\0').filter(Boolean);

/** Decode a path as `git status --porcelain` prints it, quoted when it holds unusual characters. */
function unquote(text) {
  if (!(text.length >= 2 && text.startsWith('"') && text.endsWith('"'))) return text;
  const bytes = [];
  const inner = text.slice(1, -1);
  const escapes = { n: 10, t: 9, r: 13, '"': 34, '\\': 92, a: 7, b: 8, f: 12, v: 11 };
  for (let i = 0; i < inner.length; i += 1) {
    const char = inner[i];
    if (char !== '\\') {
      bytes.push(...Buffer.from(char, 'utf8'));
    } else if (/^[0-7]{3}/.test(inner.slice(i + 1, i + 4))) {
      bytes.push(parseInt(inner.slice(i + 1, i + 4), 8));
      i += 3;
    } else {
      bytes.push(escapes[inner[i + 1]] ?? inner.charCodeAt(i + 1));
      i += 1;
    }
  }
  return Buffer.from(bytes).toString('utf8');
}

/** Paths of a `git status --porcelain` text, relative to `prefix` (the project root inside the repository). */
function dirtyBaselinePaths(text, prefix) {
  const paths = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.length < 4) continue;
    const entry = line.slice(3);
    const arrow = entry.indexOf(' -> ');
    const names = arrow === -1 ? [entry] : [entry.slice(0, arrow), entry.slice(arrow + 4)];
    for (const name of names.map(unquote)) {
      paths.push(prefix && name.startsWith(prefix) ? name.slice(prefix.length) : name);
    }
  }
  return paths;
}

const inDirtyBaseline = (file, dirty) => dirty.some((entry) => (entry.endsWith('/') ? file.startsWith(entry) : file === entry));

function readRecord(recordFile) {
  let record;
  try {
    record = JSON.parse(fs.readFileSync(recordFile, 'utf8'));
  } catch (error) {
    throw new UsageError(`${recordFile}: cannot read the record: ${error.message}`);
  }
  if (!record || record.version !== RECORD_VERSION || !Array.isArray(record.paths)
    || record.paths.some((entry) => !entry || typeof entry.path !== 'string' || typeof entry.status !== 'string')) {
    throw new UsageError(`${recordFile}: not a test-select record`);
  }
  return record;
}

function inside(cwd, file) {
  const resolved = path.resolve(cwd, file);
  return resolved !== cwd && resolved.startsWith(cwd + path.sep);
}

function guardPaths(cwd, files) {
  for (const file of files) if (!inside(cwd, file)) throw new UsageError(`path outside the project root: ${file}`);
}

/** The recorded paths whose working-tree copy differs from HEAD, untracked copies of paths HEAD lacks included. */
function differing(cwd, paths) {
  const changed = new Set([
    ...nulList(gitOk(['diff', '--name-only', '--relative', '-z', 'HEAD'], cwd)),
    ...nulList(gitOk(['ls-files', '--others', '--exclude-standard', '-z'], cwd)),
  ]);
  const present = (entry) => fs.lstatSync(path.join(cwd, entry.path), { throwIfNoEntry: false }) !== undefined;
  return paths.filter((entry) => (entry.status === 'D' ? present(entry) : changed.has(entry.path) || !present(entry)));
}

function removeFile(cwd, file) {
  fs.rmSync(path.join(cwd, file), { force: true });
  for (let dir = path.dirname(path.join(cwd, file)); dir !== cwd && dir.startsWith(cwd + path.sep); dir = path.dirname(dir)) {
    try { fs.rmdirSync(dir); } catch (error) { break; } // not empty (or not removable): keep it
  }
}

/** Put `files` into the working tree as `source` holds them; the index is never touched. */
function restoreFiles(cwd, source, files) {
  if (files.length === 0) return;
  // Literal pathspecs: a recorded path such as `src/[id].tsx` must never match other files as a glob.
  gitOk(['--literal-pathspecs', 'restore', `--source=${source}`, '--worktree', '--pathspec-from-file=-', '--pathspec-file-nul'], cwd, files.map((file) => `${file}\0`).join(''));
}

/** A commit the classification base names, or a usage error. */
function resolveBase(cwd, base) {
  const result = spawnSync('git', ['rev-parse', '--verify', '--quiet', `${base}^{commit}`], { cwd, encoding: 'utf8' });
  if (result.error || result.status !== 0) throw new UsageError(`--base ${base} does not resolve to a commit`);
  return result.stdout.trim();
}

const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');

function readPathsFile(pathsFile) {
  let list;
  try {
    list = JSON.parse(fs.readFileSync(pathsFile, 'utf8'));
  } catch (error) {
    throw new UsageError(`${pathsFile}: cannot read the paths: ${error.message}`);
  }
  if (!Array.isArray(list) || list.some((file) => typeof file !== 'string' || !file.trim())) {
    throw new UsageError(`${pathsFile}: expected a JSON list of non-empty file paths`);
  }
  return [...new Set(list.map(normalizePath))];
}

/** Whether the base commit holds `file`. */
function inBase(cwd, base, file) {
  // `<rev>:./<path>` reads the path relative to `cwd`, which may sit below the repository root.
  return spawnSync('git', ['cat-file', '-e', `${base}:./${file}`], { cwd, stdio: 'ignore' }).status === 0;
}

/**
 * The swap of a run whose changes no commit holds: the content of each path that differs from the base is copied into
 * `<record>.files/` first, then the base version is put in the working tree; the index is never touched.
 */
function runSnapshotSwap({ record, dirtyBaseline, base, pathsFile, cwd }) {
  const baseSha = resolveBase(cwd, base);
  const dirty = dirtyBaselinePaths(fs.readFileSync(dirtyBaseline, 'utf8'), gitOk(['rev-parse', '--show-prefix'], cwd).trim());
  const listed = readPathsFile(pathsFile);
  guardPaths(cwd, listed);
  const overlap = listed.filter((file) => inDirtyBaseline(file, dirty));
  if (overlap.length) return { verdict: 'refused', reason: 'dirty-baseline-overlap', paths: overlap };

  const entries = [];
  for (const file of listed) {
    const stat = fs.lstatSync(path.join(cwd, file), { throwIfNoEntry: false });
    if (stat && !stat.isFile()) return { verdict: 'refused', reason: 'unsupported-path', paths: [file] };
    const tracked = inBase(cwd, baseSha, file);
    if (!stat && !tracked) continue;
    const bytes = stat ? fs.readFileSync(path.join(cwd, file)) : null;
    if (stat && tracked) {
      const atBase = spawnSync('git', ['show', `${baseSha}:./${file}`], { cwd, maxBuffer: 256 * 1024 * 1024 });
      if (atBase.status === 0 && Buffer.compare(atBase.stdout, bytes) === 0) continue;
    }
    entries.push({ path: file, status: !stat ? 'D' : tracked ? 'M' : 'A', sha256: bytes ? sha256(bytes) : null, mode: stat ? stat.mode & 0o777 : null });
  }

  const copies = `${record}.files`;
  fs.mkdirSync(copies, { recursive: true });
  entries.forEach((entry, index) => {
    if (entry.status !== 'D') fs.copyFileSync(path.join(cwd, entry.path), path.join(copies, String(index)));
  });
  // The record comes after the copies and before the first change of the working tree: an interrupted swap is healed by `restore`.
  fs.writeFileSync(record, `${JSON.stringify({ version: RECORD_VERSION, mode: 'snapshot', state: 'swapped', change_base: baseSha, copies, paths: entries }, null, 2)}\n`);
  try {
    for (const entry of entries) if (entry.status === 'A') removeFile(cwd, entry.path);
    restoreFiles(cwd, baseSha, entries.filter((entry) => entry.status !== 'A').map((entry) => entry.path));
  } catch (error) {
    runRestore({ record, cwd });
    throw error;
  }
  return { verdict: 'swapped', parent_branch: null, change_base: baseSha, record, paths: entries.length };
}

/** Put the saved copies of a snapshot swap back where the run left them. */
function restoreSnapshot(saved, record, cwd) {
  guardPaths(cwd, saved.paths.map((entry) => entry.path));
  const current = (entry) => {
    const stat = fs.lstatSync(path.join(cwd, entry.path), { throwIfNoEntry: false });
    return stat && stat.isFile() ? sha256(fs.readFileSync(path.join(cwd, entry.path))) : null;
  };
  const pending = saved.paths.filter((entry) => current(entry) !== entry.sha256);
  for (const entry of pending) {
    if (entry.status === 'D') {
      removeFile(cwd, entry.path);
      continue;
    }
    const target = path.join(cwd, entry.path);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(saved.copies, String(saved.paths.indexOf(entry))), target);
    fs.chmodSync(target, entry.mode);
  }
  const remaining = saved.paths.filter((entry) => current(entry) !== entry.sha256).map((entry) => entry.path);
  if (remaining.length) return { verdict: 'failed', record, remaining };
  if (saved.state !== 'restored') fs.writeFileSync(record, `${JSON.stringify({ ...saved, state: 'restored' }, null, 2)}\n`);
  return pending.length ? { verdict: 'restored', record, paths: pending.length } : { verdict: 'clean', record, paths: 0 };
}

function runSwap({ record, dirtyBaseline, parentBranch, base: baseSha, pathsFile, cwd }) {
  if (!record) throw new UsageError('swap requires --record <path>');
  if (parentBranch && baseSha) throw new UsageError('swap takes --parent-branch or --base, not both');
  if (pathsFile && !baseSha) throw new UsageError('swap --paths-file requires --base <sha>');
  if (!dirtyBaseline) throw new UsageError('swap requires --dirty-baseline <path>');
  let baselineText;
  try {
    baselineText = fs.readFileSync(dirtyBaseline, 'utf8');
  } catch (error) {
    throw new UsageError(`${dirtyBaseline}: cannot read the dirty baseline: ${error.message}`);
  }
  if (fs.existsSync(record)) {
    const earlier = readRecord(record);
    if (earlier.state !== 'restored') return { verdict: 'refused', reason: 'record-exists', record };
  }
  if (pathsFile) return runSnapshotSwap({ record, dirtyBaseline, base: baseSha, pathsFile, cwd });
  const base = baseSha ? { parent_branch: null, change_base: resolveBase(cwd, baseSha) } : resolveChangeBase(cwd, parentBranch);
  const head = gitOk(['rev-parse', 'HEAD'], cwd).trim();
  const tokens = nulList(gitOk(['diff', '--name-status', '--no-renames', '--relative', '-z', base.change_base, 'HEAD'], cwd));
  const paths = [];
  for (let i = 0; i + 1 < tokens.length; i += 2) paths.push({ status: tokens[i][0], path: tokens[i + 1] });
  guardPaths(cwd, paths.map((entry) => entry.path));

  const prefix = gitOk(['rev-parse', '--show-prefix'], cwd).trim();
  const dirty = dirtyBaselinePaths(baselineText, prefix);
  const overlap = paths.filter((entry) => inDirtyBaseline(entry.path, dirty)).map((entry) => entry.path);
  if (overlap.length) return { verdict: 'refused', reason: 'dirty-baseline-overlap', paths: overlap };
  const uncommitted = differing(cwd, paths.filter((entry) => entry.status !== 'D')).map((entry) => entry.path);
  const resurrected = differing(cwd, paths.filter((entry) => entry.status === 'D')).map((entry) => entry.path);
  if (uncommitted.length || resurrected.length) return { verdict: 'refused', reason: 'uncommitted-changes', paths: [...uncommitted, ...resurrected] };

  // The record comes first: an interrupted swap is healed by `restore` from it.
  fs.writeFileSync(record, `${JSON.stringify({ version: RECORD_VERSION, state: 'swapped', change_base: base.change_base, head, paths }, null, 2)}\n`);
  try {
    for (const entry of paths) if (entry.status === 'A') removeFile(cwd, entry.path);
    restoreFiles(cwd, base.change_base, paths.filter((entry) => entry.status !== 'A').map((entry) => entry.path));
  } catch (error) {
    runRestore({ record, cwd });
    throw error;
  }
  return { verdict: 'swapped', ...base, record, paths: paths.length };
}

function runRestore({ record, cwd, owned = false }) {
  if (!record) throw new UsageError('restore requires --record <path>');
  const saved = readRecord(record);
  // Later steps may already have edited these paths after a completed restore.
  if (saved.state === 'restored') return { verdict: 'clean', record, paths: 0 };
  if (owned) {
    if (saved.state !== 'swapped') throw new Error('Unrecognized swap state');
    const snapshot = saved.mode === 'snapshot';
    const head = gitOk(['rev-parse', 'HEAD'], cwd).trim();
    if ((!snapshot && head !== saved.head) || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(saved.change_base)) {
      throw new Error('The saved swap base or HEAD cannot be verified');
    }
    resolveBase(cwd, saved.change_base);
    guardPaths(cwd, saved.paths.map(entry => entry.path));
    for (const entry of saved.paths) {
      const parts = entry.path.split('/');
      if (parts.some(part => !part || part === '.' || part === '..' || part.toLowerCase() === '.git') ||
          /[\\\0]/.test(entry.path) || !['A', 'D', 'M', 'T'].includes(entry.status)) {
        throw new Error(`Unsafe path or status in swap: ${entry.path}`);
      }
      let candidate = cwd;
      for (const [index, part] of parts.entries()) {
        candidate = path.join(candidate, part);
        const stat = fs.lstatSync(candidate, { throwIfNoEntry: false });
        const leaf = index === parts.length - 1;
        if (stat && (leaf ? !stat.isFile() || stat.nlink !== 1 : !stat.isDirectory())) {
          throw new Error(`Unsafe swap path: ${candidate}`);
        }
      }
      if (!fs.existsSync(candidate)) {
        if (['A', 'D'].includes(entry.status)) continue;
        throw new Error(`Swapped file was removed: ${entry.path}`);
      }
      if (snapshot && sha256(fs.readFileSync(candidate)) === entry.sha256) continue;
      const current = gitOk(['hash-object', `--path=${entry.path}`, '--', entry.path], cwd).trim();
      const refs = snapshot ? [saved.change_base] : [saved.change_base, head];
      const matches = refs.some(commit => {
        const found = spawnSync('git', ['rev-parse', '--verify', `${commit}:${entry.path}`], { cwd, encoding: 'utf8' });
        return found.status === 0 && found.stdout.trim() === current;
      });
      if (!matches) throw new Error(`Swapped file has new working-tree edits: ${entry.path}`);
    }
    if (snapshot) {
      if (saved.copies !== `${record}.files` || !fs.lstatSync(saved.copies, { throwIfNoEntry: false })?.isDirectory()) {
        throw new Error('Unverifiable swap copies directory');
      }
      for (const [index, entry] of saved.paths.entries()) {
        if (entry.status === 'D') {
          if (entry.sha256 !== null) throw new Error(`Invalid deleted snapshot entry: ${entry.path}`);
          continue;
        }
        if (!Number.isInteger(entry.mode) || entry.mode < 0 || entry.mode > 0o777) {
          throw new Error(`Invalid snapshot file mode: ${entry.path}`);
        }
        const copy = path.join(saved.copies, String(index));
        if (!fs.lstatSync(copy, { throwIfNoEntry: false })?.isFile() || sha256(fs.readFileSync(copy)) !== entry.sha256) {
          throw new Error(`Missing or changed swap copy: ${copy}`);
        }
      }
    }
  }
  if (saved.mode === 'snapshot') return restoreSnapshot(saved, record, cwd);
  guardPaths(cwd, saved.paths.map((entry) => entry.path));
  const pending = differing(cwd, saved.paths);
  for (const entry of pending.filter((item) => item.status === 'D')) removeFile(cwd, entry.path);
  restoreFiles(cwd, 'HEAD', pending.filter((item) => item.status !== 'D').map((item) => item.path));
  const remaining = differing(cwd, saved.paths).map((entry) => entry.path);
  if (remaining.length) return { verdict: 'failed', record, remaining };
  if (saved.state !== 'restored') fs.writeFileSync(record, `${JSON.stringify({ ...saved, state: 'restored' }, null, 2)}\n`);
  return pending.length ? { verdict: 'restored', record, paths: pending.length } : { verdict: 'clean', record, paths: 0 };
}

// ---- command --------------------------------------------------------------

const NO_RUNNER = /^none\b.*\bno test runner\b/i;
// A test invocation written literally. A `test:<suffix>` script is a narrower run, never the general command.
// A node option before `--test` may carry its value (`node --import ./setup.js --test`).
const RUNNER = /^(?:(?:npm|pnpm|yarn|bun)(?:\s+run)?\s+test|npx\s+(?:jest|vitest|mocha|ava)|node\s+(?:--(?!test\b)\S+(?:\s+(?!-)\S+)?\s+)*--test|(?:python3?\s+-m\s+)?pytest|go\s+test|cargo\s+test|dotnet\s+test|mvn\s+(?:-\S+\s+)*test|(?:\.\/)?gradlew?\s+test|make\s+test|mix\s+test|bundle\s+exec\s+rspec|rspec|phpunit|composer\s+test|deno\s+test)(?![\w:-])/;
// A substitutable part of a parameterised command: `<TestName>`, `<test files>`, `<test-file>`, or `{file}`. Words,
// spaces, and hyphens only, so a shell redirection (`<in.txt >out.txt`) is no placeholder; an environment variable
// (`$NODE_OPTIONS`) is part of a runnable command, never a placeholder.
const PLACEHOLDER = /<[A-Za-z][\w -]*>|\{[A-Za-z_][\w-]*\}/;
// The flags that take the next argument as their value, so a placeholder value takes its flag with it. A flag that
// takes no value (`--test`, `-x`, `--release`) stays, since it shapes the run.
const VALUE_FLAGS = new Set(['--filter', '-k', '-t', '-m', '-run', '--run', '--tests', '--testNamePattern', '--testPathPattern',
  '--test-name-pattern', '--grep', '-g', '--spec', '--match', '--only', '-p', '--project']);
const PATH_ARGUMENTS = 'append the test files as path arguments';
// `bun test` is bun's own runner; only `bun run test` runs the package script.
const PACKAGE_MANAGER_TEST = /^(?:(npm|pnpm|yarn)\s+(?:run\s+)?test|(bun)\s+run\s+test)$/;
const PATH_ARGUMENT_RUNNER = /^(?:npx\s+(?:jest|vitest|mocha|ava)|node\s+(?:--\S+\s+)*--test|(?:python3?\s+-m\s+)?pytest|mix\s+test|deno\s+test|bun\s+test)\b/;

const readIfFile = (file) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (error) {
    return null;
  }
};

/** The lines of a `## <heading>` section of a Markdown text, up to the next heading of its level or above. */
function sectionLines(text, heading) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `## ${heading}`);
  if (start === -1) return null;
  const end = lines.findIndex((line, index) => index > start && /^#{1,2}\s/.test(line));
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

/**
 * The command a documented field holds: the first code span of the text, else the text itself, with list markers and
 * fences removed and a closing parenthetical remark dropped (`npm test (runs every unit test)`).
 */
function commandOf(text) {
  const span = /`([^`]+)`/.exec(text);
  const command = (span ? span[1] : text.replace(/\s+\([^()]*\)\s*$/, '')).replace(/^\s*(?:[-*]\s+|\$\s+)/, '').trim();
  return command;
}

/**
 * The commands a documented field holds: every code span of the text, else the text itself as `commandOf` reads it.
 * A field may carry the runnable command and, beside it, the parameterised scoping idiom (`dotnet test App.Tests` and
 * `dotnet test App.Tests --filter FullyQualifiedName~<TestName>`).
 */
function commandsOf(text) {
  const spans = [...text.matchAll(/`([^`]+)`/g)].map((match) => match[1].replace(/^\s*\$\s+/, '').trim()).filter(Boolean);
  return spans.length ? spans : [commandOf(text)].filter(Boolean);
}

function fromTasks(cwd, change) {
  if (!change) return null;
  const text = readIfFile(path.join(cwd, 'openspec', 'changes', change, 'tasks.md'));
  const lines = text && sectionLines(text, 'Implementation Context');
  if (!lines) return null;
  const at = lines.findIndex((line) => /^\s*(?:[-*]\s+)?\*\*Test Command\*\*/.test(line));
  if (at === -1) return null;
  const inline = lines[at].replace(/^\s*(?:[-*]\s+)?\*\*Test Command\*\*\s*:?\s*/, '').trim();
  if (inline) return commandsOf(inline);
  const rest = lines.slice(at + 1).filter((line) => line.trim() && !/^\s*```/.test(line));
  return rest.length ? commandsOf(rest[0]) : null;
}

function fromLearnings(cwd) {
  const text = readIfFile(path.join(cwd, 'SAI_LEARNINGS.md'));
  const lines = text && sectionLines(text, 'Test Command');
  if (!lines) return null;
  const first = lines.filter((line) => line.trim() && !/^\s*```/.test(line) && !/^\s*\*Observed:\*/.test(line))[0];
  return first ? commandsOf(first) : null;
}

/**
 * The shell arguments of a command line, quotes kept: `-k "<name> and not slow"` is two arguments, and a placeholder
 * that holds spaces (`<test files>`) is one.
 */
const shellArguments = (command) => command.match(/(?:"(?:\\.|[^"\\])*"|'[^']*'|<[A-Za-z][\w -]*>|[^\s"']+)+/g) || [];

/**
 * The runnable form of a parameterised command, or null when none can be told apart. Each argument that holds a
 * placeholder is dropped whole (quoted text included), with the flag before it when that flag takes a value
 * (`VALUE_FLAGS`; an `--option=<x>` argument is dropped alone), and a trailing `--` goes with them. What remains must
 * still be a test invocation (`RUNNER`). `npm test -- <test files>` runs as `npm test`, `node --test <test files>` as
 * `node --test`, `pytest -x -k "<name> and not slow"` as `pytest -x`, and `dotnet test App.Tests --filter
 * FullyQualifiedName~<TestName>` as `dotnet test App.Tests`.
 */
function withoutPlaceholders(command) {
  const kept = [];
  for (const argument of shellArguments(command)) {
    if (!PLACEHOLDER.test(argument)) {
      kept.push(argument);
    } else if (!/^-[^=]*=/.test(argument) && kept.length > 1 && VALUE_FLAGS.has(kept[kept.length - 1])) {
      kept.pop();
    }
  }
  while (kept.length > 1 && kept[kept.length - 1] === '--') kept.pop();
  const runnable = kept.join(' ');
  return RUNNER.test(runnable) ? runnable : null;
}

/** The test invocations a Markdown document writes literally, in order, without duplicates. */
function documentedCommands(text) {
  const found = [];
  let fenced = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
      continue;
    }
    const snippets = fenced ? [line] : [...line.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
    for (const snippet of snippets) {
      const command = snippet.replace(/^\s*\$\s+/, '').trim();
      if (RUNNER.test(command) && !found.includes(command)) found.push(command);
    }
  }
  return found;
}

/** The command every other one extends, as `npm test` is for `npm test -- --watch`; null when none is the general one. */
function generalCommand(commands) {
  return commands.find((candidate) => commands.every((other) => other === candidate || other.startsWith(`${candidate} `))) || null;
}

function packageJson(cwd) {
  const text = readIfFile(path.join(cwd, 'package.json'));
  try {
    return text ? JSON.parse(text) : null;
  } catch (error) {
    return null;
  }
}

function packageManager(cwd, pkg, rootDir = cwd) {
  const declared = (value) => (typeof value?.packageManager === 'string' ? value.packageManager.split('@')[0] : '');
  const lockManager = (dir) => {
    const exists = (name) => fs.existsSync(path.join(dir, name));
    return exists('pnpm-lock.yaml') ? 'pnpm' : exists('yarn.lock') ? 'yarn' : exists('bun.lock') || exists('bun.lockb') ? 'bun' : null;
  };
  const rootPkg = rootDir === cwd ? pkg : packageJson(rootDir);
  return declared(pkg) || declared(rootPkg) || lockManager(cwd) || (rootDir === cwd ? null : lockManager(rootDir)) || 'npm';
}

/** How a package-manager `test` script takes files: only a script that is one known runner takes them as path arguments. */
function packageIdiom(cwd, manager) {
  const script = packageJson(cwd)?.scripts?.test;
  if (typeof script !== 'string' || /[&|;]/.test(script)) return null;
  if (!/\b(?:node\b[^&|;]*--test|jest|vitest|mocha|ava|tap|bun\s+test)\b/.test(script)) return null;
  return manager === 'npm' ? 'append `-- <test files>` to the command' : PATH_ARGUMENTS;
}

function idiomOf(command, cwd) {
  if (PLACEHOLDER.test(command)) return command;
  const manager = PACKAGE_MANAGER_TEST.exec(command);
  if (manager) return packageIdiom(cwd, manager[1] || manager[2]);
  return PATH_ARGUMENT_RUNNER.test(command) ? PATH_ARGUMENTS : null;
}

// .NET markers have no fixed name: every *.sln at the root or one level below, else every *.csproj at the root.
function dotnetMarkers(cwd) {
  const list = (directory) => {
    try {
      return fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    } catch (error) {
      return []; // an unreadable directory holds no marker
    }
  };
  const named = (entries, extension) => entries.filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(extension)).map((entry) => entry.name);
  const root = list(cwd);
  const solutions = [...named(root, '.sln'), ...root.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .flatMap((directory) => named(list(path.join(cwd, directory.name)), '.sln').map((name) => `${directory.name}/${name}`))];
  return solutions.length ? solutions : named(root, '.csproj');
}

const MARKERS = [
  ['Cargo.toml', 'cargo test', null],
  ['go.mod', 'go test ./...', 'put the package directories of the test files in place of ./...'],
  ['pyproject.toml', 'pytest', PATH_ARGUMENTS],
  ['setup.py', 'pytest', PATH_ARGUMENTS],
  ['setup.cfg', 'pytest', PATH_ARGUMENTS],
  ['Makefile', 'make test', null],
  ['mix.exs', 'mix test', PATH_ARGUMENTS],
  ['pom.xml', 'mvn test', null],
  ['build.gradle', 'gradle test', null],
];

/** The project-marker command: a package.json test script first, then the first marker file that exists, then .NET solutions. */
function fromMarkers(cwd, rootDir = cwd) {
  const pkg = packageJson(cwd);
  if (pkg?.scripts?.test) {
    const manager = packageManager(cwd, pkg, rootDir);
    if (manager === 'bun') return { verdict: 'found', command: 'bun run test', scoping_idiom: packageIdiom(cwd, manager), source: 'marker:package.json' };
    // A test script that an unknown manager runs is still a test suite: never `none`, which would run no test.
    if (!['npm', 'pnpm', 'yarn'].includes(manager)) return { verdict: 'ambiguous', command: null, scoping_idiom: null, source: 'marker:package.json', candidates: [`${manager} run test`], reason: `unsupported package manager: ${manager}` };
    return { verdict: 'found', command: `${manager} test`, scoping_idiom: packageIdiom(cwd, manager), source: 'marker:package.json' };
  }
  const listed = MARKERS.find(([file]) => fs.existsSync(path.join(cwd, file)));
  if (listed) return { verdict: 'found', command: listed[1], scoping_idiom: listed[2], source: `marker:${listed[0]}` };
  const dotnet = dotnetMarkers(cwd);
  if (dotnet.length === 1) return { verdict: 'found', command: `dotnet test ${dotnet[0]}`, scoping_idiom: null, source: `marker:${dotnet[0]}` };
  if (dotnet.length > 1) return { verdict: 'ambiguous', command: null, scoping_idiom: null, source: 'marker:dotnet', candidates: dotnet.map((name) => `dotnet test ${name}`) };
  return { verdict: 'none', command: null, scoping_idiom: null, source: 'marker' };
}

/** One source of the command: a found command, the no-runner sentinel, an ambiguous list, or null to go on to the next source. */
function resolveCommandBase(cwd, change) {
  // `values` are the commands one source names: the runnable command, and the parameterised idiom when the source
  // carries one. `command` is always runnable: a placeholder never reaches it.
  const named = (source, values) => {
    if (!values || values.length === 0) return null;
    if (values.some((value) => NO_RUNNER.test(value))) return { verdict: 'none', command: null, scoping_idiom: null, source };
    const runnable = values.find((value) => !PLACEHOLDER.test(value));
    const parameterised = values.find((value) => PLACEHOLDER.test(value));
    const command = runnable || withoutPlaceholders(parameterised);
    if (!command) {
      return { verdict: 'ambiguous', command: null, scoping_idiom: null, source, candidates: values };
    }
    return { verdict: 'found', command, scoping_idiom: parameterised || idiomOf(command, cwd), source };
  };
  const tasks = named('tasks.md', fromTasks(cwd, change));
  if (tasks) return tasks;
  const learnings = named('SAI_LEARNINGS.md', fromLearnings(cwd));
  if (learnings) return learnings;
  for (const name of ['AGENTS.md', 'README.md']) {
    const text = readIfFile(path.join(cwd, name));
    const commands = text ? documentedCommands(text) : [];
    if (!commands.length) continue;
    const runnable = commands.filter((command) => !PLACEHOLDER.test(command));
    if (!runnable.length) return named(name, commands.slice(0, 1));
    const general = generalCommand(runnable);
    if (general) return named(name, [general, ...commands.filter((command) => PLACEHOLDER.test(command) && command.startsWith(`${general} `)).slice(0, 1)]);
    return { verdict: 'ambiguous', command: null, scoping_idiom: null, source: name, candidates: commands };
  }
  return fromMarkers(cwd);
}

/** A runner that owns a cache names the option that skips it: turbo `--force`, nx `--skip-nx-cache`. */
const CACHE_BYPASS = [['turbo', '--force'], ['nx', '--skip-nx-cache']];

/** The runner's cache-bypass option when the command, or the `package.json` script it runs, invokes turbo or nx. */
function commandCacheBypass(command, cwd) {
  if (typeof command !== 'string' || !command.trim()) return null;
  const script = PACKAGE_MANAGER_TEST.test(command) ? packageJson(cwd)?.scripts?.test : null;
  const text = typeof script === 'string' ? `${command}\n${script}` : command;
  const named = CACHE_BYPASS.find(([runner]) => new RegExp(`(?:^|[\\s;&|()])${runner}(?=[\\s;&|()]|$)`).test(text));
  return named ? named[1] : null;
}

/** The answer with the cache-bypass option of the runner it names. */
function cacheBypassOf(answer, cwd) {
  return { ...answer, cache_bypass: commandCacheBypass(answer.command, cwd) };
}

/**
 * The whole-solution compile command (I5), from the same project markers: a `package.json` build script first, then the
 * one .NET solution or project. `null` means no build step (E6).
 */
function buildCommand(cwd) {
  const pkg = packageJson(cwd);
  if (typeof pkg?.scripts?.build === 'string') {
    const manager = packageManager(cwd, pkg, cwd);
    return ['npm', 'pnpm', 'yarn', 'bun'].includes(manager) ? `${manager} run build` : null;
  }
  const dotnet = dotnetMarkers(cwd);
  return dotnet.length === 1 ? `dotnet build ${dotnet[0]}` : null;
}

// ---- classify -------------------------------------------------------------

// The build or dependency files of the closed list of `/sai-merge` (E12): a wrong resolution there can break the whole solution.
// Names compare lowercased, because Windows and macOS file systems match them case-insensitively (`nuget.config`).
const BUILD_NAMES = new Set(['package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'directory.build.props',
  'directory.packages.props', 'global.json', 'nuget.config']);
const BUILD_EXTENSIONS = new Set(['.lock', '.csproj', '.sln']);
const TEST_PATH = /(^|\/)(test|tests|__tests__)\/|(^|\/)[^/]*\.tests?\/|\.(test|spec)\.[^/]+$|(^|\/)test_[^/]*$/i;
// The suffix is case-sensitive, so `FooTests.cs` and `foo_test.go` are tests and `latest.js` or `contest.py` are not.
const TEST_SUFFIX = /(Tests?|_test)\.[^/.]+$/;
const CLASS_RANK = Object.freeze({ production: 3, build: 2, test: 1, other: 0 });

/** The class of one repository path, in the order build, test, other (the NEVER_CODE types), production. */
function classifyPath(file) {
  const normalized = normalizePath(file);
  if (BUILD_NAMES.has(path.posix.basename(normalized).toLowerCase()) || BUILD_EXTENSIONS.has(extensionOf(normalized))) return 'build';
  if (TEST_PATH.test(normalized) || TEST_SUFFIX.test(normalized)) return 'test';
  if (NEVER_CODE.has(extensionOf(normalized))) return 'other';
  return 'production';
}

/** The classes of the listed paths, and the strongest one as `verdict` (production > build > test > other). */
function classifyFiles(files) {
  const classified = files.map((file) => ({ path: file, class: classifyPath(file) }));
  const verdict = classified.reduce((best, entry) => (CLASS_RANK[entry.class] > CLASS_RANK[best] ? entry.class : best), 'other');
  return { verdict, files: classified };
}

/** The command answer of the shared resolver, with the cache-bypass option of the runner it names and the build command. */
function resolveCommand(cwd, change) {
  return { ...cacheBypassOf(resolveCommandBase(cwd, change), cwd), build_command: buildCommand(cwd) };
}

// ---- command line ---------------------------------------------------------

function parse(argv) {
  const { argv: rest, inputFile } = extractInputFile(argv);
  const positional = [];
  const options = { cwd: process.cwd(), record: null, dirtyBaseline: null, parentBranch: null, base: null, pathsFile: null, change: null, timeoutMs: DEFAULT_TIMEOUT_MS, indexTimeoutMs: DEFAULT_INDEX_TIMEOUT_MS };
  const value = (i, flag) => {
    if (!rest[i + 1] || rest[i + 1].startsWith('--')) throw new UsageError(`value required for ${flag}`);
    return rest[i + 1];
  };
  for (let i = 0; i < rest.length; i += 1) {
    switch (rest[i]) {
      case '--cwd': options.cwd = path.resolve(value(i, '--cwd')); i += 1; break;
      case '--record': options.record = path.resolve(value(i, '--record')); i += 1; break;
      case '--dirty-baseline': options.dirtyBaseline = path.resolve(value(i, '--dirty-baseline')); i += 1; break;
      case '--parent-branch': options.parentBranch = value(i, '--parent-branch'); i += 1; break;
      case '--base': options.base = value(i, '--base'); i += 1; break;
      case '--paths-file': options.pathsFile = path.resolve(value(i, '--paths-file')); i += 1; break;
      case '--change': options.change = value(i, '--change'); i += 1; break;
      case '--timeout-ms': {
        const ms = Number(value(i, '--timeout-ms'));
        if (!Number.isInteger(ms) || ms <= 0) throw new UsageError('--timeout-ms takes a positive integer');
        options.timeoutMs = ms;
        i += 1;
        break;
      }
      case '--index-timeout-ms': {
        const ms = Number(value(i, '--index-timeout-ms'));
        if (!Number.isInteger(ms) || ms <= 0) throw new UsageError('--index-timeout-ms takes a positive integer');
        options.indexTimeoutMs = ms;
        i += 1;
        break;
      }
      default:
        if (rest[i].startsWith('--')) throw new UsageError(`unknown flag: ${rest[i]}`);
        positional.push(rest[i]);
    }
  }
  return { command: positional[0], extra: positional.slice(1), inputFile, options };
}

async function main(argv) {
  const guarded = usageKit.handle(USAGE, argv);
  if (guarded !== null) return guarded;
  const subcommand = usageKit.recognized(USAGE, argv);
  try {
    const { command: name, extra, inputFile, options } = parse(argv);
    if (extra.length) throw new UsageError(`unexpected positional argument: ${extra[0]}`);
    let result;
    if (name === 'select') {
      if (options.parentBranch || options.pathsFile || options.record || options.dirtyBaseline) throw new UsageError('select takes --base, not --parent-branch, --paths-file, --record, or --dirty-baseline');
      result = await selectTests(readFileList(inputFile), options.cwd, options.timeoutMs, options.base ? resolveBase(options.cwd, options.base) : null, options.change, options.indexTimeoutMs);
    } else if (name === 'command') {
      if (inputFile) throw new UsageError('command takes no --input-file');
      result = resolveCommand(options.cwd, options.change);
    } else if (name === 'classify') {
      if (!inputFile) throw new UsageError('classify takes --input-file');
      result = classifyFiles(readFileList(inputFile));
    } else if (name === 'swap' || name === 'restore') {
      if (inputFile) throw new UsageError(`${name} takes no --input-file`);
      result = name === 'swap' ? runSwap(options) : runRestore(options);
    } else {
      throw new UsageError(name ? `unknown sub-command: ${name}` : 'sub-command required');
    }
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return result.verdict === 'refused' || result.verdict === 'failed' ? 1 : 0;
  } catch (error) {
    if (!(error instanceof UsageError || error instanceof InputFileError)) throw error;
    process.stderr.write(`${usageKit.error(USAGE, subcommand, error.message)}\n`);
    return 2;
  }
}

// `node --test` discovers every file named `test-*.js` and runs it with no argument: that run is not a call of the tool.
const discoveredAsTest = Boolean(process.env.NODE_TEST_CONTEXT) && process.argv.length <= 2;
if (require.main === module && !discoveredAsTest) main(process.argv.slice(2)).then((code) => { process.exitCode = code; });

module.exports = { main, selectTests, dirtyBaselinePaths, resolveCommand, classifyFiles, parseFileList, runRestore, USAGE };
