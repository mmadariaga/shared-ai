'use strict';

// The opencode stop of `sai/tools/dispose.js` (absorbed from the retired `dispose-shells.js`): shell removal, the warm
// chains of removed `wait.js warm` shells, and the cascade to descendant sessions. The CLI, the directory rename, and the
// chain close by session are covered in test/subagent-protocol-tools.test.js.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dispose = require('../sai/tools/dispose');
const { decodeStateToken } = require('../skills/universal/sai-cache-warmer/wait');

const DIRECTORY = '/home/user/my project';
const noDescendants = sessions => new Map(sessions.map(session => [session, []]));
const withoutCascade = ({ cascade, ...entry }) => entry;
const WORST_FIRST = ['unavailable', 'failed', 'removed', 'none'];
/** The single-session and envelope shapes over `disposeSessions`, as the shell tests below read them. */
function disposeSessions({ session, sessions, cwd }, run, warmerStub = { decode: decodeStateToken, close: () => 'closed' }, tree = noDescendants) {
  const single = sessions === undefined;
  const entries = dispose.disposeSessions([...new Set(single ? [session] : sessions)], cwd, run, warmerStub, tree);
  if (single) {
    const { session: _session, ...entry } = entries[0];
    return entry;
  }
  return { status: WORST_FIRST.find(status => entries.some(entry => entry.status === status)), results: entries };
}
/** The shell-removal tests below predate the cascade: they read the result without it, over a session tree with no children. */
const disposeShells = (input, run, warmer, tree = noDescendants) => {
  const result = disposeSessions(input, run, warmer, tree);
  return result.results ? { ...result, results: result.results.map(withoutCascade) } : withoutCascade(result);
};
const shell = (id, session, status = 'running') => ({ id, status, metadata: { sessionID: session } });

/** A stubbed `opencode api`: shells that vanish when deleted, and a record of every call. */
function server(shells, { refuseDelete = [], failListing = false, failAfterDelete = false } = {}) {
  const calls = [];
  let deleted = false;
  const run = (method, apiPath) => {
    calls.push([method, apiPath]);
    if (method === 'GET') {
      if (failListing || (failAfterDelete && deleted)) return { ok: false };
      return { ok: true, body: { location: { directory: DIRECTORY }, data: shells.map(item => ({ ...item })) } };
    }
    const id = /^\/api\/shell\/([^?]+)/.exec(apiPath)[1];
    deleted = true;
    if (refuseDelete.includes(id)) return { ok: false };
    shells.splice(shells.findIndex(item => item.id === id), 1);
    return { ok: true };
  };
  return { run, calls };
}

test('E8 it removes every running shell of the session and no shell of another session', () => {
  const { run, calls } = server([shell('sh_a', 'ses_1'), shell('sh_b', 'ses_2'), shell('sh_c', 'ses_1'), shell('sh_d', 'ses_1', 'exited')]);
  assert.deepEqual(disposeShells({ session: 'ses_1', cwd: DIRECTORY }, run), { status: 'removed', removed: ['sh_a', 'sh_c'], failed: [], closed: [], close_failed: [] });
  const deletes = calls.filter(([method]) => method === 'DELETE').map(([, apiPath]) => apiPath);
  assert.deepEqual(deletes, ['/api/shell/sh_a?location[directory]=%2Fhome%2Fuser%2Fmy%20project', '/api/shell/sh_c?location[directory]=%2Fhome%2Fuser%2Fmy%20project']);
  assert.ok(calls.every(([, apiPath]) => apiPath.includes('?location[directory]=%2Fhome%2Fuser%2Fmy%20project')), 'every call carries the URL-encoded directory inline');
});

test('E15 a worker with no running shell is reported as none, and nothing is deleted', () => {
  const { run, calls } = server([shell('sh_b', 'ses_2'), shell('sh_x', 'ses_1', 'killed')]);
  assert.deepEqual(disposeShells({ session: 'ses_1', cwd: DIRECTORY }, run), { status: 'none', removed: [], failed: [], closed: [], close_failed: [] });
  assert.deepEqual(calls.map(([method]) => method), ['GET']);
});

test('E15 a shell still listed after its removal is failed, and the others are removed', () => {
  const { run } = server([shell('sh_a', 'ses_1'), shell('sh_b', 'ses_1')], { refuseDelete: ['sh_b'] });
  assert.deepEqual(disposeShells({ session: 'ses_1', cwd: DIRECTORY }, run), { status: 'failed', removed: ['sh_a'], failed: ['sh_b'], closed: [], close_failed: [] });
});

test('E14 an unreachable server or a failed second listing is unavailable', () => {
  assert.deepEqual(disposeShells({ session: 'ses_1', cwd: DIRECTORY }, server([], { failListing: true }).run), { status: 'unavailable', removed: [], failed: [], closed: [], close_failed: [] });
  const after = disposeShells({ session: 'ses_1', cwd: DIRECTORY }, server([shell('sh_a', 'ses_1')], { failAfterDelete: true }).run);
  assert.equal(after.status, 'unavailable');
  assert.deepEqual(after.removed, [], 'nothing is reported removed that the second listing did not confirm');
});

test('an id that is not a shell id is never put in a request path', () => {
  const { run, calls } = server([shell('../../etc', 'ses_1')]);
  assert.equal(disposeShells({ session: 'ses_1', cwd: DIRECTORY }, run).status, 'none');
  assert.deepEqual(calls.map(([method]) => method), ['GET']);
});

const listings = calls => calls.filter(([method]) => method === 'GET').length;

test('E9 several sessions share one running listing and one verifying listing, and the envelope follows the order given', () => {
  const { run, calls } = server([shell('sh_a', 'ses_1'), shell('sh_b', 'ses_2'), shell('sh_c', 'ses_3'), shell('sh_d', 'ses_1')]);
  const result = disposeShells({ sessions: ['ses_2', 'ses_1', 'ses_4'], cwd: DIRECTORY }, run);
  assert.deepEqual(result, {
    status: 'removed',
    results: [
      { session: 'ses_2', status: 'removed', removed: ['sh_b'], failed: [], closed: [], close_failed: [] },
      { session: 'ses_1', status: 'removed', removed: ['sh_a', 'sh_d'], failed: [], closed: [], close_failed: [] },
      { session: 'ses_4', status: 'none', removed: [], failed: [], closed: [], close_failed: [] },
    ],
  });
  assert.equal(listings(calls), 2, 'two listings whatever the number of sessions');
  assert.equal(calls.filter(([method]) => method === 'DELETE').length, 3);
});

test('E9 the top status is the worst entry: unavailable > failed > removed > none', () => {
  const none = disposeShells({ sessions: ['ses_8', 'ses_9'], cwd: DIRECTORY }, server([shell('sh_a', 'ses_1')]).run);
  assert.equal(none.status, 'none');
  const failed = disposeShells({ sessions: ['ses_1', 'ses_2', 'ses_9'], cwd: DIRECTORY }, server([shell('sh_a', 'ses_1'), shell('sh_b', 'ses_2')], { refuseDelete: ['sh_a'] }).run);
  assert.equal(failed.status, 'failed');
  const unavailable = disposeShells({ sessions: ['ses_1', 'ses_2'], cwd: DIRECTORY }, server([shell('sh_a', 'ses_1')], { failAfterDelete: true }).run);
  assert.equal(unavailable.status, 'unavailable');
  assert.deepEqual(unavailable.results.map(entry => entry.status), ['unavailable', 'none'], 'a session with no shell stays none');
  assert.equal(disposeShells({ sessions: ['ses_1', 'ses_2'], cwd: DIRECTORY }, server([], { failListing: true }).run).status, 'unavailable');
});

test('E10 a refused delete in one session leaves the other sessions removed, each with its own status', () => {
  const { run } = server([shell('sh_a', 'ses_1'), shell('sh_b', 'ses_2'), shell('sh_c', 'ses_1')], { refuseDelete: ['sh_b'] });
  const result = disposeShells({ sessions: ['ses_1', 'ses_2'], cwd: DIRECTORY }, run);
  assert.equal(result.status, 'failed');
  assert.deepEqual(result.results, [
    { session: 'ses_1', status: 'removed', removed: ['sh_a', 'sh_c'], failed: [], closed: [], close_failed: [] },
    { session: 'ses_2', status: 'failed', removed: [], failed: ['sh_b'], closed: [], close_failed: [] },
  ]);
});

// ---- closing the cache-warm chain of a removed `wait.js warm` shell ----
const { stateToken } = require('../skills/universal/sai-cache-warmer/wait');
const { splitCommand, warmChain } = dispose;

const CHAIN_A = '0123456789abcdef';
const CHAIN_B = 'fedcba9876543210';
const withCommand = (id, session, command, status = 'running') => ({ ...shell(id, session, status), command });

/** A stubbed warmer: the real token decoder, and a record of each chain it was asked to close. */
function warmer(answers = {}) {
  const closes = [];
  return {
    closes,
    decode: decodeStateToken,
    close: chain => {
      closes.push(chain);
      const answer = answers[chain] ?? 'closed';
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
}

test('E1 E9 a removed warm shell with --chain closes its chain once the shell is gone', () => {
  const { run, calls } = server([withCommand('sh_a', 'ses_1', `node "/home/u/.config/opencode/skills/sai-cache-warmer/wait.js" warm --chain ${CHAIN_A}`)]);
  const stub = warmer();
  const result = disposeShells({ session: 'ses_1', cwd: DIRECTORY }, run, stub);
  assert.deepEqual(result, { status: 'removed', removed: ['sh_a'], failed: [], closed: [CHAIN_A], close_failed: [] });
  assert.deepEqual(stub.closes, [CHAIN_A]);
  assert.equal(calls.at(-1)[0], 'GET', 'the close follows the verifying listing');
});

test('E1 the --state form decodes the token that wait.js exports and closes that chain', () => {
  const token = stateToken({ chain: CHAIN_B, generation: 2, token: 't', interval_ms: 1, closing_ms: 2, armed_ms: 0 });
  const { run } = server([withCommand('sh_a', 'ses_1', `node /x/wait.js warm --state ${token}`)]);
  const stub = warmer();
  assert.deepEqual(disposeShells({ session: 'ses_1', cwd: DIRECTORY }, run, stub).closed, [CHAIN_B]);
  assert.deepEqual(stub.closes, [CHAIN_B]);
});

test('E9 I7 a quoted Windows path with spaces and backslashes is split into arguments', () => {
  const script = 'C:\\Users\\Jane Doe\\.config\\opencode\\skills\\sai-cache-warmer\\wait.js';
  const command = `node "${script}" warm --chain ${CHAIN_A}`;
  assert.deepEqual(splitCommand(command), ['node', script, 'warm', '--chain', CHAIN_A]);
  assert.equal(warmChain(command, decodeStateToken), CHAIN_A);
  assert.equal(warmChain(`node "D:/my tools/wait.js" warm --chain ${CHAIN_A}`, decodeStateToken), CHAIN_A);
  assert.equal(warmChain(`node 'D:/my tools/wait.js' warm --chain ${CHAIN_A}`, decodeStateToken), CHAIN_A);
  const { run } = server([withCommand('sh_a', 'ses_1', command)]);
  assert.deepEqual(disposeShells({ session: 'ses_1', cwd: DIRECTORY }, run, warmer()).closed, [CHAIN_A]);
});

test('E2 a shell that is not a wait.js warm command, has no command, or has an undecodable token closes no chain', () => {
  const { run } = server([
    withCommand('sh_a', 'ses_1', 'node /x/subagent-reports.js watch --dir /tmp/d'),
    shell('sh_b', 'ses_1'),
    withCommand('sh_c', 'ses_1', 'node /x/wait.js warm --state !!not-a-token'),
    withCommand('sh_d', 'ses_1', `node /x/wait.js arm --chain ${CHAIN_A}`),
    withCommand('sh_e', 'ses_1', 'node /x/wait.js warm --chain ../escape'),
  ]);
  const stub = warmer();
  const result = disposeShells({ session: 'ses_1', cwd: DIRECTORY }, run, stub);
  assert.deepEqual(result, { status: 'removed', removed: ['sh_a', 'sh_b', 'sh_c', 'sh_d', 'sh_e'], failed: [], closed: [], close_failed: [] });
  assert.deepEqual(stub.closes, []);
});

test('E10 several shells of the same chain close it once, and an already-closed answer counts as closed', () => {
  const line = `node /x/wait.js warm --chain ${CHAIN_A}`;
  const { run } = server([withCommand('sh_a', 'ses_1', line), withCommand('sh_b', 'ses_1', line)]);
  const stub = warmer({ [CHAIN_A]: 'already-closed' });
  const result = disposeShells({ session: 'ses_1', cwd: DIRECTORY }, run, stub);
  assert.deepEqual(stub.closes, [CHAIN_A]);
  assert.deepEqual([result.closed, result.close_failed], [[CHAIN_A], []]);
  const twoSessions = server([withCommand('sh_a', 'ses_1', line), withCommand('sh_b', 'ses_2', line)]);
  const shared = warmer();
  const envelope = disposeShells({ sessions: ['ses_1', 'ses_2'], cwd: DIRECTORY }, twoSessions.run, shared);
  assert.deepEqual(shared.closes, [CHAIN_A], 'a chain named by two sessions closes once');
  assert.deepEqual(envelope.results.map(entry => entry.closed), [[CHAIN_A], [CHAIN_A]]);
});

test('E3 a failed close lands in close_failed and leaves status and the other chain untouched', () => {
  const { run } = server([
    withCommand('sh_a', 'ses_1', `node /x/wait.js warm --chain ${CHAIN_A}`),
    withCommand('sh_b', 'ses_1', `node /x/wait.js warm --chain ${CHAIN_B}`),
  ]);
  const result = disposeShells({ session: 'ses_1', cwd: DIRECTORY }, run, warmer({ [CHAIN_A]: new Error('locked'), [CHAIN_B]: 'absent' }));
  assert.deepEqual(result, { status: 'removed', removed: ['sh_a', 'sh_b'], failed: [], closed: [], close_failed: [CHAIN_A, CHAIN_B] });
});

test('E11 a warm shell that survives its removal still has its chain closed, with status failed', () => {
  const { run } = server([withCommand('sh_a', 'ses_1', `node /x/wait.js warm --chain ${CHAIN_A}`)], { refuseDelete: ['sh_a'] });
  const stub = warmer();
  assert.deepEqual(disposeShells({ session: 'ses_1', cwd: DIRECTORY }, run, stub), { status: 'failed', removed: [], failed: ['sh_a'], closed: [CHAIN_A], close_failed: [] });
  assert.deepEqual(stub.closes, [CHAIN_A]);
});

test('E11 a failed verifying listing is unavailable and the chain is still closed', () => {
  const { run } = server([withCommand('sh_a', 'ses_1', `node /x/wait.js warm --chain ${CHAIN_A}`)], { failAfterDelete: true });
  const result = disposeShells({ session: 'ses_1', cwd: DIRECTORY }, run, warmer());
  assert.equal(result.status, 'unavailable');
  assert.deepEqual(result.closed, [CHAIN_A]);
});

test('E5 a none listing closes no chain, even when the warm shell belongs to another session', () => {
  const { run, calls } = server([withCommand('sh_a', 'ses_2', `node /x/wait.js warm --chain ${CHAIN_A}`)]);
  const stub = warmer();
  assert.deepEqual(disposeShells({ session: 'ses_1', cwd: DIRECTORY }, run, stub), { status: 'none', removed: [], failed: [], closed: [], close_failed: [] });
  assert.deepEqual(stub.closes, []);
  assert.deepEqual(calls.map(([method]) => method), ['GET']);
});

// ---- the cascade to the descendant sessions of a disposed worker ----
const { DatabaseSync } = (() => { try { return require('node:sqlite'); } catch { return {}; } })();
const sqliteTest = (name, fn) => test(name, { skip: !DatabaseSync && 'node:sqlite is not available in this runtime' }, fn);
const warmLine = chain => `node /x/wait.js warm --chain ${chain}`;
const emptyCascade = (status = 'ok') => ({ status, removed: [], failed: [], closed: [], close_failed: [] });
const treeOf = children => sessions => new Map(sessions.map(session => [session, children[session] ?? []]));

test('E3 E6 the running shells of every descendant are removed with the worker, and their warm chains close', () => {
  const { run, calls } = server([
    withCommand('sh_w', 'ses_w', warmLine(CHAIN_A)),
    withCommand('sh_c', 'ses_child', warmLine(CHAIN_B)),
    shell('sh_g', 'ses_grand'),
    shell('sh_o', 'ses_other'),
  ]);
  const stub = warmer();
  const result = disposeSessions({ session: 'ses_w', cwd: DIRECTORY }, run, stub, treeOf({ ses_w: ['ses_child', 'ses_grand'] }));
  assert.deepEqual(result, {
    status: 'removed', removed: ['sh_w'], failed: [], closed: [CHAIN_A], close_failed: [],
    cascade: { status: 'ok', removed: ['sh_c', 'sh_g'], failed: [], closed: [CHAIN_B], close_failed: [] },
  });
  assert.deepEqual([...stub.closes].sort(), [CHAIN_A, CHAIN_B].sort(), 'both chains close once');
  assert.deepEqual(calls.filter(([method]) => method === 'DELETE').map(([, apiPath]) => /sh_[a-z]+/.exec(apiPath)[0]), ['sh_w', 'sh_c', 'sh_g']);
  assert.equal(listings(calls), 2, 'the cascade shares the two listings');
});

test('E6 a descendant with no running shell is not a failure, and a worker with no shell still cascades', () => {
  const { run } = server([shell('sh_c', 'ses_child'), shell('sh_o', 'ses_other')]);
  const result = disposeSessions({ session: 'ses_w', cwd: DIRECTORY }, run, warmer(), treeOf({ ses_w: ['ses_child', 'ses_idle'] }));
  assert.equal(result.status, 'none');
  assert.deepEqual(result.cascade, { ...emptyCascade(), removed: ['sh_c'] });
  const idle = disposeSessions({ session: 'ses_w', cwd: DIRECTORY }, server([shell('sh_o', 'ses_other')]).run, warmer(), treeOf({ ses_w: ['ses_idle'] }));
  assert.deepEqual(idle, { status: 'none', removed: [], failed: [], closed: [], close_failed: [], cascade: emptyCascade() });
});

test('E6 each worker of a call reports its own descendants, and a named session is never a descendant of another', () => {
  const { run } = server([shell('sh_1', 'ses_1'), shell('sh_a', 'ses_a'), shell('sh_b', 'ses_b'), shell('sh_2', 'ses_2')]);
  const result = disposeSessions({ sessions: ['ses_1', 'ses_2'], cwd: DIRECTORY }, run, warmer(), treeOf({ ses_1: ['ses_a', 'ses_2'], ses_2: ['ses_b'] }));
  assert.equal(result.status, 'removed');
  assert.deepEqual(result.results.map(entry => [entry.session, entry.removed, entry.cascade.removed]), [['ses_1', ['sh_1'], ['sh_a']], ['ses_2', ['sh_2'], ['sh_b']]]);
});

test('I3 a descendant shell that cannot be removed is reported in the cascade and changes no status', () => {
  const { run } = server([shell('sh_w', 'ses_w'), shell('sh_c', 'ses_child')], { refuseDelete: ['sh_c'] });
  const result = disposeSessions({ session: 'ses_w', cwd: DIRECTORY }, run, warmer(), treeOf({ ses_w: ['ses_child'] }));
  assert.equal(result.status, 'removed');
  assert.deepEqual(result.cascade, { ...emptyCascade(), failed: ['sh_c'] });
  const after = disposeSessions({ session: 'ses_w', cwd: DIRECTORY }, server([shell('sh_w', 'ses_w'), shell('sh_c', 'ses_child')], { failAfterDelete: true }).run, warmer(), treeOf({ ses_w: ['ses_child'] }));
  assert.equal(after.status, 'unavailable');
  assert.deepEqual(after.cascade, { ...emptyCascade(), failed: ['sh_c'] });
});

test('E5 an unreadable session tree is reported as unavailable and the named session is disposed as before', () => {
  const { run } = server([withCommand('sh_w', 'ses_w', warmLine(CHAIN_A)), shell('sh_c', 'ses_child')]);
  const unreadable = () => { throw new Error('No opencode database was found'); };
  const result = disposeSessions({ session: 'ses_w', cwd: DIRECTORY }, run, warmer(), unreadable);
  assert.deepEqual(result, {
    status: 'removed', removed: ['sh_w'], failed: [], closed: [CHAIN_A], close_failed: [],
    cascade: { ...emptyCascade('unavailable'), reason: 'No opencode database was found' },
  });
});

test('with no running shell outside the named sessions there is nothing to cascade and the tree is not read', () => {
  const { run } = server([shell('sh_w', 'ses_w'), shell('sh_x', 'ses_w', 'exited')]);
  const unreadable = () => { throw new Error('must not be read'); };
  assert.deepEqual(disposeSessions({ session: 'ses_w', cwd: DIRECTORY }, run, warmer(), unreadable), { status: 'removed', removed: ['sh_w'], failed: [], closed: [], close_failed: [] });
});

/** An opencode.db with the sessions of `parents` (id to parent id), and the data directory that holds it. */
function opencodeData(t, parents) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'dispose-db-'));
  t.after(() => fs.rmSync(data, { recursive: true, force: true }));
  fs.mkdirSync(path.join(data, 'opencode'));
  const db = new DatabaseSync(path.join(data, 'opencode', 'opencode.db'));
  db.exec('CREATE TABLE session_v2 (id TEXT, parent_id TEXT, agent TEXT, title TEXT, directory TEXT, time_created INTEGER); CREATE TABLE session_message (id TEXT, session_id TEXT, type TEXT, seq INTEGER, time_created INTEGER, data TEXT);');
  const insert = db.prepare('INSERT INTO session_v2 (id, parent_id, agent, title, directory, time_created) VALUES (?, ?, ?, ?, ?, ?)');
  Object.entries(parents).forEach(([id, parent], index) => insert.run(id, parent, 'agent', id, DIRECTORY, index));
  db.close();
  return data;
}

sqliteTest('E3 the default reader follows parent_id through children and grandchildren', t => {
  const data = opencodeData(t, { ses_main: null, ses_w: 'ses_main', ses_c1: 'ses_w', ses_c2: 'ses_w', ses_g: 'ses_c1', ses_x: 'ses_main' });
  const { run } = server([shell('sh_w', 'ses_w'), shell('sh_c1', 'ses_c1'), shell('sh_g', 'ses_g'), shell('sh_x', 'ses_x')]);
  const tree = dispose.defaultTree({ XDG_DATA_HOME: data });
  const result = disposeSessions({ session: 'ses_w', cwd: DIRECTORY }, run, warmer(), tree);
  assert.deepEqual([result.removed, result.cascade.status, result.cascade.removed], [['sh_w'], 'ok', ['sh_c1', 'sh_g']]);
});

sqliteTest('E4 the calling session and its ancestors are never reached, and the main session chain stays open', t => {
  const data = opencodeData(t, { ses_main: null, ses_mid: 'ses_main', ses_caller: 'ses_mid', ses_c: 'ses_mid' });
  const { run } = server([
    shell('sh_mid', 'ses_mid'),
    withCommand('sh_caller', 'ses_caller', warmLine(CHAIN_A)),
    withCommand('sh_main', 'ses_main', warmLine(CHAIN_B)),
    shell('sh_c', 'ses_c'),
  ]);
  const stub = warmer();
  const tree = dispose.defaultTree({ XDG_DATA_HOME: data, OPENCODE_SESSION_ID: 'ses_caller' });
  const result = disposeSessions({ session: 'ses_mid', cwd: DIRECTORY }, run, stub, tree);
  assert.equal(result.status, 'removed');
  assert.deepEqual(result.cascade, { ...emptyCascade(), removed: ['sh_c'] });
  assert.deepEqual(stub.closes, [], 'no chain of the caller or the main session closes');
});

sqliteTest('E4 a caller below the worker keeps itself and its ancestors out of the cascade', t => {
  const data = opencodeData(t, { ses_w: null, ses_a: 'ses_w', ses_caller: 'ses_a', ses_sib: 'ses_w' });
  const guarded = dispose.defaultTree({ XDG_DATA_HOME: data, OPENCODE_SESSION_ID: 'ses_caller' });
  assert.deepEqual(guarded(['ses_w']).get('ses_w'), ['ses_sib']);
  assert.deepEqual([...dispose.defaultTree({ XDG_DATA_HOME: data })(['ses_w']).get('ses_w')].sort(), ['ses_a', 'ses_caller', 'ses_sib']);
});

test('E5 the default reader throws when the database or the runtime is missing, which the cascade reports as unavailable', t => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'dispose-nodb-'));
  t.after(() => fs.rmSync(empty, { recursive: true, force: true }));
  assert.throws(() => dispose.defaultTree({ XDG_DATA_HOME: empty })(['ses_w']), /No opencode database/);
  assert.throws(() => dispose.defaultTree({ XDG_DATA_HOME: empty }, () => { throw new Error('no sqlite'); })(['ses_w']), /node:sqlite is not available/);
  const { run } = server([shell('sh_w', 'ses_w'), shell('sh_c', 'ses_c')]);
  const result = disposeSessions({ session: 'ses_w', cwd: DIRECTORY }, run, warmer(), dispose.defaultTree({ XDG_DATA_HOME: empty }));
  assert.equal(result.status, 'removed');
  assert.equal(result.cascade.status, 'unavailable');
  assert.match(result.cascade.reason, /No opencode database/);
});
