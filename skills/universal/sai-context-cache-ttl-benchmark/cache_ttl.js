#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { DEFAULTS, parameters, measure, renderSummary, validateIdentity } = require('./engine');
const { OpenCodeAdapter, claudeLimitations, ClaudeTranscripts, ClaudeReplayAdapter, transcriptRequests, parseTranscript, WAIT_LABEL } = require('./adapters');

const STEP_COMMANDS = ['next', 'record', 'wait', 'finish'];

/** The options a run accepts, with their defaults; `parseArgs` accepts exactly these keys plus the `--subagent` alias. */
const runDefaults = () => ({ ...DEFAULTS, tool: null, mode: 'main', session: null, 'invoking-session': null, out: null, log: path.join(process.env.XDG_DATA_HOME ?? path.join(os.homedir(), '.local/share'), 'opencode/log/opencode.log'), projects: null, 'dry-run': false, inspect: false, 'acknowledge-consumption': false });
/** The options a step subcommand accepts, with their defaults. */
const STEP_DEFAULTS = { out: null, seconds: null, 'poll-s': 120, reason: null, unavailable: null };

const defaultOf = (key, rule) => DEFAULTS[key] === null ? rule : `${DEFAULTS[key]}`;

// The runner's contract, printed by `--help` (or `-h`) as one JSON object before any parsing, file, or network access.
// The parameter defaults are rendered from `engine.js` `DEFAULTS`.
const STEP_HELP = {
  next: { usage: 'Usage: node cache_ttl.js next --out DIR', notes: [
    'Replays the probes recorded in DIR/state.json and prints the next step: an "action": "wait" object, or "action": "done" once the run is finished (finishing it first when no wait is left).',
  ] },
  wait: { usage: 'Usage: node cache_ttl.js wait --out DIR --seconds N', notes: [
    'Run it as a background command with the description cache-ttl-wait. It returns once N seconds have passed since the last request on the measured transcript and that request has been stable for 2 seconds, so the wait never ends before the interval it stands for.',
    'Prints {"waited":true,"seconds":<n>,"last_request_ms":<n|null>}. --seconds must be nonnegative.',
  ] },
  record: { usage: 'Usage: node cache_ttl.js record --out DIR [--poll-s N]', notes: [
    'Reads the sample that finished since the last record from the transcripts and prints the next step, as next does.',
    'Prints {"action":"pending","reason":"...","retry":"record --out DIR"} while the sample is not in the transcript yet: call record again. In main mode the probe usage is read on the next request, so record can answer pending up to twice for it before it records from the transcript as it stands.',
    `In subagent mode record polls the child transcript once a second for up to --poll-s seconds (default ${STEP_DEFAULTS['poll-s']}) before it answers pending.`,
  ] },
  finish: { usage: 'Usage: node cache_ttl.js finish --out DIR [--reason TEXT | --unavailable TEXT]', notes: [
    'Ends a started run and writes results.jsonl, report.json, and summary.md. --reason sets the stop reason of a run that ends early (default cancelled); --unavailable TEXT writes only report.json and summary.md, an unavailable report naming what is missing, with no samples. It needs the state.json that Start creates.',
    'Prints {"action":"done","status":"...","report":"DIR/report.json","summary":"DIR/summary.md"} (with "stop_reason" unless the run is unavailable).',
  ] },
};
const HELP = {
  usage: 'Usage: node cache_ttl.js --tool opencode|claude --mode main|subagent --session ID --invoking-session ID --out DIR [--inspect | --dry-run | --acknowledge-consumption] [parameters]',
  notes: [
    'Run from the installed skill directory (project-local first). --session is the measured conversation: the invoking session in main mode, the child (Claude Code: its agent id) in subagent mode. --invoking-session is the session that runs the benchmark. --subagent is an alias of --mode subagent; never pass both.',
    '--out DIR: a new private directory with an existing parent; a started run creates it and refuses an existing one, so a run is never overwritten. Every call requires it; --inspect and --dry-run create nothing.',
    '--projects DIR (Claude Code): the transcript folder; default $CLAUDE_CONFIG_DIR/projects, else ~/.claude/projects. --log FILE (opencode): the server interference log; default $XDG_DATA_HOME (or ~/.local/share)/opencode/log/opencode.log.',
    '--inspect: verifies the session identity and prints {"identity":{...},"parameters":{...},"output":"DIR","warning":"..."}, with no file written and no probe sent.',
    '--dry-run: prints the plan {"dry_run":true,"tool","mode","session","invoking_session","parameters","limitation"} (plus "claude_limitations" on Claude Code), with no identity check, file, sleep, or request.',
    '--acknowledge-consumption: starts a billable run; pass it only after the user consented to the warning. Without it, --inspect, or --dry-run, the call fails.',
    `Parameters (minutes unless stated): --base ${defaultOf('base')} and --step ${defaultOf('step')}, the increasing ladder intervals, the last rung clamped to --cap ${defaultOf('cap')}; --gran ${defaultOf('gran')} seconds, refine until the bracket is at most twice this wide; --warm ${defaultOf('warm')} seconds, the rewarm before each refinement probe, which must HIT; --repeats ${defaultOf('repeats')}, whole-protocol repetitions, each later one starting one step below the previous last HIT; --hit-min ${defaultOf('hit-min')} and --miss-max ${defaultOf('miss-max')} cache-read tokens, the HIT and MISS thresholds, a ladder read between them retried once; --max-probes ${defaultOf('max-probes', '30 x repeats')}, every request counted; --max-runtime-min ${defaultOf('max-runtime-min', 'max(55, ceil(1.5 x ladder minutes)) x repeats')}; --consistent-threshold-s ${defaultOf('consistent-threshold-s', 'max(2 x gran, 60)')} seconds, the allowed spread of the repetitions' bracket midpoints; --probe-text "${DEFAULTS['probe-text']}"; --time-prefix ${defaultOf('time-prefix')} (true|false), prefix the probe with the UTC clock and the idle time.`,
    'Search: the ladder grows until a MISS; when it misses before any HIT, it descends through 60, 30, and 15 seconds below that MISS; a HIT/MISS bracket is refined by rounded midpoints; when a repetition ends with a bracket, a 30-second sanity probe runs, retried once on a MISS. The interval is measured from the previous request to the probe request on Claude Code, and from the previous response\'s completion to the probe request on opencode.',
    'Claude Code drives the run in the session: --acknowledge-consumption creates DIR, writes state.json, and prints {"started":true,"out":"DIR","identity":{...}} merged with the first step, or {"started":false,"action":"done","status":"unavailable","reason":"...","report":"...","summary":"..."}. A step "action":"wait" carries "sample", "seconds", "wait_args", "record_args", "wait_description", "probe" (reactivation in main mode, send-message in subagent mode), "note", and in subagent mode "agent" and "message" (the --probe-text to send). --log and --time-prefix are not used there.',
    'Step subcommands (Claude Code), each with --out DIR: next; wait --seconds N; record [--poll-s N]; finish [--reason TEXT | --unavailable TEXT]. "node cache_ttl.js <subcommand> --help" prints that subcommand.',
    'opencode runs the whole measurement in one call: it appends each sample to results.jsonl as it finishes, then prints "REPORT DIR/report.json" and "SUMMARY DIR/summary.md".',
    'Run files in DIR: state.json (Claude Code run state), results.jsonl (one sample per line; written at finish on Claude Code), report.json, summary.md. Every file is private (mode 600).',
    'Exit codes: 0 for --inspect, --dry-run, a step subcommand, a started Claude Code run, or a completed opencode run; 1 for a Claude Code run that did not start or an opencode run that ended incomplete or unavailable; 2 for a usage error or any uncaught failure, with the message on stderr.',
  ],
  examples: [
    'node cache_ttl.js --tool claude --mode main --session SESSION --invoking-session SESSION --out /tmp/cache-ttl-run --inspect',
    'node cache_ttl.js next --out /tmp/cache-ttl-run',
  ],
};

const wantsHelp = argv => argv.includes('--help') || argv.includes('-h');

function parseArgs(argv) {
  if (argv.includes('--subagent')) {
    if (argv.includes('--mode')) throw new Error('Use --subagent or --mode, not both');
    argv = argv.flatMap(value => value === '--subagent' ? ['--mode', 'subagent'] : [value]);
  }
  const args = runDefaults();
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, '');
    if (!argv[i].startsWith('--') || !Object.hasOwn(args, key)) throw new Error(`Unknown option ${argv[i]}`);
    if (['dry-run', 'inspect', 'acknowledge-consumption'].includes(key)) { args[key] = true; continue; }
    const value = argv[++i];
    if (!value || value.startsWith('--')) throw new Error(`--${key} needs a value`);
    args[key] = key === 'time-prefix' ? (/^(true|false)$/.test(value) ? value === 'true' : undefined) : Object.hasOwn(DEFAULTS, key) && !['probe-text', 'time-prefix'].includes(key) ? Number(value) : value;
  }
  parameters(args);
  if (!['opencode', 'claude'].includes(args.tool) || !['main', 'subagent'].includes(args.mode) || !args.session || !args['invoking-session'] || !args.out) throw new Error('Require --tool opencode|claude --mode main|subagent --session ID --invoking-session ID --out DIR');
  return args;
}

function writeOutputs(out, report, extra = '') {
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
  fs.writeFileSync(path.join(out, 'summary.md'), renderSummary(report) + extra, { mode: 0o600 });
}

function unavailableReport(identity, p, message) {
  return { ...identity, model: null, parameters: p, status: 'unavailable', stop_reason: 'compatibility', probes: 0, samples: [], results_valid: false, limitations: [message] };
}

// ---------------------------------------------------------------------------
// Claude Code. No external process can send a prompt into a live session, so
// the model in the session performs each wait and the reactivation (main) or
// the SendMessage continuation (subagent) is the probe. This runner only plans
// the next wait and records each probe from the transcripts. The decisions come
// from the same engine as opencode: every call replays the probes recorded in
// state.json through measure(), so a sample sequence yields the same ladder,
// descent, refinement and sanity checks on both tools.
// ---------------------------------------------------------------------------

const statePath = out => path.join(out, 'state.json');

function loadState(out) {
  try { return JSON.parse(fs.readFileSync(statePath(out), 'utf8')); } catch { throw new Error(`No Claude Code run state in ${out}; start the run first`); }
}

function saveState(out, state) {
  const temporary = `${statePath(out)}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(temporary, statePath(out));
}

async function replay(state) {
  const clock = { t: state.started_ms, now: () => clock.t, sleep: async ms => { clock.t += ms; } };
  const controller = new AbortController();
  const adapter = new ClaudeReplayAdapter(state, clock, () => controller.abort());
  const report = await measure(adapter, state.parameters, { clock, signal: controller.signal });
  return { report, pending: adapter.pending };
}

function finalizeReport(state, report) {
  const samples = report.samples.filter(s => s.phase !== 'preflight');
  samples.forEach((sample, index) => {
    const recorded = state.observations[index];
    if (!recorded) return;
    sample.cache_bucket = recorded.cache_bucket ?? null;
    sample.anchor_cache_bucket = recorded.anchor_cache_bucket ?? null;
    if (recorded.notes?.length) sample.observations = recorded.notes;
  });
  const buckets = [...new Set(state.observations.flatMap(o => [o.cache_bucket, o.anchor_cache_bucket]).filter(Boolean))];
  const limitations = claudeLimitations(state.mode);
  const incomplete = state.observations.find(o => o.incomplete);
  if (incomplete) report.stop_reason = 'wait-ended-early';
  if (state.observations.some(o => o.killed)) limitations.push('Claude Code stopped a background wait. CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1 is a launch option you may choose before starting Claude Code; the benchmark never sets it.');
  report.limitations = [...limitations, ...report.limitations];
  report.cache_buckets = buckets;
  return report;
}

function bucketLines(report) {
  const buckets = report.cache_buckets ?? [];
  return `\n- Observed cache bucket: ${buckets.length ? buckets.join(', ') : 'unknown'}\n` + (report.samples ?? []).flatMap(s => s.observations ?? []).map(o => `- ${o}\n`).join('');
}

function finish(out, state, report) {
  finalizeReport(state, report);
  fs.writeFileSync(path.join(out, 'results.jsonl'), report.samples.map(s => JSON.stringify(s)).join('\n') + (report.samples.length ? '\n' : ''), { mode: 0o600 });
  writeOutputs(out, report, bucketLines(report));
  state.finished = true;
  saveState(out, state);
  return { action: 'done', status: report.status, stop_reason: report.stop_reason, report: path.join(out, 'report.json'), summary: path.join(out, 'summary.md') };
}

function describeNext(state, pending, out) {
  const seconds = Math.round(pending.gap_s * 1000) / 1000;
  const common = { action: 'wait', sample: state.observations.length + 1, seconds, wait_args: `wait --out ${out} --seconds ${seconds}`, record_args: `record --out ${out}`, wait_description: WAIT_LABEL };
  return state.mode === 'main'
    ? { ...common, probe: 'reactivation', note: 'Start the wait as a background command, then end the turn. The wake-up is the probe: call record in that turn.' }
    : { ...common, probe: 'send-message', agent: state.session, message: state.parameters['probe-text'], note: 'Start the wait as a background command and end the turn. When it finishes, SendMessage the message to the agent, then call record.' };
}

async function claudeNext(out) {
  const state = loadState(out), { report, pending } = await replay(state);
  if (state.finished) return { action: 'done', status: report.status, report: path.join(out, 'report.json') };
  return pending ? describeNext(state, pending, out) : finish(out, state, report);
}

async function claudeRecord(out, { pollS = 120 } = {}, io = {}) {
  const now = io.now ?? Date.now, sleep = io.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const state = loadState(out);
  if (state.finished) return claudeNext(out);
  const before = await replay(state);
  if (!before.pending) return finish(out, state, before.report);
  const reader = new ClaudeTranscripts({ session: state.session, invokingSession: state.invoking_session, mode: state.mode, projects: state.projects }, { now });
  const deadline = now() + (state.mode === 'subagent' ? pollS * 1000 : 0);
  let seen;
  for (;;) {
    seen = reader.observe(state, state.pending_attempts ?? 0);
    if (!seen.pending || now() >= deadline) break;
    await sleep(1000);
  }
  if (seen.pending) {
    state.pending_attempts = (state.pending_attempts ?? 0) + 1;
    saveState(out, state);
    return { action: 'pending', reason: seen.pending, retry: `record --out ${out}` };
  }
  state.observations.push(seen.observation);
  state.cursor = seen.cursor;
  state.pending_attempts = 0;
  saveState(out, state);
  return claudeNext(out);
}

// Waits until `seconds` after the session's last request on the target, and
// until that request has been stable for a moment. The wait therefore cannot
// end before the interval it stands for, even when the reply that ends the
// launching turn is written after the command started.
async function claudeWait(out, seconds, io = {}) {
  const now = io.now ?? Date.now, sleep = io.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms)));
  if (!Number.isFinite(seconds) || seconds < 0) throw new Error('--seconds must be nonnegative');
  const state = loadState(out), file = state.mode === 'main' ? state.files.main : state.files.child;
  let key = null, changed = now();
  for (;;) {
    const last = transcriptRequests(parseTranscript(fs.readFileSync(file, 'utf8'))).at(-1);
    if (last?.id !== key) { key = last?.id ?? null; changed = now(); }
    const due = (last?.ts ?? changed) + seconds * 1000;
    if (now() >= due && now() - changed >= 2000) return { waited: true, seconds, last_request_ms: last?.ts ?? null };
    await sleep(Math.max(250, Math.min(1000, due - now())));
  }
}

async function claudeFinish(out, { unavailable = null, reason = 'cancelled' } = {}) {
  const state = loadState(out);
  if (unavailable) {
    const report = unavailableReport({ tool: 'claude', mode: state.mode, session: state.session, invoking_session: state.invoking_session }, state.parameters, `Claude Code ${state.mode} measurement unavailable: ${unavailable}`);
    writeOutputs(out, report);
    state.finished = true; saveState(out, state);
    return { action: 'done', status: 'unavailable', report: path.join(out, 'report.json'), summary: path.join(out, 'summary.md') };
  }
  const { report } = await replay(state);
  if (report.stop_reason === 'cancelled' && !state.observations.some(o => o.incomplete)) report.stop_reason = reason;
  return finish(out, state, report);
}

async function claudeStart(args, p, io = {}) {
  fs.mkdirSync(args.out, { mode: 0o700 });
  const identity = { tool: 'claude', mode: args.mode, session: args.session, invoking_session: args['invoking-session'] };
  try {
    const reader = new ClaudeTranscripts({ session: args.session, invokingSession: args['invoking-session'], mode: args.mode, projects: args.projects }, io);
    const found = reader.identify();
    validateIdentity(found.identity);
    const state = { version: 1, ...identity, projects: reader.projects, started_ms: (io.now ?? Date.now)(), parameters: p, identity: found.identity, files: found.files, cursor: found.cursor, pending_attempts: 0, observations: [], finished: false };
    saveState(args.out, state);
    const next = await claudeNext(args.out);
    return { started: true, out: args.out, identity: found.identity, ...next };
  } catch (error) {
    const report = unavailableReport(identity, p, error.message);
    writeOutputs(args.out, report);
    return { started: false, action: 'done', status: 'unavailable', reason: error.message, report: path.join(args.out, 'report.json'), summary: path.join(args.out, 'summary.md') };
  }
}

function stepArgs(argv) {
  const [command, ...rest] = argv, args = { ...STEP_DEFAULTS };
  for (let i = 0; i < rest.length; i++) {
    const key = rest[i].replace(/^--/, '');
    if (!rest[i].startsWith('--') || !Object.hasOwn(args, key)) throw new Error(`Unknown option ${rest[i]}`);
    const value = rest[++i];
    if (!value) throw new Error(`--${key} needs a value`);
    args[key] = ['seconds', 'poll-s'].includes(key) ? Number(value) : value;
  }
  if (!args.out) throw new Error(`${command} requires --out DIR`);
  return { command, ...args };
}

async function runStep(argv, io = {}) {
  const a = stepArgs(argv);
  if (a.command === 'next') return claudeNext(a.out);
  if (a.command === 'record') return claudeRecord(a.out, { pollS: a['poll-s'] }, io);
  if (a.command === 'wait') return claudeWait(a.out, a.seconds, io);
  return claudeFinish(a.out, { unavailable: a.unavailable, reason: a.reason ?? 'cancelled' });
}

async function main(argv, io = {}) {
  if (wantsHelp(argv)) {
    (io.stdout ?? process.stdout).write(JSON.stringify(STEP_HELP[argv[0]] ?? HELP, null, 2) + '\n');
    return 0;
  }
  if (STEP_COMMANDS.includes(argv[0])) {
    const result = await runStep(argv, io);
    (io.stdout ?? process.stdout).write(JSON.stringify(result) + '\n');
    return 0;
  }
  const args = parseArgs(argv);
  const p = parameters(Object.fromEntries(Object.keys(DEFAULTS).map(k => [k, args[k]])));
  if (args['dry-run']) {
    const plan = { dry_run: true, tool: args.tool, mode: args.mode, session: args.session, invoking_session: args['invoking-session'], parameters: p, limitation: 'Plan only; identity, usage, permissions and interference not yet verified.' };
    if (args.tool === 'claude') plan.claude_limitations = claudeLimitations(args.mode);
    process.stdout.write(JSON.stringify(plan) + '\n');
    return 0;
  }
  if (args.inspect) {
    const identity = args.tool === 'claude'
      ? new ClaudeTranscripts({ session: args.session, invokingSession: args['invoking-session'], mode: args.mode, projects: args.projects }, io).identify().identity
      : await new OpenCodeAdapter({ session: args.session, invokingSession: args['invoking-session'], mode: args.mode, log: args.log }).identify();
    if (args.tool === 'claude') validateIdentity(identity);
    process.stdout.write(JSON.stringify({ identity, parameters: p, output: args.out, warning: 'Billable requests; silence in target required; no settings will be changed.' }) + '\n');
    return 0;
  }
  if (!args['acknowledge-consumption']) throw new Error('Warn about billable usage and silence, then supply --acknowledge-consumption after explicit user consent');
  if (args.tool === 'claude') {
    const started = await claudeStart(args, p, io);
    process.stdout.write(JSON.stringify(started) + '\n');
    return started.started ? 0 : 1;
  }
  // One invocation owns a new output directory; partial results are never
  // appended to a different model's run or overwritten by a repeated command.
  fs.mkdirSync(args.out, { mode: 0o700 });
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.on('SIGINT', cancel); process.on('SIGTERM', cancel);
  let report;
  const identity = { tool: args.tool, mode: args.mode, session: args.session, invoking_session: args['invoking-session'] };
  try {
    const adapter = new OpenCodeAdapter({ session: args.session, invokingSession: args['invoking-session'], mode: args.mode, log: args.log });
    report = await measure(adapter, p, { signal: controller.signal, onSample: sample => fs.appendFileSync(path.join(args.out, 'results.jsonl'), JSON.stringify(sample) + '\n', { mode: 0o600 }) });
  } catch (error) {
    report = unavailableReport(identity, p, error.message);
  } finally { process.off('SIGINT', cancel); process.off('SIGTERM', cancel); }
  writeOutputs(args.out, report);
  process.stdout.write(`REPORT ${path.join(args.out, 'report.json')}\nSUMMARY ${path.join(args.out, 'summary.md')}\n`);
  return report.status === 'completed' ? 0 : 1;
}

if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; }).catch(error => { process.stderr.write(error.message + '\n'); process.exitCode = 2; });
module.exports = { HELP, STEP_HELP, STEP_DEFAULTS, runDefaults, stepArgs, parseArgs, main, runStep, claudeStart, claudeNext, claudeRecord, claudeWait, claudeFinish, replay };
