'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { isolatedProject } = require('./helpers/isolated-project');
const manifest = require('../sai/install-manifest.json');
const archive = require('../sai/tools/archive-plan.js');

const repo = path.resolve(__dirname, '..');

function git(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function repository(cwd, branch) {
  fs.mkdirSync(cwd, { recursive: true });
  git(cwd, 'init', '-qb', branch);
  git(cwd, 'config', 'user.name', 'Test');
  git(cwd, 'config', 'user.email', 'test@example.test');
  fs.writeFileSync(path.join(cwd, 'file.txt'), 'base\n');
  git(cwd, 'add', 'file.txt');
  git(cwd, 'commit', '-qm', 'base');
}

function settings(cwd, value) {
  fs.mkdirSync(path.join(cwd, '.sai'), { recursive: true });
  fs.writeFileSync(path.join(cwd, '.sai/settings.jsonc'), JSON.stringify(value));
}

/** An installed sai-state CLI over one repository, with its temp root inside the test directory. */
function build(t) {
  const dir = isolatedProject(t);
  const cwd = path.join(dir, 'project');
  repository(cwd, 'topic');
  const sai = path.join(dir, '.claude', 'sai');
  for (const id of ['sai-state-bin', 'sai-state', 'sai-tools', 'sai-policies']) {
    const item = manifest.projections.find(entry => entry.id === id);
    const destination = path.join(sai, item.destination.path);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.cpSync(path.join(repo, item.source), destination, { recursive: item.recursive });
  }
  const preload = path.join(dir, 'preload.js');
  fs.writeFileSync(preload, `
    const temp = require(${JSON.stringify(path.join(sai, 'tools/temp-root.js'))});
    const options = { platform: process.platform === 'win32' ? 'win32' : 'darwin', tmpdir: () => ${JSON.stringify(dir)} };
    for (const [name, first] of [['resolveTempRoot', 1], ['makeTempDir', 2], ['removeInside', 2]]) {
      const original = temp[name];
      temp[name] = (...args) => original(...args.slice(0, first), { ...args[first], ...options });
    }
  `);
  const run = (verb, ...flags) => {
    const result = spawnSync(process.execPath, ['-r', preload, path.join(sai, 'bin/sai-state.js'), verb,
      '--name', 'my-change', '--harness', 'claude', '--cwd', cwd, '--caller', 'build', ...flags], { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return JSON.parse(result.stdout);
  };
  return { cwd, inspect: (...flags) => run('implement-inspect', ...flags), open: (...flags) => run('build-open', '--phase', 'build', ...flags) };
}

test('E1 E2: an unattended build resolves flags, then yes/no settings, then the defaults, and leaves no question', t => {
  const f = build(t);
  const resolve = (...flags) => {
    const verdict = f.inspect('--unattended', ...flags);
    assert.deepEqual(verdict.questions, []);
    return verdict.answers;
  };
  const defaults = { publication: { value: 'yes', source: 'unattended' }, expert: { value: 'auto', source: 'unattended' }, archive: { value: 'no', source: 'unattended' } };
  assert.deepEqual(resolve(), defaults);
  for (const value of ['ask', 'later']) {
    settings(f.cwd, { pr: { publishAfterRun: value }, expert: { build: value } });
    assert.deepEqual(resolve(), defaults, value);
  }
  settings(f.cwd, { pr: { publishAfterRun: 'no' }, expert: { build: 'no' } });
  assert.deepEqual(resolve(), {
    publication: { value: 'no', source: 'setting', key: 'pr.publishAfterRun' },
    expert: { value: 'no', source: 'setting', key: 'expert.build' },
    archive: { value: 'no', source: 'unattended' },
  });
  assert.deepEqual(resolve('--publication', 'draft', '--expert', 'auto', '--archive', 'yes'),
    { publication: { value: 'draft', source: 'flag' }, expert: { value: 'auto', source: 'flag' }, archive: { value: 'yes', source: 'flag' } });
});

test('E4: without --unattended an absent answer stays a question and an ask setting stays ask', t => {
  const f = build(t);
  assert.deepEqual(f.inspect().questions, ['publication', 'expert', 'archive']);
  settings(f.cwd, { expert: { build: 'ask' } });
  assert.equal(f.inspect().answers.expert.value, 'ask');
});

test('archive: a recorded yes resumes under --unattended, and a flag replaces it with a notice', t => {
  const f = build(t);
  const held = verdict => ['--id', verdict.id, '--inspection', verdict.inspection];
  f.open(...held(f.inspect('--archive', 'yes')), '--expert', 'no', '--publication', 'no', '--publication-source', 'fresh', '--archive', 'yes');
  const retry = f.inspect('--unattended');
  assert.deepEqual(retry.answers.archive, { value: 'yes', source: 'recorded' });
  assert.deepEqual(retry.questions, []);
  const replaced = f.inspect('--unattended', '--archive', 'no');
  assert.deepEqual(replaced.answers.archive, { value: 'no', source: 'flag' });
  assert.deepEqual(replaced.replacements.archive, { previous: 'yes', value: 'no' });
});

test('E5: recorded answers win over settings, and a recorded ask applies as auto without being replaced', t => {
  const f = build(t);
  const held = verdict => ['--id', verdict.id, '--inspection', verdict.inspection];
  f.open(...held(f.inspect()), '--expert', 'ask', '--publication', 'no', '--publication-source', 'fresh');
  settings(f.cwd, { pr: { publishAfterRun: 'yes' }, expert: { build: 'no' } });
  const retry = f.inspect('--unattended');
  assert.deepEqual(retry.answers, {
    publication: { value: 'no', source: 'recorded' },
    expert: { value: 'ask', applied: 'auto', source: 'recorded' },
    archive: { value: 'no', source: 'unattended' },
  });
  const opened = f.open(...held(retry), '--expert', retry.answers.expert.value, '--publication', 'no', '--publication-source', 'recorded');
  assert.equal(opened.run.expert_answer, 'ask');
  assert.equal(fs.readFileSync(opened.answers_file, 'utf8'), '', 'no flag replaced an answer');
});

test('E2 E15 E16: the unattended archive push never asks', t => {
  const decide = ({ branch, upstream = false, setting, given = null }) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-unattended-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const cwd = path.join(dir, 'project');
    const remote = path.join(dir, 'remote');
    repository(cwd, branch);
    fs.mkdirSync(remote);
    git(remote, 'init', '-q', '--bare');
    git(cwd, 'remote', 'add', 'origin', remote);
    if (upstream) git(cwd, 'push', '-q', '-u', 'origin', branch);
    if (setting) settings(cwd, { archive: { pushAfterRun: setting } });
    return archive.pushDecision(cwd, given, { unattended: true }).answer;
  };
  for (const setting of [undefined, 'ask', 'later', 'yes']) {
    assert.equal(decide({ branch: 'feat/demo', setting }), 'yes', `change branch, ${setting}`);
    assert.equal(decide({ branch: 'main', upstream: true, setting }), 'yes', `default branch with an upstream, ${setting}`);
    assert.equal(decide({ branch: 'topic', setting }), 'no', `other branch with no upstream, ${setting}`);
  }
  assert.equal(decide({ branch: 'feat/demo', setting: 'no' }), 'no');
  assert.equal(decide({ branch: 'topic', given: 'yes' }), 'yes', 'an explicit --push yes wins');

  const reader = require('../sai/tools/project-settings.js');
  t.mock.method(reader, 'get', () => { throw new Error('unreadable'); });
  assert.equal(decide({ branch: 'feat/demo' }), 'yes', 'an unreadable setting takes the default');
  assert.equal(decide({ branch: 'topic' }), 'no');
});

test('E14: unattended archive accepts exactly one change name', () => {
  for (const request of ['--unattended', '--unattended the dark mode change', '--unattended --typo']) {
    assert.throws(() => archive.parseInvocation(request), { reason: 'change-name-missing' }, request);
  }
  assert.equal(archive.parseInvocation('--unattended my-change').request, 'my-change');
});

test('I2 E2 E3 E6 E8: the unattended policy covers Direct Build defaults, its branch rule, and the closing list', () => {
  const policy = fs.readFileSync(path.join(repo, 'sai/policies/unattended-run.md'), 'utf8');
  assert.match(policy, /`\/sai-direct-build` has no store/);
  assert.match(policy, /a request ready for review for `\/sai-build` and `\/sai-direct-build`/);
  assert.match(policy, /`\/sai-direct-build` never assigns the issue/);
  assert.match(policy, /lists each default and each automatic answer applied/);
  const direct = fs.readFileSync(path.join(repo, 'sai/commands/direct-build/coordinator.md'), 'utf8');
  assert.match(direct, /no picker or question-tool check.*Go to step 6/);
  assert.match(direct, /pass `--unattended` to both `to-pr.js push` and `to-pr.js publish`/);
  assert.match(direct, /Skip publication on detached HEAD/);
  const issueImport = fs.readFileSync(path.join(repo, 'sai/commands/plan/issue-import.md'), 'utf8');
  assert.match(issueImport, /\*\*Branch, `\/sai-direct-build`\.\*\* Keep a current change branch `<type>\/<name>` or `<type>\/<id>_<name>`/);
});
