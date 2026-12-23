'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const usage = require('../sai/tools/usage');

const ROOT = path.join(__dirname, '..');

// The agent-facing deterministic tools. `kind` is how the tool reports a usage error: `text` prints the block to
// stderr, `json` adds `usage` and `examples` to the JSON object it already prints on stdout. `keep` lists the keys of
// that object that a usage error has always carried. `subcommands` is the closed list its parser accepts; a tool
// without subcommands lists none.
const TOOLS = [
  { name: 'commit', file: 'sai/tools/commit.js', kind: 'text', subcommands: ['collect', 'apply'] },
  { name: 'to-pr', file: 'sai/tools/to-pr.js', kind: 'json', keep: { status: 'blocked' }, subcommands: ['collect', 'resolve', 'destination', 'query', 'push-query', 'push', 'publish', 'recover', 'resume', 'plan-query', 'plan-commit', 'target', 'authorization-target'] },
  { name: 'to-backlog', file: 'sai/tools/to-backlog.js', kind: 'json', keep: { status: 'failure_before_publication' }, subcommands: ['resolve', 'resolve-origin', 'query', 'publish', 'recover', 'read-update', 'query-update', 'update', 'recover-update', 'query-set', 'publish-set', 'recover-set', 'continue-set', 'query-set-update', 'update-set', 'recover-set-update', 'continue-set-update', 'lookup-slice', 'inspect-assignment', 'inspect-assignment-set', 'propose-assignment', 'assign', 'verify-assignment', 'apply-assignment'] },
  { name: 'from-backlog', file: 'sai/tools/from-backlog.js', kind: 'json', keep: { status: 'error', reason: 'usage' }, subcommands: ['resolve', 'read', 'detect'] },
  { name: 'from-next-backlog-item', file: 'sai/tools/from-next-backlog-item.js', kind: 'json', keep: { status: 'pending', reason: 'usage' }, subcommands: ['select'] },
  { name: 'file-manifest', file: 'sai/tools/file-manifest.js', kind: 'text', subcommands: ['fold', 'verify', 'format', 'startable', 'writeback'] },
  { name: 'check-delta-headers', file: 'sai/tools/check-delta-headers.js', kind: 'text', subcommands: [] },
  { name: 'scenario-coverage', file: 'sai/tools/scenario-coverage.js', kind: 'text', subcommands: ['step', 'change'] },
  { name: 'test-select', file: 'sai/tools/test-select.js', kind: 'text', subcommands: ['select', 'swap', 'restore', 'command', 'classify'] },
  { name: 'validate-backfill-drafts', file: 'sai/tools/validate-backfill-drafts.js', kind: 'json', keep: { ok: false }, subcommands: ['validate', 'check', 'write', 'order'] },
  { name: 'backfill-no-specs', file: 'sai/tools/backfill-no-specs.js', kind: 'json', keep: { ok: false }, subcommands: ['compose'] },
  { name: 'worker-report-validator', file: 'sai/tools/worker-report-validator.js', kind: 'text', subcommands: ['validate'] },
  { name: 'risk-signals', file: 'sai/tools/risk-signals.js', kind: 'json', keep: { status: 'blocked' }, subcommands: ['compute', 'validate'] },
  { name: 'change-document', file: 'sai/tools/change-document.js', kind: 'text', subcommands: ['check', 'check-set', 'hash', 'verify-file', 'compare', 'compare-set', 'plan-handoff', 'sections', 'compose', 'split', 'set-origin', 'attach-origin', 'plan-metadata'] },
  { name: 'issue-precheck', file: 'sai/tools/issue-precheck.js', kind: 'text', subcommands: ['check'] },
  { name: 'issue-import', file: 'sai/tools/issue-import.js', kind: 'json', keep: { status: 'error', reason: 'usage' }, subcommands: ['explore', 'plan', 'release'] },
  { name: 'invocation', file: 'sai/tools/invocation.js', kind: 'text', subcommands: ['plan', 'build', 'direct-build', 'deep-review', 'backfill'] },
  { name: 'change-telemetry', file: 'sai/tools/change-telemetry.js', kind: 'json', keep: {}, errorKeys: ['error'], subcommands: ['collect', 'explore-origin'] },
  { name: 'decision-records', file: 'sai/tools/decision-records.js', kind: 'text', subcommands: ['inventory'] },
  { name: 'retire-docs-passages', file: 'sai/tools/retire-docs-passages.js', kind: 'text', subcommands: ['scan', 'validate', 'remove', 'shift'] },
  { name: 'change-picker', file: 'sai/tools/change-picker.js', kind: 'text', subcommands: ['resolve'] },
  { name: 'subagent-reports', file: 'sai/tools/subagent-reports.js', kind: 'json', keep: { ok: false }, subcommands: ['open', 'put', 'receive', 'field', 'watch', 'status', 'live', 'hash', 'verify', 'materialize', 'close'] },
  { name: 'plan-proof', file: 'sai/tools/plan-proof.js', kind: 'json', keep: { ok: false }, subcommands: ['open', 'approve', 'build', 'broker', 'run', 'verify', 'evidence', 'close'] },
  { name: 'temp-root', file: 'sai/tools/temp-root.js', kind: 'json', keep: { ok: false, code: 'USAGE' }, subcommands: ['resolve', 'mkdtemp', 'remove'] },
  { name: 'dispose', file: 'sai/tools/dispose.js', kind: 'json', keep: { status: 'error' }, subcommands: [] },
  { name: 'run-logged', file: 'sai/tools/run-logged.js', kind: 'json', keep: { status: 'error' }, subcommands: [] },
  { name: 'project-settings', file: 'sai/tools/project-settings.js', kind: 'json', keep: { status: 'error' }, subcommands: ['get', 'warming'] },
  { name: 'direct-build', file: 'sai/tools/direct-build.js', kind: 'text', subcommands: ['prepare', 'launch', 'backfill-prepare', 'backfill-launch'] },
  { name: 'direct-build-commit', file: 'sai/tools/direct-build-commit.js', kind: 'text', subcommands: ['stage-commit', 'squash-open', 'squash-commit'] },
  { name: 'archive-plan', file: 'sai/tools/archive-plan.js', kind: 'json', keep: { ok: false }, subcommands: ['plan', 'order', 'footer', 'args', 'push', 'declare', 'correct', 'stage', 'origin'] },
  { name: 'check-cited-paths', file: 'sai/tools/check-cited-paths.js', kind: 'text', subcommands: ['sai-1', 'sai-2', 'audit-report'] },
  { name: 'lint', file: 'sai/tools/lint.js', kind: 'text', subcommands: ['commit-rules', 'pr-title-rules', 'glossary-format', 'glossary-index', 'change-document', 'artifact-review', 'audit-report', 'review-report', 'sai-learnings-format', 'worker-emission-ownership', 'fetch-directives'] },
  { name: 'merge', file: 'sai/tools/merge.js', kind: 'json', keep: { outcome: 'failure' }, subcommands: ['preflight', 'provenance', 'simulate', 'conflicts', 'shortcut', 'correction', 'bundle', 'write', 'valid', 'resolution', 'verify', 'collision', 'renumber', 'duplicates', 'status'] },
  { name: 'worktree', file: 'sai/tools/worktree.js', kind: 'text', subcommands: ['inventory', 'create', 'index', 'remove', 'delete-branch', 'destroy'] },
  { name: 'review-delta', file: 'sai/tools/review-delta.js', kind: 'text', subcommands: ['snapshot', 'delta', 'restore'] },
  { name: 'slice-path-scope', file: 'sai/tools/slice-path-scope.js', kind: 'text', subcommands: ['snapshot', 'verify'] },
  { name: 'no-commit-guard', file: 'sai/tools/no-commit-guard.js', kind: 'text', subcommands: ['snapshot', 'verify'] },
  { name: 'status', file: 'sai/tools/status.js', kind: 'text', subcommands: ['panel', 'bulk'] },
  { name: 'opencode-dispatch', file: 'sai/tools/opencode-dispatch.js', kind: 'text', subcommands: ['route', 'start', 'continue'] },
  { name: 'claude-dispatch', file: 'sai/tools/claude-dispatch.js', kind: 'text', subcommands: ['route', 'start', 'continue', 'stop'] },
  { name: 'new-change-branch', file: 'sai/tools/new-change-branch.js', kind: 'json', keep: { status: 'failed' }, subcommands: ['inspect', 'preview', 'name', 'base', 'classify', 'create'] },
  { name: 'retrospective', file: 'sai/tools/retrospective.js', kind: 'json', keep: {}, errorKeys: ['error'], subcommands: ['index', 'cost', 'excerpt'] },
  { name: 'sai-state', file: 'bin/sai-state.js', kind: 'text', subcommands: ['spawn', 'emit', 'block', 'reset', 'close', 'plan-open', 'plan-close', 'merge-open', 'merge-close', 'implement-inspect', 'implement-discard', 'build-open'] },
];

// A tool that `node --test` would discover as a test file does nothing when it runs inside the test context.
const { NODE_TEST_CONTEXT, ...ENVIRONMENT } = process.env;

function run(tool, args, options = {}) {
  const result = spawnSync(process.execPath, [path.join(ROOT, tool.file), ...args], { encoding: 'utf8', input: '', cwd: options.cwd || ROOT, env: ENVIRONMENT, timeout: 60000 });
  let json = null;
  try { json = JSON.parse(result.stdout); } catch { /* text output */ }
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, json };
}

// The usage block of a call, wherever the tool puts it, as { usage, examples, text }.
function blockOf(tool, result, { help }) {
  if (tool.kind === 'json') {
    assert.ok(result.json, `${tool.name}: stdout is one JSON object: ${result.stdout}`);
    assert.equal(typeof result.json.usage, 'string', `${tool.name}: usage text`);
    assert.ok(Array.isArray(result.json.examples) && result.json.examples.length > 0, `${tool.name}: examples`);
    return { usage: result.json.usage, examples: result.json.examples, text: result.stdout };
  }
  const text = help ? result.stdout : result.stderr;
  assert.match(text, /Usage: /, `${tool.name}: Usage: line`);
  assert.match(text, /Examples:\n {2}\S/, `${tool.name}: example`);
  const examplesEnd = text.indexOf('\nContent examples:');
  return { usage: text.slice(text.indexOf('Usage: '), text.indexOf('Examples:')), examples: text.slice(text.indexOf('Examples:'), examplesEnd === -1 ? undefined : examplesEnd).split('\n').slice(1).filter(Boolean).map(line => line.trim()), text };
}

const loaded = new Map();
const declarationOf = tool => {
  if (!loaded.has(tool.name)) loaded.set(tool.name, require(path.join(ROOT, tool.file)).USAGE);
  return loaded.get(tool.name);
};

test('E11 the fixed list names the 43 agent-facing tools', () => {
  assert.equal(TOOLS.length, 43);
  assert.equal(new Set(TOOLS.map(tool => tool.name)).size, 43);
});

test('E11 every tool exports a usage declaration whose subcommands are the ones its parser accepts, and whose examples use only declared subcommands and flags', () => {
  for (const tool of TOOLS) {
    const declaration = declarationOf(tool);
    assert.ok(declaration, `${tool.name} exports USAGE`);
    assert.deepEqual(usage.lint(declaration), [], `${tool.name} declaration`);
    assert.deepEqual(Object.keys(declaration.subcommands || {}).sort(), [...tool.subcommands].sort(), `${tool.name} subcommands`);
    if (!tool.subcommands.length) assert.ok(declaration.general, `${tool.name} general entry`);
    const entries = tool.subcommands.length ? Object.values(declaration.subcommands) : [declaration.general];
    for (const entry of entries) {
      assert.ok(entry.usage.length >= 1 && entry.examples.length >= 1, `${tool.name}: a usage line and an example per entry`);
      for (const flag of Object.keys(entry.flags || {})) assert.match(flag, /^--[a-z][a-z0-9-]*$/, `${tool.name}: flag ${flag}`);
    }
  }
});

test('E11 the checker rejects a declaration without usage, without an example, or with an example outside it', () => {
  const entry = { usage: ['node t.js a --x <v>'], examples: ['node t.js a --x 1'], flags: { '--x': true } };
  assert.deepEqual(usage.lint({ subcommands: { a: entry } }), []);
  assert.ok(usage.lint({ subcommands: { a: { ...entry, usage: [] } } }).length);
  assert.ok(usage.lint({ subcommands: { a: { ...entry, examples: [] } } }).length);
  assert.ok(usage.lint({ subcommands: { a: { ...entry, examples: ['node t.js a --y 1'] } } }).some(problem => /unknown flag: --y/.test(problem)));
  assert.ok(usage.lint({ subcommands: { a: { ...entry, examples: ['node t.js b'] } } }).some(problem => /unknown sub-command: b/.test(problem)));
  assert.ok(usage.lint({ subcommands: {} }).length);
  assert.ok(usage.lint({}).length);
});

test('--help exits 0 with the general block, and a call with no arguments is a usage error that exits 2 with the same block on the error channel', () => {
  for (const tool of TOOLS) {
    const helped = run(tool, ['--help']);
    assert.equal(helped.status, 0, `${tool.name} --help`);
    const block = blockOf(tool, helped, { help: true });
    for (const name of tool.subcommands) assert.ok(block.usage.includes(` ${name}`), `${tool.name}: the general help lists ${name}`);

    const bare = run(tool, []);
    assert.equal(bare.status, 2, `${tool.name} with no arguments`);
    if (tool.kind === 'text') {
      assert.equal(bare.stdout, '', `${tool.name}: a bare call prints nothing on stdout`);
      assert.match(bare.stderr, /Usage: /);
    } else {
      assert.equal(typeof bare.json.usage, 'string');
    }
    blockOf(tool, bare, { help: false });
  }
});

test('E3 an unknown subcommand is named and answered with the general block that lists every subcommand', () => {
  for (const tool of TOOLS.filter(entry => entry.subcommands.length)) {
    const result = run(tool, ['no-such-subcommand']);
    assert.equal(result.status, 2, tool.name);
    const text = tool.kind === 'json' ? JSON.stringify(result.json) : result.stderr;
    assert.match(text, /unknown (sub-command|check): no-such-subcommand/, tool.name);
    const block = blockOf(tool, result, { help: false });
    for (const name of tool.subcommands) assert.ok(block.usage.includes(` ${name}`), `${tool.name}: lists ${name}`);
  }
});

test('E1 a tool without subcommands has the general help only, and an extra positional is a usage error', () => {
  for (const tool of TOOLS.filter(entry => !entry.subcommands.length)) {
    const result = run(tool, ['one', 'two', 'three']);
    assert.equal(result.status, 2, tool.name);
    assert.match(tool.kind === 'json' ? JSON.stringify(result.json) : result.stderr, /unexpected positional argument|unknown flag|missing/, tool.name);
  }
  const noSubcommand = TOOLS.find(tool => tool.name === 'dispose');
  const result = run(noSubcommand, ['extra', '--worker', 'opencode,ses_1', '--cwd', '/tmp']);
  assert.equal(result.status, 2);
  assert.match(result.json.message, /unexpected positional argument: extra/);
});

test('E4 an error inside a recognized subcommand names the argument and prints only that subcommand\'s block', () => {
  for (const tool of TOOLS.filter(entry => entry.subcommands.length > 1)) {
    const declaration = declarationOf(tool);
    const [first, second] = tool.subcommands;
    const result = run(tool, [first, '--no-such-flag']);
    assert.equal(result.status, 2, `${tool.name} ${first}`);
    const text = tool.kind === 'json' ? JSON.stringify(result.json) : result.stderr;
    assert.match(text, /[Uu]nknown (flag|option|or incomplete option)\b.*--no-such-flag/, `${tool.name} names the flag`);
    const block = blockOf(tool, result, { help: false });
    for (const line of declaration.subcommands[first].usage) assert.ok(block.usage.includes(line), `${tool.name}: ${first} usage is printed`);
    for (const line of declaration.subcommands[second].usage) {
      if (!declaration.subcommands[first].usage.includes(line)) assert.ok(!block.usage.includes(line), `${tool.name}: the ${second} usage is not printed`);
    }
    assert.deepEqual(block.examples.length > 0, true);
  }
});

test('E5 --help wins in any position, next to invalid arguments, and in a flag value position, and prints the subcommand block', () => {
  for (const tool of TOOLS.filter(entry => entry.subcommands.length)) {
    const declaration = declarationOf(tool);
    for (const name of tool.subcommands.slice(0, 3)) {
      const flags = Object.keys(declaration.subcommands[name].flags || {});
      const calls = [[name, '--help'], ['--help', name], [name, '--no-such-flag', '--help'], [name, 'one', 'two', 'three', '--help']];
      const valued = flags.find(flag => declaration.subcommands[name].flags[flag] !== false);
      if (valued) calls.push([name, valued, '--help']);
      for (const args of calls) {
        const result = run(tool, args);
        assert.equal(result.status, 0, `${tool.name} ${args.join(' ')}`);
        const block = blockOf(tool, result, { help: true });
        for (const line of declaration.subcommands[name].usage) assert.ok(block.usage.includes(line), `${tool.name}: ${args.join(' ')} prints the ${name} block`);
      }
    }
  }
});

test('E6 a JSON usage error keeps its existing keys and adds usage and examples; the help is a JSON object with the same fields', () => {
  for (const tool of TOOLS.filter(entry => entry.kind === 'json')) {
    const result = run(tool, ['no-such-subcommand', '--no-such-flag']);
    assert.equal(result.status, 2, tool.name);
    assert.ok(result.json && typeof result.json === 'object', `${tool.name}: one JSON object on stdout`);
    assert.equal(result.stdout.trim().split('\n').length >= 1, true);
    for (const [key, value] of Object.entries(tool.keep || {})) assert.deepEqual(result.json[key], value, `${tool.name}: ${key}`);
    for (const key of tool.errorKeys || []) assert.ok(key in result.json, `${tool.name}: ${key}`);
    assert.ok(Array.isArray(result.json.examples) && typeof result.json.usage === 'string');
  }
  const temp = run(TOOLS.find(tool => tool.name === 'temp-root'), ['mkdtemp', '--help']);
  assert.equal(temp.json.ok, true);
  assert.match(temp.json.usage, /^Usage: temp-root\.js mkdtemp/);
  const transfer = run(TOOLS.find(tool => tool.name === 'subagent-reports'), ['live', '--help']);
  assert.equal(transfer.json.ok, true);
  assert.equal(transfer.json.command, 'live');
});

test('every declared note is part of the help, at the general level and in each subcommand, text or JSON', () => {
  let checked = 0;
  for (const tool of TOOLS) {
    const declaration = declarationOf(tool);
    const levels = [[[], tool.subcommands.length ? declaration.notes : declaration.general.notes]];
    for (const name of tool.subcommands) levels.push([[name], declaration.subcommands[name].notes]);
    for (const [args, notes] of levels) {
      if (!notes || !notes.length) continue;
      checked += 1;
      const result = run(tool, [...args, '--help']);
      const label = `${tool.name} ${[...args, '--help'].join(' ')}`;
      assert.equal(result.status, 0, label);
      if (tool.kind === 'json') assert.deepEqual(result.json.notes, notes, `${label}: notes in the JSON help`);
      else for (const note of notes) assert.ok(result.stdout.includes(note), `${label}: note in the text help: ${note}`);
    }
  }
  assert.ok(checked > 0, 'at least one tool declares notes');
});

test('E7 a text tool prints the block to stderr on errors and to stdout on --help', () => {
  for (const tool of TOOLS.filter(entry => entry.kind === 'text' && entry.subcommands.length)) {
    const name = tool.subcommands[0];
    const error = run(tool, [name, '--no-such-flag']);
    assert.equal(error.stdout, '', `${tool.name}: nothing on stdout for an error`);
    assert.match(error.stderr, /Usage: /);
    const help = run(tool, [name, '--help']);
    assert.equal(help.stderr, '', `${tool.name}: nothing on stderr for --help`);
    assert.match(help.stdout, /Usage: /);
  }
});

test('E8 a usage error exits 2 where it used to exit 1, and a domain failure still exits 1', () => {
  const backfill = TOOLS.find(tool => tool.name === 'validate-backfill-drafts');
  assert.equal(run(backfill, ['validate', '--bogus']).status, 2);
  const noSpecs = TOOLS.find(tool => tool.name === 'backfill-no-specs');
  assert.equal(run(noSpecs, ['compose', '--bogus']).status, 2);
  assert.equal(run(noSpecs, ['bogus']).status, 2);
  const branch = TOOLS.find(tool => tool.name === 'new-change-branch');
  assert.equal(run(branch, ['no-such-operation']).status, 2);
  assert.equal(run(branch, ['inspect', '--bogus']).status, 2);

  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tool-usage-'));
  try {
    const missing = path.join(directory, 'missing.json');
    const failed = run(noSpecs, ['compose', '--document-file', missing, '--document-hash', 'a'.repeat(64), '--change-name', 'my-change', '--transfer-dir', directory], { cwd: directory });
    assert.equal(failed.status, 1);
    assert.equal(failed.json.ok, false);
    assert.equal('usage' in failed.json, false);
    const input = path.join(directory, 'input.json');
    fs.writeFileSync(input, '{}');
    const checked = run(backfill, ['check', '--fingerprint', 'a'.repeat(64), '--input-file', input], { cwd: directory });
    assert.equal(checked.status, 1);
    const outside = run(branch, ['inspect', '--input-file', input], { cwd: directory });
    assert.equal(outside.status, 1);
    assert.equal(outside.json.status, 'failed');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('E4 a usage error has no side effect: nothing is created and no input file is read', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tool-usage-'));
  try {
    const repo = path.join(directory, 'repo');
    fs.mkdirSync(repo);
    spawnSync('git', ['init', '-q'], { cwd: repo });
    spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: repo });
    const worktree = TOOLS.find(tool => tool.name === 'worktree');
    const before = fs.readdirSync(directory).sort();
    assert.equal(run(worktree, ['create', 'a', 'b'], { cwd: repo }).status, 2);
    assert.equal(run(worktree, ['create', '--bogus'], { cwd: repo }).status, 2);
    assert.deepEqual(fs.readdirSync(directory).sort(), before);

    const commit = TOOLS.find(tool => tool.name === 'commit');
    const unreadable = path.join(directory, 'does-not-exist.txt');
    const result = run(commit, ['apply', '--report', unreadable, '--bogus'], { cwd: repo });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /unknown flag: --bogus/);
    assert.doesNotMatch(result.stderr, /does-not-exist|ENOENT/);
    assert.equal(spawnSync('git', ['rev-list', '--count', 'HEAD'], { cwd: repo, encoding: 'utf8' }).stdout.trim(), '1');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('E9 the help of emit gives each distinct shape of the command its own usage line and an example', () => {
  const state = TOOLS.find(tool => tool.name === 'sai-state');
  const help = run(state, ['emit', '--help']);
  assert.equal(help.status, 0);
  const lines = help.stdout.slice(help.stdout.indexOf('Usage: '), help.stdout.indexOf('Examples:')).split('\n').filter(line => /emit (?:<|\[--note <text>\] <)/.test(line));
  const shapes = [/emit \[--note <text>\] <id> <machineId> --input-file <path>$/, /--set <field>=<id>/, /--progress --report-dir <dir> --report-file <path>$/, /--progress --input-file <path>$/, /explore-slice@1 --document-file <path>/, /explore-slice@1 --amend <change-name>/];
  for (const shape of shapes) assert.equal(lines.filter(line => shape.test(line)).length, 1, String(shape));
  const examples = help.stdout.slice(help.stdout.indexOf('Examples:')).split('\n').filter(line => /emit /.test(line));
  for (const shape of [/--input-file event/, /--set /, /--progress --report-dir /, /--progress --input-file/, /--document-file /, /--amend /]) {
    assert.ok(examples.some(line => shape.test(line)), String(shape));
  }
});

test('E10 a wrong argument never ends in an uncaught exception with a stack trace', () => {
  for (const tool of TOOLS) {
    const calls = [['--no-such-flag'], ['--input-file'], ['no-such-subcommand', '--cwd']];
    for (const name of tool.subcommands.slice(0, 2)) calls.push([name, '--cwd'], [name, '--no-such-flag', 'x']);
    for (const args of calls) {
      const result = run(tool, args);
      assert.equal(result.status, 2, `${tool.name} ${args.join(' ')}`);
      assert.doesNotMatch(`${result.stdout}${result.stderr}`, /\n\s+at .*\(.*:\d+:\d+\)|Error: .*\n\s+at /, `${tool.name} ${args.join(' ')}`);
    }
  }
});

test('E10 a domain error keeps its behavior: a missing change in file-manifest verify still reports the unreadable tasks.md', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tool-usage-'));
  try {
    const result = run(TOOLS.find(tool => tool.name === 'file-manifest'), ['verify', 'no-such-change', '--cwd', directory]);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /file-manifest: cannot read tasks\.md/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('the renderer: help in any position, value checks, enum values, positionals, and the cause line', () => {
  const declaration = {
    subcommands: {
      go: {
        usage: ['node t.js go <name> --mode <fast|slow> [--tag <t>] [--force]'],
        examples: ['node t.js go thing --mode fast'],
        flags: { '--mode': ['fast', 'slow'], '--tag': { once: true }, '--force': false },
        positionals: { min: 1, max: 1, names: ['name'] },
        required: ['--mode'],
      },
      stop: { usage: ['node t.js stop'], examples: ['node t.js stop'] },
    },
  };
  assert.equal(usage.helpRequested(['go', '--mode', '--help']), true);
  assert.equal(usage.check(declaration, ['go', 'thing', '--mode', 'fast']), null);
  assert.equal(usage.check(declaration, ['--mode', 'fast', 'go', 'thing']), null);
  assert.equal(usage.check(declaration, ['go', 'thing', '--mode=fast']), null);
  assert.match(usage.check(declaration, ['go', 'thing', '--mode', 'medium']).cause, /invalid value for --mode: medium \(expected fast\|slow\)/);
  assert.match(usage.check(declaration, ['go', 'thing', '--mode']).cause, /value required for --mode/);
  assert.match(usage.check(declaration, ['go', 'thing', '--mode', '--force']).cause, /value required for --mode/);
  assert.match(usage.check(declaration, ['go', 'thing']).cause, /missing required flag: --mode/);
  assert.match(usage.check(declaration, ['go', '--mode', 'fast']).cause, /missing <name>/);
  assert.match(usage.check(declaration, ['go', 'a', 'b', '--mode', 'fast']).cause, /unexpected positional argument: b/);
  assert.match(usage.check(declaration, ['go', 'a', '--mode', 'fast', '--force=yes']).cause, /--force takes no value/);
  assert.match(usage.check(declaration, ['go', 'a', '--mode', 'fast', '--tag', 'x', '--tag', 'y']).cause, /--tag accepts one value/);
  assert.match(usage.check(declaration, ['stop', 'extra']).cause, /unexpected positional argument: extra/);
  assert.deepEqual(usage.check(declaration, []), { cause: 'sub-command required', subcommand: null });
  assert.equal(usage.check(declaration, ['nope']).cause, 'unknown sub-command: nope');
  assert.equal(usage.recognized(declaration, ['--mode', 'fast', 'go']), 'go');
  const text = usage.render(declaration, 'go', 'unknown flag: --x');
  assert.equal(text.split('\n')[0], 'unknown flag: --x');
  assert.match(text, /^unknown flag: --x\nUsage: node t\.js go <name>/);
  assert.match(text, /Examples:\n {2}node t\.js go thing --mode fast$/);
  const general = usage.render(declaration);
  assert.match(general, /node t\.js go <name>/);
  assert.match(general, /node t\.js stop/);
  assert.deepEqual(usage.fields(declaration, 'stop'), { usage: 'Usage: node t.js stop', examples: ['node t.js stop'] });

  const written = [];
  const sink = { write: text => written.push(text) };
  assert.equal(usage.handle(declaration, ['go', 'thing', '--mode', 'fast'], { stdout: sink, stderr: sink }), null);
  assert.equal(usage.handle(declaration, ['go', '--help'], { stdout: sink, stderr: sink }), 0);
  assert.equal(usage.handle(declaration, ['go'], { stdout: sink, stderr: sink }), 2);
  assert.equal(written.length, 2);
});

test('H1 sai-state usage errors keep the message of the verb parser, which states that no transition occurred and shows its form, and then show the usage block', () => {
  const state = TOOLS.find(tool => tool.name === 'sai-state');
  const id = '11111111-1111-4111-8111-111111111111';
  const cases = [
    [['emit', id, 'spec-steps@1', '--input-file'], /^emit: --input-file requires a path; no transition occurred\n/],
    [['emit', id, 'spec-steps@1', '--input-file', '--progress'], /^emit: --input-file requires a path; no transition occurred\n/],
    [['emit', id, 'spec-steps@1', '--set-path'], /^emit: .*requires <field>=<value>.*; no transition occurred\. Send it as: node <tool-path> emit <id> <machineId> --set <field>=<id>/],
    [['emit'], /^emit requires <id> <machineId> and reads the event JSON from an input file: node <tool-path> emit <id> <machineId> --input-file <path>/],
    [['emit', id], /^emit requires <id> <machineId> and reads the event JSON from an input file: node <tool-path> emit <id> <machineId> --input-file <path>/],
    [['emit', id, 'spec-steps@1', '--progress', '--report-dir', 'd'], /^emit --progress takes either a report reference \(--report-dir and --report-file/],
    [['emit', id, '--document-file', 'x'], /^emit --document-file requires <id> explore-slice@1 and reads the documents from files: /],
    [['spawn'], /^spawn requires --key <stable-key>\n/],
    [['spawn', '--key'], /^spawn requires --key <stable-key>\n/],
    [['block'], /^block requires <id> <change-name>\n/],
    [['reset', id], /^reset requires <id> <machineId>\n/],
    [['close'], /^close requires <id>\n/],
  ];
  for (const [args, first] of cases) {
    const result = run(state, args);
    assert.equal(result.status, 2, args.join(' '));
    assert.equal(result.stdout, '', args.join(' '));
    assert.match(result.stderr, first, args.join(' '));
    assert.match(result.stderr, /\nUsage: node bin\/sai-state\.js /, `${args.join(' ')} shows the usage block`);
    assert.match(result.stderr, /Examples:\n {2}node bin\/sai-state\.js /, `${args.join(' ')} shows an example`);
  }
  const unknown = run(state, ['emit', id, 'spec-steps@1', '--bogus']);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /^unknown flag: --bogus\nUsage: /);
});

// The `{ invocation, text }` pairs of a rendered text block, parsed by their indentation.
function helpContent(text) {
  const marker = 'Content examples:';
  const at = text.indexOf(marker);
  if (at === -1) return [];
  const pairs = [];
  let current = null;
  for (const line of text.slice(at + marker.length).split('\n')) {
    if (line.startsWith('    ')) {
      if (current) current.text.push(line.slice(4));
    } else if (line.startsWith('  ') && line.trim()) {
      current = { invocation: line.slice(2), text: [] };
      pairs.push(current);
    }
  }
  return pairs.map(pair => ({ invocation: pair.invocation, text: pair.text.join('\n') }));
}

const entriesOf = declaration => (declaration.subcommands
  ? Object.entries(declaration.subcommands)
  : [[null, declaration.general]]);
const readsInputFile = entry => (entry.usage || []).some(line => line.includes('--input-file'))
  || Object.hasOwn(entry.flags || {}, '--input-file');

test('E4 lint requires an input-file invocation paired with nonblank content', () => {
  const invocation = 'node t.js --input-file example.txt';
  const entry = {
    usage: ['node t.js [--note <text>]'],
    examples: [invocation, 'node t.js --note "see --input-file"'],
    flags: { '--input-file': true, '--note': true },
  };
  const lint = content => usage.lint({ general: { ...entry, content } });
  assert.match(lint(undefined).join('\n'), /needs a content example/);
  assert.match(lint([{ invocation, text: ' \n' }]).join('\n'), /has no input file content/);
  assert.match(lint([{ invocation: 'node t.js --input-file other.txt', text: 'example' }]).join('\n'), /not one of the entry's examples/);
  assert.match(lint([{ invocation: entry.examples[1], text: 'example' }]).join('\n'), /does not name --input-file/);
  assert.deepEqual(lint([{ invocation, text: 'example' }]), []);
  assert.match(usage.lint({ general: { usage: ['node t.js [--input-file <path>]'], examples: ['node t.js'] } }).join('\n'), /needs a content example/);
});

test('E1/E3 every --input-file entry declares content examples, and scoped and general help render them', () => {
  for (const tool of TOOLS) {
    const declaration = declarationOf(tool);
    for (const [name, entry] of entriesOf(declaration)) {
      if (!readsInputFile(entry)) continue;
      assert.ok(Array.isArray(entry.content) && entry.content.length > 0, `${tool.name} ${name}: content example`);
      for (const item of entry.content) {
        assert.ok(item.invocation.includes('--input-file'), `${tool.name} ${name}: the pair names --input-file`);
        assert.ok(entry.examples.includes(item.invocation), `${tool.name} ${name}: the pair reuses an invocation example`);
        assert.ok(item.text.trim().length > 0, `${tool.name} ${name}: the pair carries input file content`);
      }
      const scoped = run(tool, name === null ? ['--help'] : [name, '--help']);
      assert.equal(scoped.status, 0, `${tool.name} ${name} --help`);
      const rendered = tool.kind === 'json' ? scoped.json.content : helpContent(scoped.stdout);
      assert.deepEqual(rendered, entry.content.map(({ invocation, text }) => ({ invocation, text })), `${tool.name} ${name}: scoped content`);
    }
    const general = run(tool, ['--help']);
    assert.equal(general.status, 0, `${tool.name} --help`);
    const all = entriesOf(declaration).flatMap(([, entry]) => entry.content || []);
    if (tool.kind === 'json') {
      if (all.length) assert.deepEqual(general.json.content, all, `${tool.name}: general content`);
      else assert.equal('content' in general.json, false, `${tool.name}: no content key`);
      assert.deepEqual(general.json.examples, declaration.subcommands
        ? Object.values(declaration.subcommands).map(entry => entry.examples[0])
        : declaration.general.examples, `${tool.name}: examples stay invocations`);
    } else {
      assert.deepEqual(helpContent(general.stdout), all, `${tool.name}: general content`);
    }
    // The error channel carries the same general block.
    const bad = run(tool, []);
    assert.equal(bad.status, 2, `${tool.name}: bare call`);
    if (tool.kind === 'json') {
      if (all.length) assert.deepEqual(bad.json.content, all, `${tool.name}: error content`);
      else assert.equal('content' in bad.json, false, `${tool.name}: no content key on the error`);
    } else {
      assert.deepEqual(helpContent(bad.stderr), all, `${tool.name}: error content`);
    }
  }
});

const { readRequest, normalizeRequestText } = require('../sai/tools/yaml-subset');
const inputReader = require('../sai/tools/input-reader');
const stateMachines = require('../sai-state/registry');
const backlogRegistry = require('../skills/universal/from-backlog/providers/registry.json');
const publishRegistry = require('../skills/universal/to-backlog/providers/registry.json');
const noRemote = () => { throw new Error('an example must not invoke a real provider'); };
const sampleDocument = documents => documents.composeChangeDocument(
  documents.USAGE.subcommands.compose.content[0].text, { changeName: 'add-export' });

async function syntheticBacklogRead(command, args, input) {
  assert.equal(command, 'gh');
  if (args[0] === '--version' || args[0] === 'auth') return '';
  assert.equal(args[1], 'graphql');
  const { query } = JSON.parse(input);
  const issue = {
    __typename: 'Issue', id: 'example-issue', number: 7, url: 'https://github.com/owner/repo/issues/7',
    state: 'OPEN', title: 'Add initial export support', body: 'Describe the current behavior.', viewerCanUpdate: true,
  };
  if (query.includes('__type(')) return JSON.stringify({ data: { __type: { fields: [] } } });
  assert.match(query, /\brepository\(/);
  return JSON.stringify({ data: { viewer: { login: 'example-user' }, repository: {
    id: 'example-repo', nameWithOwner: 'owner/repo', url: 'https://github.com/owner/repo',
    visibility: 'PUBLIC', isArchived: false, hasIssuesEnabled: true,
    issue, issueOrPullRequest: issue, projectsV2: { nodes: [], pageInfo: { hasNextPage: false } },
  } } });
}

// One production parser and payload-check path per tool, called with the sample declared in its help.
const PRODUCTION_CHECK = {
  commit: ({ subcommand, text, argv }) => {
    const commit = require('../sai/tools/commit');
    const { opts } = commit.parseArgs(argv);
    assert.ok(opts?.inputFile, 'the CLI accepts the input-file argument');
    assert.equal(subcommand, 'collect', 'only collect declares an input file; apply reads --report');
    // collect accepts the compatibility flag, but never reads its file.
  },
  'to-pr': ({ subcommand, options, text }) => {
    const pr = require('../sai/tools/to-pr');
    const request = pr.parseRequest(text, options.unattended === true);
    if (['query', 'publish'].includes(subcommand)) pr.validateQueryRequest(request);
  },
  'to-backlog': async ({ subcommand, text }) => {
    const backlog = require('../sai/tools/to-backlog');
    const request = normalizeRequestText(readRequest(text));
    if (subcommand === 'resolve') {
      assert.equal((await backlog.resolve(request, publishRegistry, { run: noRemote })).status, 'resolved');
    } else if (subcommand === 'inspect-assignment-set') {
      backlog.validateAssignmentSetRequest(request);
    } else if (subcommand !== 'resolve-origin') {
      const documents = require('../sai/tools/change-document');
      const prepared = backlog.resolveDocuments(request, {
        ...documents,
        verifyDocumentFile: (file, hash) => {
          assert.ok(path.isAbsolute(file));
          assert.match(hash, /^[a-f0-9]{64}$/);
          return sampleDocument(documents);
        },
      });
      if (prepared.documents) assert.equal(documents.readSet(prepared.documents).ok, true);
      // Publication builds the same proposal as the corresponding read-only query.
      const query = { publish: 'query', update: 'query-update', 'publish-set': 'query-set' }[subcommand] || subcommand;
      if (['query', 'query-update', 'query-set'].includes(query)) {
        const ready = await backlog.dispatch(query, prepared, publishRegistry, { run: syntheticBacklogRead });
        assert.equal(ready.status, 'ready', JSON.stringify(ready));
      }
    }
  },
  'from-backlog': async ({ subcommand, text }) => {
    const backlog = require('../sai/tools/from-backlog');
    const { reference } = backlog.parseRequest(text);
    if (subcommand === 'detect') assert.equal(backlog.detect(reference, backlogRegistry).verdict, 'issue');
    else assert.equal((await backlog.resolve(reference, backlogRegistry, { run: noRemote })).status, 'resolved');
  },
  'from-next-backlog-item': async ({ text }) => {
    const item = require('../sai/tools/from-next-backlog-item');
    const request = item.parseRequest(text);
    if (request.provider !== 'github') {
      // The example passes field validation and destination resolution and reaches its provider's adapter.
      const reached = Object.assign(new Error('adapter reached'), { reason: 'adapter-reached' });
      const result = await item.select(request, { run: async () => { throw reached; }, sdk: () => { throw reached; } });
      assert.equal(result.reason, 'adapter-reached', result.message);
      return;
    }
    let queries = 0;
    const result = await item.select(item.parseRequest(text), {
      run: async (command, args, input) => {
        assert.equal(command, 'gh');
        assert.deepEqual(JSON.parse(input).variables, { owner: 'example-owner', number: 42 });
        queries += 1;
        return JSON.stringify({ data: { organization: { projectV2: {
          number: 42, url: 'https://github.com/orgs/example-owner/projects/42',
          items: { nodes: [], pageInfo: { hasNextPage: false } },
        } } } });
      },
      sdk: noRemote,
    });
    assert.equal(result.status, 'empty', result.message);
    assert.equal(queries, 1);
  },
  'file-manifest': ({ options, text }) => {
    const manifest = require('../sai/tools/file-manifest');
    const tasks = '## Step 1: Greeting banner\n- [ ] Show the greeting in a banner\n\n**Scenarios**:\n- shows the greeting in a banner\n';
    const report = manifest.parseWritebackReport(text, options['report-command']);
    assert.deepEqual(manifest.planWriteback(tasks, report, options.guard ? [options.guard] : []).errors, []);
  },
  'direct-build': ({ text }) => { require('../sai/tools/direct-build').commonInput(JSON.parse(text)); },
  'scenario-coverage': ({ text }) => { require('../sai/tools/scenario-coverage').parseTitles(text); },
  'test-select': ({ text }) => { require('../sai/tools/test-select').parseFileList(text); },
  'validate-backfill-drafts': ({ subcommand, options, text }) => {
    const drafts = require('../sai/tools/validate-backfill-drafts');
    const input = drafts.parseInputText(text);
    if (subcommand === 'order') drafts.order(input, options.target || 'backfill');
    else {
      // The drafts are the canonical examples the validate help prints, so they pass the canonical-form checks.
      const bytes = destination => Buffer.from(destination.endsWith('.yaml') ? drafts.METADATA_EXAMPLE
        : destination.endsWith('proposal.md') ? drafts.PROPOSAL_EXAMPLE : '# Draft\n');
      const { files } = drafts.collect(input, ROOT, (_dir, reference) => ({ bytes: bytes(reference.destination) }));
      if (subcommand === 'validate') assert.deepEqual(drafts.checkStructure(input.change_name, files), []);
    }
  },
  'worker-report-validator': ({ options, text }) => {
    const verdict = require('../sai/tools/worker-report-validator').validateText(text, options.kind, { command: options.command });
    assert.equal(verdict.ok, true, JSON.stringify(verdict.errors));
  },
  'plan-proof': ({ subcommand, text }) => {
    const planProof = require('../sai/tools/plan-proof');
    if (subcommand === 'build') assert.deepEqual(planProof.briefProblems(JSON.parse(text)), []);
    else assert.deepEqual(planProof.validatePlan(JSON.parse(text)), []);
  },
  'change-document': ({ subcommand, options, text }) => {
    const documents = require('../sai/tools/change-document');
    if (subcommand === 'sections') documents.readIssue(text, { origin: options.origin });
    else if (subcommand === 'compose') documents.composeChangeDocument(text, { backlogOrigin: options['backlog-origin'] ?? null, changeName: options['change-name'] ?? null });
    else assert.equal(documents.prepareAttachOrigin(text, () => sampleDocument(documents)).ok, true);
  },
  'issue-precheck': ({ text }) => { require('../sai/tools/issue-precheck').checkIssue(text, { cwd: ROOT }); },
  invocation: ({ text }) => {
    const result = require('../sai/tools/invocation').classifyBackfillText(text);
    assert.equal(result.ok, true, result.message);
  },
  'subagent-reports': ({ subcommand, argv, text }) => {
    const transfer = require('../sai/tools/subagent-reports');
    const { opts } = transfer.parseArgs(argv);
    const bytes = inputReader.readInputBytes(opts.inputFile, { io: { readFileSync: () => Buffer.from(text) } });
    if (subcommand !== 'put') transfer.parseWritablePaths(bytes, ROOT);
    else {
      // The put example passes the validator its --command names, so the help cannot drift from the closed schema.
      const kind = path.basename(opts.path).startsWith('progress-') ? 'progress' : 'terminal';
      const verdict = require('../sai/tools/worker-report-validator').validateBytes(bytes, kind, { command: opts.workerCommand });
      assert.equal(verdict.ok, true, JSON.stringify(verdict.errors));
    }
  },
  merge: ({ subcommand, text }) => {
    const merge = require('../sai/tools/merge');
    const before = Buffer.from('const banner = false;\n');
    const input = merge.parseInputBytes(Buffer.from(text));
    if (subcommand === 'correction') {
      assert.deepEqual(merge.correctionPaths(input), ['src/banner.js']);
      for (const file of input) merge.correctionFile(file, () => before);
    }
    if (subcommand === 'collision') merge.provenanceForCollision(input);
    if (subcommand === 'duplicates') merge.provenanceForDuplicates(input);
    if (subcommand === 'renumber') assert.throws(() => merge.renumber(ROOT, input, ''), /collision record is stale/, 'a well-formed plan reaches the validity check');
    if (subcommand === 'shortcut') {
      const snapshot = { data: { files: input.map(item => ({ path: item.path })) } };
      assert.throws(() => merge.shortcut(ROOT, snapshot, input, '/nonexistent/out.md'), /complete conflict snapshot required/, 'the routes pass the input checks');
    }
    if (subcommand === 'write') {
      // The resolution form: the conflict snapshot holds both files, and the payload records completely.
      const conflict = Buffer.from('<<<<<<< ours\nconst banner = false;\n=======\nconst banner = true;\n>>>>>>> theirs\n');
      const snapshot = { data: { files: [
        { path: 'src/banner.js', category: 'code', before: conflict.toString('base64'), regions: merge.regions(conflict).map(region => ({ ...region, conflict_id: 'code:src/banner.js#1' })) },
        { path: 'src/version.js', category: 'code', before: null, regions: [] },
      ] } };
      const { errors, texts } = merge.planRegionWrites(ROOT, snapshot, input.regions, {});
      assert.deepEqual(errors, []);
      assert.deepEqual(merge.resolutionPayload(snapshot, input.regions, texts, input.whole_side, input.decisions).errors, []);
    } else if (subcommand === 'valid') {
      const current = {
        repository: '/path/to/project',
        head: '0123456789abcdef0123456789abcdef01234567',
        index: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      };
      assert.equal(merge.valid(ROOT, input, () => current).outcome, 'success');
    }
  },
  'claude-dispatch': ({ argv, text }) => {
    require('../sai/tools/claude-dispatch').parseArguments(argv);
    assert.equal(inputReader.readInputFile('message.txt', { io: { readFileSync: () => Buffer.from(text) } }), text);
  },
  'opencode-dispatch': async ({ argv, text }) => {
    const dispatch = require('../sai/tools/opencode-dispatch');
    const options = dispatch.parseArguments(argv);
    const message = inputReader.readInputFile(options.inputFile, { io: { readFileSync: () => Buffer.from(text) } });
    const result = await dispatch.turn({ ...options, message }, async args => {
      assert.equal(args.at(-1), message);
      return { status: 0, stdout: '{"sessionID":"ses_example"}\n' };
    });
    assert.equal(result.status, 'ok', result.error);
  },
  'new-change-branch': ({ subcommand, text }) => { require('../sai/tools/new-change-branch').validateExample(subcommand, text); },
  'issue-import': ({ text }) => {
    const { reference } = require('../sai/tools/issue-import').parseRequest(text);
    assert.equal(require('../sai/tools/from-backlog').detect(reference, backlogRegistry).verdict, 'issue');
  },
  'sai-state': ({ subcommand, options, positionals, text }) => {
    const state = require('../bin/sai-state');
    if (subcommand === 'build-open') {
      assert.ok(state.isSessionId(options.id));
      state.implementInput(subcommand, options, () => text);
      return;
    }
    assert.ok(state.isSessionId(positionals[0]), 'the emit example names a valid session ID');
    let event;
    if (options.progress) {
      const validator = require('../sai/tools/worker-report-validator');
      const verdict = validator.validateText(text, 'progress');
      assert.equal(verdict.ok, true, JSON.stringify(verdict.errors));
      event = { step_ids: validator.parsePayloadText(text).payload.step_ids };
    } else event = state.parseEventText(text);
    const machine = positionals[1];
    const mod = stateMachines.get(machine);
    assert.ok(mod, `sai-state machine ${machine}`);
    const result = mod.transition(mod.initialState, event);
    assert.ok(result && result.state && !result.rejected, `${machine} rejected the example event`);
  },
};

test('E2/E5 every declared content example passes the input parser and payload checks of its real invocation', async () => {
  for (const tool of TOOLS) {
    const declaration = declarationOf(tool);
    for (const [name, entry] of entriesOf(declaration)) {
      for (const item of entry.content || []) {
        const argv = usage.exampleArguments(item.invocation);
        const parsed = usage.parse(declaration, argv);
        const check = PRODUCTION_CHECK[tool.name];
        assert.ok(check, `${tool.name}: a production check is registered`);
        try {
          await check({ subcommand: parsed.subcommand ?? name, options: parsed.options, positionals: parsed.positionals, text: item.text, argv });
        } catch (error) {
          throw new Error(`${item.invocation}: ${error.message}`, { cause: error });
        }
      }
    }
  }
});

test('E1 one example covers each flag-selected payload shape', () => {
  const cases = [
    { tool: 'sai-state', entry: 'emit', select: options => Boolean(options.progress), expected: [false, true] },
    { tool: 'validate-backfill-drafts', entry: 'order', select: options => options.target, expected: ['backfill', 'archive'] },
    ...['push', 'publish', 'plan-commit'].map(entry => ({
      tool: 'to-pr', entry, select: options => Boolean(options.unattended), expected: [false, true],
    })),
    {
      tool: 'worker-report-validator', entry: 'validate', select: options => options.command ?? options.kind,
      expected: [...Object.keys(require('../sai/tools/worker-report-validator').COMMAND_OUTCOMES), 'progress'],
    },
  ];
  for (const { tool, entry, select, expected } of cases) {
    const decl = declarationOf(TOOLS.find(candidate => candidate.name === tool));
    const choices = decl.subcommands[entry].content.map(item => select(usage.parse(decl, usage.exampleArguments(item.invocation)).options));
    assert.deepEqual(new Set(choices), new Set(expected), `${tool} ${entry}`);
  }
});

test('E1 every agent-facing CLI that reads --input-file is in the fixed list', () => {
  const files = [
    ...fs.readdirSync(path.join(ROOT, 'sai', 'tools')).filter(name => name.endsWith('.js')).map(name => `sai/tools/${name}`),
    'bin/sai-state.js',
  ];
  for (const file of files) {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
    if (!/\brequire\.main\s*===\s*module\b/.test(source)
      || !/--input-file|\bextractInputFile\b/.test(source)) continue;
    assert.ok(TOOLS.some(tool => tool.file === file), `${file}: an agent-facing CLI that reads --input-file must be in the fixed list`);
    const { USAGE } = require(path.join(ROOT, file));
    assert.ok(USAGE && entriesOf(USAGE).some(([, entry]) => readsInputFile(entry)), `${file}: --input-file must be declared`);
  }
});

test('E7 sai-state help renders the same content from the repository and both install projections', () => {
  const { loadInstallManifest, expandInstallManifest } = require('../bin/install-manifest');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-state-installed-'));
  try {
    const repository = run(TOOLS.find(tool => tool.name === 'sai-state'), ['emit', '--help']);
    assert.equal(repository.status, 0);
    for (const harness of ['claude', 'opencode']) {
      const base = path.join(root, harness);
      const destinationRoot = { commands: path.join(base, 'commands'), sai: path.join(base, 'sai'),
        skills: path.join(base, 'skills'), agents: path.join(base, 'agents'), config: base, root: base };
      const projections = expandInstallManifest(loadInstallManifest(ROOT), { harness, repoRoot: ROOT, destinationRoot });
      for (const projection of projections.filter(item => ['sai-state-bin', 'sai-state', 'sai-tools'].includes(item.id))) {
        fs.mkdirSync(path.dirname(projection.destinationPath), { recursive: true });
        fs.copyFileSync(projection.sourcePath, projection.destinationPath);
      }
      const installed = spawnSync(process.execPath, [path.join(destinationRoot.sai, 'bin', 'sai-state.js'), 'emit', '--help'], { encoding: 'utf8', env: ENVIRONMENT });
      assert.equal(installed.status, 0, installed.stderr);
      assert.deepEqual(helpContent(installed.stdout), helpContent(repository.stdout), harness);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('E4 merge write rejects a competing regular stdin file for either payload spelling', () => {
  const input = fs.openSync(path.join(ROOT, 'package.json'), 'r');
  try {
    for (const flag of ['--input-file', '--input']) {
      const { status, stdout } = spawnSync(process.execPath, [
        path.join(ROOT, 'sai/tools/merge.js'), 'write',
        '--record', '/path/to/snapshot.json', '--record-hash', 'a'.repeat(64), flag, '/path/to/payload.json',
      ], { stdio: [input, 'pipe', 'pipe'], env: ENVIRONMENT, encoding: 'utf8' });
      assert.equal(status, 2, flag);
      assert.match(JSON.parse(stdout).error, /or standard input, not both/, flag);
    }
  } finally {
    fs.closeSync(input);
  }
});
