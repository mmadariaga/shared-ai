#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { extractInputFile, readInput } = require('./input-reader');
const usageKit = require('./usage');

function git(cwd, args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });
  if (result.error) throw new Error(result.error.message);
  return { status: result.status, out: (result.stdout || '').trim(), error: (result.stderr || '').trim() };
}

function required(cwd, args) {
  const result = git(cwd, args);
  if (result.status !== 0) throw new Error(result.error || `git ${args[0]} failed`);
  return result.out;
}

function active(cwd) {
  try {
    return git(cwd, ['symbolic-ref', '--quiet', '--short', 'HEAD']).out || null;
  } catch {
    return null;
  }
}

function checkBase(base) {
  if (typeof base !== 'string' || !base || base.startsWith('-')) throw new Error('Enter an existing base that resolves to a commit.');
  return base;
}

function commit(cwd, base) {
  return required(cwd, ['rev-parse', '--verify', '--end-of-options', `${checkBase(base)}^{commit}`]);
}

function busy(cwd) {
  return ['MERGE_HEAD', 'rebase-merge', 'rebase-apply'].some((name) =>
    fs.existsSync(path.resolve(cwd, required(cwd, ['rev-parse', '--git-path', name]))));
}

// The branch type prefixes this tool produces and validates; a change branch is a branch whose name starts with one of them.
const CHANGE_BRANCH_TYPES = Object.freeze(['feat', 'fix', 'docs', 'chore']);
const PENDING_ID = '<id>';

function formatBranchName(input) {
  if (!CHANGE_BRANCH_TYPES.includes(input?.type)) throw new Error('Choose feat, fix, docs, or chore.');
  if (typeof input.name !== 'string') throw new Error('Enter a change name.');
  const normalized = input.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '');
  if (!normalized) throw new Error('Enter a non-empty change name.');
  if (input.id !== undefined && (typeof input.id !== 'string' || !input.id)) throw new Error('Provide the actual identifier or omit it.');
  return `${input.type}/${input.id === undefined ? '' : `${input.id}_`}${normalized}`;
}

function usesPlaceholder(input) {
  return (typeof input?.id === 'string' && input.id.includes(PENDING_ID))
    || (typeof input?.name === 'string' && input.name.includes(PENDING_ID));
}

function branchName(input) {
  if (usesPlaceholder(input)) throw new Error('The <id> placeholder is display-only and cannot be stored in a branch name.');
  return formatBranchName(input);
}

function preview(input) {
  return { status: 'ready', branch: formatBranchName(input) };
}

function name(cwd, input) {
  const branch = branchName(input);
  if (git(cwd, ['check-ref-format', `refs/heads/${branch}`]).status !== 0) throw new Error(`Invalid branch name: ${branch}. Request a correction; preserve the identifier.`);
  if (git(cwd, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]).status === 0) throw new Error(`Branch already exists: ${branch}. Choose another name.`);
  return branch;
}

const FETCH_TIMEOUT_MS = 30000;

function fetchEnvironment(cwd) {
  // GCM_INTERACTIVE=never keeps the Git Credential Manager from opening a window on Windows during the fetch.
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' };
  if (!env.GIT_SSH_COMMAND && !git(cwd, ['config', '--get', 'core.sshCommand']).out) env.GIT_SSH_COMMAND = 'ssh -o BatchMode=yes';
  return env;
}

function fetchFailure(result) {
  if (result.error) return result.error.code === 'ETIMEDOUT' ? 'timeout' : result.error.message;
  return (result.stderr || '').split('\n').map((line) => line.trim()).find(Boolean) || `git fetch exited with status ${result.status}`;
}

function refreshRemote(cwd, remote) {
  const result = spawnSync('git', ['fetch', '--prune', '--', remote], {
    cwd, env: fetchEnvironment(cwd), encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], timeout: FETCH_TIMEOUT_MS,
  });
  return result.error || result.status !== 0 ? { status: 'failed', remote, reason: fetchFailure(result) } : { status: 'updated', remote };
}

function refreshRemotes(cwd) {
  const remotes = required(cwd, ['remote']).split('\n').filter(Boolean);
  const failed = remotes.map((remote) => refreshRemote(cwd, remote)).filter((result) => result.status === 'failed')
    .map(({ remote, reason }) => ({ remote, reason }));
  const status = !remotes.length ? 'none' : !failed.length ? 'updated' : failed.length === remotes.length ? 'failed' : 'partial';
  return { status, failed };
}

const UPSTREAM_ACTIONS = Object.freeze(['create', 'keep', 'fast-forward']);

// The configured upstream of a branch, or null. `ref` is empty when no fetch refspec maps it to a local reference;
// Git still names it after a prune. A `.` remote names a local branch, which needs no fetch.
function upstreamOf(cwd, branch) {
  const remote = git(cwd, ['config', '--get', `branch.${branch}.remote`]).out;
  const merge = git(cwd, ['config', '--get', `branch.${branch}.merge`]).out;
  if (!remote || !merge) return null;
  return { remote, ref: git(cwd, ['for-each-ref', '--format=%(upstream)', `refs/heads/${branch}`]).out };
}

// Why the working tree cannot move from HEAD to `target`, or null. It writes nothing. Git overwrites ignored files
// without a refusal, so an ignored file at a path that `target` adds blocks here. Without `--no-optional-locks`, `status`
// rewrites the index, and Git can then miss an edit of an assume-unchanged file made in the second of its checkout.
function updateBlock(cwd, target) {
  if (busy(cwd)) return 'a merge or rebase in progress';
  if (required(cwd, ['--no-optional-locks', 'status', '--porcelain', '--untracked-files=normal'])) return 'uncommitted or untracked changes';
  const root = required(cwd, ['rev-parse', '--show-toplevel']);
  const added = required(cwd, ['diff', '--name-only', '-z', '--no-renames', '--diff-filter=A', 'HEAD', target]).split('\0').filter(Boolean);
  const ignored = added.find((file) => fs.lstatSync(path.join(root, file), { throwIfNoEntry: false }));
  if (ignored) return `the ignored file ${ignored}, which the upstream adds`;
  const dryRun = git(cwd, ['read-tree', '-n', '-u', '-m', 'HEAD', target]);
  return dryRun.status === 0 ? null : `a Git refusal (${dryRun.error.split('\n')[0]})`;
}

// Start check of an unattended run. It fetches and compares, and moves no branch: `base` is where a new branch starts,
// and `pending` says that a kept branch still needs `fast-forward`, so the caller can save the result before the update.
function upstreamCheck(cwd, input) {
  if (!UPSTREAM_ACTIONS.includes(input.action)) throw new Error('Use action "create" (a new branch), "keep" (the current branch), or "fast-forward" (the pending update of a kept branch).');
  if (input.action === 'fast-forward') return fastForward(cwd, input);
  const head = commit(cwd, 'HEAD');
  const current = active(cwd);
  const check = { status: 'ready', action: input.action, head, current, upstream: null, upstream_sha: null, relation: 'none',
    base: head, pending: false, stale: false, blocked: null, fetch: null, notices: [] };
  const config = current ? upstreamOf(cwd, current) : null;
  if (!config) return check;
  check.upstream = config.ref || null;
  if (config.remote !== '.') {
    check.fetch = refreshRemote(cwd, config.remote);
    check.stale = check.fetch.status === 'failed';
  }
  const failure = check.stale ? `the fetch failed (${check.fetch.reason})` : '';
  const upstreamSha = config.ref ? git(cwd, ['rev-parse', '--verify', '--quiet', `${config.ref}^{commit}`]).out : '';
  if (!upstreamSha) {
    check.notices.push(`The base could not be confirmed: ${failure ? `${failure} and ` : ''}${config.ref || `the upstream of ${current}`} has no local reference to compare. The change continues from the local HEAD.`);
    return check;
  }
  check.upstream_sha = upstreamSha;
  if (check.stale) check.notices.push(`The base may be stale: ${failure}, so it was compared with the last known ${config.ref}.`);
  const [ahead, behind] = required(cwd, ['rev-list', '--left-right', '--count', `HEAD...${upstreamSha}`]).split(/\s+/).map(Number);
  check.relation = ahead && behind ? 'diverged' : behind ? 'behind' : ahead ? 'ahead' : 'up-to-date';
  if (check.relation === 'diverged') check.notices.push(`${current} has diverged from ${config.ref}; the change continues from the local HEAD. Reconcile the branch by hand.`);
  if (check.relation !== 'behind') return check;
  check.blocked = updateBlock(cwd, upstreamSha);
  if (check.blocked) {
    check.notices.push(`${current} is behind ${config.ref}, but the update is blocked by ${check.blocked}; the change continues from the local HEAD.`);
  } else if (input.action === 'create') {
    check.base = upstreamSha;
    check.notices.push(`The change branch starts from ${config.ref} (${upstreamSha.slice(0, 12)}); the local ${current} stays in place.`);
  } else check.pending = true;
  return check;
}

// The pending update that `keep` reported. Only a fast-forward; running it again after it completed reports the same success.
function fastForward(cwd, input) {
  if (typeof input.branch !== 'string' || !input.branch) throw new Error('Enter the kept branch, the `current` that "keep" returned.');
  const target = commit(cwd, input.sha);
  const contains = () => git(cwd, ['merge-base', '--is-ancestor', target, 'HEAD']).status === 0;
  const current = active(cwd);
  let blocked = current === input.branch ? null : `the active branch, which is ${current || 'a detached HEAD'}`;
  if (!blocked && !contains()) {
    blocked = updateBlock(cwd, target);
    if (!blocked) {
      const merged = git(cwd, ['merge', '--ff-only', '--no-overwrite-ignore', target]);
      if (merged.status !== 0 || !contains()) blocked = `a Git refusal (${merged.error.split('\n')[0] || 'git merge --ff-only did not update HEAD'})`;
    }
  }
  const head = commit(cwd, 'HEAD');
  return { status: 'ready', action: input.action, head, current, base: head, updated: !blocked, blocked,
    notices: [blocked ? `${input.branch} is behind its upstream, but the update is blocked by ${blocked}; the change continues from the local HEAD.`
      : `${input.branch} was fast-forwarded to its upstream (${target.slice(0, 12)}) before the change started.`] };
}

function inspect(cwd, options = {}) {
  const head = commit(cwd, 'HEAD');
  if (busy(cwd)) throw new Error('A merge or rebase is in progress. Finish it before creating a branch.');
  const fetch = options.fetch === false ? undefined : refreshRemotes(cwd);
  const current = git(cwd, ['symbolic-ref', '--quiet', 'HEAD']).out || null;
  const refs = required(cwd, ['for-each-ref', '--format=%(refname)\t%(objectname)\t%(symref)', 'refs/heads', 'refs/remotes'])
    .split('\n').filter(Boolean).map((line) => {
      const [ref, sha, symbolic] = line.split('\t');
      return { ref, sha, symbolic };
    }).filter((r) => !r.symbolic).sort((a, b) => a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0);
  const history = required(cwd, ['rev-list', '--first-parent', '--max-count=20', 'HEAD']).split('\n');
  let parent = null;
  for (const sha of history) {
    const match = refs.find((r) => r.ref !== current && r.sha === sha);
    if (match) { parent = match.ref; break; }
  }
  const bases = [current, parent, ...refs.filter((r) => r.ref.endsWith('/main')).map((r) => r.ref),
    ...refs.filter((r) => r.ref.endsWith('/master')).map((r) => r.ref)].filter(Boolean);
  return { status: 'ready', head, current: active(cwd), parent, bases: [...new Set(bases)], ...(fetch && { fetch }) };
}

// Whether a branch name is a change branch, by its type prefix. Reads no repository state.
function classify(input) {
  if (typeof input.branch !== 'string' || !input.branch) throw new Error('Enter the branch name to classify.');
  const change_branch = CHANGE_BRANCH_TYPES.some((type) => input.branch.startsWith(`${type}/`));
  return { status: 'ready', branch: input.branch, change_branch };
}

function parseRequest(text) {
  return text.trim() ? JSON.parse(text) : {};
}

// Use the CLI reader and the operation's context-free checks, without fetching or creating a branch.
function validateExample(operation, text) {
  const input = parseRequest(text);
  if ((operation === 'name' || operation === 'create') && usesPlaceholder(input)) branchName(input);
  if (input.cancelled === true) return input;
  if (operation === 'preview') formatBranchName(input);
  else if (operation === 'name') branchName(input);
  else if (operation === 'base') checkBase(input.base);
  else if (operation === 'classify') classify(input);
  else if (operation === 'upstream' && !UPSTREAM_ACTIONS.includes(input.action)) throw new Error('Use action "create", "keep", or "fast-forward".');
  else if (operation === 'create') { branchName(input); checkBase(input.base); }
  return input;
}

function execute(operation, input = {}, cwd = process.cwd()) {
  let branch = null;
  let attempted = false;
  const displayOnly = operation === 'preview';
  const placeholder = (operation === 'name' || operation === 'create') && usesPlaceholder(input);
  try {
    if (placeholder) branchName(input);
    if (input.cancelled === true) return { status: 'cancelled', created: false, active_branch: displayOnly ? null : active(cwd) };
    if (displayOnly) return preview(input);
    required(cwd, ['rev-parse', '--show-toplevel']);
    if (operation === 'inspect') return inspect(cwd, input);
    if (operation === 'name') return { status: 'ready', branch: name(cwd, input) };
    if (operation === 'base') return { status: 'ready', base: input.base, sha: commit(cwd, input.base) };
    if (operation === 'classify') return classify(input);
    if (operation === 'upstream') return upstreamCheck(cwd, input);
    if (operation !== 'create') throw new Error('Use inspect, preview, name, base, classify, upstream, or create.');
    branch = name(cwd, input);
    const sha = commit(cwd, input.base);
    if (sha !== input.sha) throw new Error('The base changed. Select and resolve the base again.');
    if (busy(cwd)) throw new Error('A merge or rebase is in progress. No branch was created.');
    if (input.require_clean === true && required(cwd, ['status', '--porcelain'])) throw new Error('Uncommitted changes exist. Commit them before creating this branch.');
    attempted = true;
    const result = git(cwd, ['switch', '--no-track', '-c', branch, sha]);
    const created = git(cwd, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]).status === 0;
    if (result.status !== 0) return { status: 'failed', reason: result.error, attempted, created, active_branch: active(cwd), incomplete: 'creation and switch verification' };
    if (active(cwd) !== branch || commit(cwd, 'HEAD') !== sha) throw new Error('Creation ran, but active branch or HEAD verification failed.');
    return { status: 'completed', branch, base: input.base, sha, created: true, active_branch: branch };
  } catch (error) {
    return { status: 'failed', reason: error.message, attempted, created: attempted && branch ? git(cwd, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]).status === 0 : false,
      active_branch: displayOnly || placeholder ? null : active(cwd), ...(operation === 'create' ? { incomplete: attempted ? 'completion verification' : 'creation not executed' } : {}) };
  }
}

const NB = 'node sai/tools/new-change-branch.js';
const NB_INPUT = { '--input-file': { once: true } };

const USAGE = {
  subcommands: {
    inspect: {
      usage: [`${NB} inspect [--input-file <path>]`],
      notes: ['Lists the candidate bases (refreshing the remote-tracking references first). The optional JSON input is {"fetch": false} to skip the refresh; stdin is also accepted.'],
      examples: [`${NB} inspect --input-file inspect-input.json`],
      content: [{ invocation: `${NB} inspect --input-file inspect-input.json`, text: JSON.stringify({ fetch: false }, null, 2) }],
      flags: NB_INPUT,
    },
    preview: {
      usage: [`${NB} preview --input-file <path>`],
      notes: ['The JSON input is {"type": "feat|fix|docs|chore", "name": "...", "id": "..."}; prints the branch name formatting for display without Git validation or branch-existence lookup. Use the literal identifier "<id>" for a pending issue number; a known identifier is preserved exactly and an omitted identifier omits its separator.'],
      examples: [`${NB} preview --input-file branch-preview.json`],
      content: [{ invocation: `${NB} preview --input-file branch-preview.json`, text: JSON.stringify({ type: 'feat', name: 'add export', id: '<id>' }, null, 2) }],
      flags: NB_INPUT,
    },
    name: {
      usage: [`${NB} name --input-file <path>`],
      notes: ['The JSON input is {"type": "feat|fix|docs|chore", "name": "...", "id": "..."}; prints the branch name it produces.'],
      examples: [`${NB} name --input-file branch-name.json`],
      content: [{ invocation: `${NB} name --input-file branch-name.json`, text: JSON.stringify({ type: 'feat', name: 'add export', id: '42' }, null, 2) }],
      flags: NB_INPUT,
    },
    base: {
      usage: [`${NB} base --input-file <path>`],
      notes: ['The JSON input is {"base": "<ref>"}; resolves the base to its commit.'],
      examples: [`${NB} base --input-file branch-base.json`],
      content: [{ invocation: `${NB} base --input-file branch-base.json`, text: JSON.stringify({ base: 'main' }, null, 2) }],
      flags: NB_INPUT,
    },
    classify: {
      usage: [`${NB} classify --input-file <path>`],
      notes: ['The JSON input is {"branch": "<name>"}; prints whether the branch is a change branch (its name starts with feat/, fix/, docs/, or chore/). Reads no repository state.'],
      examples: [`${NB} classify --input-file branch-classify.json`],
      content: [{ invocation: `${NB} classify --input-file branch-classify.json`, text: JSON.stringify({ branch: 'feat/42_add_export' }, null, 2) }],
      flags: NB_INPUT,
    },
    upstream: {
      usage: [`${NB} upstream --input-file <path>`],
      notes: ['The JSON input is {"action": "create|keep"} or {"action": "fast-forward", "branch": "<current>", "sha": "<upstream_sha>"}. Start check of an unattended run. `create` and `keep` fetch only the remote of the current branch upstream (`--prune`, 30-second limit), compare HEAD with it, and move no branch. For a branch that is only behind, `create` returns the upstream commit as `base`, the start of the new branch, and `keep` returns `pending: true`: then run `fast-forward` with the returned `current` and `upstream_sha`. It updates the kept branch only by fast-forward, returns the resulting HEAD as `base` with `updated`, and can be run again after an interruption. A diverged, blocked, or unconfirmed base stays at HEAD. `notices` holds the lines to report. A detached HEAD or a branch with no upstream is skipped with no notice.'],
      examples: [`${NB} upstream --input-file branch-upstream.json`, `${NB} upstream --input-file branch-fast-forward.json`],
      content: [{ invocation: `${NB} upstream --input-file branch-upstream.json`, text: JSON.stringify({ action: 'create' }, null, 2) },
        { invocation: `${NB} upstream --input-file branch-fast-forward.json`, text: JSON.stringify({ action: 'fast-forward', branch: 'feat/42_add_export', sha: '0123456789abcdef0123456789abcdef01234567' }, null, 2) }],
      flags: NB_INPUT,
    },
    create: {
      usage: [`${NB} create --input-file <path>`],
      notes: ['The JSON input is {"type", "name", "id", "base", "sha", "require_clean"}; use the base and SHA returned by `base`. Creates and switches to the branch. Exit codes: 0 = done; 1 = failed; 2 = usage error.'],
        examples: [`${NB} create --input-file branch-create.json`],
      content: [{ invocation: `${NB} create --input-file branch-create.json`, text: JSON.stringify({ type: 'feat', name: 'add export', id: '42', base: 'main', sha: '0123456789abcdef0123456789abcdef01234567', require_clean: true }, null, 2) }],
      flags: NB_INPUT,
    },
  },
};

if (require.main === module) {
  const guarded = usageKit.handle(USAGE, process.argv.slice(2), {
    json: info => (info.help ? { usage: info.usage, ...(info.notes.length ? { notes: info.notes } : {}), examples: info.examples, ...(info.content.length ? { content: info.content } : {}) }
      : { status: 'failed', reason: info.cause, attempted: false, created: false, active_branch: active(process.cwd()), incomplete: 'invalid input', usage: info.usage, examples: info.examples, ...(info.content.length ? { content: info.content } : {}) }),
  });
  if (guarded !== null) process.exitCode = guarded;
  else try {
    const { argv, inputFile } = extractInputFile(process.argv.slice(2));
    const text = inputFile ? readInput(inputFile) : fs.readFileSync(0, 'utf8');
    const result = execute(argv[0], parseRequest(text));
    console.log(JSON.stringify(result));
    if (result.status === 'failed') process.exitCode = 1;
  } catch (error) {
    console.log(JSON.stringify({ status: 'failed', reason: error.message, attempted: false, created: false, active_branch: active(process.cwd()), incomplete: 'invalid input' }));
    process.exitCode = 1;
  }
}

module.exports = { execute, validateExample, fetchEnvironment, FETCH_TIMEOUT_MS, classify, USAGE, CHANGE_BRANCH_TYPES, UPSTREAM_ACTIONS };
