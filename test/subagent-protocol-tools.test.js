'use strict';

// The redesigned agent ↔ subagent protocol tools: put into a coordinator-named file, receive without a hash with the
// kind read from the content, the activity watch with its grace mode, the long-command wrapper, and the dispose of one
// point. Every fixture lives under a neutral scratch path (no ancestor named `opencode`).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const reports = require('../sai/tools/subagent-reports');
const { runLogged, parseArguments: parseRunLogged, shortResult, SHORT } = require('../sai/tools/run-logged');
const disposeTool = require('../sai/tools/dispose');
const wait = require('../skills/universal/sai-cache-warmer/wait');

function scratch() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'sai-protocol-'));
}

function transferDir(parent = scratch()) {
  const dir = path.join(parent, `sai-transfer-${Math.random().toString(36).slice(2, 8).padEnd(6, 'x')}`);
  fs.mkdirSync(dir, { mode: 0o700 });
  fs.writeFileSync(path.join(dir, reports.MARKER), '');
  return dir;
}

const TERMINAL = Buffer.from(JSON.stringify({ status: 'completed', summary: 'Done.', changed_files: [], test_command: 'node --test', notes: 'None.' }));
const PROGRESS = Buffer.from('event: progress\nstep_ids:\n  - step-1\nchanged_files: []\n');

test('put writes a valid report byte-identical into the named file, once', () => {
  const dir = transferDir();
  const result = reports.put(dir, 'implement-1.json', TERMINAL, { exclusive: true, command: 'implement' });
  assert.equal(result.path, path.join(dir, 'implement-1.json'));
  assert.deepEqual(fs.readFileSync(result.path), TERMINAL);
  assert.throws(() => reports.put(dir, 'implement-1.json', TERMINAL, { exclusive: true, command: 'implement' }), /already exists/);
});

test('put reads the kind from the content: a progress report is valid under a worker command', () => {
  const dir = transferDir();
  reports.put(dir, 'review-2.json', PROGRESS, { exclusive: true, command: 'review' });
  assert.ok(fs.existsSync(path.join(dir, 'review-2.json')));
});

test('put writes nothing for an invalid report, and a payload with both kinds is invalid', () => {
  const dir = transferDir();
  assert.throws(() => reports.put(dir, 'implement-1.json', Buffer.from('{"status": "completed"}'), { exclusive: true, command: 'implement' }), reports.ReportInvalidError);
  const both = Buffer.from(JSON.stringify({ status: 'completed', event: 'progress', summary: 'x', changed_files: [] }));
  assert.throws(() => reports.put(dir, 'implement-2.json', both, { exclusive: true, command: 'implement' }), error => error instanceof reports.ReportInvalidError && /exactly one of event/.test(error.errors.join(' ')));
  assert.deepEqual(fs.readdirSync(dir).sort(), [reports.MARKER]);
});

test('put answers gone on a renamed directory before any validation', () => {
  const dir = transferDir();
  fs.renameSync(dir, `${dir}.retired`);
  assert.throws(() => reports.put(dir, 'implement-1.json', Buffer.from('not a report'), { exclusive: true, command: 'implement' }), error => error instanceof reports.LivenessError && error.state === 'gone');
  assert.deepEqual(reports.live(dir), { state: 'gone' });
});

test('live and put answer gone for a directory recreated without its marker after a dispose', () => {
  const dir = transferDir();
  fs.renameSync(dir, `${dir}.retired`);
  fs.mkdirSync(dir);
  assert.deepEqual(reports.live(dir), { state: 'gone' });
  assert.throws(() => reports.put(dir, 'implement-2.json', TERMINAL, { exclusive: true, command: 'implement' }), /no longer exists|gone/);
  assert.deepEqual(fs.readdirSync(dir), [], 'nothing was written');
});

test('put refuses the reserved heartbeat and draft names', () => {
  const dir = transferDir();
  assert.throws(() => reports.put(dir, 'heartbeat', TERMINAL), /heartbeat or a draft/);
  assert.throws(() => reports.put(dir, 'x.draft.json', TERMINAL), /heartbeat or a draft/);
});

test('receive needs no hash, reads the kind from the content, and treats a missing file as invalid', () => {
  const dir = transferDir();
  fs.writeFileSync(path.join(dir, 'implement-1.json'), TERMINAL);
  fs.writeFileSync(path.join(dir, 'implement-2.json'), PROGRESS);
  const terminal = reports.receive(dir, 'implement-1.json', { command: 'implement' });
  assert.equal(terminal.outcome, 'accepted');
  assert.equal(terminal.kind, 'terminal');
  assert.equal(terminal.validation.payload.summary, 'Done.');
  const progress = reports.receive(dir, 'implement-2.json', { command: 'implement' });
  assert.equal(progress.outcome, 'accepted');
  assert.equal(progress.kind, 'progress');
  const missing = reports.receive(dir, 'implement-3.json', { command: 'implement' });
  assert.equal(missing.ok, false);
  assert.equal(missing.outcome, 'report-invalid');
  assert.match(missing.validation.errors.join(' '), /missing/);
});

test('receive refuses a path outside the directory', () => {
  const dir = transferDir();
  assert.equal(reports.receive(dir, '../escape.json', { command: 'implement' }).outcome, 'report-invalid');
});

function clock(start = 1_000_000) {
  let now = start;
  return { now: () => now, advance: ms => { now += ms; } };
}

/** The next whole second: a file time set from it reads back exactly, while a time with milliseconds can come back a fraction off on Linux. */
function nextWholeSecond() {
  return Math.ceil(Date.now() / 1000) * 1000;
}

test('watch: activity in a nested helper directory restarts the window, then a quiet window times out', async () => {
  const dir = transferDir();
  const helper = reports.open(null, { parent: dir }).dir;
  const written = path.join(helper, 'explorer-1.md');
  const time = clock(nextWholeSecond());
  let polls = 0;
  const result = await reports.watch(dir, {
    windowMs: 60_000,
    pollMs: 10_000,
    now: time.now,
    sleep: async ms => {
      polls += 1;
      time.advance(ms);
      // Life in the helper's directory 50 s in: the window counts again from there.
      if (polls === 5) {
        fs.writeFileSync(written, 'partial');
        fs.utimesSync(written, new Date(time.now()), new Date(time.now()));
      }
    },
  });
  assert.equal(result.ended, 'timeout');
  assert.equal(polls, 11, 'the 60 s window counts again from the activity at 50 s');
});

test('watch --grace ends active at the first activity and times out on silence', async () => {
  const dir = transferDir();
  const time = clock(Date.now());
  const active = await reports.watch(dir, {
    grace: true, windowMs: 300_000, pollMs: 1_000, now: time.now,
    sleep: async ms => {
      time.advance(ms);
      const file = path.join(dir, 'heartbeat');
      fs.writeFileSync(file, 'alive');
      fs.utimesSync(file, new Date(time.now()), new Date(time.now()));
    },
  });
  assert.equal(active.ended, 'active');
  const quiet = transferDir();
  const silent = await reports.watch(quiet, { grace: true, windowMs: 300_000, pollMs: 60_000, now: time.now, sleep: async ms => time.advance(ms) });
  assert.equal(silent.ended, 'timeout');
});

test('watch --path ends delivered once the expected report has stayed unchanged for 60 seconds', async () => {
  const dir = transferDir();
  const time = clock(nextWholeSecond());
  const report = path.join(dir, 'implement-1.json');
  fs.writeFileSync(report, TERMINAL);
  fs.utimesSync(report, new Date(time.now()), new Date(time.now()));
  let polls = 0;
  const result = await reports.watch(dir, { windowMs: 1_200_000, pollMs: 10_000, reportPath: 'implement-1.json', now: time.now, sleep: async ms => { polls += 1; time.advance(ms); } });
  assert.deepEqual(result, { ended: 'delivered', path: report });
  assert.equal(polls, 6, 'six 10 s polls make 60 s');
});

test('watch --path counts a report saved shortly before it started against the 60 seconds', async () => {
  const dir = transferDir();
  const time = clock(nextWholeSecond());
  const report = path.join(dir, 'implement-1.json');
  fs.writeFileSync(report, TERMINAL);
  fs.utimesSync(report, new Date(time.now() - 45_000), new Date(time.now() - 45_000));
  let polls = 0;
  const result = await reports.watch(dir, { windowMs: 1_200_000, pollMs: 10_000, reportPath: 'implement-1.json', now: time.now, sleep: async ms => { polls += 1; time.advance(ms); } });
  assert.deepEqual(result, { ended: 'delivered', path: report });
  assert.equal(polls, 2, 'a 10 s and a 5 s poll finish the 15 s left');
});

test('watch --path delivers a report saved during the watch, and times out when none is saved', async () => {
  const dir = transferDir();
  const time = clock(Date.now());
  const report = path.join(dir, 'implement-1.json');
  let polls = 0;
  const delivered = await reports.watch(dir, {
    windowMs: 1_200_000,
    pollMs: 10_000,
    reportPath: 'implement-1.json',
    now: time.now,
    sleep: async ms => {
      polls += 1;
      if (polls === 1) { fs.writeFileSync(report, TERMINAL); fs.utimesSync(report, new Date(time.now()), new Date(time.now())); }
      time.advance(ms);
    },
  });
  assert.deepEqual(delivered, { ended: 'delivered', path: report });
  const silent = transferDir();
  const timedOut = await reports.watch(silent, { windowMs: 60_000, pollMs: 10_000, reportPath: 'implement-1.json', now: time.now, sleep: async ms => time.advance(ms) });
  assert.equal(timedOut.ended, 'timeout');
});

test('watch --path --grace ends active on a draft while the report is missing, and delivered once it exists', async () => {
  const dir = transferDir();
  const time = clock(Date.now());
  const draft = path.join(dir, 'implement-1.json.draft');
  const active = await reports.watch(dir, {
    grace: true, windowMs: 300_000, pollMs: 1_000, reportPath: 'implement-1.json', now: time.now,
    sleep: async ms => {
      time.advance(ms);
      fs.writeFileSync(draft, 'draft');
      fs.utimesSync(draft, new Date(time.now()), new Date(time.now()));
    },
  });
  assert.deepEqual(active, { ended: 'active', path: draft });
  const report = path.join(dir, 'implement-1.json');
  const delivered = await reports.watch(dir, {
    grace: true, windowMs: 300_000, pollMs: 10_000, reportPath: 'implement-1.json', now: time.now,
    sleep: async ms => {
      time.advance(ms);
      if (!fs.existsSync(report)) { fs.writeFileSync(report, TERMINAL); fs.utimesSync(report, new Date(time.now()), new Date(time.now())); }
    },
  });
  assert.deepEqual(delivered, { ended: 'delivered', path: report });
});

test('watch --grace --path delivers a report saved less than 60 seconds before its window ends', async () => {
  const dir = transferDir();
  const start = nextWholeSecond();
  const time = clock(start);
  const report = path.join(dir, 'implement-1.json');
  const result = await reports.watch(dir, {
    grace: true, windowMs: 300_000, pollMs: 10_000, reportPath: 'implement-1.json', now: time.now,
    sleep: async ms => {
      time.advance(ms);
      if (time.now() - start === 290_000) { fs.writeFileSync(report, TERMINAL); fs.utimesSync(report, new Date(time.now()), new Date(time.now())); }
    },
  });
  assert.deepEqual(result, { ended: 'delivered', path: report });
  assert.equal(time.now() - start, 350_000, 'the margin runs past the 300 s window');
});

test('watch --path ends closed when the directory disappears during the 60 seconds', async () => {
  const dir = transferDir();
  fs.writeFileSync(path.join(dir, 'implement-1.json'), TERMINAL);
  const result = await reports.watch(dir, { reportPath: 'implement-1.json', sleep: async () => fs.renameSync(dir, `${dir}.retired`) });
  assert.deepEqual(result, { ended: 'closed' });
});

test('watch without --path counts a saved report as activity and ends on its timeout', async () => {
  const dir = transferDir();
  const time = clock(Date.now());
  const report = path.join(dir, 'implement-1.json');
  fs.writeFileSync(report, TERMINAL);
  fs.utimesSync(report, new Date(time.now()), new Date(time.now()));
  const result = await reports.watch(dir, { windowMs: 1_200_000, pollMs: 10_000, now: time.now, sleep: async ms => time.advance(ms) });
  assert.equal(result.ended, 'timeout');
  assert.ok(result.quiet_for_ms >= 1_200_000);
});

test('watch --path refuses an expected report outside the directory', async () => {
  const dir = transferDir();
  await assert.rejects(reports.watch(dir, { reportPath: '../escape.json' }), reports.CheckError);
});

test('watch ends closed when the directory is disposed', async () => {
  const dir = transferDir();
  const result = await reports.watch(dir, { windowMs: 60_000, pollMs: 1, sleep: async () => fs.renameSync(dir, `${dir}.retired`) });
  assert.equal(result.ended, 'closed');
});

test('P.31 a watch still running at a dispose point ends closed once dispose.js renames the directory', async () => {
  const dir = transferDir();
  let polls = 0;
  const result = await reports.watch(dir, {
    windowMs: 60_000,
    pollMs: 1,
    sleep: async () => {
      polls += 1;
      if (polls === 1) assert.equal(disposeTool.retireDirectory(dir).status, 'renamed');
    },
  });
  assert.deepEqual(result, { ended: 'closed' });
  assert.ok(fs.existsSync(`${dir}.retired`));
});

test('P.32 a cross-route message file and its session sidecar are reserved: put refuses them, and they are no worker activity', () => {
  const dir = transferDir();
  for (const name of ['message-1.txt', 'message-1.txt.session', 'message-104512-2.txt']) {
    assert.throws(() => reports.put(dir, name, Buffer.from('x'), { exclusive: true }), /coordinator message file/, name);
  }
  const old = new Date(Date.now() - 60_000);
  fs.writeFileSync(path.join(dir, 'design-1.json'), '{}');
  fs.utimesSync(path.join(dir, 'design-1.json'), old, old);
  fs.writeFileSync(path.join(dir, 'message-2.txt'), 'next task');
  fs.writeFileSync(path.join(dir, 'message-2.txt.session'), 'ses_x\n');
  const answer = reports.status(dir, { role: 'design' });
  assert.equal(answer.last_activity.path, path.join(dir, 'design-1.json'), 'the message write is not the worker\'s activity');
  assert.equal(reports.status(dir, { since: Date.now() - 1000 }).active, false);
});

test('P.27 open --agent answers the route of the calling harness beside the directory, from the dispatch modules', () => {
  const asked = [];
  const queries = {
    claude: options => { asked.push(['opencode-dispatch', options.agent, options.cwd]); return { route: 'opencode', cause: 'harness-opencode', agent: options.agent }; },
    opencode: options => { asked.push(['claude-dispatch', options.agent, options.cwd]); return { route: 'opencode', cause: 'claude-missing', agent: options.agent, notice: 'Agent w is set to run through Claude Code, but …' }; },
  };
  const parent = transferDir();
  const helper = reports.openFor('claude', { parent, agent: 'budget-explorer', cwd: '/project' }, { queries });
  assert.equal(path.dirname(helper.dir), parent, 'the --parent form still nests the helper directory');
  assert.deepEqual([helper.route, helper.cause, helper.notice], ['opencode', 'harness-opencode', undefined]);
  const routed = reports.routeFor('opencode', 'w', '/project', { queries });
  assert.deepEqual(routed, { route: 'opencode', cause: 'claude-missing', notice: 'Agent w is set to run through Claude Code, but …' });
  assert.deepEqual(asked, [['opencode-dispatch', 'budget-explorer', '/project'], ['claude-dispatch', 'w', '/project']]);
  // The real queries are the dispatch modules' own route functions, imported and never copied.
  const source = fs.readFileSync(path.join(ROOT, 'sai/tools/subagent-reports.js'), 'utf8');
  assert.match(source, /claude: options => require\('\.\/opencode-dispatch'\)\.route\(options\)/);
  assert.match(source, /opencode: options => require\('\.\/claude-dispatch'\)\.route\(options\)/);
  // --agent needs the caller's harness, also with --parent, and a refused query creates nothing.
  const before = fs.readdirSync(parent).length;
  assert.throws(() => reports.openFor(undefined, { parent, agent: 'budget-explorer' }, { queries }), /requires --harness/);
  assert.throws(() => reports.openFor('claude', { parent, agent: '../x' }, { queries }), /name of the agent/);
  assert.equal(fs.readdirSync(parent).length, before);
  assert.equal(reports.openFor(undefined, { parent }).route, undefined, 'without --agent, open answers as before');
});

test('P.27 the open --agent help examples run through the tool on both harness routes', () => {
  const project = scratch();
  const parent = transferDir();
  const run = args => spawnSync(process.execPath, ['sai/tools/subagent-reports.js', ...args], { cwd: ROOT, encoding: 'utf8' });
  const help = JSON.parse(run(['open', '--help']).stdout);
  const examples = help.examples.filter(example => example.includes('--agent'));
  assert.equal(examples.length, 2);
  const opened = [];
  try {
    for (const example of examples) {
      const argv = example.replace(/^node sai\/tools\/subagent-reports\.js /, '').match(/"[^"]*"|\S+/g).map(token => token.replace(/^"|"$/g, ''))
        .map(token => (token === '/path/to/project' ? project : token === '/path/to/sai-transfer-AbC123' ? parent : token));
      const result = run(argv);
      assert.equal(result.status, 0, result.stdout);
      const answer = JSON.parse(result.stdout);
      opened.push(answer.dir);
      // An agent file absent from the project and the harness root answers the native route with no probe.
      assert.ok(['claude', 'opencode'].includes(answer.route), result.stdout);
      assert.equal(typeof answer.cause, 'string');
    }
    for (const harness of ['claude', 'opencode']) {
      const result = run(['open', '--note', 'open the helper directory', '--parent', parent, '--harness', harness, '--agent', 'sai-test-ghost-agent', '--cwd', project]);
      assert.equal(result.status, 0, result.stdout);
      const answer = JSON.parse(result.stdout);
      opened.push(answer.dir);
      assert.deepEqual([answer.route, answer.cause], [harness, 'agent-file-missing']);
    }
  } finally {
    for (const dir of opened) if (dir && !dir.startsWith(parent)) reports.close(dir);
  }
});

test('close removes the directory and the .retired copy a dispose left', () => {
  const dir = transferDir();
  fs.renameSync(dir, `${dir}.retired`);
  const result = reports.close(dir);
  assert.equal(result.removed_retired, true);
  assert.equal(fs.existsSync(`${dir}.retired`), false);
});

test('open --like takes the .retired copy of the run\'s first report directory and copies its owner records', () => {
  const first = reports.open('claude').dir;
  fs.writeFileSync(path.join(first, '.sai-implement-owner'), 'owner\n');
  fs.renameSync(first, `${first}.retired`);
  const opened = reports.open('claude', { like: first }).dir;
  try {
    assert.equal(fs.readFileSync(path.join(opened, '.sai-implement-owner'), 'utf8'), 'owner\n');
    assert.ok(fs.existsSync(path.join(opened, reports.MARKER)));
    assert.equal(fs.existsSync(first), false, 'the retired original is not reopened');
  } finally {
    reports.close(opened);
    reports.close(first);
  }
});

test('open --like fails for a missing original without a retired copy, and for an invalid original with no fallback', () => {
  const missing = path.join(scratch(), 'sai-transfer-abcdef');
  assert.throws(() => reports.open('claude', { like: missing }), /existing directory/);
  const broken = transferDir();
  fs.renameSync(broken, `${broken}.retired`);
  fs.mkdirSync(broken);
  assert.throws(() => reports.open('claude', { like: broken }), /marker file missing/);
  fs.rmSync(broken, { recursive: true, force: true });
  fs.rmSync(`${broken}.retired`, { recursive: true, force: true });
});

test('open --like copies the Plan owner record of a directory that dispose.js retired, and the retired copy stays closed', () => {
  const first = reports.open('claude').dir;
  fs.writeFileSync(path.join(first, '.sai-plan-owner'), '/path/to/plan-run\n');
  let opened;
  try {
    assert.equal(disposeTool.retireDirectory(first).status, 'renamed');
    assert.ok(fs.existsSync(`${first}.retired`));
    opened = reports.open('claude', { like: first }).dir;
    assert.doesNotThrow(() => reports.assertPlanOwner(opened, '/path/to/plan-run'));
    assert.deepEqual(reports.live(first), { state: 'gone' });
    assert.throws(() => reports.put(`${first}.retired`, 'spec-1.json', TERMINAL), /unexpected name/);
    assert.throws(() => reports.open('claude', { like: `${first}.retired` }), /unexpected name/);
  } finally {
    if (opened) reports.close(opened);
    reports.close(first);
  }
});

test('open --like refuses a .retired copy that fails the directory, ownership, or marker check', () => {
  const linked = transferDir();
  const target = transferDir();
  fs.rmSync(linked, { recursive: true });
  fs.symlinkSync(target, `${linked}.retired`);
  assert.throws(() => reports.open('claude', { like: linked }), /not a symbolic link/);

  const unmarked = transferDir();
  fs.renameSync(unmarked, `${unmarked}.retired`);
  fs.rmSync(path.join(`${unmarked}.retired`, reports.MARKER));
  assert.throws(() => reports.open('claude', { like: unmarked }), /marker file missing/);

  if (!process.getuid) return;
  const foreign = transferDir();
  fs.renameSync(foreign, `${foreign}.retired`);
  const io = {
    ...fs,
    lstatSync: (file, ...rest) => {
      const stat = fs.lstatSync(file, ...rest);
      if (file === `${foreign}.retired`) stat.uid += 1;
      return stat;
    },
  };
  assert.throws(() => reports.open('claude', { like: foreign, io }), /not owned by the current user/);
});

test('run-logged touches the heartbeat at start and every interval, logs the output, and keeps the exit code', async () => {
  const dir = transferDir();
  const timers = [];
  const result = await runLogged(parseRunLogged(['--dir', dir, '--log', 'tests-1.log', '--every', '10m', '--', process.platform === 'win32' ? 'echo out& echo err 1>&2& exit 3' : 'echo out; echo err >&2; exit 3']), {
    setInterval: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearInterval: () => {},
  });
  assert.equal(result.exit_code, 3);
  assert.match(fs.readFileSync(path.join(dir, 'tests-1.log'), 'utf8'), /out\r?\n[\s\S]*err/);
  assert.match(fs.readFileSync(path.join(dir, 'heartbeat'), 'utf8'), /^alive /);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, 10 * 60 * 1000);
  fs.rmSync(path.join(dir, 'heartbeat'));
  timers[0].fn();
  assert.ok(fs.existsSync(path.join(dir, 'heartbeat')), 'the interval tick writes the heartbeat again');
});

test('run-logged runs several arguments as a program with their quoting intact, and a single one through the shell', async () => {
  const dir = transferDir();
  const quiet = { setInterval: () => 1, clearInterval: () => {}, onSignal: () => () => {} };
  const argv = await runLogged(parseRunLogged(['--dir', dir, '--log', 'argv.log', '--', process.execPath, '-e', 'console.log(process.argv.slice(1).join("|"))', 'a b', 'c']), quiet);
  assert.equal(argv.exit_code, 0);
  assert.equal(fs.readFileSync(path.join(dir, 'argv.log'), 'utf8').trim(), 'a b|c');
  const line = await runLogged(parseRunLogged(['--dir', dir, '--log', 'line.log', '--', 'echo x && exit 4']), quiet);
  assert.equal(line.exit_code, 4);
  assert.equal(fs.readFileSync(path.join(dir, 'line.log'), 'utf8').trim(), 'x');
});

test('run-logged on Windows passes several arguments through cmd.exe quoted and caret-escaped, verbatim', () => {
  const { spawnForm } = require('../sai/tools/run-logged');
  const [program, args, verbatim] = spawnForm(['node', '-e', 'console.log(process.argv.slice(1).join("|"))', 'a b', 'c\\'], true);
  assert.match(program, /cmd(\.exe)?$/i);
  assert.equal(verbatim, true);
  assert.deepEqual(args.slice(0, 3), ['/d', '/s', '/c']);
  assert.equal(args[3], '"node ^"-e^" ^"console.log^(process.argv.slice^(1^).join^(\\^"^|\\^"^)^)^" ^"a^ b^" ^"c\\\\^""');
  assert.deepEqual(spawnForm(['npm test'], true), ['cmd', ['/c', 'npm test'], false]);
  assert.deepEqual(spawnForm(['node', 'a b'], false), ['node', ['a b'], false]);
});

test('run-logged refuses a reserved log name and a missing command', () => {
  assert.throws(() => parseRunLogged(['--dir', '/x', '--log', 'heartbeat', '--', 'true']), /plain file name/);
  assert.throws(() => parseRunLogged(['--dir', '/x', '--log', 'a.log']), /after --/);
});

test('run-logged --short parses once and keeps the full log path', () => {
  assert.equal(parseRunLogged(['--dir', '/x', '--log', 'a.log', '--short', '--', 'true']).short, true);
  assert.equal(parseRunLogged(['--dir', '/x', '--log', 'a.log', '--', 'true']).short, false);
  assert.throws(() => parseRunLogged(['--dir', '/x', '--log', 'a.log', '--short', '--short', '--', 'true']), /given once/);
});

test('run-logged --short reports the summary of the whole log, the failing names, and a bounded tail', () => {
  const log = ['start', 'not ok 1 - alpha breaks', '# tests 4', '# pass 3', '# fail 1', 'cleanup'].join('\n') + '\n';
  const result = shortResult({ exit_code: 1, log: '/r/a.log' }, log);
  assert.deepEqual(result, { exit_code: 1, log: '/r/a.log', summary: '# tests 4 | # pass 3 | # fail 1', failures: ['not ok 1 - alpha breaks'], tail: 'start\nnot ok 1 - alpha breaks\n# tests 4\n# pass 3\n# fail 1\ncleanup' });
});

test('run-logged --short: a missing summary is null, a passing run has no failures, a failing run with no names is null', () => {
  assert.equal(shortResult({ exit_code: 0, log: 'l' }, 'built\n').summary, null);
  assert.deepEqual(shortResult({ exit_code: 0, log: 'l' }, 'built\n').failures, []);
  assert.equal(shortResult({ exit_code: 137, log: 'l' }, 'killed\n').failures, null);
  assert.equal(shortResult({ exit_code: 137, log: 'l' }, 'killed\n').summary, null);
});

test('run-logged --short bounds the tail by its line count and its total width, and cuts one oversized line only in the excerpt', () => {
  const many = Array.from({ length: SHORT.tailLines + 20 }, (_, index) => `line ${index}`).join('\n');
  const tail = shortResult({ exit_code: 0, log: 'l' }, many).tail.split('\n');
  assert.equal(tail.length, SHORT.tailLines);
  assert.equal(tail.at(-1), `line ${SHORT.tailLines + 19}`);
  const wide = Array.from({ length: SHORT.tailLines }, () => 'w'.repeat(SHORT.lineChars - 1)).join('\n');
  const wideTail = shortResult({ exit_code: 0, log: 'l' }, wide).tail;
  assert.ok(wideTail.length <= SHORT.tailChars, 'the tail never exceeds its width');
  assert.ok(wideTail.startsWith('[cut]\n'));
  const oversized = shortResult({ exit_code: 0, log: 'l' }, `${'x'.repeat(SHORT.lineChars * 4)}\nend\n`).tail;
  assert.equal(oversized, `${'x'.repeat(SHORT.lineChars)} [cut]\nend`);
});

test('main-agent diagnostic searches limit lines and single oversized matches independently', { skip: process.platform === 'win32' }, () => {
  const policy = fs.readFileSync(path.join(ROOT, 'sai/policies/test-execution.md'), 'utf8');
  const command = policy.match(/`(grep -nFm [^`]+)`/)[1];
  const log = path.join(transferDir(), 'diagnostic.log');
  const search = text => {
    fs.writeFileSync(log, text);
    const result = spawnSync('sh', ['-c', command], { encoding: 'utf8', env: { ...process.env, log, name: 'case' } });
    assert.equal(result.status, 0);
    assert.equal(fs.readFileSync(log, 'utf8'), text);
    return result.stdout.trimEnd().split('\n');
  };
  assert.equal(search('case\n'.repeat(50)).length, 20);
  assert.deepEqual(search(`case${'x'.repeat(10000)}`).map(line => line.length), [150]);
});

test('run-logged --short caps the failing names and says that more followed', () => {
  const names = Array.from({ length: SHORT.failures + 5 }, (_, index) => `not ok ${index} - case`);
  const result = shortResult({ exit_code: 1, log: 'l' }, `${names.join('\n')}\n`);
  assert.equal(result.failures.length, SHORT.failures);
  assert.equal(result.failures_truncated, true);
  const long = shortResult({ exit_code: 1, log: 'l' }, `not ok 1 - ${'n'.repeat(SHORT.nameChars * 2)}\n`).failures[0];
  assert.equal(long, `${`not ok 1 - ${'n'.repeat(SHORT.nameChars * 2)}`.slice(0, SHORT.nameChars)} [cut]`);
});

test('run-logged --short prints the bounded result and the command exit code, and keeps the full log', () => {
  const dir = transferDir();
  const script = path.join(ROOT, 'sai', 'tools', 'run-logged.js');
  const run = spawnSync(process.execPath, [script, '--dir', dir, '--log', 'tests-1.log', '--short', '--', process.execPath, '-e', "console.log('# fail 1'); console.log('not ok 1 - beta'); process.exitCode = 4"], { encoding: 'utf8' });
  assert.equal(run.status, 4);
  const printed = JSON.parse(run.stdout);
  assert.equal(printed.exit_code, 4);
  assert.equal(printed.summary, '# fail 1');
  assert.deepEqual(printed.failures, ['not ok 1 - beta']);
  assert.match(fs.readFileSync(path.join(dir, 'tests-1.log'), 'utf8'), /not ok 1 - beta/);
});

test('run-logged --short discards a summary printed before a signal without inventing a numeric exit', { skip: process.platform === 'win32' }, () => {
  const dir = transferDir();
  const run = spawnSync(process.execPath, ['sai/tools/run-logged.js', '--dir', dir, '--log', 'signal.log', '--short', '--', 'echo "2 passed"; kill -TERM $$'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(run.status, 143);
  const result = JSON.parse(run.stdout);
  assert.deepEqual([result.exit_code, result.signal, result.summary], [null, 'SIGTERM', null]);
  assert.equal(fs.readFileSync(result.log, 'utf8'), '2 passed\n');
});

test('run-logged --short finds colored failures and counts before cleanup across log chunks', () => {
  const dir = transferDir();
  const command = `console.log('\\x1b[31mFAILED test_alpha\\x1b[0m\\n1 failed\\n' + 'cleanup\\n'.repeat(20000)); process.exitCode = 1`;
  const run = spawnSync(process.execPath, ['sai/tools/run-logged.js', '--dir', dir, '--log', 'chunks.log', '--short', '--', process.execPath, '-e', command], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(run.status, 1);
  const result = JSON.parse(run.stdout);
  assert.deepEqual(result.failures, ['FAILED test_alpha']);
  assert.equal(result.summary, '1 failed');
  assert.doesNotMatch(result.tail, /failed/);
  assert.deepEqual(shortResult({ exit_code: 0 }, '✖ example\nℹ pass 1\nℹ fail 0').failures, []);
  assert.equal(shortResult({ exit_code: 0 }, 'ℹ pass 1\nℹ fail 0').summary, 'ℹ pass 1 | ℹ fail 0');
  assert.equal(shortResult({ exit_code: 0 }, '2 passed\ncleanup: 0 errors').summary, '2 passed');
});

test('dispose renames each directory, closes chains by session with no running shell, and stops routed turns by session', () => {
  const dirs = [transferDir(), transferDir(), transferDir()];
  const closed = [];
  const stopped = [];
  const result = disposeTool.dispose({
    workers: [
      { route: 'claude', session: 'agent-1', dir: dirs[0] },
      { route: 'opencode-routed', session: 'ses_routed', dir: dirs[1] },
      { route: 'claude-routed', session: 'uuid-1', dir: dirs[2] },
    ],
  }, {
    warmers: {
      claude: { closeSession: session => { closed.push(`claude:${session}`); return session === 'agent-1' ? ['0123456789abcdef'] : []; } },
      opencode: { closeSession: session => { closed.push(`opencode:${session}`); return []; } },
    },
    stops: {
      'opencode-routed': session => { stopped.push(session); return { status: 'stopped' }; },
      'claude-routed': session => { stopped.push(session); return { status: 'none' }; },
    },
    tree: () => new Map(),
    run: () => { throw new Error('no opencode shell listing for these routes'); },
  });
  assert.equal(result.status, 'ok');
  for (const dir of dirs) {
    assert.equal(fs.existsSync(dir), false);
    assert.ok(fs.existsSync(`${dir}.retired`));
  }
  assert.deepEqual(result.results.map(entry => entry.stop.status), ['native', 'stopped', 'none']);
  assert.deepEqual(stopped, ['ses_routed', 'uuid-1']);
  assert.deepEqual(closed, ['claude:agent-1', 'opencode:ses_routed', 'claude:uuid-1']);
  assert.deepEqual(result.results[0].chains.closed, ['0123456789abcdef']);
});

test('dispose of an opencode worker removes its shells and closes its chains', () => {
  const dir = transferDir();
  const calls = [];
  let listed = 0;
  const run = (method, apiPath) => {
    calls.push(`${method} ${apiPath.split('?')[0]}`);
    if (method === 'GET') {
      listed += 1;
      return { ok: true, body: { data: listed === 1 ? [{ id: 'sh_1', status: 'running', metadata: { sessionID: 'ses_a' }, command: 'node wait.js warm --chain 0123456789abcdef' }] : [] } };
    }
    return { ok: true };
  };
  const result = disposeTool.dispose({ workers: [{ route: 'opencode', session: 'ses_a', dir }], cwd: '/project' }, {
    run,
    tree: () => new Map(),
    warmers: { opencode: { decode: () => null, close: () => 'closed', closeSession: () => [] }, claude: { closeSession: () => [] } },
  });
  assert.equal(result.status, 'ok');
  assert.equal(result.results[0].stop.status, 'removed');
  assert.deepEqual(result.results[0].chains.closed, ['0123456789abcdef']);
  assert.ok(calls.includes('DELETE /api/shell/sh_1'));
});

test('closeSessionChains closes a subagent chain by its recorded session even without a running wait', () => {
  const saiRoot = scratch();
  const record = { generation: 0, updated_ms: Date.now(), identity: { role: 'subagent', agent: 'x' }, agent_session: 'claude:agent-7' };
  fs.writeFileSync(path.join(saiRoot, 'warm-chain-0123456789abcdef.json'), `${JSON.stringify(record)}\n`);
  const result = wait.closeSessionChains('claude', 'agent-7', { saiRoot });
  assert.deepEqual(result.closed, ['0123456789abcdef']);
  const stored = JSON.parse(fs.readFileSync(path.join(saiRoot, 'warm-chain-0123456789abcdef.json'), 'utf8'));
  assert.ok(stored.closed_ms > 0);
  assert.equal(wait.closeSessionChains('claude', 'agent-8', { saiRoot }).status, 'absent');
});

// A Claude worker has no agent id, so its chain records no agent_session: the chain binds to the report directory instead.
function subagentBegin(saiRoot, dir) {
  const folder = scratch();
  fs.writeFileSync(path.join(folder, 'worker-x.md'), '---\nmodel: claude-test\n---\n');
  const timings = { resolve: () => ({ interval: '4', max: '30' }), saiRoot, agentFolders: [folder], env: { CLAUDE_CODE_SESSION_ID: 'parent' }, cwd: folder };
  return wait.beginOnce({ harness: 'claude', agent: 'worker-x', reportDir: dir }, timings);
}

test('dispose ends a real Claude wait without TaskStop and leaves its sibling warming (I8)', { timeout: 12000 }, async t => {
  const saiRoot = require('../sai/tools/temp-root').resolveTempRoot('claude');
  const home = scratch();
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  fs.mkdirSync(path.join(home, 'skills'));
  fs.symlinkSync(path.join(ROOT, 'skills/universal/sai-cache-warmer'), path.join(home, 'skills/sai-cache-warmer'), 'junction');
  const dir = transferDir(home);
  const siblingDir = transferDir(home);
  const { chain } = subagentBegin(saiRoot, dir + path.sep);
  const sibling = subagentBegin(saiRoot, siblingDir).chain;
  const file = id => path.join(saiRoot, `warm-chain-${id}.json`);
  const record = id => JSON.parse(fs.readFileSync(file(id), 'utf8'));
  for (const id of [chain, sibling]) t.after(() => fs.rmSync(file(id), { force: true }));
  assert.equal(record(chain).agent_session, undefined);
  const io = { saiRoot, resolve: () => ({ interval: '4', max: '30' }) };
  const pending = wait.warmOnce({ chain }, io);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(record(chain).owner);
  const env = { ...process.env, CLAUDE_CONFIG_DIR: home, CLAUDE_CODE_SESSION_ID: 'parent' };
  delete env.CLAUDE_CODE_AGENT_ID;
  const result = spawnSync(process.execPath, [path.join(ROOT, 'sai/tools/dispose.js'), '--worker', `claude,agent-11,${dir}${path.sep}`], { env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.deepEqual(JSON.parse(result.stdout).results[0].chains.closed, [chain]);
  assert.ok(record(chain).closed_ms);
  assert.equal(fs.existsSync(dir), false);
  const wake = await pending;
  assert.equal(wake.status, 'finished');
  assert.equal(wake.waited_ms, wait.TICK_MS);
  assert.equal(wait.armCheck(chain, io).launch, false);
  assert.equal(wait.armCheck(sibling, io).launch, true);
  const fast = { ...io, wait: async () => {} };
  const first = await wait.warmOnce({ chain: sibling }, fast);
  assert.equal(first.status, 'continue');
  assert.equal((await wait.warmOnce({ state: first.state }, fast)).status, 'continue');
});

test('a Claude worker chain bound to its report directory is closed by dispose and never re-armed (E1, E2)', () => {
  const saiRoot = scratch();
  const dir = transferDir();
  const begun = subagentBegin(saiRoot, dir);
  assert.ok(begun.chain, 'begin opens a chain for a live report directory');
  const record = JSON.parse(fs.readFileSync(path.join(saiRoot, `warm-chain-${begun.chain}.json`), 'utf8'));
  assert.equal(record.report_dir, dir);
  assert.equal(record.agent_session, undefined);
  const armed = wait.armCheck(begun.chain, { saiRoot, resolve: () => ({ interval: '4', max: '30' }) });
  assert.equal(armed.launch, true);
  // The dispose renames the directory and closes the chain by its report directory, with no agent id on the worker.
  const result = disposeTool.dispose({ workers: [{ route: 'claude', session: 'agent-11', dir }] }, {
    warmers: { claude: { closeSession: (session, reportDir) => wait.closeSessionChains('claude', session, { saiRoot, reportDir }).closed, decode: () => null, close: () => 'closed' }, opencode: { closeSession: () => [], decode: () => null } },
    stops: {},
  });
  assert.deepEqual(result.results[0].chains.closed, [begun.chain]);
  assert.equal(fs.existsSync(dir), false);
  const after = wait.armCheck(begun.chain, { saiRoot, resolve: () => ({ interval: '4', max: '30' }) });
  assert.equal(after.launch, false);
  assert.deepEqual(subagentBegin(saiRoot, dir), { chain: null, warming: 'off' }, 'a revived worker with a gone directory gets no chain');
});

test('a chain whose report directory is removed by the run close is closed without a dispose (E4, E5)', async () => {
  const saiRoot = scratch();
  const dir = transferDir();
  const begun = subagentBegin(saiRoot, dir);
  const io = { saiRoot, resolve: () => ({ interval: '4', max: '30' }) };
  const wake = await wait.warmOnce({ chain: begun.chain }, { ...io, wait: async () => reports.close(dir) });
  assert.equal(wake.status, 'finished');
  assert.equal(wake.waited_ms, wait.TICK_MS);
  fs.mkdirSync(dir); // A revived worker recreated the directory without its marker.
  assert.deepEqual(subagentBegin(saiRoot, dir), { chain: null, warming: 'off' });
  assert.equal(wait.armCheck(begun.chain, io).launch, false);
  assert.equal((await wait.warmOnce({ state: wake.state }, io)).status, 'finished');
});

test('begin refuses a relative report directory and a report directory on a main-session begin (I1)', () => {
  const saiRoot = scratch();
  const relative = wait.beginInputFromArgv(['--agent', 'worker-x', '--harness', 'claude', '--report-dir', 'relative/dir']);
  assert.equal(relative.reportDir, 'relative/dir');
  assert.throws(() => wait.beginOnce({ ...relative, harness: 'claude' }, { saiRoot, resolve: () => ({ interval: '4', max: '30' }) }), /absolute/);
  assert.throws(() => wait.beginOnce({ harness: 'claude', role: 'agent', provider: 'anthropic', session: 's1', reportDir: transferDir() }, { saiRoot, resolve: () => ({ interval: '4', max: '30' }) }), /belongs to a subagent/);
});

test('dispose names each claude-route worker as a TaskStop due first, and omits due without one (I4, E9)', () => {
  const noChains = { closeSession: () => [], decode: () => null, close: () => 'closed' };
  const claudeOnly = disposeTool.dispose({ workers: [{ route: 'claude', session: 'agent-1', dir: null }, { route: 'claude', session: 'agent-2', dir: null }] }, { warmers: { claude: noChains, opencode: noChains }, stops: {} });
  assert.deepEqual(Object.keys(claudeOnly), ['due', 'status', 'results']);
  assert.deepEqual(claudeOnly.due, ['TaskStop agent-1', 'TaskStop agent-2']);
  assert.equal(claudeOnly.status, 'ok');
  const mixed = disposeTool.parseArguments(['--worker', 'claude,agent-2', '--worker', 'claude-routed,ses_abc', '--worker', 'claude,agent-1', '--worker', 'claude,agent-2']);
  const failed = disposeTool.dispose(mixed, { warmers: { claude: noChains, opencode: noChains }, stops: { 'claude-routed': () => ({ status: 'failed' }) } });
  assert.equal(Object.keys(failed)[0], 'due');
  assert.deepEqual(failed.due, ['TaskStop agent-2', 'TaskStop agent-1']);
  assert.equal(failed.status, 'failed');
  const routed = disposeTool.dispose({ workers: [{ route: 'claude-routed', session: 'ses_abc', dir: null }] }, { warmers: { claude: noChains, opencode: noChains }, stops: { 'claude-routed': () => ({ status: 'none' }) } });
  assert.equal(routed.due, undefined);
  assert.equal(Object.keys(routed)[0], 'status');
});

test('opencode-dispatch stops a routed turn by session through its turn lock', () => {
  const { stopSession } = require('../sai/tools/opencode-dispatch');
  const lockDirectory = scratch();
  fs.writeFileSync(path.join(lockDirectory, 'ses_routed.lock'), '424242\n');
  const ended = [];
  const result = stopSession('ses_routed', { lockDirectory: () => lockDirectory, alive: () => true, owns: () => true, terminate: pid => ended.push(pid) });
  assert.equal(result.status, 'stopped');
  assert.deepEqual(ended, [424242]);
  assert.equal(fs.existsSync(path.join(lockDirectory, 'ses_routed.lock')), false);
  assert.equal(stopSession('ses_routed', { lockDirectory: () => lockDirectory, alive: () => true }).status, 'none');
});

test('help examples run through each tool', () => {
  const dir = transferDir();
  fs.writeFileSync(path.join(dir, 'implement-1.json'), TERMINAL);
  const run = args => spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' });
  const draft = path.join(scratch(), 'report.draft.json');
  fs.writeFileSync(draft, TERMINAL);
  // put, receive, live and hash, as their --help examples write them, with real paths.
  assert.equal(run(['sai/tools/subagent-reports.js', 'put', '--note', 'save the worker report', '--dir', dir, '--path', 'implement-2.json', '--exclusive', '--command', 'implement', '--input-file', draft]).status, 0);
  const received = run(['sai/tools/subagent-reports.js', 'receive', '--note', 'receive the worker report', '--dir', dir, '--path', 'implement-2.json', '--command', 'implement']);
  assert.equal(received.status, 0, received.stdout);
  assert.equal(JSON.parse(received.stdout).outcome, 'accepted');
  assert.equal(JSON.parse(run(['sai/tools/subagent-reports.js', 'live', '--note', 'check the worker is live', '--dir', dir]).stdout).state, 'live');
  assert.match(JSON.parse(run(['sai/tools/subagent-reports.js', 'hash', '--dir', dir, '--path', 'implement-1.json']).stdout).sha256, /^[0-9a-f]{64}$/);
  const validated = run(['sai/tools/worker-report-validator.js', 'validate', '--command', 'implement', '--json', '--report-dir', dir, '--report-file', 'implement-1.json']);
  assert.equal(validated.status, 0, validated.stdout);
  const logged = run(['sai/tools/run-logged.js', '--dir', dir, '--log', 'tests-1.log', '--', 'true']);
  assert.equal(logged.status, 0);
  const help = JSON.parse(run(['sai/tools/dispose.js', '--help']).stdout);
  assert.ok(help.examples.every(example => example.startsWith('node sai/tools/dispose.js --worker ')));
  for (const example of help.examples) {
    const args = example.replace(/^node sai\/tools\/dispose\.js /, '').split(' ');
    assert.doesNotThrow(() => disposeTool.parseArguments(args), example);
  }
});

test('the validator help states the schema and every command role field', () => {
  const { schemaNotes, COMMAND_FIELDS } = require('../sai/tools/worker-report-validator');
  const notes = schemaNotes().join('\n');
  for (const [command, fields] of Object.entries(COMMAND_FIELDS)) {
    assert.match(notes, new RegExp(`^  ${command}: `, 'm'), command);
    for (const field of Object.keys(fields)) assert.ok(notes.includes(`${field}: `), `${command}.${field}`);
  }
});
