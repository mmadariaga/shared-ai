'use strict';

/**
 * context-size — the context tokens of one session or subagent, measured from the harness that holds it.
 *
 * The source comes from the id, never from the harness that runs the tool: an `ses_…` id is an opencode
 * session, read with `opencode api get` as the context usage response's `data.estimatedTotal`; any other id is a
 * Claude Code session or subagent, read from the transcripts of the project root that `--cwd` names, as the input,
 * cache-read, and cache-creation tokens of its last real request (`claude-transcripts.js`). The tool only measures:
 * when it cannot, it exits 1 with the reason and computes no figure of its own. It writes nothing.
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { resolveOpencode } = require('./opencode-launcher');
const { claudeProjectsRoot, projectFolder, readRecords, transcriptRequests } = require('./claude-transcripts');
const usageKit = require('./usage');

const ID = /^[A-Za-z0-9_-]+$/;
const OPENCODE_SESSION = /^ses_/;
const CALL_TIMEOUT_MS = 20000;

const USAGE = {
  general: {
    usage: ['node sai/tools/context-size.js --id <session-or-agent-id> [--cwd <project-root>]'],
    notes: [
      'Prints { status: ok, id, source, tokens } where tokens is the context of the last request: input + cache read + cache creation on Claude Code, data.estimatedTotal of the context usage on opencode.',
      'source is claude (a Claude Code session or subagent, read from the transcripts of --cwd) or opencode (an ses_ session, read through opencode api).',
      'Exit 1 with { status: error, id, source, message } when the figure cannot be measured; nothing is estimated. Exit 2 on a usage error.',
    ],
    examples: [
      'node sai/tools/context-size.js --id a0123456789abcdef --cwd /path/to/project',
      'node sai/tools/context-size.js --id ses_0123456789abcdef',
    ],
    flags: { '--id': { pattern: ID, expect: 'a session or agent id', once: true }, '--cwd': { once: true } },
    required: ['--id'],
  },
};

/** A figure that cannot be measured (exit 1). */
class Unmeasurable extends Error {}

/** A misuse of the command line (exit 2). */
class UsageError extends Error {}

const sourceOf = id => (OPENCODE_SESSION.test(id) ? 'opencode' : 'claude');

const isCount = value => Number.isInteger(value) && value >= 0;

/** The opencode figure: data.estimatedTotal of the context usage of the session. */
function opencodeTokens(id) {
  const { command, cause } = resolveOpencode();
  if (command === null) throw new Unmeasurable(`the opencode CLI cannot be run (${cause ?? 'not found'})`);
  const result = spawnSync(command, ['api', 'get', `/api/experimental/session/${id}/context/usage`], { encoding: 'utf8', timeout: CALL_TIMEOUT_MS });
  if (result.error || result.status !== 0) throw new Unmeasurable(`opencode api get did not answer for session ${id}`);
  let body;
  try { body = JSON.parse(result.stdout.trim()); } catch { throw new Unmeasurable(`the context usage of session ${id} is not JSON`); }
  const tokens = body?.data?.estimatedTotal;
  if (!isCount(tokens)) throw new Unmeasurable(`the context usage of session ${id} holds no data.estimatedTotal`);
  return tokens;
}

// The transcript of a Claude Code session (`<folder>/<id>.jsonl`) or subagent (`<folder>/<session>/subagents/agent-<id>.jsonl`).
function transcriptOf(folder, id) {
  const session = path.join(folder, `${id}.jsonl`);
  if (fs.existsSync(session)) return session;
  let sessions;
  try { sessions = fs.readdirSync(folder).filter(name => name.endsWith('.jsonl')); } catch { return null; }
  for (const name of sessions) {
    const subagent = path.join(folder, name.slice(0, -'.jsonl'.length), 'subagents', `agent-${id}.jsonl`);
    if (fs.existsSync(subagent)) return subagent;
  }
  return null;
}

/** The Claude Code figure: input + cache read + cache creation of the last real request of the transcript. */
function claudeTokens(id, cwd, env = process.env) {
  const folder = projectFolder(claudeProjectsRoot(env), path.resolve(cwd));
  const file = transcriptOf(folder, id);
  if (file === null) throw new Unmeasurable(`no Claude Code transcript of ${id} in ${folder}`);
  let requests;
  try { requests = transcriptRequests(readRecords(fs.readFileSync(file, 'utf8'))); } catch (error) { throw new Unmeasurable(`the transcript of ${id} cannot be read (${error.message})`); }
  const last = requests[requests.length - 1];
  if (!last) throw new Unmeasurable(`the transcript of ${id} holds no model request`);
  if (![last.input, last.cacheRead, last.cacheWrite].every(isCount)) throw new Unmeasurable(`the last request of ${id} holds no complete usage`);
  return last.input + last.cacheRead + last.cacheWrite;
}

/** `{ id, source, tokens }`; throws Unmeasurable when the figure is not available. */
function measure(id, { cwd = process.cwd(), env = process.env } = {}) {
  const source = sourceOf(id);
  const tokens = source === 'opencode' ? opencodeTokens(id) : claudeTokens(id, cwd, env);
  return { status: 'ok', id, source, tokens };
}

function parseArguments(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--id' && argv[i + 1] !== undefined) options.id = argv[i += 1];
    else if (argv[i] === '--cwd' && argv[i + 1] !== undefined) options.cwd = argv[i += 1];
    else throw new UsageError(`Unknown argument: ${argv[i]}`);
  }
  if (!options.id || !ID.test(options.id)) throw new UsageError('Usage: node sai/tools/context-size.js --id <session-or-agent-id> [--cwd <project-root>]');
  return options;
}

function main(argv) {
  const guarded = usageKit.handle(USAGE, argv, {
    json: info => (info.help ? { usage: info.usage, ...(info.notes.length ? { notes: info.notes } : {}), examples: info.examples } : { status: 'error', message: info.cause, usage: info.usage, examples: info.examples }),
  });
  if (guarded !== null) return guarded;
  let options;
  try { options = parseArguments(argv); } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    process.stdout.write(`${JSON.stringify({ status: 'error', message: error.message })}\n`);
    return 2;
  }
  try {
    process.stdout.write(`${JSON.stringify(measure(options.id, { cwd: options.cwd ?? process.cwd() }))}\n`);
    return 0;
  } catch (error) {
    if (!(error instanceof Unmeasurable)) throw error;
    process.stdout.write(`${JSON.stringify({ status: 'error', id: options.id, source: sourceOf(options.id), message: error.message })}\n`);
    return 1;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { USAGE, Unmeasurable, UsageError, sourceOf, opencodeTokens, claudeTokens, transcriptOf, measure, parseArguments, main };
