'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const TOOL = path.join(__dirname, '..', 'sai', 'tools', 'retrospective.js');
const { main, splitPaths, classifyTarget, projectFolder } = require('../sai/tools/retrospective.js');

// `node:sqlite` is only available without a flag from Node 22.13: the opencode fixtures skip below it.
const { DatabaseSync } = (() => { try { return require('node:sqlite'); } catch { return {}; } })();
const opencodeTest = (name, fn) => test(name, { skip: !DatabaseSync && 'node:sqlite is not available in this runtime' }, fn);

const SESSION = '11111111-2222-4333-8444-555555555555';
const OTHER_SESSION = '66666666-7777-4888-8999-000000000000';
const WORKER_AGENT = 'a0123456789abcdef';
const AUX_AGENT = 'a1111111111111111';
const LATE_AGENT = 'a2222222222222222';
// Fixture paths are absolute on the tool's own drive, so Windows resolves them to themselves.
const ROOT = path.parse(os.tmpdir()).root;
const rooted = (...parts) => path.join(ROOT, ...parts);
const PROJECT = rooted('work', 'demo.project');
const OTHER_PROJECT = rooted('work', 'other');
const MISSING_PROJECT = rooted('no', 'such');

function line(row) {
  return JSON.stringify({ sessionId: SESSION, ...row });
}

function invocation(uuid, time, name, args = '') {
  return line({ type: 'user', uuid, timestamp: time, message: { role: 'user', content: `<command-message>${name}</command-message>\n<command-name>/${name}</command-name>${args ? `\n<command-args>${args}</command-args>` : ''}` } });
}

function assistant(uuid, time, blocksOrText, stop = 'tool_use') {
  const content = typeof blocksOrText === 'string' ? [{ type: 'text', text: blocksOrText }] : blocksOrText;
  return line({ type: 'assistant', uuid, timestamp: time, message: { role: 'assistant', stop_reason: stop, content } });
}

function toolUse(id, name, input) {
  return { type: 'tool_use', id, name, input };
}

function toolResult(uuid, time, id, text, extra = {}) {
  return line({ type: 'user', uuid, timestamp: time, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: text, ...(extra.is_error ? { is_error: true } : {}) }] }, ...(extra.toolUseResult ? { toolUseResult: extra.toolUseResult } : {}) });
}

const SESSION_LINES = [
  line({ type: 'mode', mode: 'default' }),
  // A mention of a command name in user text is not an invocation.
  line({ type: 'user', uuid: 'u-mention', timestamp: '2026-01-01T09:00:00.000Z', message: { role: 'user', content: 'please explain <command-name>/sai-status</command-name> to me' } }),
  invocation('u-inv1', '2026-01-01T10:00:00.000Z', 'sai-status'),
  // The command body arrives stamped just before its invocation record, chained to it.
  line({ type: 'user', uuid: 'u-meta1', parentUuid: 'u-inv1', timestamp: '2026-01-01T10:00:00.000Z', isMeta: true, message: { role: 'user', content: [{ type: 'text', text: 'companion' }] } }),
  line({ type: 'attachment', uuid: 'a-file1', parentUuid: 'u-meta1', timestamp: '2026-01-01T09:59:59.999Z', attachment: { type: 'file', filename: '/repo/sai/commands/status/body.md', content: { type: 'text', file: { filePath: '/repo/sai/commands/status/body.md', content: 'status body text' } } } }),
  assistant('a-1', '2026-01-01T10:00:02.000Z', [toolUse('tu-read', 'Read', { file_path: '/repo/sai/policies/remember.md' }), toolUse('tu-other', 'Read', { file_path: '/repo/src/app.js' })]),
  toolResult('r-1', '2026-01-01T10:00:03.000Z', 'tu-read', '1\tremember text', { toolUseResult: { type: 'text', file: { filePath: '/repo/sai/policies/remember.md', content: 'remember text' } } }),
  toolResult('r-2', '2026-01-01T10:00:03.500Z', 'tu-other', '1\tcode', { toolUseResult: { type: 'text', file: { filePath: '/repo/src/app.js', content: 'code' } } }),
  line({ type: 'attachment', uuid: 'a-again', timestamp: '2026-01-01T10:00:04.000Z', attachment: { type: 'already_read_file', filename: '/repo/sai/policies/remember.md', content: { type: 'file_unchanged', file: { filePath: '/repo/sai/policies/remember.md' } } } }),
  assistant('a-2', '2026-01-01T10:00:05.000Z', [toolUse('tu-skill', 'Skill', { skill: 'safe-operations' }), toolUse('tu-fail', 'Bash', { command: 'false' })]),
  line({ type: 'user', uuid: 'm-skill', timestamp: '2026-01-01T10:00:06.000Z', isMeta: true, sourceToolUseID: 'tu-skill', message: { role: 'user', content: [{ type: 'text', text: 'Base directory for this skill: /home/u/.claude/skills/safe-operations\n\n# Safe operations' }] } }),
  toolResult('r-3', '2026-01-01T10:00:07.000Z', 'tu-fail', 'Exit code 1\nboom', { is_error: true }),
  assistant('a-3', '2026-01-01T10:00:08.000Z', [toolUse('tu-worker', 'Agent', { subagent_type: 'sai-direct-build-worker' }), toolUse('tu-aux', 'Agent', { subagent_type: 'budget-explorer' })]),
  assistant('a-4', '2026-01-01T10:00:09.000Z', 'done', 'end_turn'),
  invocation('u-inv2', '2026-01-01T11:00:00.000Z', 'sai-explore', 'a topic'),
  assistant('b-1', '2026-01-01T11:00:01.000Z', 'working', 'tool_use'),
  invocation('u-inv3', '2026-01-01T12:00:00.000Z', 'sai-status'),
  assistant('c-1', '2026-01-01T12:00:01.000Z', 'ok', 'end_turn'),
  invocation('u-other', '2026-01-01T13:00:00.000Z', 'to-pr'),
  assistant('o-1', '2026-01-01T13:00:01.000Z', [toolUse('tu-late', 'Agent', { subagent_type: 'sai-direct-build-worker' })]),
  invocation('u-inv4', '2026-01-01T14:00:00.000Z', 'sai-status'),
  assistant('d-1', '2026-01-01T14:00:01.000Z', 'still going', 'tool_use'),
];

function workerLines() {
  const row = (extra) => JSON.stringify({ sessionId: SESSION, agentId: WORKER_AGENT, isSidechain: true, ...extra });
  return [
    row({ type: 'user', uuid: 'w-1', timestamp: '2026-01-01T10:00:10.000Z', message: { role: 'user', content: 'Worker contract' } }),
    row({ type: 'assistant', uuid: 'w-2', timestamp: '2026-01-01T10:00:11.000Z', message: { role: 'assistant', stop_reason: 'tool_use', content: [toolUse('tw-read', 'Read', { file_path: '/repo/sai/commands/x/worker.md' })] } }),
    row({ type: 'user', uuid: 'w-3', timestamp: '2026-01-01T10:00:12.000Z', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tw-read', content: 'x', is_error: true }] }, toolUseResult: { type: 'text', file: { filePath: '/repo/sai/commands/x/worker.md', content: 'worker text' } } }),
  ];
}

function makeConfig() {
  const config = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sai-retro-'));
  const folder = projectFolder(path.join(config, 'projects'), PROJECT);
  fs.mkdirSync(path.join(folder, SESSION, 'subagents'), { recursive: true });
  fs.writeFileSync(path.join(folder, `${SESSION}.jsonl`), `${SESSION_LINES.join('\n')}\n`);
  fs.writeFileSync(path.join(folder, SESSION, 'subagents', `agent-${WORKER_AGENT}.jsonl`), `${workerLines().join('\n')}\n`);
  fs.writeFileSync(path.join(folder, SESSION, 'subagents', `agent-${WORKER_AGENT}.meta.json`), JSON.stringify({ agentType: 'sai-direct-build-worker', toolUseId: 'tu-worker', spawnDepth: 1, finished: true, description: 'worker' }));
  fs.writeFileSync(path.join(folder, SESSION, 'subagents', `agent-${AUX_AGENT}.meta.json`), JSON.stringify({ agentType: 'budget-explorer', toolUseId: 'tu-aux', spawnDepth: 1, finished: true }));
  fs.writeFileSync(path.join(folder, SESSION, 'subagents', `agent-${AUX_AGENT}.jsonl`), 'not read\n');
  fs.writeFileSync(path.join(folder, SESSION, 'subagents', `agent-${LATE_AGENT}.meta.json`), JSON.stringify({ agentType: 'sai-direct-build-worker', toolUseId: 'tu-late', spawnDepth: 1, finished: true }));
  fs.writeFileSync(path.join(folder, SESSION, 'subagents', `agent-${LATE_AGENT}.jsonl`), `${JSON.stringify({ sessionId: SESSION, agentId: LATE_AGENT, type: 'user', uuid: 'l-1', timestamp: '2026-01-01T13:00:02.000Z', message: { role: 'user', content: 'late worker' } })}\n`);
  // A second session with no command invocations is never parsed for executions.
  fs.writeFileSync(path.join(folder, `${OTHER_SESSION}.jsonl`), `${JSON.stringify({ type: 'user', uuid: 'x', timestamp: '2026-01-01T00:00:00.000Z', message: { role: 'user', content: 'hi' } })}\n`);
  return config;
}

// The opencode data directory lives inside the config folder, so a run never reads the machine's own database.
function envFor(config) {
  return { ...process.env, CLAUDE_CONFIG_DIR: config, XDG_DATA_HOME: path.join(config, 'data') };
}

function run(config, args) {
  const result = spawnSync(process.execPath, [TOOL, ...args], { cwd: os.tmpdir(), encoding: 'utf8', env: envFor(config) });
  return { status: result.status, payload: JSON.parse(result.stdout) };
}

test('splitPaths separates on commas except inside quotes', () => {
  assert.deepEqual(splitPaths('/a,/b'), ['/a', '/b']);
  assert.deepEqual(splitPaths('"/a,b",/c'), ['/a,b', '/c']);
  assert.deepEqual(splitPaths("'/x y', /z ,"), ['/x y', '/z']);
});

test('classifyTarget separates session IDs, agent IDs, and command names by form', () => {
  assert.equal(classifyTarget(SESSION).kind, 'claude-session');
  assert.equal(classifyTarget('ses_1a2B3c').kind, 'opencode-session');
  assert.equal(classifyTarget(`agent-${WORKER_AGENT}`).agent, WORKER_AGENT);
  assert.deepEqual(classifyTarget('/sai-status'), { kind: 'command', command: 'sai-status' });
  assert.deepEqual(classifyTarget('sai-status'), { kind: 'command', command: 'sai-status' });
  assert.equal(classifyTarget('status'), null);
  assert.equal(classifyTarget('hello world'), null);
});

test('index: a command target counts invocations, not mentions, newest first, with boundaries at the next SAI invocation', () => {
  const config = makeConfig();
  try {
    const { status, payload } = run(config, ['index', '/sai-status', '--paths', PROJECT]);
    assert.equal(status, 0);
    assert.deepEqual(payload.executions.map(e => e.invocation.record), ['u-inv4', 'u-inv3', 'u-inv1']);
    const first = payload.executions[2];
    assert.equal(first.end_time, '2026-01-01T11:00:00.000Z');
    assert.equal(payload.executions[1].end_time, '2026-01-01T14:00:00.000Z', 'a non-SAI slash command does not end the execution');
    assert.equal(first.harness, 'claude');
    assert.deepEqual(payload.harnesses.map(h => [h.harness, h.status]), [['claude', 'analyzed'], ['opencode', 'not-analyzed']]);
    assert.match(payload.harnesses[1].reason, /No opencode database was found/);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

test('index: --limit caps executions in total and lists the portion beyond it as unread', () => {
  const config = makeConfig();
  try {
    const { payload } = run(config, ['index', 'sai-status', '--paths', PROJECT, '--limit', '2']);
    assert.deepEqual(payload.executions.map(e => e.invocation.record), ['u-inv4', 'u-inv3']);
    assert.deepEqual(payload.unread.find(u => u.kind === 'executions-beyond-limit').count, 1);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

test('index: links the principal worker through meta.json and leaves the auxiliary agent unread', () => {
  const config = makeConfig();
  try {
    const { payload } = run(config, ['index', SESSION, '--paths', PROJECT]);
    assert.equal(payload.executions.length, 4);
    const status1 = payload.executions.find(e => e.invocation.record === 'u-inv1');
    assert.deepEqual(status1.principal_workers.map(w => [w.agent_id, w.agent_type, w.records]), [[WORKER_AGENT, 'sai-direct-build-worker', 3]]);
    assert.deepEqual(status1.auxiliary_agents.map(a => [a.agent_id, a.agent_type, a.records]), [[AUX_AGENT, 'budget-explorer', null]]);
    assert.ok(payload.unread.some(u => u.kind === 'auxiliary-agents' && u.execution === 'u-inv1' && u.count === 1));
    assert.ok(payload.unread.some(u => u.kind === 'records-before-first-invocation' && u.session === SESSION && u.count === 1));
    const status3 = payload.executions.find(e => e.invocation.record === 'u-inv3');
    assert.deepEqual(status3.principal_workers.map(w => [w.agent_id, w.records]), [[LATE_AGENT, 1]], 'a worker dispatched after a non-SAI command stays in its SAI execution');
    assert.deepEqual(payload.unlinked_agents, []);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

test('index: captures loaded instruction text sources, tool errors, and the late-stamped command body', () => {
  const config = makeConfig();
  try {
    const { payload } = run(config, ['index', SESSION, '--paths', PROJECT]);
    const execution = payload.executions.find(e => e.invocation.record === 'u-inv1');
    const loaded = execution.loaded_instructions.map(l => [l.path, l.source, l.agent, l.text_available]);
    assert.deepEqual(loaded, [
      ['/repo/sai/commands/status/body.md', 'attachment', null, true],
      ['/repo/sai/policies/remember.md', 'Read', null, true],
      ['/repo/sai/policies/remember.md', 'already_read_file', null, false],
      ['/home/u/.claude/skills/safe-operations/SKILL.md', 'Skill', null, true],
      ['/repo/sai/commands/x/worker.md', 'Read', WORKER_AGENT, true],
    ]);
    assert.equal(execution.non_instruction_reads, 1);
    assert.deepEqual(execution.tool_errors.map(e => [e.record, e.agent, e.tool]), [['r-3', null, 'Bash'], ['w-3', WORKER_AGENT, 'Read']]);
    assert.match(execution.tool_errors[0].message, /Exit code 1/);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

test('index: only the last execution of a session can be in progress', () => {
  const config = makeConfig();
  try {
    const { payload } = run(config, ['index', SESSION, '--paths', PROJECT]);
    const byRecord = Object.fromEntries(payload.executions.map(e => [e.invocation.record, e.in_progress]));
    assert.deepEqual(byRecord, { 'u-inv1': false, 'u-inv2': false, 'u-inv3': false, 'u-inv4': true });
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

test('index: reports the default project, inaccessible paths, and continues with valid ones', () => {
  const config = makeConfig();
  try {
    const defaulted = run(config, ['index', 'sai-explore', '--cwd', PROJECT]).payload;
    assert.match(defaulted.defaults_applied[0], /current project/);
    assert.equal(defaulted.executions.length, 1);
    const mixed = run(config, ['index', 'sai-explore', '--paths', `${MISSING_PROJECT},"${PROJECT}"`]).payload;
    assert.deepEqual(mixed.projects.map(p => [p.project, p.status]), [[MISSING_PROJECT, 'inaccessible'], [PROJECT, 'analyzed']]);
    assert.equal(mixed.executions.length, 1);
    const none = run(config, ['index', 'sai-merge', '--paths', PROJECT]).payload;
    assert.deepEqual(none.executions, []);
    assert.match(none.notes[0], /No matching executions/);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

test('index: a subagent target resolves to its parent execution; an opencode target without a database is not analyzed', () => {
  const config = makeConfig();
  try {
    const { payload } = run(config, ['index', `agent-${WORKER_AGENT}`, '--paths', PROJECT]);
    assert.deepEqual(payload.executions.map(e => e.invocation.record), ['u-inv1']);
    assert.match(payload.notes[0], /subagent of session/);
    const late = run(config, ['index', LATE_AGENT, '--paths', PROJECT]).payload;
    assert.deepEqual(late.executions.map(e => e.invocation.record), ['u-inv3']);
    const opencode = run(config, ['index', 'ses_abc123']).payload;
    assert.deepEqual(opencode.executions, []);
    assert.deepEqual(opencode.harnesses.map(h => [h.harness, h.status]), [['opencode', 'not-analyzed']]);
    assert.match(opencode.harnesses[0].reason, /No opencode database was found/);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

test('index: usage errors name their code and exit 2', () => {
  const config = makeConfig();
  try {
    for (const [args, code] of [[['index'], 'MISSING_TARGET'], [['index', 'status'], 'UNRECOGNIZED_TARGET'], [['index', 'sai-status', '--limit', '0'], 'USAGE'], [['index', 'sai-status', '--bogus', '1'], 'USAGE']]) {
      const { status, payload } = run(config, args);
      assert.equal(status, 2, args.join(' '));
      assert.equal(payload.error.code, code);
    }
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

test('help: index --help names every top-level key of the index and every error code; excerpt --help names the ses_ forms', () => {
  const config = makeConfig();
  try {
    const help = subcommand => JSON.parse(spawnSync(process.execPath, [TOOL, subcommand, '--help'], { encoding: 'utf8' }).stdout).notes.join('\n');
    const indexNotes = help('index');
    const { payload } = run(config, ['index', 'sai-status', '--paths', PROJECT]);
    const keysNote = indexNotes.split('\n').find(note => note.startsWith('Top-level keys: '));
    assert.ok(keysNote, 'index --help has a Top-level keys note');
    const listed = keysNote.slice('Top-level keys: '.length).split('.')[0].split(', ');
    assert.deepEqual([...listed].sort(), Object.keys(payload).sort());
    const codes = [...new Set([...fs.readFileSync(TOOL, 'utf8').matchAll(/new ToolError\('([A-Z_]+)'/g)].map(match => match[1]))];
    assert.ok(codes.length >= 6);
    for (const code of codes) assert.ok(indexNotes.includes(code), `index --help names ${code}`);
    for (const term of ['unavailable', 'wakes: null', 'not-analyzed', 'inaccessible']) assert.ok(indexNotes.includes(term), `index --help names ${term}`);
    assert.match(help('excerpt'), /--session is its ses_ session ID and --agent the ses_ ID/);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

test('excerpt: pages records by ID in timestamp-then-uuid order and cuts long text', () => {
  const config = makeConfig();
  try {
    const first = run(config, ['excerpt', '--project', PROJECT, '--session', SESSION, '--from', 'u-inv1', '--count', '3', '--max-chars', '10']).payload;
    assert.deepEqual(first.records.map(r => r.id), ['u-inv1', 'u-meta1', 'a-1']);
    assert.ok(first.next_record);
    const next = run(config, ['excerpt', '--project', PROJECT, '--session', SESSION, '--from', first.next_record, '--count', '1']).payload;
    assert.equal(next.records[0].id, first.next_record);
    const worker = run(config, ['excerpt', '--project', PROJECT, '--session', SESSION, '--agent', WORKER_AGENT]).payload;
    assert.deepEqual(worker.records.map(r => r.id), ['w-1', 'w-2', 'w-3']);
    assert.equal(worker.next_record, null);
    assert.equal(worker.records[2].loaded_file.text, 'worker text');
    const cut = run(config, ['excerpt', '--project', PROJECT, '--session', SESSION, '--agent', WORKER_AGENT, '--count', '1', '--max-chars', '6']).payload;
    assert.match(cut.records[0].text, /^Worker… \[\+\d+ chars\]$/);
    assert.equal(run(config, ['excerpt', '--project', PROJECT, '--session', SESSION, '--from', 'missing']).payload.error.code, 'NOT_FOUND');
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------------------
// opencode reader
// ---------------------------------------------------------------------------

const OC = { root: 'ses_root0001', worker: 'ses_worker01', aux: 'ses_aux00001', grand: 'ses_grand001', late: 'ses_late0001', orphan: 'ses_orphan01', other: 'ses_other001' };
const at = (clock) => Date.parse(`2026-01-01T${clock}Z`);

function envelope(name, args = '') {
  return `Fetch \`@sai/commands/${name}/body.md\` and follow it exactly, forwarding the InvocationEnvelope block below.\n\nInvocationEnvelope:\n  command_name: ${name}\n  arguments_value: ${args}\n\n<!-- User customizations below this line -->`;
}

const doneTime = (clock) => ({ created: at(clock), completed: at(clock) + 1 });
const tool = (id, name, state) => ({ type: 'tool', id, name, state });
const reading = (id, file, text = 'file text') => tool(id, 'read', { status: 'completed', input: { path: file }, content: [{ type: 'text', text }] });

function openCodeRows() {
  const row = (session, seq, type, clock, data) => ({ id: `msg_${session}_${String(seq).padStart(2, '0')}`, session, seq, type, time: at(clock), data: JSON.stringify(data) });
  return [
    row(OC.root, 1, 'user', '13:00:00.000', { time: { created: at('13:00:00.000') }, text: 'hello before any command' }),
    row(OC.root, 2, 'user', '13:00:10.000', { time: { created: at('13:00:10.000') }, text: envelope('design', 'my-change') }),
    row(OC.root, 3, 'idle', '13:00:10.500', { time: { created: at('13:00:10.500') } }),
    row(OC.root, 4, 'synthetic', '13:00:11.000', { time: { created: at('13:00:11.000') }, text: 'Called the Read tool with the following input: {"filePath":"/repo/sai/commands/design/body.md"}\n\n<path>/repo/sai/commands/design/body.md</path>\n<type>file</type>\n<content>\n1: body\n</content>' }),
    row(OC.root, 5, 'synthetic', '13:00:11.500', { time: { created: at('13:00:11.500') }, text: 'Called the Read tool with the following input: {"filePath":"/repo/.claude/"}\n\n<path>/repo/.claude/</path>\n<type>directory</type>\n<entries>\ncommands/\n</entries>' }),
    row(OC.root, 6, 'assistant', '13:00:12.000', { time: doneTime('13:00:12.000'), agent: 'build', content: [
      { type: 'reasoning', text: '' },
      reading('call-1', '/repo/sai/policies/remember.md', 'remember text'),
      reading('call-2', '/repo/src/app.js', 'code'),
      tool('call-3', 'read', { status: 'error', input: { path: '/repo/.opencode/sai/missing.md' }, error: { type: 'tool.execution', message: 'File not found: /repo/.opencode/sai/missing.md' } }),
      reading('call-4', '/repo/sai/commands/', 'a directory listing'),
      tool('call-5', 'skill', { status: 'completed', input: { id: 'safe-operations' }, content: [{ type: 'text', text: '<skill_content name="safe-operations">\n# Skill: safe-operations\n\nBase directory for this skill: file:///home/u/.config/opencode/skills/safe-operations\n</skill_content>' }] }),
    ] }),
    row(OC.root, 7, 'assistant', '13:00:50.000', { time: doneTime('13:00:50.000'), agent: 'build', content: [{ type: 'text', text: 'design done' }] }),
    row(OC.root, 8, 'user', '14:30:00.000', { time: { created: at('14:30:00.000') }, text: envelope('status') }),
    row(OC.root, 9, 'assistant', '14:30:05.000', { time: doneTime('14:30:05.000'), agent: 'build', content: [{ type: 'text', text: 'status shown' }] }),
    row(OC.root, 10, 'user', '15:00:00.000', { time: { created: at('15:00:00.000') }, text: envelope('status') }),
    row(OC.root, 11, 'assistant', '15:00:01.000', { time: { created: at('15:00:01.000') }, agent: 'build', content: [{ type: 'text', text: 'still going' }] }),
    row(OC.worker, 1, 'user', '13:00:31.000', { time: { created: at('13:00:31.000') }, text: 'Worker contract' }),
    row(OC.worker, 2, 'assistant', '13:00:32.000', { time: doneTime('13:00:32.000'), agent: 'sai-direct-build-worker', content: [
      reading('w-1', '/repo/sai/commands/x/worker.md', 'worker text'),
      tool('w-2', 'shell', { status: 'error', input: { command: 'false' }, error: { type: 'permission.rejected', message: 'Permission denied: shell' } }),
    ] }),
    row(OC.grand, 1, 'user', '13:00:41.000', { time: { created: at('13:00:41.000') }, text: 'not read' }),
    row(OC.aux, 1, 'user', '13:00:36.000', { time: { created: at('13:00:36.000') }, text: 'not read' }),
    row(OC.late, 1, 'user', '14:30:31.000', { time: { created: at('14:30:31.000') }, text: 'late worker' }),
    row(OC.other, 1, 'user', '16:00:00.000', { time: { created: at('16:00:00.000') }, text: envelope('status') }),
  ];
}

function openCodeSessions() {
  return [
    [OC.root, null, 'build', PROJECT, '12:59:00.000'],
    [OC.orphan, OC.root, 'budget-explorer', PROJECT, '12:59:30.000'],
    [OC.worker, OC.root, 'sai-direct-build-worker', PROJECT, '13:00:30.000'],
    [OC.aux, OC.root, 'budget-explorer', PROJECT, '13:00:35.000'],
    [OC.grand, OC.worker, 'budget-explorer', PROJECT, '13:00:40.000'],
    [OC.late, OC.root, 'sai-direct-build-worker', PROJECT, '14:30:30.000'],
    [OC.other, null, 'build', OTHER_PROJECT, '16:00:00.000'],
  ];
}

const SESSION_COLUMNS = 'id text primary key, project_id text, parent_id text, agent text, title text, directory text NOT NULL, time_created integer NOT NULL';
const MESSAGE_COLUMNS = 'id text primary key, session_id text NOT NULL, type text NOT NULL, seq integer NOT NULL, time_created integer NOT NULL, data text NOT NULL';

const PART_COLUMNS = 'message_id text NOT NULL, session_id text NOT NULL, ordinal integer NOT NULL, type text NOT NULL, data text NOT NULL';

// `partColumns` adds the optional `session_part` table (opencode v2.4.1) and `parts` fills it.
function makeOpencodeDb(config, { sessionColumns = SESSION_COLUMNS, sessions = openCodeSessions(), rows = openCodeRows(), partColumns = null, parts = [] } = {}) {
  const directory = path.join(config, 'data', 'opencode');
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, 'opencode.db');
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE session_v2 (${sessionColumns}); CREATE TABLE session_message (${MESSAGE_COLUMNS});`);
  if (partColumns) db.exec(`CREATE TABLE session_part (${partColumns});`);
  if (sessionColumns === SESSION_COLUMNS) {
    const insertSession = db.prepare('INSERT INTO session_v2 (id, parent_id, agent, title, directory, time_created) VALUES (?, ?, ?, ?, ?, ?)');
    for (const [id, parent, agent, dir, clock] of sessions) insertSession.run(id, parent, agent, `title ${id}`, dir, at(clock));
    const insertMessage = db.prepare('INSERT INTO session_message (id, session_id, type, seq, time_created, data) VALUES (?, ?, ?, ?, ?, ?)');
    for (const { id, session, seq, type, time, data } of rows) insertMessage.run(id, session, type, seq, time, data);
    if (partColumns === PART_COLUMNS) {
      const insertPart = db.prepare('INSERT INTO session_part (message_id, session_id, ordinal, type, data) VALUES (?, ?, ?, ?, ?)');
      for (const { message, session, ordinal, type, data } of parts) insertPart.run(message, session, ordinal, type, typeof data === 'string' ? data : JSON.stringify(data));
    }
  }
  db.close();
  return file;
}

const digest = (file) => require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex');

opencodeTest('opencode: a command target reads child sessions of the right project and maps the envelope to the SAI command', () => {
  const config = makeConfig();
  try {
    makeOpencodeDb(config);
    const { status, payload } = run(config, ['index', 'sai-design', '--paths', PROJECT]);
    assert.equal(status, 0);
    assert.deepEqual(payload.harnesses.map(h => [h.harness, h.status]), [['claude', 'analyzed'], ['opencode', 'analyzed']]);
    assert.deepEqual(payload.projects.filter(p => p.harness === 'opencode').map(p => [p.project, p.status, p.sessions_read]), [[PROJECT, 'analyzed', 1]]);
    assert.equal(payload.executions.length, 1);
    const [design] = payload.executions;
    assert.equal(design.harness, 'opencode');
    assert.equal(design.session, OC.root);
    assert.deepEqual(design.invocation, { record: `msg_${OC.root}_02`, timestamp: '2026-01-01T13:00:10.000Z', command: 'sai-design', args: 'my-change' });
    assert.equal(design.end_time, '2026-01-01T14:30:00.000Z');
    assert.equal(design.in_progress, false);
    assert.deepEqual(design.records, { count: 5, first: `msg_${OC.root}_02`, last: `msg_${OC.root}_07` }, 'idle markers are not records');
    assert.deepEqual(design.principal_workers.map(w => [w.agent_id, w.agent_type, w.spawn_depth, w.records]), [[OC.worker, 'sai-direct-build-worker', 1, 2]]);
    assert.deepEqual(design.auxiliary_agents.map(a => [a.agent_id, a.agent_type, a.spawn_depth, a.records]), [[OC.aux, 'budget-explorer', 1, null], [OC.grand, 'budget-explorer', 2, null]], 'a child of a worker stays in the same execution');
    assert.deepEqual(payload.unlinked_agents.map(a => [a.session, a.agent_id]), [[OC.root, OC.orphan]], 'a child created before the first invocation is unlinked');
    assert.ok(payload.unread.some(u => u.kind === 'records-before-first-invocation' && u.session === OC.root && u.count === 1));
    assert.ok(payload.unread.some(u => u.kind === 'auxiliary-agents' && u.execution === design.invocation.record && u.count === 2));
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

opencodeTest('opencode: captures loaded instructions from reads, skills, and synthetic reads, plus tool errors', () => {
  const config = makeConfig();
  try {
    makeOpencodeDb(config);
    const [design] = run(config, ['index', 'sai-design', '--paths', PROJECT]).payload.executions;
    assert.deepEqual(design.loaded_instructions.map(l => [l.path, l.source, l.agent, l.text_available]), [
      ['/repo/sai/commands/design/body.md', 'synthetic-read', null, true],
      ['/repo/sai/policies/remember.md', 'Read', null, true],
      ['/home/u/.config/opencode/skills/safe-operations/SKILL.md', 'Skill', null, true],
      ['/repo/sai/commands/x/worker.md', 'Read', OC.worker, true],
    ]);
    assert.equal(design.non_instruction_reads, 1);
    assert.deepEqual(design.tool_errors.map(e => [e.record, e.agent, e.tool]), [[`msg_${OC.root}_06`, null, 'read'], [`msg_${OC.worker}_02`, OC.worker, 'shell']]);
    assert.match(design.tool_errors[0].message, /File not found/);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

opencodeTest('opencode: merges both harnesses into one newest-first selection under a single --limit', () => {
  const config = makeConfig();
  try {
    makeOpencodeDb(config);
    const all = run(config, ['index', 'sai-status', '--paths', PROJECT]).payload;
    assert.deepEqual(all.executions.map(e => [e.harness, e.invocation.record]), [
      ['opencode', `msg_${OC.root}_10`], ['opencode', `msg_${OC.root}_08`], ['claude', 'u-inv4'], ['claude', 'u-inv3'], ['claude', 'u-inv1'],
    ]);
    const limited = run(config, ['index', 'sai-status', '--paths', PROJECT, '--limit', '3']).payload;
    assert.deepEqual(limited.executions.map(e => e.invocation.record), [`msg_${OC.root}_10`, `msg_${OC.root}_08`, 'u-inv4']);
    assert.equal(limited.unread.find(u => u.kind === 'executions-beyond-limit').count, 2);
    assert.deepEqual(all.executions.map(e => e.in_progress), [true, false, true, false, false], 'only the last execution of an opencode session can be in progress');
    assert.deepEqual(all.executions[1].principal_workers.map(w => w.agent_id), [OC.late]);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

opencodeTest('opencode: a session target reads that harness only; a child session resolves to its parent execution', () => {
  const config = makeConfig();
  try {
    makeOpencodeDb(config);
    const root = run(config, ['index', OC.root, '--paths', PROJECT]).payload;
    assert.deepEqual(root.harnesses.map(h => h.harness), ['opencode']);
    assert.deepEqual(root.executions.map(e => e.invocation.command), ['sai-status', 'sai-status', 'sai-design']);
    const child = run(config, ['index', OC.grand, '--paths', PROJECT]).payload;
    assert.deepEqual(child.executions.map(e => e.invocation.record), [`msg_${OC.root}_02`]);
    assert.match(child.notes[0], /child session of ses_root0001/);
    const lateChild = run(config, ['index', OC.late, '--paths', PROJECT]).payload;
    assert.deepEqual(lateChild.executions.map(e => e.invocation.record), [`msg_${OC.root}_08`]);
    const wrongProject = run(config, ['index', OC.root, '--paths', OTHER_PROJECT]).payload;
    assert.deepEqual(wrongProject.executions, []);
    assert.match(wrongProject.notes[0], /No opencode session ses_root0001 was found.*--paths excluded it/);
    const missing = run(config, ['index', 'ses_nothere', '--paths', PROJECT]).payload;
    assert.deepEqual(missing.executions, []);
    assert.deepEqual(missing.projects.map(p => [p.harness, p.status]), [['opencode', 'inaccessible']]);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

opencodeTest('opencode: reading leaves the database file unchanged', () => {
  const config = makeConfig();
  try {
    const file = makeOpencodeDb(config);
    const before = digest(file);
    run(config, ['index', 'sai-status', '--paths', PROJECT]);
    run(config, ['excerpt', '--project', PROJECT, '--session', OC.root]);
    assert.equal(digest(file), before);
    assert.deepEqual(fs.readdirSync(path.dirname(file)), ['opencode.db']);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

opencodeTest('opencode: a schema that fails the guard reports opencode as not analyzed and reads nothing', () => {
  const config = makeConfig();
  try {
    makeOpencodeDb(config, { sessionColumns: 'id text primary key, directory text NOT NULL, time_created integer NOT NULL' });
    const { status, payload } = run(config, ['index', 'sai-status', '--paths', PROJECT]);
    assert.equal(status, 0);
    assert.deepEqual(payload.harnesses.map(h => [h.harness, h.status]), [['claude', 'analyzed'], ['opencode', 'not-analyzed']]);
    assert.match(payload.harnesses[1].reason, /session_v2 table lacks the column\(s\) parent_id, agent, title/);
    assert.deepEqual(payload.executions.map(e => e.harness), ['claude', 'claude', 'claude']);
    const target = run(config, ['index', OC.root, '--paths', PROJECT]).payload;
    assert.deepEqual(target.executions, []);
    assert.equal(target.harnesses[0].status, 'not-analyzed');
    assert.equal(run(config, ['excerpt', '--project', PROJECT, '--session', OC.root]).payload.error.code, 'OPENCODE_UNAVAILABLE');
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

opencodeTest('opencode: a file that is not a database reports opencode as not analyzed', () => {
  const config = makeConfig();
  try {
    fs.mkdirSync(path.join(config, 'data', 'opencode'), { recursive: true });
    fs.writeFileSync(path.join(config, 'data', 'opencode', 'opencode.db'), 'this is not a sqlite database, '.repeat(20));
    const { status, payload } = run(config, ['index', 'sai-status', '--paths', PROJECT]);
    assert.equal(status, 0);
    assert.equal(payload.harnesses[1].status, 'not-analyzed');
    assert.match(payload.harnesses[1].reason, /could not be (read|opened)/);
    assert.equal(payload.executions.length, 3);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

test('opencode: a runtime without node:sqlite reports opencode as not analyzed and keeps the Claude Code data', () => {
  const config = makeConfig();
  try {
    const payload = main(['index', 'sai-status', '--paths', PROJECT], envFor(config), () => { throw new Error('No such built-in module: node:sqlite'); });
    assert.deepEqual(payload.harnesses.map(h => [h.harness, h.status]), [['claude', 'analyzed'], ['opencode', 'not-analyzed']]);
    assert.match(payload.harnesses[1].reason, /node:sqlite is not available in this Node runtime/);
    assert.equal(payload.executions.length, 3);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

// A session whose messages follow the opencode v2.4.1 part layout (content in `session_part`), a legacy message that
// also has parts, and messages that carry usage but no readable content.
const USAGE = { input: 5, output: 2, reasoning: 0, cache: { read: 0, write: 0 } };
const PART_ROOT = { message: n => `msg_${OC.root}_${String(n).padStart(2, '0')}` };

function partLayoutFixture() {
  const row = (seq, type, clock, data) => ({ id: PART_ROOT.message(seq), session: OC.root, seq, type, time: at(clock), data: JSON.stringify(data) });
  const assistant = (seq, clock, extra) => row(seq, 'assistant', clock, { time: doneTime(clock), agent: 'build', tokens: USAGE, content: [], ...extra });
  const part = (seq, ordinal, type, data) => ({ message: PART_ROOT.message(seq), session: OC.root, ordinal, type, data: data === undefined ? { type } : data });
  const rows = [
    row(1, 'user', '13:00:00.000', { time: { created: at('13:00:00.000') }, text: envelope('design', 'my-change') }),
    // part layout: text, a settled read of an instruction file, reasoning, an ignored step marker, and a part that is not JSON
    assistant(2, '13:00:02.000'),
    // legacy layout: its own content wins, so the parts below are never read (nothing counts twice)
    assistant(3, '13:00:04.000', { content: [{ type: 'text', text: 'legacy text' }] }),
    // usage and no content item in either layout
    assistant(4, '13:00:06.000'),
    // reasoning alone is readable content
    assistant(5, '13:00:08.000'),
    // an ignored step marker alone is not
    assistant(6, '13:00:10.000'),
    row(7, 'assistant', '13:00:12.000', { time: doneTime('13:00:12.000'), agent: 'build', content: [] }),
  ];
  const parts = [
    // inserted out of order: `ordinal` decides
    part(2, 3, 'tool', reading('call-b', '/repo/sai/policies/remember.md', 'remember text')),
    part(2, 0, 'text', { type: 'text', text: 'part text' }),
    part(2, 1, 'reasoning', { type: 'reasoning', text: 'secret thinking' }),
    part(2, 2, 'step-start'),
    part(2, 4, 'text', '{not json'),
    part(3, 0, 'tool', reading('call-ignored', '/repo/sai/policies/ignored.md', 'ignored text')),
    part(5, 0, 'reasoning', { type: 'reasoning', text: 'only thinking' }),
    part(6, 0, 'step-start'),
    part(6, 1, 'file', { type: 'file', mime: 'text/plain' }),
  ];
  return { sessions: [[OC.root, null, 'build', PROJECT, '12:59:00.000']], rows, parts };
}

opencodeTest('opencode part layout: content comes from session_part by ordinal, a non-empty data.content wins, and a message without readable content is reported', () => {
  const config = makeConfig();
  try {
    makeOpencodeDb(config, { ...partLayoutFixture(), partColumns: PART_COLUMNS });
    const { status, payload } = run(config, ['index', 'sai-design', '--paths', PROJECT]);
    assert.equal(status, 0);
    assert.deepEqual(payload.harnesses.map(h => [h.harness, h.status]), [['claude', 'analyzed'], ['opencode', 'analyzed']]);
    const [design] = payload.executions;
    assert.equal(design.coordinator.tool_calls, 1, 'one read from the parts; the parts of a legacy message are not read');
    assert.deepEqual(design.loaded_instructions.map(l => [l.path, l.source, l.record]), [['/repo/sai/policies/remember.md', 'Read', PART_ROOT.message(2)]]);
    assert.deepEqual(payload.unread.filter(u => u.kind === 'messages-without-content').map(u => [u.session, u.count]), [[OC.root, 2]], 'one entry per session, counting the messages with usage and no content item; the reasoning-only message is readable and the message without usage is not counted');
    assert.deepEqual(payload.unread.filter(u => u.kind === 'unparseable-records').map(u => [u.session, u.count]), [[OC.root, 1]], 'a part whose data is not JSON is skipped and counted');
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

opencodeTest('opencode part layout: excerpt shows the text and tools of a part-layout record under its message ID and leaves reasoning out', () => {
  const config = makeConfig();
  try {
    makeOpencodeDb(config, { ...partLayoutFixture(), partColumns: PART_COLUMNS });
    const { records } = run(config, ['excerpt', '--project', PROJECT, '--session', OC.root]).payload;
    const record = records.find(r => r.id === PART_ROOT.message(2));
    assert.equal(record.text, 'part text');
    assert.deepEqual(record.tool_uses.map(u => [u.id, u.name]), [['call-b', 'read']]);
    assert.deepEqual(record.tool_results.map(r => [r.tool_use_id, r.is_error, r.text]), [['call-b', false, 'remember text']]);
    assert.ok(!JSON.stringify(records).includes('thinking'), 'reasoning parts stay out of the excerpt');
    assert.equal(records.find(r => r.id === PART_ROOT.message(3)).text, 'legacy text');
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

opencodeTest('opencode part layout: a database without session_part is read as before and adds no unread entry', () => {
  const config = makeConfig();
  try {
    const fixture = partLayoutFixture();
    makeOpencodeDb(config, { sessions: fixture.sessions, rows: fixture.rows });
    const { status, payload } = run(config, ['index', 'sai-design', '--paths', PROJECT]);
    assert.equal(status, 0);
    assert.equal(payload.harnesses[1].status, 'analyzed');
    assert.equal(payload.executions[0].coordinator.tool_calls, 0);
    assert.equal(payload.unread.filter(u => u.kind === 'messages-without-content').length, 0);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

opencodeTest('opencode part layout: a session_part table that lacks a required column reports opencode as not analyzed', () => {
  const config = makeConfig();
  try {
    const fixture = partLayoutFixture();
    makeOpencodeDb(config, { sessions: fixture.sessions, rows: fixture.rows, partColumns: 'message_id text NOT NULL, session_id text NOT NULL, type text NOT NULL, data text NOT NULL' });
    const { status, payload } = run(config, ['index', 'sai-design', '--paths', PROJECT]);
    assert.equal(status, 0);
    assert.deepEqual(payload.harnesses.map(h => [h.harness, h.status]), [['claude', 'analyzed'], ['opencode', 'not-analyzed']]);
    assert.match(payload.harnesses[1].reason, /session_part table lacks the column\(s\) ordinal/);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

opencodeTest('opencode part layout: a run mixing both layouts reads every message once', () => {
  const config = makeConfig();
  try {
    const fixture = partLayoutFixture();
    makeOpencodeDb(config, { ...fixture, partColumns: PART_COLUMNS });
    const { records } = run(config, ['excerpt', '--project', PROJECT, '--session', OC.root, '--count', '20']).payload;
    assert.deepEqual(records.filter(r => r.text).map(r => [r.id, r.text]), [[PART_ROOT.message(1), envelope('design', 'my-change').slice(0, 1500)], [PART_ROOT.message(2), 'part text'], [PART_ROOT.message(3), 'legacy text']]);
    assert.equal(records.filter(r => r.tool_uses).length, 1, 'the part of the legacy message adds no tool call');
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

opencodeTest('opencode excerpt: pages records by ID for a session and for a child session of it', () => {
  const config = makeConfig();
  try {
    makeOpencodeDb(config);
    const first = run(config, ['excerpt', '--project', PROJECT, '--session', OC.root, '--from', `msg_${OC.root}_02`, '--count', '3', '--max-chars', '12']).payload;
    assert.deepEqual(first.records.map(r => r.id), [`msg_${OC.root}_02`, `msg_${OC.root}_04`, `msg_${OC.root}_05`]);
    assert.match(first.records[0].text, /^Fetch `@sai\/… \[\+\d+ chars\]$/);
    assert.equal(first.next_record, `msg_${OC.root}_06`);
    const next = run(config, ['excerpt', '--project', PROJECT, '--session', OC.root, '--from', first.next_record, '--count', '1']).payload;
    assert.deepEqual(next.records[0].tool_results.map(r => [r.tool_use_id, r.is_error]), [['call-1', false], ['call-2', false], ['call-3', true], ['call-4', false], ['call-5', false]]);
    assert.equal(next.records[0].tool_results[0].text, 'remember text');
    assert.equal(next.records[0].agent, 'build');
    const worker = run(config, ['excerpt', '--project', PROJECT, '--session', OC.root, '--agent', OC.worker]).payload;
    assert.deepEqual(worker.records.map(r => r.id), [`msg_${OC.worker}_01`, `msg_${OC.worker}_02`]);
    assert.equal(worker.next_record, null);
    assert.equal(worker.records[1].tool_results[1].is_error, true);
    const code = (args) => run(config, ['excerpt', '--project', PROJECT, '--session', OC.root, ...args]).payload.error.code;
    assert.equal(code(['--from', 'missing']), 'NOT_FOUND');
    assert.equal(code(['--agent', OC.other]), 'NOT_FOUND', 'a session of another tree is not an agent of this one');
    assert.equal(code(['--agent', 'a0123456789abcdef']), 'USAGE');
    assert.equal(run(config, ['excerpt', '--project', OTHER_PROJECT, '--session', OC.root]).payload.error.code, 'NOT_FOUND');
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});


// ---------------------------------------------------------------------------
// instruction loads from backslash paths and `fetch.js`, and shell timeouts
// ---------------------------------------------------------------------------

function makeConfigWithLines(lines) {
  const config = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sai-retro-'));
  const folder = projectFolder(path.join(config, 'projects'), PROJECT);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `${SESSION}.jsonl`), `${lines.join('\n')}\n`);
  return config;
}

const FETCH_GLOBAL = 'node "/home/u/.claude/skills/fetch/fetch.js" --harness claude';
const FETCH_WINDOWS = 'node "C:\\Users\\u\\.claude\\skills\\fetch\\fetch.js" --harness claude';
const fetched = (file, text) => `path: ${file}\nroot: global\n\n${text}`;
// Commands that mention the fetch tool's path without running it as node's script, and one that runs it under the other accepted shapes.
const MENTIONS = {
  eval: 'node -e "console.log(\'.claude/skills/fetch/fetch.js\')"',
  heredoc: `python3 - <<'EOF'\nnode "/home/u/.claude/skills/fetch/fetch.js" --harness claude sai/a.md\nprint('node "C:\\x\\skills\\fetch\\fetch.js" b')\nEOF`,
  grep: 'grep -n "node skills/fetch/fetch.js" notes.md',
  quoted: 'echo "done; node .claude/skills/fetch/fetch.js sai/a.md"',
};
// A run whose stdout is piped on shows no header, so it is neither a load nor a failure; one followed by `;` or `&&` is an ordinary run.
const PIPED = 'node "/home/u/.claude/skills/fetch/fetch.js" --harness claude sai/policies/cache-warming.md | grep -n -i "Warming"; git status --short';
const THEN_SEMICOLON = 'node "/home/u/.claude/skills/fetch/fetch.js" --harness claude sai/policies/semi.md; git status --short';
const THEN_AND = 'node "/home/u/.claude/skills/fetch/fetch.js" --harness claude sai/policies/and.md && echo ok';
const MENTION_OUTPUT = 'path: /x/sai/spurious.md\nroot: global\n\nnot a load';
const RUNS_LOCAL = 'cd /repo && node .claude/skills/fetch/fetch.js --harness claude sai/policies/local.md';
const RUNS_POWERSHELL = '& node "C:\\Users\\u\\.claude\\skills\\fetch\\fetch.js" --harness claude sai/policies/ps.md';
const TIMEOUT_TEXT = 'Command did not complete within its 1s timeout and was moved to the background';

test('index: Claude Code loads from backslash paths and single-subpath fetch calls are normalized and counted', () => {
  const stamp = (n) => `2026-01-01T10:00:${String(n).padStart(2, '0')}.000Z`;
  const config = makeConfigWithLines([
    invocation('u-inv', stamp(0), 'sai-status'),
    assistant('a-1', stamp(1), [
      toolUse('f-one', 'Bash', { command: `${FETCH_GLOBAL} sai/policies/remember.md` }),
      toolUse('f-win', 'PowerShell', { command: `${FETCH_WINDOWS} sai/commands/x.md` }),
      toolUse('f-multi', 'Bash', { command: `${FETCH_GLOBAL} sai/a.md sai/b.md` }),
      toolUse('f-big', 'Bash', { command: `${FETCH_GLOBAL} sai/big.md` }),
      toolUse('f-fail', 'Bash', { command: `${FETCH_GLOBAL} sai/missing.md` }),
      toolUse('f-bare', 'Bash', { command: `${FETCH_GLOBAL} sai/odd.md` }),
      toolUse('ls-fetch', 'Bash', { command: 'ls .claude/skills/fetch/fetch.js' }),
      toolUse('t-1', 'Bash', { command: 'sleep 5', timeout: 1000 }),
      toolUse('t-2', 'Bash', { command: 'sleep 6', timeout: 1000 }),
    ]),
    assistant('a-4', stamp(16), [
      ...Object.entries(MENTIONS).map(([key, command]) => toolUse(`m-${key}`, 'Bash', { command })),
      toolUse('n-local', 'Bash', { command: RUNS_LOCAL }),
      toolUse('n-ps', 'PowerShell', { command: RUNS_POWERSHELL }),
      toolUse('n-piped', 'Bash', { command: PIPED }),
      toolUse('n-semi', 'Bash', { command: THEN_SEMICOLON }),
      toolUse('n-and', 'Bash', { command: THEN_AND }),
    ]),
    ...Object.keys(MENTIONS).map((key, i) => toolResult(`r-m-${key}`, stamp(17 + i), `m-${key}`, MENTION_OUTPUT)),
    toolResult('r-n-local', stamp(21), 'n-local', fetched('/repo/.claude/sai/policies/local.md', 'local text')),
    toolResult('r-n-ps', stamp(22), 'n-ps', fetched('C:/Users/u/.claude/sai/policies/ps.md', 'ps text')),
    toolResult('r-n-piped', stamp(23), 'n-piped', '12:Warming declaration\n M file.js'),
    toolResult('r-n-semi', stamp(24), 'n-semi', `${fetched('/home/u/.claude/sai/policies/semi.md', 'semi text')}\n M file.js`),
    toolResult('r-n-and', stamp(25), 'n-and', `${fetched('/home/u/.claude/sai/policies/and.md', 'and text')}\nok`),
    toolResult('r-f-one', stamp(2), 'f-one', fetched('/home/u/.claude/sai/policies/remember.md', 'remember text')),
    toolResult('r-f-win', stamp(3), 'f-win', fetched('C:\\Users\\u\\.claude\\sai\\commands\\x.md', 'x text')),
    toolResult('r-f-multi', stamp(4), 'f-multi', 'subpath: sai/a.md\npath: /home/u/.claude/sai/a.md\nroot: global\n\nsubpath: sai/b.md\nerror: File not found: sai/b.md\n'),
    toolResult('r-f-big', stamp(5), 'f-big', 'path: /home/u/.claude/sai/big.md\nroot: global\ntoo-large: the file has 90000 characters; read the path above with Read.\n'),
    toolResult('r-f-fail', stamp(6), 'f-fail', 'Exit code 1\nerror: File not found: sai/missing.md', { is_error: true }),
    toolResult('r-f-bare', stamp(7), 'f-bare', 'something else entirely'),
    toolResult('r-ls', stamp(8), 'ls-fetch', 'ls: cannot access .claude/skills/fetch/fetch.js'),
    toolResult('r-t-1', stamp(9), 't-1', TIMEOUT_TEXT, { toolUseResult: { interrupted: false, timedOutAfterMs: 1000, backgroundTaskId: 'b1' } }),
    toolResult('r-t-2', stamp(10), 't-2', TIMEOUT_TEXT, { is_error: true, toolUseResult: { timedOutAfterMs: 1000 } }),
    toolResult('r-win-read', stamp(11), 'win-read', '1\twin', { toolUseResult: { type: 'text', file: { filePath: 'C:\\repo\\sai\\policies\\win.md', content: 'win text' } } }),
    line({ type: 'attachment', uuid: 'a-win', timestamp: stamp(12), attachment: { type: 'file', filename: 'C:\\repo\\.claude\\commands\\a.md', content: { type: 'text', file: { filePath: 'C:\\repo\\.claude\\commands\\a.md', content: 'attached' } } } }),
    assistant('a-2', stamp(13), [toolUse('tu-skill', 'Skill', { skill: 'safe' })]),
    line({ type: 'user', uuid: 'm-skill', timestamp: stamp(14), isMeta: true, sourceToolUseID: 'tu-skill', message: { role: 'user', content: [{ type: 'text', text: 'Base directory for this skill: C:\\Users\\u\\.claude\\skills\\safe\n\n# Safe' }] } }),
    assistant('a-3', stamp(30), 'done', 'end_turn'),
  ]);
  try {
    const [execution] = run(config, ['index', SESSION, '--paths', PROJECT]).payload.executions;
    assert.deepEqual(execution.loaded_instructions.map(l => [l.path, l.source, l.text_available]), [
      ['/home/u/.claude/sai/policies/remember.md', 'fetch', true],
      ['C:/Users/u/.claude/sai/commands/x.md', 'fetch', true],
      ['C:/repo/sai/policies/win.md', 'Read', true],
      ['C:/repo/.claude/commands/a.md', 'attachment', true],
      ['C:/Users/u/.claude/skills/safe/SKILL.md', 'Skill', true],
      ['/repo/.claude/sai/policies/local.md', 'fetch', true],
      ['C:/Users/u/.claude/sai/policies/ps.md', 'fetch', true],
      ['/home/u/.claude/sai/policies/semi.md', 'fetch', true],
      ['/home/u/.claude/sai/policies/and.md', 'fetch', true],
    ]);
    assert.deepEqual(execution.tool_errors.map(e => [e.record, e.tool_use_id, e.class]), [
      ['r-f-multi', 'f-multi', 'error'],
      ['r-f-fail', 'f-fail', 'error'],
      ['r-f-bare', 'f-bare', 'error'],
      ['r-t-1', 't-1', 'timeout'],
      ['r-t-2', 't-2', 'timeout'],
    ]);
    assert.equal(execution.tool_errors.filter(e => e.tool_use_id === 't-2').length, 1, 'a timeout the harness also flags counts once');
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

const ocRow = (session, seq, type, clock, data) => ({ id: `msg_${session}_${String(seq).padStart(2, '0')}`, session, seq, type, time: at(clock), data: JSON.stringify(data) });
const TIMEOUT_NOTICE = '(no output)\n\n<bash_metadata>\nbash tool terminated command after exceeding timeout 120000 ms. If this command is expected to take longer and is not waiting for interactive input, retry with a larger timeout value in milliseconds.\n</bash_metadata>';
const shellCall = (id, name, command, text, status = 'completed') => tool(id, name, status === 'error'
  ? { status, input: { command }, error: { type: 'tool.execution', message: text } }
  : { status, input: { command }, content: [{ type: 'text', text }] });

opencodeTest('opencode: backslash loads and single-subpath fetch calls are counted, and shell timeouts are tool errors', () => {
  const config = makeConfig();
  try {
    makeOpencodeDb(config, {
      sessions: [[OC.root, null, 'build', PROJECT, '12:59:00.000']],
      rows: [
        ocRow(OC.root, 1, 'user', '13:00:10.000', { time: { created: at('13:00:10.000') }, text: envelope('status') }),
        ocRow(OC.root, 2, 'synthetic', '13:00:11.000', { time: { created: at('13:00:11.000') }, text: 'Called the Read tool with the following input: {}\n\n<path>C:\\repo\\sai\\commands\\status\\body.md</path>\n<type>file</type>\n<content>\n1: body\n</content>' }),
        ocRow(OC.root, 3, 'assistant', '13:00:12.000', { time: doneTime('13:00:12.000'), agent: 'build', content: [
          reading('win-read', 'C:\\repo\\sai\\policies\\win.md', 'win text'),
          reading('win-dir', 'C:\\repo\\sai\\commands\\', 'a directory listing'),
          tool('win-skill', 'skill', { status: 'completed', input: { id: 'safe' }, content: [{ type: 'text', text: 'Base directory for this skill: C:\\Users\\u\\.config\\opencode\\skills\\safe' }] }),
          shellCall('f-one', 'bash', 'node "/home/u/.config/opencode/skills/fetch/fetch.js" --harness opencode sai/policies/remember.md', fetched('/home/u/.config/opencode/sai/policies/remember.md', 'remember text')),
          shellCall('f-win', 'shell', 'node "C:\\Users\\u\\.config\\opencode\\skills\\fetch\\fetch.js" --harness opencode sai/commands/x.md', fetched('C:\\Users\\u\\.config\\opencode\\sai\\commands\\x.md', 'x text')),
          shellCall('f-multi', 'bash', 'node ".opencode/skills/fetch/fetch.js" --harness opencode sai/a.md sai/b.md', 'subpath: sai/a.md\npath: /p/sai/a.md\nroot: project\n\nsubpath: sai/b.md\nerror: File not found: sai/b.md\n'),
          shellCall('f-big', 'bash', 'node ".opencode/skills/fetch/fetch.js" --harness opencode sai/big.md', 'path: /p/sai/big.md\nroot: project\ntoo-large: the file has 90000 characters; read the path above with Read.\n'),
          shellCall('f-bare', 'bash', 'node ".opencode/skills/fetch/fetch.js" --harness opencode sai/odd.md', 'Error: something unexpected'),
          shellCall('ls-fetch', 'bash', 'ls .opencode/skills/fetch/fetch.js', 'ls: cannot access .opencode/skills/fetch/fetch.js'),
          shellCall('t-1', 'bash', 'sleep 999', TIMEOUT_NOTICE),
          shellCall('t-2', 'shell', 'sleep 998', TIMEOUT_NOTICE, 'error'),
          ...Object.entries(MENTIONS).map(([key, command]) => shellCall(`m-${key}`, 'bash', command, MENTION_OUTPUT)),
          shellCall('n-local', 'bash', RUNS_LOCAL, fetched('/repo/.claude/sai/policies/local.md', 'local text')),
          shellCall('n-ps', 'shell', RUNS_POWERSHELL, fetched('C:/Users/u/.claude/sai/policies/ps.md', 'ps text')),
          shellCall('n-piped', 'bash', PIPED, '12:Warming declaration\n M file.js'),
          shellCall('n-semi', 'bash', THEN_SEMICOLON, `${fetched('/home/u/.claude/sai/policies/semi.md', 'semi text')}\n M file.js`),
          shellCall('n-and', 'shell', THEN_AND, `${fetched('/home/u/.claude/sai/policies/and.md', 'and text')}\nok`),
        ] }),
      ],
    });
    const [execution] = run(config, ['index', 'sai-status', '--paths', PROJECT]).payload.executions.filter(e => e.harness === 'opencode');
    assert.deepEqual(execution.loaded_instructions.map(l => [l.path, l.source, l.text_available]), [
      ['C:/repo/sai/commands/status/body.md', 'synthetic-read', true],
      ['C:/repo/sai/policies/win.md', 'Read', true],
      ['C:/Users/u/.config/opencode/skills/safe/SKILL.md', 'Skill', true],
      ['/home/u/.config/opencode/sai/policies/remember.md', 'fetch', true],
      ['C:/Users/u/.config/opencode/sai/commands/x.md', 'fetch', true],
      ['/repo/.claude/sai/policies/local.md', 'fetch', true],
      ['C:/Users/u/.claude/sai/policies/ps.md', 'fetch', true],
      ['/home/u/.claude/sai/policies/semi.md', 'fetch', true],
      ['/home/u/.claude/sai/policies/and.md', 'fetch', true],
    ]);
    assert.equal(execution.non_instruction_reads, 0, 'a backslash directory read is not a load');
    assert.deepEqual(execution.tool_errors.map(e => [e.tool_use_id, e.tool, e.class]), [
      ['f-multi', 'bash', 'error'],
      ['f-bare', 'bash', 'error'],
      ['t-1', 'bash', 'timeout'],
      ['t-2', 'shell', 'timeout'],
    ]);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

opencodeTest('opencode: a shell call counts as a tool error by its stored exit code, not by printed text', () => {
  const config = makeConfig();
  try {
    const exited = (id, exit, text) => tool(id, 'shell', { status: 'completed', input: { command: `run ${id}` }, content: [{ type: 'text', text }], metadata: { exit, status: 'completed', truncated: false } });
    makeOpencodeDb(config, {
      sessions: [[OC.root, null, 'build', PROJECT, '12:59:00.000']],
      rows: [
        ocRow(OC.root, 1, 'user', '13:00:10.000', { time: { created: at('13:00:10.000') }, text: envelope('status') }),
        ocRow(OC.root, 2, 'assistant', '13:00:12.000', { time: doneTime('13:00:12.000'), agent: 'build', content: [
          exited('x-fail', 1, 'out\n\nExit code: 1'),
          tool('x-two', 'bash', { status: 'completed', input: { command: 'exit 2' }, content: [], metadata: { exit: 2 } }),
          exited('x-ok', 0, 'printed text\nExit code: 1'),
          tool('x-bare', 'shell', { status: 'completed', input: { command: 'run x-bare' }, content: [{ type: 'text', text: 'plain output\n\nExit code: 1' }] }),
          exited('x-timeout', 124, TIMEOUT_NOTICE),
        ] }),
      ],
    });
    const [execution] = run(config, ['index', 'sai-status', '--paths', PROJECT]).payload.executions.filter(e => e.harness === 'opencode');
    assert.deepEqual(execution.tool_errors.map(e => [e.tool_use_id, e.class]), [
      ['x-fail', 'error'],
      ['x-two', 'error'],
      ['x-timeout', 'timeout'],
    ], 'printed exit codes alone are ignored and a timeout takes precedence over a nonzero exit');
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

opencodeTest('opencode: an explicit ses_ target is found whatever directory it recorded unless --paths excludes it', () => {
  const config = makeConfig();
  try {
    makeOpencodeDb(config);
    // The tool runs from the temp directory, which is neither project.
    const elsewhere = run(config, ['index', OC.other]).payload;
    assert.deepEqual(elsewhere.executions.map(e => [e.harness, e.project, e.session]), [['opencode', OTHER_PROJECT, OC.other]]);
    assert.deepEqual(elsewhere.projects.map(p => [p.harness, p.project, p.status, p.sessions_read]), [['opencode', OTHER_PROJECT, 'analyzed', 1]]);
    const child = run(config, ['index', OC.grand]).payload;
    assert.deepEqual(child.executions.map(e => [e.project, e.session]), [[PROJECT, OC.root]]);
    assert.match(child.notes[0], /child session of ses_root0001/);
    const excluded = run(config, ['index', OC.other, '--paths', PROJECT]).payload;
    assert.deepEqual(excluded.executions, []);
    assert.match(excluded.notes[0], /No opencode session ses_other001 was found under the supplied --paths.*--paths excluded it/);
    const included = run(config, ['index', OC.other, '--paths', `${PROJECT},${OTHER_PROJECT}`]).payload;
    assert.deepEqual(included.executions.map(e => e.session), [OC.other]);
    const absent = run(config, ['index', 'ses_nothere']).payload;
    assert.deepEqual(absent.executions, []);
    assert.match(absent.notes[0], /No opencode session ses_nothere was found in the opencode database/);
    assert.doesNotMatch(absent.notes[0], /--paths/);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------------------
// cost measurement: usage, tool calls, pipeline segments, dispatch, worktrees, pairing
// ---------------------------------------------------------------------------

const { claudeTokens, opencodeTokens, claudeUsage, opencodeUsage } = require('../skills/universal/sai-context-cache-ttl-benchmark/adapters.js');
const { cost, index, changeNameFromArgs, expandProjects } = require('../sai/tools/retrospective.js');

const GIT = spawnSync('git', ['--version']).status === 0;
const gitTest = (name, fn) => test(name, { skip: !GIT && 'git is not available' }, fn);
const gitOpencodeTest = (name, fn) => test(name, { skip: (!GIT && 'git is not available') || (!DatabaseSync && 'node:sqlite is not available in this runtime') }, fn);

function git(cwd, ...args) {
  const result = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout;
}

// A repository with one linked worktree, a worktree that was removed again, and a
// sibling directory sharing the name prefix that is its own repository.
function makeRepos() {
  const base = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'sai-cost-'));
  const main = path.join(base, 'demo');
  const linked = path.join(base, 'demo.wt1'), removed = path.join(base, 'demo.gone'), sibling = path.join(base, 'demo.mobile');
  fs.mkdirSync(main);
  if (!GIT) return { base, main, linked, removed, sibling };
  git(main, 'init', '-q');
  git(main, 'commit', '-q', '--allow-empty', '-m', 'init');
  git(main, 'worktree', 'add', '-q', '-b', 'wt1', linked);
  git(main, 'worktree', 'add', '-q', '-b', 'gone', removed);
  git(main, 'worktree', 'remove', '--force', removed);
  fs.mkdirSync(sibling);
  git(sibling, 'init', '-q');
  return { base, main, linked, removed, sibling };
}

const CS = { design: '1a000000-0000-4000-8000-000000000001', implement: '1a000000-0000-4000-8000-000000000002', build: '1a000000-0000-4000-8000-000000000003', blank: '1a000000-0000-4000-8000-000000000004', lonely: '1a000000-0000-4000-8000-000000000005', pathName: '1a000000-0000-4000-8000-000000000006', plan: '1a000000-0000-4000-8000-000000000007', sibling: '1a000000-0000-4000-8000-000000000008', gone: '1a000000-0000-4000-8000-000000000009' };

function usage(input, output, read, write5m, write1h) {
  return { input_tokens: input, output_tokens: output, cache_read_input_tokens: read, cache_creation_input_tokens: write5m + write1h, cache_creation: { ephemeral_5m_input_tokens: write5m, ephemeral_1h_input_tokens: write1h } };
}

// One transcript line of an assistant response; `usageValue` null leaves the usage out.
function turnLine(session, agent, uuid, time, messageId, usageValue, content, stop = 'tool_use') {
  return JSON.stringify({ sessionId: session, ...(agent ? { agentId: agent, isSidechain: true } : {}), type: 'assistant', uuid, timestamp: time, message: { id: messageId, role: 'assistant', model: 'claude-test', stop_reason: stop, content, ...(usageValue ? { usage: usageValue } : {}) } });
}

function userLine(session, agent, uuid, time, text) {
  return JSON.stringify({ sessionId: session, ...(agent ? { agentId: agent, isSidechain: true } : {}), type: 'user', uuid, timestamp: time, message: { role: 'user', content: text } });
}

function invocationLine(session, uuid, time, name, args = '') {
  return JSON.stringify({ sessionId: session, type: 'user', uuid, timestamp: time, message: { role: 'user', content: `<command-message>${name}</command-message>\n<command-name>/${name}</command-name>${args ? `\n<command-args>${args}</command-args>` : ''}` } });
}

function writeSession(folder, session, lines, agents = []) {
  fs.mkdirSync(path.join(folder, session, 'subagents'), { recursive: true });
  fs.writeFileSync(path.join(folder, `${session}.jsonl`), `${lines.join('\n')}\n`);
  for (const { id, meta, lines: agentLines } of agents) {
    fs.writeFileSync(path.join(folder, session, 'subagents', `agent-${id}.meta.json`), JSON.stringify(meta));
    if (agentLines) fs.writeFileSync(path.join(folder, session, 'subagents', `agent-${id}.jsonl`), `${agentLines.join('\n')}\n`);
  }
}

const agentTool = (id, type) => ({ type: 'tool_use', id, name: 'Agent', input: { subagent_type: type } });
const AG = { designWorker: 'a1000000000000001', nested: 'a1000000000000002', aux: 'a1000000000000003', red: 'a1000000000000004', green: 'a1000000000000005', review: 'a1000000000000006', reviewHelper: 'a1000000000000007', red2: 'a1000000000000008' };

function makeCostClaude(config, repos) {
  const projects = path.join(config, 'projects');
  const folder = project => projectFolder(projects, project);
  const mainFolder = folder(repos.main);
  const meta = (type, toolUseId, extra = {}) => ({ agentType: type, toolUseId, spawnDepth: 1, finished: true, ...extra });

  // A design run: a request written as two lines (the later one carries the final output), a worker that wrote
  // to the change, a helper the worker dispatched, a helper without a transcript, and a request without usage.
  const S = CS.design;
  writeSession(mainFolder, S, [
    invocationLine(S, 'd-inv', '2026-02-01T10:00:00.000Z', 'sai-2-design', 'plan-change --fast-track'),
    turnLine(S, null, 'd-1a', '2026-02-01T10:00:01.000Z', 'm-1', usage(100, 10, 1000, 200, 300), [{ type: 'text', text: 'dispatching' }]),
    turnLine(S, null, 'd-1b', '2026-02-01T10:00:01.500Z', 'm-1', usage(100, 25, 1000, 200, 300), [agentTool('tu-worker', 'sai-2-design-worker')]),
    turnLine(S, null, 'd-2', '2026-02-01T10:00:20.000Z', 'm-2', usage(50, 5, 2000, 0, 100), [agentTool('tu-aux', 'budget-explorer'), { type: 'tool_use', id: 'tu-read', name: 'Read', input: { file_path: '/x' } }]),
    turnLine(S, null, 'd-3', '2026-02-01T10:00:40.000Z', 'm-3', null, [{ type: 'text', text: 'done' }], 'end_turn'),
  ], [
    { id: AG.designWorker, meta: meta('sai-2-design-worker', 'tu-worker', { description: 'design' }), lines: [
      userLine(S, AG.designWorker, 'w-0', '2026-02-01T10:00:02.000Z', 'task'),
      turnLine(S, AG.designWorker, 'w-1', '2026-02-01T10:00:03.000Z', 'wm-1', usage(10, 20, 300, 40, 0), [agentTool('tu-nested', 'budget-explorer'), { type: 'tool_use', id: 'tu-write', name: 'Write', input: { file_path: 'openspec/changes/plan-change/design.md', content: 'x' } }]),
      turnLine(S, AG.designWorker, 'w-2', '2026-02-01T10:00:10.000Z', 'wm-2', usage(5, 6, 700, 0, 8), [{ type: 'text', text: 'done' }], 'end_turn'),
    ] },
    { id: AG.nested, meta: meta('budget-explorer', 'tu-nested', { parentAgentId: AG.designWorker, spawnDepth: 2 }), lines: [
      turnLine(S, AG.nested, 'n-1', '2026-02-01T10:00:05.000Z', 'nm-1', usage(1, 2, 3, 4, 0), [{ type: 'tool_use', id: 'tu-grep', name: 'Grep', input: {} }, { type: 'tool_use', id: 'tu-glob', name: 'Glob', input: {} }]),
    ] },
    { id: AG.aux, meta: meta('budget-explorer', 'tu-aux') },
  ]);

  // Implementation runs of the same change: a rerun stays a separate run; the GREEN worker has no usage data.
  const I = CS.implement;
  writeSession(mainFolder, I, [
    invocationLine(I, 'i-inv', '2026-02-02T10:00:00.000Z', 'sai-3-implement', 'plan-change'),
    turnLine(I, null, 'i-1', '2026-02-02T10:00:01.000Z', 'im-1', usage(7, 7, 70, 7, 0), [agentTool('tu-red', 'sai-3-red-worker'), agentTool('tu-green', 'sai-3-green-worker')], 'end_turn'),
  ], [
    { id: AG.red, meta: meta('sai-3-red-worker', 'tu-red'), lines: [turnLine(I, AG.red, 'r-1', '2026-02-02T10:00:02.000Z', 'rm-1', usage(11, 12, 130, 14, 0), [{ type: 'tool_use', id: 'tu-r1', name: 'Bash', input: {} }])] },
    { id: AG.green, meta: meta('sai-3-green-worker', 'tu-green'), lines: [turnLine(I, AG.green, 'g-1', '2026-02-02T10:00:03.000Z', 'gm-1', {}, [{ type: 'tool_use', id: 'tu-g1', name: 'Bash', input: {} }])] },
  ]);

  // /sai-build: its review worker and the helper that worker dispatched stay outside the three segments.
  const B = CS.build;
  writeSession(mainFolder, B, [
    invocationLine(B, 'b-inv', '2026-02-03T10:00:00.000Z', 'sai-build', 'plan-change'),
    turnLine(B, null, 'b-1', '2026-02-03T10:00:01.000Z', 'bm-1', usage(3, 3, 30, 3, 0), [agentTool('tu-red2', 'sai-3-red-worker'), agentTool('tu-review', 'sai-4-review-worker')], 'end_turn'),
  ], [
    { id: AG.red2, meta: meta('sai-3-red-worker', 'tu-red2'), lines: [turnLine(B, AG.red2, 'r2-1', '2026-02-03T10:00:02.000Z', 'r2m-1', usage(1, 1, 1, 1, 0), [])] },
    { id: AG.review, meta: meta('sai-4-review-worker', 'tu-review'), lines: [turnLine(B, AG.review, 'v-1', '2026-02-03T10:00:03.000Z', 'vm-1', usage(2, 2, 2, 2, 0), [agentTool('tu-helper', 'budget-explorer')])] },
    { id: AG.reviewHelper, meta: meta('budget-explorer', 'tu-helper', { parentAgentId: AG.review, spawnDepth: 2 }), lines: [turnLine(B, AG.reviewHelper, 'vh-1', '2026-02-03T10:00:04.000Z', 'vhm-1', usage(4, 4, 4, 4, 0), [])] },
  ]);

  // A planning run whose change name cannot be determined, and a planning run with no implementation.
  writeSession(mainFolder, CS.blank, [invocationLine(CS.blank, 'k-inv', '2026-02-04T10:00:00.000Z', 'sai-1-spec'), turnLine(CS.blank, null, 'k-1', '2026-02-04T10:00:01.000Z', 'km-1', usage(1, 1, 1, 1, 0), [], 'end_turn')]);
  writeSession(mainFolder, CS.lonely, [invocationLine(CS.lonely, 'l-inv', '2026-02-05T10:00:00.000Z', 'sai-2-design', 'lonely-change'), turnLine(CS.lonely, null, 'l-1', '2026-02-05T10:00:01.000Z', 'lm-1', usage(1, 1, 1, 1, 0), [], 'end_turn')]);
  // A planning run named by its Ready to Propose block.
  writeSession(mainFolder, CS.plan, [invocationLine(CS.plan, 'p-inv', '2026-02-06T10:00:00.000Z', 'sai-plan', '## Ready to Propose\n\n**Change name**: path-change\n**What**: x'), turnLine(CS.plan, null, 'p-1', '2026-02-06T10:00:01.000Z', 'pm-1', usage(1, 1, 1, 1, 0), [], 'end_turn')]);

  // An implementation run without arguments in a linked worktree: its change is the one it wrote to.
  const W = CS.pathName;
  writeSession(folder(repos.linked), W, [
    invocationLine(W, 'w-inv', '2026-02-07T10:00:00.000Z', 'sai-3-implement'),
    turnLine(W, null, 'x-1', '2026-02-07T10:00:01.000Z', 'xm-1', usage(2, 2, 2, 2, 0), [{ type: 'tool_use', id: 'tu-edit', name: 'Edit', input: { file_path: 'C:\\repo\\openspec\\changes\\path-change\\tasks.md', old_string: 'a', new_string: 'b' } }], 'end_turn'),
  ]);

  // Sessions of a sibling repository and of a removed worktree stay out of the project.
  writeSession(folder(repos.sibling), CS.sibling, [invocationLine(CS.sibling, 's-inv', '2026-02-08T10:00:00.000Z', 'sai-1-spec', 'sibling-change'), turnLine(CS.sibling, null, 's-1', '2026-02-08T10:00:01.000Z', 'sm-1', usage(1, 1, 1, 1, 0), [], 'end_turn')]);
  writeSession(folder(repos.removed), CS.gone, [invocationLine(CS.gone, 'g-inv', '2026-02-09T10:00:00.000Z', 'sai-1-spec', 'gone-change'), turnLine(CS.gone, null, 'q-1', '2026-02-09T10:00:01.000Z', 'qm-1', usage(1, 1, 1, 1, 0), [], 'end_turn')]);
}

function costConfig() {
  const repos = makeRepos();
  const config = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'sai-cost-cfg-'));
  makeCostClaude(config, repos);
  const cleanup = () => { fs.rmSync(config, { recursive: true, force: true }); fs.rmSync(repos.base, { recursive: true, force: true }); };
  return { repos, config, env: envFor(config), cleanup };
}

const realSqlite = () => require('node:sqlite');
const unavailableSqlite = () => { throw new Error('No such built-in module: node:sqlite'); };
const agentOf = (execution, id) => [...execution.principal_workers, ...execution.auxiliary_agents].find(agent => agent.agent_id === id);

test('token readers: a missing usage reads as unavailable, never zero, and the cache readers still throw', () => {
  assert.deepEqual(claudeTokens({ type: 'assistant', message: { usage: usage(1, 2, 3, 4, 5) } }), { input: 1, output: 2, cache_read: 3, cache_write_5m: 4, cache_write_1h: 5, cache_write_unsplit: null });
  assert.equal(claudeTokens({ type: 'assistant', message: { usage: {} } }), 'unavailable');
  assert.equal(claudeTokens({ type: 'assistant', message: {} }), 'unavailable');
  assert.equal(claudeTokens({ type: 'assistant', message: { usage: { input_tokens: 1, output_tokens: 2, cache_read_input_tokens: 0, cache_creation_input_tokens: 9 } } }).cache_write_unsplit, 9);
  assert.deepEqual(opencodeTokens({ tokens: { input: 1, output: 2, reasoning: 3, cache: { read: 4, write: 5 } }, cost: 0.5 }), { input: 1, output: 2, reasoning: 3, cache_read: 4, cache_write: 5, cost: 0.5 });
  assert.equal(opencodeTokens({ time: {} }), 'unavailable');
  assert.throws(() => opencodeUsage({ type: 'assistant', time: { completed: 1 } }), /unavailable/);
  assert.throws(() => claudeUsage({ type: 'assistant', message: { model: 'x', usage: {} } }), /unavailable/);
});

test('changeNameFromArgs reads a name, a quoted name, or a block, and skips option values', () => {
  assert.equal(changeNameFromArgs('plan-change --fast-track'), 'plan-change');
  assert.equal(changeNameFromArgs('"quoted-change --supervised"'), 'quoted-change');
  assert.equal(changeNameFromArgs('--supervised\n## Ready to Propose\n\n**Change name**: block-change\n'), 'block-change');
  assert.equal(changeNameFromArgs(''), null);
  assert.equal(changeNameFromArgs('--fast-track'), null);
  assert.equal(changeNameFromArgs('Not A Name'), null);
});

test('cost: Claude Code agents carry usage, tool calls, pipeline segment, and the agent that dispatched them', () => {
  const { repos, env, cleanup } = costConfig();
  try {
    const { executions } = index(['sai-2-design', '--paths', repos.main], env, unavailableSqlite);
    assert.equal(executions.length, 2, 'the design run and the lonely design run');
    const design = executions.find(execution => execution.change_name === 'plan-change');
    // E1: the request without usage is counted apart; the two lines of one request count once, with the final output.
    assert.deepEqual(design.coordinator, { pipeline_segment: 'design', usage: { requests: 3, requests_without_usage: 1, input: 150, output: 30, cache_read: 3000, cache_write_5m: 200, cache_write_1h: 400 }, tool_calls: 3, wakes: 0, wake_usage: { requests: 0 } });
    const worker = agentOf(design, AG.designWorker);
    assert.equal(worker.pipeline_segment, 'design');
    assert.equal(worker.parent_agent_id, null);
    assert.deepEqual(worker.usage, { requests: 2, input: 15, output: 26, cache_read: 1000, cache_write_5m: 40, cache_write_1h: 8 });
    assert.equal(worker.tool_calls, 2);
    // E2: a helper the worker dispatched is a separate agent linked to it, and its figures are not the worker's.
    const nested = agentOf(design, AG.nested);
    assert.equal(nested.parent_agent_id, AG.designWorker);
    assert.equal(nested.spawn_depth, 2);
    assert.equal(nested.pipeline_segment, null);
    assert.deepEqual(nested.usage, { requests: 1, input: 1, output: 2, cache_read: 3, cache_write_5m: 4, cache_write_1h: 0 });
    assert.equal(nested.tool_calls, 2);
    assert.ok(design.auxiliary_agents.some(agent => agent.agent_id === AG.nested));
    // E1: a helper without a transcript reports unavailable usage, not zero, and stays in the index.
    const aux = agentOf(design, AG.aux);
    assert.equal(aux.usage, 'unavailable');
    assert.equal(aux.tool_calls, null);
    assert.equal(aux.parent_agent_id, null);
  } finally { cleanup(); }
});

test('cost: an agent with no usable request is unavailable and its run stays in the index', () => {
  const { repos, env, cleanup } = costConfig();
  try {
    const [implement] = index(['sai-3-implement', '--paths', repos.main], env, unavailableSqlite).executions;
    assert.equal(agentOf(implement, AG.green).usage, 'unavailable');
    assert.equal(agentOf(implement, AG.green).tool_calls, 1);
    assert.equal(agentOf(implement, AG.red).pipeline_segment, 'implement');
    assert.equal(agentOf(implement, AG.green).pipeline_segment, 'implement');
    assert.deepEqual(agentOf(implement, AG.red).usage, { requests: 1, input: 11, output: 12, cache_read: 130, cache_write_5m: 14, cache_write_1h: 0 });
  } finally { cleanup(); }
});

gitTest('cost: a project is measured with the worktrees git reports, never a sibling directory or a removed worktree', () => {
  const { repos, env, cleanup } = costConfig();
  try {
    const notes = [];
    assert.deepEqual(expandProjects([repos.main], true, notes).map(member => [member.path, member.group]), [[repos.main, repos.main], [repos.linked, repos.main]]);
    assert.deepEqual(expandProjects([repos.main], false, notes).map(member => member.path), [repos.main]);
    const report = cost(['--paths', repos.main, '--with-worktrees'], env, unavailableSqlite);
    assert.deepEqual(report.projects.map(project => project.project), [repos.main, repos.linked]);
    assert.ok(report.runs.every(run => run.project_group === repos.main));
    assert.ok(!report.runs.some(run => /sibling-change|gone-change/.test(run.change ?? '')), 'sibling and removed worktree sessions stay out');
    assert.equal(report.runs.length, 7);
    assert.equal(cost(['--paths', repos.main], env, unavailableSqlite).runs.length, 6, 'without the option the linked worktree stays out');
    const missing = expandProjects([path.join(repos.base, 'not-a-repo')], true, notes);
    assert.equal(missing.length, 1);
    assert.match(notes[0], /git could not list the worktrees/);
  } finally { cleanup(); }
});

gitTest('cost: planning and implementation runs pair by change name; unknown names and lone runs are unpaired', () => {
  const { repos, env, cleanup } = costConfig();
  try {
    const report = cost(['--paths', repos.main, '--with-worktrees'], env, unavailableSqlite);
    const byName = Object.fromEntries(report.changes.map(change => [change.change, change]));
    const runOf = number => report.runs[number - 1];
    // E3: the rerun and the /sai-build run are separate implementation runs under the same change.
    assert.equal(byName['plan-change'].status, 'paired');
    assert.deepEqual(byName['plan-change'].planning_runs.map(n => runOf(n).command), ['sai-2-design']);
    assert.deepEqual(byName['plan-change'].implementation_runs.map(n => runOf(n).command), ['sai-3-implement', 'sai-build']);
    // The block names one change and the worktree run is named by the change its coordinator wrote to.
    assert.equal(byName['path-change'].status, 'paired');
    assert.deepEqual(byName['path-change'].planning_runs.map(n => runOf(n).command), ['sai-plan']);
    assert.equal(runOf(byName['path-change'].implementation_runs[0]).project_group, repos.main);
    assert.deepEqual([byName['lonely-change'].status, byName['lonely-change'].side], ['unpaired', 'planning-only']);
    assert.deepEqual(report.unnamed_runs.map(entry => [runOf(entry.run).command, entry.status]), [['sai-1-spec', 'unpaired']]);
    assert.equal(report.changes.length, 3);
  } finally { cleanup(); }
});

gitTest('cost: segments split the pipeline workers; any other worker and what it dispatches stay outside them', () => {
  const { repos, env, cleanup } = costConfig();
  try {
    const report = cost(['--paths', repos.main], env, unavailableSqlite);
    const rows = report.rows.filter(row => row.harness === 'claude');
    const row = (segment, role, type) => rows.find(candidate => candidate.segment === segment && candidate.role === role && candidate.agent_type === type);
    assert.deepEqual([row('design', 'worker', 'sai-2-design-worker').input, row('design', 'worker', 'sai-2-design-worker').tool_calls], [15, 2]);
    // The helper of the design worker and the helper the design coordinator launched are reported by type under
    // the design segment, apart from the worker; the one without a transcript adds no figures.
    assert.equal(row('design', 'dispatched', 'budget-explorer').input, 1);
    assert.equal(row('design', 'dispatched', 'budget-explorer').agents, 2);
    assert.equal(row('design', 'dispatched', 'budget-explorer').unavailable_agents, 1);
    assert.equal(row('implement', 'worker', 'sai-3-red-worker').runs, 2);
    assert.equal(row('implement', 'worker', 'sai-3-green-worker').unavailable_agents, 1);
    assert.equal(row('implement', 'worker', 'sai-3-green-worker').input, undefined, 'unavailable usage adds no zero');
    // E7: the review worker keeps its type and the helper it dispatched follows it out of every segment.
    assert.equal(row('other', 'worker', 'sai-4-review-worker').input, 2);
    assert.equal(row('other', 'dispatched', 'budget-explorer').input, 4);
    assert.ok(!rows.some(candidate => candidate.segment !== 'other' && candidate.agent_type === 'sai-4-review-worker'));
    assert.equal(row('other', 'coordinator', 'sai-build').input, 3);
    assert.equal(row('design', 'coordinator', 'sai-2-design').input, 151);
  } finally { cleanup(); }
});

// opencode fixtures: a design run with a worker, a helper below it, and a helper that never produced a message.
const OCC = { design: 'ses_cost_design', designWorker: 'ses_cost_dworker', nested: 'ses_cost_nested', aux: 'ses_cost_aux', implement: 'ses_cost_impl', red: 'ses_cost_red', wt: 'ses_cost_wt' };

function makeCostOpencode(config, repos) {
  const directory = path.join(config, 'data', 'opencode');
  fs.mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(path.join(directory, 'opencode.db'));
  db.exec(`CREATE TABLE session_v2 (${SESSION_COLUMNS}); CREATE TABLE session_message (${MESSAGE_COLUMNS});`);
  const insertSession = db.prepare('INSERT INTO session_v2 (id, parent_id, agent, title, directory, time_created) VALUES (?, ?, ?, ?, ?, ?)');
  const insertMessage = db.prepare('INSERT INTO session_message (id, session_id, type, seq, time_created, data) VALUES (?, ?, ?, ?, ?, ?)');
  // opencode keeps the separators of the platform that created the session.
  const forward = repos.main.replace(/\\/g, '/'), backward = repos.linked.replace(/\//g, '\\');
  for (const [id, parent, agent, dir, clock] of [
    [OCC.design, null, 'build', forward, '09:00:00.000'], [OCC.designWorker, OCC.design, 'sai-2-design-worker', forward, '09:00:10.000'], [OCC.nested, OCC.designWorker, 'explore', forward, '09:00:20.000'], [OCC.aux, OCC.design, 'explore', forward, '09:00:30.000'],
    [OCC.implement, null, 'build', forward, '10:00:00.000'], [OCC.red, OCC.implement, 'sai-3-red-worker', forward, '10:00:10.000'],
    [OCC.wt, null, 'build', backward, '11:00:00.000'],
  ]) insertSession.run(id, parent, agent, `title ${id}`, dir, at(clock));
  let seq = 0;
  const message = (session, type, clock, data) => insertMessage.run(`msg_${session}_${String(++seq).padStart(3, '0')}`, session, type, seq, at(clock), JSON.stringify(data));
  const assistant = (session, clock, tokens, spent, content) => message(session, 'assistant', clock, { time: doneTime(clock), agent: 'build', ...(tokens ? { tokens } : {}), ...(spent !== null ? { cost: spent } : {}), content });
  message(OCC.design, 'user', '09:00:01.000', { time: { created: at('09:00:01.000') }, text: envelope('design', 'oc-change') });
  assistant(OCC.design, '09:00:02.000', { input: 100, output: 10, reasoning: 4, cache: { read: 1000, write: 50 } }, 0.25, [tool('c1', 'subagent', { status: 'completed', input: {}, content: [] }), tool('c2', 'read', { status: 'completed', input: { path: '/x' }, content: [] })]);
  assistant(OCC.design, '09:00:03.000', { input: 20, output: 2, reasoning: 0, cache: { read: 200, write: 0 } }, 0.5, [{ type: 'text', text: 'done' }]);
  message(OCC.designWorker, 'user', '09:00:11.000', { time: { created: at('09:00:11.000') }, text: 'Worker contract' });
  assistant(OCC.designWorker, '09:00:12.000', { input: 30, output: 3, reasoning: 1, cache: { read: 300, write: 10 } }, 0.5, [tool('w1', 'write', { status: 'completed', input: { path: '/repo/openspec/changes/oc-change/design.md' }, content: [] }), tool('w2', 'subagent', { status: 'completed', input: {}, content: [] })]);
  assistant(OCC.designWorker, '09:00:13.000', null, null, [{ type: 'text', text: 'interrupted before usage' }]);
  message(OCC.nested, 'user', '09:00:21.000', { time: { created: at('09:00:21.000') }, text: 'research' });
  assistant(OCC.nested, '09:00:22.000', { input: 4, output: 1, reasoning: 0, cache: { read: 0, write: 0 } }, 0, [tool('n1', 'grep', { status: 'completed', input: {}, content: [] })]);
  message(OCC.aux, 'user', '09:00:31.000', { time: { created: at('09:00:31.000') }, text: 'research' });
  message(OCC.implement, 'user', '10:00:01.000', { time: { created: at('10:00:01.000') }, text: envelope('implement', 'oc-change') });
  assistant(OCC.implement, '10:00:02.000', { input: 9, output: 9, reasoning: 0, cache: { read: 90, write: 9 } }, 0.125, []);
  message(OCC.red, 'user', '10:00:11.000', { time: { created: at('10:00:11.000') }, text: 'Worker contract' });
  assistant(OCC.red, '10:00:12.000', { input: 5, output: 5, reasoning: 0, cache: { read: 50, write: 5 } }, 0.25, [tool('r1', 'shell', { status: 'completed', input: { command: 'x' }, content: [] })]);
  message(OCC.wt, 'user', '11:00:01.000', { time: { created: at('11:00:01.000') }, text: envelope('implement') });
  assistant(OCC.wt, '11:00:02.000', { input: 1, output: 1, reasoning: 0, cache: { read: 1, write: 1 } }, 0, [tool('x1', 'edit', { status: 'completed', input: { path: '/repo/openspec/changes/wt-change/tasks.md' }, content: [] })]);
  db.close();
}

opencodeTest('cost: opencode agents carry usage and cost from the session messages, tool calls, and their dispatcher', () => {
  const { repos, config, env, cleanup } = costConfig();
  try {
    makeCostOpencode(config, repos);
    const { executions } = index(['sai-design', '--paths', repos.main], env, realSqlite);
    const design = executions.find(execution => execution.harness === 'opencode');
    assert.equal(design.project, repos.main, 'the project is the supplied path, whatever separators opencode stored');
    assert.deepEqual(design.coordinator, { pipeline_segment: null, usage: { requests: 2, input: 120, output: 12, reasoning: 4, cache_read: 1200, cache_write: 50, cost: 0.75 }, tool_calls: 2, wakes: 0, wake_usage: { requests: 0 } });
    const worker = agentOf(design, OCC.designWorker);
    assert.equal(worker.pipeline_segment, 'design');
    assert.equal(worker.parent_agent_id, null);
    // E1: the message the run was interrupted on has no usage; it is counted, never read as zero.
    assert.deepEqual(worker.usage, { requests: 2, requests_without_usage: 1, input: 30, output: 3, reasoning: 1, cache_read: 300, cache_write: 10, cost: 0.5 });
    assert.equal(worker.tool_calls, 2);
    // E2: the helper below the worker is its own agent, linked to it; the one with no messages is unavailable.
    const nested = agentOf(design, OCC.nested);
    assert.equal(nested.parent_agent_id, OCC.designWorker);
    assert.equal(nested.spawn_depth, 2);
    assert.deepEqual(nested.usage, { requests: 1, input: 4, output: 1, reasoning: 0, cache_read: 0, cache_write: 0, cost: 0 });
    assert.equal(agentOf(design, OCC.aux).usage, 'unavailable');
    assert.equal(agentOf(design, OCC.aux).parent_agent_id, null);
    assert.equal(design.change_name, 'oc-change');
  } finally { cleanup(); }
});

gitOpencodeTest('cost: opencode runs pair by change name and group the worktrees git reports', () => {
  const { repos, config, env, cleanup } = costConfig();
  try {
    makeCostOpencode(config, repos);
    const report = cost(['--paths', repos.main, '--with-worktrees'], env, realSqlite);
    const opencodeRuns = report.runs.filter(run => run.harness === 'opencode');
    assert.deepEqual(opencodeRuns.map(run => [run.command, run.change]), [['sai-design', 'oc-change'], ['sai-implement', null]]);
    assert.ok(opencodeRuns.every(run => run.project_group === repos.main), 'the worktree session joins its project');
    assert.equal(report.changes.find(candidate => candidate.change === 'oc-change').status, 'unpaired');
    assert.equal(report.changes.find(candidate => candidate.change === 'wt-change'), undefined, 'the worktree implementation run of an unknown command is not a run');
    const red = opencodeRuns[1].agents.find(agent => agent.agent_type === 'sai-3-red-worker');
    assert.deepEqual([red.segment, red.role, red.usage.cache_write, red.usage.cost, red.tool_calls], ['implement', 'worker', 5, 0.25, 1]);
    assert.ok(report.projects.some(project => project.harness === 'opencode' && project.project === repos.linked && project.sessions_read === 1));
    assert.ok(report.rows.some(row => row.harness === 'opencode' && row.cache_write !== undefined && row.cache_write_5m === undefined), 'opencode reports one cache-write figure');
    assert.ok(report.rows.filter(row => row.harness === 'claude').every(row => row.cost === undefined), 'Claude Code records no cost');
  } finally { cleanup(); }
});

gitTest('cost --format markdown: an aliased project shows its alias and numbered changes, nothing else of it', () => {
  const { repos, env, cleanup } = costConfig();
  try {
    const text = cost(['--paths', repos.main, '--with-worktrees', '--alias', `${repos.main}=Project B`, '--format', 'markdown'], env, unavailableSqlite);
    assert.equal(typeof text, 'string');
    assert.match(text, /^# Planning and implementation cost baseline \(\d{4}-\d{2}-\d{2}\)/);
    assert.match(text, /## Project B/);
    assert.match(text, /\| change 1 \| paired \|/);
    for (const hidden of ['plan-change', 'path-change', 'lonely-change', 'demo', path.basename(repos.base), repos.main, CS.design]) assert.ok(!text.includes(hidden), `the report leaks ${hidden}`);
    // Claude Code separates the cache writes; the design worker row carries the 5-minute and 1-hour columns.
    assert.match(text, /Cache write 5m \| Cache write 1h/);
    assert.match(text, /\| design \| worker \| sai-2-design-worker \| 1 \| 1 \| 15 \| 26 \| 1,000 \| 40 \| 8 \| 2 \|/);
    const named = cost(['--paths', repos.main, '--format', 'markdown'], env, unavailableSqlite);
    assert.match(named, /## demo/);
    assert.match(named, /`plan-change`/);
  } finally { cleanup(); }
});

// ---------------------------------------------------------------------------
// cache-warming wakes: counted per agent, costed per request, a subset of the usage
// ---------------------------------------------------------------------------

const WAKE_PROJECT = rooted('work', 'wake.project');
const WK = { design: '2b000000-0000-4000-8000-000000000001', implement: '2b000000-0000-4000-8000-000000000002' };
const WA = { worker: 'a2000000000000001', explorer: 'a2000000000000002', ghost: 'a2000000000000003', plain: 'a2000000000000004' };
const WAIT = 'node "/home/u/.claude/skills/sai-cache-warmer/wait.js"';

// A shell call that launched a command in the background, and the result Claude Code returned for it.
const shellUse = (id, command, description) => ({ type: 'tool_use', id, name: 'Bash', input: { command, description, run_in_background: true } });
function backgroundResult(session, agent, uuid, time, toolUseId, taskId) {
  return JSON.stringify({ sessionId: session, ...(agent ? { agentId: agent, isSidechain: true } : {}), type: 'user', uuid, timestamp: time, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: toolUseId, content: `Command running in background with ID: ${taskId}. Output is being written to: /tmp/${taskId}.output.`, is_error: false }] }, toolUseResult: { stdout: '', stderr: '', backgroundTaskId: taskId } });
}
// The record Claude Code writes when a background task completes: a user record that is not a tool result.
// The main session's record is an ordinary user record; a subagent's is marked `isMeta` and starts with a notice.
function completion(session, agent, uuid, time, taskId, summary = 'Background command "keep warm" completed (exit code 0)') {
  const notice = agent ? '[SYSTEM NOTIFICATION - NOT USER INPUT]\nThis is an automated background-task event, NOT a message from the user.\n\n' : '';
  return JSON.stringify({ sessionId: session, ...(agent ? { agentId: agent, isSidechain: true, isMeta: true } : {}), type: 'user', uuid, timestamp: time, origin: { kind: 'task-notification', producer: 'session-task' }, message: { role: 'user', content: `${notice}<task-notification>\n<task-id>${taskId}</task-id>\n<tool-use-id>toolu_x</tool-use-id>\n<status>completed</status>\n<summary>${summary}</summary>\n</task-notification>` } });
}
const ok = (session, agent, uuid, time, id, input) => turnLine(session, agent, uuid, time, id, usage(input, 1, input * 10, 0, 0), [{ type: 'text', text: 'ok' }], 'end_turn');

// A /sai-2-design run on Claude Code. The main session arms a wait described as anything but cache-warm, and
// it wakes twice: the first wake re-arms, the second ends with `finished`. The `ok` that answers `dispose` and
// the turn another task opens are not wakes. The design worker wakes once; its `sleep` is not a wait.
function makeWakeClaude(config) {
  const folder = projectFolder(path.join(config, 'projects'), WAKE_PROJECT);
  const S = WK.design;
  writeSession(folder, S, [
    invocationLine(S, 'wd-inv', '2026-03-01T10:00:00.000Z', 'sai-2-design', 'wake-change'),
    turnLine(S, null, 'wd-1', '2026-03-01T10:00:01.000Z', 'wm-1', usage(10, 1, 100, 0, 0), [agentTool('tu-worker', 'sai-2-design-worker'), agentTool('tu-ghost', 'budget-explorer'), shellUse('tu-arm', `${WAIT} warm --chain abc`, 'keep the conversation warm')]),
    backgroundResult(S, null, 'wd-2', '2026-03-01T10:00:01.500Z', 'tu-arm', 'bg111'),
    ok(S, null, 'wd-3', '2026-03-01T10:00:02.000Z', 'wm-2', 20),
    // First wake: the re-arm and the `ok` reply are its requests.
    completion(S, null, 'wd-4', '2026-03-01T10:04:00.000Z', 'bg111'),
    turnLine(S, null, 'wd-5', '2026-03-01T10:04:01.000Z', 'wm-3', usage(5, 1, 300, 0, 0), [shellUse('tu-rearm', `${WAIT} warm --state tok`, 'cache-warm')]),
    backgroundResult(S, null, 'wd-6', '2026-03-01T10:04:02.000Z', 'tu-rearm', 'bg222'),
    ok(S, null, 'wd-7', '2026-03-01T10:04:03.000Z', 'wm-4', 6),
    // Second wake: the wait returned `finished`, so there is no re-arm.
    completion(S, null, 'wd-8', '2026-03-01T10:08:00.000Z', 'bg222', 'Background command "cache-warm" completed (exit code 0)'),
    ok(S, null, 'wd-9', '2026-03-01T10:08:01.000Z', 'wm-5', 7),
    // An `ok` that answers a `dispose` message is not a wake.
    userLine(S, null, 'wd-10', '2026-03-01T10:09:00.000Z', 'dispose'),
    ok(S, null, 'wd-11', '2026-03-01T10:09:01.000Z', 'wm-6', 8),
    // Nor is the `ok` that closes a turn another task completion opened.
    completion(S, null, 'wd-12', '2026-03-01T10:10:00.000Z', 'other999', 'Agent "explorer" finished'),
    ok(S, null, 'wd-13', '2026-03-01T10:10:01.000Z', 'wm-7', 9),
  ], [
    { id: WA.worker, meta: { agentType: 'sai-2-design-worker', toolUseId: 'tu-worker', spawnDepth: 1, finished: true }, lines: [
      userLine(S, WA.worker, 'ww-0', '2026-03-01T10:00:03.000Z', 'task'),
      turnLine(S, WA.worker, 'ww-1', '2026-03-01T10:00:04.000Z', 'wwm-1', usage(2, 1, 20, 0, 0), [shellUse('tw-arm', `${WAIT} warm --chain wxyz`, 'keep warm'), shellUse('tw-sleep', 'sleep 5', 'cache-warm')]),
      backgroundResult(S, WA.worker, 'ww-2', '2026-03-01T10:00:04.500Z', 'tw-arm', 'wbg1'),
      backgroundResult(S, WA.worker, 'ww-3', '2026-03-01T10:00:04.600Z', 'tw-sleep', 'sleep1'),
      completion(S, WA.worker, 'ww-4', '2026-03-01T10:00:09.000Z', 'sleep1', 'Background command "cache-warm" completed (exit code 0)'),
      ok(S, WA.worker, 'ww-5', '2026-03-01T10:00:10.000Z', 'wwm-2', 3),
      // Two wakes in a row: the first re-arms, the second ends the window. Each wake keeps only its own turn.
      completion(S, WA.worker, 'ww-6', '2026-03-01T10:05:00.000Z', 'wbg1'),
      turnLine(S, WA.worker, 'ww-7', '2026-03-01T10:05:01.000Z', 'wwm-3', usage(4, 1, 40, 0, 0), [shellUse('tw-rearm', `${WAIT} warm --state tok`, 'keep warm')]),
      backgroundResult(S, WA.worker, 'ww-8', '2026-03-01T10:05:02.000Z', 'tw-rearm', 'wbg2'),
      ok(S, WA.worker, 'ww-9', '2026-03-01T10:05:03.000Z', 'wwm-4', 5),
      completion(S, WA.worker, 'ww-10', '2026-03-01T10:09:00.000Z', 'wbg2'),
      ok(S, WA.worker, 'ww-11', '2026-03-01T10:09:01.000Z', 'wwm-5', 6),
    ] },
    // A helper that never armed a wait has zero wakes; a helper without a transcript has no wake figure.
    { id: WA.explorer, meta: { agentType: 'budget-explorer', toolUseId: 'tu-x', parentAgentId: WA.worker, spawnDepth: 2, finished: true }, lines: [ok(S, WA.explorer, 'we-1', '2026-03-01T10:00:06.000Z', 'wem-1', 1)] },
    { id: WA.ghost, meta: { agentType: 'budget-explorer', toolUseId: 'tu-ghost', spawnDepth: 1, finished: true } },
  ]);
  // E18: a run whose agents never armed a wait.
  const I = WK.implement;
  writeSession(folder, I, [
    invocationLine(I, 'wi-inv', '2026-03-02T10:00:00.000Z', 'sai-3-implement', 'wake-change'),
    turnLine(I, null, 'wi-1', '2026-03-02T10:00:01.000Z', 'wim-1', usage(7, 7, 70, 7, 0), [agentTool('tu-red', 'sai-3-red-worker')], 'end_turn'),
  ], [
    { id: WA.plain, meta: { agentType: 'sai-3-red-worker', toolUseId: 'tu-red', spawnDepth: 1, finished: true }, lines: [turnLine(I, WA.plain, 'wp-1', '2026-03-02T10:00:02.000Z', 'wpm-1', usage(1, 1, 10, 1, 0), [])] },
  ]);
}

function wakeConfig() {
  const config = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'sai-wake-cfg-'));
  makeWakeClaude(config);
  return { config, env: envFor(config), cleanup: () => fs.rmSync(config, { recursive: true, force: true }) };
}

test('wakes: Claude Code counts the turns a completed wait opens, whatever the task description, and costs their requests (E20, E21, E22, E23, E24)', () => {
  const { env, cleanup } = wakeConfig();
  try {
    const { executions } = index(['sai-2-design', '--paths', WAKE_PROJECT], env, unavailableSqlite);
    assert.equal(executions.length, 1);
    const [design] = executions;
    // E24: the main session counts under the coordinator. Two wakes: the one that re-arms and the one that finished (E22).
    // Their three requests (the re-arm, and two `ok` replies) are a subset of the seven the coordinator made (E23).
    assert.equal(design.coordinator.wakes, 2);
    assert.deepEqual(design.coordinator.wake_usage, { requests: 3, input: 18, output: 3, cache_read: 430, cache_write_5m: 0, cache_write_1h: 0 });
    assert.equal(design.coordinator.usage.requests, 7);
    assert.equal(design.coordinator.usage.input, 65, 'the wake requests stay inside the existing totals');
    // E21: the `ok` after `dispose` and the one after another task's completion are in the totals but never wakes.
    const worker = agentOf(design, WA.worker);
    assert.equal(worker.wakes, 2, 'a `sleep` described as cache-warm is not a wait');
    assert.deepEqual(worker.wake_usage, { requests: 3, input: 15, output: 3, cache_read: 150, cache_write_5m: 0, cache_write_1h: 0 });
    // E18: a helper that armed nothing has zero wakes; a helper whose transcript is missing has no figure at all.
    assert.deepEqual([agentOf(design, WA.explorer).wakes, agentOf(design, WA.explorer).wake_usage], [0, { requests: 0 }]);
    assert.deepEqual([agentOf(design, WA.ghost).wakes, agentOf(design, WA.ghost).wake_usage], [null, 'unavailable']);
  } finally { cleanup(); }
});

test('wakes: an `ok` reply alone never identifies a wake, and an unknown task id opens none', () => {
  const config = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'sai-wake-cfg-'));
  try {
    const S = WK.design;
    writeSession(projectFolder(path.join(config, 'projects'), WAKE_PROJECT), S, [
      invocationLine(S, 'n-inv', '2026-03-01T10:00:00.000Z', 'sai-2-design', 'wake-change'),
      turnLine(S, null, 'n-1', '2026-03-01T10:00:01.000Z', 'nm-1', usage(1, 1, 10, 0, 0), [shellUse('tu-arm', `${WAIT} begin --agent x`, 'cache-warm')]),
      backgroundResult(S, null, 'n-2', '2026-03-01T10:00:02.000Z', 'tu-arm', 'bgbegin'),
      completion(S, null, 'n-3', '2026-03-01T10:01:00.000Z', 'bgbegin'),
      ok(S, null, 'n-4', '2026-03-01T10:01:01.000Z', 'nm-2', 2),
      completion(S, null, 'n-5', '2026-03-01T10:02:00.000Z', 'neverlaunched'),
      ok(S, null, 'n-6', '2026-03-01T10:02:01.000Z', 'nm-3', 3),
    ]);
    const [design] = index(['sai-2-design', '--paths', WAKE_PROJECT], envFor(config), unavailableSqlite).executions;
    assert.equal(design.coordinator.wakes, 0, 'a begin call is not a wait, and a notification of no wait task is not a wake');
    assert.equal(design.coordinator.usage.requests, 3);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

test('wakes: the cost report carries wakes per agent, per segment row, and per run, as a subset of its totals (E13, E18, E19)', () => {
  const { env, cleanup } = wakeConfig();
  try {
    const report = cost(['--paths', WAKE_PROJECT], env, unavailableSqlite);
    const [design, implement] = report.runs;
    const coordinator = design.agents.find(agent => agent.role === 'coordinator');
    assert.deepEqual([coordinator.wakes, coordinator.wake_usage.requests], [2, 3]);
    const worker = design.agents.find(agent => agent.agent_id === WA.worker);
    assert.deepEqual([worker.wakes, worker.wake_usage.requests], [2, 3]);
    // Per run: the wakes of every agent that was read; the helper without a transcript is counted apart, never as zero.
    assert.deepEqual([design.totals.wakes, design.totals.wake_requests, design.totals.wake_tokens, design.totals.unavailable_wake_agents], [4, 6, 18 + 3 + 430 + 15 + 3 + 150, 1]);
    assert.ok(design.totals.tokens > design.totals.wake_tokens, 'the wake figures are a subset of the run totals');
    // E18: nothing armed a wait, so every agent reports zero wakes.
    assert.deepEqual(implement.agents.map(agent => agent.wakes), [0, 0]);
    assert.deepEqual([implement.totals.wakes, implement.totals.wake_requests, implement.totals.wake_tokens, implement.totals.unavailable_wake_agents], [0, 0, 0, 0]);
    const row = report.rows.find(candidate => candidate.agent_type === 'sai-2-design-worker');
    assert.deepEqual([row.wakes, row.wake_usage.requests], [2, 3]);
    // The ordinary rows keep their meaning: wake requests are inside them.
    assert.equal(report.rows.find(candidate => candidate.role === 'coordinator' && candidate.agent_type === 'sai-2-design').requests, 7);
    // E19: a row whose agents were never read has no wake figure, which is not zero.
    const ghostRow = report.rows.find(candidate => candidate.agent_type === 'budget-explorer' && candidate.unavailable_agents === 1);
    assert.equal(ghostRow.wakes, 0, 'the row also holds the explorer that was read and armed nothing');
    assert.equal(ghostRow.unavailable_wake_agents, 1);
    const text = cost(['--paths', WAKE_PROJECT, '--format', 'markdown'], env, unavailableSqlite);
    assert.match(text, /^Baseline format 2\./m);
    assert.match(text, /Tool calls \| Wakes \| Wake requests \| Wake tokens \|/);
    assert.match(text, /\| design \| worker \| sai-2-design-worker \| 1 \| 1 \| 20 \| 5 \| 200 \| 0 \| 0 \| 3 \| 2 \| 3 \| 168 \|/);
    assert.match(text, /Cache-warming wakes per run/);
    assert.match(text, /\| 1 \| `sai-2-design` \| 4\* \| 6 \| 619 \|/);
    assert.match(text, /\| 2 \| `sai-3-implement` \| 0 \| 0 \| 0 \|/);
  } finally { cleanup(); }
});

// opencode: the same run, recorded as `synthetic` shell messages. The shell state is never read.
const WOC = { root: 'ses_wake_root', worker: 'ses_wake_worker', helper: 'ses_wake_helper' };

function makeWakeOpencode(config) {
  const directory = path.join(config, 'data', 'opencode');
  fs.mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(path.join(directory, 'opencode.db'));
  db.exec(`CREATE TABLE session_v2 (${SESSION_COLUMNS}); CREATE TABLE session_message (${MESSAGE_COLUMNS});`);
  const insertSession = db.prepare('INSERT INTO session_v2 (id, parent_id, agent, title, directory, time_created) VALUES (?, ?, ?, ?, ?, ?)');
  for (const [id, parent, agent, clock] of [[WOC.root, null, 'build', '09:00:00.000'], [WOC.worker, WOC.root, 'sai-2-design-worker', '09:00:10.000'], [WOC.helper, WOC.worker, 'explore', '09:00:20.000']]) insertSession.run(id, parent, agent, `title ${id}`, WAKE_PROJECT.replace(/\\/g, '/'), at(clock));
  const insertMessage = db.prepare('INSERT INTO session_message (id, session_id, type, seq, time_created, data) VALUES (?, ?, ?, ?, ?, ?)');
  let seq = 0;
  const message = (session, type, clock, data) => insertMessage.run(`msg_${session}_${String(++seq).padStart(3, '0')}`, session, type, seq, at(clock), JSON.stringify(data));
  const answer = (session, clock, tokens, content = [{ type: 'text', text: 'ok' }]) => message(session, 'assistant', clock, { time: doneTime(clock), agent: 'build', tokens: { input: tokens, output: 1, reasoning: 0, cache: { read: tokens * 10, write: 0 } }, cost: tokens / 100, content });
  const shell = (session, clock, command, description, state = 'completed') => message(session, 'synthetic', clock, { metadata: { source: 'shell', shellID: 'sh_1', jobID: 'sh_1', state }, time: { created: at(clock) }, text: `<shell id="sh_1" state="${state}" command="${command}">\n{"status":"continue"}\n</shell>`, description });
  const idle = (session, clock) => message(session, 'idle', clock, { time: { created: at(clock) }, outcome: 'succeeded' });
  const WAIT_OC = 'node /home/u/.config/opencode/skills/sai-cache-warmer/wait.js';

  message(WOC.root, 'user', '09:00:01.000', { time: { created: at('09:00:01.000') }, text: envelope('design', 'wake-oc') });
  answer(WOC.root, '09:00:02.000', 10, [tool('arm', 'shell', { status: 'completed', input: { command: `${WAIT_OC} warm --chain abc`, background: true }, content: [] })]);
  idle(WOC.root, '09:00:03.000');
  // First wake: the re-arm and the `ok` reply, then the turn ends.
  shell(WOC.root, '09:04:00.000', `${WAIT_OC} warm --chain abc`, 'a description that is not cache-warm');
  answer(WOC.root, '09:04:01.000', 5, [tool('rearm', 'shell', { status: 'completed', input: { command: `${WAIT_OC} warm --state tok`, background: true }, content: [] })]);
  answer(WOC.root, '09:04:02.000', 6);
  idle(WOC.root, '09:04:03.000');
  // Second wake: the wait returned `finished`; it still counts.
  shell(WOC.root, '09:08:00.000', `${WAIT_OC} warm --state tok`, 'cache-warm', 'error');
  answer(WOC.root, '09:08:01.000', 7);
  idle(WOC.root, '09:08:02.000');
  // The `ok` that answers `dispose`, and the one after a shell that is not a wait, are not wakes.
  message(WOC.root, 'user', '09:09:00.000', { time: { created: at('09:09:00.000') }, text: 'dispose' });
  answer(WOC.root, '09:09:01.000', 8);
  shell(WOC.root, '09:10:00.000', 'sleep 240', 'cache-warm');
  answer(WOC.root, '09:10:01.000', 9);
  message(WOC.worker, 'user', '09:00:11.000', { time: { created: at('09:00:11.000') }, text: 'Worker contract' });
  answer(WOC.worker, '09:00:12.000', 2);
  shell(WOC.worker, '09:05:00.000', `${WAIT_OC} warm --chain wxyz`, 'keep warm');
  answer(WOC.worker, '09:05:01.000', 3);
  message(WOC.helper, 'user', '09:00:21.000', { time: { created: at('09:00:21.000') }, text: 'research' });
  answer(WOC.helper, '09:00:22.000', 1);
  db.close();
}

opencodeTest('wakes: opencode counts the turns a completed wait opens from the shell messages, whatever the description or state (E20, E21, E22, E23, E24)', () => {
  const { config, env, cleanup } = wakeConfig();
  try {
    makeWakeOpencode(config);
    const { executions } = index(['sai-design', '--paths', WAKE_PROJECT], env, realSqlite);
    const design = executions.find(execution => execution.harness === 'opencode');
    assert.equal(design.coordinator.wakes, 2);
    assert.deepEqual(design.coordinator.wake_usage, { requests: 3, input: 18, output: 3, reasoning: 0, cache_read: 180, cache_write: 0, cost: 0.18 });
    assert.equal(design.coordinator.usage.requests, 6, 'the wake requests stay inside the existing totals');
    assert.equal(agentOf(design, WOC.worker).wakes, 1);
    assert.deepEqual(agentOf(design, WOC.worker).wake_usage, { requests: 1, input: 3, output: 1, reasoning: 0, cache_read: 30, cache_write: 0, cost: 0.03 });
    // E18: the helper armed nothing.
    assert.deepEqual([agentOf(design, WOC.helper).wakes, agentOf(design, WOC.helper).wake_usage], [0, { requests: 0 }]);
    const report = cost(['--paths', WAKE_PROJECT], env, realSqlite);
    const run = report.runs.find(candidate => candidate.harness === 'opencode');
    assert.deepEqual([run.totals.wakes, run.totals.wake_requests], [3, 4]);
    assert.ok(report.rows.some(row => row.harness === 'opencode' && row.wake_usage?.cost !== undefined), 'opencode wake cost is reported where the harness records it');
  } finally { cleanup(); }
});

opencodeTest('wakes: a harness that cannot be read reports its wakes as not analyzed, apart from zero (E19)', () => {
  const { config, env, cleanup } = wakeConfig();
  try {
    makeWakeOpencode(config);
    const unread = cost(['--paths', WAKE_PROJECT], env, unavailableSqlite);
    assert.deepEqual(unread.harnesses.map(entry => [entry.harness, entry.status]), [['claude', 'analyzed'], ['opencode', 'not-analyzed']]);
    assert.ok(unread.runs.every(run => run.harness === 'claude'), 'no opencode run carries a wake figure, not even zero');
    const text = cost(['--paths', WAKE_PROJECT, '--format', 'markdown'], env, unavailableSqlite);
    assert.match(text, /opencode: not analyzed/);
  } finally { cleanup(); }
});

test('cost: usage errors name their code and exit 2', () => {
  for (const [args, code] of [[['cost', 'sai-status'], 'USAGE'], [['cost', '--format', 'html'], 'USAGE'], [['cost', '--alias', 'no-equals'], 'USAGE'], [['cost', '--bogus', '1'], 'USAGE']]) {
    const result = spawnSync(process.execPath, [TOOL, ...args], { cwd: os.tmpdir(), encoding: 'utf8' });
    assert.equal(result.status, 2, args.join(' '));
    assert.equal(JSON.parse(result.stdout).error.code, code);
  }
});

// ---------------------------------------------------------------------------
// opencode-routed workers of a Claude Code run: their usage is read from opencode.db by sessionID (E12)
// ---------------------------------------------------------------------------

const ROUTED_SESSION = '1b000000-0000-4000-8000-000000000001';
const RT = { red: 'ses_routedred1', green: 'ses_routedgrn1' };
const routedCommand = (kind, tail) => `node "/home/u/.claude/sai/tools/opencode-dispatch.js" ${kind} ${tail}`;
const dispatchResult = (sessionID) => JSON.stringify({ status: 'ok', sessionID, text: 'ready', tokens: { input: 1, output: 1, reasoning: 0, cache_read: 0, cache_write: 0 }, cost: 0, exit_code: 0, error: null });

// A /sai-3-implement run on Claude Code that started a RED worker through opencode-dispatch.js (the result is in the
// result of its call), continued it, and started a GREEN worker whose result never reaches the transcript.
function makeRoutedClaude(config, { withSession = true, helper = false } = {}) {
  const S = ROUTED_SESSION;
  const folder = projectFolder(path.join(config, 'projects'), PROJECT);
  writeSession(folder, S, [
    invocationLine(S, 'rt-inv', '2026-03-01T10:00:00.000Z', 'sai-3-implement', 'routed-change'),
    turnLine(S, null, 'rt-1', '2026-03-01T10:00:01.000Z', 'rtm-1', usage(5, 5, 50, 5, 0), [{ type: 'tool_use', id: 'tu-red', name: 'Bash', input: { command: routedCommand('start', `--agent sai-3-red-worker --input-file /tmp/m/red.txt --cwd ${PROJECT}`) } }]),
    toolResult('rt-r1', '2026-03-01T10:00:20.000Z', 'tu-red', dispatchResult(RT.red)),
    turnLine(S, null, 'rt-2', '2026-03-01T10:00:21.000Z', 'rtm-2', usage(5, 5, 50, 5, 0), [
      { type: 'tool_use', id: 'tu-red2', name: 'Bash', input: { command: routedCommand('continue', `--session ${RT.red} --agent sai-3-red-worker --input-file /tmp/m/red2.txt --cwd ${PROJECT}`) } },
      { type: 'tool_use', id: 'tu-green', name: 'Bash', input: { command: routedCommand('start', `--agent sai-3-green-worker --input-file /tmp/m/green.txt --cwd ${PROJECT}`) } },
    ]),
    toolResult('rt-r2', '2026-03-01T10:00:40.000Z', 'tu-red2', dispatchResult(RT.red)),
    toolResult('rt-r3', '2026-03-01T10:00:41.000Z', 'tu-green', 'opencode run was killed'),
    turnLine(S, null, 'rt-3', '2026-03-01T10:00:50.000Z', 'rtm-3', usage(5, 5, 50, 5, 0), [{ type: 'text', text: 'done' }], 'end_turn'),
  ]);
  if (!withSession) return null;
  const row = (id, session, seq, clock, data) => ({ id, session, seq, type: 'assistant', time: at(clock), data: JSON.stringify(data) });
  const message = (clock, tokens, cost, content = []) => ({ time: { created: at(clock), completed: at(clock) + 1 }, agent: 'sai-3-red-worker', model: { id: 'model-a' }, tokens, cost, content });
  return makeOpencodeDb(config, {
    sessions: [[RT.red, null, 'sai-3-red-worker', PROJECT, '10:00:05.000'], ...(helper ? [['ses_routedhelp1', RT.red, 'budget-explorer', PROJECT, '10:00:07.000']] : [])],
    rows: [
      ...(helper ? [row('msg_help_1', 'ses_routedhelp1', 3, '10:00:08.000', message('10:00:08.000', { input: 5, output: 1, reasoning: 0, cache: { read: 50, write: 0 } }, 0))] : []),
      row('msg_red_1', RT.red, 1, '10:00:06.000', message('10:00:06.000', { input: 30, output: 3, reasoning: 1, cache: { read: 300, write: 10 } }, 0, [tool('t1', 'bash', { status: 'completed', input: {}, content: [] })])),
      row('msg_red_2', RT.red, 2, '10:00:30.000', message('10:00:30.000', { input: 31, output: 4, reasoning: 0, cache: { read: 0, write: 0 } }, 0)),
    ],
  });
}

opencodeTest('cost: an opencode-routed worker of a Claude Code run carries the usage of its opencode session, a continue adding no second agent (E12)', () => {
  const config = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'sai-routed-'));
  try {
    makeRoutedClaude(config);
    const { executions, unread } = index(['sai-3-implement', '--paths', PROJECT], envFor(config), realSqlite);
    const run = executions.find(execution => execution.harness === 'claude');
    const red = agentOf(run, RT.red);
    assert.equal(red.agent_type, 'sai-3-red-worker');
    assert.equal(red.parent_agent_id, null);
    assert.equal(red.pipeline_segment, 'implement');
    assert.ok(run.principal_workers.includes(red));
    // No currency cost: the provider recorded 0, which is no price.
    assert.deepEqual(red.usage, { requests: 2, input: 61, output: 7, reasoning: 1, cache_read: 300, cache_write: 10 });
    assert.equal(red.tool_calls, 1);
    assert.equal(run.principal_workers.filter(agent => agent.agent_type === 'sai-3-red-worker').length, 1);
    // The coordinator's own usage stays its own.
    assert.equal(run.coordinator.usage.requests, 3);
    // E12: the GREEN worker's sessionID is nowhere in the transcript, so its usage is unavailable, never zero, and unread.
    const green = run.principal_workers.find(agent => agent.agent_type === 'sai-3-green-worker');
    assert.equal(green.usage, 'unavailable');
    assert.equal(green.tool_calls, null);
    assert.deepEqual(unread.filter(entry => entry.kind === 'opencode-routed-worker').map(entry => [entry.agent, entry.opencode_session, entry.reason]), [['sai-3-green-worker', null, 'its sessionID is not in the transcript']]);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

opencodeTest('cost: a helper that an opencode-routed worker starts is an agent under that worker, in its segment (E11)', () => {
  const config = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'sai-routed-'));
  try {
    makeRoutedClaude(config, { helper: true });
    const { executions } = index(['sai-3-implement', '--paths', PROJECT], envFor(config), realSqlite);
    const run = executions.find(execution => execution.harness === 'claude');
    const helper = agentOf(run, 'ses_routedhelp1');
    assert.ok(helper, 'the helper of the routed worker is counted');
    assert.equal(helper.agent_type, 'budget-explorer');
    assert.equal(helper.parent_agent_id, RT.red);
    assert.deepEqual(helper.usage, { requests: 1, input: 5, output: 1, reasoning: 0, cache_read: 50, cache_write: 0 });
    assert.ok(run.auxiliary_agents.includes(helper));
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});

test('cost: an opencode-routed worker whose database cannot be read is unavailable with the reader\'s reason (E12)', () => {
  const config = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'sai-routed-'));
  try {
    makeRoutedClaude(config, { withSession: false });
    const { executions, unread } = index(['sai-3-implement', '--paths', PROJECT], envFor(config), unavailableSqlite);
    const red = agentOf(executions[0], RT.red);
    assert.equal(red.usage, 'unavailable');
    assert.match(unread.find(entry => entry.opencode_session === RT.red).reason, /node:sqlite is not available/);
  } finally { fs.rmSync(config, { recursive: true, force: true }); }
});
