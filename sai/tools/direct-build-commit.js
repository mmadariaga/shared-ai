#!/usr/bin/env node

'use strict';

// direct-build-commit — the git commits of one Direct Build run (sai/commands/direct-build/run.md).
//
//   stage-commit   one stage's temporary commit: stages exactly the owned paths it is given, pathspec-scoped and
//                  deletion-aware, refuses a path of the run's dirty baseline, and commits only those paths.
//   squash-open    opens the final squash: checks HEAD against the expected head, sets the foreign index entries aside
//                  (sai/policies/foreign-index-preservation.md), and soft-resets to the run's base.
//   squash-commit  commits the squash with the authored message and gives the foreign entries back.
//
// Exit codes: 0 = done; 1 = refused, with nothing changed by the refused call; 2 = usage or tooling error.

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const usageKit = require('./usage');

const DBC = 'node sai/tools/direct-build-commit.js';
const RECORD_NAME = 'sai-foreign-index';
const SQUASH_NAME = 'sai-direct-build-squash';

class ToolError extends Error {}
class Refusal extends Error {
  constructor(reason, message, details = {}) {
    super(message);
    this.reason = reason;
    this.details = details;
  }
}

// ---------------------------------------------------------------------------
// git
// ---------------------------------------------------------------------------

// Every path is a literal path: a name such as `pages/[id].js` must not match `pages/i.js` as a glob.
const GIT_ENV = { ...process.env, GIT_LITERAL_PATHSPECS: '1' };

function git(args, cwd, input, { literal = true } = {}) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', input, env: literal ? GIT_ENV : process.env, maxBuffer: 64 * 1024 * 1024 });
  // A git that exits before reading its stdin (a commit refused by a held index lock) breaks the pipe: it ran, so
  // its own exit status decides, not the write error.
  const ranAndExited = result.error && result.error.code === 'EPIPE' && typeof result.status === 'number';
  if (result.error && !ranAndExited) throw new ToolError(`git could not run: ${result.error.message}`);
  return result;
}

function gitOk(args, cwd, input) {
  const result = git(args, cwd, input);
  if (result.status !== 0) throw new ToolError(`git ${args[0]} failed: ${(result.stderr || '').trim() || `exit ${result.status}`}`);
  return result.stdout;
}

function head(cwd) {
  return gitOk(['rev-parse', '--verify', 'HEAD'], cwd).trim();
}

function resolveCommit(cwd, rev, flag) {
  const result = git(['rev-parse', '--verify', '--quiet', `${rev}^{commit}`], cwd);
  if (result.status !== 0) throw new ToolError(`${flag} names no commit: ${rev}`);
  return result.stdout.trim();
}

function gitPath(cwd, name) {
  return path.resolve(cwd, gitOk(['rev-parse', '--git-path', name], cwd).trim());
}

function nulList(text) {
  return text.split('\0').filter(Boolean);
}

function isTracked(cwd, target) {
  const result = git(['ls-files', '--error-unmatch', '--', target], cwd);
  if (result.status === 0) return true;
  if (result.status === 1) return false;
  throw new ToolError(`git ls-files failed for ${target}: ${(result.stderr || '').trim() || `exit ${result.status}`}`);
}

function isIgnored(cwd, target) {
  // check-ignore takes plain pathnames (no glob) and refuses the literal pathspec magic.
  const result = git(['check-ignore', '--quiet', '--', target], cwd, undefined, { literal: false });
  if (result.status === 0) return true;
  if (result.status === 1) return false;
  throw new ToolError(`git check-ignore failed for ${target}: ${(result.stderr || '').trim() || `exit ${result.status}`}`);
}

function inHead(cwd, target) {
  return git(['cat-file', '-e', `HEAD:${target}`], cwd).status === 0;
}

// ---------------------------------------------------------------------------
// inputs
// ---------------------------------------------------------------------------

function normalizePath(value) {
  return value.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
}

function readPathFile(file, flag) {
  let text;
  try { text = fs.readFileSync(path.resolve(file), 'utf8'); } catch (error) {
    throw new ToolError(`${flag} cannot be read: ${error.message}`);
  }
  const paths = [];
  for (const line of text.split(/\r?\n/)) {
    const value = normalizePath(line.trim());
    if (!value) continue;
    if (path.isAbsolute(value) || value.split('/').includes('..')) throw new ToolError(`${flag} holds a path outside the repository: ${line.trim()}`);
    if (!paths.includes(value)) paths.push(value);
  }
  return paths;
}

/** Unquotes one porcelain path: git C-quotes a path with special characters. */
function porcelainPath(raw) {
  if (!raw.startsWith('"')) return raw;
  const body = raw.slice(1, -1);
  const bytes = [];
  for (let i = 0; i < body.length; i += 1) {
    const char = body[i];
    if (char !== '\\') { bytes.push(...Buffer.from(char, 'utf8')); continue; }
    const next = body[i + 1];
    if (/[0-7]/.test(next)) { bytes.push(parseInt(body.slice(i + 1, i + 4), 8)); i += 3; continue; }
    const escapes = { n: 10, t: 9, '"': 34, '\\': 92, a: 7, b: 8, f: 12, r: 13, v: 11 };
    bytes.push(escapes[next] ?? next.charCodeAt(0));
    i += 1;
  }
  return Buffer.from(bytes).toString('utf8');
}

/** The paths of a `git status --porcelain` capture: both sides of a rename, a directory standing for its subtree. */
function readDirtyBaseline(file) {
  let text;
  try { text = fs.readFileSync(path.resolve(file), 'utf8'); } catch (error) {
    throw new ToolError(`--dirty-baseline cannot be read: ${error.message}`);
  }
  const paths = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.length < 4) continue;
    const entry = line.slice(3);
    const sides = entry.includes(' -> ') ? entry.split(' -> ') : [entry];
    for (const side of sides) paths.push(normalizePath(porcelainPath(side.trim())));
  }
  return paths.filter(Boolean);
}

function covers(dir, target) {
  return target === dir || target.startsWith(`${dir}/`) || dir.startsWith(`${target}/`);
}

// ---------------------------------------------------------------------------
// foreign-index preservation (sai/policies/foreign-index-preservation.md § Rule)
// ---------------------------------------------------------------------------

function indexEntry(cwd, target) {
  const out = gitOk(['ls-files', '-s', '-z', '--', target], cwd);
  const first = nulList(out)[0];
  if (!first) return 'deleted';
  const [meta] = first.split('\t');
  const [mode, oid] = meta.split(' ');
  return `${mode} ${oid}`;
}

function headEntry(cwd, target) {
  const out = gitOk(['ls-tree', '-z', 'HEAD', '--', target], cwd);
  const first = nulList(out)[0];
  if (!first) return 'absent';
  const [meta] = first.split('\t');
  const [mode, , oid] = meta.split(' ');
  return `${mode} ${oid}`;
}

function currentEntry(cwd, target) {
  const entry = indexEntry(cwd, target);
  return entry === 'deleted' ? 'absent' : entry;
}

function readRecord(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
  return lines.map((line) => {
    let entry;
    try { entry = JSON.parse(line); } catch { entry = null; }
    if (!entry || typeof entry.path !== 'string' || typeof entry.staged !== 'string' || typeof entry.head !== 'string') {
      throw new Refusal('pending-restore', `the pending foreign-index record ${file} holds a line this tool cannot read; restore it by hand`, { record: file });
    }
    return entry;
  });
}

/** Step 4-5 of the rule: give every entry back only when each still equals its recorded HEAD entry. */
function restore(cwd) {
  const file = gitPath(cwd, RECORD_NAME);
  if (!fs.existsSync(file)) return { status: 'none', paths: [] };
  const entries = readRecord(file);
  const differing = entries.filter((entry) => currentEntry(cwd, entry.path) !== entry.head).map((entry) => entry.path);
  if (differing.length) return { status: 'stopped', paths: differing, record: file };
  for (const entry of entries) {
    if (entry.staged === 'deleted') gitOk(['update-index', '--force-remove', '--', entry.path], cwd);
    else {
      const [mode, oid] = entry.staged.split(' ');
      gitOk(['update-index', '--add', '--cacheinfo', `${mode},${oid},${entry.path}`], cwd);
    }
  }
  fs.rmSync(file);
  return { status: 'restored', paths: entries.map((entry) => entry.path) };
}

/** Steps 1-3 of the rule: record first, then unstage the foreign entries. A pending record is restored first. */
function setAside(cwd, owned) {
  const pending = restore(cwd);
  if (pending.status === 'stopped') {
    throw new Refusal('pending-restore', `a pending foreign-index restore stopped: these entries changed after they were set aside: ${pending.paths.join(', ')}`, { paths: pending.paths, record: pending.record });
  }
  const staged = nulList(gitOk(['diff', '--cached', '--name-only', '-z', '--no-renames'], cwd));
  const foreign = staged.filter((target) => !owned.some((dir) => target === dir || target.startsWith(`${dir}/`)));
  if (!foreign.length) return [];
  const lines = foreign.map((target) => JSON.stringify({ path: target, staged: indexEntry(cwd, target), head: headEntry(cwd, target) }));
  fs.writeFileSync(gitPath(cwd, RECORD_NAME), `${lines.join('\n')}\n`, { flag: 'wx' });
  gitOk(['reset', '-q', '--', ...foreign], cwd);
  return foreign;
}

// ---------------------------------------------------------------------------
// verbs
// ---------------------------------------------------------------------------

/** Stages exactly the listed paths (pathspec-scoped, deletion-aware); an absent untracked path and an ignored untracked path are left out. */
function stagePaths(cwd, listed) {
  const paths = [];
  const omitted_ignored_paths = [];
  for (const target of listed) {
    const present = fs.existsSync(path.join(cwd, target));
    const tracked = isTracked(cwd, target);
    // A path neither on disk nor in the index or HEAD has nothing to commit, and naming it would fail the pathspec.
    if (!present && !tracked && !inHead(cwd, target)) continue;
    if (!tracked && present && isIgnored(cwd, target)) { omitted_ignored_paths.push(target); continue; }
    paths.push(target);
  }
  const addable = paths.filter((target) => fs.existsSync(path.join(cwd, target)) || isTracked(cwd, target));
  if (addable.length) gitOk(['add', '-A', '--', ...addable], cwd);
  return { paths, omitted_ignored_paths };
}

function stageCommit(cwd, { pathsFile, dirtyBaseline, subject }) {
  if (!subject || !subject.trim() || subject.includes('\n')) throw new ToolError('--subject takes one non-empty line');
  const listed = readPathFile(pathsFile, '--paths-file');
  const dirty = readDirtyBaseline(dirtyBaseline);
  const conflicting = listed.filter((target) => dirty.some((entry) => covers(entry, target)));
  if (conflicting.length) {
    throw new Refusal('dirty-baseline', `these owned paths were dirty before the run started, so the stage commit is refused: ${conflicting.join(', ')}`, { paths: conflicting });
  }
  const { paths, omitted_ignored_paths } = stagePaths(cwd, listed);
  const changed = paths.length ? nulList(gitOk(['diff', '--cached', '--name-only', '-z', '--no-renames', 'HEAD', '--', ...paths], cwd)) : [];
  if (!changed.length) throw new Refusal('nothing-to-commit', 'none of the owned paths differs from HEAD, so no stage commit was made', { omitted_ignored_paths });
  // --only commits these paths alone: an entry staged before the run stays staged and out of the commit.
  const commit = git(['commit', '--only', '-q', '-F', '-', '--', ...changed], cwd, `${subject.trim()}\n`);
  if (commit.status !== 0) throw new ToolError(`git commit failed: ${(commit.stderr || commit.stdout || '').trim() || `exit ${commit.status}`}`);
  return { ok: true, temp_head: head(cwd), paths: changed, omitted_ignored_paths };
}

function readPlanPaths(planFile) {
  let plan;
  try { plan = JSON.parse(fs.readFileSync(path.resolve(planFile), 'utf8')); } catch (error) {
    throw new ToolError(`--plan-file is not a readable plan: ${error.message}`);
  }
  if (!plan || plan.ok !== true || !Array.isArray(plan.owned_staging_paths)) throw new ToolError('--plan-file holds no plan (ok: true) of archive-plan.js plan');
  // The archive destination is owned as a whole: the change telemetry file staged there after archive joins the commit.
  const destination = typeof plan.archive_destination === 'string' && plan.archive_destination ? [plan.archive_destination] : [];
  return [...destination, ...plan.owned_staging_paths, ...(Array.isArray(plan.already_staged_deletions) ? plan.already_staged_deletions : [])].map(normalizePath);
}

function squashOpen(cwd, { base, expectHead, planFile }) {
  const squashFile = gitPath(cwd, SQUASH_NAME);
  const baseSha = resolveCommit(cwd, base, '--base');
  const expected = resolveCommit(cwd, expectHead, '--expect-head');
  const squashFrom = head(cwd);
  if (fs.existsSync(squashFile)) {
    const open = readSquashState(squashFile);
    // A squash is still open while HEAD sits on its base; once HEAD moved on, the record is stale and is dropped.
    if (open.base === squashFrom) {
      throw new Refusal('squash-open', `a squash is already open on ${open.base} (temporary commits reachable from ${open.squash_from}); commit it with squash-commit`, { squash_from: open.squash_from, state: squashFile });
    }
    fs.rmSync(squashFile);
  }
  if (squashFrom !== expected) {
    throw new Refusal('head-moved', `HEAD is ${squashFrom}, not the expected ${expected}: the squash is refused and nothing changed`, { squash_from: squashFrom });
  }
  if (git(['merge-base', '--is-ancestor', baseSha, squashFrom], cwd).status !== 0) {
    throw new Refusal('base-not-ancestor', `--base ${baseSha} is not an ancestor of HEAD ${squashFrom}: the squash is refused and nothing changed`, { squash_from: squashFrom });
  }
  const committed = baseSha === squashFrom ? [] : nulList(gitOk(['diff', '--name-only', '-z', '--no-renames', baseSha, squashFrom], cwd));
  const owned = [...new Set([...committed, ...readPlanPaths(planFile)])];
  const foreign = setAside(cwd, owned);
  const reset = git(['reset', '-q', '--soft', baseSha], cwd);
  if (reset.status !== 0) {
    restore(cwd);
    throw new ToolError(`git reset --soft failed, and the foreign entries were given back: ${(reset.stderr || '').trim() || `exit ${reset.status}`}`);
  }
  fs.writeFileSync(squashFile, `${JSON.stringify({ squash_from: squashFrom, base: baseSha })}\n`);
  return { ok: true, squash_from: squashFrom, base: baseSha, owned_paths: owned, foreign_paths: foreign };
}

function readSquashState(file) {
  try {
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (state && typeof state.base === 'string' && typeof state.squash_from === 'string') return state;
  } catch { /* unreadable */ }
  throw new ToolError(`the open-squash record ${file} cannot be read`);
}

function readArchiveSummary(reportFile) {
  let bytes;
  try { bytes = fs.readFileSync(path.resolve(reportFile)); } catch (error) {
    throw new ToolError(`--report cannot be read: ${error.message}`);
  }
  const validation = require('./worker-report-validator.js').validateBytes(bytes, 'auto', { command: 'archive', source: 'the report file' });
  if (!validation.ok || !validation.payload || validation.payload.status !== 'completed') {
    throw new Refusal('report-invalid', 'the report is not an accepted `completed` archive report', { errors: validation.errors || [] });
  }
  const message = validation.payload.summary;
  if (typeof message !== 'string' || !message.trim()) throw new Refusal('message-missing', 'the report carries no message in its summary');
  return message;
}

function squashCommit(cwd, { messageFile, report }) {
  if (Boolean(messageFile) === Boolean(report)) throw new ToolError('pass exactly one of --message-file and --report');
  const squashFile = gitPath(cwd, SQUASH_NAME);
  if (!fs.existsSync(squashFile)) throw new Refusal('no-open-squash', 'no squash is open: run squash-open first');
  const state = readSquashState(squashFile);
  if (head(cwd) !== state.base) {
    throw new Refusal('squash-stale', `HEAD is no longer the squash base ${state.base}, so the open squash is stale; nothing was committed`, { squash_from: state.squash_from });
  }
  let message;
  if (report) message = readArchiveSummary(report);
  else {
    try { message = fs.readFileSync(path.resolve(messageFile), 'utf8'); } catch (error) {
      throw new ToolError(`--message-file cannot be read: ${error.message}`);
    }
    if (!message.trim()) throw new Refusal('message-missing', 'the message file is empty');
  }
  const commit = git(['commit', '-q', '-F', '-'], cwd, message.endsWith('\n') ? message : `${message}\n`);
  if (commit.status !== 0) {
    throw new Refusal('commit-failed', `git commit failed, and the temporary commits stay reachable from ${state.squash_from} with the index as it is: ${(commit.stderr || commit.stdout || '').trim() || `exit ${commit.status}`}`, { squash_from: state.squash_from });
  }
  fs.rmSync(squashFile);
  const sha = head(cwd);
  const subject = gitOk(['log', '-1', '--format=%s', sha], cwd).trim();
  // The commit exists: a restore that cannot run is reported, never turned into a failed call.
  let restored;
  try { restored = restore(cwd); } catch (error) {
    restored = { status: 'stopped', paths: [], error: error.message, record: gitPath(cwd, RECORD_NAME) };
  }
  return { ok: true, sha, subject, squash_from: state.squash_from, restore: restored };
}

// ---------------------------------------------------------------------------
// usage
// ---------------------------------------------------------------------------

const USAGE = {
  subcommands: {
    'stage-commit': {
      usage: [`${DBC} stage-commit --paths-file <file> --dirty-baseline <file> --subject <subject> [--cwd <root>]`],
      notes: [
        '--paths-file holds the stage\'s owned paths, one repository-relative path per line, deletions included. --dirty-baseline is the',
        '`git status --porcelain` capture taken before the run. A listed path that the baseline names refuses the call with nothing staged.',
        'Stages the listed paths pathspec-scoped and deletion-aware (`git add -A -- <paths>`; never an unscoped -A, `.`, or -f), omits an',
        'ignored untracked path, and commits only those paths (`git commit --only`, hooks run): an entry staged before the run stays staged',
        'and out. Every path is a literal pathspec, so `pages/[id].js` names that file alone.',
        'Exit 0: {ok: true, temp_head, paths, omitted_ignored_paths}. Exit 1: {ok: false, reason, message}, reason dirty-baseline (with',
        'paths) or nothing-to-commit. Exit 2: {ok: false, error}, usage or tooling error.',
      ],
      examples: [`${DBC} stage-commit --paths-file /tmp/run/stage-paths.txt --dirty-baseline /tmp/run/baseline-dirty.txt --subject "wip(direct-build): stage-one of add-dark-mode" --cwd /path/to/project`],
      flags: { '--cwd': true, '--paths-file': true, '--dirty-baseline': true, '--subject': true },
      required: ['--paths-file', '--dirty-baseline', '--subject'],
    },
    'squash-open': {
      usage: [`${DBC} squash-open --base <sha> --expect-head <sha> --plan-file <file> [--cwd <root>]`],
      notes: [
        'Refuses, changing nothing, when HEAD is not --expect-head (the last temporary commit, or the base when there is none). The owned',
        'paths are every path of `git diff --name-only <base> <expect-head>` plus the plan file\'s archive_destination (a directory),',
        'owned_staging_paths, and already_staged_deletions (the plan of `archive-plan.js plan --output`). Any other staged entry is foreign:',
        'it is recorded in the file `git rev-parse --git-path sai-foreign-index` prints and unstaged',
        '(sai/policies/foreign-index-preservation.md); a pending record is restored first. Then runs `git reset --soft <base>` and records the open squash for squash-commit. A recorded open squash whose base is no longer HEAD is stale and is dropped. Every path is a literal pathspec, and hooks run.',
        'Exit 0: {ok: true, squash_from, base, owned_paths, foreign_paths}. Exit 1: {ok: false, reason, message}, reason head-moved (with',
        'squash_from), base-not-ancestor, squash-open (one is open on HEAD, with squash_from), or pending-restore (with paths). Exit 2:',
        'usage or tooling error (a failed soft reset gives the foreign entries back first).',
      ],
      examples: [`${DBC} squash-open --base 1a2b3c4 --expect-head 5d6e7f8 --plan-file /tmp/run/archive-plan.json --cwd /path/to/project`],
      flags: { '--cwd': true, '--base': true, '--expect-head': true, '--plan-file': true },
      required: ['--base', '--expect-head', '--plan-file'],
    },
    'squash-commit': {
      usage: [`${DBC} squash-commit (--report <file> | --message-file <file>) [--cwd <root>]`],
      notes: [
        '--report reads the message from the `summary` of an accepted `completed` archive report (worker-report-validator.js --command',
        'archive), the report of the archive worker\'s --archive-commit-message stretch; --message-file reads it from a file.',
        'Commits the open squash, then gives the foreign entries back. A failed commit leaves the index as it is, keeps the squash open, and',
        'names squash_from, from which the temporary commits stay reachable.',
        'Exit 0 once the commit exists: {ok: true, sha, subject, squash_from, restore: {status, paths}}, status restored, none, or stopped',
        '(an entry changed after it was set aside, or the record could not be applied: nothing is given back and the record stays for the',
        'next squash-open to restore). Exit 1: {ok: false, reason, message}, reason no-open-squash, squash-stale (HEAD left the base),',
        'report-invalid, message-missing, or commit-failed (with squash_from). Exit 2: usage or tooling error.',
      ],
      examples: [`${DBC} squash-commit --report /tmp/archive-reports/report-2.json --cwd /path/to/project`],
      flags: { '--cwd': true, '--report': true, '--message-file': true },
    },
  },
};

function main(argv, { stdout = process.stdout, stderr = process.stderr } = {}) {
  const guarded = usageKit.handle(USAGE, argv, { stdout, stderr });
  if (guarded !== null) return guarded;
  const print = (payload) => stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  const { subcommand, options } = usageKit.parse(USAGE, argv);
  const cwd = path.resolve(options.cwd ?? process.cwd());
  try {
    if (subcommand === 'stage-commit') print(stageCommit(cwd, { pathsFile: options['paths-file'], dirtyBaseline: options['dirty-baseline'], subject: options.subject }));
    else if (subcommand === 'squash-open') print(squashOpen(cwd, { base: options.base, expectHead: options['expect-head'], planFile: options['plan-file'] }));
    else print(squashCommit(cwd, { messageFile: options['message-file'], report: options.report }));
    return 0;
  } catch (error) {
    if (error instanceof Refusal) { print({ ok: false, reason: error.reason, message: error.message, ...error.details }); return 1; }
    if (error instanceof ToolError) { print({ ok: false, error: error.message }); return 2; }
    throw error;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { main, USAGE, stageCommit, stagePaths, squashOpen, squashCommit, readPathFile, readDirtyBaseline, covers, RECORD_NAME, SQUASH_NAME };
