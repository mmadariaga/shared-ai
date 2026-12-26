#!/usr/bin/env node

'use strict';

/**
 * dispose — the dispose of every worker of one dispose point, in one call (sai/policies/subagent-coordinator.md § Dispose).
 *
 * Per worker, named as `--worker <route>,<session>[,<report-dir>]`:
 *   1. its report directory is renamed to `<report-dir>.retired`, so `subagent-reports.js put` and `live` answer `gone`
 *      from then on and a revived turn writes nothing (the run's `close` later removes the renamed copy);
 *   2. its route's stop runs where it is not a native call of the coordinator:
 *        claude           Claude Code native worker: none here (the coordinator's `TaskStop` in the same batch);
 *        opencode         opencode native worker: the running shells of its session and of every descendant session are
 *                         removed (the opencode stop: the `opencode` CLI lists and deletes them, then lists again);
 *        claude-routed    a worker of an opencode coordinator that runs through Claude Code: `claude-dispatch.js` stop;
 *        opencode-routed  a worker of a Claude Code coordinator that runs through opencode: the running turn of the
 *                         session is stopped through `opencode-dispatch.js`'s turn lock (works from the recorded session
 *                         after a compaction; `TaskStop` on the turn's `Bash` task stays valid while its id is held);
 *   3. every cache-warm chain of the worker is closed (`wait.js`): the chains whose `agent_session` is the worker's session,
 *      and those bound to its report directory (`report_dir`, which a Claude worker without an agent id relies on), whether or not a wait of
 *      it runs, and so is the chain of every `wait.js warm` shell the stop removed, descendants' included.
 *
 * Output: `{ due?, status, results }`. `due` (present only with a claude-route worker) lists `TaskStop <handle>` for each
 * such worker, first, as a reminder that the coordinator's own stop is still owed; it never changes `status`. Then one
 * entry per distinct worker in the order given, each
 * `{ route, session, dir, stop, chains }`: `dir` `{ status: renamed|gone|none|failed, path?, error? }` (`none` when no
 * directory was named), `stop` `{ status: native|removed|stopped|none|failed|unavailable, ... }` (the opencode entry also
 * carries `removed`, `failed`, and `cascade` as below), `chains` `{ closed, close_failed }`. The top `status` is `ok`, or
 * `failed` when any step of any worker failed (exit 1); a usage error exits 2 and changes nothing.
 *
 * opencode shells. The tool lists the shells of the project directory (`--cwd`, required for an opencode worker), keeps the
 * running ones whose `metadata.sessionID` is the worker's session, removes each, and lists again: a shell counts as removed
 * only when the second listing no longer shows it. `stop.status`: `removed`, `none` (no running shell), `failed` (a shell
 * still listed), or `unavailable` (no `opencode` CLI, or a listing that did not answer). A worker's own helpers are child
 * sessions: when the listing holds a running shell of another session, the tool reads the session tree (`parent_id` of
 * `session_v2` in `opencode.db`, read-only, through `opencode-db.js`) and removes the running shells of every descendant of
 * each named session from the same listing. The calling session (`OPENCODE_SESSION_ID`) and its ancestors are never
 * touched, so the main session's chain stays open. The entry then carries `cascade`
 * `{ status: ok|unavailable, reason?, removed, failed, closed, close_failed }`; it never changes the worker's status.
 *
 * The raw method-and-path form carries the directory in the query. The `--param` form is silently ignored by the
 * server, which would then act on its default directory.
 */

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { resolveOpencode } = require('./opencode-launcher');
const { defaultLoadSqlite, openOpencodeDatabase, opencodeChildren } = require('./opencode-db');
const usageKit = require('./usage');

const CHAIN_ID = /^[0-9a-f]{16}$/;
const SESSION = /^[A-Za-z0-9_-]+$/;
const SHELL = /^sh_[A-Za-z0-9_-]+$/;
const ROUTES = ['claude', 'opencode', 'claude-routed', 'opencode-routed'];
const USAGE = {
  general: {
    usage: ['node sai/tools/dispose.js --worker <route>,<session>[,<report-dir>] [--worker ...] [--cwd <project-root>]'],
    notes: [
      `Disposes every worker of one dispose point: renames its report directory to <dir>.retired, runs its route's stop, and closes its cache-warm chains by session or original report directory. <route> is one of ${ROUTES.join(', ')}.`,
      'claude workers are stopped by the coordinator\'s own TaskStop in the same batch; opencode workers need --cwd (the project root) for their shells.',
      'Prints { due?, status: ok|failed, results: [{ route, session, dir, stop, chains }] }, one entry per distinct worker in the order given; exit 1 when a step failed, 2 on a usage error (nothing changed).',
      'due: present only when a claude-route worker is disposed, first in the output: one `TaskStop <handle>` per such worker, the native stops the coordinator still owes. A reminder only: it never changes status.',
      'dir.status: renamed (to <dir>.retired), gone (already absent), none (no directory named), or failed. chains: { closed, close_failed }, the worker’s warming chains closed whether or not a wait runs.',
      'stop.status: native (claude: the coordinator\'s TaskStop), removed, none, failed, or unavailable (opencode shells: removed only when a second listing no longer shows them), stopped or none (claude-routed and opencode-routed turns), failed.',
      'opencode cascade: the running shells of every descendant session are removed too, never the calling session or its ancestors; the entry carries cascade { status: ok|unavailable, reason?, removed, failed, closed, close_failed }, which never changes the worker\'s status.',
    ],
    examples: [
      'node sai/tools/dispose.js --worker claude,agent-0123456789,/path/to/sai-transfer-AbC123',
      'node sai/tools/dispose.js --worker opencode,ses_0123456789abcdef,/path/to/sai-transfer-AbC123 --worker opencode,ses_fedcba9876543210 --cwd /path/to/project',
      'node sai/tools/dispose.js --worker opencode-routed,ses_0123456789abcdef,/path/to/sai-transfer-AbC123',
    ],
    flags: { '--worker': true, '--cwd': { once: true } },
    required: ['--worker'],
  },
};
const WORST_FIRST = ['unavailable', 'failed', 'removed', 'none'];
const CALL_TIMEOUT_MS = 20000;
const MAX_ANCESTORS = 16;

/** A misuse of the command line (exit 2). */
class UsageError extends Error {}

const location = directory => `location[directory]=${encodeURIComponent(directory)}`;

/** One `opencode api` call: `{ ok, body }`, where `body` is the parsed JSON of a response that has one. */
function defaultRun(method, apiPath) {
  const { command } = resolveOpencode();
  if (command === null) return { ok: false };
  const result = spawnSync(command, ['api', method, apiPath], { encoding: 'utf8', timeout: CALL_TIMEOUT_MS });
  if (result.error || result.status !== 0) return { ok: false };
  const text = result.stdout.trim();
  if (!text) return { ok: true };
  try { return { ok: true, body: JSON.parse(text) }; } catch { return { ok: false }; }
}

/**
 * The listed shells (the running ones only when `runningOnly`) as `{ id, command }` keyed by `metadata.sessionID`, or
 * `null` when the listing failed. `command` is the launch line as typed, or `undefined` for an entry without one.
 */
function listShells(run, directory, runningOnly) {
  const listing = run('GET', `/api/shell?${location(directory)}`);
  if (!listing.ok || !Array.isArray(listing.body?.data)) return null;
  const bySession = new Map();
  for (const shell of listing.body.data) {
    if ((runningOnly && shell?.status !== 'running') || !SHELL.test(shell?.id ?? '') || typeof shell?.metadata?.sessionID !== 'string') continue;
    const entries = bySession.get(shell.metadata.sessionID) ?? [];
    entries.push({ id: shell.id, command: typeof shell.command === 'string' ? shell.command : undefined });
    bySession.set(shell.metadata.sessionID, entries);
  }
  return bySession;
}

/** The arguments of a launch line: whitespace separates them, single or double quotes group one, and `\` is literal. */
function splitCommand(command) {
  const args = [];
  let current = '';
  let started = false;
  let quote = null;
  for (const char of command) {
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
    } else if (char === '"' || char === "'") {
      quote = char;
      started = true;
    } else if (/\s/.test(char)) {
      if (started) args.push(current);
      current = '';
      started = false;
    } else {
      current += char;
      started = true;
    }
  }
  if (started) args.push(current);
  return args;
}

/**
 * The chain id a `wait.js warm` launch line names, from `--chain <id>` or the `--state <token>` that `decode` turns into
 * a state; `null` for any other command, a missing value, or a token that does not decode (those close no chain).
 */
function warmChain(command, decode) {
  if (typeof command !== 'string') return null;
  const args = splitCommand(command);
  const script = args.findIndex(arg => path.win32.basename(arg) === 'wait.js');
  if (script < 0 || args[script + 1] !== 'warm') return null;
  const rest = args.slice(script + 2);
  const chain = rest[rest.indexOf('--chain') + 1];
  if (rest.includes('--chain') && CHAIN_ID.test(chain ?? '')) return chain;
  const token = rest[rest.indexOf('--state') + 1];
  if (!rest.includes('--state') || token === undefined) return null;
  const state = decode(token);
  return CHAIN_ID.test(state?.chain ?? '') ? state.chain : null;
}

/** The sessions' chains to close: the distinct chain ids of each session's running `warm` shells. */
function chainsOf(entries, decode) {
  return [...new Set(entries.map(entry => warmChain(entry.command, decode)).filter(Boolean))];
}

/**
 * Close each chain once through the installed `wait.js` module (the root `resolveGlobalRoot('opencode')` names). A
 * chain closes when the answer is `closed` or `already-closed`; any other answer, an older `wait.js` without `close`,
 * or a thrown error leaves it in the failed list.
 */
function defaultWarmer(harness = 'opencode') {
  let loaded;
  const load = () => {
    if (loaded) return loaded;
    const fetchDirectories = ['skills/fetch', 'skills/universal/fetch'].map(directory => path.resolve(__dirname, '..', '..', directory, 'harness-root.js'));
    const harnessRoot = require(fetchDirectories.find(file => fs.existsSync(file)) ?? fetchDirectories[0]);
    const root = harnessRoot.resolveGlobalRoot(harness);
    loaded = require(path.join(root, 'skills', 'sai-cache-warmer', 'wait.js'));
    return loaded;
  };
  return {
    decode: token => { try { return load().decodeStateToken?.(token) ?? null; } catch { return null; } },
    close: chain => load().closeChain(chain).status,
    closeSession: (session, dir) => load().closeSessionChains(harness, session, { reportDir: dir }).closed,
  };
}
const CLOSED = ['closed', 'already-closed'];

/** The chains of the entries, closed once each: `{ closed, close_failed }` of one session, from the shared `outcomes`. */
function closeChains(chains, outcomes, warmer) {
  for (const chain of chains) {
    if (outcomes.has(chain)) continue;
    let answer;
    try { answer = warmer.close(chain); } catch { answer = 'failed'; }
    outcomes.set(chain, CLOSED.includes(answer));
  }
  return { closed: chains.filter(chain => outcomes.get(chain)), close_failed: chains.filter(chain => !outcomes.get(chain)) };
}

/** The session that runs the tool and its ancestors (`parent_id` upward), which a cascade never touches. */
function protectedSessions(db, caller) {
  const protectedIds = new Set();
  const select = db.prepare('SELECT parent_id FROM session_v2 WHERE id = ?');
  for (let id = caller, depth = 0; id && !protectedIds.has(id) && depth <= MAX_ANCESTORS; depth += 1) {
    protectedIds.add(id);
    id = select.get(id)?.parent_id;
  }
  return protectedIds;
}

/**
 * The default session-tree reader: `sessions` to a Map of each session to the ids of its descendants, the calling
 * session and its ancestors left out. It throws when the opencode database cannot be read.
 */
function defaultTree(env = process.env, loadSqlite = defaultLoadSqlite) {
  return sessions => {
    const db = openOpencodeDatabase(env, loadSqlite);
    try {
      const guarded = protectedSessions(db, env.OPENCODE_SESSION_ID);
      return new Map(sessions.map(session => [session, opencodeChildren(db, session).map(child => child.id).filter(id => !guarded.has(id))]));
    } finally {
      db.close();
    }
  };
}

const cascadeEntry = (status, extra = {}) => ({ status, removed: [], failed: [], closed: [], close_failed: [], ...extra });

/**
 * The descendant shells of each named session: `null` when the listing holds no running shell outside the named
 * sessions (nothing to cascade, no database read), otherwise a Map of each session to `{ status, reason?, shells }`.
 */
function planCascade(sessions, running, tree) {
  const named = new Set(sessions);
  if (![...running.keys()].some(session => !named.has(session))) return null;
  let descendants;
  try { descendants = tree(sessions); } catch (error) {
    return new Map(sessions.map(session => [session, { status: 'unavailable', reason: error?.message ?? 'The session tree could not be read', shells: [] }]));
  }
  return new Map(sessions.map(session => {
    const ids = (descendants.get(session) ?? []).filter(id => !named.has(id));
    return [session, { status: 'ok', shells: ids.flatMap(id => running.get(id) ?? []) }];
  }));
}

/**
 * One entry per session, from one running listing and one verifying listing whatever the number of sessions. The
 * chains of the removed `warm` shells close after the removal, whatever its outcome.
 */
function disposeSessions(sessions, cwd, run, warmer, tree) {
  const empty = session => ({ session, status: 'none', removed: [], failed: [], closed: [], close_failed: [] });
  const running = listShells(run, cwd, true);
  if (running === null) return sessions.map(session => ({ ...empty(session), status: 'unavailable' }));
  const found = new Map(sessions.map(session => [session, running.get(session) ?? []]));
  const cascade = planCascade(sessions, running, tree);
  const below = session => cascade?.get(session)?.shells ?? [];
  const targets = [...new Set([...found.values(), ...sessions.map(below)].flat().map(shell => shell.id))];
  const withCascade = (entry, outcome) => (cascade ? { ...entry, cascade: outcome } : entry);
  if (!targets.length) return sessions.map(session => withCascade(empty(session), cascade && cascadeEntry(cascade.get(session).status, cascade.get(session).reason ? { reason: cascade.get(session).reason } : {})));
  for (const id of targets) run('DELETE', `/api/shell/${id}?${location(cwd)}`);
  const left = listShells(run, cwd, false);
  const stillListed = new Set(left === null ? [] : [...left.values()].flat().map(shell => shell.id));
  const outcomes = new Map();
  return sessions.map(session => {
    const shells = found.get(session);
    const descendants = below(session);
    const closingDescendants = closeChains(chainsOf(descendants, warmer.decode), outcomes, warmer);
    const descendantIds = descendants.map(shell => shell.id);
    const plan = cascade?.get(session);
    const outcome = plan && cascadeEntry(plan.status, {
      ...(plan.reason ? { reason: plan.reason } : {}),
      removed: left === null ? [] : descendantIds.filter(id => !stillListed.has(id)),
      failed: left === null ? descendantIds : descendantIds.filter(id => stillListed.has(id)),
      ...closingDescendants,
    });
    if (!shells.length) return withCascade(empty(session), outcome);
    const ids = shells.map(shell => shell.id);
    const closing = closeChains(chainsOf(shells, warmer.decode), outcomes, warmer);
    if (left === null) return withCascade({ session, status: 'unavailable', removed: [], failed: ids, ...closing }, outcome);
    const remaining = new Set((left.get(session) ?? []).map(shell => shell.id));
    const failed = ids.filter(id => remaining.has(id));
    return withCascade({ session, status: failed.length ? 'failed' : 'removed', removed: ids.filter(id => !remaining.has(id)), failed, ...closing }, outcome);
  });
}

/** A misuse of `--worker`: `{ route, session, dir }` or a `UsageError`. */
function parseWorker(value) {
  const parts = typeof value === 'string' ? value.split(',') : [];
  const [route, session, ...rest] = parts;
  const dir = rest.length ? rest.join(',') : null;
  if (!ROUTES.includes(route)) throw new UsageError(`--worker must start with a route: one of ${ROUTES.join(', ')}`);
  if (!SESSION.test(session ?? '')) throw new UsageError('--worker must name the worker\'s session (its captured handle) after the route');
  if (dir !== null && !path.isAbsolute(dir)) throw new UsageError('--worker must name the report directory as an absolute path');
  return { route, session, dir };
}

function parseArguments(args) {
  const workers = [];
  let cwd;
  for (let i = 0; i < args.length; i += 2) {
    if (!['--worker', '--cwd'].includes(args[i]) || i + 1 >= args.length) throw new UsageError(`Unexpected argument ${args[i]}`);
    if (args[i] === '--worker') workers.push(parseWorker(args[i + 1]));
    else if (cwd !== undefined) throw new UsageError('--cwd accepts one value');
    else cwd = args[i + 1];
  }
  if (!workers.length) throw new UsageError('--worker is required');
  if (workers.some(worker => worker.route === 'opencode') && (typeof cwd !== 'string' || !cwd)) throw new UsageError('--cwd must be the project root when an opencode worker is disposed');
  const seen = new Set();
  return { workers: workers.filter(worker => !seen.has(`${worker.route}:${worker.session}`) && seen.add(`${worker.route}:${worker.session}`)), cwd };
}

/** Rename a worker's report directory so the original path no longer exists (`gone` for `put` and `live`). */
function retireDirectory(dir, io = fs) {
  if (dir === null) return { status: 'none' };
  dir = path.resolve(dir);
  const target = `${dir}.retired`;
  try {
    const stat = io.lstatSync(dir);
    if (!stat.isDirectory() || stat.isSymbolicLink() || !io.existsSync(path.join(dir, '.sai-transfer'))) return { status: 'failed', path: dir, error: 'Not a report directory' };
  } catch (error) {
    if (error.code === 'ENOENT') return { status: 'gone', path: dir };
    return { status: 'failed', path: dir, error: error.message };
  }
  try {
    if (io.existsSync(target)) io.rmSync(target, { recursive: true, force: true });
    io.renameSync(dir, target);
    return { status: 'renamed', path: target };
  } catch (error) {
    return { status: 'failed', path: dir, error: error.message };
  }
}

const HARNESS_OF = { claude: 'claude', opencode: 'opencode', 'claude-routed': 'claude', 'opencode-routed': 'opencode' };

/** The default stops of the two cross routes, loaded only when a worker of that route is disposed. */
const defaultStops = {
  'claude-routed': session => require('./claude-dispatch').stopSession(session),
  'opencode-routed': session => require('./opencode-dispatch').stopSession(session),
};

/**
 * Dispose every worker of one point. `deps` injects the shell runner, the warmers per harness, the session tree, the
 * route stops, and the file system, for tests.
 */
function dispose({ workers, cwd }, deps = {}) {
  const run = deps.run ?? defaultRun;
  const warmers = deps.warmers ?? { claude: defaultWarmer('claude'), opencode: defaultWarmer('opencode') };
  const tree = deps.tree ?? defaultTree();
  const stops = deps.stops ?? defaultStops;
  const io = deps.io ?? fs;
  const dirs = new Map(workers.map(worker => [worker, retireDirectory(worker.dir, io)]));
  const native = workers.filter(worker => worker.route === 'opencode');
  const shellEntries = new Map();
  if (native.length) {
    const entries = disposeSessions(native.map(worker => worker.session), cwd, run, warmers.opencode, tree);
    for (const entry of entries) shellEntries.set(entry.session, entry);
  }
  const results = workers.map(worker => {
    let stop;
    const closedByShell = [];
    const failedByShell = [];
    if (worker.route === 'claude') stop = { status: 'native' };
    else if (worker.route === 'opencode') {
      const { session, closed, close_failed: closeFailed, ...rest } = shellEntries.get(worker.session);
      stop = rest;
      closedByShell.push(...closed, ...(rest.cascade?.closed ?? []));
      failedByShell.push(...closeFailed, ...(rest.cascade?.close_failed ?? []));
    } else {
      try { stop = { status: stops[worker.route](worker.session).status }; } catch (error) { stop = { status: 'failed', error: error.message }; }
    }
    let bySession = [];
    const closeFailed = [...failedByShell];
    try { bySession = warmers[HARNESS_OF[worker.route]].closeSession(worker.session, worker.dir) ?? []; } catch (error) { closeFailed.push(`session:${error.message}`); }
    const chains = { closed: [...new Set([...closedByShell, ...bySession])], close_failed: closeFailed };
    return { route: worker.route, session: worker.session, dir: dirs.get(worker), stop, chains };
  });
  const failed = results.some(entry => entry.dir.status === 'failed' || ['failed', 'unavailable'].includes(entry.stop.status));
  // A claude-route worker is stopped by the coordinator's own TaskStop: name each one first, so it cannot be skipped.
  const due = workers.filter(worker => worker.route === 'claude').map(worker => `TaskStop ${worker.session}`);
  return { ...(due.length ? { due } : {}), status: failed ? 'failed' : 'ok', results };
}

function main(argv) {
  const guarded = usageKit.handle(USAGE, argv, {
    json: info => (info.help ? { usage: info.usage, ...(info.notes.length ? { notes: info.notes } : {}), examples: info.examples } : { status: 'error', message: info.cause, usage: info.usage, examples: info.examples }),
  });
  if (guarded !== null) return guarded;
  try {
    const result = dispose(parseArguments(argv));
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return result.status === 'ok' ? 0 : 1;
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    process.stdout.write(`${JSON.stringify({ status: 'error', message: error.message })}\n`);
    return 2;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { USAGE, ROUTES, UsageError, defaultTree, protectedSessions, dispose, disposeSessions, retireDirectory, parseArguments, parseWorker, splitCommand, warmChain, main };
