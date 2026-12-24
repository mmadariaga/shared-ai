'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const TOOL = path.join(__dirname, '..', 'sai', 'tools', 'context-size.js');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'context-size-'));
after(() => fs.rmSync(scratch, { recursive: true, force: true }));

const config = path.join(scratch, 'config');
const project = path.join(scratch, 'project');
const folder = path.join(config, 'projects', project.replace(/[^A-Za-z0-9]/g, '-'));
const SESSION = '0a9ba8ff-8ee6-4471-a778-020d15593a75';
const AGENT = 'a0123456789abcdef';

const request = (n, usage, model = 'claude-model') => ({
  type: 'assistant', uuid: `u${n}`, timestamp: `2026-01-01T00:00:0${n}.000Z`,
  message: { id: `m${n}`, model, usage: { output_tokens: 5, ...usage }, content: [] },
});
const write = (file, rows) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, rows.map(row => (typeof row === 'string' ? row : JSON.stringify(row))).join('\n'));
};
write(path.join(folder, `${SESSION}.jsonl`), [request(1, { input_tokens: 1, cache_read_input_tokens: 2, cache_creation_input_tokens: 3 })]);
write(path.join(folder, SESSION, 'subagents', `agent-${AGENT}.jsonl`), [
  request(1, { input_tokens: 9000, cache_read_input_tokens: 9000, cache_creation_input_tokens: 9000 }),
  request(2, { input_tokens: 10, cache_read_input_tokens: 200, cache_creation_input_tokens: 3000 }),
  request(3, { input_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }, '<synthetic>'),
]);
write(path.join(folder, SESSION, 'subagents', 'agent-broken.jsonl'), ['{not json', request(1, { input_tokens: 1 })]);
write(path.join(folder, SESSION, 'subagents', 'agent-empty.jsonl'), [{ type: 'user', uuid: 'u1', timestamp: '2026-01-01T00:00:01.000Z', message: { content: 'hi' } }]);

function call(args, env = {}) {
  const result = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: config, ...env } });
  return { status: result.status, stderr: result.stderr, payload: JSON.parse(result.stdout) };
}

test('a subagent id gives input, cache read, and cache creation of its last real request', () => {
  for (const cwd of [project, project + path.sep]) {
    const { status, payload } = call(['--id', AGENT, '--cwd', cwd]);
    assert.equal(status, 0);
    assert.deepEqual(payload, { status: 'ok', id: AGENT, source: 'claude', tokens: 3210 });
  }
});

test('a session id is measured from its own transcript', () => {
  assert.equal(call(['--id', SESSION, '--cwd', project]).payload.tokens, 6);
});

test('an id that cannot be measured exits 1 with a JSON error and no figure', () => {
  for (const id of ['unknown', 'broken', 'empty']) {
    const { status, stderr, payload } = call(['--id', id, '--cwd', project]);
    assert.equal(status, 1, id);
    assert.equal(stderr, '', id);
    assert.equal(payload.status, 'error');
    assert.equal(payload.source, 'claude');
    assert.ok(!('tokens' in payload), id);
  }
});

test('a missing id is a usage error', () => {
  assert.equal(call([]).status, 2);
});

test('an ses_ id is asked of opencode whatever harness runs the tool, and fails without it', () => {
  const env = Object.fromEntries(Object.keys(process.env).filter(name => name.toLowerCase() === 'path').map(name => [name, scratch]));
  const { status, payload } = call(['--id', 'ses_0123', '--cwd', project], env);
  assert.equal(status, 1);
  assert.equal(payload.source, 'opencode');
  assert.ok(!('tokens' in payload));
});

test('an ses_ id returns data.estimatedTotal of opencode api', { skip: process.platform === 'win32' && 'the launcher runs only an .exe on Windows' }, () => {
  const bin = path.join(scratch, 'bin');
  fs.mkdirSync(bin);
  const args = path.join(scratch, 'args');
  fs.writeFileSync(path.join(bin, 'opencode'), `#!/bin/sh\necho "$@" > '${args}'\necho '{"data":{"estimatedTotal":275629,"window":{"measured":275212}}}'\n`, { mode: 0o755 });
  const { status, payload } = call(['--id', 'ses_0123'], { PATH: `${bin}${path.delimiter}${process.env.PATH}` });
  assert.equal(status, 0);
  assert.deepEqual(payload, { status: 'ok', id: 'ses_0123', source: 'opencode', tokens: 275629 });
  assert.equal(fs.readFileSync(args, 'utf8').trim(), 'api get /api/experimental/session/ses_0123/context/usage');
});
