'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { isolatedProject } = require('./helpers/isolated-project');
const { translate } = require('../bin/capabilities');
const manifest = require('../sai/install-manifest.json');

const repo = path.resolve(__dirname, '..');
const machine = 'plan-run@1';

function fixture(t, harness = 'claude', installed = false) {
  const dir = isolatedProject(t);
  const cwd = path.join(dir, 'project');
  fs.mkdirSync(cwd);
  const git = (...args) => {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  git('init', '-q');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '--allow-empty', '-qm', 'base');
  const root = path.join(dir, harness, 'sai');
  const store = path.join(dir, installed ? harness : 'claude', 'sai', 'sai-state');
  let cli = path.join(repo, 'bin', 'sai-state.js');
  let tools = path.join(repo, 'sai', 'tools');
  if (installed) {
    const sai = path.join(dir, `.${harness}`, 'sai');
    for (const id of ['sai-state-bin', 'sai-state', 'sai-tools', 'sai-policies']) {
      const entry = manifest.projections.find(item => item.id === id);
      assert.ok(entry.harnesses.includes(harness));
      const dest = path.join(sai, entry.destination.path);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.cpSync(path.join(repo, entry.source), dest, { recursive: entry.recursive });
    }
    cli = path.join(sai, 'bin', 'sai-state.js');
    tools = path.join(sai, 'tools');
    assert.ok(fs.existsSync(path.join(sai, 'policies', 'publication-answer.md')));
  }
  const preload = path.join(dir, 'preload.js');
  fs.writeFileSync(preload, `
    const fs = require('node:fs');
    const temp = require(${JSON.stringify(path.join(tools, 'temp-root.js'))});
    const options = { platform: process.platform === 'win32' ? 'win32' : 'darwin', tmpdir: () => ${JSON.stringify(dir)} };
    for (const [name, first] of [['resolveTempRoot', 1], ['makeTempDir', 2], ['removeInside', 2]]) {
      const original = temp[name];
      temp[name] = (...args) => original(...args.slice(0, first), { ...args[first], ...options });
    }
    const marker = require(${JSON.stringify(path.join(tools, 'subagent-reports.js'))}).MARKER;
    const write = fs.writeFileSync;
    let transfers = 0;
    fs.writeFileSync = (file, ...args) => {
      const path = require('node:path');
      if (typeof file === 'string' && path.basename(file) === marker) {
        if (++transfers === Number(process.env.FAIL_TRANSFER)) throw new Error('injected transfer failure');
        if (process.env.CROSS_WRITE) {
          const store = ${JSON.stringify(store)};
          const file = path.join(store, fs.readdirSync(store).find(name => name.endsWith('.json')));
          const record = JSON.parse(fs.readFileSync(file, 'utf8'));
          write(file, JSON.stringify({ ...record, revision: record.revision + 1, otherWriter: true }));
        }
      }
      return write(file, ...args);
    };
  `);
  const run = (args, { code = 0, failure = '', crossed = '' } = {}) => {
    const result = spawnSync(process.execPath, ['-r', preload, cli, ...args], {
      cwd, encoding: 'utf8', env: { ...process.env, FAIL_TRANSFER: failure, CROSS_WRITE: crossed },
    });
    assert.equal(result.status, code, result.stderr || result.stdout);
    return result.stdout;
  };
  const runTool = (file, args) => {
    const result = spawnSync(process.execPath, ['-r', preload, path.join(tools, file), ...args], { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return result.stdout;
  };
  const open = (options = {}, name = 'demo') => JSON.parse(run(['plan-open', '--name', name, '--harness', harness, '--cwd', cwd], options));
  const emit = (id, kind, fields = {}, pathFields = {}) => {
    const result = JSON.parse(run([
      'emit', id, machine, '--set', `kind=${kind}`,
      ...Object.entries(fields).flatMap(([key, value]) => ['--set', `${key}=${value}`]),
      ...Object.entries(pathFields).flatMap(([key, value]) => ['--set-path', `${key}=${value}`]),
    ]));
    assert.equal(result.rejected, undefined);
    return result;
  };
  return { dir, root, store, cwd, run, runTool, git, open, emit };
}

test('both help examples pass the real CLI and each installed harness can open and reuse its session', t => {
  const help = fixture(t).run(['plan-open', '--help']);
  const examples = help.split('\n').filter(line => line.startsWith('  node bin/sai-state.js plan-open'));
  assert.equal(examples.length, 2);
  for (const line of examples) {
    const args = line.trim().slice('node bin/sai-state.js '.length).match(/"[^"]*"|\S+/g).map(word => word.replace(/^"|"$/g, ''));
    const harness = args[args.indexOf('--harness') + 1];
    assert.equal(JSON.parse(fixture(t, harness).run(args)).mode, 'fresh');
    const installed = fixture(t, harness, true);
    const first = installed.open();
    assert.equal(first.mode, 'fresh');
    assert.equal(path.dirname(first.run.dir), installed.root);
    assert.equal(path.dirname(first.report_dir), installed.root);
    assert.equal(path.dirname(first.research_dir), installed.root);
    assert.notEqual(first.report_dir, first.research_dir);
    const second = installed.open();
    assert.deepEqual(second.run, first.run);
    assert.equal(second.mode, 'recovered');
    assert.equal(second.id, first.id);

    const paths = path.join(first.run.dir, 'plan-paths.txt');
    fs.writeFileSync(paths, 'openspec/changes/demo/proposal.md\n');
    const gitBaseline = JSON.parse(installed.runTool('plan-git.js', [
      'baseline', '--run-dir', first.run.dir, '--paths-file', paths, '--json', '--cwd', installed.cwd,
    ]));
    assert.equal(gitBaseline.verdict, 'recorded');
    const proof = JSON.parse(installed.runTool('plan-proof.js', [
      'open', '--harness', harness, '--run-dir', first.run.dir,
    ]));
    assert.equal(path.dirname(proof.dir), first.run.dir);

    for (const profile of ['plan-command', 'build-command']) {
      const compiled = translate(manifest.capabilities, profile, harness).profile;
      assert.equal(compiled.question, true);
      assert.ok(compiled.shell.includes('*') || compiled.shell.includes('node {sai}/bin/sai-state.js *'));
    }
  }
});

test('recovery preserves base, dirty baseline, commits and answers; status alone does not reopen segments', t => {
  const { open, emit, git } = fixture(t);
  const start = open();
  const { id } = start;
  const baseFile = path.join(start.run.dir, 'base.txt');
  const base = git('rev-parse', 'HEAD');
  assert.equal(fs.readFileSync(baseFile, 'utf8'), `${base}\n`);
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '--allow-empty', '-qm', 'T1');
  const t1 = git('rev-parse', 'HEAD');
  const baseline = path.join(start.run.dir, 'baseline-dirty.txt');
  fs.writeFileSync(baseline, ' M GLOSSARY.md\n');
  emit(id, 'record', { ref: 'baseline' }, { path: baseline });
  emit(id, 'publication', { value: 'yes' });
  emit(id, 'expert_answer', { value: 'auto' });
  emit(id, 'segment-start', { segment: 'spec' });
  emit(id, 'segment-done', { segment: 'spec' });
  emit(id, 'segment-start', { segment: 'design' });
  emit(id, 'segment-done', { segment: 'design' });
  emit(id, 'expert_checkpoint', { value: 'done' });
  const compacted = emit(id, 'status');
  assert.deepEqual(compacted.run.completed, ['spec', 'design']);
  assert.equal(compacted.run.expert_checkpoint, 'done');

  const recovered = open();
  assert.equal(recovered.mode, 'recovered');
  assert.deepEqual(recovered.run, compacted.run);
  assert.equal(fs.readFileSync(baseline, 'utf8'), ' M GLOSSARY.md\n');
  assert.equal(fs.readFileSync(baseFile, 'utf8'), `${base}\n`);
  assert.equal(git('rev-parse', 'HEAD'), t1);
  const revised = emit(id, 'segment-start', { segment: 'spec' }).run;
  assert.deepEqual(revised.completed, []);
  assert.equal(revised.expert_checkpoint, '');
  assert.equal(revised.publication, 'yes');
  assert.equal(revised.expert_answer, 'auto');
  assert.equal(Object.hasOwn(revised, 'baselines'), false);
  assert.deepEqual(emit(id, 'status').run.baselines, [baseline]);
});

test('report loss is replaced without clearing pending escalation; missing research is reported', t => {
  const { open, emit } = fixture(t);
  const start = open();
  emit(start.id, 'escalate', { obstacle: 'scope' });
  fs.rmSync(start.report_dir, { recursive: true });
  fs.rmSync(start.research_dir, { recursive: true });
  const recovered = open();
  assert.equal(recovered.stage, 'escalated');
  assert.equal(recovered.run.blocker, 'scope');
  assert.notEqual(recovered.report_dir, start.report_dir);
  assert.deepEqual(recovered.run.report_dirs, [start.report_dir, recovered.report_dir]);
  assert.equal(recovered.research_dir, null);
  assert.match(recovered.research_warning, /unavailable/);
});

test('mandatory report failure closes the started run and cleans it; research failure is optional', t => {
  const { open, run, root, emit } = fixture(t);
  const failed = open({ code: 1, failure: '1' });
  assert.equal(failed.ok, false);
  assert.match(failed.detail, /report directory.*injected/);
  assert.deepEqual(fs.readdirSync(root), ['sai-state']);
  const { id } = JSON.parse(run(['spawn', '--key', 'plan-demo']));
  assert.equal(emit(id, 'status').stage, 'stopped');
  const fresh = open({ failure: '2' });
  assert.equal(fresh.mode, 'fresh');
  assert.equal(fresh.id, id);
  assert.equal(fresh.research_dir, null);
  assert.match(fresh.research_warning, /injected/);
  assert.deepEqual(fresh.run.research_dirs, []);
  assert.deepEqual(fs.readdirSync(root).sort(), ['sai-state', path.basename(fresh.report_dir), path.basename(fresh.run.dir)].sort());
  emit(id, 'close', { outcome: 'completed' });
  assert.equal(open().mode, 'fresh');
});

test('active foreign, linked, missing and unreadable state is left as found', t => {
  const { dir, root, store, open, run, emit } = fixture(t);
  const foreign = path.join(dir, 'foreign');
  fs.mkdirSync(foreign, { mode: 0o700 });
  fs.writeFileSync(path.join(foreign, 'base.txt'), 'foreign');
  const { id } = JSON.parse(run(['spawn', '--key', 'plan-demo']));
  const file = path.join(store, `${id}.json`);
  const idle = fs.readFileSync(file, 'utf8');
  const linked = path.join(root, 'plan-linked');
  fs.symlinkSync(foreign, linked, 'dir');
  for (const [location, reason] of [[foreign, /outside/], [linked, /not a private/], [path.join(root, 'gone'), /missing/]]) {
    emit(id, 'start', {}, { dir: location });
    const active = fs.readFileSync(file, 'utf8');
    assert.match(open({ code: 1 }).detail, reason);
    assert.equal(fs.readFileSync(file, 'utf8'), active);
    fs.writeFileSync(file, idle);
  }
  fs.writeFileSync(file, '{unreadable');
  assert.match(open({ code: 1 }).detail, /unreadable/);
  assert.equal(fs.readFileSync(file, 'utf8'), '{unreadable');
  for (const stateByMachine of [null, { [machine]: null }]) {
    const invalid = JSON.stringify({ stateByMachine });
    fs.writeFileSync(file, invalid);
    assert.match(open({ code: 1 }).detail, /unreadable/);
    assert.equal(fs.readFileSync(file, 'utf8'), invalid);
  }
  fs.unlinkSync(file);
  fs.symlinkSync(path.join(foreign, 'base.txt'), file);
  assert.match(open({ code: 1 }).detail, /not a regular file/);
  assert.equal(fs.readFileSync(path.join(foreign, 'base.txt'), 'utf8'), 'foreign');
});

test('invalid opening arguments write no run or session', t => {
  const { root, run, cwd } = fixture(t);
  run(['plan-open', '--name', '../foreign', '--harness', 'claude', '--cwd', cwd], { code: 2 });
  run(['plan-open', '--name', 'demo', '--harness', 'other', '--cwd', cwd], { code: 2 });
  run(['plan-open', '--name', 'demo', '--harness', 'claude', '--cwd', cwd, '--abandon'], { code: 2 });
  assert.equal(fs.existsSync(root), false);
});

test('a different worktree at the same commit and an unbound legacy run both stop safely', t => {
  const { dir, open, run, git, store } = fixture(t);
  const first = open();
  const worktree = path.join(dir, 'second-worktree');
  git('worktree', 'add', '-qb', 'second', worktree, 'HEAD');
  const recordFile = path.join(store, `${first.id}.json`);
  const before = fs.readFileSync(recordFile, 'utf8');
  const other = JSON.parse(run(['plan-open', '--name', 'demo', '--harness', 'claude', '--cwd', worktree], { code: 1 }));
  assert.match(other.detail, /different worktree/);
  fs.unlinkSync(path.join(first.run.dir, 'worktree.txt'));
  assert.match(open({ code: 1 }).detail, /no verifiable worktree/);
  assert.equal(fs.readFileSync(recordFile, 'utf8'), before);
});

test('a crossed write leaves active state and only cleans the unregistered transfer', t => {
  const { open, root, store, emit } = fixture(t);
  const failed = open({ code: 1, crossed: '1' });
  assert.equal(failed.error, 'STORE_CONFLICT');
  const file = path.join(store, fs.readdirSync(store)[0]);
  const record = JSON.parse(fs.readFileSync(file, 'utf8'));
  const state = record.stateByMachine[machine].state;
  assert.equal(record.otherWriter, true);
  assert.equal(state.stage, 'running');
  assert.deepEqual(fs.readdirSync(root).sort(), [path.basename(state.dir), 'sai-state'].sort());

  const ready = open({}, 'replacement');
  fs.rmSync(ready.report_dir, { recursive: true });
  // Keep the replacement's session as the only current record for the fixture's crossed writer.
  emit(path.basename(file, '.json'), 'close', { outcome: 'stopped' });
  fs.unlinkSync(file);
  const before = fs.readdirSync(root).sort();
  const blocked = open({ code: 1, crossed: '1' }, 'replacement');
  assert.equal(blocked.error, 'STORE_CONFLICT');
  assert.deepEqual(fs.readdirSync(root).sort(), before);
  const persisted = JSON.parse(fs.readFileSync(path.join(store, `${ready.id}.json`), 'utf8'));
  assert.equal(persisted.otherWriter, true);
  assert.deepEqual(persisted.stateByMachine[machine].state.report_dirs, [ready.report_dir]);
});
