'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { isolatedProject } = require('./helpers/isolated-project');
const manifest = require('../sai/install-manifest.json');
const transfer = require('../sai/tools/subagent-reports.js');
const usage = require('../bin/sai-state.js').USAGE;

const repo = path.resolve(__dirname, '..');
const sessionExample = '11111111-1111-4111-8111-111111111111';
const tokenExample = 'a'.repeat(64);
const target = { provider: 'github', host: 'github.com', repository_id: 42, source: 'topic', base: 'main', remote: 'origin', push_url: 'git@github.com:example/repo.git' };

function fixture(t, harness = 'claude') {
  const dir = isolatedProject(t);
  const cwd = path.join(dir, 'project');
  fs.mkdirSync(cwd);
  const gitAt = (worktree, ...args) => {
    const result = spawnSync('git', args, { cwd: worktree, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  const git = (...args) => gitAt(cwd, ...args);
  git('init', '-qb', 'topic');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.test');
  git('config', 'core.autocrlf', 'false');
  fs.writeFileSync(path.join(cwd, 'file.txt'), 'base\n');
  git('add', 'file.txt');
  git('commit', '-qm', 'base');
  const base = git('rev-parse', 'HEAD');
  const root = path.join(dir, harness, 'sai');
  const store = path.join(root, 'sai-state');
  const sai = path.join(dir, `.${harness}`, 'sai');
  for (const id of ['sai-state-bin', 'sai-state', 'sai-tools', 'sai-policies']) {
    const item = manifest.projections.find(entry => entry.id === id);
    assert.ok(item.harnesses.includes(harness));
    const destination = path.join(sai, item.destination.path);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.cpSync(path.join(repo, item.source), destination, { recursive: item.recursive });
  }
  const preload = path.join(dir, 'preload.js');
  fs.writeFileSync(preload, `
    const fs = require('node:fs');
    const path = require('node:path');
    const temp = require(${JSON.stringify(path.join(sai, 'tools/temp-root.js'))});
    const options = { platform: process.platform === 'win32' ? 'win32' : 'darwin', tmpdir: () => ${JSON.stringify(dir)} };
    for (const [name, first] of [['resolveTempRoot', 1], ['makeTempDir', 2], ['removeInside', 2]]) {
      const original = temp[name];
      temp[name] = (...args) => original(...args.slice(0, first), { ...args[first], ...options });
    }
    const settings = require(${JSON.stringify(path.join(sai, 'tools/project-settings.js'))});
    const read = settings.readSettings;
    settings.readSettings = (...args) => {
      if (process.env.SETTINGS_LOG) fs.appendFileSync(process.env.SETTINGS_LOG, 'read\\n');
      return read(...args);
    };
    const transfer = require(${JSON.stringify(path.join(sai, 'tools/subagent-reports.js'))});
    const open = transfer.open;
    transfer.open = (...args) => {
      if (process.env.FAIL_REPORT) throw new Error('injected report failure');
      if (process.env.CROSS_WRITE) {
        const store = ${JSON.stringify(store)};
        const file = path.join(store, fs.readdirSync(store).find(name => name.endsWith('.json')));
        const record = JSON.parse(fs.readFileSync(file, 'utf8'));
        fs.writeFileSync(file, JSON.stringify({ ...record, revision: record.revision + 1, crossed: true }));
      }
      return open(...args);
    };
    if (process.env.INTERRUPT_CLEANUP) temp.removeInside = () => process.exit(23);
  `);
  const cli = path.join(sai, 'bin/sai-state.js');
  const name = 'my-change';
  const common = ['--name', name, '--harness', harness, '--cwd', cwd];
  const run = (args, { code = 0, env = {}, file = cli, raw = false } = {}) => {
    const result = spawnSync(process.execPath, ['-r', preload, file, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
    assert.equal(result.status, code, result.stderr || result.stdout);
    return raw ? result.stdout : JSON.parse(result.stdout);
  };
  const inspect = (caller = 'build', flags = [], opts) => run(['implement-inspect', ...common, '--caller', caller, ...flags], opts);
  const using = held => ['--id', held.id, '--inspection', held.inspection];
  const opening = (held, flags = [], opts) => run(['build-open', ...common, '--caller', 'build', '--phase', 'build', ...using(held), ...flags], opts);
  const open = (held, opts) => opening(held, ['--expert', 'no', '--publication', 'no', '--publication-source', 'fresh'], opts);
  const prepare = (held, expert = 'auto') => run(['build-open', ...common, '--caller', 'deep-review', '--phase', 'prepare', ...using(held), '--expert', expert]);
  const discard = (held, caller, flags = [], opts) => run(['implement-discard', ...common, '--caller', caller, ...using(held), '--confirm', 'discard', ...flags], opts);
  const storeFile = id => path.join(store, `${id}.json`);
  const inputFile = (name, value) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, JSON.stringify(value));
    return file;
  };
  const emit = (id, kind, flags = []) => {
    const payload = run(['emit', id, 'implement-run@1', '--set', `kind=${kind}`, ...flags]);
    assert.equal(payload.rejected, undefined);
    return payload;
  };
  const tool = (file, args, opts) => run(args, { ...opts, file: path.join(sai, 'tools', file) });
  return { dir, root, cwd, cli, base, git, gitAt, run, name, inspect, opening, open, prepare, discard, storeFile, inputFile, emit, tool };
}

test('real help examples pass the installed CLI in both harness layouts', t => {
  const claude = fixture(t);
  const opencode = fixture(t, 'opencode');
  let review;
  for (const [verb, owner] of [['implement-inspect', claude], ['build-open', claude], ['implement-discard', claude]]) {
    const help = owner.run([verb, '--help'], { raw: true });
    assert.match(help, /--note <text> is optional and display-only/);
    for (const example of usage.subcommands[verb].examples) {
      assert.ok(help.includes(example));
      const f = example.includes('--harness opencode') ? opencode : claude;
      const args = [...example.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)]
        .map(match => match[1] ?? match[2] ?? match[3]).slice(2);
      if (verb === 'build-open') {
        const fix = args.includes('fix');
        const held = fix ? review : f.inspect(args.includes('prepare') ? 'deep-review' : 'build');
        args[args.indexOf(sessionExample)] = held.id;
        args[args.indexOf(tokenExample)] = fix ? held.generation : held.inspection;
        if (args.includes('--input-file')) {
          const index = args.indexOf('--input-file') + 1;
          const content = usage.subcommands[verb].content.find(item => item.invocation === example);
          args[index] = f.inputFile(args[index], JSON.parse(content.text));
        }
      }
      if (verb === 'implement-discard') {
        const held = f.inspect('deep-review');
        assert.equal(held.continuity, 'conflict');
        args[args.indexOf(sessionExample)] = held.id;
        args[args.indexOf(tokenExample)] = held.inspection;
      }
      const verdict = f.run(args);
      assert.equal(verdict.ok, true);
      if (args.includes('prepare')) review = verdict;
    }
  }
});

test('inspection does not create even the temp root, quarantine corrupt state, or accept legacy state', t => {
  const f = fixture(t);
  const absent = f.inspect();
  assert.equal(absent.run.status, 'idle');
  assert.equal(absent.continuity, 'new');
  assert.deepEqual(absent.questions, ['publication', 'expert', 'archive']);
  assert.equal(fs.existsSync(path.dirname(f.root)), false);
  assert.equal(f.run(['spawn', '--key', `implement-${f.name}`]).id, absent.id);
  f.emit(absent.id, 'expert_answer', ['--set', 'value=auto']);
  const file = f.storeFile(absent.id);
  const legacyBytes = fs.readFileSync(file, 'utf8');
  const legacy = f.inspect('build', [], { code: 1 });
  assert.match(legacy.detail, /no verifiable worktree binding/);
  assert.ok(legacy.detail.includes(`Preserved session file: ${file}.`), legacy.detail);
  assert.match(legacy.detail, /move or delete that file and rerun/);
  assert.equal(fs.readFileSync(file, 'utf8'), legacyBytes);
  for (const invalid of ['{broken', '{}', '{"stateVersion":"2.0.0","stateByMachine":{"implement-run@1":null}}']) {
    fs.writeFileSync(file, invalid);
    const corrupt = f.inspect('build', [], { code: 1 });
    assert.equal(corrupt.ok, false);
    assert.ok(corrupt.detail.includes(`Preserved session file: ${file}.`), corrupt.detail);
    assert.equal(fs.readFileSync(file, 'utf8'), invalid);
    assert.deepEqual(fs.readdirSync(path.dirname(file)), [path.basename(file)]);
  }
});

test('one settings read applies local precedence, ordered pending questions and explicit replacements', t => {
  const f = fixture(t);
  const log = path.join(f.dir, 'settings.log');
  const opts = { env: { SETTINGS_LOG: log } };
  const settings = path.join(f.cwd, '.sai');
  fs.mkdirSync(settings);
  fs.writeFileSync(path.join(settings, 'settings.jsonc'), '{"expert":{"build":"auto"},"pr":{"publishAfterRun":"yes"}}');
  fs.writeFileSync(path.join(settings, 'settings.local.jsonc'), '{"expert":{"build":"invalid"},"pr":{"publishAfterRun":"ask"}}');
  const pending = f.inspect('build', [], opts);
  assert.deepEqual(pending.questions, ['publication', 'expert', 'archive']);
  assert.equal(pending.warnings.length, 1);
  assert.equal(fs.readFileSync(log, 'utf8'), 'read\n');
  fs.writeFileSync(path.join(settings, 'settings.local.jsonc'), '{"expert":{"build":"ask"},"pr":{"publishAfterRun":"ask"}}');
  const resolved = f.inspect('build', ['--publication', 'draft', '--archive', 'no'], opts);
  assert.deepEqual(resolved.answers.expert, { value: 'ask', source: 'setting', key: 'expert.build' });
  assert.deepEqual(resolved.questions, []);
  f.open(resolved);
  const retry = f.inspect('build', ['--publication', 'yes', '--expert', 'auto'], opts);
  assert.deepEqual(retry.questions, ['archive'], 'the archive question has no setting, so it alone reads none');
  assert.deepEqual(retry.replacements, { publication: { previous: 'no', value: 'yes' }, expert: { previous: 'no', value: 'auto' } });
  assert.equal(fs.readFileSync(log, 'utf8'), 'read\nread\n');
  f.inspect('deep-review', [], opts);
  assert.equal(fs.readFileSync(log, 'utf8'), 'read\nread\n');
});

test('build-open persists the current flag replacements and clears stale notices on a reused build directory', t => {
  const f = fixture(t);
  const first = f.open(f.inspect());
  const file = path.join(first.run.build_dir, 'answers.txt');
  assert.equal(first.answers_file, file);
  assert.equal(fs.readFileSync(file, 'utf8'), '', 'a fresh run records no replacement');
  const replaced = f.opening(f.inspect('build', ['--publication', 'yes', '--expert', 'auto']),
    ['--expert', 'auto', '--publication', 'yes', '--publication-source', 'fresh']);
  assert.equal(replaced.run.build_dir, first.run.build_dir);
  assert.equal(fs.readFileSync(file, 'utf8'), 'publication: no → yes (--publish)\nexpert: no → auto (--expert)\n');
  const plain = f.opening(f.inspect(), ['--expert', 'auto', '--publication', 'yes', '--publication-source', 'recorded']);
  assert.equal(plain.answers_file, file);
  assert.equal(fs.readFileSync(file, 'utf8'), '', 'a retry without replacements invalidates the earlier notices');
});

test('a same-name Git worktree at the identical HEAD cannot inspect or take the owned session', t => {
  const f = fixture(t, 'opencode');
  f.prepare(f.inspect('deep-review'));
  const other = path.join(f.dir, 'other');
  f.git('worktree', 'add', '--detach', other, 'HEAD');
  assert.equal(f.gitAt(other, 'rev-parse', 'HEAD'), f.git('rev-parse', 'HEAD'));
  const verdict = f.run(['implement-inspect', '--name', f.name, '--harness', 'opencode', '--cwd', other, '--caller', 'build'], { code: 1 });
  assert.match(verdict.detail, /different worktree/);
  assert.equal(f.inspect().continuity, 'conflict');
});

test('discard is explicit, acts on the inspected session, and durably clears answers before cleanup', t => {
  const f = fixture(t);
  const opened = f.open(f.inspect());
  const conflict = f.inspect('deep-review');
  assert.equal(conflict.continuity, 'conflict');
  const file = f.storeFile(opened.id);
  const original = fs.readFileSync(file, 'utf8');
  f.run(['implement-discard', '--name', f.name, '--harness', 'claude', '--cwd', f.cwd, '--caller', 'deep-review',
    '--id', conflict.id, '--inspection', conflict.inspection], { code: 2, raw: true });
  assert.equal(fs.readFileSync(file, 'utf8'), original);
  f.emit(opened.id, 'attempt', ['--set', 'obstacle=checks']);
  assert.equal(f.discard(conflict, 'deep-review', [], { code: 1 }).error, 'STORE_CONFLICT');
  const temporary = f.git('rev-parse', 'HEAD');
  f.discard(f.inspect('deep-review'), 'deep-review', [], { code: 23, raw: true, env: { INTERRUPT_CLEANUP: '1' } });
  const after = f.inspect();
  assert.equal(after.run.status, 'stopped');
  assert.equal(after.run.build_base, '');
  assert.equal(after.run.expert_checkpoint, '');
  assert.equal(after.run.expert_answer, '');
  assert.equal(after.run.publication, '');
  assert.equal(after.continuity, 'new');
  assert.equal(f.git('rev-parse', 'HEAD'), temporary);
  assert.ok(fs.existsSync(opened.run.build_dir));
});

test('discard restores recorded swaps and only removes run-owned resources', t => {
  const f = fixture(t);
  const opened = f.open(f.inspect());
  f.emit(opened.id, 'build_head', ['--set', `commit=${f.base}`]);
  fs.writeFileSync(path.join(f.cwd, 'file.txt'), 'implementation\n');
  f.git('commit', '-qam', 'temporary implementation');
  const head = f.git('rev-parse', 'HEAD');
  const record = path.join(opened.run.dir, 'swap.json');
  assert.equal(f.tool('test-select.js', ['swap', '--cwd', f.cwd, '--record', record, '--base', f.base,
    '--dirty-baseline', path.join(opened.run.dir, 'baseline-dirty.txt')]).verdict, 'swapped');
  f.emit(opened.id, 'record', ['--set', 'ref=swap', '--set-path', `path=${record}`]);
  const foreign = transfer.open('claude', { platform: process.platform === 'win32' ? 'win32' : 'darwin', tmpdir: () => f.dir }).dir;
  f.emit(opened.id, 'record', ['--set', 'ref=report-dir', '--set-path', `path=${foreign}`]);
  fs.writeFileSync(path.join(f.cwd, 'file.txt'), 'user edit while swapped\n');
  const refused = f.discard(f.inspect('deep-review'), 'deep-review', [], { code: 1 });
  assert.ok(refused.detail.includes(record));
  assert.equal(fs.readFileSync(path.join(f.cwd, 'file.txt'), 'utf8'), 'user edit while swapped\n');
  assert.equal(f.inspect('deep-review').continuity, 'conflict');
  fs.writeFileSync(path.join(f.cwd, 'file.txt'), 'base\n');
  const retired = f.discard(f.inspect('deep-review'), 'deep-review');
  assert.equal(retired.continuity, 'new');
  assert.match(retired.unsquashed[0], /temporary implementation/);
  assert.equal(f.git('rev-parse', 'HEAD'), head);
  assert.equal(fs.readFileSync(path.join(f.cwd, 'file.txt'), 'utf8'), 'implementation\n');
  assert.equal(fs.existsSync(foreign), true);
  assert.ok(retired.cleanup_warnings.some(warning => warning.includes(foreign)));
  for (const dir of [opened.run.build_dir, opened.run.dir, opened.report_dir]) assert.equal(fs.existsSync(dir), false);
});

test('recovery keeps the original baselines, rebuilds a lost report and preserves escalation and matching evidence', t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.cwd, 'user.txt'), 'leave alone');
  const first = f.opening(f.inspect(), ['--expert', 'ask', '--publication', 'draft', '--publication-source', 'fresh',
    '--input-file', f.inputFile('authorization.json', { authorized_target: target })]);
  const baseline = path.join(first.run.build_dir, 'baseline-dirty.txt');
  assert.match(fs.readFileSync(baseline, 'utf8'), /user.txt/);
  assert.notEqual(first.run.baselines[0], baseline);
  f.emit(first.id, 'step-start', ['--set', 'step=step-1']);
  f.emit(first.id, 'attempt', ['--set', 'obstacle=checks']);
  f.emit(first.id, 'escalate', ['--set', 'obstacle=checks']);
  fs.rmSync(first.report_dir, { recursive: true });
  const held = f.inspect();
  assert.deepEqual(held.authorized_target, target);
  const options = ['--expert', 'ask', '--publication', 'draft', '--publication-source', 'recorded'];
  const retry = f.opening(held, options);
  assert.equal(retry.mode, 'recovered');
  assert.equal(retry.run.status, 'escalated');
  assert.equal(retry.run.blocker, 'checks');
  assert.equal(retry.run.step, 'step-1');
  assert.deepEqual(retry.budgets.checks, { spent: 1, limit: 3 });
  assert.equal(retry.run.build_base, f.base);
  assert.deepEqual(retry.run.baselines, first.run.baselines);
  assert.notEqual(retry.report_dir, first.report_dir);
  assert.deepEqual(retry.authorized_target, target);
  fs.writeFileSync(path.join(retry.run.build_dir, 'publication-target.json'), JSON.stringify({ choice: 'no', authorized_target: target }));
  assert.equal(f.inspect().authorized_target, null);
  const unbound = f.opening(f.inspect(), options);
  assert.equal(unbound.authorized_target, null);
  assert.equal(fs.existsSync(path.join(retry.run.build_dir, 'publication-target.json')), false);
});

test('a missing build directory preserves continuity; a changed handled checkpoint starts over before questions', t => {
  const f = fixture(t);
  const opened = f.open(f.inspect());
  fs.rmSync(opened.run.build_dir, { recursive: true });
  const retry = f.inspect();
  assert.equal(retry.continuity, 'retry');
  assert.equal(retry.answers.expert.source, 'recorded');
  const rebuilt = f.open(retry);
  assert.equal(rebuilt.run.dir, opened.run.dir);
  assert.notEqual(rebuilt.run.build_dir, opened.run.build_dir);
  f.emit(rebuilt.id, 'build_head', ['--set', `commit=${f.base}`]);
  f.emit(rebuilt.id, 'expert_checkpoint', ['--set', 'value=done']);
  f.git('commit', '--allow-empty', '-qm', 'new head');
  const startOver = f.inspect();
  assert.equal(startOver.continuity, 'start-over');
  assert.deepEqual(startOver.questions, ['publication', 'expert', 'archive']);
  const fresh = f.open(startOver);
  assert.equal(fresh.mode, 'fresh');
  assert.equal(fresh.run.expert_checkpoint, '');
  assert.equal(fresh.run.build_base, f.git('rev-parse', 'HEAD'));
  assert.notEqual(fresh.run.dir, opened.run.dir);
});

test('a held expert checkpoint keeps a retry at the recorded head, and starts over on a moved head', t => {
  const f = fixture(t);
  const opened = f.open(f.inspect());
  f.git('commit', '--allow-empty', '-qm', 'expert stage');
  const head = f.git('rev-parse', 'HEAD');
  f.emit(opened.id, 'build_head', ['--set', `commit=${head}`]);
  f.emit(opened.id, 'expert_checkpoint', ['--set', 'value=expert']);
  const retry = f.inspect();
  assert.equal(retry.continuity, 'retry');
  assert.equal(retry.run.expert_checkpoint, 'expert');
  f.git('commit', '--allow-empty', '-qm', 'moved');
  assert.equal(f.inspect().continuity, 'start-over', 'HEAD must equal build_head while the expert checkpoint is held');
});

test('a build reviewed under no stays a retry after its decision-record commit, also when it adds an expert', t => {
  const f = fixture(t);
  const opened = f.open(f.inspect());
  f.emit(opened.id, 'expert_checkpoint', ['--set', 'value=review']);
  f.git('commit', '--allow-empty', '-qm', 'decision records');
  f.emit(opened.id, 'build_head', ['--set', `commit=${f.git('rev-parse', 'HEAD')}`]);
  const retry = f.inspect('build', ['--expert', 'auto']);
  assert.equal(retry.continuity, 'retry');
  assert.equal(retry.run.build_base, f.base);
  assert.equal(retry.run.expert_checkpoint, 'review');
  assert.equal(retry.run.code_owner, '', 'the answer no leaves no recorded owner, so the expert can own the build');
});

test('an invalid build head is inconsistent build state that inspection preserves', t => {
  const f = fixture(t);
  const opened = f.open(f.inspect());
  const file = f.storeFile(opened.id);
  const record = JSON.parse(fs.readFileSync(file, 'utf8'));
  const text = JSON.stringify(record).replace('"build_head":""', '"build_head":"not-a-commit"');
  assert.notEqual(text, JSON.stringify(record), 'the store holds the build_head field');
  fs.writeFileSync(file, text);
  const refused = f.inspect('build', [], { code: 1 });
  assert.match(JSON.stringify(refused), /inconsistent build state/);
});

test('Azure publication evidence retains its string repository identity across openings', t => {
  const f = fixture(t);
  const azure = {
    ...target, provider: 'azuredevops', host: 'dev.azure.com', repository_id: '98b11ab7-1207-4b68-a154-510a19922220',
    push_url: 'https://dev.azure.com/example/project/_git/repo',
  };
  const answers = ['--expert', 'no', '--publication', 'yes'];
  const opened = f.opening(f.inspect(), [...answers, '--publication-source', 'fresh', '--input-file',
    f.inputFile('azure.json', { authorized_target: azure })]);
  assert.deepEqual(opened.authorized_target, azure);
  const held = f.inspect();
  assert.deepEqual(held.authorized_target, azure);
  assert.deepEqual(f.opening(held, [...answers, '--publication-source', 'recorded']).authorized_target, azure);
});

test('a checkout change invalidates a held inspection; a new root commit cannot inherit earlier answers', t => {
  const f = fixture(t);
  f.open(f.inspect());
  const held = f.inspect();
  f.git('branch', '-m', 'renamed');
  assert.equal(f.open(held, { code: 1 }).error, 'STORE_CONFLICT');
  assert.equal(f.inspect().continuity, 'retry');
  const unrelated = f.git('commit-tree', 'HEAD^{tree}', '-m', 'other history');
  f.git('switch', '-qc', 'unrelated', unrelated);
  const next = f.inspect();
  assert.equal(next.continuity, 'start-over');
  assert.deepEqual(next.questions, ['publication', 'expert', 'archive']);
  assert.equal(f.open(next).run.build_base, unrelated);
  assert.equal(f.git('rev-parse', 'renamed'), f.base);
});

test('a session left just after squash can start fresh with restored references from the old build directory', t => {
  const f = fixture(t);
  const first = f.open(f.inspect());
  f.emit(first.id, 'close', ['--set', 'outcome=completed']);
  const record = path.join(first.run.build_dir, 'swap.json');
  f.tool('test-select.js', ['swap', '--cwd', f.cwd, '--record', record, '--base', f.base,
    '--dirty-baseline', path.join(first.run.build_dir, 'baseline-dirty.txt')]);
  f.emit(first.id, 'record', ['--set', 'ref=swap', '--set-path', `path=${record}`]);
  assert.equal(f.tool('test-select.js', ['restore', '--cwd', f.cwd, '--record', record]).verdict, 'clean');
  f.emit(first.id, 'build_reset');
  const held = f.inspect();
  assert.equal(held.continuity, 'new');
  const opened = f.open(held);
  assert.equal(opened.run.swaps.length, 0);
  assert.notEqual(opened.run.build_dir, first.run.build_dir);
});

test('failed fresh or crossed recovery opening preserves prior state and removes only new resources', t => {
  const f = fixture(t);
  const held = f.inspect();
  const missingInput = path.join(f.dir, 'missing-authorization.json');
  f.opening(held, ['--expert', 'no', '--publication', 'yes', '--publication-source', 'fresh', '--input-file', missingInput],
    { code: 2, raw: true });
  assert.equal(fs.existsSync(path.dirname(f.root)), false);
  const failure = f.open(held, { code: 1, env: { FAIL_REPORT: '1' } });
  assert.match(failure.detail, /injected report failure/);
  assert.equal(fs.existsSync(f.storeFile(held.id)), false);
  assert.deepEqual(fs.readdirSync(f.root), ['sai-state']);
  const opened = f.open(held);
  fs.rmSync(opened.report_dir, { recursive: true });
  const crossed = f.open(f.inspect(), { code: 1, env: { CROSS_WRITE: '1' } });
  assert.equal(crossed.error, 'STORE_CONFLICT');
  const saved = JSON.parse(fs.readFileSync(f.storeFile(opened.id), 'utf8'));
  assert.equal(saved.crossed, true);
  assert.equal(f.inspect().run.report_dirs[0], opened.report_dir);
  assert.ok(fs.existsSync(opened.run.dir));
});

test('Deep Review binds before review commits and excludes only Fix reports from a nested project', t => {
  const f = fixture(t, 'opencode');
  const prepared = f.prepare(f.inspect('deep-review'));
  assert.equal(prepared.run.status, 'idle');
  assert.equal(prepared.run.build_owner, 'deep-review');
  assert.equal(f.inspect().continuity, 'conflict');
  f.git('commit', '--allow-empty', '-qm', 'temporary review');
  f.emit(prepared.id, 'build_head', ['--set', `commit=${f.git('rev-parse', 'HEAD')}`]);
  const report = `openspec/changes/${f.name}/review.md`;
  const project = path.join(f.cwd, 'nested project');
  const change = path.dirname(path.join(project, report));
  fs.mkdirSync(change, { recursive: true });
  fs.writeFileSync(path.join(project, report), 'review');
  fs.writeFileSync(path.join(change, 'security.md'), 'out-of-scope report');
  fs.writeFileSync(path.join(f.cwd, 'user.txt'), 'user');
  const args = ['build-open', '--name', f.name, '--harness', 'opencode', '--cwd', project, '--caller', 'deep-review',
    '--id', prepared.id, '--phase', 'fix', '--generation', prepared.generation, '--expert', 'auto'];
  f.run([...args, '--input-file', f.inputFile('wrong.json', { reports: ['file.txt'] })], { code: 2, raw: true });
  const command = [...args, '--input-file', f.inputFile('reports.json', { reports: [report] })];
  f.git('switch', '-qc', 'different');
  assert.equal(f.run(command, { code: 1 }).error, 'STORE_CONFLICT');
  f.git('switch', '-q', 'topic');
  const fix = f.run(command);
  assert.equal(fix.run.build_base, f.base);
  assert.equal(fix.run.expert_answer, 'auto');
  assert.equal(fix.run.publication, '');
  const dirty = fs.readFileSync(fix.run.baselines[0], 'utf8');
  assert.match(dirty, /user.txt/);
  assert.match(dirty, /openspec\/changes\/my-change\/security\.md/);
  assert.doesNotMatch(dirty, /review\.md/);
});

test('Deep Review resolves its expert answer from the flag, the record of a retry, or expert.deepReview', t => {
  const f = fixture(t);
  const log = path.join(f.dir, 'settings.log');
  const opts = { env: { SETTINGS_LOG: log } };
  const settings = path.join(f.cwd, '.sai');
  fs.mkdirSync(settings);
  const pending = f.inspect('deep-review', [], opts);
  assert.deepEqual(pending.answers, {});
  assert.deepEqual(pending.questions, ['expert']);
  fs.writeFileSync(path.join(settings, 'settings.jsonc'), '{"expert":{"build":"no","deepReview":"invalid"}}');
  const invalid = f.inspect('deep-review', [], opts);
  assert.deepEqual(invalid.questions, ['expert'], 'an invalid setting leaves the question pending');
  assert.equal(invalid.warnings.length, 1);
  fs.writeFileSync(path.join(settings, 'settings.jsonc'), '{"expert":{"build":"no","deepReview":"ask"}}');
  const setting = f.inspect('deep-review', [], opts);
  assert.deepEqual(setting.answers, { expert: { value: 'ask', source: 'setting', key: 'expert.deepReview' } });
  assert.deepEqual(setting.questions, []);
  const flagged = f.inspect('deep-review', ['--expert', 'no'], opts);
  assert.deepEqual(flagged.answers, { expert: { value: 'no', source: 'flag' } });
  assert.equal(fs.readFileSync(log, 'utf8'), 'read\nread\nread\n', 'a flag needs no settings read');
  f.run(['implement-inspect', '--name', f.name, '--harness', 'claude', '--cwd', f.cwd, '--caller', 'deep-review', '--publication', 'no'], { code: 2, raw: true });

  const prepared = f.prepare(f.inspect('deep-review', ['--expert', 'auto']), 'auto');
  const retry = f.inspect('deep-review', [], opts);
  assert.equal(retry.continuity, 'retry');
  assert.deepEqual(retry.answers, { expert: { value: 'auto', source: 'recorded' } });
  const replaced = f.inspect('deep-review', ['--expert', 'no'], opts);
  assert.deepEqual(replaced.replacements, { expert: { previous: 'auto', value: 'no' } });
  assert.equal(prepared.run.expert_answer, 'auto');
});

test('Deep Review prepare leaves a dirty report of the change out of the build directory baseline', t => {
  const f = fixture(t);
  const change = path.join(f.cwd, 'openspec', 'changes', f.name);
  fs.mkdirSync(change, { recursive: true });
  fs.writeFileSync(path.join(change, 'review.md'), 'an earlier, uncommitted review');
  fs.writeFileSync(path.join(f.cwd, 'user.txt'), 'user');
  const prepared = f.prepare(f.inspect('deep-review'));
  const dirty = fs.readFileSync(path.join(prepared.run.build_dir, 'baseline-dirty.txt'), 'utf8');
  assert.match(dirty, /user\.txt/);
  assert.doesNotMatch(dirty, /review\.md/);
});
