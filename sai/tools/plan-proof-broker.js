#!/usr/bin/env node

'use strict';

/**
 * plan-proof-broker — the narrow trusted issuer of Plan proof evidence.
 *
 * The coordinator starts one broker for a run. It holds an Ed25519 private key in
 * memory, loads the approved check plan, and serves one JSON line per connection
 * on a private socket inside the proof directory. A `run` request names an
 * approved check id; the broker executes that check's approved command, writes
 * the evidence record and its complete output, signs the record, and answers the
 * summary. It signs nothing else and executes nothing that is not in the plan.
 *
 * The worker-facing capability is execute-only: any local process that reaches
 * the socket may ask the broker to run an approved check, which is real
 * execution, but it cannot obtain a signature for content of its own or change
 * the approved plan. The public key and its fingerprint are written once to
 * `broker.json`; the fingerprint is printed to the coordinator when the broker
 * starts, and only that record is trusted for verification. A restarted broker
 * mints a new key pair, so evidence signed by the previous one no longer verifies
 * and the checks are run again.
 *
 * The signing key never touches the disk. Signatures are verifiable offline with
 * the public key in `broker.json`, so the broker may be stopped before the
 * coordinator verifies; only `run` needs it alive.
 *
 * Socket: `<proof dir>/broker.sock` on POSIX (mode 0600) when that path fits the
 * UNIX socket limit, else a shortened deterministic reference beside the Plan
 * run directory; a deterministic private pipe on Windows. The reference is derived
 * from the proof directory, never taken from a file, and a stale socket is
 * replaced only when it is an owned socket and nothing answers a ping.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');

const BROKER = 'broker.json';
const SOCKET = 'broker.sock';
const VERSION = 1;
const KEYS = ['version', 'socket', 'public_key', 'key_fingerprint', 'approval', 'project_root', 'pid', 'started_at'];
const REQUEST_TIMEOUT_MS = 120000;

/** A broker that does not answer, refuses, or holds a record the caller did not issue. */
class BrokerError extends Error {
  constructor(message) {
    super(message);
    this.name = 'BrokerError';
  }
}

/** JSON with object keys sorted at every depth: the one serialization the signatures cover. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const keys = Object.keys(value).filter(key => value[key] !== undefined).sort();
    return `{${keys.map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

const fingerprintOf = publicKey => crypto.createHash('sha256')
  .update(publicKey.export({ type: 'spki', format: 'der' }))
  .digest('hex');

const recordBody = record => {
  const { signature, ...body } = record;
  return body;
};

const signRecord = (record, privateKey) => crypto.sign(null, Buffer.from(canonical(recordBody(record))), privateKey).toString('base64');

/** Whether `record.signature` is a valid signature of the record by `publicKey`. */
function verifySignature(record, publicKey) {
  if (!record || typeof record.signature !== 'string' || record.signature === '') return false;
  try {
    return crypto.verify(null, Buffer.from(canonical(recordBody(record))), publicKey, Buffer.from(record.signature, 'base64'));
  } catch (error) {
    return false;
  }
}

/**
 * The one socket reference of a proof directory, derived from the directory alone:
 * a file inside it when a UNIX socket path fits, else a shortened reference beside
 * the Plan run (its name can exceed the sockaddr limit), and a
 * deterministic private pipe on Windows. A client never takes an address from
 * `broker.json`.
 */
function socketReferenceFor(root, { io = fs } = {}) {
  const real = io.realpathSync(root);
  const hash = crypto.createHash('sha256').update(real).digest('hex').slice(0, 20);
  if (process.platform === 'win32') return `\\\\.\\pipe\\sai-proof-${hash}`;
  const direct = path.join(real, SOCKET);
  if (Buffer.byteLength(direct) <= 100) return direct;
  const parent = path.dirname(real);
  const shortBase = path.basename(parent).startsWith('plan-') ? path.dirname(parent) : parent;
  const shortened = path.join(shortBase, `sai-${hash}.sock`);
  if (Buffer.byteLength(shortened) <= 100) return shortened;
  throw new BrokerError('the broker socket reference would exceed the UNIX socket path limit; use a shorter run directory');
}

/** Whether an entry is a socket owned by the current user. */
function isOwnSocket(stat, { uid = process.getuid?.() } = {}) {
  return Boolean(stat) && stat.isSocket() && !stat.isSymbolicLink() && (!Number.isInteger(uid) || stat.uid === uid);
}

function lstatOrNull(target, io) {
  try {
    return io.lstatSync(target);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

/** Read and check `broker.json`; with `key`, its fingerprint must be the one the coordinator holds. */
function loadBroker(root, key, { io = fs } = {}) {
  let raw;
  try {
    raw = io.readFileSync(path.join(root, BROKER), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') throw new BrokerError('no broker record in this proof directory: start the broker before running an approved check');
    throw error;
  }
  let record;
  try {
    record = JSON.parse(raw);
  } catch (error) {
    throw new BrokerError('broker.json is not valid JSON');
  }
  if (!record || typeof record !== 'object' || Array.isArray(record)) throw new BrokerError('broker.json must hold one object');
  const extra = Object.keys(record).find(name => !KEYS.includes(name));
  if (extra) throw new BrokerError(`broker.json has the unknown key ${extra}`);
  for (const name of KEYS) if (!(name in record)) throw new BrokerError(`broker.json is missing ${name}`);
  if (record.version !== VERSION) throw new BrokerError(`broker.json.version must be ${VERSION}`);
  if (typeof record.socket !== 'string' || record.socket === '') throw new BrokerError('broker.json.socket must name the broker socket');
  if (record.socket !== socketReferenceFor(root, { io })) {
    throw new BrokerError('broker.json names an unexpected socket reference; the record was edited or written by another process');
  }
  if (typeof record.public_key !== 'string' || record.public_key === '') throw new BrokerError('broker.json.public_key must hold the broker public key');
  if (typeof record.key_fingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(record.key_fingerprint)) throw new BrokerError('broker.json.key_fingerprint must be 64 lowercase hex characters');
  if (typeof key === 'string' && record.key_fingerprint !== key) {
    throw new BrokerError('the broker record was not issued with the key the coordinator holds (the broker was restarted or the record was replaced)');
  }
  let publicKey;
  try {
    publicKey = crypto.createPublicKey(record.public_key);
  } catch (error) {
    throw new BrokerError('broker.json.public_key is not a public key');
  }
  if (fingerprintOf(publicKey) !== record.key_fingerprint) throw new BrokerError('broker.json.key_fingerprint does not match its public key');
  return { record, publicKey };
}

/** Whether a live broker answers on the record's socket. */
const ping = (root, options = {}) => request(root, { op: 'ping' }, { ...options, timeoutMs: options.timeoutMs ?? 1500 });

/** Send one request and read one JSON line in reply. */
function request(root, payload, { io = fs, timeoutMs = REQUEST_TIMEOUT_MS, key = null } = {}) {
  // The record is validated (closed shape, fingerprint, deterministic socket) before any connection.
  loadBroker(root, key, { io });
  const socketPath = socketReferenceFor(root, { io });
  if (process.platform !== 'win32') {
    const stat = lstatOrNull(socketPath, io);
    if (!isOwnSocket(stat)) throw new BrokerError('the broker socket is missing, is not a socket, or is not owned by the current user');
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    let data = '';
    const socket = net.connect(socketPath);
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (error) reject(error instanceof BrokerError ? error : new BrokerError(error.message));
      else resolve(value);
    };
    const timer = setTimeout(() => finish(new BrokerError('the broker did not answer in time')), timeoutMs);
    if (typeof timer.unref === 'function') timer.unref();
    socket.setEncoding('utf8');
    socket.on('connect', () => socket.write(`${JSON.stringify(payload)}\n`));
    socket.on('data', chunk => { data += chunk; });
    socket.on('end', () => {
      clearTimeout(timer);
      let answer;
      try {
        answer = JSON.parse(data);
      } catch (error) {
        finish(new BrokerError(`the broker answered with no JSON: ${data.slice(0, 200)}`));
        return;
      }
      finish(null, answer);
    });
    socket.on('error', error => {
      clearTimeout(timer);
      finish(new BrokerError(`the broker is unreachable: ${error.code || error.message}`));
    });
  });
}

/**
 * Start a broker for one approved plan and one project root. `execute(check,
 * timeoutMs)` runs the approved check and returns the evidence record plus its
 * stdout and stderr; the broker signs and writes it. Returns the public record and
 * a `close` that removes the socket and resolves when the server has stopped.
 */
async function startBroker({ root, plan, plan_sha256, project, execute, write, io = fs }) {
  const uid = process.getuid?.();
  const socketPath = socketReferenceFor(root, { io });
  const existingSocket = lstatOrNull(socketPath, io);
  if (existingSocket) {
    if (!existingSocket.isSocket() || existingSocket.isSymbolicLink()) {
      throw new BrokerError('the broker socket reference is occupied by an entry that is not a socket; refusing to replace it');
    }
    if (Number.isInteger(uid) && existingSocket.uid !== uid) {
      throw new BrokerError('the broker socket reference is owned by another user; refusing to replace it');
    }
    let alive = false;
    try {
      const answer = await request(root, { op: 'ping' }, { io, timeoutMs: 1500 });
      alive = answer.ok === true;
    } catch (error) { /* a dead socket is replaced below */ }
    if (alive) throw new BrokerError('a broker is already running for this proof directory');
    io.rmSync(socketPath, { force: true });
  }
  const recordPath = path.join(root, BROKER);
  const existingRecord = lstatOrNull(recordPath, io);
  if (existingRecord) {
    if (!existingRecord.isFile() || existingRecord.isSymbolicLink() || (Number.isInteger(uid) && existingRecord.uid !== uid)) {
      throw new BrokerError('broker.json is not a record this broker may replace');
    }
    io.rmSync(recordPath, { force: true });
  }
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const key = fingerprintOf(publicKey);
  let closing = false;
  let closedResolve;
  const closed = new Promise(resolve => { closedResolve = resolve; });
  const closeServer = () => new Promise(resolve => {
    if (closing) { resolve(); return; }
    closing = true;
    server.close(() => {
      if (process.platform !== 'win32') {
        const stat = lstatOrNull(socketPath, io);
        if (isOwnSocket(stat)) io.rmSync(socketPath, { force: true });
      }
      closedResolve();
      resolve();
    });
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  });
  const handle = async message => {
    if (!message || typeof message !== 'object') return { ok: false, error: 'the request must be one object' };
    if (message.op === 'ping') return { ok: true, key_fingerprint: key };
    if (message.op === 'stop') {
      setTimeout(() => { closeServer(); }, 100);
      return { ok: true, stopped: true };
    }
    if (message.op !== 'run') return { ok: false, error: `unknown broker operation: ${message.op}` };
    const check = plan.checks.find(candidate => candidate.id === message.check);
    if (!check) return { ok: false, error: `not an approved check: ${message.check}` };
    try {
      const { record, stdout, stderr } = execute(check, message.timeout);
      const written = write(record, check, stdout, stderr, { sign: body => signRecord(body, privateKey), key });
      return {
        ok: written.expected && !record.inputs_changed,
        check: check.id,
        outcome: record.outcome,
        exit_code: record.exit_code,
        signal: record.signal,
        duration_ms: record.duration_ms,
        binding: record.binding,
        inputs_changed: record.inputs_changed,
        needs_domain_review: check.expect === 'assertion-failure' && record.outcome === 'nonzero',
        evidence: path.join(root, 'evidence', `${check.id}.json`),
        key_fingerprint: key,
        output: written.output,
        output_digest: written.output_digest,
      };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  };
  const server = net.createServer(connection => {
    let data = '';
    connection.setEncoding('utf8');
    connection.on('data', chunk => {
      data += chunk;
      if (!data.includes('\n')) return;
      let message;
      try {
        message = JSON.parse(data.slice(0, data.indexOf('\n')));
      } catch (error) {
        connection.end(`${JSON.stringify({ ok: false, error: 'the request is not JSON' })}\n`);
        return;
      }
      handle(message).then(answer => connection.end(`${JSON.stringify(answer)}\n`), error => {
        connection.end(`${JSON.stringify({ ok: false, error: error.message })}\n`);
      });
    });
    connection.on('error', () => {});
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(socketPath, () => resolve());
  });
  try {
    if (process.platform !== 'win32') io.chmodSync(socketPath, 0o600);
  } catch (error) {
    await closeServer();
    throw error;
  }
  const record = {
    version: VERSION,
    socket: socketPath,
    public_key: publicKey.export({ type: 'spki', format: 'pem' }),
    key_fingerprint: key,
    approval: plan_sha256,
    project_root: project,
    pid: process.pid,
    started_at: new Date().toISOString(),
  };
  try {
    io.writeFileSync(recordPath, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
  } catch (error) {
    await closeServer();
    throw error;
  }
  return { record, close: closeServer, closed };
}

/** Stop the broker of a proof directory, if one answers; the public record stays for offline verification. */
async function stopBroker(root, { io = fs } = {}) {
  let stopped = false;
  try {
    const answer = await request(root, { op: 'stop' }, { io, timeoutMs: 3000 });
    stopped = answer.ok === true;
  } catch (error) {
    if (!(error instanceof BrokerError)) throw error;
    // Nothing answers: remove only an owned socket at the derived reference, never a path from the record.
    if (process.platform !== 'win32') {
      const reference = socketReferenceFor(root, { io });
      if (isOwnSocket(lstatOrNull(reference, io))) io.rmSync(reference, { force: true });
    }
  }
  return { stopped };
}

module.exports = {
  BROKER,
  SOCKET,
  VERSION,
  BrokerError,
  canonical,
  fingerprintOf,
  signRecord,
  verifySignature,
  loadBroker,
  socketReferenceFor,
  isOwnSocket,
  startBroker,
  stopBroker,
  request,
  ping,
};
