#!/usr/bin/env node

'use strict';

/**
 * run-logged — run one long command with its output in a log of the worker's report directory and a heartbeat that
 * proves the worker alive while the command runs (sai/policies/subagent-worker.md § Long commands).
 *
 *   node run-logged.js --dir <report-dir> --log <name> -- <command> [<arg> ...]
 *
 * A single argument after `--` is a command line run through the shell (`sh -c` on POSIX, `cmd /c` on Windows); several
 * arguments are the program and its arguments, run as given with no shell (on Windows through cmd.exe with each argument
 * escaped, so a `.cmd` program such as npm runs), so their quoting survives. Its stdout and
 * stderr are appended to `<report-dir>/<name>`. SIGTERM, SIGINT, and SIGHUP on the wrapper are passed to the command. The file `<report-dir>/heartbeat` is touched once when the command starts and then every
 * `--every` (default 10m) while it runs, whether or not the command prints anything, so the coordinator's watch counts a
 * silent command as activity. The tool exits with the command's exit code (128 + the signal number when a signal ended
 * it) and prints one JSON line `{ exit_code, log }` on stdout after the command ends. A usage error exits 2 and runs
 * nothing.
 *
 * `--short` prints a bounded result for a main agent that must keep test output out of its context instead:
 * `{ exit_code, log, summary, failures, tail }`. `summary` is the last summary-looking line of the full log (`null` when
 * none exists, which means missing, never a count). `failures` lists the failing names the full log shows (at most
 * SHORT.failures, `failures_truncated` when more), `[]` on exit 0, and `null` when a failing run names none. `tail` is
 * the last SHORT.tailLines lines, each clipped to SHORT.lineChars, and at most SHORT.tailChars characters. The exit code
 * is the command's, and the full log stays at `log`. Signal termination leaves `exit_code` and `summary` null and
 * adds `signal` when known; the wrapper still exits with 128 + the signal number.
 */

const { spawn } = require('node:child_process');
const { stripVTControlCharacters } = require('node:util');
const { StringDecoder } = require('node:string_decoder');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const usageKit = require('./usage');

const HEARTBEAT = 'heartbeat';
const DEFAULT_EVERY_MS = 10 * 60 * 1000;
const LOG_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

// The bounds of the `--short` result. Each is independent: the line count, the per-line width, and the total width of the tail.
const SHORT = { tailLines: 30, lineChars: 500, tailChars: 3000, failures: 20, nameChars: 200, summaryChars: 300, summaryWindow: 10 };
// A line that reports a count of passed, failed, skipped, or similar results, or a summary of a known runner.
const SUMMARY_LINE = /^\s*(?:=+\s*)?\d+\s+(passed|failed|skipped|pending|todo|errors?|failures?|passing|failing)\b|^[#ℹ]\s*(tests|pass|fail|skipped|todo|suites|cancelled|duration_ms)\s+\d+|^\s*(Tests:?|Test Files)\s+\d|^Ran \d+ tests?\b/i;
// A line that names a failing test or check in the output of the common runners.
const FAILURE_LINE = /^\s*(?:not ok\b|FAIL(?:ED)?\b|--- FAIL\b|✖|✗|×|●|\d+\))[:\s]+\S/;

const USAGE = {
  general: {
    usage: ['node sai/tools/run-logged.js --dir <report-dir> --log <name> [--every <duration>] [--short] -- <command> [<arg> ...]'],
    notes: [
      'One argument after -- is a command line run through the shell; several are the program and its arguments, run with no shell so their quoting survives. stdout and stderr are appended to <report-dir>/<name>, and <report-dir>/heartbeat is touched at start and every --every (default 10m) while it runs.',
      'SIGTERM, SIGINT, and SIGHUP on the wrapper are passed to the command.',
      'Exits with the command\'s exit code and prints { exit_code, log } when it ends. Read the log for the output. <name> is a plain file name; heartbeat and *.draft.* are reserved.',
      '--short prints { exit_code, log, summary, failures, tail } instead: the last summary line of the full log (null when missing), the failing names the log shows, and a bounded tail. The full log stays at log; read a part of it only when the tail does not show what you need.',
      'On signal termination --short reports null for exit_code and summary, plus signal when known. The wrapper exits with 128 plus the signal number.',
    ],
    examples: [
      'node sai/tools/run-logged.js --dir /path/to/sai-transfer-AbC123 --log tests-1.log -- npm test',
      'node sai/tools/run-logged.js --dir /path/to/sai-transfer-AbC123 --log tests-2.log --short -- npm test',
      'node sai/tools/run-logged.js --dir /path/to/sai-transfer-AbC123 --log tests-3.log -- "npm test -- --test-name-pattern=\'a b\'"',
    ],
    flags: { '--dir': { once: true }, '--log': { once: true }, '--every': { once: true }, '--short': false },
    required: ['--dir', '--log'],
  },
};

class UsageError extends Error {}

function parseDuration(value) {
  const match = /^(\d+)(ms|s|m|h)$/.exec(String(value));
  const milliseconds = match ? Number(match[1]) * { ms: 1, s: 1000, m: 60000, h: 3600000 }[match[2]] : 0;
  if (milliseconds <= 0) throw new UsageError('--every must be a positive whole number followed by ms, s, m, or h');
  return milliseconds;
}

/** `{ dir, log, everyMs, command }` from the arguments, or a `UsageError`. */
function parseArguments(argv) {
  const split = argv.indexOf('--');
  if (split < 0 || split === argv.length - 1) throw new UsageError('name the command after --');
  const options = {};
  const flags = argv.slice(0, split);
  for (let i = 0; i < flags.length; i++) {
    if (flags[i] === '--short') {
      if (options.short) throw new UsageError('--short is given once');
      options.short = true;
      continue;
    }
    const name = { '--dir': 'dir', '--log': 'log', '--every': 'every' }[flags[i]];
    if (!name || i + 1 >= flags.length) throw new UsageError(`Unexpected argument ${flags[i]}`);
    if (options[name] !== undefined) throw new UsageError(`${flags[i]} accepts one value`);
    options[name] = flags[i + 1];
    i++;
  }
  if (typeof options.dir !== 'string' || !path.isAbsolute(options.dir)) throw new UsageError('--dir must be the absolute path of the report directory');
  if (!LOG_NAME.test(options.log ?? '') || options.log === HEARTBEAT || options.log.includes('.draft.')) {
    throw new UsageError('--log must be a plain file name other than heartbeat or a draft');
  }
  return { dir: options.dir, log: options.log, everyMs: options.every === undefined ? DEFAULT_EVERY_MS : parseDuration(options.every), short: options.short === true, command: argv.slice(split + 1) };
}

/** A line of at most `limit` characters; a longer one keeps its start and says it was cut. */
function clip(text, limit) {
  return text.length > limit ? `${text.slice(0, limit)} [cut]` : text;
}

// Keep only the current line across chunks, even for logs larger than a JS string.
function* readLines(file) {
  const buffer = Buffer.alloc(65536);
  const decoder = new StringDecoder();
  const fd = fs.openSync(file, 'r');
  let rest = '';
  try {
    for (;;) {
      const count = fs.readSync(fd, buffer);
      if (!count) break;
      const lines = decoder.write(buffer.subarray(0, count)).split('\n');
      lines[0] = rest + lines[0];
      rest = lines.pop();
      for (const line of lines) yield line.replace(/\r$/, '');
    }
    rest += decoder.end();
    if (rest) yield rest;
  } finally { fs.closeSync(fd); }
}

/**
 * The bounded `--short` result of a finished run, from its exit code and the full text of its log. Only the displayed
 * excerpts are cut; the summary and the failing names come from the whole text, so a summary printed before a cleanup
 * step still shows.
 */
function shortResult(result, text) {
  const lines = typeof text === 'string' ? text.replace(/\r?\n$/, '').split(/\r?\n/) : text;
  const tail = [], found = [];
  let matches = [], index = 0, truncated = false;
  for (const raw of lines) {
    const line = stripVTControlCharacters(raw);
    if (SUMMARY_LINE.test(line)) {
      matches = matches.filter(match => index - match.index <= SHORT.summaryWindow);
      matches.push({ index, text: clip(line.trim(), SHORT.summaryChars) });
    }
    if (result.exit_code !== 0 && FAILURE_LINE.test(line) && !/^\s*✖ failing tests:/.test(line)) {
      if (found.length < SHORT.failures) found.push(clip(line.trim(), SHORT.nameChars));
      else truncated = true;
    }
    tail.push(clip(raw, SHORT.lineChars));
    if (tail.length > SHORT.tailLines) tail.shift();
    index++;
  }
  const excerpt = tail.join('\n');
  const marker = '[cut]\n';
  return {
    ...result,
    summary: result.exit_code === null || !matches.length ? null : clip(matches.map(match => match.text).join(' | '), SHORT.summaryChars),
    failures: found.length || result.exit_code === 0 ? found : null,
    tail: excerpt.length > SHORT.tailChars ? marker + excerpt.slice(marker.length - SHORT.tailChars) : excerpt,
    ...(truncated ? { failures_truncated: true } : {}),
  };
}

/** Write `alive` and a fresh modification time to `<dir>/heartbeat`; a failed touch never stops the command. */
function touch(dir, io = fs) {
  try { io.writeFileSync(path.join(dir, HEARTBEAT), `alive ${new Date().toISOString()}\n`); } catch { /* the watch then sees only the log */ }
}

/**
 * Run the command and resolve its exit code. `deps` injects the spawner, the timer functions, and the file system, so a
 * test drives the heartbeat with a fake clock.
 */
// Characters cmd.exe interprets on a command line; each is escaped with a caret.
const CMD_META = /([()\][%!^"`<>&|;, *?])/g;

/** One argument quoted for the Windows argv parser, then caret-escaped so cmd.exe passes it through unchanged. */
function cmdArgument(argument) {
  const quoted = `"${argument.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, '$1$1')}"`;
  return quoted.replace(CMD_META, '^$1');
}

/**
 * The program, arguments, and verbatim flag that run `command`. One argument is a shell line: `sh -c` on POSIX,
 * `cmd /c` on Windows. Several run as given on POSIX. Windows needs cmd.exe to find a `.cmd` program such as npm, so
 * there each argument is quoted and escaped for cmd.exe, and the line is passed verbatim: the quoting survives.
 */
function spawnForm(command, windows) {
  if (command.length === 1) return windows ? ['cmd', ['/c', command[0]], false] : ['sh', ['-c', command[0]], false];
  if (!windows) return [command[0], command.slice(1), false];
  const line = [command[0].replace(CMD_META, '^$1'), ...command.slice(1).map(cmdArgument)].join(' ');
  return [process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], true];
}

function runLogged({ dir, log, everyMs, command, short }, deps = {}) {
  const io = deps.io ?? fs;
  const spawnFn = deps.spawn ?? spawn;
  const setIntervalFn = deps.setInterval ?? setInterval;
  const clearIntervalFn = deps.clearInterval ?? clearInterval;
  const stat = io.statSync(dir);
  if (!stat.isDirectory()) throw new UsageError('--dir must be an existing directory');
  const logPath = path.join(dir, log);
  const fd = io.openSync(logPath, 'a', 0o600);
  touch(dir, io);
  const timer = setIntervalFn(() => touch(dir, io), everyMs);
  const windows = (deps.platform ?? process.platform) === 'win32';
  const [program, args, verbatim] = spawnForm(command, windows);
  const onProcess = deps.onSignal ?? ((signal, handler) => { process.on(signal, handler); return () => process.off(signal, handler); });
  const detach = [];
  return new Promise(resolve => {
    const finish = (code, signal) => {
      clearIntervalFn(timer);
      for (const off of detach) off();
      try { io.closeSync(fd); } catch { /* already closed */ }
      resolve({ exit_code: short ? code : code ?? 128 + (os.constants.signals[signal] ?? 0), log: logPath, ...(short && signal ? { signal } : {}) });
    };
    let child;
    try {
      child = spawnFn(program, args, { stdio: ['ignore', fd, fd], ...(verbatim ? { windowsVerbatimArguments: true } : {}) });
    } catch (error) {
      io.writeSync(fd, `${error.message}${os.EOL}`);
      finish(127);
      return;
    }
    for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
      detach.push(onProcess(signal, () => { try { child.kill(signal); } catch { /* already ended */ } }));
    }
    child.on('error', error => {
      try { io.writeSync(fd, `${error.message}${os.EOL}`); } catch { /* closed */ }
      finish(127);
    });
    child.on('close', finish);
  });
}

async function main(argv) {
  const guarded = usageKit.handle(USAGE, argv, {
    json: info => (info.help ? { usage: info.usage, notes: info.notes, examples: info.examples } : { status: 'error', message: info.cause, usage: info.usage, examples: info.examples }),
  });
  if (guarded !== null) return guarded;
  let options;
  try {
    options = parseArguments(argv);
    const result = await runLogged(options);
    // An unreadable log leaves the excerpts empty: the exit code is still the command's, and the summary reads as missing.
    let printed = result;
    if (options.short) {
      try { printed = shortResult(result, readLines(result.log)); }
      catch { printed = shortResult(result, ''); }
    }
    process.stdout.write(`${JSON.stringify(printed)}\n`);
    return result.exit_code ?? 128 + (os.constants.signals[result.signal] ?? 0);
  } catch (error) {
    if (!(error instanceof UsageError) && error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
    process.stdout.write(`${JSON.stringify({ status: 'error', message: error.message })}\n`);
    return 2;
  }
}

if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });

module.exports = { spawnForm, USAGE, UsageError, HEARTBEAT, DEFAULT_EVERY_MS, SHORT, parseArguments, runLogged, shortResult, touch, main };
