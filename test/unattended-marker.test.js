'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const invocation = require('../sai/tools/invocation');

const root = path.resolve(__dirname, '..');
const ISSUE = 'https://github.com/owner/repo/issues/7';
const MARKER = '(--unattended)';
const HALVES = ['(--unattended', '--unattended)'];

const plan = (...words) => invocation.parse(['plan', '--', ...words]);
const directBuild = (...words) => invocation.parse(['direct-build', '--', ...words]);

function archive(value) {
  const result = spawnSync(process.execPath, [path.join(root, 'sai/tools/archive-plan.js'), 'args', '--arguments', value, '--json'], { encoding: 'utf8' });
  return { status: result.status, json: JSON.parse(result.stdout) };
}

/** `/sai-build` in a project with one startable change, `demo`. */
function buildIn(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-marker-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const dir = path.join(cwd, 'openspec', 'changes', 'demo');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'proposal.md'), '# Demo\n');
  fs.writeFileSync(path.join(dir, '.openspec.yaml'), 'skip_specs: true\n');
  fs.writeFileSync(path.join(dir, 'tasks.md'), '## Step 1: Verify\n**Closure criterion**: The output matches.\n');
  return (...words) => invocation.parse(['build', '--cwd', cwd, '--', ...words]);
}

test('E1: the exact marker leaves the parse as if it were absent, before any flag or value is read', t => {
  const build = buildIn(t);
  for (const [parse, words] of [[plan, [ISSUE]], [plan, ['demo']], [directBuild, [ISSUE]], [build, ['demo']], [build, []]]) {
    const bare = parse(...words);
    assert.equal(bare.ok, true);
    assert.equal(bare.unattended, false);
    assert.deepEqual(parse(...words, MARKER), bare);
    assert.deepEqual(parse(MARKER, ...words), bare);
  }
  // A bare flag right before the marker still sits at the end of the command, and a value after it still belongs to the flag.
  assert.deepEqual(plan(ISSUE, '--expert', MARKER), plan(ISSUE, '--expert'));
  assert.deepEqual(plan(ISSUE, '--publish', MARKER, 'no'), plan(ISSUE, '--publish', 'no'));
  assert.deepEqual(archive(`demo --push yes ${MARKER}`), archive('demo --push yes'));
  assert.equal(archive(`demo --push yes ${MARKER}`).json.unattended, false);
  assert.deepEqual(archive(`demo --push ${MARKER} no`), archive('demo --push no'));
});

test('E1 E5: the marker before a pasted document is dropped', () => {
  for (const command of ['plan', 'direct-build']) {
    const parse = (...words) => invocation.parse([command, '--pasted-document', '--change-name', 'demo', '--', ...words]);
    assert.equal(parse(MARKER).ok, true, command);
    assert.deepEqual(parse(MARKER), parse());
  }
});

test('E2: the marker beside the flag runs unattended and reports no repeated flag', t => {
  const build = buildIn(t);
  for (const result of [plan(ISSUE, MARKER, '--unattended'), directBuild(ISSUE, '--unattended', MARKER), build('demo', MARKER, '--unattended'),
    archive(`demo --push no ${MARKER} --unattended`).json]) {
    assert.equal(result.ok, true);
    assert.equal(result.unattended, true);
  }
});

test('E3: a half-removed parenthesis is refused with both valid forms named', t => {
  const build = buildIn(t);
  for (const half of HALVES) {
    const messages = [plan(ISSUE, half), directBuild(ISSUE, half), build('demo', half)].map(result => {
      assert.equal(result.ok, false, half);
      return result.message;
    });
    const refused = archive(`demo --push yes ${half}`);
    assert.equal(refused.status, 1);
    assert.equal(refused.json.reason, 'marker-half-removed');
    for (const message of [...messages, refused.json.summary]) {
      assert.match(message, /^Cannot start \/sai-(plan|direct-build|build|archive): /);
      assert.match(message, /as \(--unattended\) or the flag as --unattended;/);
    }
  }
});

test('E4: /sai-plan reads the marker as an option only in option position, and a longer word keeps it', () => {
  assert.deepEqual(plan('demo', `print ${MARKER} in bold`).unclassified, [`print ${MARKER} in bold`]);
  const start = fs.readFileSync(path.join(root, 'sai/commands/plan/coordinator.md'), 'utf8').split('\n## Start\n')[1].split('\n## ')[0];
  const options = start.split('\n').find(line => line.includes('- the options:'));
  assert.match(options, /in option position \(among the arguments, not inside a feedback sentence\)/);
  assert.match(options, /`\(--unattended\)`, `\(--unattended` and `--unattended\)` there are options too/);
  assert.equal(start.split('(--unattended)').length, 2, 'one rule classifies the marker');
});

test('the help of each parser names the marker and its refused forms', () => {
  for (const args of [['invocation.js', 'plan'], ['invocation.js', 'build'], ['invocation.js', 'direct-build'], ['archive-plan.js', 'args']]) {
    const help = spawnSync(process.execPath, [path.join(root, 'sai/tools', args[0]), args[1], '--help'], { encoding: 'utf8' }).stdout;
    assert.match(help, /\(--unattended\), which ends a printed next-step command, is dropped/, args.join(' '));
    assert.match(help, /half-removed forms \(--unattended and --unattended\) are refused/, args.join(' '));
  }
});
