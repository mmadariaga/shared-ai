#!/usr/bin/env node
'use strict';

// Mechanical evidence only. Git mutations and semantic decisions stay with the caller.
const fs = require('node:fs');
const path = require('node:path');
const usageKit = require('./usage');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { performance } = require('node:perf_hooks');
const { validateText, parsePayloadText } = require('./worker-report-validator');
const { makeTempDir, removeInside, harnessFromInstalledPath } = require('./temp-root');
const { dirtyBaselinePaths } = require('./test-select');

const RECORD = /^docs\/(adr|ddr)\/(\d{4})([a-z]*)-(.+)\.md$/;
const MARKER = /^(<{7,}|={7,}|>{7,}|\|{7,})(?: .*)?\r?$/m;
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const split0 = value => value.split('\0').filter(Boolean);
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;

function git(cwd, args, optional = false, extra = {}) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...extra });
  if (result.error || result.status !== 0 && !optional) {
    throw new Error(`git ${args[0]}: ${result.error?.message || result.stderr.trim() || `exit ${result.status}`}`);
  }
  return result.status === 0 ? result.stdout : null;
}

function localPath(cwd, name) {
  if (typeof name !== 'string' || !name || name.includes('\0') || name.includes('\\') || path.isAbsolute(name)
      || name.split('/').some(part => part === '..' || part === '.git')) throw new Error(`unsafe repository path: ${name}`);
  const resolved = path.resolve(cwd, name);
  const relative = path.relative(cwd, resolved);
  if (relative.startsWith('..' + path.sep) || relative === '..') throw new Error(`outside repository: ${name}`);
  // Refuse traversal through symlinked directories. Symlink files are hashed, never followed.
  let parent = path.dirname(resolved);
  while (parent !== cwd) {
    if (fs.existsSync(parent) && fs.lstatSync(parent).isSymbolicLink()) throw new Error(`symlink directory: ${name}`);
    parent = path.dirname(parent);
  }
  return resolved;
}

function fileState(cwd, name) {
  const filename = localPath(cwd, name);
  try {
    const stat = fs.lstatSync(filename);
    if (stat.isSymbolicLink()) return { type: 'symlink', hash: hash(fs.readlinkSync(filename)) };
    if (stat.isDirectory()) return { type: 'directory', hash: directoryHash(filename) };
    return { type: 'file', mode: stat.mode & 0o777, hash: hash(fs.readFileSync(filename)) };
  } catch (error) {
    if (error.code === 'ENOENT') return { type: 'absent' };
    throw error;
  }
}

function directoryHash(directory) {
  // Gitlinks can contain files not enumerated by the parent index. Hash their
  // content rather than treating an unchanged directory entry as valid evidence.
  const entries = fs.readdirSync(directory).filter(name => name !== '.git').sort(compare).map(name => {
    const filename = path.join(directory, name); const stat = fs.lstatSync(filename);
    if (stat.isSymbolicLink()) return [name, 'symlink', hash(fs.readlinkSync(filename))];
    if (stat.isDirectory()) return [name, 'directory', directoryHash(filename)];
    return [name, 'file', stat.mode & 0o777, hash(fs.readFileSync(filename))];
  });
  return hash(JSON.stringify(entries));
}

function operations(cwd) {
  const result = {};
  for (const name of ['MERGE_HEAD', 'REBASE_HEAD', 'rebase-merge', 'rebase-apply']) {
    const filename = git(cwd, ['rev-parse', '--git-path', name]).trim();
    const absolute = path.resolve(cwd, filename);
    result[name] = fs.existsSync(absolute)
      ? fs.statSync(absolute).isDirectory() ? 'present' : hash(fs.readFileSync(absolute)) : null;
  }
  return result;
}

function state(cwd, dependencies) {
  const result = { repository: git(cwd, ['rev-parse', '--show-toplevel']).trim() };
  // Native resolution expands Windows 8.3 aliases (e.g. RUNNER~1); the JS
  // realpath implementation can retain them even when Git returns the long name.
  const cwdRoot = fs.realpathSync.native(cwd);
  const repositoryRoot = fs.realpathSync.native(result.repository);
  if (path.relative(cwdRoot, repositoryRoot) !== '') throw new Error(`--cwd must be the repository root (cwd: ${cwdRoot}; git root: ${repositoryRoot})`);
  for (const dependency of dependencies) {
    if (dependency === 'head') result.head = git(cwd, ['rev-parse', '--verify', 'HEAD']).trim();
    else if (dependency === 'index') result.index = hash(git(cwd, ['ls-files', '--stage', '-z']));
    else if (dependency === 'refs') result.refs = hash(git(cwd, ['for-each-ref', '--format=%(refname)%00%(objectname)', 'refs/heads/', 'refs/remotes/']));
    else if (dependency === 'operations') result.operations = operations(cwd);
    else if (dependency === 'tree') {
      const names = [...new Set(split0(git(cwd, ['ls-files', '-c', '-o', '--exclude-standard', '-z'])))].sort(compare);
      result.tree = hash(JSON.stringify(names.map(name => [name, fileState(cwd, name)])));
    } else if (dependency.startsWith('path:')) result[dependency] = fileState(cwd, dependency.slice(5));
    else throw new Error(`unknown dependency: ${dependency}`);
  }
  return result;
}

function fact(cwd, action, dependencies, collect) {
  const before = state(cwd, dependencies);
  const data = collect();
  const after = state(cwd, dependencies);
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error(`${action}: state changed during collection; recapture`);
  return { version: 1, action, outcome: 'success', dependencies, state: after, data };
}

function valid(cwd, receipt, readState = state) {
  if (receipt?.version !== 1 || !Array.isArray(receipt.dependencies) || !receipt.state) {
    return { outcome: 'failure', changed_dependencies: ['receipt'] };
  }
  const current = readState(cwd, receipt.dependencies);
  const changed = [...new Set([...Object.keys(current), ...Object.keys(receipt.state)])]
    .filter(key => JSON.stringify(current[key]) !== JSON.stringify(receipt.state[key]));
  return { outcome: changed.length ? 'failure' : 'success', changed_dependencies: changed };
}

function inProgress(cwd) {
  const op = operations(cwd);
  return { merge_in_progress: op.MERGE_HEAD !== null,
    rebase_in_progress: op['rebase-merge'] !== null || op['rebase-apply'] !== null };
}

// Closing facts: what is staged, what is still unmerged, and where HEAD stands.
function status(cwd) {
  return fact(cwd, 'status', ['head', 'index', 'operations'], () => ({
    head: git(cwd, ['rev-parse', '--verify', 'HEAD']).trim(),
    head_subject: git(cwd, ['log', '-1', '--format=%s']).trim(),
    current_branch: git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']).trim(),
    staged: split0(git(cwd, ['diff', '--cached', '--name-only', '-z'])).sort(compare),
    unmerged: split0(git(cwd, ['diff', '--name-only', '--diff-filter=U', '-z'])).sort(compare),
    ...inProgress(cwd) }));
}

// Unmerged local branches, plus the current branch's upstream and each remote's default
// branch when `HEAD` does not hold them yet. Local refs only: nothing is fetched, and a
// missing upstream or remote adds nothing.
function candidateBranches(cwd) {
  const refs = ['refs/heads/'];
  const upstream = git(cwd, ['rev-parse', '--symbolic-full-name', '@{upstream}'], true)?.trim();
  if (upstream?.startsWith('refs/remotes/')) refs.push(upstream);
  for (const head of (git(cwd, ['for-each-ref', '--format=%(refname)', 'refs/remotes/*/HEAD'], true) ?? '').split('\n').filter(Boolean)) {
    const target = git(cwd, ['symbolic-ref', '-q', head], true)?.trim();
    if (target) refs.push(target);
  }
  const found = new Map();
  for (const line of git(cwd, ['for-each-ref', '--no-merged=HEAD', '--format=%(refname)%00%(refname:short)%00%(committerdate:iso-strict)', ...refs])
    .trimEnd().split('\n').filter(Boolean)) {
    const [ref, name, timestamp] = line.split('\0');
    if (!/^refs\/remotes\/[^/]+\/HEAD$/.test(ref)) found.set(ref, { name, ref, timestamp });
  }
  return [...found.values()].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp) || compare(a.name, b.name));
}

// Stable identity of the worktree: the same folder yields the same id whatever its letter case
// (Windows) or separators. The run-state slot of the card is keyed by it, so two worktrees
// integrating the same branch never share a slot.
function worktreeId(cwd) {
  const toplevel = fs.realpathSync.native(git(cwd, ['rev-parse', '--show-toplevel']).trim());
  const normalized = toplevel.replace(/\\/g, '/');
  return hash(process.platform === 'win32' ? normalized.toLowerCase() : normalized).slice(0, 16);
}

const USAGE_LINE = 'Usage: /sai-merge [<branch>] [--rebase|--squash]';
const METHOD_OPTIONS = ['merge', 'rebase', 'squash'];

// The invocation string `[<branch>] [--rebase|--squash]`: the parse verdict, the
// branch and its full ref, the method a flag gives (`--squash` wins over
// `--rebase`), and the start questions the arguments leave open, in order.
function startArguments(cwd, value, dirty, candidates) {
  const tokens = String(value ?? '').trim().split(/\s+/).filter(Boolean);
  const branches = tokens.filter(token => !token.startsWith('-'));
  const unknown = tokens.filter(token => token.startsWith('-') && !['--rebase', '--squash'].includes(token));
  const refuse = cause => ({ verdict: 'refused', message: `Cannot start /sai-merge: ${cause}. ${USAGE_LINE}` });
  if (unknown.length) return refuse(`unknown option ${unknown[0]}`);
  if (branches.length > 1) return refuse(`more than one branch (${branches.join(', ')})`);
  const branch = branches[0] ?? null;
  const method = tokens.includes('--squash') ? 'squash' : tokens.includes('--rebase') ? 'rebase' : null;
  const tracked = dirty.filter(entry => entry.status !== '??' && entry.status !== '!!');
  const autoStash = (git(cwd, ['config', '--bool', 'rebase.autoStash'], true) ?? '').trim() === 'true';
  const openQuestions = [];
  if (!branch) openQuestions.push({ id: 'branch', candidates });
  if (!method) openQuestions.push({ id: 'method', options: METHOD_OPTIONS });
  if (!autoStash && tracked.some(entry => entry.status[1] !== ' ')) openQuestions.push({ id: 'autostash' });
  return { verdict: 'ok', branch,
    source_ref: branch === null ? null : branch.startsWith('origin/') ? `refs/remotes/${branch}` : `refs/heads/${branch}`,
    method, open_questions: openQuestions,
    staged: tracked.filter(entry => ![' ', '?', '!'].includes(entry.status[0])).map(entry => entry.path) };
}

function preflight(cwd, argumentsValue = '') {
  return fact(cwd, 'preflight', ['head', 'index', 'refs', 'operations', 'tree'], () => {
    const entries = split0(git(cwd, ['status', '--porcelain=v1', '-z']));
    const dirty = [];
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      dirty.push({ status: entry.slice(0, 2), path: entry.slice(3),
        ...(entry.slice(0, 2).match(/[RC]/) ? { original_path: entries[++i] } : {}) });
    }
    const candidates = candidateBranches(cwd);
    return { worktree_id: worktreeId(cwd), current_branch: git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']).trim(), dirty, candidates, ...inProgress(cwd),
      arguments: startArguments(cwd, argumentsValue, dirty, candidates) };
  });
}

function nameStatus(cwd, args) {
  const fields = split0(git(cwd, ['diff', '--name-status', '-z', ...args]));
  const entries = [];
  for (let i = 0; i < fields.length;) {
    const status = fields[i++];
    const name = fields[i++];
    if (!name) throw new Error('incomplete name-status output');
    if (/^[RC]/.test(status)) entries.push({ status, original_path: name, path: fields[i++] });
    else entries.push({ status, path: name });
  }
  return entries;
}

// The current branch's upstream, and how many of the commits a rebase or squash
// rewrites the upstream already holds: those need a force push afterwards.
function upstreamFacts(cwd, method, targetSha, base) {
  const ref = git(cwd, ['rev-parse', '--symbolic-full-name', '@{upstream}'], true)?.trim() || null;
  const range = [`${base}..${targetSha}`];
  const rewritten = method === 'rebase' ? git(cwd, ['rev-list', ...range]).split('\n').filter(Boolean) : [];
  const unpublished = ref && rewritten.length ? git(cwd, ['rev-list', ...range, `^${ref}`]).split('\n').filter(Boolean) : rewritten;
  const shared = ref ? rewritten.length - unpublished.length : 0;
  return { ref, rewritten_commits: rewritten.length, shared_with_upstream: shared, force_push_needed: shared > 0 };
}

function provenance(cwd, sourceRef, method, squash) {
  if (!/^refs\/(heads|remotes\/[^/]+)\/.+/.test(sourceRef) || sourceRef.includes('\0')) throw new Error('full branch source_ref required');
  if (!['merge', 'rebase'].includes(method) || !['yes', 'no', 'not-applicable'].includes(squash)
      || method === 'merge' && squash !== 'not-applicable' || method === 'rebase' && squash === 'not-applicable') throw new Error('invalid method/squash');
  // One call validates the exact ref before capturing: format, existence, commit.
  git(cwd, ['check-ref-format', sourceRef]);
  git(cwd, ['show-ref', '--verify', '--quiet', sourceRef]);
  return fact(cwd, 'provenance', ['head', 'refs', 'index', 'operations'], () => {
    const targetSha = git(cwd, ['rev-parse', '--verify', 'HEAD']).trim();
    const sourceSha = git(cwd, ['rev-parse', '--verify', `${sourceRef}^{commit}`]).trim();
    const base = git(cwd, ['merge-base', targetSha, sourceSha]).trim();
    const added = nameStatus(cwd, ['--diff-filter=A', '--find-renames', '--find-copies', '--find-copies-harder', base, sourceSha, '--', 'docs/adr/', 'docs/ddr/']);
    const rules = sha => nameStatus(cwd, ['--diff-filter=AM', base, sha, '--', 'openspec/specs/', 'docs/adr/', 'docs/ddr/']).map(item => item.path);
    return { target_sha: targetSha, source_ref: sourceRef, source_sha: sourceSha, merge_base: base, method, squash,
      source_introduced_records: added.filter(item => item.status === 'A' && RECORD.test(item.path)
        && !/\/0000-INDEX\.md$/.test(item.path)).map(item => item.path),
      target_rules: rules(targetSha), source_rules: rules(sourceSha),
      upstream: upstreamFacts(cwd, method, targetSha, base) };
  });
}

const SOURCE_REF = /^refs\/(heads|remotes\/[^/]+)\/.+/;
// Predicted stops on one file at which the card recommends a squash over a rebase.
const REPEATED_STOPS = 3;

// One `git merge-tree --write-tree` step. It writes objects only: no working tree, index, or ref changes.
function mergeTree(cwd, ours, theirs, base) {
  const args = ['merge-tree', '--write-tree', '-z', '--name-only', '--no-messages', ...(base ? [`--merge-base=${base}`] : []), ours, theirs];
  const run = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (run.error || run.status !== 0 && run.status !== 1) {
    throw new Error(`git merge-tree --write-tree: ${run.error?.message || run.stderr.trim() || `exit ${run.status}`}`);
  }
  const [tree, ...names] = run.stdout.split('\0').filter(Boolean);
  return { tree, conflicted: run.status === 1, files: [...new Set(names)].sort(compare) };
}

// The tree the next replayed commit starts from after a predicted stop: the merged tree, with the current
// tip's version (`ours`, the upstream side) of each conflicted file, which is how the whole-side shortcut
// resolves a stop, so later commits that change the same lines stop again. Built in a temporary index,
// never the real one.
function takeTipVersions(cwd, indexFile, tree, tip, files) {
  const env = { ...process.env, GIT_INDEX_FILE: indexFile };
  const lines = files.map(name => {
    const entry = split0(git(cwd, ['ls-tree', '-z', '--full-tree', tip, '--', name])).map(line => {
      const [meta, entryPath] = [line.slice(0, line.indexOf('\t')), line.slice(line.indexOf('\t') + 1)];
      const [mode, type, oid] = meta.split(' ');
      return { mode, type, oid, path: entryPath };
    }).find(item => item.path === name && item.type !== 'tree');
    return entry ? `${entry.mode} ${entry.oid}\t${name}\0` : `0 ${'0'.repeat(tree.length)}\t${name}\0`;
  });
  git(cwd, ['read-tree', tree], false, { env });
  git(cwd, ['update-index', '-z', '--index-info'], false, { env, input: lines.join('') });
  return git(cwd, ['write-tree'], false, { env }).trim();
}

// The commits `git rebase` would replay onto the source, oldest first, and the one merge or squash step.
function replayedSteps(cwd, method, targetSha, sourceSha, base) {
  if (method === 'merge') return [{ commit: sourceSha, subject: 'merge of the source branch', parent: null }];
  if (method === 'squash') {
    const own = git(cwd, ['rev-list', '--count', `${base}..${targetSha}`]).trim();
    return base === targetSha ? [] : [{ commit: targetSha, subject: `squash of ${own} commits`, parent: base }];
  }
  return split0(git(cwd, ['log', '-z', '--reverse', '--no-merges', '--cherry-pick', '--right-only', '--format=%H%x1f%P%x1f%s', `${sourceSha}...${targetSha}`]))
    .map(record => {
      const [commit, parents, subject] = record.split('\x1f');
      if (!parents) throw new Error(`root commit ${commit} cannot be replayed`);
      return { commit, subject, parent: parents };
    });
}

// The files with REPEATED_STOPS or more predicted stops, most stops first.
function repeatedFiles(stops) {
  const counts = new Map();
  for (const file of stops.flatMap(stop => stop.files)) counts.set(file, (counts.get(file) || 0) + 1);
  return [...counts].filter(([, count]) => count >= REPEATED_STOPS)
    .sort((a, b) => b[1] - a[1] || compare(a[0], b[0])).map(([file, count]) => ({ path: file, stops: count }));
}

function predictStops(cwd, sourceRef, method, indexFile) {
  const targetSha = git(cwd, ['rev-parse', '--verify', 'HEAD']).trim();
  const sourceSha = git(cwd, ['rev-parse', '--verify', `${sourceRef}^{commit}`]).trim();
  const base = git(cwd, ['merge-base', targetSha, sourceSha]).trim();
  const steps = replayedSteps(cwd, method, targetSha, sourceSha, base);
  const stops = [];
  let tip = sourceSha;
  try {
    steps.forEach((step, position) => {
      const merged = method === 'merge' ? mergeTree(cwd, targetSha, sourceSha) : mergeTree(cwd, tip, step.commit, step.parent);
      if (merged.conflicted) stops.push({ position: position + 1, commit: step.commit, subject: step.subject, files: merged.files });
      tip = merged.conflicted && method !== 'merge' ? takeTipVersions(cwd, indexFile, merged.tree, tip, merged.files) : merged.tree;
    });
  } finally { fs.rmSync(indexFile, { force: true }); }
  return { status: 'ok', method, target_sha: targetSha, source_sha: sourceSha, merge_base: base, replayed: steps.length,
    predicted_stops: stops.length, repeated_files: repeatedFiles(stops), repeated_threshold: REPEATED_STOPS, stops };
}

// The pre-launch prediction of the stops, advisory: hooks, autostash, and rerere can change what git does.
// It writes its detail to a private file under the SAI temp root, because the run directory does not exist yet.
// A simulation that cannot run (git without `merge-tree --write-tree`, a failure) is `not-applicable`.
function simulate(cwd, sourceRef, method, harness) {
  if (typeof sourceRef !== 'string' || !SOURCE_REF.test(sourceRef) || sourceRef.includes('\0')) throw new Error('full branch source_ref required');
  if (!['merge', 'rebase', 'squash'].includes(method)) throw new Error('simulate --method must be merge, rebase, or squash');
  const chosen = harness || harnessFromInstalledPath(__filename);
  const dir = makeTempDir(chosen, 'merge-simulation-');
  let result;
  try {
    result = fact(cwd, 'simulate', ['head', 'refs', 'index', 'operations'], () => {
      try { return predictStops(cwd, sourceRef, method, path.join(dir, 'index.tmp')); }
      catch (error) { return { status: 'unavailable', method, reason: error.message }; }
    });
  } catch (error) { removeInside(chosen, dir); throw error; }
  if (result.data.status !== 'ok') {
    removeInside(chosen, dir);
    return { ...result, outcome: 'not-applicable' };
  }
  const record = path.join(dir, 'simulation.json');
  fs.writeFileSync(record, JSON.stringify(result), { flag: 'wx', mode: 0o600 });
  const { stops, ...summary } = result.data;
  return { ...result, data: summary, record, record_hash: hash(fs.readFileSync(record)) };
}

// Offsets are bytes (latin1 gives one JS character per byte), including marker lines.
function regions(bytes) {
  const text = bytes.toString('latin1');
  const lines = [...text.matchAll(/[^\n]*\n|[^\n]+$/g)];
  const result = [];
  let start = null;
  let width = 0;
  let separator = false;
  let ancestor = false;
  for (const line of lines) {
    const value = line[0].replace(/\r?\n$/, '');
    const marker = /^(<{7,}|={7,}|>{7,}|\|{7,})(?: .*)?$/.exec(value);
    if (!marker) continue;
    const token = marker[1];
    if (token[0] === '<') {
      if (start !== null) throw new Error('nested conflict markers');
      start = line.index; width = token.length; separator = false; ancestor = false;
    } else if (start === null || token.length !== width) throw new Error('malformed conflict markers');
    else if (token[0] === '|') {
      if (ancestor || separator) throw new Error('malformed ancestor marker');
      ancestor = true;
    } else if (token[0] === '=') {
      if (separator) throw new Error('duplicate separator');
      separator = true;
    } else {
      if (!separator) throw new Error('missing separator');
      result.push({ start, end: line.index + line[0].length }); start = null;
    }
  }
  if (start !== null) throw new Error('unterminated conflict');
  return result;
}

// The sides Git wrote between one region's markers, as latin1 (one character per byte).
function regionSides(bytes, region) {
  const body = bytes.subarray(region.start, region.end).toString('latin1');
  const lines = [...body.matchAll(/[^\n]*\n|[^\n]+$/g)];
  const start = lines[0][0].length;
  const ancestor = lines.find(line => /^\|{7,}(?: |\r?\n|$)/.test(line[0]));
  const separator = lines.find(line => /^={7,}\r?(?:\n|$)/.test(line[0]));
  const finish = lines[lines.length - 1].index;
  if (!separator) throw new Error('missing captured separator');
  return { ours: body.slice(start, ancestor?.index ?? separator.index),
    base: ancestor ? body.slice(ancestor.index + ancestor[0].length, separator.index) : null,
    theirs: body.slice(separator.index + separator[0].length, finish) };
}

const lineCount = text => (text.match(/\n/g) || []).length + (text && !text.endsWith('\n') ? 1 : 0);

// The conflict signature of one file: its path, its conflict category, and the number and line
// counts of its regions (ours and theirs, the base version excluded because Git writes it only in
// some conflict styles). Region text is left out, so a conflict that repeats with regenerated
// content keeps its signature. `id` is the sha256 of that shape, the value a saved procedure is
// matched by; the tool, never a model, decides whether two stops share it.
function conflictSignature(file, bytes) {
  const region_lines = bytes ? file.regions.map(region => {
    const sides = regionSides(bytes, region);
    return [lineCount(sides.ours), lineCount(sides.theirs)];
  }) : [];
  return { path: file.path, category: file.category, regions: region_lines.length, region_lines,
    id: hash(JSON.stringify([file.path, file.category, region_lines])) };
}

function stageSplice(file, stage) {
  const bytes = Buffer.from(file.before, 'base64');
  const parts = []; let cursor = 0;
  for (const region of file.regions) {
    const sides = regionSides(bytes, region);
    parts.push(bytes.subarray(cursor, region.start), Buffer.from(stage === 2 ? sides.ours : sides.theirs, 'latin1')); cursor = region.end;
  }
  parts.push(bytes.subarray(cursor));
  return Buffer.concat(parts);
}

// Containment indicators: evidence the coordinator weighs to decide whether the change a stop
// replays (git's stage 3) is already on the other side (stage 2). They decide nothing.
const SCAN_LIMIT = 500;
const RANGE_DIFF_PAIRS = 10000;
const RANGE_DIFF_LINE = /^\s*(?:-|\d+):\s+(?:([0-9a-f]+)|-+)\s+([=!<>])\s+(?:-|\d+):\s+(?:([0-9a-f]+)|-+)\s/;

function commitList(cwd, range, name) {
  return git(cwd, ['log', '--no-merges', '--format=%H%x00%s', '-n', String(SCAN_LIMIT), ...range, ...(name ? ['--', name] : [])]).split('\n')
    .filter(Boolean).map(line => { const [sha, subject] = line.split('\0'); return { sha, subject }; });
}

function patchIds(cwd, range) {
  const log = spawnSync('git', ['log', '--no-merges', '-p', '--no-color', '--no-ext-diff', '--no-textconv', '--format=commit %H', '-n', String(SCAN_LIMIT), ...range],
    { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (log.error || log.status !== 0) return null;
  const ids = spawnSync('git', ['patch-id', '--stable'], { cwd, input: log.stdout, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (ids.error || ids.status !== 0) return null;
  const result = new Map();
  for (const line of ids.stdout.split('\n').filter(Boolean)) {
    const [id, sha] = line.split(' ');
    result.set(sha, id);
  }
  return result;
}

// The `onto` and original head of the rebase in progress, read from the state git keeps (`rebase-merge/`, or
// `rebase-apply/`), or null when neither names both.
function rebaseState(cwd) {
  for (const dir of ['rebase-merge', 'rebase-apply']) {
    const read = name => {
      const where = git(cwd, ['rev-parse', '--git-path', `${dir}/${name}`], true)?.trim();
      try { return where ? fs.readFileSync(path.resolve(cwd, where), 'utf8').trim() || null : null; } catch { return null; }
    };
    const onto = read('onto');
    const origHead = read('orig-head');
    if (onto && origHead) return { onto, orig_head: origHead };
  }
  return null;
}

const HISTORY_CACHE = 'history-facts.json';

// The history facts of the upstream range, computed once per rebase: one cache file in the run directory (the
// directory of the `--record` file), keyed by the rebase's `onto` and original head and the range itself. A missing,
// unreadable, or differently keyed cache recomputes the facts; a cache that cannot be written is skipped. Neither ever
// fails the capture.
function historyFacts(cwd, upstreamRange, key, cacheDir) {
  const file = key && cacheDir ? path.join(cacheDir, HISTORY_CACHE) : null;
  const wanted = key && { ...key, upstream_range: upstreamRange[0] };
  let cached = null;
  if (file) {
    try {
      const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (stored?.version === 1 && JSON.stringify(stored.key) === JSON.stringify(wanted) && Array.isArray(stored.upstream)) cached = stored;
    } catch { cached = null; }
  }
  const history = cached
    ? { upstream: cached.upstream, upstreamIds: cached.upstream_ids === null ? null : new Map(Object.entries(cached.upstream_ids)), touching: new Map(Object.entries(cached.touching ?? {})), reused: true }
    : { upstream: commitList(cwd, upstreamRange), upstreamIds: patchIds(cwd, upstreamRange), touching: new Map(), reused: false };
  history.touchingOf = name => {
    if (!history.touching.has(name)) {
      history.touching.set(name, commitList(cwd, upstreamRange, name).map(item => item.sha));
      history.save();
    }
    return history.touching.get(name);
  };
  history.save = () => {
    if (!file) return;
    const stored = { version: 1, key: wanted, upstream: history.upstream, upstream_ids: history.upstreamIds && Object.fromEntries(history.upstreamIds), touching: Object.fromEntries(history.touching) };
    try { fs.writeFileSync(file, JSON.stringify(stored)); } catch { /* an unwritable cache only costs a recomputation */ }
  };
  if (!history.reused) history.save();
  return history;
}

// The commit-level facts of one stop, or null when no other side can be named. During a rebase the other side is the
// upstream range `base..onto`: `HEAD` would add the copies of the branch's own commits that the rebase already replayed.
function incomingFacts(cwd, cacheDir = null) {
  const rev = name => git(cwd, ['rev-parse', '--verify', '--quiet', `${name}^{commit}`], true)?.trim() || null;
  const merging = rev('MERGE_HEAD');
  const replayed = merging ? null : rev('REBASE_HEAD');
  const tip = merging || replayed || rev('CHERRY_PICK_HEAD');
  const rebase = replayed ? rebaseState(cwd) : null;
  const upstreamTip = rebase?.onto ?? 'HEAD';
  const base = tip && (git(cwd, ['merge-base', upstreamTip, tip], true)?.trim() || null);
  if (!base) return null;
  const incomingRange = merging ? [`${base}..${tip}`] : [`${tip}^!`];
  const upstreamRange = [`${base}..${upstreamTip}`];
  const history = historyFacts(cwd, upstreamRange, rebase, cacheDir);
  const incoming = commitList(cwd, incomingRange);
  const upstream = history.upstream;
  const incomingIds = patchIds(cwd, incomingRange);
  const upstreamIds = history.upstreamIds;
  const pairs = new Map();
  if (incoming.length && upstream.length && incoming.length * upstream.length <= RANGE_DIFF_PAIRS) {
    const out = git(cwd, ['range-diff', '--no-color', ...incomingRange, ...upstreamRange], true) ?? '';
    const full = (prefix, list) => prefix && list.find(item => item.sha.startsWith(prefix))?.sha;
    for (const line of out.split('\n')) {
      const match = RANGE_DIFF_LINE.exec(line);
      const left = match && full(match[1], incoming);
      const right = match && full(match[3], upstream);
      if (left && right) pairs.set(left, { upstream: right.slice(0, 12), status: match[2] });
    }
  }
  const matches = new Map(incoming.map(item => {
    const id = incomingIds?.get(item.sha);
    return [item.sha, { sha: item.sha.slice(0, 12), subject: item.subject,
      patch_id: id ? upstream.filter(other => upstreamIds?.get(other.sha) === id).map(other => other.sha.slice(0, 12)) : [],
      same_subject: upstream.filter(other => other.subject === item.subject).map(other => other.sha.slice(0, 12)),
      range_diff: pairs.get(item.sha) ?? null }];
  }));
  return { operation: merging ? 'merge' : replayed ? 'rebase' : 'cherry-pick', incoming_tip: tip.slice(0, 12), merge_base: base.slice(0, 12),
    upstream_tip: upstreamTip === 'HEAD' ? 'HEAD' : upstreamTip.slice(0, 12), history_reused: history.reused,
    incoming_scanned: incoming.length, upstream_scanned: upstream.length,
    truncated: incoming.length >= SCAN_LIMIT || upstream.length >= SCAN_LIMIT, incomingRange, upstreamRange, matches, history };
}

// What the replayed change does to one file against the other side's version: how many of the
// lines it adds already exist there, and how many it removes are already gone.
function lineIndicators(cwd, file) {
  const oid = stage => file.stages.find(item => item.stage === stage)?.oid;
  if (!oid(1) || !oid(2) || !oid(3)) return null;
  const blob = id => spawnSync('git', ['cat-file', 'blob', id], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const other = blob(oid(2));
  const diff = git(cwd, ['diff', '--no-color', '--no-ext-diff', '--no-textconv', '-U0', oid(1), oid(3)], true);
  if (other.status !== 0 || diff === null) return null;
  const counts = new Map();
  for (const line of lineList(other.stdout)) { const key = line.replace(/\r?\n$/, ''); counts.set(key, (counts.get(key) || 0) + 1); }
  const take = key => { const left = counts.get(key) || 0; if (left) counts.set(key, left - 1); return left > 0; };
  const added = []; const removed = [];
  for (const line of diff.split('\n')) {
    if (/^(\+\+\+|---) /.test(line) || !/^[+-]/.test(line)) continue;
    const text = line.slice(1).replace(/\r$/, '');
    if (text.trim()) (line[0] === '+' ? added : removed).push(text);
  }
  const missing = added.filter(text => !take(text));
  const still = removed.filter(text => (counts.get(text) || 0) > 0);
  const clip = items => items.slice(0, 50).map(text => text.length > 200 ? text.slice(0, 200) + '…' : text);
  return { added: added.length, present_on_other_side: added.length - missing.length, missing: clip(missing),
    removed: removed.length, still_on_other_side: still.length, still: clip(still) };
}

function fileContainment(cwd, facts, file) {
  const touching = new Set(commitList(cwd, facts.incomingRange, file.path).map(item => item.sha));
  return { incoming: [...facts.matches].filter(([sha]) => touching.has(sha)).map(([, entry]) => entry),
    upstream_touching: facts.history.touchingOf(file.path).map(sha => sha.slice(0, 12)),
    lines: lineIndicators(cwd, file) };
}

// The bounded form printed on stdout; the record keeps the complete lists.
function containmentSummary(entry) {
  if (!entry) return entry;
  const lines = entry.lines && { added: entry.lines.added, present_on_other_side: entry.lines.present_on_other_side,
    removed: entry.lines.removed, still_on_other_side: entry.lines.still_on_other_side, missing: entry.lines.missing.slice(0, 3) };
  return { incoming_total: entry.incoming.length, incoming: entry.incoming.slice(0, 5).map(item => ({ sha: item.sha, subject: item.subject,
    patch_id: item.patch_id.length > 0, same_subject: item.same_subject.length > 0, range_diff: item.range_diff?.status ?? null })),
    upstream_touching: entry.upstream_touching.length, lines };
}

function conflicts(cwd, cacheDir = null) {
  const names = split0(git(cwd, ['diff', '--name-only', '--diff-filter=U', '-z'])).sort(compare);
  return fact(cwd, 'conflicts', ['head', 'index', 'operations', 'tree', 'path:openspec', ...names.map(name => `path:${name}`)], () => {
    const hasSpecs = fs.existsSync(path.join(cwd, 'openspec'));
    const index = split0(git(cwd, ['ls-files', '--unmerged', '--stage', '-z'])).map(entry => {
      const match = /^(\d+) ([0-9a-f]+) ([123])\t([\s\S]+)$/.exec(entry);
      if (!match) throw new Error('invalid unmerged index entry');
      return { mode: match[1], oid: match[2], stage: Number(match[3]), path: match[4] };
    });
    const inventory = [...new Set(split0(git(cwd, ['ls-files', '-c', '-o', '--exclude-standard', '-z'])))].sort(compare);
    const categoryOf = name => /^(docs\/adr|docs\/ddr)\//.test(name) ? 'adr-ddr' : hasSpecs && name.startsWith('openspec/') ? 'specs' : 'code';
    const categories = { specs: 0, 'adr-ddr': 0, code: 0 };
    for (const name of names) categories[categoryOf(name)]++;
    const facts = names.length ? incomingFacts(cwd, cacheDir) : null;
    const stopContainment = facts && (({ incomingRange, upstreamRange, matches, history, ...rest }) => rest)(facts);
    return { categories, operation: inProgress(cwd), containment: stopContainment, unrelated: Object.fromEntries(inventory.filter(name => !names.includes(name)).map(name => [name, fileState(cwd, name)])), files: names.map(name => {
      const type = fileState(cwd, name).type;
      const bytes = type === 'file' ? fs.readFileSync(localPath(cwd, name)) : null;
      const category = categoryOf(name);
      const file = { path: name, category, type, before: bytes?.toString('base64') ?? null,
        regions: bytes ? regions(bytes).map((region, i) => ({ ...region, conflict_id: `${category}:${name}#${i + 1}` })) : [],
        stages: index.filter(item => item.path === name) };
      file.signature = conflictSignature(file, bytes);
      if (facts) file.containment = fileContainment(cwd, facts, file);
      file.stage_checkout_preserves_combined_content = {};
      for (const stage of file.stages.filter(item => item.stage !== 1)) {
        if (!file.regions.length) { file.stage_checkout_preserves_combined_content[stage.stage] = true; continue; }
        const blob = spawnSync('git', ['cat-file', 'blob', stage.oid], { cwd, maxBuffer: 64 * 1024 * 1024 });
        if (blob.status !== 0) throw new Error(`cannot read captured stage: ${name}`);
        file.stage_checkout_preserves_combined_content[stage.stage] = blob.stdout.equals(stageSplice(file, stage.stage));
      }
      return file;
    }) };
  });
}

function correctionPaths(authorized) {
  if (!Array.isArray(authorized) || !authorized.length) throw new Error('complete authorized correction region inventory required');
  const names = authorized.map(item => item.path);
  if (new Set(names).size !== names.length) throw new Error('duplicate correction path');
  return names;
}

function correctionFile(item, readBefore) {
  if (!['specs', 'adr-ddr', 'code'].includes(item.category) || !Array.isArray(item.regions) || !item.regions.length) throw new Error('invalid correction file');
  const before = readBefore(item.path);
  if (hash(before) !== item.before_hash) throw new Error(`correction preimage changed: ${item.path}`);
  let end = 0;
  const ids = new Set();
  for (const region of item.regions) {
    if (!Number.isInteger(region.start) || !Number.isInteger(region.end) || region.start < end
        || region.end < region.start || region.end > before.length || typeof region.conflict_id !== 'string'
        || !region.conflict_id.startsWith(`${item.category}:${item.path}#`) || ids.has(region.conflict_id)) throw new Error('invalid correction region');
    end = region.end; ids.add(region.conflict_id);
  }
  return { path: item.path, category: item.category, type: 'file', before: before.toString('base64'), regions: item.regions, stages: [] };
}

// The `corrections` field of an accepted final-correction or test-correction report.
function correctionsFromSource(source) {
  const verdict = validateText(source, 'terminal', { command: 'merge' });
  if (!verdict.ok) throw new Error(verdict.errors.join('; '));
  const report = parsePayloadText(source).payload;
  if (report.status !== 'completed' || !Array.isArray(report.corrections)) throw new Error('correction requires a completed report with corrections');
  return report.corrections;
}

function correction(cwd, authorized) {
  const names = correctionPaths(authorized);
  return fact(cwd, 'conflicts', ['head', 'index', 'operations', 'tree', ...names.map(name => `path:${name}`)], () => {
    const inventory = [...new Set(split0(git(cwd, ['ls-files', '-c', '-o', '--exclude-standard', '-z'])))].sort(compare);
    return { correction: true, unrelated: Object.fromEntries(inventory.filter(name => !names.includes(name)).map(name => [name, fileState(cwd, name)])),
      files: authorized.map(item => correctionFile(item, name => {
        if (fileState(cwd, name).type !== 'file') throw new Error('invalid correction file');
        return fs.readFileSync(localPath(cwd, name));
      })) };
  });
}

// How a file stores its text. Only UTF-8 (with or without BOM) is determined
// safely; anything else admits a whole-side choice only.
function textProfile(bytes) {
  const text = bytes.toString('latin1');
  // A conflict on the first line puts Git's opening marker before the BOM.
  let encoding = /^(?:<{7,}[^\n]*\n)?\xEF\xBB\xBF/.test(text) ? 'utf-8-bom' : 'utf-8';
  if (bytes.includes(0)) encoding = 'undetermined';
  else try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { encoding = 'undetermined'; }
  const crlf = (text.match(/\r\n/g) || []).length;
  const lf = (text.match(/\n/g) || []).length - crlf;
  return { encoding, eol: crlf > lf ? 'crlf' : lf ? 'lf' : null };
}

// Resolved text as the bytes the file stores at byte offset `start`: the
// pre-write snapshot decides the line endings and whether the file opens with a
// BOM. The write and the resolution check share this, so they agree on every byte.
function storedBytes(before, text, start) {
  const { encoding, eol } = textProfile(before);
  if (encoding === 'undetermined') return Buffer.from(text);
  let value = text.replace(/^﻿/, '');
  if (eol) value = value.replace(/\r\n/g, '\n');
  if (eol === 'crlf') value = value.replace(/\n/g, '\r\n');
  return Buffer.from((encoding === 'utf-8-bom' && start === 0 ? '﻿' : '') + value);
}

// The pre-write snapshot with the given regions replaced; the others keep their captured bytes.
function spliced(file, texts) {
  const before = Buffer.from(file.before, 'base64');
  const parts = []; let cursor = 0;
  for (const region of file.regions) {
    if (!Object.hasOwn(texts, region.conflict_id)) continue;
    parts.push(before.subarray(cursor, region.start), storedBytes(before, texts[region.conflict_id], region.start)); cursor = region.end;
  }
  parts.push(before.subarray(cursor));
  return Buffer.concat(parts);
}

function snapshotStale(cwd, snapshot) {
  if (snapshot?.action !== 'conflicts' || snapshot.version !== 1 || !Array.isArray(snapshot.data?.files)) throw new Error('complete conflict snapshot required');
  // Writes may change captured paths, but HEAD, index and operation identity must remain fixed until checkout/staging.
  const immutableDependencies = snapshot.dependencies.filter(dep => !dep.startsWith('path:') && dep !== 'tree');
  const immutable = { ...snapshot, dependencies: immutableDependencies,
    state: Object.fromEntries(Object.entries(snapshot.state).filter(([key]) => key === 'repository' || immutableDependencies.includes(key))) };
  return valid(cwd, immutable).outcome !== 'success';
}

const decodeUtf8 = value => {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(typeof value === 'string' ? Buffer.from(value, 'latin1') : value); } catch { return null; }
};
const lineList = text => [...text.matchAll(/[^\n]*\n|[^\n]+$/g)].map(line => line[0]);

// Base lines matching the ours lines [a, b), through the zero-context hunks of base -> ours.
function baseRange(hunks, a, b) {
  const at = (x, end) => {
    let shift = 0;
    for (const h of hunks) {
      const newEnd = h.newStart + h.newCount;
      if (newEnd < x || newEnd === x && (h.newCount > 0 || end)) shift += h.oldCount - h.newCount;
      else if (h.newStart < x) return end ? h.oldStart + h.oldCount : h.oldStart;
      else break;
    }
    return x + shift;
  };
  return [at(a, false), at(b, true)];
}

function sideCommits(cwd, range, name) {
  const limit = 20;
  const entries = git(cwd, ['log', '--format=%H%x00%s%x00%b%x1e', '-n', String(limit + 1), ...range, '--', name]).split('\x1e')
    .map(entry => entry.replace(/^\n/, '')).filter(Boolean).map(entry => {
      const [sha, subject, body = ''] = entry.split('\0');
      const trimmed = body.trim();
      return { sha: sha.slice(0, 12), subject, body: trimmed.length > 2000 ? trimmed.slice(0, 2000) + '\n[truncated]' : trimmed };
    });
  return { messages: entries.slice(0, limit), more: entries.length > limit };
}

// The conflict bundle: everything the worker needs to decide a resolution,
// built from the captured snapshot. `ours` / `theirs` are Git's stages 2 / 3.
function bundle(cwd, snapshot, context = 3) {
  if (!Number.isInteger(context) || context < 0 || context > 20) throw new Error('--context takes 0 to 20 lines');
  if (snapshotStale(cwd, snapshot)) throw new Error('conflict snapshot HEAD/index/operation is stale; recapture');
  if (snapshot.data.correction) throw new Error('bundle requires a conflicts snapshot, not a correction snapshot');
  const rev = name => git(cwd, ['rev-parse', '--verify', '--quiet', `${name}^{commit}`], true)?.trim() || null;
  const merging = rev('MERGE_HEAD');
  const other = merging || rev('REBASE_HEAD') || rev('CHERRY_PICK_HEAD');
  const base = other && (git(cwd, ['merge-base', 'HEAD', other], true)?.trim() || null);
  const blob = oid => {
    const run = spawnSync('git', ['cat-file', 'blob', oid], { cwd, maxBuffer: 64 * 1024 * 1024 });
    if (run.status !== 0) throw new Error(`cannot read captured stage: ${oid}`);
    return run.stdout;
  };
  const files = snapshot.data.files.map(file => {
    const bytes = file.before === null ? null : Buffer.from(file.before, 'base64');
    const present = file.stages.map(item => item.stage);
    const profile = bytes && textProfile(bytes);
    let kind;
    if (file.regions.length) kind = profile.encoding === 'undetermined' ? 'encoding-undetermined' : 'text';
    else if (present.includes(1) && present.length === 2) kind = 'deleted-on-one-side';
    else if (present.length === 1) kind = 'renamed';
    else kind = bytes?.subarray(0, 8000).includes(0) ? 'binary' : 'no-markers';
    const entry = { path: file.path, category: file.category, conflict_category: kind,
      resolution: kind === 'text' ? 'regions-or-whole-side' : 'whole-side-only',
      sides_present: { base: present.includes(1), ours: present.includes(2), theirs: present.includes(3) },
      whole_side_preserves_combined_content: file.stage_checkout_preserves_combined_content,
      commits: { ours: sideCommits(cwd, base ? [`${base}..HEAD`] : ['HEAD'], file.path),
        theirs: other ? sideCommits(cwd, merging && base ? [`${base}..${other}`] : merging ? [other] : [`${other}^!`], file.path) : null },
      regions: [] };
    if (kind !== 'text') return entry;
    entry.encoding = profile.encoding; entry.eol = profile.eol;
    const oid = stage => file.stages.find(item => item.stage === stage)?.oid;
    let mapping;
    const derived = (a, b) => {
      if (!oid(1) || !oid(2)) return null;
      if (!mapping) {
        const diff = git(cwd, ['diff', '--no-color', '--no-ext-diff', '--no-textconv', '-U0', oid(1), oid(2)], true);
        if (diff === null) return null;
        const hunks = [...diff.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)].map(match => {
          const oldCount = Number(match[2] ?? 1); const newCount = Number(match[4] ?? 1);
          // With a zero count, Git names the line before the gap; otherwise the first line (1-based).
          return { oldStart: Number(match[1]) - (oldCount ? 1 : 0), oldCount, newStart: Number(match[3]) - (newCount ? 1 : 0), newCount };
        });
        mapping = { hunks, lines: lineList(blob(oid(1)).toString('latin1')) };
      }
      const [low, high] = baseRange(mapping.hunks, a, b);
      return low < 0 || high < low || high > mapping.lines.length ? null : decodeUtf8(mapping.lines.slice(low, high).join(''));
    };
    let cursor = 0; let oursLine = 0; let line = 1;
    file.regions.forEach((region, i) => {
      const gap = lineList(bytes.subarray(cursor, region.start).toString('latin1'));
      const sides = regionSides(bytes, region);
      const next = file.regions[i + 1]?.start ?? bytes.length;
      const count = lineList(sides.ours).length;
      oursLine += gap.length; line += gap.length;
      const mapped = sides.base === null ? derived(oursLine, oursLine + count) : null;
      entry.regions.push({ conflict_id: region.conflict_id, start_line: line,
        ours: decodeUtf8(sides.ours), theirs: decodeUtf8(sides.theirs),
        base: sides.base === null ? mapped : decodeUtf8(sides.base),
        // `markers`: Git wrote the ancestor between the markers. `mapped`: derived from the base blob by line alignment with ours.
        base_from: sides.base !== null ? 'markers' : mapped === null ? 'unavailable' : 'mapped',
        context_before: decodeUtf8(context ? gap.slice(-context).join('') : ''),
        context_after: decodeUtf8(lineList(bytes.subarray(region.end, next).toString('latin1')).slice(0, context).join('')) });
      oursLine += count; line += lineList(bytes.subarray(region.start, region.end).toString('latin1')).length; cursor = region.end;
    });
    return entry;
  });
  return { version: 1, action: 'bundle', outcome: 'success', data: { context_lines: context,
    sides: { ours: git(cwd, ['rev-parse', '--verify', 'HEAD']).trim(), theirs: other, merge_base: base }, files } };
}

const SIDES = ['ours', 'theirs', 'base'];

// The text of one region entry, `{conflict_id, text}` or `{conflict_id, segments}`:
// authored text, or pieces composed from the snapshot's conflict sides (the same
// decoded versions `bundle` returns) and literal text. The write and the resolution
// check share this, so they agree on every byte. Returns `{ text }` or `{ error }`.
function regionText(cwd, snapshot) {
  let bundled;
  const baseOf = id => {
    try { bundled ??= bundle(cwd, snapshot); } catch { return null; }
    return bundled.data.files.flatMap(entry => entry.regions).find(region => region.conflict_id === id)?.base ?? null;
  };
  return (file, item) => {
    const id = item.conflict_id;
    if (item.segments === undefined) return typeof item.text === 'string' ? { text: item.text } : { error: `text required: ${id}` };
    if (item.text !== undefined) return { error: `exactly one of text or segments: ${id}` };
    if (!Array.isArray(item.segments) || !item.segments.length) return { error: `segments required: ${id}` };
    const region = file.regions.find(entry => entry.conflict_id === id);
    const bytes = Buffer.from(file.before, 'base64');
    const parts = []; let sides;
    for (const [i, segment] of item.segments.entries()) {
      const keys = segment && typeof segment === 'object' ? Object.keys(segment) : [];
      if (keys.length !== 1 || !['side', 'text'].includes(keys[0]) || keys[0] === 'text' && typeof segment.text !== 'string') return { error: `invalid segment ${i}: ${id}` };
      if (keys[0] === 'text') { parts.push(segment.text); continue; }
      if (!SIDES.includes(segment.side)) return { error: `unknown side in segment ${i}: ${id}` };
      let text = null;
      // A correction snapshot names byte ranges, not conflict sides.
      if (!snapshot.data.correction) {
        sides ??= regionSides(bytes, region);
        text = segment.side === 'base' && sides.base === null ? baseOf(id) : decodeUtf8(sides[segment.side]);
      }
      if (text === null) return { error: `side absent from region: ${segment.side}: ${id}` };
      parts.push(text);
    }
    return { text: parts.join('') };
  };
}

function planRegionWrites(cwd, snapshot, input, ledger) {
  const writes = Array.isArray(input) ? input : [input];
  if (!writes.length) throw new Error('at least one {conflict_id, text|segments} required');
  const errors = [];
  const texts = { ...ledger };
  const touched = new Map();
  const compose = regionText(cwd, snapshot);
  for (const item of writes) {
    const id = item?.conflict_id;
    const file = typeof id === 'string' && snapshot.data.files.find(entry => entry.regions.some(region => region.conflict_id === id));
    const entry = file && compose(file, item);
    if (!file) errors.push(`unknown region: ${id}`);
    else if (entry.error) errors.push(entry.error);
    else if (MARKER.test(entry.text)) errors.push(`conflict markers in text: ${id}`);
    else if (textProfile(Buffer.from(file.before, 'base64')).encoding === 'undetermined') errors.push(`encoding undetermined; whole-side choice only: ${file.path}`);
    else { texts[id] = entry.text; touched.set(file.path, [...(touched.get(file.path) || []), id]); }
  }
  return { errors, texts, touched };
}

const DECISIONS = ['ours', 'theirs', 'synthesis'];

// The write input: region entries (one or an array), or the resolution form
// `{regions, whole_side, decisions}` that also names the whole-side files and
// the semantic decisions, so the tool can record the complete resolution payload.
function writeInput(input) {
  if (input && typeof input === 'object' && !Array.isArray(input) && !Object.hasOwn(input, 'conflict_id')) {
    const keys = Object.keys(input);
    if (keys.some(key => !['regions', 'whole_side', 'decisions'].includes(key))) throw new Error('resolution input takes only regions, whole_side, and decisions');
    for (const key of keys) if (!Array.isArray(input[key])) throw new Error(`${key} must be an array`);
    return { regions: input.regions || [], wholeSide: input.whole_side || [], decisions: input.decisions || [], resolutionForm: true };
  }
  const regions = Array.isArray(input) ? input : [input];
  if (!regions.length) throw new Error('at least one {conflict_id, text|segments} required');
  return { regions, wholeSide: [], decisions: [], resolutionForm: false };
}

// The complete resolution payload of one write: every authored file the ledger
// holds (each region as sent now, or as the text an earlier call placed), every
// whole-side file, and the semantic decisions. `merge.js resolution` checks it.
function resolutionPayload(snapshot, sent, texts, wholeSide, decisions) {
  const errors = [];
  const files = [];
  const byId = new Map(sent.map(item => [item.conflict_id, item]));
  const authored = snapshot.data.files.filter(file => file.regions.some(region => Object.hasOwn(texts, region.conflict_id)));
  for (const file of authored) {
    const pending = file.regions.filter(region => !Object.hasOwn(texts, region.conflict_id)).map(region => region.conflict_id);
    if (pending.length) errors.push(`unresolved regions in a recorded resolution: ${pending.join(', ')}`);
    files.push({ path: file.path, category: file.category, source: 'authored',
      regions: file.regions.map(region => byId.get(region.conflict_id) ?? { conflict_id: region.conflict_id, text: texts[region.conflict_id] }) });
  }
  const seen = new Set();
  for (const item of wholeSide) {
    const file = snapshot.data.files.find(entry => entry.path === item?.path);
    if (!file || !['git-ours', 'git-theirs'].includes(item.source) || Object.keys(item).length !== 2) errors.push(`invalid whole-side file: ${item?.path}`);
    else if (seen.has(file.path) || files.some(entry => entry.path === file.path)) errors.push(`file resolved twice: ${file.path}`);
    else { seen.add(file.path); files.push({ path: file.path, category: file.category, source: item.source, regions: [] }); }
  }
  const ids = new Set();
  for (const item of decisions) {
    const owner = files.find(file => file.source === 'authored'
      ? file.regions.some(region => region.conflict_id === item?.conflict_id) : `${file.category}:${file.path}#1` === item?.conflict_id);
    if (!owner || !DECISIONS.includes(item.decision) || ids.has(item.conflict_id) || Object.keys(item).length !== 2) errors.push(`invalid decision: ${item?.conflict_id}`);
    else ids.add(item.conflict_id);
  }
  for (const file of files) file.decisions = decisions.filter(item => item?.conflict_id?.startsWith(`${file.category}:${file.path}#`));
  return { errors, payload: { selected_contextual_decisions: decisions, files } };
}

// A new record file outside the repository: the run directory holds every record.
function outsideRepository(cwd, filename) {
  filename = path.resolve(filename);
  const root = fs.realpathSync.native(git(cwd, ['rev-parse', '--show-toplevel']).trim());
  const relative = path.relative(root, fs.realpathSync.native(path.dirname(filename)));
  if (relative === '' || relative !== '..' && !relative.startsWith('..' + path.sep)) throw new Error('snapshot must be outside repository');
  return filename;
}

function writeRecord(cwd, filename, value) {
  const target = outsideRepository(cwd, filename);
  fs.writeFileSync(target, JSON.stringify(value), { flag: 'wx', mode: 0o600 });
  return { path: target, sha256: hash(fs.readFileSync(target)) };
}

// Tool-owned resolution write. All-or-nothing: a rejection writes nothing. The
// ledger beside the snapshot record holds every text placed so far, so each
// call rebuilds the file from the protected pre-write content. With a
// resolution file, the complete resolution payload is recorded there too.
function write(cwd, snapshot, recordFile, input, resolutionFile = null) {
  const { regions, wholeSide, decisions, resolutionForm } = writeInput(input);
  if (resolutionForm && !resolutionFile) throw new Error('whole_side and decisions require --resolution');
  if (resolutionFile && snapshot.data?.correction) throw new Error('--resolution applies to a conflicts snapshot, not a correction snapshot');
  if (resolutionFile) {
    if (fs.existsSync(path.resolve(resolutionFile))) throw new Error(`resolution record exists: ${resolutionFile}`);
    outsideRepository(cwd, resolutionFile);
  }
  const stale = snapshotStale(cwd, snapshot);
  const ledgerFile = `${recordFile}.writes.json`;
  const ledger = fs.existsSync(ledgerFile) ? JSON.parse(fs.readFileSync(ledgerFile, 'utf8')) : {};
  const { errors, texts, touched } = regions.length ? planRegionWrites(cwd, snapshot, regions, ledger) : { errors: [], texts: { ...ledger }, touched: new Map() };
  if (!regions.length && !wholeSide.length) errors.push('at least one region or whole-side file required');
  if (stale) errors.unshift('conflict snapshot HEAD/index/operation is stale');
  const outputs = [];
  for (const [name, ids] of touched) {
    const file = snapshot.data.files.find(entry => entry.path === name);
    const current = fileState(cwd, name);
    if (current.type !== 'file' || current.hash !== hash(spliced(file, ledger))) errors.push(`file changed outside the tool: ${name}`);
    else outputs.push({ file, ids, bytes: spliced(file, texts) });
  }
  const recorded = resolutionFile ? resolutionPayload(snapshot, regions, texts, wholeSide, decisions) : null;
  if (recorded) errors.push(...recorded.errors);
  if (errors.length) return { version: 1, action: 'write', outcome: 'failure', errors, written: [] };
  for (const output of outputs) fs.writeFileSync(localPath(cwd, output.file.path), output.bytes);
  fs.writeFileSync(ledgerFile, JSON.stringify(texts), { mode: 0o600 });
  return { version: 1, action: 'write', outcome: 'success', errors: [], written: outputs.map(({ file, ids, bytes }) => ({ path: file.path,
    conflict_ids: ids, ...textProfile(Buffer.from(file.before, 'base64')), hash: hash(bytes),
    pending: file.regions.map(region => region.conflict_id).filter(id => !Object.hasOwn(texts, id)) })),
    ...(recorded ? { resolution: writeRecord(cwd, resolutionFile, recorded.payload) } : {}) };
}

// Where two byte strings first differ, as the offset and the code point each holds there.
function firstDifference(expected, actual) {
  const shared = Math.min(expected.length, actual.length);
  let at = 0;
  while (at < shared && expected[at] === actual[at]) at++;
  const point = bytes => {
    if (at >= bytes.length) return 'end of file';
    let start = at;
    while (start > 0 && at - start < 3 && (bytes[start] & 0xC0) === 0x80) start--;
    const code = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes.subarray(start, start + 4)).codePointAt(0);
    const genuine = code !== 0xFFFD || bytes[start] === 0xEF && bytes[start + 1] === 0xBF && bytes[start + 2] === 0xBD;
    return genuine ? `U+${code.toString(16).toUpperCase().padStart(4, '0')}` : `invalid byte 0x${bytes[at].toString(16).toUpperCase().padStart(2, '0')}`;
  };
  return `; first difference at byte ${at}: expected ${point(expected)}, found ${point(actual)}`;
}

// The accepted worker report names the resolution record `merge.js write --resolution`
// produced; the record's hash must match. Its `decisions` are the default confirmation.
function resolutionFromSource(source, sourcePath = null) {
  const verdict = validateText(source, 'terminal', { command: 'merge' });
  if (!verdict.ok) throw new Error(verdict.errors.join('; '));
  const outer = parsePayloadText(source).payload;
  if (outer.status !== 'completed') throw new Error('resolution requires original completed worker result');
  if (!outer.resolution) throw new Error('the report names no resolution record (resolution field)');
  const recordPath = path.resolve(sourcePath ? path.dirname(sourcePath) : process.cwd(), outer.resolution.path);
  let bytes;
  try { bytes = fs.readFileSync(recordPath); } catch { throw new Error(`resolution record missing: ${outer.resolution.path}`); }
  if (hash(bytes) !== outer.resolution.sha256) throw new Error(`resolution record changed: ${outer.resolution.path}`);
  return { changed_files: outer.changed_files, decisions: Array.isArray(outer.decisions) ? outer.decisions : [],
    payload: JSON.parse(bytes.toString('utf8')), source_hash: hash(source) };
}

// `partial` checks only the files the resolution names: a mixed stop resolves its shortcut files first.
// `resolved` is `{payload, changed_files, source_hash}`: from a worker report through
// `resolutionFromSource`, or the synthetic whole-side payload of `shortcut`.
function checkResolution(cwd, snapshot, resolved, confirmed, phase = 'authored', partial = false) {
  const { payload, changed_files: changedFiles, source_hash: sourceHash } = resolved;
  const errors = [];
  if (snapshotStale(cwd, snapshot)) errors.push('conflict snapshot HEAD/index/operation is stale');
  const files = snapshot.data.files;
  if (!snapshot.data.unrelated) throw new Error('complete unrelated-content inventory required');
  const inventory = [...new Set(split0(git(cwd, ['ls-files', '-c', '-o', '--exclude-standard', '-z'])))];
  for (const name of new Set([...inventory, ...Object.keys(snapshot.data.unrelated)])) {
    if (files.some(file => file.path === name)) continue;
    if (JSON.stringify(fileState(cwd, name)) !== JSON.stringify(snapshot.data.unrelated[name])) errors.push(`unrelated content changed: ${name}`);
  }
  if (!Array.isArray(payload.files) || !Array.isArray(payload.selected_contextual_decisions) || !Array.isArray(confirmed)) throw new Error('complete payload and confirmed semantic decisions required');
  const expectedDecisions = new Map();
  for (const item of confirmed) {
    if (!item || !['ours', 'theirs', 'synthesis'].includes(item.decision) || typeof item.conflict_id !== 'string'
        || expectedDecisions.has(item.conflict_id)
        || !files.some(file => file.regions.length ? file.regions.some(region => region.conflict_id === item.conflict_id)
          : `${file.category}:${file.path}#1` === item.conflict_id)) errors.push('invalid confirmed semantic decision inventory');
    else expectedDecisions.set(item.conflict_id, item.decision);
  }
  const actualDecisions = new Map();
  for (const item of payload.selected_contextual_decisions) {
    if (!item || typeof item.conflict_id !== 'string' || !expectedDecisions.has(item.conflict_id)
        || actualDecisions.has(item.conflict_id) || expectedDecisions.get(item.conflict_id) !== item.decision) errors.push('semantic decision does not match confirmation');
    else actualDecisions.set(item.conflict_id, item.decision);
  }
  if (actualDecisions.size !== expectedDecisions.size) errors.push('incomplete semantic decisions');
  const seen = new Set();
  const compose = regionText(cwd, snapshot);
  for (const item of payload.files) {
    const original = files.find(file => file.path === item?.path);
    if (!original || seen.has(item.path)) { errors.push(`unexpected/duplicate file: ${item?.path}`); continue; }
    seen.add(item.path);
    if (item.category !== original.category || !['git-ours', 'git-theirs', 'authored'].includes(item.source)
        || !Array.isArray(item.regions) || !Array.isArray(item.decisions)) { errors.push(`invalid record: ${item.path}`); continue; }
    const perFile = confirmed.filter(entry => entry.conflict_id.startsWith(`${item.category}:${item.path}#`));
    const fileIds = new Set();
    if (item.decisions.length !== perFile.length || item.decisions.some(entry => {
      if (!entry || fileIds.has(entry.conflict_id)) return true;
      fileIds.add(entry.conflict_id);
      return !perFile.some(expected => entry.conflict_id === expected.conflict_id && entry.decision === expected.decision);
    })) errors.push(`file decisions mismatch: ${item.path}`);
    if (item.source === 'authored') {
      if (original.type !== 'file' || !original.regions.length || item.regions.length !== original.regions.length) { errors.push(`incomplete authored regions: ${item.path}`); continue; }
      const before = Buffer.from(original.before, 'base64');
      const parts = []; let cursor = 0;
      for (let i = 0; i < original.regions.length; i++) {
        const region = original.regions[i]; const replacement = item.regions[i];
        // A region reports its replacement as `text` or as the `segments` the write composed it from.
        const entry = replacement?.conflict_id === region.conflict_id ? compose(original, replacement) : null;
        if (!entry || entry.error || MARKER.test(entry.text)
            || /^(diff --git |@@ |--- |\+\+\+ )/m.test(entry.text)) { errors.push(`invalid region: ${region.conflict_id}`); continue; }
        parts.push(before.subarray(cursor, region.start), storedBytes(before, entry.text, region.start)); cursor = region.end;
      }
      parts.push(before.subarray(cursor));
      const actual = fileState(cwd, item.path);
      const expected = Buffer.concat(parts);
      if (actual.type !== 'file' || hash(expected) !== actual.hash
          || actual.mode !== snapshot.state[`path:${item.path}`].mode) {
        const detail = actual.type === 'file' && hash(expected) !== actual.hash ? firstDifference(expected, fs.readFileSync(localPath(cwd, item.path))) : '';
        errors.push(`content outside regions or resolution differs: ${item.path}${detail}`);
      }
      if (!changedFiles.includes(item.path)) errors.push(`authored path not reported: ${item.path}`);
    } else {
      if (item.regions.length) errors.push(`git-sourced regions must be empty: ${item.path}`);
      const chosenDecision = item.source === 'git-ours' ? 'ours' : 'theirs';
      if (perFile.some(entry => entry.decision !== chosenDecision)) errors.push(`git source contradicts confirmed decision: ${item.path}`);
      const stage = original.stages.find(entry => entry.stage === (item.source === 'git-ours' ? 2 : 3));
      if (!stage) errors.push(`selected stage absent; explicit coordinator deletion/escalation required: ${item.path}`);
      if (stage && original.regions.length && !original.stage_checkout_preserves_combined_content?.[stage.stage]) {
        errors.push(`whole-stage checkout discards Git-combined content; use authored region splices: ${item.path}`);
      }
      const actual = fileState(cwd, item.path);
      if (phase === 'authored') {
        if (JSON.stringify(actual) !== JSON.stringify(snapshot.state[`path:${item.path}`])) errors.push(`worker changed git-sourced file: ${item.path}`);
      } else if (stage) {
        const blob = spawnSync('git', ['cat-file', 'blob', stage.oid], { cwd, maxBuffer: 64 * 1024 * 1024 });
        if (blob.status !== 0 || actual.type !== (stage.mode === '120000' ? 'symlink' : 'file')
            || actual.type === 'file' && Boolean(actual.mode & 0o111) !== (stage.mode === '100755')
            || actual.hash !== hash(blob.stdout)) errors.push(`checkout differs from captured stage: ${item.path}`);
      }
    }
  }
  if (partial ? !seen.size : seen.size !== files.length) errors.push('incomplete affected file inventory');
  return { outcome: errors.length ? 'failure' : 'success', source_hash: sourceHash, errors, checked_files: [...seen] };
}

// The whole-side shortcut of a conflict stop: the coordinator routes each file of the
// record (`shortcut` or `worker`, with its reason); the tool checks out the current
// tip's version (`--ours`, working tree only) of each shortcut file, checks it in the
// materialized phase against the record, restores the captured bytes of a rejected
// file so the worker gets its conflict regions back, and writes stop-{n}-shortcuts.md.
// The index is never touched: staging stays with the coordinator.
function shortcut(cwd, snapshot, routes, out) {
  if (snapshot.data?.correction) throw new Error('shortcut requires a conflicts snapshot');
  if (!Array.isArray(routes) || !routes.length) throw new Error('one {path, route, reason} per file of the stop required');
  const files = snapshot.data.files;
  const named = routes.map(item => item?.path);
  if (routes.some(item => !item || Object.keys(item).length !== 3 || !['shortcut', 'worker'].includes(item.route)
      || typeof item.reason !== 'string' || !item.reason.trim() || /[\r\n]/.test(item.reason) || !files.some(file => file.path === item.path))
      || new Set(named).size !== named.length || named.length !== files.length) throw new Error('one {path, route: shortcut|worker, reason} per file of the stop required');
  if (snapshotStale(cwd, snapshot)) throw new Error('conflict snapshot HEAD/index/operation is stale; recapture');
  const target = outsideRepository(cwd, out);
  if (fs.existsSync(target)) throw new Error(`shortcut record exists: ${out}`);
  const passed = []; const rejected = [];
  for (const item of routes.filter(entry => entry.route === 'shortcut')) {
    const file = files.find(entry => entry.path === item.path);
    const run = spawnSync('git', ['checkout', '--ours', '--', item.path], { cwd, encoding: 'utf8' });
    const resolved = { changed_files: [], source_hash: null,
      payload: { selected_contextual_decisions: [], files: [{ path: file.path, category: file.category, source: 'git-ours', regions: [], decisions: [] }] } };
    const check = run.status === 0 ? checkResolution(cwd, snapshot, resolved, [], 'materialized', true)
      : { outcome: 'failure', errors: [`git checkout --ours: ${run.stderr.trim()}`] };
    if (check.outcome === 'success') { passed.push(item.path); continue; }
    if (file.before !== null) fs.writeFileSync(localPath(cwd, file.path), Buffer.from(file.before, 'base64'));
    rejected.push({ path: item.path, errors: check.errors });
  }
  const lines = routes.map(item => {
    const failure = rejected.find(entry => entry.path === item.path);
    if (failure) return `- ${item.path} | worker | ${item.reason}; rejected by the materialized check: ${failure.errors[0]}`;
    return `- ${item.path} | ${item.route === 'shortcut' ? 'shortcut ours' : 'worker'} | ${item.reason}`;
  });
  fs.writeFileSync(target, lines.join('\n') + '\n', { flag: 'wx', mode: 0o600 });
  return { version: 1, action: 'shortcut', outcome: 'success', data: { passed, rejected,
    worker: routes.filter(item => !passed.includes(item.path)).map(item => item.path) }, record: target, record_hash: hash(fs.readFileSync(target)) };
}

function provenanceForCollision(captured) {
  const provenanceData = captured?.data;
  if (captured?.action !== 'provenance' || !Array.isArray(provenanceData?.source_introduced_records)
      || typeof provenanceData.target_sha !== 'string' || typeof provenanceData.source_sha !== 'string') throw new Error('captured provenance required');
  return provenanceData;
}

const recordKey = name => { const match = RECORD.exec(name); return `${match[1]}:${match[2]}`; };
const recordId = name => { const match = RECORD.exec(name); return `${match[2]}${match[3]}`; };
const suffixOf = index => (index >= 26 ? suffixOf(Math.floor(index / 26) - 1) : '') + String.fromCharCode(97 + index % 26);
const RELATION = '(?:Supersedes|Pair with|Refs|\\*\\*Amends\\*\\*|\\*\\*Reframes\\*\\*|\\*\\*Reverses\\*\\*|Superseded by)';
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const REFERENCE_MAX_BYTES = 2 * 1024 * 1024;

// The earliest `A` event of a path's history from an anchor commit, following renames back.
function introduction(cwd, anchor, name) {
  const log = git(cwd, ['log', '--follow', '--find-renames', '--name-status', '--format=%x01%aI%x00%H', anchor, '--', name], true);
  let found = null;
  for (const entry of (log ?? '').split('\x01').filter(Boolean)) {
    const [header, ...rest] = entry.split('\n');
    const [timestamp, commit] = header.split('\0');
    if (rest.some(line => /^A\t/.test(line))) found = { timestamp, commit };
  }
  return found;
}

const exists = (cwd, spec) => git(cwd, ['cat-file', '-e', spec], true) !== null;

// The repair plan of the ADR/DDR namespace on the final tree (ADR 0173c): which
// records collide under one (family, numeric prefix), their order by introduction,
// the identifiers they take, and every canonical reference to a renamed record.
function collisionPlan(cwd, given) {
  if (!fs.existsSync(path.join(cwd, 'docs/adr')) && !fs.existsSync(path.join(cwd, 'docs/ddr'))) {
    return { applicability: 'not-applicable', reason: 'no-decision-record-directories', groups: [] };
  }
  const names = [...new Set(split0(git(cwd, ['ls-files', '-z', '--', 'docs/adr/', 'docs/ddr/'])))].filter(name => RECORD.test(name) && !/\/0000-INDEX\.md$/.test(name)).sort(compare);
  const renamed = new Map(nameStatus(cwd, ['--cached', '--find-renames', given.source_sha, '--', 'docs/adr/', 'docs/ddr/'])
    .filter(item => /^R/.test(item.status)).map(item => [item.original_path, item.path]));
  const escalations = []; const dropped = []; const survivors = new Map();
  for (const name of given.source_introduced_records) {
    const final = names.includes(name) ? name : renamed.has(name) && RECORD.test(renamed.get(name)) ? renamed.get(name) : null;
    if (final) survivors.set(final, name);
    else if (fs.existsSync(localPath(cwd, name))) escalations.push({ file: name, kind: 'delete-modify', detail: 'removed from the index but present in the working tree' });
    else dropped.push(name);
  }
  if (!survivors.size) return { applicability: escalations.length ? 'escalation-required' : 'not-applicable', reason: 'no-surviving-source-records', groups: [], dropped, renames: [], reference_updates: [], escalations };
  const keys = [...new Set([...survivors.keys()].map(recordKey))].sort(compare);
  const groups = keys.map(key => ({ key, paths: names.filter(name => recordKey(name) === key) }));
  const plans = [];
  for (const group of groups.filter(entry => entry.paths.length > 1)) {
    const dated = group.paths.map(name => {
      const anchors = survivors.has(name) ? [[given.source_sha, survivors.get(name)]]
        : [given.target_sha, given.source_sha, given.merge_base].filter(Boolean).filter(sha => exists(cwd, `${sha}:${name}`)).slice(0, 1).map(sha => [sha, name]);
      const found = anchors.length ? introduction(cwd, anchors[0][0], anchors[0][1]) : null;
      return { path: name, anchor: anchors[0]?.[0] === given.source_sha ? 'source_sha' : anchors[0]?.[0] === given.target_sha ? 'target_sha' : 'merge_base', ...found };
    });
    const undated = dated.filter(item => !item.commit);
    if (undated.length) {
      for (const item of undated) escalations.push({ file: item.path, kind: 'undated', detail: `introduction not established; group ${group.key} left unchanged` });
      continue;
    }
    dated.sort((a, b) => (Date.parse(a.timestamp) - Date.parse(b.timestamp)) || compare(a.commit, b.commit) || compare(a.path, b.path));
    dated.forEach((item, index) => {
      const [, family, number] = RECORD.exec(item.path);
      plans.push({ ...item, family, number, oldId: recordId(item.path), newId: `${number}${suffixOf(index)}` });
    });
  }
  const renames = plans.filter(item => item.oldId !== item.newId).map(item => {
    const base = path.posix.basename(item.path);
    const newBase = `${item.newId}${base.slice(item.oldId.length)}`;
    return { ...item, old_path: item.path, new_path: path.posix.join(path.posix.dirname(item.path), newBase), oldBase: base, newBase };
  });
  const occupied = renames.find(item => names.includes(item.new_path) && !renames.some(other => other.old_path === item.new_path));
  if (occupied) throw new Error(`renumbering would rename onto an occupied path: ${occupied.new_path}`);
  const { updates, references } = referenceUpdates(cwd, plans, renames, names);
  escalations.push(...references);
  const label = item => {
    const index = `docs/${item.family}/0000-INDEX.md`;
    const line = fs.existsSync(path.join(cwd, index)) ? fs.readFileSync(path.join(cwd, index), 'utf8').split('\n').find(text => text.includes(`./${item.oldBase}`)) : null;
    const text = line && /\[([^\]]+)\]/.exec(line)?.[1];
    return text ? [text, text.replace(new RegExp(`^${escapeRegExp(item.oldId)}(?![a-z0-9])`), item.newId)] : [null, null];
  };
  const h1 = item => {
    const line = fs.readFileSync(localPath(cwd, item.old_path), 'utf8').split('\n').find(text => /^# /.test(text))?.replace(/\r$/, '') ?? null;
    return line === null ? [null, null] : [line, line.replace(new RegExp(`(^|[^0-9A-Za-z])${escapeRegExp(item.oldId)}(?![a-z0-9])`), `$1${item.newId}`)];
  };
  return {
    applicability: renames.length ? 'repair-required' : escalations.length ? 'escalation-required' : 'no-collision', groups, dropped,
    renames: renames.map(item => {
      const [oldH1, newH1] = h1(item); const [oldLabel, newLabel] = label(item);
      return { old_path: item.old_path, new_path: item.new_path, family: item.family, identifier: item.newId, introduction_anchor: item.anchor,
        introduction_commit: item.commit, introduction_timestamp: item.timestamp, old_h1: oldH1, new_h1: newH1, old_index_label: oldLabel, new_index_label: newLabel };
    }),
    reference_updates: updates, escalations,
  };
}

// Every line of the repository that names a renamed record canonically: its filename
// (Markdown links of both families, OpenSpec mentions), a family-aware token
// (`ADR 0010`, `adr:0010`), and, inside its own family's directory, relationship
// tokens, index labels, metadata comments, and correction-table cells. A token whose
// old identifier several records share is resolved only by the record the line links
// to or the record's own file; otherwise it is an ambiguous escalation. A link to a
// record of a repaired group that matches no final file is an orphan escalation.
function referenceUpdates(cwd, plans, renames, names) {
  const updates = []; const references = [];
  if (!renames.length) return { updates, references };
  const finalBases = new Set(names.map(name => `${RECORD.exec(name)[1]}/${path.posix.basename(name)}`));
  const oldBases = new Set(renames.map(item => `${item.family}/${item.oldBase}`));
  const repairedKeys = new Set(plans.map(item => `${item.family}:${item.number}`));
  const identifiers = [...new Set(plans.map(item => `${item.family}:${item.oldId}`))];
  for (const file of split0(git(cwd, ['ls-files', '-z'])).sort(compare)) {
    let bytes;
    try { const stat = fs.lstatSync(localPath(cwd, file)); if (!stat.isFile() || stat.size > REFERENCE_MAX_BYTES) continue; bytes = fs.readFileSync(localPath(cwd, file)); } catch { continue; }
    if (bytes.includes(0) || decodeUtf8(bytes) === null) continue;
    const ownFamily = /^docs\/(adr|ddr)\//.exec(file)?.[1] ?? null;
    const lines = bytes.toString('utf8').split('\n');
    lines.forEach((raw, index) => {
      const line = raw.replace(/\r$/, '');
      const edits = [];
      for (const item of renames) {
        const pattern = new RegExp(`(^|[/(\\s\`'"\\[])${escapeRegExp(item.oldBase)}(?![A-Za-z0-9._-])`, 'g');
        for (const match of line.matchAll(pattern)) edits.push({ start: match.index + match[1].length, end: match.index + match[0].length, text: item.newBase });
      }
      for (const key of identifiers) {
        const [family, oldId] = key.split(':');
        const candidates = plans.filter(other => other.family === family && other.oldId === oldId);
        const id = escapeRegExp(oldId); const word = family.toUpperCase();
        const forms = [new RegExp(`(\\b${word} )${id}(?![a-z0-9])`, 'g'), new RegExp(`(\\b${family}:)${id}(?![a-z0-9])`, 'g')];
        if (ownFamily === family) {
          forms.push(new RegExp(`(${RELATION} \\[?)${id}(?![a-z0-9])`, 'g'), new RegExp(`(^\\s*- \\[)${id}(?= — )`, 'g'), new RegExp(`(\\| )${id}(?= \\|)`, 'g'));
          if (/<!-- (?:adr|ddr)-index:/.test(line)) forms.push(new RegExp(`(^|[\\s,])${id}(?![a-z0-9])`, 'g'));
        }
        for (const form of forms) {
          for (const match of line.matchAll(form)) {
            const start = match.index + match[1].length; const end = match.index + match[0].length;
            if (edits.some(edit => start < edit.end && edit.start < end)) continue;
            let owner = candidates.length === 1 ? candidates[0] : candidates.find(other => other.path === file);
            if (!owner) {
              const linked = candidates.filter(other => line.includes(path.posix.basename(other.path)));
              owner = linked.length === 1 ? linked[0] : null;
            }
            if (!owner) references.push({ file, kind: 'ambiguous', detail: `line ${index + 1}: ${oldId} matches ${candidates.map(other => other.path).join(', ')}` });
            edits.push({ start, end, text: owner && owner.oldId !== owner.newId ? owner.newId : null });
          }
        }
      }
      for (const match of line.matchAll(/(?:(adr|ddr)\/|(\.\/))?(\d{4})([a-z]*)(-[A-Za-z0-9._-]+\.md)(?![A-Za-z0-9._-])/g)) {
        const family = match[1] ?? (ownFamily && (match[2] || !line.slice(0, match.index).endsWith('/')) ? ownFamily : null);
        if (!family || !repairedKeys.has(`${family}:${match[3]}`)) continue;
        const base = `${match[3]}${match[4]}${match[5]}`;
        if (!finalBases.has(`${family}/${base}`) && !oldBases.has(`${family}/${base}`)) references.push({ file, kind: 'orphan', detail: `line ${index + 1}: ${base} matches no ${family} record` });
      }
      const applied = edits.filter(edit => edit.text !== null).sort((a, b) => a.start - b.start);
      if (!applied.length) return;
      let next = ''; let cursor = 0;
      for (const edit of applied) { if (edit.start < cursor) continue; next += line.slice(cursor, edit.start) + edit.text; cursor = edit.end; }
      next += line.slice(cursor);
      if (next !== line) updates.push({ file, line: index + 1, old: line, new: next });
    });
  }
  return { updates, references };
}

function collision(cwd, captured) {
  const provenanceData = provenanceForCollision(captured);
  const receipt = fact(cwd, 'collision', ['head', 'index', 'operations', 'tree'], () => {
    if (operations(cwd)['rebase-merge'] || operations(cwd)['rebase-apply']) return { applicability: 'not-applicable', reason: 'rebase-in-progress; defer until finished' };
    if (split0(git(cwd, ['diff', '--name-only', '--diff-filter=U', '-z'])).length) throw new Error('collision pass requires the final resolved integration state');
    if (!provenanceData.source_introduced_records.length) return { applicability: 'not-applicable', reason: 'no-source-introduced-records', groups: [] };
    return collisionPlan(cwd, provenanceData);
  });
  if (receipt.data.applicability === 'not-applicable') receipt.outcome = 'not-applicable';
  return receipt;
}

// Applies a collision plan to the working tree only: every reference update (the
// line must still read as planned), all or nothing; then prints the `git mv` list in
// an order where no rename lands on a path another final record still holds. The
// renames, the staging, and the commit stay with the coordinator. A plan that touches
// a path of the dirty git state (`git status --porcelain` before the launch) writes
// nothing: the run never owns, stages, or reverts the user's uncommitted changes.
function renumber(cwd, captured, dirtyBaseline) {
  if (typeof dirtyBaseline !== 'string') throw new Error('renumber requires --dirty-baseline <run>/baseline-dirty.txt');
  if (captured?.action !== 'collision' || !Array.isArray(captured.data?.renames) || !Array.isArray(captured.data?.reference_updates)) throw new Error('collision record required');
  if (captured.data.applicability !== 'repair-required') throw new Error(`nothing to renumber: ${captured.data.applicability}`);
  if (valid(cwd, captured).outcome !== 'success') throw new Error('collision record is stale; recapture');
  const dirty = dirtyBaselinePaths(dirtyBaseline, git(cwd, ['rev-parse', '--show-prefix']).trim());
  const touched = [...new Set([...captured.data.reference_updates.map(update => update.file),
    ...captured.data.renames.flatMap(item => [item.old_path, item.new_path])])].sort(compare);
  const owned = touched.filter(file => dirty.some(entry => entry.endsWith('/') ? file.startsWith(entry) : file === entry));
  if (owned.length) {
    return { version: 1, action: 'renumber', outcome: 'failure', errors: owned.map(file => `dirty git state: ${file}`),
      data: { dirty: owned, edited: [], moves: [], commands: [] } };
  }
  const errors = [];
  const files = new Map();
  for (const update of captured.data.reference_updates) {
    if (!files.has(update.file)) {
      try { files.set(update.file, fs.readFileSync(localPath(cwd, update.file), 'utf8').split('\n')); } catch { errors.push(`unreadable: ${update.file}`); continue; }
    }
    const lines = files.get(update.file);
    const current = lines[update.line - 1];
    if (current === undefined || current.replace(/\r$/, '') !== update.old) { errors.push(`line changed: ${update.file}:${update.line}`); continue; }
    lines[update.line - 1] = update.new + (current.endsWith('\r') ? '\r' : '');
  }
  const pending = captured.data.renames.map(item => ({ from: item.old_path, to: item.new_path }));
  const moves = [];
  while (pending.length) {
    const ready = pending.findIndex(item => !pending.some(other => other !== item && other.from === item.to));
    if (ready < 0) { errors.push('the renames form a cycle'); break; }
    const [move] = pending.splice(ready, 1);
    if (fs.existsSync(localPath(cwd, move.to)) && !moves.some(done => done.from === move.to)) errors.push(`rename onto an occupied path: ${move.to}`);
    moves.push(move);
  }
  if (errors.length) return { version: 1, action: 'renumber', outcome: 'failure', errors, data: { edited: [], moves: [], commands: [] } };
  for (const [file, lines] of files) fs.writeFileSync(localPath(cwd, file), lines.join('\n'));
  return { version: 1, action: 'renumber', outcome: 'success', errors: [],
    data: { edited: [...files.keys()].sort(compare), moves, commands: moves.map(move => `git mv -- ${move.from} ${move.to}`) } };
}

// Introduced duplicates: a block of significant lines that the final tree holds twice in one file
// although each side holds it at most once there. Language-agnostic by design: lines compare after
// trimming, and a line with no letter or digit (blank, brace, punctuation) is not significant.
const DUPLICATE_MIN_LINES = 4;
const DUPLICATE_MAX_BLOCKS = 100;
const DUPLICATE_MAX_BYTES = 2 * 1024 * 1024;

// Decoded text of a stored file, `null` for an absent one, or the reason it cannot be compared.
function comparableText(bytes) {
  if (bytes === null) return { text: '' };
  if (bytes.length > DUPLICATE_MAX_BYTES) return { skip: 'too-large' };
  if (bytes.includes(0)) return { skip: 'binary' };
  try { return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) }; } catch { return { skip: 'not-utf-8' }; }
}

// Every line of the text with its 1-based number and the byte range of the line, newline included.
function numberedLines(text) {
  let offset = 0;
  const raw = text.split('\n');
  return raw.map((line, index) => {
    const start = offset;
    offset += Buffer.byteLength(line) + (index < raw.length - 1 ? 1 : 0);
    return { line: index + 1, text: line.trim(), start, end: offset };
  });
}

const significant = text => numberedLines(text).filter(item => /[\p{L}\p{N}]/u.test(item.text));

// Start index (into the significant lines) of every window of DUPLICATE_MIN_LINES lines, by content.
function windows(lines) {
  const found = new Map();
  for (let i = 0; i + DUPLICATE_MIN_LINES <= lines.length; i++) {
    const key = lines.slice(i, i + DUPLICATE_MIN_LINES).map(item => item.text).join('\n');
    if (!found.has(key)) found.set(key, []);
    found.get(key).push(i);
  }
  return found;
}

// Occurrences that do not overlap each other, counted left to right.
function separate(positions) {
  const kept = [];
  for (const position of positions) if (!kept.length || position - kept[kept.length - 1] >= DUPLICATE_MIN_LINES) kept.push(position);
  return kept;
}

const sameShifted = (next, current) => next.length === current.length && next.every((value, i) => value === current[i] + 1);

function duplicateBlocks(finalLines, sides, name, beforeHash) {
  const finalWindows = windows(finalLines);
  const sideWindows = sides.map(lines => windows(lines));
  const flagged = new Map();
  for (const [key, positions] of finalWindows) {
    if (separate(positions).length < 2) continue;
    const counts = sideWindows.map(index => separate(index.get(key) ?? []).length);
    if (counts.some(count => count > 1)) continue;
    for (const position of positions) flagged.set(position, { positions, counts });
  }
  const consumed = new Set();
  const blocks = [];
  for (const first of [...flagged.keys()].sort((a, b) => a - b)) {
    if (consumed.has(first)) continue;
    let last = first;
    while (flagged.has(last + 1) && sameShifted(flagged.get(last + 1).positions, flagged.get(last).positions)) last++;
    const { positions } = flagged.get(first);
    const size = last - first + DUPLICATE_MIN_LINES;
    for (const position of positions) for (let k = first; k <= last; k++) consumed.add(position + k - first);
    const counts = [0, 1].map(side => Math.max(...Array.from({ length: last - first + 1 }, (_, k) => flagged.get(first + k).counts[side])));
    const clip = text => text.length > 200 ? `${text.slice(0, 200)}…` : text;
    blocks.push({ significant_lines: size, preview: finalLines.slice(first, first + 3).map(item => clip(item.text)),
      target_count: counts[0], source_count: counts[1],
      occurrences: positions.map(position => {
        const head = finalLines[position]; const tail = finalLines[position + size - 1];
        return { location: `${name}:${head.line}`, path: name, line: head.line, end_line: tail.line, start: head.start, end: tail.end, before_hash: beforeHash };
      }) });
  }
  return blocks;
}

// The final tree is the index. Only a file that differs from both sides can hold a block the
// integration introduced: a file equal to one side has the duplicates of that side.
function provenanceForDuplicates(captured) {
  const given = captured?.data;
  if (captured?.action !== 'provenance' || !/^[0-9a-f]{40,64}$/.test(given?.target_sha ?? '') || !/^[0-9a-f]{40,64}$/.test(given?.source_sha ?? '')) {
    throw new Error('captured provenance required');
  }
  return given;
}

function duplicates(cwd, captured) {
  const given = provenanceForDuplicates(captured);
  return fact(cwd, 'duplicates', ['head', 'index', 'operations'], () => {
    if (split0(git(cwd, ['ls-files', '--unmerged', '-z'])).length) throw new Error('duplicates requires the final resolved integration state');
    const changed = sha => new Set(split0(git(cwd, ['diff', '--cached', '--name-only', '--diff-filter=ACMRT', '-z', sha])));
    const fromSource = changed(given.source_sha);
    const files = [...changed(given.target_sha)].filter(name => fromSource.has(name)).sort(compare);
    const blob = spec => {
      const run = spawnSync('git', ['cat-file', 'blob', spec], { cwd, maxBuffer: 64 * 1024 * 1024 });
      return run.status === 0 ? run.stdout : null;
    };
    const skipped = []; const blocks = [];
    for (const name of files) {
      const finalBytes = blob(`:${name}`);
      const versions = [finalBytes, blob(`${given.target_sha}:${name}`), blob(`${given.source_sha}:${name}`)].map(bytes => finalBytes === null ? { skip: 'absent' } : comparableText(bytes));
      const reason = versions.find(item => item.skip)?.skip;
      if (reason) { skipped.push({ path: name, reason }); continue; }
      blocks.push(...duplicateBlocks(significant(versions[0].text), [versions[1], versions[2]].map(item => significant(item.text)), name, hash(finalBytes)));
    }
    return { min_lines: DUPLICATE_MIN_LINES, files_examined: files.filter(name => !skipped.some(item => item.path === name)), skipped,
      blocks: blocks.slice(0, DUPLICATE_MAX_BLOCKS), total_blocks: blocks.length, truncated: blocks.length > DUPLICATE_MAX_BLOCKS };
  });
}

// cmd.exe reports an unknown command with exit 1 and a localized message, so
// on Windows the command word is resolved against PATH instead.
const CMD_BUILTINS = ['call', 'cd', 'chdir', 'echo', 'for', 'if', 'pushd', 'rem', 'set', 'setlocal', 'type'];
function resolvable(cwd, line) {
  const match = /^\s*(?:"([^"]+)"|(\S+))/.exec(line);
  const word = match?.[1] || match?.[2];
  if (!word || CMD_BUILTINS.includes(word.toLowerCase())) return true;
  const extensions = ['', ...(process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean)];
  const directories = /[\\/]/.test(word) ? [cwd] : [cwd, ...(process.env.PATH || process.env.Path || '').split(path.delimiter).filter(Boolean)];
  return directories.some(directory => extensions.some(extension => {
    try { return fs.statSync(path.resolve(directory, word + extension)).isFile(); } catch { return false; }
  }));
}

// The reason a command never started, or null when it ran: a run that started
// and exited non-zero is a test failure, not a start failure.
function startFailure(cwd, run, line, shell) {
  if (['ENOENT', 'EACCES', 'EPERM'].includes(run.error?.code)) return run.error.message;
  if (!shell || run.error || run.status === 0) return null;
  if (process.platform !== 'win32') return [126, 127].includes(run.status) ? `shell exit ${run.status}: command not found or not executable` : null;
  return run.status === 9009 || run.status === 1 && !resolvable(cwd, line) ? 'command not found on PATH' : null;
}

// `explicit` is one exact command line, or several, each built by the coordinator from the shared resolver
// (`test-select.js command`) and the selection (`test-select.js select`): this tool never discovers a test command
// itself. Every line runs, in order, and the verification fails when any line fails.
function verify(cwd, explicit) {
  const commands = Array.isArray(explicit) ? explicit : [explicit];
  if (commands.length === 0 || commands.some((line) => !line)) throw new Error('verify requires --command <test-command-line>');
  const dependencies = ['head', 'index', 'operations', 'tree'];
  const unavailable = (reason, current, data) => ({ version: 1, action: 'verify', outcome: 'not-applicable', dependencies,
    state: current, data: { verification_result: 'unavailable', unavailable_reason: reason, command: null, exit_code: null, test_ms: 0, ...data } });
  const options = { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, NODE_TEST_CONTEXT: undefined } };
  const runs = [];
  let changed = false;
  let notStarted = null;
  let elapsed = 0;
  let after = null;
  for (const line of commands) {
    const before = state(cwd, dependencies);
    const start = performance.now();
    // The command is a shell line the coordinator built from the resolver and the selection, never from script content.
    const run = spawnSync(line, { ...options, shell: true, windowsHide: true });
    const testMs = performance.now() - start;
    elapsed += testMs;
    after = state(cwd, dependencies);
    const lineChanged = JSON.stringify(before) !== JSON.stringify(after);
    changed = changed || lineChanged;
    const evidence = { command: line, exit_code: run.status, signal: run.signal,
      error: run.error?.message || null, test_ms: testMs, stdout: run.stdout || '', stderr: run.stderr || '' };
    runs.push({ ...evidence, state_changed_during_run: lineChanged, failing: run.status === 0 && !run.error ? [] : failingTests(evidence) });
    notStarted = notStarted || startFailure(cwd, run, line, true);
  }
  const single = commands.length === 1 ? runs[0] : null;
  const failing = [...new Set(runs.flatMap((run) => run.failing))].sort(compare);
  const exitCode = single ? single.exit_code : runs.find((run) => run.exit_code !== 0)?.exit_code ?? 0;
  const data = {
    command: single ? single.command : null,
    ...(single ? {} : { commands: [...commands] }),
    exit_code: exitCode,
    test_ms: elapsed,
    state_changed_during_run: changed,
    failing,
    ...(single
      ? { signal: single.signal, error: single.error, stdout: single.stdout, stderr: single.stderr }
      : { stdout: runs.map((run) => run.stdout).join(''), stderr: runs.map((run) => run.stderr).join(''),
        runs: runs.map(({ command: line, exit_code: code, signal, error, test_ms, state_changed_during_run, failing: names, stdout, stderr }) =>
          ({ command: line, exit_code: code, signal, error, test_ms, state_changed_during_run, failing: names, stdout, stderr })) }),
  };
  if (notStarted) return unavailable('not-runnable', after, { ...data, detail: notStarted });
  const passed = runs.every((run) => run.exit_code === 0 && !run.error) && !changed;
  return { version: 1, action: 'verify', outcome: passed ? 'success' : 'failure', dependencies,
    state: after, data: { verification_result: passed ? 'passed' : 'failed', ...data } };
}

// Failing tests named in a suite's output, for the formats the common runners
// print. A failing run that names none is not attributable to individual tests.
const FAILING_TEST_LINES = [
  /^\s*not ok \d+ - (.+?)(?: # .*)?$/,
  /^\s*[✖✕] (.+?)(?: \(\d+(?:\.\d+)?\s?ms\))?$/,
  /^\s*FAILED (\S+)/,
  /^\s*--- FAIL: (\S+)/,
  /^\s*test (\S+) \.\.\. FAILED$/,
  /^\s*Failed (\S+)(?: \[.*\])?$/,
];

function failingTests(data) {
  const text = `${data.stdout || ''}\n${data.stderr || ''}`.replace(/\x1b\[[0-9;]*m/g, '');
  const names = new Set();
  for (const line of text.split(/\r?\n/)) {
    const match = FAILING_TEST_LINES.map(pattern => pattern.exec(line)).find(Boolean);
    // A runner's summary header (`✖ failing tests:`) is not a test.
    if (match && !match[1].trim().endsWith(':')) names.add(match[1].trim());
  }
  return [...names].sort(compare);
}

function saveReceipt(cwd, result, filename) {
  if (!filename) throw new Error('receipt requires --record (new file outside the repository)');
  filename = path.resolve(filename);
  const root = fs.realpathSync.native(git(cwd, ['rev-parse', '--show-toplevel']).trim());
  const relative = path.relative(root, fs.realpathSync.native(path.dirname(filename)));
  if (relative === '' || relative !== '..' && !relative.startsWith('..' + path.sep)) throw new Error('snapshot must be outside repository');
  fs.writeFileSync(filename, JSON.stringify(result), { flag: 'wx', mode: 0o600 });
  return { ...result, record: filename, record_hash: hash(fs.readFileSync(filename)) };
}

function saveSnapshot(cwd, result, filename) {
  const saved = saveReceipt(cwd, result, filename);
  return { ...saved,
    data: { correction: result.data.correction || false, ...(result.data.categories ? { categories: result.data.categories } : {}),
      ...(result.data.operation ? { operation: result.data.operation } : {}),
      ...(result.data.containment ? { containment: result.data.containment } : {}),
      files: result.data.files.map(({ before, containment, ...file }) => containment === undefined ? file : { ...file, containment: containmentSummary(containment) }) } };
}

// One mechanical action, with its receipt recorded when --record is given.
function collect(action, cwd, opts, stdin) {
  let result;
  if (action === 'preflight') result = preflight(cwd, opts.arguments ?? '');
  else if (action === 'status') result = status(cwd);
  else if (action === 'provenance') result = provenance(cwd, opts['source-ref'], opts.method, opts.squash);
  else if (action === 'simulate') {
    if (opts.record) throw new Error('simulate writes its own file: --record does not apply');
    result = simulate(cwd, opts['source-ref'], opts.method, opts.harness);
  } else if (action === 'conflicts') result = saveSnapshot(cwd, conflicts(cwd, opts.record ? path.dirname(path.resolve(opts.record)) : null), opts.record);
  else if (action === 'correction') {
    if (opts.source !== undefined && opts['input-file'] !== undefined) throw new Error('correction takes --source or --input-file, not both');
    result = saveSnapshot(cwd, correction(cwd, opts.source !== undefined ? correctionsFromSource(fs.readFileSync(opts.source, 'utf8')) : stdin()), opts.record);
  } else if (action === 'renumber') {
    if (opts['dirty-baseline'] === undefined) throw new Error('renumber requires --dirty-baseline <run>/baseline-dirty.txt');
    result = renumber(cwd, stdin(), fs.readFileSync(opts['dirty-baseline'], 'utf8'));
  }
  else if (action === 'shortcut') {
    const record = fs.readFileSync(opts.record);
    if (!opts['record-hash'] || hash(record) !== opts['record-hash']) throw new Error('missing or changed snapshot hash');
    return shortcut(cwd, JSON.parse(record), stdin(), opts.out);
  }
  else if (action === 'valid') result = valid(cwd, stdin());
  else if (action === 'verify') result = verify(cwd, opts.command);
  else if (action === 'collision') result = collision(cwd, stdin());
  else if (action === 'duplicates') result = duplicates(cwd, stdin());
  else if (action === 'bundle' || action === 'write') {
    if (opts.out && action !== 'bundle') throw new Error('--out applies to bundle only');
    if (opts.resolution && action !== 'write') throw new Error('--resolution applies to write only');
    const record = fs.readFileSync(opts.record);
    if (!opts['record-hash'] || hash(record) !== opts['record-hash']) throw new Error('missing or changed snapshot hash');
    result = action === 'bundle' ? bundle(cwd, JSON.parse(record), opts.context === undefined ? 3 : Number(opts.context))
      : write(cwd, JSON.parse(record), path.resolve(opts.record), stdin(), opts.resolution ?? null);
    if (opts.out) {
      const saved = saveReceipt(cwd, result, opts.out);
      result = { ...saved, data: { context_lines: result.data.context_lines, sides: result.data.sides,
        files: result.data.files.map(file => ({ path: file.path, category: file.category, conflict_category: file.conflict_category,
          resolution: file.resolution, regions: file.regions.length })) } };
    }
  }
  else if (action === 'resolution') {
    if (!['authored', 'materialized'].includes(opts.phase || 'authored')) throw new Error('invalid resolution phase');
    const record = fs.readFileSync(opts.record);
    if (!opts['record-hash'] || hash(record) !== opts['record-hash']) throw new Error('missing or changed snapshot hash');
    const resolved = resolutionFromSource(fs.readFileSync(opts.source, 'utf8'), path.resolve(opts.source));
    result = checkResolution(cwd, JSON.parse(record), resolved,
      opts.confirmed === undefined ? resolved.decisions : JSON.parse(fs.readFileSync(opts.confirmed, 'utf8')), opts.phase || 'authored', Boolean(opts.partial));
  } else throw new Error(`unknown action: ${action}`);
  if (opts.record && !['conflicts', 'correction', 'resolution', 'bundle', 'write', 'shortcut'].includes(action)) {
    result = saveReceipt(cwd, result, opts.record);
    if (action === 'verify') {
      const { stdout, stderr, runs, ...data } = result.data;
      result = { ...result, data: { ...data, output_ref: result.record,
        stdout_hash: hash(stdout || ''), stderr_hash: hash(stderr || ''),
        ...(runs ? { runs: runs.map(({ stdout: out, stderr: err, ...run }) => ({ ...run, stdout_hash: hash(out), stderr_hash: hash(err) })) } : {}) } };
    }
  }
  return result;
}

const MG = 'node sai/tools/merge.js';
const COMMON = { '--cwd': true, '--json': false };
const RECORD_IN = { '--record': true, '--record-hash': true };
const STDIN_NOTE = 'The structured input is the UTF-8 JSON file of --input-file (stdin is also accepted).';

const SNAPSHOT_HASH = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const SHORTCUT_EXAMPLE = `${MG} shortcut --record /path/to/run-dir/stop-1.json --record-hash ${SNAPSHOT_HASH} --input-file /path/to/run-dir/stop-1-routes.json --out /path/to/run-dir/stop-1-shortcuts.md --cwd /path/to/project`;
const WRITE_EXAMPLE = `${MG} write --record /path/to/run-dir/stop-1.json --record-hash ${SNAPSHOT_HASH} --input-file /path/to/run-dir/stop-1-write.json --resolution /path/to/run-dir/stop-1-resolution.json --cwd /path/to/project`;
const CORRECTION_EXAMPLE = `${MG} correction --record /path/to/run-dir/final-correction-1.json --input-file correction-regions.json --cwd /path/to/project`;
const COLLISION_EXAMPLE = `${MG} collision --input-file /path/to/run-dir/provenance.json --record /path/to/run-dir/collision-1.json --cwd /path/to/project`;
const RENUMBER_EXAMPLE = `${MG} renumber --input-file /path/to/run-dir/collision-1.json --dirty-baseline /path/to/run-dir/baseline-dirty.txt --record /path/to/run-dir/renumber-1.json --cwd /path/to/project`;
const PROVENANCE_EXAMPLE = { version: 1, action: 'provenance', dependencies: [], state: {},
  data: { target_sha: '0123456789abcdef0123456789abcdef01234567', source_sha: '89abcdef0123456789abcdef0123456789abcdef', merge_base: 'fedcba9876543210fedcba9876543210fedcba98',
    source_introduced_records: ['docs/adr/0001-banner.md'] } };

const USAGE = {
  notes: [
    'Mechanical evidence only: the caller owns every decision and every git mutation; only write, shortcut, and renumber change the working tree, and no call changes the index.',
    'A fact receipt carries version, action, outcome, dependencies, state, and data. outcome success is a collected fact, failure a failed check, not-applicable an explicit skipped operation (never a pass).',
    'Exit 0 on success or not-applicable, 1 on a failed check, 2 on a usage or collection error. Stop on a missing, malformed, or incomplete receipt rather than infer a result.',
    'state records the repository, HEAD, index, refs, operation identity, and the file hashes a result depends on; valid tells whether a receipt still holds.',
    'A record is a new file outside the repository, written exclusively and named by its path and sha256 (record, record_hash). A large output goes to the record and stdout prints its summary: read the summary first.',
  ],
  subcommands: {
    preflight: {
      usage: [`${MG} preflight [--arguments <arguments_value>] --cwd <root> [--json]`],
      notes: [
        'data: worktree_id (first 16 hex of the sha256 of the real top-level path, / separators, lowercased on Windows), current_branch, dirty ({status, path, original_path?} of git status --porcelain),',
        'candidates (branches not merged into HEAD, newest first: local branches, the upstream, each remote default; {name, ref, timestamp}), merge_in_progress, rebase_in_progress, and arguments.',
        'arguments parses the /sai-merge invocation string (absent: empty). verdict refused carries message, the exact refusal: an unknown option or a second branch.',
        'verdict ok carries branch, source_ref (origin/<rest> is refs/remotes/origin/<rest>, any other name refs/heads/<name>; null without a branch), method (squash wins over rebase; null without a flag),',
        'open_questions in asking order ({id: branch, candidates}, {id: method, options}, {id: autostash} when a tracked entry has unstaged changes and rebase.autoStash is not true),',
        'and staged (dirty paths with staged content). Nothing is fetched and no git config changes.',
      ],
      examples: [`${MG} preflight --arguments "feature --rebase" --cwd /path/to/project --json`, `${MG} preflight --cwd /path/to/project --json`],
      flags: { ...COMMON, '--record': true, '--arguments': { dashValue: true } },
    },
    provenance: {
      usage: [`${MG} provenance --source-ref <full-ref> --method <merge|rebase> --squash <yes|no|not-applicable> --cwd <root> [--record <external-new-file>]`],
      notes: ['Validates the ref, then captures target_sha, source_ref, source_sha, merge_base, method, squash, source_introduced_records (the ADR/DDR records the source added),',
        'target_rules and source_rules (specs, ADRs, and DDRs each side changed), and upstream {ref, rewritten_commits, shared_with_upstream, force_push_needed}.',
        'After the launch the receipt is immutable historical evidence: never replace its shas with the current HEAD or a moved ref.'],
      examples: [`${MG} provenance --source-ref refs/heads/feature --method merge --squash no --cwd /path/to/project --json`],
      flags: { ...COMMON, '--source-ref': true, '--method': ['merge', 'rebase'], '--squash': ['yes', 'no', 'not-applicable'], '--record': true },
      required: ['--source-ref', '--method'],
    },
    simulate: {
      usage: [`${MG} simulate --source-ref <full-ref> --method <merge|rebase|squash> [--harness <claude|opencode>] --cwd <root>`],
      notes: [
        'Before the launch: predicts the stops with `git merge-tree --write-tree` (one step per replayed commit for rebase and squash, one for merge),',
        'never touching the working tree, the index, or a ref. Writes the detail to a private file under the SAI temp root and prints the summary,',
        'the repeated files, and the file path and hash; not-applicable with a reason when the prediction cannot run. It writes its own file: --record does not apply.',
        'A rebase replays <source>...HEAD (right side, no merges, no patch the source holds), oldest first; after a predicted stop the next step starts from the current tip\'s version of each conflicted file.',
        'Summary: status, method, the three shas, replayed, predicted_stops, repeated_files ({path, stops} with repeated_threshold (3) or more stops, most first), record, record_hash.',
        'The prediction is advisory: hooks, autostash, and rerere change what git does, and it does not evaluate containment. Unavailable: data.status unavailable with a reason, no file.',
      ],
      examples: [`${MG} simulate --source-ref refs/heads/feature --method rebase --harness claude --cwd /path/to/project`],
      flags: { ...COMMON, '--source-ref': true, '--method': ['merge', 'rebase', 'squash'], '--harness': ['claude', 'opencode'] },
      required: ['--source-ref', '--method'],
    },
    conflicts: {
      usage: [`${MG} conflicts --record <external-new-file> --cwd <root>`],
      notes: ['The record holds the complete containment indicators of each file; stdout carries their bounded summary and the conflict signature of each file.',
        'Per file: category (specs, adr-ddr, code), regions with conflict_id <category>:<path>#<n>, stage OIDs, stage_checkout_preserves_combined_content per stage (false admits no whole-side checkout), and the unrelated-content inventory.',
        'containment answers one question, never deciding it: is the change the stop replays (stage 3) already in the other side (stage 2)? Stop: operation, incoming tip, merge base, commits scanned, truncated past 500.',
        'Per file: incoming commits {sha, subject, patch_id, same_subject, range_diff {upstream, status} (= identical patch, ! modified, null unpaired)}, upstream_touching, and lines {added, removed, present_on_other_side, missing (≤50), still_on_other_side, still} (null without all three stages).',
        'The stdout summary keeps at most 5 incoming commits (patch_id and same_subject as booleans, range_diff as its status), the upstream_touching count, and the line counts with at most 3 missing lines.',
        'signature: path, category, regions, region_lines ([ours_lines, theirs_lines] per region) and id, the sha256 of [path, category, region_lines]. Equal id is the same signature; region text is not part of it.',
        'During a rebase the upstream side is base..onto, computed once per rebase into history-facts.json beside the record (history_reused says when a stop reused it).',
      ],
      examples: [`${MG} conflicts --record /path/to/run-dir/stop-1.json --cwd /path/to/project`],
      flags: { ...COMMON, '--record': true },
      required: ['--record'],
    },
    shortcut: {
      usage: [`${MG} shortcut --record <snapshot-file> --record-hash <sha256> --input-file <routes-file> --out <external-new-file> --cwd <root>`],
      notes: ['The input routes every file of the record: {path, route: shortcut|worker, reason}. Each shortcut file is checked out with git checkout --ours (working tree only) and checked as a git-ours resolution in the materialized phase.',
        'A rejected file gets its captured bytes back and goes to the worker. --out receives one line per file: `- <path> | shortcut ours | <reason>` or `- <path> | worker | <reason>`.',
        'data: passed (stage them), rejected ({path, errors}), worker (the files left for the worker). The index is never touched.'],
      examples: [SHORTCUT_EXAMPLE],
      content: [{ invocation: SHORTCUT_EXAMPLE, text: JSON.stringify([
        { path: 'src/banner.js', route: 'shortcut', reason: 'the replayed commit has an identical patch upstream (patch_id)' },
        { path: 'src/output.js', route: 'worker', reason: 'the replayed commit adds lines the other side lacks' },
      ], null, 2) }],
      flags: { ...COMMON, ...RECORD_IN, '--input-file': true, '--out': true },
      required: ['--record', '--record-hash', '--out'],
    },
    correction: {
      usage: [`${MG} correction --record <external-new-file> --input-file <path> --cwd <root>`, `${MG} correction --record <external-new-file> --source <accepted-report> --cwd <root>`],
      notes: ['The snapshot that authorizes a correction outside the conflict regions. --source reads the corrections field of an accepted final-correction or test-correction report; --input-file takes the same array.',
        'Per file: path, category (specs|adr-ddr|code), before_hash (sha256 of the current bytes), and regions {start, end, conflict_id}: ordered, disjoint byte offsets, each conflict_id starting with <category>:<path>#.',
        'The worker then writes each range through write with this snapshot; empty text removes a range.'],
      examples: [CORRECTION_EXAMPLE, `${MG} correction --record /path/to/run-dir/test-correction-1.json --source /path/to/report-dir/test-correction-1.json --cwd /path/to/project`],
      content: [{
        invocation: CORRECTION_EXAMPLE,
        text: JSON.stringify([{
          path: 'src/banner.js',
          category: 'code',
          before_hash: hash('const banner = false;\n'),
          regions: [{ start: 0, end: 10, conflict_id: 'code:src/banner.js#1' }],
        }], null, 2),
      }],
      flags: { ...COMMON, '--record': true, '--input-file': true, '--source': true },
      required: ['--record'],
    },
    bundle: {
      usage: [`${MG} bundle --record <snapshot-file> --record-hash <sha256> [--context <0-20>] [--out <external-new-file>] --cwd <root>`],
      notes: [
        'Each conflict region with its three versions, bounded context (default 3 lines), the conflict category, and each side\'s commit messages;',
        'with --out the bundle goes to the file and stdout prints its summary and hash.',
        'Per file: conflict_category (text, binary, deleted-on-one-side, renamed, no-markers, encoding-undetermined; every category but text admits only a whole-side choice), commits.ours and commits.theirs,',
        'whole_side_preserves_combined_content per stage, and for text its regions: conflict_id, start_line, the decoded ours, base, and theirs, base_from (markers, mapped, unavailable), context_before, context_after.',
      ],
      examples: [`${MG} bundle --record /path/to/run-dir/stop-1.json --record-hash ${SNAPSHOT_HASH} --out /path/to/run-dir/stop-1-bundle.json --cwd /path/to/project`],
      flags: { ...COMMON, ...RECORD_IN, '--context': true, '--out': true },
      required: ['--record', '--record-hash'],
    },
    write: {
      usage: [`${MG} write --record <snapshot-file> --record-hash <sha256> [--input-file <payload-file>] [--resolution <external-new-file>] --cwd <root>`],
      notes: [
        'The payload is {"conflict_id", "text"} or {"conflict_id", "segments"} (each segment {"side": "ours"|"theirs"|"base"} or {"text"}), or an array of them,',
        'from the UTF-8 JSON file of --input-file (--input is its alias) or from stdin, never both. It splices the resolved text keeping the encoding, BOM, and line endings of the file;',
        'a rejection writes nothing.',
        'With --resolution the payload is {regions: [...], whole_side: [{path, source: git-ours|git-theirs}], decisions: [{conflict_id, decision: ours|theirs|synthesis}]}: one decision per semantic region and per whole-side file (<category>:<path>#1).',
        'It then records the complete resolution payload of the snapshot ({selected_contextual_decisions, files: {path, category, source, regions, decisions}}: every file this snapshot\'s writes resolved, regions as sent) and prints resolution {path, sha256}.',
        'A recorded resolution leaves no region of its files pending. A correction snapshot takes no --resolution.',
      ],
      examples: [WRITE_EXAMPLE],
      content: [{
        invocation: WRITE_EXAMPLE,
        text: JSON.stringify({ regions: [{ conflict_id: 'code:src/banner.js#1', segments: [{ side: 'ours' }, { text: '\n' }, { side: 'theirs' }] }],
          whole_side: [{ path: 'src/version.js', source: 'git-theirs' }],
          decisions: [{ conflict_id: 'code:src/banner.js#1', decision: 'synthesis' }, { conflict_id: 'code:src/version.js#1', decision: 'theirs' }] }, null, 2),
      }],
      flags: { ...COMMON, ...RECORD_IN, '--input': true, '--input-file': true, '--resolution': true },
      required: ['--record', '--record-hash'],
    },
    valid: {
      usage: [`${MG} valid --input-file <path> --cwd <root> [--record <external-new-file>]`],
      notes: ['Checks the validity of a receipt (JSON in the input file; stdin is also accepted): success only when no dependency changed (changed_dependencies lists them).'],
      examples: [`${MG} valid --input-file receipt.json --cwd /path/to/project`],
      content: [{
        invocation: `${MG} valid --input-file receipt.json --cwd /path/to/project`,
        text: JSON.stringify({
          version: 1, action: 'preflight', outcome: 'success', dependencies: ['head', 'index'],
          state: { repository: '/path/to/project', head: '0123456789abcdef0123456789abcdef01234567', index: SNAPSHOT_HASH },
        }, null, 2),
      }],
      flags: { ...COMMON, '--input-file': true, '--record': true },
    },
    resolution: {
      usage: [`${MG} resolution --record <snapshot-file> --record-hash <sha256> --source <accepted-report> [--confirmed <decision-json-file>] [--phase <authored|materialized>] [--partial] --cwd <root>`],
      notes: ['Checks a written resolution against the snapshot: the complete file inventory, decisions that match the confirmation, text only inside the regions, unrelated content untouched,',
        'and, in materialized, whole-side checkouts equal to their captured stage. The source is a completed merge report whose resolution field names the record write --resolution produced (hash-checked).',
        '--confirmed defaults to the report\'s decisions. --partial checks only the files the resolution names.'],
      examples: [`${MG} resolution --record /path/to/run-dir/stop-1.json --record-hash ${SNAPSHOT_HASH} --source /path/to/report-dir/stop-1-resolve.json --phase materialized --cwd /path/to/project`],
      flags: { ...COMMON, ...RECORD_IN, '--source': true, '--confirmed': true, '--phase': ['authored', 'materialized'], '--partial': false },
      required: ['--record', '--record-hash', '--source'],
    },
    verify: {
      usage: [`${MG} verify --command <test-command-line> [--command <test-command-line> ...] --cwd <root> [--record <external-new-file>]`],
      notes: [
        'Runs every exact command line the coordinator built from `test-select.js command` and `select`, one per workspace package group; this tool never discovers a suite.',
        'The verification fails when any line fails; failing tests are named in `failing` when the output allows it.',
        'verification_result is passed, failed, or unavailable (with unavailable_reason when a command cannot start: not a failing test and not a pass). With --record the output goes to the record and stdout keeps its hashes.',
      ],
      examples: [`${MG} verify --command "npm test" --cwd /path/to/project`,
        `${MG} verify --command "npm test -- src/a.test.js" --command "npm test -- src/b.test.js" --cwd /path/to/project`],
      flags: { ...COMMON, '--command': true, '--record': true },
      required: ['--command'],
      messages: { required: { '--command': 'verify requires --command' } },
    },
    collision: {
      usage: [`${MG} collision --input-file <provenance-file> --cwd <root> [--record <external-new-file>]`],
      notes: [STDIN_NOTE,
        'The ADR/DDR repair plan of the final tree (no unmerged path; not-applicable while a rebase runs). It reconciles each source-introduced record (kept, renamed by the resolution, or dropped),',
        'groups the final records by (family, numeric prefix) that a surviving one holds, dates each from the provenance shas (earliest add, following renames), orders a group by',
        '(introduction_timestamp, introduction_commit, path), and gives it suffixes a, b, c in that order (ADR 0173c), the whole group as one plan.',
        'applicability: not-applicable, no-collision, repair-required, or escalation-required. data: groups, dropped, renames {old_path, new_path, family, identifier, introduction_anchor,',
        'introduction_commit, introduction_timestamp, old_h1, new_h1, old_index_label, new_index_label}, reference_updates {file, line, old, new} (filenames, ADR/DDR tokens, index labels, relationship tokens, metadata),',
        'and escalations {file, kind: ambiguous|orphan|delete-modify|undated, detail}: reported, never changed.',
      ],
      examples: [COLLISION_EXAMPLE],
      content: [{ invocation: COLLISION_EXAMPLE, text: JSON.stringify(PROVENANCE_EXAMPLE, null, 2) }],
      flags: { ...COMMON, '--input-file': true, '--record': true },
    },
    renumber: {
      usage: [`${MG} renumber --input-file <collision-record> --dirty-baseline <run-dir>/baseline-dirty.txt --cwd <root> [--record <external-new-file>]`],
      notes: ['Applies a repair-required collision record that still holds (valid) to the working tree: every reference update, all or nothing, refusing a changed line.',
        'data: edited (files), moves {from, to}, and commands, the git mv lines in an order that never renames onto a path another final record holds. The renames and the staging stay with the caller.',
        '--dirty-baseline is the git status --porcelain taken before the launch: a reference update or rename touching one of its paths fails the call with nothing written,',
        '  outcome failure with data.dirty (the paths); report each as a collision escalation, never edit, stage, or revert it.'],
      examples: [RENUMBER_EXAMPLE],
      content: [{ invocation: RENUMBER_EXAMPLE, text: JSON.stringify({ version: 1, action: 'collision', outcome: 'success', dependencies: ['head'],
        state: { repository: '/path/to/project', head: '0123456789abcdef0123456789abcdef01234567' },
        data: { applicability: 'repair-required', renames: [{ old_path: 'docs/adr/0001-banner.md', new_path: 'docs/adr/0001b-banner.md' }],
          reference_updates: [{ file: 'docs/adr/0001-banner.md', line: 1, old: '# ADR 0001: Banner', new: '# ADR 0001b: Banner' }] } }, null, 2) }],
      flags: { ...COMMON, '--input-file': true, '--dirty-baseline': true, '--record': true },
      required: ['--dirty-baseline'],
    },
    duplicates: {
      usage: [`${MG} duplicates --input-file <path> --cwd <root> [--record <external-new-file>]`],
      notes: [
        'The input holds the captured provenance. Reports the blocks of 4 or more significant lines (blank and punctuation-only lines excluded) that the final tree',
        '(the index) holds twice in one file while each side holds them at most once there, with the path:line and byte range of every occurrence.',
        'Only files that differ from both sides; lines compare trimmed; occurrences never overlap and consecutive windows that repeat together are one block. It flags and never decides.',
        'data: blocks (at most 100; total_blocks and truncated) with significant_lines, preview, target_count, source_count, occurrences {location, path, line, end_line, start, end, before_hash}; skipped (binary, not-utf-8, too-large).',
        'The ranges and before_hash are correction inputs while the file still equals the index.',
      ],
      examples: [`${MG} duplicates --input-file provenance.json --cwd /path/to/project --record /path/to/run-dir/duplicates-receipt.json`],
      content: [{
        invocation: `${MG} duplicates --input-file provenance.json --cwd /path/to/project --record /path/to/run-dir/duplicates-receipt.json`,
        text: JSON.stringify({ version: 1, action: 'provenance', dependencies: [], state: {}, data: { target_sha: '0123456789abcdef0123456789abcdef01234567', source_sha: '89abcdef0123456789abcdef0123456789abcdef' } }, null, 2),
      }],
      flags: { ...COMMON, '--input-file': true, '--record': true },
    },
    status: {
      usage: [`${MG} status --cwd <root> [--record <external-new-file>]`],
      notes: ['Reports HEAD, its subject, the current branch, the staged and unmerged paths, and whether a merge or rebase is in progress.'],
      examples: [`${MG} status --cwd /path/to/project --json`],
      flags: { ...COMMON, '--record': true },
    },
  },
};

// A usage error keeps the `outcome` and `error` keys of every failed answer and adds the usage block.
const usageObject = info => (info.help ? { usage: info.usage, ...(info.notes.length ? { notes: info.notes } : {}), examples: info.examples, ...(info.content.length ? { content: info.content } : {}) }
  : { outcome: 'failure', error: info.cause, usage: info.usage, examples: info.examples, ...(info.content.length ? { content: info.content } : {}) });

/** The production structured-input parse: the CLI and the help-example test share it. */
function parseInputBytes(bytes) {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

function main(argv) {
  const guarded = usageKit.handle(USAGE, argv, { json: usageObject });
  if (guarded !== null) return guarded;
  const opts = { cwd: process.cwd() }; let action;
  const flags = ['cwd', 'source-ref', 'method', 'squash', 'record', 'record-hash', 'source', 'confirmed', 'phase', 'command', 'context', 'input', 'input-file', 'out', 'harness', 'resolution', 'arguments', 'dirty-baseline'];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') continue;
    if (arg === '--partial') { opts.partial = true; continue; }
    if (arg.startsWith('--')) {
      const name = arg.slice(2);
      // The invocation string of /sai-merge may be empty or start with an option.
      if (!flags.includes(name) || argv[i + 1] === undefined || name !== 'arguments' && (!argv[i + 1] || argv[i + 1].startsWith('--'))) throw new Error(`invalid flag: ${arg}`);
      const value = argv[++i];
      // `verify` takes one command line per workspace package group: a repeated --command keeps them in order.
      if (name === 'command' && Object.hasOwn(opts, 'command')) opts.command = [].concat(opts.command, value);
      else opts[name] = value;
    } else if (action) throw new Error(`unexpected argument: ${arg}`);
    else action = arg;
  }
  // Shells differ in how they pipe text: accept UTF-8 with or without BOM, and UTF-16 with BOM.
  let stdin = () => {
    const input = fs.readFileSync(0);
    const utf16 = input[0] === 0xFF && input[1] === 0xFE ? 'utf-16le' : input[0] === 0xFE && input[1] === 0xFF ? 'utf-16be' : null;
    return JSON.parse(new TextDecoder(utf16 || 'utf-8').decode(input));
  };
  if (opts['input-file'] !== undefined) {
    if (opts.input !== undefined) throw new Error('--input-file and --input are one option: give only --input-file');
  }
  if (action === 'write' && (opts.input !== undefined || opts['input-file'] !== undefined)) {
    // Both spellings reject a competing redirected regular file without reading stdin.
    let supplied = false;
    try { const stat = fs.fstatSync(0); supplied = stat.isFile() && stat.size > 0; } catch { /* no standard input */ }
    if (supplied) throw new Error('write takes its payload from --input or standard input, not both');
  }
  if (opts['input-file'] !== undefined) {
    // The structured input is a UTF-8 JSON file (BOM tolerated), read through the shared input reader.
    const { readInputBytes } = require('./input-reader');
    const bytes = readInputBytes(opts['input-file']);
    stdin = () => parseInputBytes(bytes.subarray(bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF ? 3 : 0));
  }
  if (opts.input !== undefined) {
    if (action !== 'write') throw new Error('--input applies to write only');
    // The payload file is UTF-8, with or without a BOM; an invalid byte is an error, never a replacement character.
    const payload = fs.readFileSync(opts.input);
    stdin = () => parseInputBytes(payload);
  }
  const cwd = fs.realpathSync.native(opts.cwd);
  const result = collect(action, cwd, opts, stdin);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  return result.outcome === 'failure' ? 1 : 0;
}

if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (error) { process.stdout.write(JSON.stringify({ outcome: 'failure', error: error.message }) + '\n'); process.exitCode = 2; }
}
module.exports = { preflight, startArguments, shortcut, renumber, resolutionPayload, resolutionFromSource, correctionsFromSource, provenance, simulate, repeatedFiles, conflicts, correction, correctionPaths, correctionFile, bundle, write, planRegionWrites, valid, regions, checkResolution, verify, failingTests, collision, provenanceForCollision, duplicates, provenanceForDuplicates, status, state, parseInputBytes, main, USAGE };
